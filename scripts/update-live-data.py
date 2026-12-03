#!/usr/bin/env python3
"""
Automatická aktualizace live-data.json pro RoadTripník:
- Kurzy měn EUR/CZK a PLN/CZK z oficiálního kurzovního lístku ČNB (fallback ECB / Frankfurter).
- Ceny PHM (Benzín 95, Nafta, LPG) v Evropě z oficiálního EK Weekly Oil Bulletin (xlsx) + doplnění BA/ME/LPG.
Spouští se automaticky přes GitHub Actions jednou denně (bez externích závislostí).
"""

import datetime
import io
import json
import os
import re
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE_DATA_PATH = os.path.join(ROOT, "live-data.json")
UA = "RoadTripnik-LiveDataBot/1.0 (+https://github.com/Lada008/RoadTripnik)"

EC_COUNTRY_MAP = {
    "CZ": "CZ", "CZECHIA": "CZ", "CZECH REPUBLIC": "CZ",
    "AT": "AT", "AUSTRIA": "AT",
    "SI": "SI", "SLOVENIA": "SI",
    "HR": "HR", "CROATIA": "HR",
    "SK": "SK", "SLOVAKIA": "SK",
    "PL": "PL", "POLAND": "PL",
    "HU": "HU", "HUNGARY": "HU",
    "IT": "IT", "ITALY": "IT",
    "DE": "DE", "GERMANY": "DE",
}

CARGO_COUNTRY_MAP = {
    "Czechia": "CZ",
    "Czech Republic": "CZ",
    "Austria": "AT",
    "Slovenia": "SI",
    "Croatia": "HR",
    "Slovakia": "SK",
    "Poland": "PL",
    "Hungary": "HU",
    "Italy": "IT",
    "Germany": "DE",
    "Bosnia and Herzegovina": "BA",
    "Montenegro": "ME",
}


def http_get(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def fetch_cnb_rates():
    url = "https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/denni_kurz.txt"
    text = http_get(url).decode("utf-8", errors="replace")
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if len(lines) < 3:
        raise ValueError("Unexpected CNB response")

    m_date = re.search(r"(\d{2})\.(\d{2})\.(\d{4})", lines[0])
    iso_date = (
        f"{m_date.group(3)}-{m_date.group(2)}-{m_date.group(1)}"
        if m_date
        else datetime.date.today().isoformat()
    )

    rates = {}
    for ln in lines[2:]:
        parts = ln.split("|")
        if len(parts) != 5:
            continue
        code = parts[3].strip().upper()
        amount = float(parts[2].replace(",", "."))
        val = float(parts[4].replace(",", ".")) / amount
        if code in ("EUR", "PLN", "HUF"):
            rates[code] = round(val, 4 if code == "HUF" else 3)

    if not (18.0 <= rates.get("EUR", 0) <= 35.0 and 3.0 <= rates.get("PLN", 0) <= 9.0):
        raise ValueError(f"CNB rates out of bounds: {rates}")
    huf = rates.get("HUF", 0.066)
    if not (0.04 <= huf <= 0.12):
        huf = 0.066
    bam = round(rates["EUR"] / 1.95583, 3)
    return {"EUR": rates["EUR"], "PLN": rates["PLN"], "HUF": huf, "BAM": bam, "date": iso_date, "source": "ČNB"}


def fetch_frankfurter_rates():
    raw = json.loads(http_get("https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CZK,PLN,HUF").decode("utf-8"))
    czk = float(raw["rates"]["CZK"])
    pln_czk = czk / float(raw["rates"]["PLN"])
    huf_czk = czk / float(raw["rates"]["HUF"]) if raw["rates"].get("HUF") else 0.066
    if not (18.0 <= czk <= 35.0 and 3.0 <= pln_czk <= 9.0):
        raise ValueError("Frankfurter rates out of bounds")
    return {
        "EUR": round(czk, 3),
        "PLN": round(pln_czk, 3),
        "HUF": round(huf_czk, 4),
        "BAM": round(czk / 1.95583, 3),
        "date": raw.get("date", datetime.date.today().isoformat()),
        "source": "ECB (Frankfurter)",
    }


def parse_xlsx_rows(xlsx_bytes: bytes):
    """Minimal stdlib XLSX reader returning rows of cell strings from the first worksheet."""
    with zipfile.ZipFile(io.BytesIO(xlsx_bytes)) as zf:
        shared = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            for si in root.findall("s:si", ns):
                shared.append("".join(t.text or "" for t in si.findall(".//s:t", ns)))

        sheet_name = sorted(n for n in zf.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))[0]
        sroot = ET.fromstring(zf.read(sheet_name))
        ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        rows = []
        for row in sroot.findall(".//s:sheetData/s:row", ns):
            vals = []
            for c in row.findall("s:c", ns):
                t = c.attrib.get("t", "")
                v_el = c.find("s:v", ns)
                if v_el is None or v_el.text is None:
                    vals.append("")
                elif t == "s":
                    idx = int(v_el.text)
                    vals.append(shared[idx] if 0 <= idx < len(shared) else "")
                else:
                    vals.append(v_el.text)
            if any(vals):
                rows.append(vals)
        return rows


def fetch_ec_weekly_oil_bulletin():
    """Fetch official European Commission Weekly Oil Bulletin latest prices (EUR per 1000L -> EUR/L)."""
    page = http_get("https://energy.ec.europa.eu/data-and-analysis/weekly-oil-bulletin_en").decode("utf-8", errors="replace")
    # Find link to latest prices with taxes xlsx
    links = re.findall(r'href="([^"]+\.xlsx[^"]*)"', page, flags=re.IGNORECASE)
    target = None
    for href in links:
        low = href.lower()
        if "latest" in low and "without" not in low:
            target = href
            break
    if not target and links:
        target = links[0]
    if not target:
        raise ValueError("No EC Weekly Oil Bulletin xlsx link found")
    if target.startswith("/"):
        target = "https://energy.ec.europa.eu" + target

    rows = parse_xlsx_rows(http_get(target, timeout=30))
    prices = {}
    for row in rows:
        if len(row) < 4:
            continue
        first = str(row[0]).strip().upper()
        code = EC_COUNTRY_MAP.get(first)
        if not code:
            for k, v in EC_COUNTRY_MAP.items():
                if first.startswith(k):
                    code = v
                    break
        if not code:
            continue
        nums = []
        for cell in row[1:8]:
            try:
                f = float(str(cell).replace(",", "."))
                if 800 <= f <= 3500:  # EUR per 1000 litres
                    nums.append(round(f / 1000.0, 3))
                elif 0.8 <= f <= 3.5:
                    nums.append(round(f, 3))
            except ValueError:
                pass
        if len(nums) >= 2:
            prices[code] = {"petrol95": nums[0], "diesel": nums[1]}
    if len(prices) < 5:
        raise ValueError(f"Too few EC rows parsed: {len(prices)}")
    return prices


def fetch_cargopedia_prices():
    """Fetch Cargopedia European fuel table (includes BA and LPG)."""
    html = http_get("https://www.cargopedia.net/europe-fuel-prices").decode("utf-8", errors="replace")
    prices = {}
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", html, flags=re.S | re.I):
        tds = [re.sub(r"<[^>]+>", "", td).strip() for td in re.findall(r"<td[^>]*>(.*?)</td>", tr, flags=re.S | re.I)]
        if len(tds) >= 4:
            code = CARGO_COUNTRY_MAP.get(tds[0])
            if not code:
                continue
            entry = {}
            for key, raw_val in (("petrol95", tds[1]), ("diesel", tds[2]), ("lpg", tds[3])):
                try:
                    val = float(raw_val.replace(",", "."))
                    if 0.45 <= val <= 3.50:
                        entry[key] = round(val, 3)
                except ValueError:
                    pass
            if entry:
                prices[code] = entry
    return prices


def main():
    with open(LIVE_DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    changed = False

    # 1. Exchange rates (CNB primary, Frankfurter ECB fallback)
    try:
        new_rates = fetch_cnb_rates()
        print("Fetched CNB rates:", new_rates)
    except Exception as e:
        print("CNB fetch failed, trying Frankfurter ECB:", e)
        try:
            new_rates = fetch_frankfurter_rates()
            print("Fetched Frankfurter rates:", new_rates)
        except Exception as e2:
            print("Frankfurter fetch failed, keeping previous rates:", e2)
            new_rates = None

    if new_rates:
        if data.get("rates") != new_rates:
            data["rates"] = new_rates
            changed = True

    # 2. Fuel prices (EC Weekly Oil Bulletin + Cargopedia fallback/supplement)
    fuel_updated = False
    try:
        ec = fetch_ec_weekly_oil_bulletin()
        for cc, vals in ec.items():
            if cc in data["fuelPrices"]:
                data["fuelPrices"][cc]["petrol95"] = vals["petrol95"]
                data["fuelPrices"][cc]["diesel"] = vals["diesel"]
        fuel_updated = True
        data["fuelSource"] = "EK Weekly Oil Bulletin"
        print("Updated EU fuel prices from EC Weekly Oil Bulletin:", len(ec), "countries")
    except Exception as e:
        print("EC Weekly Oil Bulletin fetch skipped/failed:", e)

    try:
        cp = fetch_cargopedia_prices()
        for cc, vals in cp.items():
            if cc not in data["fuelPrices"]:
                continue
            # Fill non-EU (BA, ME) or all countries if EC didn't run
            if (not fuel_updated) or cc in ("BA", "ME"):
                if "petrol95" in vals:
                    data["fuelPrices"][cc]["petrol95"] = vals["petrol95"]
                if "diesel" in vals:
                    data["fuelPrices"][cc]["diesel"] = vals["diesel"]
            if "lpg" in vals and 0.55 <= vals["lpg"] <= 1.20:
                data["fuelPrices"][cc]["lpg"] = vals["lpg"]
        if cp:
            fuel_updated = True
            print("Supplemented fuel prices from Cargopedia:", len(cp), "countries")
    except Exception as e:
        print("Cargopedia fetch skipped/failed:", e)

    if fuel_updated:
        data["fuelDate"] = datetime.date.today().isoformat()
        changed = True

    if changed:
        data["updatedAt"] = datetime.date.today().isoformat()
        with open(LIVE_DATA_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print("Saved updated live-data.json")
    else:
        print("No changes to live-data.json")


if __name__ == "__main__":
    main()
