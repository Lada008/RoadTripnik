/* ==========================================================================
   RoadTripník – Odkud/Kam s GPS polohou a našeptávačem, "+ Cestovat přes",
   chytrý rádce tankování PHM, export do Mapy.com / Google Maps / Waze / GPX
   a 6 mobilních záložek.
   ========================================================================== */

(() => {
  'use strict';

  const DATA = window.ROADTRIPNIK_DATA;
  const STORAGE_CURRENT = 'roadtripnik_current_v3';
  const STORAGE_PREFS = 'roadtripnik_user_prefs_v1';
  const STORAGE_TRIPS = 'roadtripnik_saved_trips_v1';

  const safeStorage = (() => {
    const mem = {};
    return {
      get(k) { try { return window.localStorage.getItem(k); } catch { return mem[k] ?? null; } },
      set(k, v) { try { window.localStorage.setItem(k, v); } catch { mem[k] = v; } }
    };
  })();

  function loadUserPrefs() {
    const raw = safeStorage.get(STORAGE_PREFS);
    if (!raw) return {};
    try { const p = JSON.parse(raw); return p && typeof p === 'object' ? p : {}; } catch { return {}; }
  }

  function saveUserPrefsFromState(st) {
    if (!st) return;
    const prev = loadUserPrefs();
    const prefs = {
      ...prev,
      vehicleProfile: st.vehicleProfile,
      consumption: st.consumption,
      tankLiters: st.tankLiters,
      avgSpeed: st.avgSpeed,
      fuelType: st.fuelType,
      hasCzAnnual: Boolean(st.hasCzAnnual),
      hasTrailer: Boolean(st.hasTrailer),
      withDog: Boolean(st.withDog),
      withDrone: Boolean(st.withDrone),
      people: st.people,
      navAvoidCityCenters: Boolean(st.navAvoidCityCenters),
      tunnelsRoundTrip: Boolean(st.tunnelsRoundTrip),
      checklistDone: st.checklistDone || {}
    };
    safeStorage.set(STORAGE_PREFS, JSON.stringify(prefs));
  }

  // Unified searchable catalog (~260+ real Czech & EU places with GPS, highway bypass coords & country)
  const SEARCH_CATALOG = (() => {
    const items = [];
    const seen = new Set();
    const add = (name, sub, country, coords, kind, aliases = [], transitCoords = null, transitLabel = null, isExplicitStop = false) => {
      const key = `${name.toLowerCase()}_${country}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ name, sub, country, coords, kind, aliases, transitCoords, transitLabel, isExplicitStop });
    };
    DATA.PLACES_DB.forEach(p => add(p.name, p.region, p.country, p.coords, 'Město / obec', p.aliases || [], p.transitCoords || null, p.transitLabel || null, false));
    DATA.POIS.forEach(p => add(p.name, p.corridor, p.country, p.coords, 'Tip po cestě', [], null, null, true));
    DATA.CAMPS.forEach(c => add(c.name, c.region, c.country, c.coords, 'Kemp', [], null, null, true));
    DATA.RESTAURANTS.forEach(r => add(r.name, r.location || 'Restaurace po cestě', r.country, r.coords, 'Restaurace', [], null, null, true));
    return items;
  })();

  let liveMeta = {
    ratesDate: DATA.DEFAULT_RATES?.date || '2026-12-02',
    ratesSource: DATA.DEFAULT_RATES?.source || 'ČNB / ECB',
    fuelDate: DATA.FUEL_META?.date || '2026-12-03',
    fuelSource: DATA.FUEL_META?.source || 'EK Weekly Oil Bulletin',
    liveFetched: false
  };

  let osmCamps = []; // Dynamically fetched real campsites near destination & along route via OSM Overpass
  let liveRoutePolyline = { key: '', points: [] }; // Real OSRM driving polyline [lat, lon] for strict on-route filtering

  function createDefaultState() {
    const prefs = loadUserPrefs();
    const eurRate = DATA.DEFAULT_RATES?.EUR || 24.335;
    const plnRate = DATA.DEFAULT_RATES?.PLN || 5.502;
    const hufRate = DATA.DEFAULT_RATES?.HUF || 0.0663;
    const bamRate = DATA.DEFAULT_RATES?.BAM || (eurRate / 1.95583);
    const czPetrol = Number(((DATA.FUEL_PRICES.CZ.petrol95 || 1.523) * eurRate).toFixed(2));
    const atPetrol = Number((DATA.FUEL_PRICES.AT.petrol95 || 1.531).toFixed(2));
    const homeOrigin = prefs.homeOrigin || { name: 'Brno', country: 'CZ', coords: [49.1951, 16.6068] };
    const def = {
      activeTab: 'trasa',
      tipMode: 'pois',
      rulesCountry: 'CZ',
      navIncludeReturn: false,
      navAvoidCityCenters: typeof prefs.navAvoidCityCenters === 'boolean' ? prefs.navAvoidCityCenters : true,
      editingStageId: null,
      tripName: `${homeOrigin.name} → Starigrad-Paklenica`,
      roundTrip: true,
      origin: { ...homeOrigin },
      destination: { name: 'Starigrad-Paklenica', country: 'HR', coords: [44.2943, 15.4397] },
      viaPoints: [
        { id: 'via_plitvice', name: 'Plitvická jezera', country: 'HR', coords: [44.8654, 15.5820], poiId: 'poi_plitvice', isExplicitStop: true }
      ],
      countries: ['CZ', 'AT', 'SI', 'HR'],
      countriesManual: false,
      days: 8,
      people: prefs.people || 2,
      vehicleProfile: prefs.vehicleProfile || 'car',
      fuelType: prefs.fuelType || 'petrol95',
      tankLiters: prefs.tankLiters || 55,
      consumption: prefs.consumption || 6.5,
      avgSpeed: prefs.avgSpeed || 90,
      hasTrailer: Boolean(prefs.hasTrailer),
      withDog: Boolean(prefs.withDog),
      withDrone: Boolean(prefs.withDrone),
      fuelPriceCZK: czPetrol,
      fuelPriceEUR: atPetrol,
      fuelPricesManual: false,
      fuelCzRatio: 45,
      rateEUR: Number(eurRate.toFixed(2)),
      ratePLN: Number(plnRate.toFixed(2)),
      rateHUF: Number(hufRate.toFixed(4)),
      rateBAM: Number(bamRate.toFixed(2)),
      ratesManual: false,
      hasCzAnnual: Boolean(prefs.hasCzAnnual),
      tunnelsRoundTrip: typeof prefs.tunnelsRoundTrip === 'boolean' ? prefs.tunnelsRoundTrip : true,
      selectedTunnels: [],
      customFees: [],
      stages: [],
      perimeterKm: 25,
      poiCategory: 'all',
      campSort: 'relevance',
      campScope: 'all', // 'all' | 'dest' | 'route'
      campCountryFilter: 'all',
      campFilters: { rooftopTent: false, largePlots: false, dogFriendly: false },
      selectedCampId: 'camp_paklenica',
      selectedRestaurants: [],
      checklistDone: prefs.checklistDone || {},
      budget: {
        nights: 7,
        nightsManual: false,
        nightPriceEur: 42,
        foodPerPersonDayCzk: 650,
        activitiesEur: 80,
        reservePct: 10
      }
    };
    def.stages = buildStagesFromRoute(def);
    return def;
  }

  let state = loadCurrentState();
  let savedTrips = loadSavedTrips();
  let dragSrcIndex = null;
  let toastTimer = null;
  let onlineSearchTimers = {};

  function loadCurrentState() {
    const raw = safeStorage.get(STORAGE_CURRENT);
    if (!raw) return createDefaultState();
    try {
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      const merged = {
        ...def,
        ...parsed,
        origin: { ...def.origin, ...(parsed.origin || {}) },
        destination: { ...def.destination, ...(parsed.destination || {}) },
        campFilters: { ...def.campFilters, ...(parsed.campFilters || {}) },
        checklistDone: { ...def.checklistDone, ...(parsed.checklistDone || {}) },
        budget: { ...def.budget, ...(parsed.budget || {}) }
      };
      if (!merged.ratesManual) {
        merged.rateEUR = def.rateEUR;
        merged.ratePLN = def.ratePLN;
        merged.rateHUF = def.rateHUF;
        merged.rateBAM = def.rateBAM;
      }
      if (!merged.fuelPricesManual) {
        merged.fuelPriceCZK = def.fuelPriceCZK;
        merged.fuelPriceEUR = def.fuelPriceEUR;
      }
      if (typeof merged.navAvoidCityCenters !== 'boolean') merged.navAvoidCityCenters = true;
      if (!merged.campScope) merged.campScope = 'all';
      if (!Array.isArray(parsed.stages) || parsed.stages.length === 0) {
        merged.stages = buildStagesFromRoute(merged);
      }
      return merged;
    } catch {
      return createDefaultState();
    }
  }

  function persistCurrentState() {
    safeStorage.set(STORAGE_CURRENT, JSON.stringify(state));
    saveUserPrefsFromState(state);
  }
  function loadSavedTrips() {
    const raw = safeStorage.get(STORAGE_TRIPS);
    if (!raw) return [];
    try { const p = JSON.parse(raw); return Array.isArray(p) ? p : []; } catch { return []; }
  }
  function persistSavedTrips() { safeStorage.set(STORAGE_TRIPS, JSON.stringify(savedTrips)); }

  // =========================================================================
  // HELPERS & LOCAL CURRENCY ENGINE
  // =========================================================================
  function fmtNum(v, d = 0) { return (Number(v) || 0).toLocaleString('cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function fmtCZK(v) { return `${fmtNum(Math.round(v), 0)} Kč`; }
  function fmtEUR(v) { return `${fmtNum(v, 2)} €`; }
  function fmtCurr(amount, currCode, forceDecimals) {
    const meta = DATA.CURRENCIES?.[currCode] || DATA.CURRENCIES.EUR;
    const dec = typeof forceDecimals === 'number' ? forceDecimals : meta.decimals;
    const val = dec === 0 ? Math.round(Number(amount) || 0) : (Number(amount) || 0);
    return `${fmtNum(val, dec)} ${meta.symbol}`;
  }
  function getCountryCurrency(countryCode) {
    return DATA.COUNTRIES?.[countryCode]?.currency || 'EUR';
  }
  function getDestCurrency() {
    const destCc = state.destination?.country || state.countries[state.countries.length - 1] || 'CZ';
    return getCountryCurrency(destCc);
  }
  function currRateToCzk(currCode, rates) {
    if (currCode === 'CZK') return 1;
    if (currCode === 'PLN') return rates.PLN;
    if (currCode === 'HUF') return rates.HUF;
    if (currCode === 'BAM') return rates.BAM;
    return rates.EUR;
  }
  function czkToCurr(czk, currCode, rates) {
    return czk / Math.max(0.0001, currRateToCzk(currCode, rates));
  }
  function getApplicableTunnels() {
    const set = new Set(state.countries);
    return DATA.ALPINE_TUNNELS.filter(t => {
      const reqOk = !t.requiredCountries || t.requiredCountries.every(c => set.has(c));
      const anyOk = !t.anyOfCountries || t.anyOfCountries.some(c => set.has(c));
      return reqOk && anyOk;
    });
  }
  function fmtTime(hFloat) {
    const mins = Math.round((Number(hFloat) || 0) * 60);
    const h = Math.floor(mins / 60), m = mins % 60;
    return h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, '0')} min`;
  }
  function escapeHtml(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function normalizeStr(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2900);
  }

  // Haversine straight-line distance in km * calibrated European road factor
  function estimateRoadKm(coordsA, coordsB) {
    if (!coordsA || !coordsB) return 180;
    const toRad = d => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(coordsB[0] - coordsA[0]);
    const dLon = toRad(coordsB[1] - coordsA[1]);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(coordsA[0])) * Math.cos(toRad(coordsB[0])) * Math.sin(dLon / 2) ** 2;
    const airKm = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const factor = airKm < 60 ? 1.32 : 1.24;
    return Math.max(5, Math.round((airKm * factor) / 5) * 5);
  }

  function findNearestPlace(lat, lon) {
    let best = DATA.PLACES_DB[0];
    let bestDist = Infinity;
    for (const p of DATA.PLACES_DB) {
      const d = (p.coords[0] - lat) ** 2 + (p.coords[1] - lon) ** 2;
      if (d < bestDist) { bestDist = d; best = p; }
    }
    return best;
  }

  function airDistanceKm(a, b) {
    if (!a || !b) return Infinity;
    const toRad = d => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b[0] - a[0]);
    const dLon = toRad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function resolvePlaceByName(text, fallbackCoords, fallbackCountry) {
    const norm = normalizeStr(text);
    let catalogHit = null;
    if (norm) {
      catalogHit = SEARCH_CATALOG.find(p => normalizeStr(p.name) === norm || (p.aliases || []).some(a => normalizeStr(a) === norm)) ||
        SEARCH_CATALOG.find(p =>
          normalizeStr(p.name).includes(norm) ||
          norm.includes(normalizeStr(p.name)) ||
          (p.aliases || []).some(a => normalizeStr(a).includes(norm) || norm.includes(normalizeStr(a)))
        );
    }
    if (Array.isArray(fallbackCoords) && fallbackCoords.length === 2) {
      return {
        name: text,
        coords: fallbackCoords,
        transitCoords: catalogHit ? catalogHit.transitCoords : null,
        transitLabel: catalogHit ? catalogHit.transitLabel : null,
        isExplicitStop: catalogHit ? catalogHit.isExplicitStop : false,
        country: fallbackCountry || (catalogHit ? catalogHit.country : findNearestPlace(fallbackCoords[0], fallbackCoords[1]).country)
      };
    }
    if (catalogHit) {
      return {
        name: catalogHit.name,
        coords: catalogHit.coords,
        transitCoords: catalogHit.transitCoords || null,
        transitLabel: catalogHit.transitLabel || null,
        isExplicitStop: Boolean(catalogHit.isExplicitStop),
        country: catalogHit.country
      };
    }
    return { name: text, coords: null, transitCoords: null, transitLabel: null, isExplicitStop: false, country: fallbackCountry || 'CZ' };
  }

  // Pick highway/bypass coords for intermediate transit cities when navAvoidCityCenters is enabled
  function getEffectiveViaCoords(viaPt) {
    if (!viaPt) return { coords: null, isBypass: false, bypassLabel: null };
    const resolved = resolvePlaceByName(viaPt.name, viaPt.coords, viaPt.country);
    const explicitStop = Boolean(viaPt.poiId || viaPt.restId || viaPt.isExplicitStop || resolved.isExplicitStop);
    if (state.navAvoidCityCenters && !explicitStop) {
      if (viaPt.transitCoords || resolved.transitCoords) {
        return {
          coords: viaPt.transitCoords || resolved.transitCoords,
          isBypass: true,
          bypassLabel: viaPt.transitLabel || resolved.transitLabel || 'obchvat'
        };
      }
      if (viaPt.roadCoords) {
        return {
          coords: viaPt.roadCoords,
          isBypass: true,
          bypassLabel: viaPt.roadLabel || 'na hlavní trase'
        };
      }
    }
    return { coords: viaPt.coords || resolved.coords, isBypass: false, bypassLabel: null };
  }

  // Automatically infer countries along Origin -> Via Points -> Destination
  function inferCountriesForRoute(stObj) {
    const pts = [stObj.origin, ...(stObj.viaPoints || []), stObj.destination].filter(p => p && p.name);
    const rawCodes = pts.map(p => p.country).filter(c => c && DATA.COUNTRIES[c]);
    if (rawCodes.length === 0) return ['CZ', 'AT', 'SI', 'HR'];

    const expanded = [rawCodes[0]];
    for (let i = 0; i < rawCodes.length - 1; i++) {
      const a = rawCodes[i], b = rawCodes[i + 1];
      if (a !== b) {
        const direct = DATA.CORRIDOR_TRANSIT[`${a}-${b}`];
        const rev = DATA.CORRIDOR_TRANSIT[`${b}-${a}`];
        const mid = direct || (rev ? [...rev].reverse() : []);
        mid.forEach(code => {
          if (!expanded.includes(code)) expanded.push(code);
        });
        if (!expanded.includes(b)) expanded.push(b);
      }
    }
    return expanded;
  }

  function buildStagesFromRoute(stObj) {
    const speed = stObj.avgSpeed || 90;
    const viaNorm = (stObj.viaPoints || []).filter(v => v && v.name && v.name.trim()).map(v => {
      const resolved = resolvePlaceByName(v.name, v.coords, v.country);
      const explicitStop = Boolean(v.poiId || v.restId || v.isExplicitStop || resolved.isExplicitStop);
      const useBypass = (stObj.navAvoidCityCenters !== false) && !explicitStop;
      const effCoords = useBypass
        ? (v.transitCoords || resolved.transitCoords || v.roadCoords || v.coords || resolved.coords)
        : (v.coords || resolved.coords);
      return { ...v, effCoords, explicitStop };
    });
    const pts = [
      stObj.origin ? { ...stObj.origin, effCoords: stObj.origin.coords, isEndpoint: true } : null,
      ...viaNorm,
      stObj.destination ? { ...stObj.destination, effCoords: stObj.destination.coords, isEndpoint: true } : null
    ].filter(p => p && p.name && p.name.trim());

    if (pts.length < 2) return [];

    const stages = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const km = estimateRoadKm(a.effCoords, b.effCoords);
      const isLastLeg = i === pts.length - 2;
      stages.push({
        id: `st_auto_${i + 1}`,
        from: a.name,
        to: b.name,
        fromCoords: a.effCoords || null,
        toCoords: b.effCoords || null,
        fromIsVia: !a.isEndpoint && !a.explicitStop,
        toIsVia: !b.isEndpoint && !b.explicitStop,
        km,
        speed: km < 120 ? Math.min(speed, 75) : speed,
        poiId: b.poiId || null,
        restId: b.restId || null,
        note: b.note || (isLastLeg ? 'Příjezd do cíle cesty.' : `Průjezdní bod: ${b.name}.`)
      });
    }

    if (stObj.roundTrip) {
      const first = pts[0], last = pts[pts.length - 1];
      const retKm = estimateRoadKm(last.effCoords, first.effCoords);
      stages.push({
        id: 'st_auto_return',
        from: last.name,
        to: `${first.name} (zpáteční cesta)`,
        fromCoords: last.effCoords || null,
        toCoords: first.effCoords || null,
        km: retKm,
        speed,
        isReturn: true,
        note: 'Návrat zpět domů.'
      });
    }
    return stages;
  }

  // Snap custom online via-points (without hardcoded transitCoords) onto the main highway corridor via OSRM
  function snapViaPointsToRoadCorridorOnline() {
    if (!state.navAvoidCityCenters || typeof fetch !== 'function') return;
    if (!state.origin?.coords || !state.destination?.coords) return;

    const candidates = state.viaPoints.filter(v => {
      if (!v || !v.coords || v.poiId || v.restId || v.isExplicitStop) return false;
      const res = resolvePlaceByName(v.name, v.coords, v.country);
      if (res.isExplicitStop || v.transitCoords || res.transitCoords || v.roadCoords) return false;
      return true;
    });
    if (!candidates.length) return;

    // Fetch direct highway route from origin to destination to see if any via-town lies along the corridor
    const o = state.origin.coords, d = state.destination.coords;
    fetch(`https://router.project-osrm.org/route/v1/driving/${o[1].toFixed(5)},${o[0].toFixed(5)};${d[1].toFixed(5)},${d[0].toFixed(5)}?overview=full&geometries=geojson`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        const line = data?.routes?.[0]?.geometry?.coordinates;
        if (!Array.isArray(line) || line.length < 2) return;
        let updated = false;
        candidates.forEach(v => {
          let bestPt = null, bestKm = Infinity;
          for (let i = 0; i < line.length; i++) {
            const pt = [line[i][1], line[i][0]];
            const dist = airDistanceKm(v.coords, pt);
            if (dist < bestKm) { bestKm = dist; bestPt = pt; }
          }
          // If the main highway passes within 18 km of the town center, keep the waypoint ON that highway!
          if (bestPt && bestKm <= 18 && bestKm >= 0.4) {
            v.roadCoords = bestPt;
            v.roadLabel = `na tahu (${bestKm.toFixed(1)} km od centra)`;
            updated = true;
          }
        });
        if (updated) {
          state.stages = buildStagesFromRoute(state);
          updateAll();
        }
      })
      .catch(() => {});
  }

  function getRouteGeometryKey() {
    const viaPts = (state.viaPoints || []).map(v => getEffectiveViaCoords(v).coords).filter(Boolean);
    const pts = [state.origin?.coords, ...viaPts, state.destination?.coords].filter(Boolean);
    return pts.map(p => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join('|');
  }

  // Optional live OSRM road distance + exact motorway polyline upgrade (fails silently if offline)
  function tryRefineRoadDistancesOnline() {
    const viaPts = state.viaPoints.map(v => ({ ...v, eff: getEffectiveViaCoords(v).coords })).filter(v => v.eff);
    const pts = [
      state.origin?.coords ? { coords: state.origin.coords } : null,
      ...viaPts.map(v => ({ coords: v.eff })),
      state.destination?.coords ? { coords: state.destination.coords } : null
    ].filter(Boolean);
    if (pts.length < 2 || typeof fetch !== 'function') return;
    const reqKey = getRouteGeometryKey();
    const coordStr = pts.map(p => `${p.coords[1].toFixed(5)},${p.coords[0].toFixed(5)}`).join(';');
    fetch(`https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=simplified&geometries=geojson`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data || !data.routes || !data.routes[0] || !data.routes[0].legs) return;
        const route = data.routes[0];
        const legs = route.legs;
        legs.forEach((leg, i) => {
          if (state.stages[i] && !state.stages[i].isReturn && leg.distance > 0) {
            state.stages[i].km = Math.max(1, Math.round(leg.distance / 1000));
          }
        });
        if (state.roundTrip) {
          const retStage = state.stages.find(s => s.isReturn);
          const totalOut = legs.reduce((s, l) => s + l.distance, 0) / 1000;
          if (retStage && totalOut > 0) {
            retStage.km = Math.max(10, Math.round(totalOut));
          }
        }
        const geom = route.geometry?.coordinates;
        if (Array.isArray(geom) && geom.length >= 2 && reqKey === getRouteGeometryKey()) {
          const step = Math.max(1, Math.floor(geom.length / 120));
          const sampled = [];
          for (let i = 0; i < geom.length; i += step) sampled.push([geom[i][1], geom[i][0]]);
          const last = geom[geom.length - 1];
          if (sampled[sampled.length - 1][0] !== last[1] || sampled[sampled.length - 1][1] !== last[0]) {
            sampled.push([last[1], last[0]]);
          }
          liveRoutePolyline = { key: reqKey, points: sampled };
        }
        updateAll({ skipStagesRebuild: false });
      })
      .catch(() => { /* offline / sandbox fallback already active */ });
    snapViaPointsToRoadCorridorOnline();
  }

  // =========================================================================
  // LIVE AUTO-SYNC: KURZY MĚN (ECB/ČNB) & CENY PHM (live-data.json)
  // =========================================================================
  function syncAutoFuelInputsFromData() {
    if (state.fuelPricesManual) return;
    const fType = state.fuelType || 'petrol95';
    const rate = Math.max(1, Number(state.rateEUR) || 24.34);
    const czEur = DATA.FUEL_PRICES.CZ?.[fType] || 1.576;
    state.fuelPriceCZK = Number((czEur * rate).toFixed(2));
    const foreignCodes = state.countries.filter(c => c !== 'CZ' && DATA.FUEL_PRICES[c]);
    if (foreignCodes.length) {
      const cheapestForeign = Math.min(...foreignCodes.map(c => DATA.FUEL_PRICES[c][fType]));
      state.fuelPriceEUR = Number(cheapestForeign.toFixed(2));
    }
  }

  function formatIsoDateCs(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '';
    const [y, m, d] = iso.slice(0, 10).split('-');
    return `${Number(d)}. ${Number(m)}. ${y}`;
  }

  function fetchLiveRatesAndFuel(manualTrigger = false) {
    if (typeof fetch !== 'function') return;
    if (manualTrigger) {
      state.ratesManual = false;
      state.fuelPricesManual = false;
    }

    const hourBucket = Math.floor(Date.now() / (1000 * 60 * 30));
    const liveJsonPromise = fetch(`./live-data.json?v=${hourBucket}`)
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);

    const ecbPromise = fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CZK,PLN,HUF')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d && d.rates && d.rates.CZK && d.rates.PLN) {
          const eur = Number(d.rates.CZK);
          return {
            EUR: eur,
            PLN: eur / Number(d.rates.PLN),
            HUF: d.rates.HUF ? eur / Number(d.rates.HUF) : (DATA.DEFAULT_RATES?.HUF || 0.0663),
            BAM: eur / 1.95583,
            date: d.date,
            source: 'ECB (živý kurz)'
          };
        }
        return null;
      })
      .catch(() =>
        fetch('https://open.er-api.com/v6/latest/EUR')
          .then(r => (r.ok ? r.json() : null))
          .then(d => {
            if (d && d.rates && d.rates.CZK && d.rates.PLN) {
              const eur = Number(d.rates.CZK);
              return {
                EUR: eur,
                PLN: eur / Number(d.rates.PLN),
                HUF: d.rates.HUF ? eur / Number(d.rates.HUF) : (DATA.DEFAULT_RATES?.HUF || 0.0663),
                BAM: eur / 1.95583,
                date: new Date().toISOString().slice(0, 10),
                source: 'FX API (živý kurz)'
              };
            }
            return null;
          })
          .catch(() => null)
      );

    Promise.all([liveJsonPromise, ecbPromise]).then(([liveJson, ecbRates]) => {
      let didUpdate = false;

      if (liveJson && liveJson.fuelPrices) {
        Object.entries(liveJson.fuelPrices).forEach(([cc, vals]) => {
          if (DATA.FUEL_PRICES[cc] && vals) {
            if (vals.petrol95 > 0.4) DATA.FUEL_PRICES[cc].petrol95 = Number(vals.petrol95);
            if (vals.diesel > 0.4) DATA.FUEL_PRICES[cc].diesel = Number(vals.diesel);
            if (vals.lpg > 0.3) DATA.FUEL_PRICES[cc].lpg = Number(vals.lpg);
          }
        });
        if (liveJson.fuelDate) liveMeta.fuelDate = liveJson.fuelDate;
        if (liveJson.fuelSource) liveMeta.fuelSource = liveJson.fuelSource;
        didUpdate = true;
      }

      const bestRates = ecbRates || (liveJson && liveJson.rates ? liveJson.rates : null);
      if (bestRates && bestRates.EUR > 15 && bestRates.EUR < 40 && bestRates.PLN > 2 && bestRates.PLN < 12) {
        if (!state.ratesManual) {
          state.rateEUR = Number(bestRates.EUR.toFixed(2));
          state.ratePLN = Number(bestRates.PLN.toFixed(2));
          if (bestRates.HUF > 0.03 && bestRates.HUF < 0.15) state.rateHUF = Number(bestRates.HUF.toFixed(4));
          state.rateBAM = Number((bestRates.BAM || bestRates.EUR / 1.95583).toFixed(2));
        }
        liveMeta.ratesDate = bestRates.date || liveMeta.ratesDate;
        liveMeta.ratesSource = bestRates.source || liveMeta.ratesSource;
        liveMeta.liveFetched = true;
        didUpdate = true;
      }

      if (didUpdate) {
        syncAutoFuelInputsFromData();
        updateAll();
        if (manualTrigger) {
          showToast(`✓ Kurzy (${fmtNum(state.rateEUR, 2)} Kč/€, ${fmtNum(state.ratePLN, 2)} Kč/PLN) i ceny PHM aktualizovány.`);
        }
      } else if (manualTrigger) {
        showToast('Offline režim – použity vestavěné aktuální kurzy a ceny PHM.');
      }
    });
  }

  let lastOsmDestKey = '';

  function syncRouteAndRebuild(keepManualCountries = false) {
    const destKey = `${state.destination?.name || ''}_${state.destination?.country || ''}`;
    if (lastOsmDestKey && lastOsmDestKey !== destKey && osmCamps.length) {
      osmCamps = [];
      const stEl = document.getElementById('osm-camps-status');
      if (stEl) stEl.textContent = 'Kromě ověřených kempů lze dohledat živé kempy z OpenStreetMap přímo u vašeho cíle a v polovině trasy.';
    }
    lastOsmDestKey = destKey;
    if (!keepManualCountries) {
      state.countries = inferCountriesForRoute(state);
      state.countriesManual = false;
    }
    syncAutoFuelInputsFromData();
    state.stages = buildStagesFromRoute(state);
    state.tripName = `${state.origin.name || 'Start'} → ${state.destination.name || 'Cíl'}`;
    updateAll();
    tryRefineRoadDistancesOnline();
  }

  // =========================================================================
  // AUTOCOMPLETE (NAŠEPTÁVAČ – LOCAL INSTANT + ONLINE PHOTON AUGMENT)
  // =========================================================================
  function searchLocalPlaces(query) {
    const q = normalizeStr(query);
    if (!q) {
      return SEARCH_CATALOG.slice(0, 10);
    }
    const scored = [];
    for (const item of SEARCH_CATALOG) {
      const nName = normalizeStr(item.name);
      const nSub = normalizeStr(item.sub);
      const nAliases = (item.aliases || []).map(normalizeStr);
      let score = 0;
      if (nName.startsWith(q) || nAliases.some(a => a.startsWith(q))) score = 100;
      else if (nName.includes(q) || nAliases.some(a => a.includes(q))) score = 75;
      else if (nSub.includes(q)) score = 40;
      if (score > 0) scored.push({ item, score });
    }
    scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, 'cs'));
    return scored.slice(0, 8).map(x => x.item);
  }

  function renderAutocompleteDropdown(dropdownEl, results, onSelect, rawQuery = '') {
    const qTrim = rawQuery.trim();
    const listHtml = results.map((r, i) => `
      <button type="button" class="ac-item" data-ac-idx="${i}">
        <div>
          <div class="ac-item-name">${escapeHtml(r.name)}</div>
          <div class="ac-item-sub">${escapeHtml(r.sub || r.kind || '')}</div>
        </div>
        <span class="tag tag-forest mono">${escapeHtml(r.country || '?')}</span>
      </button>
    `).join('');

    const customHtml = (!results.length && qTrim.length >= 2) ? `
      <div style="padding:10px 12px;border-top:${results.length ? '1px solid var(--border)' : 'none'};">
        <div class="hint" style="margin-bottom:6px;">Vlastní obec/místo <strong>„${escapeHtml(qTrim)}“</strong> – zvolte zemi:</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${['CZ', 'HR', 'AT', 'SI', 'SK', 'IT', 'PL', 'HU', 'DE', 'BA', 'ME'].map(cc => `
            <button type="button" class="btn btn-xs btn-forest-soft" data-custom-cc="${cc}">${cc}</button>
          `).join('')}
        </div>
      </div>
    ` : '';

    dropdownEl.innerHTML = listHtml + customHtml;
    dropdownEl.classList.add('open');

    dropdownEl.querySelectorAll('.ac-item').forEach(btn => {
      btn.addEventListener('mousedown', e => {
        e.preventDefault();
        const picked = results[Number(btn.dataset.acIdx)];
        dropdownEl.classList.remove('open');
        onSelect(picked);
      });
    });

    dropdownEl.querySelectorAll('[data-custom-cc]').forEach(btn => {
      btn.addEventListener('mousedown', e => {
        e.preventDefault();
        const cc = btn.dataset.customCc;
        dropdownEl.classList.remove('open');
        onSelect({ name: qTrim, sub: 'Vlastní místo', country: cc, coords: null, kind: 'Vlastní' });
      });
    });
  }

  function fetchOnlineGeocode(qTrim) {
    // Try Photon first (fast, OSM-based, handles villages & streets), fallback to Nominatim
    return fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(qTrim)}&limit=5`)
      .then(r => (r.ok ? r.json() : null))
      .then(geo => {
        if (geo && Array.isArray(geo.features) && geo.features.length > 0) {
          return geo.features.map(f => {
            const p = f.properties || {};
            const [lon, lat] = f.geometry.coordinates;
            const cc = (p.countrycode || '').toUpperCase();
            const validCc = DATA.COUNTRIES[cc] ? cc : findNearestPlace(lat, lon).country;
            const label = p.name || p.city || qTrim;
            const sub = [p.city && p.city !== label ? p.city : '', p.state || p.country || ''].filter(Boolean).join(', ');
            return { name: label, sub: sub || 'OpenStreetMap', country: validCc, coords: [lat, lon], kind: 'Online' };
          });
        }
        return fetch(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(qTrim)}`)
          .then(r => (r.ok ? r.json() : []))
          .then(arr => (Array.isArray(arr) ? arr : []).map(item => {
            const lat = Number(item.lat), lon = Number(item.lon);
            const cc = (item.address?.country_code || '').toUpperCase();
            const validCc = DATA.COUNTRIES[cc] ? cc : findNearestPlace(lat, lon).country;
            const label = item.name || item.display_name.split(',')[0];
            const sub = item.display_name.split(',').slice(1, 3).join(',').trim();
            return { name: label, sub: sub || 'OpenStreetMap', country: validCc, coords: [lat, lon], kind: 'Online' };
          }));
      });
  }

  function attachAutocomplete(inputEl, dropdownEl, onSelect) {
    const runSearch = () => {
      const q = inputEl.value;
      const localRes = searchLocalPlaces(q);
      renderAutocompleteDropdown(dropdownEl, localRes, onSelect, q);

      const qTrim = q.trim();
      clearTimeout(onlineSearchTimers[dropdownEl.id]);
      if (qTrim.length >= 3 && typeof fetch === 'function') {
        onlineSearchTimers[dropdownEl.id] = setTimeout(() => {
          fetchOnlineGeocode(qTrim)
            .then(onlineItems => {
              if (!Array.isArray(onlineItems) || !onlineItems.length || document.activeElement !== inputEl) return;
              const merged = [...localRes];
              onlineItems.forEach(oi => {
                if (!merged.some(m => normalizeStr(m.name) === normalizeStr(oi.name) && m.country === oi.country)) {
                  merged.push(oi);
                }
              });
              renderAutocompleteDropdown(dropdownEl, merged.slice(0, 8), onSelect, q);
            })
            .catch(() => { /* offline / CSP sandbox – local catalog + custom picker already active */ });
        }, 260);
      }
    };

    inputEl.addEventListener('focus', runSearch);
    inputEl.addEventListener('input', runSearch);
    inputEl.addEventListener('blur', () => {
      setTimeout(() => dropdownEl.classList.remove('open'), 180);
    });
  }

  // GPS Geolocation for "Odkud"
  function detectGpsOrigin() {
    const btn = document.getElementById('btn-gps-origin');
    if (!navigator.geolocation) {
      showToast('Prohlížeč nepodporuje GPS polohu – vyberte město z našeptávače.');
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Hledám…';
    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const nearest = findNearestPlace(lat, lon);
        state.origin = {
          name: `Moje poloha (${nearest.name})`,
          country: nearest.country,
          coords: [lat, lon]
        };
        btn.disabled = false;
        btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg> Poloha`;
        syncRouteAndRebuild(false);
        showToast(`✓ Poloha zaměřena (${lat.toFixed(3)}, ${lon.toFixed(3)} · ${nearest.country}).`);

        // Optional reverse-geocode exact town name online
        if (typeof fetch === 'function') {
          fetch(`https://photon.komoot.io/reverse?lon=${lon.toFixed(5)}&lat=${lat.toFixed(5)}`)
            .then(r => (r.ok ? r.json() : null))
            .then(geo => {
              const p = geo?.features?.[0]?.properties;
              const city = p?.city || p?.town || p?.village || p?.name;
              const cc = (p?.countrycode || '').toUpperCase();
              if (city) {
                state.origin.name = `Moje poloha (${city})`;
                if (DATA.COUNTRIES[cc]) state.origin.country = cc;
                syncRouteAndRebuild(false);
              }
            })
            .catch(() => {});
        }
      },
      err => {
        btn.disabled = false;
        btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg> Poloha`;
        showToast('Polohu se nepodařilo získat (povolte GPS v prohlížeči nebo vyberte město z našeptávače).');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  // =========================================================================
  // NAVIGATION EXPORT (MAPY.COM, GOOGLE MAPS, WAZE, GPX)
  // =========================================================================
  function cleanPlaceLabel(s) {
    return String(s || '').replace(/^Oběd\/pauza:\s*/i, '').replace(/^Moje poloha \((.+)\)$/i, '$1').replace(/\s*\([A-Z]{2}\)\s*$/g, '').trim();
  }

  function collectRoutePoints(includeReturn) {
    const pts = [];
    const pushPt = (label, coords, opts = {}) => {
      const clean = cleanPlaceLabel(label);
      if (!clean) return;
      const resolved = resolvePlaceByName(clean, coords);
      let finalCoords = coords || resolved.coords;
      let isBypass = false;
      let bypassLabel = null;

      // For intermediate waypoints (not start & not final destination), keep transit cities ON the highway/bypass!
      if (opts.isIntermediate && state.navAvoidCityCenters && !opts.isExplicitStop && !resolved.isExplicitStop) {
        if (opts.transitCoords || resolved.transitCoords) {
          finalCoords = opts.transitCoords || resolved.transitCoords;
          isBypass = true;
          bypassLabel = opts.transitLabel || resolved.transitLabel || 'obchvat';
        } else if (opts.roadCoords) {
          finalCoords = opts.roadCoords;
          isBypass = true;
          bypassLabel = opts.roadLabel || 'na hlavní trase';
        }
      }

      const prev = pts[pts.length - 1];
      if (prev) {
        if (finalCoords && prev.coords && Math.abs(finalCoords[0] - prev.coords[0]) < 0.005 && Math.abs(finalCoords[1] - prev.coords[1]) < 0.005) return;
        if (normalizeStr(prev.label) === normalizeStr(clean)) return;
      }
      pts.push({ label: clean, coords: finalCoords, isBypass, bypassLabel });
    };

    const stList = includeReturn
      ? state.stages
      : state.stages.filter((s, idx) => !(s.isReturn || (idx === state.stages.length - 1 && state.stages.length > 1 && /zpáteční|návrat/i.test(`${s.to} ${s.note}`))));
    const activeStages = stList.length ? stList : state.stages;
    activeStages.forEach((st, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === activeStages.length - 1;
      if (isFirst && !/zajížďka/i.test(st.from)) {
        pushPt(st.from, st.fromCoords, { isIntermediate: false });
      }
      const matchedVia = state.viaPoints.find(v => normalizeStr(v.name) === normalizeStr(cleanPlaceLabel(st.to)));
      const isReturnEnd = Boolean(st.isReturn);
      const isIntermediate = !isLast && !isReturnEnd;
      pushPt(st.to, matchedVia ? matchedVia.coords : st.toCoords, {
        isIntermediate,
        isExplicitStop: Boolean(st.poiId || st.restId || (matchedVia && (matchedVia.poiId || matchedVia.restId || matchedVia.isExplicitStop))),
        transitCoords: matchedVia?.transitCoords || null,
        transitLabel: matchedVia?.transitLabel || null,
        roadCoords: matchedVia?.roadCoords || null,
        roadLabel: matchedVia?.roadLabel || null
      });
    });
    return pts;
  }

  function buildMapyRouteUrl(points) {
    const wc = points.filter(p => p.coords);
    if (wc.length >= 2) {
      const s = wc[0].coords, e = wc[wc.length - 1].coords, wps = wc.slice(1, -1).slice(0, 15);
      let url = `https://mapy.com/fnc/v1/route?mapset=traffic&routeType=car_fast_traffic&start=${s[1].toFixed(5)},${s[0].toFixed(5)}&end=${e[1].toFixed(5)},${e[0].toFixed(5)}`;
      if (wps.length) url += `&waypoints=${wps.map(p => `${p.coords[1].toFixed(5)},${p.coords[0].toFixed(5)}`).join(';')}`;
      return url;
    }
    if (wc.length === 1) return `https://mapy.com/fnc/v1/route?mapset=traffic&routeType=car_fast_traffic&end=${wc[0].coords[1].toFixed(5)},${wc[0].coords[0].toFixed(5)}&navigate=true`;
    return `https://mapy.com/fnc/v1/search?query=${encodeURIComponent(points[points.length - 1]?.label || 'Chorvatsko')}`;
  }

  function buildMapyPointUrl(label, coords) {
    const c = resolvePlaceByName(label, coords).coords;
    return c
      ? `https://mapy.com/fnc/v1/route?mapset=traffic&routeType=car_fast_traffic&end=${c[1].toFixed(5)},${c[0].toFixed(5)}&navigate=true`
      : `https://mapy.com/fnc/v1/search?query=${encodeURIComponent(cleanPlaceLabel(label))}`;
  }

  function buildGoogleRouteUrl(points) {
    if (!points.length) return 'https://www.google.com/maps';
    const fmt = p => (p.coords ? `${p.coords[0].toFixed(5)},${p.coords[1].toFixed(5)}` : p.label);
    if (points.length === 1) return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fmt(points[0]))}&travelmode=driving`;
    const wps = points.slice(1, -1).slice(0, 9).map(fmt);
    let url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(fmt(points[0]))}&destination=${encodeURIComponent(fmt(points[points.length - 1]))}&travelmode=driving`;
    if (wps.length) url += `&waypoints=${encodeURIComponent(wps.join('|'))}`;
    return url;
  }

  function buildGooglePointUrl(label, coords) {
    const c = resolvePlaceByName(label, coords).coords;
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(c ? `${c[0].toFixed(5)},${c[1].toFixed(5)}` : cleanPlaceLabel(label))}&travelmode=driving`;
  }

  function buildWazePointUrl(label, coords) {
    const c = resolvePlaceByName(label, coords).coords;
    return c
      ? `https://waze.com/ul?ll=${c[0].toFixed(5)}%2C${c[1].toFixed(5)}&navigate=yes`
      : `https://waze.com/ul?q=${encodeURIComponent(cleanPlaceLabel(label))}&navigate=yes`;
  }

  function downloadGpxFile() {
    const pts = collectRoutePoints(state.navIncludeReturn).filter(p => p.coords);
    if (!pts.length) { showToast('Žádné body v trase nemají GPS souřadnice.'); return; }
    const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="RoadTripnik" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>${xe(state.tripName || 'RoadTripnik')}</name></metadata>\n${pts.map((p, i) => `  <wpt lat="${p.coords[0].toFixed(6)}" lon="${p.coords[1].toFixed(6)}"><name>${xe(`${i + 1}. ${p.label}`)}</name></wpt>`).join('\n')}\n  <rte>\n    <name>${xe(state.tripName || 'RoadTripnik')}</name>\n${pts.map((p, i) => `    <rtept lat="${p.coords[0].toFixed(6)}" lon="${p.coords[1].toFixed(6)}"><name>${xe(`${i + 1}. ${p.label}`)}</name></rtept>`).join('\n')}\n  </rte>\n</gpx>\n`;
    const blob = new Blob([gpx], { type: 'application/gpx+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'roadtripnik-trasa.gpx'; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('✓ GPX trasa stažena (Mapy.com / Garmin / OsmAnd).');
  }

  // =========================================================================
  // CHYTRÝ RÁDCE TANKOVÁNÍ PHM (KDE NEJVÝHODNĚJI DOTANKOVAT)
  // =========================================================================
  function computeFuelAdvice(m) {
    const fType = state.fuelType || 'petrol95';
    const rate = m.rates.EUR;
    const cons = Math.max(1, Number(state.consumption) || 6.5);
    const tank = Math.max(20, Number(state.tankLiters) || 55);
    const safeRangeKm = Math.round(((tank * 0.82) / cons) * 100);
    const fullRangeKm = Math.round((tank / cons) * 100);

    const rows = state.countries.map(code => {
      const fp = DATA.FUEL_PRICES[code] || DATA.FUEL_PRICES.CZ;
      const eur = fp[fType];
      const czk = eur * rate;
      const hwCzk = (eur + fp.highwayExtra) * rate;
      const curr = getCountryCurrency(code);
      const localPrice = czkToCurr(czk, curr, m.rates);
      return {
        code,
        name: DATA.COUNTRIES[code].name,
        curr,
        localPrice,
        eur,
        czk,
        highwayExtraCzk: fp.highwayExtra * rate,
        hwCzk,
        tip: fp.tip
      };
    });

    const sorted = [...rows].sort((a, b) => a.eur - b.eur);
    const cheapest = sorted[0];
    const priciest = sorted[sorted.length - 1];
    const foreignOnly = sorted.filter(r => r.code !== 'CZ');
    const bestForeign = foreignOnly[0] || cheapest;

    const totalKm = m.totalKm;
    const refuelsNeeded = Math.max(0, Math.ceil(totalKm / Math.max(150, safeRangeKm)) - 1);
    const estSavingsCzk = Math.round(m.totalLiters * Math.max(0, priciest.czk - cheapest.czk));
    const highwayTrapCzk = Math.round(tank * Math.max(...rows.map(r => r.highwayExtraCzk)));

    const steps = [];
    const startCountry = state.countries[0];
    const startRow = rows.find(r => r.code === startCountry) || cheapest;

    if (startRow.code === cheapest.code || startRow.czk <= bestForeign.czk + 1.5) {
      steps.push(`<strong>1. Před odjezdem / u hranic (${startRow.name}):</strong> Natankujte plnou nádrž (${tank} l za cca <strong>${fmtNum(startRow.czk, 2)} Kč/l</strong>) – dojedete bezpečně cca <strong>${fmtNum(safeRangeKm)} km</strong>.`);
    } else {
      const chLocal = cheapest.curr === 'CZK' ? '' : ` (${fmtCurr(cheapest.localPrice, cheapest.curr)}/l)`;
      steps.push(`<strong>1. Výjezd (${startRow.name}):</strong> Stačí dojet do nejlevnější země <strong>${cheapest.name}</strong> (<strong>${fmtNum(cheapest.czk, 2)} Kč/l</strong>${chLocal}) a tam vzít plnou nádrž.`);
    }

    if (refuelsNeeded >= 1 && foreignOnly.length > 0) {
      const bfLocal = bestForeign.curr === 'CZK' ? '' : ` (${fmtCurr(bestForeign.localPrice, bestForeign.curr)}/l)`;
      steps.push(`<strong>2. Dotankování na cestě (po ~${fmtNum(safeRangeKm)} km):</strong> Nejlevněji v zahraničí natankujete v zemi <strong>${bestForeign.name}</strong> za cca <strong>${fmtNum(bestForeign.czk, 2)} Kč/l</strong>${bfLocal} – celkem cca <strong>${refuelsNeeded}× dotankování</strong>.`);
    } else if (refuelsNeeded === 0) {
      steps.push(`<strong>2. Celá cesta na jednu nádrž:</strong> Váš odhadovaný bezpečný dojezd (${fmtNum(safeRangeKm)} km) pokryje celou trasu (${fmtNum(totalKm)} km).`);
    }

    if (priciest && priciest.code !== cheapest.code && (priciest.czk - cheapest.czk >= 2 || priciest.highwayExtraCzk >= 6)) {
      steps.push(`<strong>Pozor na drahé úseky (${priciest.name}):</strong> Cena je zde <strong>${fmtNum(priciest.czk, 2)} Kč/l</strong> (na dálnici až ${fmtNum(priciest.hwCzk, 2)} Kč/l). Chytrým tankováním ušetříte až <strong>${fmtCZK(Math.max(estSavingsCzk, highwayTrapCzk))}</strong>.`);
    }

    return { rows, sorted, cheapest, priciest, bestForeign, safeRangeKm, fullRangeKm, tank, steps, estSavingsCzk };
  }

  // =========================================================================
  // CORE METRICS ENGINE
  // =========================================================================
  function computeMetrics() {
    const eurR = Math.max(1, Number(state.rateEUR) || DATA.DEFAULT_RATES.EUR || 24.34);
    const rates = {
      CZK: 1,
      EUR: eurR,
      PLN: Math.max(0.5, Number(state.ratePLN) || DATA.DEFAULT_RATES.PLN || 5.50),
      HUF: Math.max(0.01, Number(state.rateHUF) || DATA.DEFAULT_RATES.HUF || 0.0663),
      BAM: Math.max(1, Number(state.rateBAM) || (eurR / 1.95583))
    };
    const destCurrency = getDestCurrency();
    const days = Math.max(1, Number(state.days) || 1);
    const people = Math.max(1, Number(state.people) || 1);
    const cons = Math.max(0.1, Number(state.consumption) || 6.5);
    const czShare = Math.min(100, Math.max(0, Number(state.fuelCzRatio) || 0)) / 100;
    const abroadShare = 1 - czShare;
    const priceCz = Math.max(0, Number(state.fuelPriceCZK) || 0);
    const priceAbroadCzk = Math.max(0, Number(state.fuelPriceEUR) || 0) * rates.EUR;
    const blended = czShare * priceCz + abroadShare * priceAbroadCzk;

    let totalKm = 0, totalHours = 0;
    const stageDetails = state.stages.map(st => {
      const km = Math.max(0, Number(st.km) || 0);
      const speed = Math.max(15, Number(st.speed) || state.avgSpeed || 80);
      const hours = km / speed, liters = (km / 100) * cons, costCZK = liters * blended;
      totalKm += km; totalHours += hours;
      return { ...st, km, speed, hours, liters, costCZK, costEUR: costCZK / rates.EUR };
    });

    const totalLiters = (totalKm / 100) * cons;
    const litersCz = totalLiters * czShare, litersAbroad = totalLiters * abroadShare;
    const fuelCostCZK = litersCz * priceCz + litersAbroad * priceAbroadCzk, fuelCostEUR = fuelCostCZK / rates.EUR;

    const tollOpts = {
      hasCzAnnual: state.hasCzAnnual,
      destCoords: state.destination?.coords || null,
      roundTrip: state.roundTrip
    };
    const countryTolls = state.countries.map(code => ({
      code,
      name: DATA.COUNTRIES[code].name,
      currency: getCountryCurrency(code),
      ...DATA.COUNTRIES[code].calcToll(days, state.hasTrailer, rates, tollOpts)
    }));

    const mult = state.tunnelsRoundTrip ? 2 : 1;
    const applicableTunnels = getApplicableTunnels();
    const tunnelTolls = applicableTunnels.filter(t => state.selectedTunnels.includes(t.id)).map(t => {
      const curr = t.currency || 'EUR';
      const baseOneWay = typeof t.oneWayAmount === 'number' ? t.oneWayAmount : (t.oneWayEur || 0);
      const unitLocal = baseOneWay + (state.hasTrailer ? (t.trailerExtraOneWay || 0) : 0);
      const totalLocal = unitLocal * mult;
      const totalCzk = totalLocal * currRateToCzk(curr, rates);
      return { ...t, currency: curr, unitLocal, totalLocal, totalCzk, totalEur: totalCzk / rates.EUR };
    });

    const customFeeItems = state.customFees.map(f => {
      const raw = Math.max(0, Number(f.amount) || 0) * (f.roundTrip ? 2 : 1);
      const czk = raw * currRateToCzk(f.currency || 'EUR', rates);
      return { ...f, totalRaw: raw, totalCzk: czk, totalEur: czk / rates.EUR };
    });

    const tollsTotalCzk = countryTolls.reduce((s, x) => s + x.amountCZK, 0) +
      tunnelTolls.reduce((s, x) => s + x.totalCzk, 0) +
      customFeeItems.reduce((s, x) => s + x.totalCzk, 0);
    const tollsTotalEur = tollsTotalCzk / rates.EUR;
    const tollsTotalDest = czkToCurr(tollsTotalCzk, destCurrency, rates);

    const accomEur = Math.max(0, Number(state.budget.nights) || 0) * Math.max(0, Number(state.budget.nightPriceEur) || 0);
    const accomCzk = accomEur * rates.EUR;
    const foodCzk = days * people * Math.max(0, Number(state.budget.foodPerPersonDayCzk) || 0), foodEur = foodCzk / rates.EUR;
    const activitiesEur = Math.max(0, Number(state.budget.activitiesEur) || 0), activitiesCzk = activitiesEur * rates.EUR;
    const subtotalCzk = fuelCostCZK + tollsTotalCzk + accomCzk + foodCzk + activitiesCzk;
    const reserveCzk = subtotalCzk * (Math.max(0, Math.min(50, Number(state.budget.reservePct) || 0)) / 100), reserveEur = reserveCzk / rates.EUR;
    const grandTotalCzk = subtotalCzk + reserveCzk, grandTotalEur = grandTotalCzk / rates.EUR;

    return {
      rates, destCurrency, days, people, stageDetails, totalKm, totalHours, totalLiters, litersCz, litersAbroad,
      fuelCostCZK, fuelCostEUR, countryTolls, applicableTunnels, tunnelTolls, customFeeItems,
      tollsTotalCzk, tollsTotalEur, tollsTotalDest,
      accomCzk, accomEur, foodCzk, foodEur, activitiesCzk, activitiesEur, reserveCzk, reserveEur,
      grandTotalCzk, grandTotalEur,
      grandTotalDest: czkToCurr(grandTotalCzk, destCurrency, rates),
      perPersonCzk: grandTotalCzk / people,
      perPersonEur: grandTotalEur / people,
      perPersonDest: czkToCurr(grandTotalCzk / people, destCurrency, rates)
    };
  }

  // =========================================================================
  // RENDERERS
  // =========================================================================
  function setInputIfNotFocused(id, val) { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = val; }
  function syncEquipToggle(cId, lId, v) { const c = document.getElementById(cId), l = document.getElementById(lId); if (c) c.checked = Boolean(v); if (l) l.classList.toggle('checked', Boolean(v)); }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.app-tab').forEach(b => {
      const a = b.dataset.tab === tabName;
      b.classList.toggle('active', a);
      b.setAttribute('aria-selected', String(a));
    });
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tabName}`));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    persistCurrentState();
  }

  function renderHeaderAndLiveStrip(m) {
    document.getElementById('live-route-pill').textContent = state.countries.join(' → ');
    document.getElementById('tel-km').textContent = `${fmtNum(m.totalKm)} km`;
    document.getElementById('tel-time').textContent = fmtTime(m.totalHours);
    document.getElementById('tel-total').textContent = fmtCZK(m.grandTotalCzk);
    document.getElementById('tel-pp').textContent = `(${fmtNum(Math.round(m.perPersonCzk))} Kč/os.)`;
    document.getElementById('badge-stages').textContent = String(state.stages.length);
    document.getElementById('badge-tolls').textContent = m.destCurrency === 'CZK'
      ? fmtCZK(m.tollsTotalCzk)
      : (m.tollsTotalCzk === 0 ? '0 Kč' : fmtCurr(m.tollsTotalDest, m.destCurrency, 0));
    document.getElementById('badge-rules').textContent = String(state.countries.length);
  }

  function renderViaList() {
    const viaContainer = document.getElementById('via-list');
    viaContainer.innerHTML = state.viaPoints.map((v, idx) => {
      const eff = getEffectiveViaCoords(v);
      const pillText = eff.isBypass ? `${v.country || '?'} · obchvat` : (v.country || '?');
      return `
        <div class="place-row" data-via-row="${v.id}">
          <span class="place-dot via" title="${eff.isBypass ? escapeHtml(`Průjezd po obchvatu (${eff.bypassLabel})`) : 'Cestovat přes'}"></span>
          <div class="autocomplete-wrap">
            <input type="text" class="ac-input ${eff.isBypass ? 'has-bypass-pill' : ''}" id="via-inp-${v.id}" data-via-id="${v.id}" value="${escapeHtml(v.name)}" placeholder="Cestovat přes… (město, soutěska, městečko)" autocomplete="off" />
            <span class="ac-country-pill ${eff.isBypass ? 'is-bypass' : ''}" title="${eff.isBypass ? escapeHtml(eff.bypassLabel) : ''}">${escapeHtml(pillText)}</span>
            <div class="ac-dropdown" id="ac-via-${v.id}" role="listbox"></div>
          </div>
          <div style="display:flex;gap:4px;">
            ${idx > 0 ? `<button type="button" class="btn btn-xs" data-via-move="up" data-idx="${idx}" aria-label="Nahoru">↑</button>` : ''}
            ${idx < state.viaPoints.length - 1 ? `<button type="button" class="btn btn-xs" data-via-move="down" data-idx="${idx}" aria-label="Dolů">↓</button>` : ''}
            <button type="button" class="btn btn-xs btn-danger-ghost" data-via-remove="${v.id}" aria-label="Odebrat">×</button>
          </div>
        </div>
      `;
    }).join('');

    state.viaPoints.forEach(v => {
      const inp = document.getElementById(`via-inp-${v.id}`);
      const dd = document.getElementById(`ac-via-${v.id}`);
      if (!inp || !dd) return;
      attachAutocomplete(inp, dd, picked => {
        v.name = picked.name;
        v.country = picked.country;
        v.coords = picked.coords;
        v.transitCoords = picked.transitCoords || null;
        v.transitLabel = picked.transitLabel || null;
        v.isExplicitStop = Boolean(picked.isExplicitStop);
        v.roadCoords = null;
        v.roadLabel = null;
        inp.value = picked.name;
        syncRouteAndRebuild(false);
      });
      inp.addEventListener('change', () => {
        const res = resolvePlaceByName(inp.value);
        v.name = inp.value.trim();
        v.coords = res.coords;
        v.country = res.country;
        v.transitCoords = res.transitCoords || null;
        v.transitLabel = res.transitLabel || null;
        v.isExplicitStop = Boolean(res.isExplicitStop);
        v.roadCoords = null;
        v.roadLabel = null;
        syncRouteAndRebuild(false);
      });
    });
  }

  function renderFuelAdvisor(m) {
    const advice = computeFuelAdvice(m);
    const fuelNames = { petrol95: 'Benzín 95', diesel: 'Nafta (Diesel)', lpg: 'LPG' };

    document.querySelectorAll('[data-fuel-type]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.fuelType === state.fuelType);
    });

    document.getElementById('fuel-advisor-sub').textContent = `${fuelNames[state.fuelType]} · nádrž ${advice.tank} l · bezpečný dojezd cca ${fmtNum(advice.safeRangeKm)} km (max. ${fmtNum(advice.fullRangeKm)} km).`;
    const destCurr = m.destCurrency;
    const rateSummary = destCurr === 'PLN'
      ? `${fmtNum(m.rates.PLN, 2)} Kč/zł · ${fmtNum(m.rates.EUR, 2)} Kč/€`
      : destCurr === 'HUF'
        ? `${fmtNum(m.rates.HUF * 100, 2)} Kč/100 Ft · ${fmtNum(m.rates.EUR, 2)} Kč/€`
        : `${fmtNum(m.rates.EUR, 2)} Kč/€`;
    const metaEl = document.getElementById('fuel-live-meta');
    if (metaEl) {
      metaEl.innerHTML = `${liveMeta.liveFetched ? '✓ Živá data' : 'Aktuální data'}: kurzy <strong class="mono">${rateSummary}</strong> (${escapeHtml(liveMeta.ratesSource)}, ${escapeHtml(formatIsoDateCs(liveMeta.ratesDate))}) · PHM ${escapeHtml(formatIsoDateCs(liveMeta.fuelDate))}.`;
    }
    const advStatusEl = document.getElementById('live-rates-status');
    if (advStatusEl) {
      advStatusEl.innerHTML = `${state.ratesManual || state.fuelPricesManual ? 'Částečně ručně upraveno' : '✓ Automaticky aktualizováno'} · <span class="mono">${fmtNum(m.rates.EUR, 2)} Kč/€ · ${fmtNum(m.rates.PLN, 2)} Kč/zł · ${fmtNum(m.rates.HUF * 100, 2)} Kč/100 Ft</span> (${escapeHtml(liveMeta.ratesSource)})`;
    }

    document.getElementById('refuel-plan-box').innerHTML = advice.steps.map(s => `
      <div class="refuel-step">
        <span style="color:var(--accent-forest);font-weight:700;">▸</span>
        <div>${s}</div>
      </div>
    `).join('');

    const maxCzk = Math.max(...advice.rows.map(r => r.czk), 1);
    document.getElementById('fuel-price-rows').innerHTML = advice.rows.map(r => {
      const isBest = r.code === advice.cheapest.code;
      const isExp = advice.rows.length > 1 && r.code === advice.priciest.code && (r.czk - advice.cheapest.czk >= 1.5);
      const pct = Math.min(100, Math.max(25, (r.czk / maxCzk) * 100));
      const localSub = r.curr === 'CZK' ? '' : ` <span class="hint">(${fmtCurr(r.localPrice, r.curr)}/l)</span>`;
      return `
        <div class="fuel-price-row ${isBest ? 'best' : isExp ? 'expensive' : ''}">
          <div class="fuel-row-top">
            <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
              <span class="country-badge">${r.code}</span>
              <strong>${escapeHtml(r.name)}</strong>
              ${isBest ? '<span class="tag tag-forest">NEJLEVNĚJŠÍ NA TRASE</span>' : ''}
              ${isExp ? '<span class="tag tag-terra">DRAHÉ – NETANKOVAT</span>' : ''}
            </div>
            <div class="mono" style="text-align:right;">
              <strong style="font-size:0.96rem;">${fmtNum(r.czk, 2)} Kč/l</strong>${localSub}
            </div>
          </div>
          <div class="fuel-bar-track"><div class="fuel-bar-fill" style="width:${pct.toFixed(1)}%;"></div></div>
          <div class="hint">${escapeHtml(r.tip)}</div>
        </div>
      `;
    }).join('');
  }

  function renderTab1Trasa(m) {
    setInputIfNotFocused('input-origin', state.origin.name);
    setInputIfNotFocused('input-dest', state.destination.name);
    document.getElementById('origin-country-pill').textContent = state.origin.country || '?';
    document.getElementById('dest-country-pill').textContent = state.destination.country || '?';
    document.getElementById('chk-roundtrip-trip').checked = state.roundTrip;
    document.getElementById('route-distance-badge').textContent = `Trasa: ~${fmtNum(m.totalKm)} km (${fmtTime(m.totalHours)})`;
    document.getElementById('countries-inline-summary').textContent = state.countries.join(' → ');

    if (!document.activeElement || !document.activeElement.id.startsWith('via-inp-')) {
      renderViaList();
    }

    // Country chain inside collapsible details
    document.getElementById('route-chain').innerHTML = state.countries.map((code, idx) => {
      const c = DATA.COUNTRIES[code], isDest = idx === state.countries.length - 1 && state.countries.length > 1;
      return `
        ${idx > 0 ? '<span class="route-arrow">→</span>' : ''}
        <div class="country-chip ${isDest ? 'dest' : ''}" draggable="true" data-idx="${idx}">
          <span class="mono" style="font-weight:700;">${c.code}</span>
          <span>${c.name}</span>
          ${idx > 0 ? `<button type="button" class="chip-ctrl" data-action="move-left" data-idx="${idx}">←</button>` : ''}
          ${idx < state.countries.length - 1 ? `<button type="button" class="chip-ctrl" data-action="move-right" data-idx="${idx}">→</button>` : ''}
          ${state.countries.length > 1 ? `<button type="button" class="chip-ctrl" data-action="remove-country" data-code="${c.code}">×</button>` : ''}
        </div>
      `;
    }).join('');

    const unused = DATA.ALL_COUNTRIES.filter(c => !state.countries.includes(c));
    document.getElementById('country-pool').innerHTML = unused.length
      ? unused.map(code => `<button type="button" class="country-add-btn" data-add-country="${code}">+ <span class="mono">${code}</span> ${DATA.COUNTRIES[code].name}</button>`).join('')
      : '<span class="hint">Všechny země jsou v trase.</span>';

    setInputIfNotFocused('input-days', state.days);
    setInputIfNotFocused('input-people', state.people);
    setInputIfNotFocused('input-consumption', state.consumption);
    setInputIfNotFocused('input-tank', state.tankLiters);
    setInputIfNotFocused('input-speed', state.avgSpeed);
    setInputIfNotFocused('input-fuel-czk', state.fuelPriceCZK);
    setInputIfNotFocused('input-fuel-eur', state.fuelPriceEUR);
    setInputIfNotFocused('input-fuel-ratio', state.fuelCzRatio);
    setInputIfNotFocused('input-rate-eur', state.rateEUR);
    setInputIfNotFocused('input-rate-pln', state.ratePLN);

    document.querySelectorAll('.vehicle-btn').forEach(b => b.classList.toggle('active', b.dataset.profile === state.vehicleProfile));
    syncEquipToggle('chk-trailer', 'lbl-trailer', state.hasTrailer);
    syncEquipToggle('chk-dog', 'lbl-dog', state.withDog);
    syncEquipToggle('chk-drone', 'lbl-drone', state.withDrone);

    document.getElementById('ratio-cz-label').textContent = `${state.fuelCzRatio} % tankování v ČR`;
    document.getElementById('ratio-abroad-label').textContent = `${100 - state.fuelCzRatio} % v zahraničí`;
    document.getElementById('adv-summary-text').textContent = `${fmtNum(state.consumption, 1)} l · nádrž ${state.tankLiters} l · ${fmtNum(state.fuelPriceCZK, 2)} Kč · ${fmtNum(state.rateEUR, 2)} Kč/€`;

    // Navigation export URLs
    const bypassChk = document.getElementById('chk-nav-bypass');
    if (bypassChk) bypassChk.checked = state.navAvoidCityCenters;
    document.getElementById('chk-nav-roundtrip').checked = state.navIncludeReturn;
    const pts = collectRoutePoints(state.navIncludeReturn);
    const mUrl = buildMapyRouteUrl(pts), gUrl = buildGoogleRouteUrl(pts);
    document.getElementById('link-export-mapy').href = mUrl;
    document.getElementById('link-export-gmaps').href = gUrl;
    document.getElementById('modal-link-mapy').href = mUrl;
    document.getElementById('modal-link-gmaps').href = gUrl;
    document.getElementById('nav-export-subtitle').textContent = pts.length
      ? `Trasa (${pts.length} bodů): ${pts.map(p => p.isBypass ? `${p.label} (${p.bypassLabel})` : p.label).join(' → ')}`
      : 'Zadejte start a cíl pro export do navigace.';
    document.getElementById('nav-modal-summary').textContent = `${pts.length} bodů · ${state.navAvoidCityCenters ? 'průjezdy po obchvatu' : 'přesná centra'} · ${state.navIncludeReturn ? 'tam i zpět' : 'cesta tam'}`;

    const wStops = pts.slice(1);
    document.getElementById('modal-waze-stops').innerHTML = wStops.length
      ? wStops.map((pt, i) => `
          <div class="waze-stop-row">
            <div><span class="stage-num" style="margin-right:6px;">${String(i + 1).padStart(2, '0')}</span><strong>${escapeHtml(pt.label)}</strong>${pt.isBypass ? ` <span class="tag tag-forest" style="margin-left:4px;">${escapeHtml(pt.bypassLabel)}</span>` : ''}</div>
            <a href="${buildWazePointUrl(pt.label, pt.coords)}" target="_blank" rel="noopener" class="btn btn-xs nav-btn-waze">Waze →</a>
          </div>
        `).join('')
      : '<div class="hint">Přidejte cíl cesty.</div>';

    renderFuelAdvisor(m);
    renderStagesTimeline(m);
  }

  function renderStagesTimeline(m) {
    const container = document.getElementById('stages-timeline');
    container.innerHTML = !m.stageDetails.length
      ? '<div class="empty-state">Zadejte start a cíl cesty výše.</div>'
      : m.stageDetails.map((st, idx) => {
          const isEd = state.editingStageId === st.id;
          const mapyLeg = buildMapyRouteUrl([
            { label: cleanPlaceLabel(st.from), coords: resolvePlaceByName(st.from, st.fromCoords).coords },
            { label: cleanPlaceLabel(st.to), coords: resolvePlaceByName(st.to, st.toCoords).coords }
          ]);
          return `
            <article class="stage-card" data-stage-card="${st.id}">
              <div class="stage-card-top">
                <div class="stage-route-title">
                  <span class="stage-num">${String(idx + 1).padStart(2, '0')}</span>
                  <span class="stage-cities">${escapeHtml(st.from)} → ${escapeHtml(st.to)}</span>
                </div>
                <div class="stage-stats-pills">
                  <span class="tag mono" data-st-km="${st.id}">${fmtNum(st.km)} km</span>
                  <span class="tag mono" data-st-time="${st.id}">${fmtTime(st.hours)}</span>
                  <span class="tag tag-forest mono" data-st-fuel="${st.id}">${fmtCZK(st.costCZK)}</span>
                </div>
              </div>
              ${st.note ? `<p class="stage-note-line">${escapeHtml(st.note)}</p>` : ''}
              <div class="stage-card-actions">
                <div class="stage-nav-links">
                  <a href="${mapyLeg}" target="_blank" rel="noopener" class="btn btn-xs btn-forest-soft">Mapy.com</a>
                  <a href="${buildGooglePointUrl(st.to, st.toCoords)}" target="_blank" rel="noopener" class="btn btn-xs">Google</a>
                  <a href="${buildWazePointUrl(st.to, st.toCoords)}" target="_blank" rel="noopener" class="btn btn-xs">Waze</a>
                </div>
                <div style="display:flex;gap:5px;align-items:center;">
                  <button type="button" class="btn btn-xs" data-stage-edit="${st.id}">${isEd ? 'Hotovo' : 'Upravit'}</button>
                  <button type="button" class="btn btn-xs" data-stage-move="up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" class="btn btn-xs" data-stage-move="down" data-idx="${idx}" ${idx === state.stages.length - 1 ? 'disabled' : ''}>↓</button>
                  <button type="button" class="btn btn-xs btn-danger-ghost" data-stage-delete="${st.id}">×</button>
                </div>
              </div>
              ${isEd ? `
                <div class="stage-edit-panel">
                  <div><label class="section-label">Odkud</label><input type="text" data-stage-field="from" data-stage-id="${st.id}" value="${escapeHtml(st.from)}" /></div>
                  <div><label class="section-label">Kam</label><input type="text" data-stage-field="to" data-stage-id="${st.id}" value="${escapeHtml(st.to)}" /></div>
                  <div><label class="section-label">Km</label><input type="number" min="0" step="1" data-stage-field="km" data-stage-id="${st.id}" value="${st.km}" /></div>
                  <div><label class="section-label">km/h</label><input type="number" min="20" max="150" step="1" data-stage-field="speed" data-stage-id="${st.id}" value="${st.speed}" /></div>
                  <div class="stage-edit-note"><label class="section-label">Poznámka</label><input type="text" data-stage-field="note" data-stage-id="${st.id}" value="${escapeHtml(st.note)}" /></div>
                </div>
              ` : ''}
            </article>
          `;
        }).join('');
    updateStageSummaryPills(m);
  }

  function updateStageSummaryPills(m) {
    m.stageDetails.forEach(st => {
      const a = document.querySelector(`[data-st-km="${st.id}"]`);
      const b = document.querySelector(`[data-st-time="${st.id}"]`);
      const c = document.querySelector(`[data-st-fuel="${st.id}"]`);
      if (a) a.textContent = `${fmtNum(st.km)} km`;
      if (b) b.textContent = fmtTime(st.hours);
      if (c) c.textContent = fmtCZK(st.costCZK);
    });
    document.getElementById('stages-total-km').textContent = `${fmtNum(m.totalKm)} km`;
    document.getElementById('stages-total-time').textContent = fmtTime(m.totalHours);
    document.getElementById('stages-total-fuel').textContent = `${fmtCZK(m.fuelCostCZK)} (${fmtNum(m.totalLiters, 1)} l)`;
  }

  function renderTab2Myto(m) {
    document.getElementById('tolls-total-czk').textContent = fmtCZK(m.tollsTotalCzk);
    const daysWord = m.days === 1 ? 'den' : m.days <= 4 ? 'dny' : 'dní';
    const destSub = m.destCurrency === 'CZK'
      ? `automaticky pro ${m.days} ${daysWord}`
      : `${fmtCurr(m.tollsTotalDest, m.destCurrency)} · automaticky pro ${m.days} ${daysWord}`;
    document.getElementById('tolls-total-eur').textContent = destSub;
    document.getElementById('tolls-trailer-pill').innerHTML = state.hasTrailer
      ? '<span class="tag tag-terra" style="background:#FFF;border-color:#FFF;">Aktivní sazby: přívěs / >3,5 t</span>'
      : '<span class="tag" style="background:rgba(255,255,255,0.16);color:#FFF;border-color:rgba(255,255,255,0.3);">Běžný vůz do 3,5 t</span>';

    document.getElementById('tolls-country-list').innerHTML = m.countryTolls.map(item => {
      const localCurr = item.currency || getCountryCurrency(item.code);
      const localAmt = typeof item.amountLocal === 'number' ? item.amountLocal : czkToCurr(item.amountCZK, localCurr, m.rates);
      const subLine = localCurr === 'CZK'
        ? (item.amountCZK === 0 ? 'Zdarma' : 'Česká koruna')
        : (localAmt === 0 ? `0 ${DATA.CURRENCIES[localCurr].symbol} (Zdarma)` : fmtCurr(localAmt, localCurr));
      return `
        <div class="toll-card-row">
          <div class="toll-card-left">
            <span class="country-badge">${item.code}</span>
            <div>
              <div style="font-weight:700;font-size:0.94rem;">${escapeHtml(item.name)} – ${escapeHtml(item.label)}</div>
              <div class="hint" style="margin-top:2px;">${escapeHtml(item.detail)}</div>
              ${item.surchargeNote ? `<div style="margin-top:5px;"><span class="tag tag-terra">Přívěs / >3,5 t</span> <span style="font-size:0.78rem;color:var(--accent-terra-hover);">${escapeHtml(item.surchargeNote)}</span></div>` : ''}
              ${item.code === 'CZ' ? `<label style="display:inline-flex;align-items:center;gap:6px;margin-top:6px;font-size:0.78rem;color:var(--text-secondary);cursor:pointer;"><input type="checkbox" id="chk-cz-annual" ${state.hasCzAnnual ? 'checked' : ''} style="width:15px;height:15px;accent-color:var(--accent-forest);" />Mám už roční CZ známku (0 Kč)</label>` : ''}
            </div>
          </div>
          <div class="toll-card-price">
            <div style="font-weight:700;font-size:0.95rem;">${fmtCZK(item.amountCZK)}</div>
            <div class="hint">${escapeHtml(subLine)}</div>
          </div>
        </div>
      `;
    }).join('');

    const czChk = document.getElementById('chk-cz-annual');
    if (czChk) czChk.addEventListener('change', e => { state.hasCzAnnual = e.target.checked; updateAll(); });

    // Route-filtered tunnels / ferries / private motorway sections ONLY!
    const applicable = m.applicableTunnels || [];
    const rtWrap = document.getElementById('tunnels-rt-wrap');
    if (rtWrap) rtWrap.style.display = applicable.length ? 'inline-flex' : 'none';
    const tTitle = document.getElementById('tunnels-card-title');
    if (tTitle) {
      tTitle.textContent = state.countries.includes('PL') && !state.countries.includes('AT') && !state.countries.includes('HR')
        ? 'Placené úseky v Polsku (volitelné) & vlastní poplatky'
        : 'Úsekové poplatky, tunely a trajekty na vaší trase';
    }
    document.getElementById('chk-tunnels-rt').checked = state.tunnelsRoundTrip;
    const mult = state.tunnelsRoundTrip ? 2 : 1;
    document.getElementById('tunnels-list').innerHTML = !applicable.length
      ? '<div class="hint" style="padding:8px 0;">Na vaší aktuální trase nejsou žádné zvláštní placené alpské tunely, trajekty ani koncesní úseky.</div>'
      : applicable.map(t => {
          const active = state.selectedTunnels.includes(t.id);
          const curr = t.currency || 'EUR';
          const baseOneWay = typeof t.oneWayAmount === 'number' ? t.oneWayAmount : (t.oneWayEur || 0);
          const unit = baseOneWay + (state.hasTrailer ? (t.trailerExtraOneWay || 0) : 0);
          const totalLocal = unit * mult;
          const totalCzk = totalLocal * currRateToCzk(curr, m.rates);
          return `
            <label class="tunnel-item ${active ? 'active' : ''}">
              <div style="display:flex;align-items:flex-start;gap:10px;">
                <input type="checkbox" data-tunnel-id="${t.id}" ${active ? 'checked' : ''} style="margin-top:3px;width:16px;height:16px;accent-color:var(--accent-forest);" />
                <div>
                  <div style="font-weight:600;font-size:0.88rem;">${escapeHtml(t.name)}${state.hasTrailer && t.trailerExtraOneWay > 0 ? ` <span class="tag tag-terra">+${fmtCurr(t.trailerExtraOneWay, curr)} souprava</span>` : ''}</div>
                  <div class="hint">${escapeHtml(t.desc)}</div>
                </div>
              </div>
              <div class="toll-card-price">
                <div style="font-weight:700;">${fmtCurr(totalLocal, curr)}</div>
                <div class="hint">${fmtCZK(totalCzk)}${mult === 2 ? ' (2×)' : ''}</div>
              </div>
            </label>
          `;
        }).join('');

    // Auto-select destination currency in custom fee dropdown if user hasn't typed an amount
    const feeCurrSel = document.getElementById('fee-currency');
    const feeAmtInp = document.getElementById('fee-amount');
    if (feeCurrSel && feeAmtInp && !feeAmtInp.value && document.activeElement !== feeCurrSel) {
      if ([...feeCurrSel.options].some(o => o.value === m.destCurrency)) feeCurrSel.value = m.destCurrency;
    }

    document.getElementById('custom-fees-list').innerHTML = !m.customFeeItems.length
      ? '<div class="hint">Zatím žádné vlastní poplatky.</div>'
      : m.customFeeItems.map(f => `
          <div class="toll-card-row" style="align-items:center;padding:9px 12px;">
            <div><strong>${escapeHtml(f.name)}</strong> ${f.roundTrip ? '<span class="tag tag-forest">2×</span>' : ''}</div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="mono" style="font-weight:700;">${fmtCurr(f.totalRaw, f.currency || 'EUR')}${f.currency !== 'CZK' ? ` (${fmtCZK(f.totalCzk)})` : ''}</span>
              <button type="button" class="btn btn-xs btn-danger-ghost" data-remove-fee="${f.id}">×</button>
            </div>
          </div>
        `).join('');
  }

  function renderTab3Tipy() {
    document.querySelectorAll('[data-tip-mode]').forEach(b => b.classList.toggle('active', b.dataset.tipMode === state.tipMode));
    setInputIfNotFocused('input-perimeter', state.perimeterKm);
    document.getElementById('perimeter-val').textContent = `do ${state.perimeterKm} km`;
    document.getElementById('tips-perimeter-wrap').style.display = (state.tipMode === 'pois' || state.tipMode === 'on_way') ? 'block' : 'none';
    document.getElementById('tips-poi-cats').style.display = state.tipMode === 'pois' ? 'flex' : 'none';
    document.querySelectorAll('[data-poi-cat]').forEach(b => b.classList.toggle('active', b.dataset.poiCat === state.poiCategory));

    const chosenRests = state.selectedRestaurants.map(id => DATA.RESTAURANTS.find(r => r.id === id)).filter(Boolean);
    const restBanner = document.getElementById('selected-rest-strip');
    if (chosenRests.length && state.tipMode !== 'pois') {
      restBanner.style.display = 'flex';
      restBanner.innerHTML = `<div><strong>Vybrané restaurace (${chosenRests.length}):</strong> ${chosenRests.map(r => `<span class="tag tag-forest" style="margin:2px 3px 2px 0;">${escapeHtml(r.name)}</span>`).join('')}</div><button type="button" class="btn btn-xs" id="btn-clear-rests">Vymazat</button>`;
      document.getElementById('btn-clear-rests').addEventListener('click', () => {
        state.selectedRestaurants = [];
        state.viaPoints = state.viaPoints.filter(v => !v.restId);
        syncRouteAndRebuild(state.countriesManual);
      });
    } else restBanner.style.display = 'none';

    const routeSet = new Set(state.countries);
    const destCode = state.destination?.country || state.countries[state.countries.length - 1];
    const grid = document.getElementById('tips-cards-grid'), hintEl = document.getElementById('tips-context-hint');
    const routeLabel = `${state.origin?.name || 'Start'} → ${state.destination?.name || 'Cíl'}`;

    if (state.tipMode === 'pois') {
      const catLabels = { priroda: 'Příroda a soutěsky', mesta: 'Města a památky', vyhlidky: 'Vyhlídky a pauzy' };
      const list = DATA.POIS
        .filter(p => p.coords && routeSet.has(p.country) && (state.poiCategory === 'all' || p.category === state.poiCategory))
        .map(p => ({ ...p, geo: getPointRouteMetrics(p.coords) }))
        .filter(p => !p.geo.isBehindOrigin && !p.geo.isBeyondDest && p.geo.estDetourKm <= state.perimeterKm)
        .sort((a, b) => (a.geo.progress - b.geo.progress) || (a.geo.estDetourKm - b.geo.estDetourKm));

      hintEl.textContent = `Zobrazeno ${list.length} ověřených míst přímo po trase ${routeLabel} (v perimetru do ${state.perimeterKm} km od trasy, řazeno ve směru jízdy).`;
      if (!list.length) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">V perimetru do ${state.perimeterKm} km přímo od vaší trasy nebyla nalezena žádná zastávka. Zkuste posuvníkem výše mírně zvětšit perimetr zajížďky.</div>`;
        return;
      }

      const inserted = new Set([...state.viaPoints.map(v => v.poiId), ...state.stages.map(s => s.poiId)].filter(Boolean));
      grid.innerHTML = list.map(p => {
        const added = inserted.has(p.id);
        const distBadge = p.geo.destKm <= 18
          ? `V cíli · ${Math.max(1, Math.round(p.geo.destKm))} km`
          : `~${p.geo.estDetourKm} km od trasy`;
        return `
          <article class="item-card ${added ? 'selected-card' : ''}">
            <div>
              <div class="item-card-top">
                <div><h3>${escapeHtml(p.name)}</h3><div class="hint" style="margin-top:2px;">${escapeHtml(p.corridor)}</div></div>
                <span class="country-badge">${p.country}</span>
              </div>
              <div class="filter-strip" style="margin:8px 0;">
                <span class="tag tag-forest">${catLabels[p.category]}</span>
                <span class="tag tag-terra mono">${distBadge}</span>
              </div>
              <p style="margin:0;font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(p.desc)}</p>
            </div>
            <div class="item-card-footer">
              <div style="display:flex;gap:5px;">
                <a href="${buildMapyPointUrl(p.name, p.coords)}" target="_blank" rel="noopener" class="btn btn-xs">Mapy.com</a>
                <a href="${buildWazePointUrl(p.name, p.coords)}" target="_blank" rel="noopener" class="btn btn-xs">Waze</a>
              </div>
              <button type="button" class="btn btn-sm ${added ? 'btn-forest' : 'btn-primary'}" data-add-poi="${p.id}">
                ${added ? '✓ V trase (přes)' : '+ Cestovat přes'}
              </button>
            </div>
          </article>
        `;
      }).join('');
      return;
    }

    const rList = DATA.RESTAURANTS
      .filter(r => r.type === state.tipMode && r.coords && routeSet.has(r.country))
      .map(r => ({ ...r, geo: getPointRouteMetrics(r.coords) }))
      .filter(r => {
        if (state.tipMode === 'on_way') {
          return !r.geo.isBehindOrigin && !r.geo.isBeyondDest && r.geo.estDetourKm <= state.perimeterKm;
        }
        return r.geo.destKm <= 75;
      })
      .sort((a, b) => state.tipMode === 'at_dest'
        ? (a.geo.destKm - b.geo.destKm)
        : ((a.geo.progress - b.geo.progress) || (a.geo.estDetourKm - b.geo.estDetourKm)));

    hintEl.textContent = state.tipMode === 'on_way'
      ? `Poctivé motoresty a hospody přímo po trase ${routeLabel} (do ${state.perimeterKm} km od trasy, řazeno ve směru jízdy).`
      : `Ověřené lokální podniky přímo u vašeho cíle ${state.destination?.name || DATA.COUNTRIES[destCode]?.name || ''} (do 75 km od cíle).`;

    grid.innerHTML = !rList.length
      ? `<div class="empty-state" style="grid-column:1/-1;">${state.tipMode === 'on_way' ? `V perimetru do ${state.perimeterKm} km přímo po této trase zatím nemáme ověřený motorest – zkuste posuvníkem mírně zvětšit perimetr.` : `V bezprostředním okolí cíle (${escapeHtml(state.destination?.name || '')}) zatím nemáme uložený podnik v databázi.`}</div>`
      : rList.map(r => {
          const added = state.selectedRestaurants.includes(r.id);
          const distText = state.tipMode === 'on_way'
            ? ` · ~${r.geo.estDetourKm} km od trasy`
            : ` · ${Math.max(1, Math.round(r.geo.destKm))} km od cíle`;
          return `
            <article class="item-card ${added ? 'selected-card' : ''}">
              <div>
                <div class="item-card-top">
                  <div>
                    <h3>${escapeHtml(r.name)}</h3>
                    <div class="hint" style="margin-top:2px;"><span class="mono">${r.country}</span>${r.location ? ` · ${escapeHtml(r.location)}` : ''}<span class="mono">${distText}</span></div>
                  </div>
                  <span class="tag tag-warn mono">${r.priceTier}</span>
                </div>
                <div class="filter-strip" style="margin:8px 0;">
                  ${r.parking ? `<span class="tag tag-forest">${escapeHtml(r.parking)}</span>` : '<span class="tag tag-forest">Lokální kuchyně</span>'}
                </div>
                <p style="margin:0;font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(r.desc)}</p>
                <div style="margin-top:8px;padding:7px 9px;background:var(--bg-inset);border:1px solid var(--border);border-radius:4px;font-size:0.82rem;"><strong>Tip:</strong> ${escapeHtml(r.dish)}</div>
              </div>
              <div class="item-card-footer">
                <div style="display:flex;gap:5px;">
                  <a href="${buildMapyPointUrl(r.name, r.coords)}" target="_blank" rel="noopener" class="btn btn-xs">Mapy.com</a>
                  <a href="${buildWazePointUrl(r.name, r.coords)}" target="_blank" rel="noopener" class="btn btn-xs">Waze</a>
                </div>
                <button type="button" class="btn btn-sm ${added ? 'btn-forest' : 'btn-forest-soft'}" data-toggle-rest="${r.id}">
                  ${added ? '✓ V itineráři' : '+ Do itineráře'}
                </button>
              </div>
            </article>
          `;
        }).join('');
  }

  function pointToSegmentInfo(pt, a, b) {
    if (!pt || !a || !b) return { distKm: Infinity, t: 0, rawT: 0 };
    const cosLat = Math.cos(((a[0] + b[0]) * 0.5 * Math.PI) / 180);
    const ax = a[1] * cosLat, ay = a[0];
    const bx = b[1] * cosLat, by = b[0];
    const px = pt[1] * cosLat, py = pt[0];
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const rawT = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    const t = Math.max(0, Math.min(1, rawT));
    const proj = [ay + t * dy, (ax + t * dx) / Math.max(0.01, cosLat)];
    return { distKm: airDistanceKm(pt, proj), t, rawT };
  }

  function getActiveRoutePolyline() {
    const key = getRouteGeometryKey();
    if (liveRoutePolyline.key === key && liveRoutePolyline.points.length >= 2) {
      return { points: liveRoutePolyline.points, isRoad: true };
    }
    const orig = state.origin?.coords || null;
    const dest = state.destination?.coords || null;
    const via = (state.viaPoints || []).map(v => getEffectiveViaCoords(v).coords).filter(Boolean);
    if (orig && dest && via.length === 0) {
      const cSet = new Set(state.countries || []);
      // Offline / pre-OSRM highway corridor approximation for major CZ transit axes
      if (state.origin?.country === 'CZ' && state.destination?.country === 'PL' && orig[1] >= 16.0 && dest[0] >= 52.5 && dest[1] >= 17.5) {
        return { points: [orig, [49.84, 18.21], [50.25, 19.02], [50.82, 19.05], [51.79, 19.63], [52.99, 18.70], dest], isRoad: false };
      }
      if (state.origin?.country === 'CZ' && state.destination?.country === 'HR' && cSet.has('AT') && cSet.has('SI')) {
        if (dest[1] < 14.3) {
          return { points: [orig, [48.20, 16.37], [47.03, 15.42], [46.05, 14.51], dest], isRoad: false };
        }
        return { points: [orig, [48.20, 16.37], [47.03, 15.42], [46.55, 15.65], [45.77, 15.98], dest], isRoad: false };
      }
    }
    const pts = [orig, ...via, dest].filter(Boolean);
    return { points: pts, isRoad: false };
  }

  function getPointRouteMetrics(coords) {
    const origCoords = state.origin?.coords || null;
    const destCoords = state.destination?.coords || null;
    const originKm = (coords && origCoords) ? airDistanceKm(coords, origCoords) : Infinity;
    const destKm = (coords && destCoords) ? airDistanceKm(coords, destCoords) : Infinity;
    const poly = getActiveRoutePolyline();
    const pts = poly.points;
    if (!coords || pts.length < 2) {
      return {
        originKm, destKm, routeKm: destKm, estDetourKm: Math.max(1, Math.round(destKm)),
        progress: 1, isBehindOrigin: false, isBeyondDest: false, isRoad: false
      };
    }

    let totalLen = 0;
    const segLens = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const l = airDistanceKm(pts[i], pts[i + 1]);
      segLens.push(l);
      totalLen += l;
    }

    let bestDist = Infinity, bestSeg = 0, bestT = 0, bestRawT = 0, cumLen = 0, bestAlong = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const info = pointToSegmentInfo(coords, pts[i], pts[i + 1]);
      if (info.distKm < bestDist) {
        bestDist = info.distKm;
        bestSeg = i;
        bestT = info.t;
        bestRawT = info.rawT;
        bestAlong = cumLen + info.t * segLens[i];
      }
      cumLen += segLens[i];
    }

    // Reject places located in the opposite direction behind Start (e.g. south Moravia when driving north to Poland)
    const isBehindOrigin = bestSeg === 0 && bestRawT < -0.001 && originKm > 10;
    const isBeyondDest = bestSeg === pts.length - 2 && bestRawT > 1.001 && destKm > 35;
    const estDetourKm = Math.max(1, Math.round(poly.isRoad ? bestDist * 1.12 : bestDist));
    const progress = totalLen > 0 ? Math.max(0, Math.min(1, bestAlong / totalLen)) : 0;

    return {
      originKm,
      destKm,
      routeKm: bestDist,
      estDetourKm,
      progress,
      isBehindOrigin,
      isBeyondDest,
      isRoad: poly.isRoad
    };
  }

  function getCampRouteMetrics(camp) {
    const geo = getPointRouteMetrics(camp.coords);
    const isAtDest = geo.destKm <= 65;
    const maxRouteCorridor = geo.isRoad ? 45 : 60;
    // Exclude camps behind Start or right next to home (<25 km from origin unless it's a short trip)
    const minFromOrigin = (geo.destKm + geo.originKm) > 120 ? 25 : 0;
    const isOnRoute = !isAtDest && !geo.isBehindOrigin && !geo.isBeyondDest && geo.originKm >= minFromOrigin && geo.routeKm <= maxRouteCorridor;
    return { ...geo, isAtDest, isOnRoute };
  }

  function getAllCamps() {
    return [...DATA.CAMPS, ...osmCamps];
  }

  function fetchOsmCampsOnline() {
    const btn = document.getElementById('btn-find-osm-camps');
    const statusEl = document.getElementById('osm-camps-status');
    const dest = state.destination?.coords;
    const orig = state.origin?.coords;
    if (!dest) {
      showToast('Zadejte nejdříve cíl cesty „Kam“ s GPS polohou.');
      return;
    }
    if (typeof fetch !== 'function') return;

    if (btn) { btn.disabled = true; btn.textContent = 'Hledám kempy (OSM)…'; }
    if (statusEl) statusEl.textContent = 'Načítám reálné kempy z OpenStreetMap u cíle a podél aktuální trasy…';

    const poly = getActiveRoutePolyline().points;
    const queries = [
      `nwr["tourism"~"camp_site|caravan_site"]["name"](around:25000,${dest[0].toFixed(4)},${dest[1].toFixed(4)});`
    ];
    const tripAirKm = orig ? airDistanceKm(orig, dest) : 0;
    if (poly.length >= 2 && tripAirKm >= 260) {
      const sampleAt = frac => {
        const idx = Math.min(poly.length - 1, Math.max(0, Math.round((poly.length - 1) * frac)));
        return poly.length === 2
          ? [poly[0][0] + (poly[1][0] - poly[0][0]) * frac, poly[0][1] + (poly[1][1] - poly[0][1]) * frac]
          : poly[idx];
      };
      const fracs = tripAirKm >= 500 ? [0.35, 0.68] : [0.5];
      fracs.forEach(f => {
        const pt = sampleAt(f);
        queries.push(`nwr["tourism"~"camp_site|caravan_site"]["name"](around:25000,${pt[0].toFixed(4)},${pt[1].toFixed(4)});`);
      });
    }
    const qBody = `[out:json][timeout:14];(${queries.join('')});out center 45;`;
    const endpoints = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter'
    ];

    const tryFetch = idx => {
      if (idx >= endpoints.length) return Promise.reject(new Error('OSM unavailable'));
      return fetch(endpoints[idx], {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(qBody)}`
      }).then(r => (r.ok ? r.json() : tryFetch(idx + 1))).catch(() => tryFetch(idx + 1));
    };

    const defaultPriceByCountry = { CZ: 25, PL: 27, SK: 28, HU: 32, BA: 20, ME: 20, AT: 44, SI: 40, HR: 42, IT: 52, DE: 44 };

    tryFetch(0)
      .then(json => {
        const els = Array.isArray(json?.elements) ? json.elements : [];
        const added = [];
        for (const el of els) {
          const lat = el.lat ?? el.center?.lat;
          const lon = el.lon ?? el.center?.lon;
          const name = el.tags?.name;
          if (!lat || !lon || !name) continue;
          const coords = [lat, lon];
          const nearKnown = DATA.CAMPS.some(c => c.coords && airDistanceKm(c.coords, coords) < 1.5);
          const dupAdded = added.some(c => airDistanceKm(c.coords, coords) < 1.0 || normalizeStr(c.name) === normalizeStr(name));
          if (nearKnown || dupAdded) continue;
          const nearest = findNearestPlace(lat, lon);
          const cc = nearest?.country || state.destination.country || 'HR';
          const town = el.tags?.['addr:city'] || el.tags?.['addr:place'] || nearest?.name || '';
          const dogsNo = el.tags?.dog === 'no';
          added.push({
            id: `osm_camp_${el.id}`,
            name,
            country: cc,
            region: town ? `${town} (OpenStreetMap)` : 'OpenStreetMap',
            coords,
            rating: 4.5,
            priceEur: defaultPriceByCountry[cc] || 35,
            rooftopTent: true,
            largePlots: el.tags?.caravans !== 'no',
            dogFriendly: !dogsNo,
            isOsm: true,
            desc: [
              el.tags?.tourism === 'caravan_site' ? 'Karavanové stání / stellplatz (OSM).' : 'Kemp z map OpenStreetMap.',
              el.tags?.website ? 'Má vlastní web.' : '',
              el.tags?.power_supply === 'yes' ? 'El. přípojka uvedena.' : ''
            ].filter(Boolean).join(' ')
          });
          if (added.length >= 18) break;
        }
        osmCamps = added;
        if (btn) { btn.disabled = false; btn.textContent = '🔍 Najít další kempy u cíle a po trase (OSM)'; }
        if (statusEl) {
          statusEl.textContent = added.length
            ? `✓ Načteno ${added.length} dalších reálných kempů z OpenStreetMap u cíle a podél trasy.`
            : 'V okolí cíle a trasy nebyly v OpenStreetMap nalezeny další nové kempy mimo náš výběr.';
        }
        renderTab4Kempy();
        if (added.length) showToast(`✓ Nalezeno ${added.length} kempů v okolí cíle a po trase!`);
      })
      .catch(() => {
        if (btn) { btn.disabled = false; btn.textContent = '🔍 Najít další kempy u cíle a po trase (OSM)'; }
        if (statusEl) statusEl.textContent = 'Živé vyhledávání OSM je momentálně nedostupné (nebo jste offline) – zobrazeny vestavěné kempy.';
        showToast('OSM server neodpověděl – zobrazeny vestavěné kempy.');
      });
  }

  function renderTab4Kempy() {
    const m = computeMetrics();
    const dogEff = state.withDog || state.campFilters.dogFriendly;
    const destCode = state.destination?.country || state.countries[state.countries.length - 1];
    if (state.campCountryFilter !== 'all' && !state.countries.includes(state.campCountryFilter)) state.campCountryFilter = 'all';

    document.querySelectorAll('[data-camp-scope]').forEach(b => b.classList.toggle('active', b.dataset.campScope === (state.campScope || 'all')));
    document.getElementById('camp-country-pills').innerHTML = `<button type="button" class="pill-btn ${state.campCountryFilter === 'all' ? 'active' : ''}" data-camp-country="all">Vše po trase</button>${state.countries.map(c => `<button type="button" class="pill-btn ${state.campCountryFilter === c ? 'active' : ''}" data-camp-country="${c}"><span class="mono">${c}</span> ${DATA.COUNTRIES[c].name}${c === destCode && state.countries.length > 1 ? ' (cíl)' : ''}</button>`).join('')}`;
    document.getElementById('camp-sort-select').value = state.campSort || 'relevance';
    document.getElementById('flt-rooftop').classList.toggle('active', state.campFilters.rooftopTent);
    document.getElementById('flt-caravan').classList.toggle('active', state.campFilters.largePlots);

    const dogBtn = document.getElementById('flt-dog');
    dogBtn.classList.toggle('active', !state.withDog && state.campFilters.dogFriendly);
    dogBtn.classList.toggle('auto-active', state.withDog);
    dogBtn.textContent = state.withDog ? 'Pes povolen (auto)' : 'Pes povolen';

    const allCamps = getAllCamps();
    const selCamp = allCamps.find(c => c.id === state.selectedCampId), selStrip = document.getElementById('selected-camp-strip');
    if (selCamp) {
      const cCurr = getCountryCurrency(selCamp.country);
      const cCzk = selCamp.priceEur * m.rates.EUR;
      const cPriceTxt = cCurr === 'CZK' ? fmtCZK(cCzk) : `${fmtCurr(czkToCurr(cCzk, cCurr, m.rates), cCurr)} (${fmtCZK(cCzk)})`;
      selStrip.style.display = 'flex';
      selStrip.innerHTML = `
        <div><strong>Vybráno v rozpočtu:</strong> ${escapeHtml(selCamp.name)} (${selCamp.country}) · <span class="mono"><strong>${cPriceTxt}/noc</strong></span></div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-xs btn-forest-soft" id="btn-camp-as-dest">Nastavit jako cíl „Kam“</button>
          <button type="button" class="btn btn-xs" id="btn-clear-camp">Zrušit</button>
        </div>
      `;
      document.getElementById('btn-clear-camp').addEventListener('click', () => { state.selectedCampId = null; updateAll(); });
      document.getElementById('btn-camp-as-dest').addEventListener('click', () => {
        state.destination = { name: selCamp.name, country: selCamp.country, coords: selCamp.coords };
        syncRouteAndRebuild(false);
        showToast(`✓ Cíl trasy nastaven na: ${selCamp.name}`);
      });
    } else selStrip.style.display = 'none';

    const routeSet = new Set(state.countries);
    const enriched = allCamps
      .filter(c => c.coords && routeSet.has(c.country) && (state.campCountryFilter === 'all' || c.country === state.campCountryFilter) && (!state.campFilters.rooftopTent || c.rooftopTent) && (!state.campFilters.largePlots || c.largePlots) && (!dogEff || c.dogFriendly))
      .map(c => ({ ...c, geo: getCampRouteMetrics(c) }))
      .filter(c => {
        if (state.campScope === 'dest') return c.geo.isAtDest;
        if (state.campScope === 'route') return c.geo.isOnRoute;
        // 'all' STRICTLY shows ONLY camps at destination OR directly along the active route!
        return c.geo.isAtDest || c.geo.isOnRoute;
      });

    enriched.sort((a, b) => {
      if (state.campSort === 'price') return (a.priceEur - b.priceEur) || (b.rating - a.rating);
      if (state.campSort === 'rating') return (b.rating - a.rating) || (a.geo.destKm - b.geo.destKm);
      // 'relevance': At destination first (by distance to dest), then on-route in driving order
      if (a.geo.isAtDest !== b.geo.isAtDest) return a.geo.isAtDest ? -1 : 1;
      if (a.geo.isAtDest) return (a.geo.destKm - b.geo.destKm) || (b.rating - a.rating);
      return (a.geo.progress - b.geo.progress) || (a.geo.routeKm - b.geo.routeKm);
    });

    const viaCampIds = new Set(state.viaPoints.map(v => v.campId).filter(Boolean));

    document.getElementById('camps-grid').innerHTML = !enriched.length
      ? `<div class="empty-state" style="grid-column:1/-1;">V tomto filtru nebyl nalezen žádný vestavěný kemp. Klikněte na <strong>„Najít další kempy u cíle a po trase (OSM)“</strong> výše!</div>`
      : enriched.map(c => {
          const sel = c.id === state.selectedCampId;
          const inRoute = viaCampIds.has(c.id);
          const cCurr = getCountryCurrency(c.country);
          const cCzk = c.priceEur * m.rates.EUR;
          const mainPrice = cCurr === 'CZK' ? fmtCZK(cCzk) : fmtCurr(czkToCurr(cCzk, cCurr, m.rates), cCurr);
          const subPrice = cCurr === 'CZK' ? '' : `<div class="hint mono">cca ${fmtCZK(cCzk)}</div>`;
          const locBadge = c.geo.isAtDest
            ? `<span class="tag tag-forest mono">V cíli · ${Math.round(c.geo.destKm)} km</span>`
            : c.geo.isOnRoute
              ? `<span class="tag tag-terra mono">Po cestě · ~${Math.round(c.geo.routeKm)} km od trasy</span>`
              : '';
          return `
            <article class="item-card ${sel ? 'selected-card' : ''}">
              <div>
                <div class="item-card-top">
                  <div><h3>${escapeHtml(c.name)}</h3><div class="hint" style="margin-top:2px;"><span class="mono">${c.country}</span> · ${escapeHtml(c.region)}</div></div>
                  <span class="rating-badge">${c.isOsm ? 'OSM' : `${fmtNum(c.rating, 1)} ★`}</span>
                </div>
                <div class="filter-strip" style="margin:8px 0;">
                  ${locBadge}
                  ${c.rooftopTent ? '<span class="tag">Střešní stan</span>' : ''}
                  ${c.largePlots ? '<span class="tag">Karavany + el.</span>' : ''}
                  ${c.dogFriendly ? '<span class="tag">Pes povolen</span>' : '<span class="tag tag-warn">Bez psů</span>'}
                </div>
                <p style="margin:0;font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(c.desc)}</p>
              </div>
              <div class="item-card-footer" style="flex-wrap:wrap;gap:8px;">
                <div>
                  <div class="mono" style="font-weight:700;font-size:1rem;color:var(--accent-forest);">${mainPrice}<span style="font-size:0.74rem;font-weight:500;color:var(--text-muted);"> / noc</span></div>
                  ${subPrice}
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  <a href="${buildMapyPointUrl(c.name, c.coords)}" target="_blank" rel="noopener" class="btn btn-xs">Mapa</a>
                  <button type="button" class="btn btn-xs ${inRoute ? 'btn-forest' : 'btn-forest-soft'}" data-add-camp-via="${c.id}">${inRoute ? '✓ V trase' : '+ Nocleh do trasy'}</button>
                  <button type="button" class="btn btn-sm ${sel ? 'btn-forest' : 'btn-primary'}" data-use-camp="${c.id}">${sel ? '✓ V rozpočtu' : 'Do rozpočtu'}</button>
                </div>
              </div>
            </article>
          `;
        }).join('');
  }

  function buildPreTripChecklist() {
    const items = [];
    const set = new Set(state.countries);
    const destCurr = getDestCurrency();

    if (set.has('CZ') && !state.hasCzAnnual) items.push({ id: 'vig_cz', text: 'Koupit elektronickou CZ dálniční známku (edalnice.cz)' });
    if (set.has('AT')) items.push({ id: 'vig_at', text: state.days > 10 ? 'Koupit rakouskou 2měsíční známku včas (18denní lhůta online, nebo na benzince!)' : 'Koupit rakouskou digitální známku ASFINAG a sundat/vypnout autokameru' });
    if (set.has('SI')) items.push({ id: 'vig_si', text: 'Koupit slovinskou e-vinjetu (evinjeta.dars.si) – zkontrolovat třídu 2A vs. 2B' });
    if (set.has('SK')) items.push({ id: 'vig_sk', text: state.hasTrailer ? 'Koupit 2 slovenské e-známky (auto + přívěs O2 nad 3,5 t)' : 'Koupit slovenskou e-známku (eznamka.sk)' });
    if (set.has('HU')) items.push({ id: 'vig_hu', text: 'Koupit maďarskou E-Matricu (nemzetiutdij.hu) a uschovat potvrzení' });
    if (set.has('DE')) items.push({ id: 'warn_de', text: 'Vypnout hlášení radarů v navigaci / Waze v Německu (přísný zákaz!)' });
    if (set.has('BA') || set.has('ME')) items.push({ id: 'roam_noneu', text: 'Vypnout mobilní datový roaming mimo EU (BA / ME) a vzít zelenou kartu + pas' });
    if (destCurr !== 'CZK') {
      const cMeta = DATA.CURRENCIES[destCurr];
      items.push({ id: `cash_${destCurr}`, text: `Připravit kartu bez přirážky (Revolut/Wise) a menší hotovost v měně ${cMeta.name} (${cMeta.symbol})` });
    }
    if (state.hasTrailer) items.push({ id: 'equip_trailer', text: set.has('HR') ? 'Zkontrolovat 2 výstražné trojúhelníky (povinné v HR), zrcátka a tlak v pneu přívěsu' : 'Zkontrolovat výbavu a tlak v pneu soupravy / karavanu' });
    if (state.withDog) items.push({ id: 'equip_dog', text: set.has('AT') ? 'Europas psa, platná vzteklina + povinný náhubek (Maulkorb) do rakouských lanovek' : 'Europas psa, čip, platná vzteklina, vodítko a miska na cestu' });
    if (state.withDrone) items.push({ id: 'equip_drone', text: 'Štítek provozovatele na dronu, pojištění a lokální registrace (AMC HR / DroneTower PL / D-Flight IT)' });
    items.push({ id: 'offline_maps', text: 'Stáhnout offline mapy cílových zemí v Mapy.com / Google Maps' });
    return items;
  }

  function renderTab5Pravidla() {
    if (state.rulesCountry !== 'all' && !state.countries.includes(state.rulesCountry)) state.rulesCountry = state.countries[0];
    document.getElementById('rules-country-tabs').innerHTML = `${state.countries.map(c => `<button type="button" class="pill-btn ${state.rulesCountry === c ? 'active' : ''}" data-rule-country="${c}"><span class="mono">${c}</span> ${DATA.COUNTRIES[c].name}</button>`).join('')}<button type="button" class="pill-btn ${state.rulesCountry === 'all' ? 'active' : ''}" data-rule-country="all">Všechny země (${state.countries.length})</button>`;
    document.getElementById('rules-quick-toggles').innerHTML = `<button type="button" class="pill-btn ${state.hasTrailer ? 'auto-active' : ''}" data-quick-toggle="trailer">Přívěs / >3,5 t: ${state.hasTrailer ? 'ZAP' : 'VYP'}</button><button type="button" class="pill-btn ${state.withDog ? 'active' : ''}" data-quick-toggle="dog">Pravidla pro psy: ${state.withDog ? 'ZAP' : 'VYP'}</button><button type="button" class="pill-btn ${state.withDrone ? 'auto-active' : ''}" data-quick-toggle="drone">Pravidla pro drony: ${state.withDrone ? 'ZAP' : 'VYP'}</button>`;

    // Render Pre-Trip Checklist
    const ckItems = buildPreTripChecklist();
    const doneCnt = ckItems.filter(it => state.checklistDone?.[it.id]).length;
    const progEl = document.getElementById('pretrip-progress-hint');
    if (progEl) progEl.textContent = `Splněno ${doneCnt} z ${ckItems.length} položek – vaše odškrtnutí se ukládá automaticky.`;
    const ckWrap = document.getElementById('pretrip-checklist');
    if (ckWrap) {
      ckWrap.innerHTML = ckItems.map(it => {
        const done = Boolean(state.checklistDone?.[it.id]);
        return `
          <label class="tunnel-item ${done ? 'active' : ''}" style="padding:8px 11px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <input type="checkbox" data-pretrip-id="${it.id}" ${done ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--accent-forest);" />
              <span style="font-size:0.86rem;${done ? 'text-decoration:line-through;color:var(--text-muted);' : 'font-weight:500;'}">${escapeHtml(it.text)}</span>
            </div>
          </label>
        `;
      }).join('');
    }

    const list = state.rulesCountry === 'all' ? state.countries : [state.rulesCountry];
    document.getElementById('rules-content-wrap').innerHTML = list.map(code => {
      const c = DATA.COUNTRIES[code], r = c.rules;
      return `
        <article class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
            <div style="display:flex;align-items:center;gap:9px;"><span class="country-badge">${c.code}</span><h3 style="margin:0;font-size:1.05rem;">${escapeHtml(c.name)}</h3><span class="tag mono">${DATA.CURRENCIES[c.currency].code} (${DATA.CURRENCIES[c.currency].symbol})</span></div>
            <span class="hint mono">Limity km/h</span>
          </div>
          <div class="speed-badges">
            <div class="speed-box"><div class="speed-box-lbl">Obec</div><div class="speed-box-val">${c.speeds.city}</div></div>
            <div class="speed-box"><div class="speed-box-lbl">Mimo obec</div><div class="speed-box-val">${c.speeds.road}</div></div>
            <div class="speed-box"><div class="speed-box-lbl">Dálnice</div><div class="speed-box-val">${c.speeds.highway}</div></div>
            <div class="speed-box" style="${state.hasTrailer ? 'border-color:var(--accent-terra);background:var(--accent-terra-soft);' : ''}"><div class="speed-box-lbl">S přívěsem</div><div class="speed-box-val">${c.speeds.trailer}</div></div>
          </div>
          <div class="rule-blocks-grid">
            <div class="rule-box danger"><div class="rule-box-title">Zákazy v autě (kamery, antiradary, alkohol)</div><div>${escapeHtml(r.bans)}</div></div>
            <div class="rule-box"><div class="rule-box-title">Spaní v autě a kempování nadivoko</div><div>${escapeHtml(r.wildCamping)}</div></div>
            <div class="rule-box"><div class="rule-box-title">Povinná výbava a specifika země</div><div>${escapeHtml(r.equipment)}</div></div>
            <div class="rule-box ${state.hasTrailer ? 'terra' : ''}"><div class="rule-box-title">Přívěsy, karavany a alpské průsmyky</div><div>${escapeHtml(r.trailer)}</div></div>
            ${state.withDog ? `<div class="rule-box forest"><div class="rule-box-title">Cestování se psem</div><div>${escapeHtml(r.dog)}</div></div>` : ''}
            ${state.withDrone ? `<div class="rule-box terra"><div class="rule-box-title">Pravidla pro drony a bezletové zóny</div><div>${escapeHtml(r.drone)}</div></div>` : ''}
          </div>
        </article>
      `;
    }).join('');
  }

  function renderTab6Rozpocet(m) {
    const dc = m.destCurrency;
    const dcMeta = DATA.CURRENCIES[dc] || DATA.CURRENCIES.EUR;
    const fmtDestSub = czk => dc === 'CZK' ? '' : ` (${fmtCurr(czkToCurr(czk, dc, m.rates), dc)})`;

    setInputIfNotFocused('input-budget-nights', state.budget.nights);
    setInputIfNotFocused('input-budget-night-eur', state.budget.nightPriceEur);
    setInputIfNotFocused('input-budget-food-pp', state.budget.foodPerPersonDayCzk);
    setInputIfNotFocused('input-budget-acts-eur', state.budget.activitiesEur);
    setInputIfNotFocused('input-budget-reserve', state.budget.reservePct);
    setInputIfNotFocused('input-trip-name', state.tripName);

    document.getElementById('sum-total-czk').textContent = fmtCZK(m.grandTotalCzk);
    document.getElementById('sum-total-eur').textContent = dc === 'CZK' ? 'Tuzemská cesta v Kč' : `${fmtCurr(m.grandTotalDest, dc)} (${dcMeta.name})`;
    document.getElementById('sum-pp-czk').textContent = fmtCZK(m.perPersonCzk);
    document.getElementById('sum-pp-eur').textContent = dc === 'CZK' ? `${m.people} os.` : `${fmtCurr(m.perPersonDest, dc)} (${m.people} os.)`;
    document.getElementById('sum-km').textContent = `${fmtNum(m.totalKm)} km`;
    document.getElementById('sum-time-liters').textContent = `${fmtTime(m.totalHours)} · ${fmtNum(m.totalLiters, 1)} l`;

    // Quick FX converter card
    const fxCard = document.getElementById('fx-converter-card');
    if (fxCard) {
      if (dc === 'CZK') {
        fxCard.style.display = 'none';
      } else {
        fxCard.style.display = 'block';
        const rCzk = currRateToCzk(dc, m.rates);
        const unitLabel = dc === 'HUF' ? `100 Ft = ${fmtNum(rCzk * 100, 2)} Kč` : `1 ${dcMeta.symbol} = ${fmtNum(rCzk, 2)} Kč`;
        document.getElementById('fx-conv-title').textContent = `Rychlý převodník měny: ${dcMeta.name} (${dcMeta.symbol}) ↔ Kč`;
        document.getElementById('fx-conv-rate-hint').textContent = `Aktuální kurz: ${unitLabel} (${liveMeta.ratesSource}).`;
        document.getElementById('lbl-fx-local').textContent = `Částka v ${dc} (${dcMeta.symbol})`;
        const locInp = document.getElementById('input-fx-local');
        const czkInp = document.getElementById('input-fx-czk');
        if (locInp && czkInp && document.activeElement !== locInp && document.activeElement !== czkInp) {
          const sample = dc === 'HUF' ? 10000 : 100;
          if (!locInp.dataset.touched || locInp.dataset.currency !== dc) {
            locInp.value = sample;
            locInp.dataset.currency = dc;
            delete locInp.dataset.touched;
          }
          czkInp.value = Math.round((Number(locInp.value) || 0) * rCzk);
        }
      }
    }

    document.getElementById('b-fuel-summary').textContent = `${fmtCZK(m.fuelCostCZK)}${fmtDestSub(m.fuelCostCZK)}`;
    document.getElementById('b-fuel-detail').textContent = `${fmtNum(m.totalLiters, 1)} l celkem · ${fmtNum(m.litersCz, 1)} l ČR + ${fmtNum(m.litersAbroad, 1)} l zahraničí`;
    document.getElementById('b-tolls-summary').textContent = `${fmtCZK(m.tollsTotalCzk)}${fmtDestSub(m.tollsTotalCzk)}`;
    document.getElementById('b-accom-summary').textContent = `${fmtCZK(m.accomCzk)}${fmtDestSub(m.accomCzk)}`;
    document.getElementById('b-food-summary').textContent = `${fmtCZK(m.foodCzk)}${fmtDestSub(m.foodCzk)}`;
    document.getElementById('b-food-detail').textContent = `${m.days} dní × ${m.people} os. × ${fmtNum(state.budget.foodPerPersonDayCzk)} Kč`;
    document.getElementById('b-acts-summary').textContent = `${fmtCZK(m.activitiesCzk)}${fmtDestSub(m.activitiesCzk)}`;
    document.getElementById('b-reserve-summary').textContent = `${fmtCZK(m.reserveCzk)} (${state.budget.reservePct} %)`;

    const selCamp = getAllCamps().find(c => c.id === state.selectedCampId);
    document.getElementById('b-camp-badge').innerHTML = selCamp ? `<span class="tag tag-forest">Kemp: ${escapeHtml(selCamp.name)}</span>` : '<span class="tag">Ruční cena za noc</span>';

    const segs = [
      { label: 'Palivo', czk: m.fuelCostCZK, color: 'var(--chart-fuel)' },
      { label: 'Mýto & známky', czk: m.tollsTotalCzk, color: 'var(--chart-tolls)' },
      { label: 'Ubytování', czk: m.accomCzk, color: 'var(--chart-accom)' },
      { label: 'Jídlo', czk: m.foodCzk, color: 'var(--chart-food)' },
      { label: 'Vstupy', czk: m.activitiesCzk, color: 'var(--chart-acts)' },
      { label: `Rezerva (${state.budget.reservePct} %)`, czk: m.reserveCzk, color: 'var(--chart-reserve)' }
    ];
    const denom = Math.max(1, m.grandTotalCzk);
    document.getElementById('cost-chart-bar').innerHTML = segs.map(s => `<div class="chart-seg" style="width:${((s.czk / denom) * 100).toFixed(2)}%;background:${s.color};" title="${s.label}: ${fmtCZK(s.czk)}"></div>`).join('');
    document.getElementById('cost-chart-legend').innerHTML = segs.map(s => `<div class="legend-item"><div class="legend-left"><span class="legend-dot" style="background:${s.color};"></span><span>${escapeHtml(s.label)}</span></div><span class="mono" style="font-weight:600;font-size:0.78rem;">${fmtCZK(s.czk)}</span></div>`).join('');
    document.getElementById('export-preview').value = buildPlainTextItinerary(m);
    renderSavedTripsList();
  }

  function renderSavedTripsList() {
    const c = document.getElementById('saved-trips-list');
    c.innerHTML = !savedTrips.length
      ? '<div class="hint">Zatím nemáte uložené žádné cesty.</div>'
      : savedTrips.map(t => `
          <div class="saved-trip-row">
            <div>
              <div style="font-weight:700;font-size:0.88rem;">${escapeHtml(t.name)}</div>
              <div class="hint mono">${escapeHtml(t.routeLabel)} · ${fmtNum(t.totalKm)} km · ${fmtCZK(t.totalCzk)} · ${escapeHtml(t.savedAt)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-xs btn-forest-soft" data-load-trip="${t.id}">Načíst</button>
              <button type="button" class="btn btn-xs btn-danger-ghost" data-delete-trip="${t.id}">Smazat</button>
            </div>
          </div>
        `).join('');
  }

  function buildPlainTextItinerary(m) {
    const prof = DATA.VEHICLE_PROFILES[state.vehicleProfile] || DATA.VEHICLE_PROFILES.car;
    const selCamp = getAllCamps().find(c => c.id === state.selectedCampId);
    const chosenRests = state.selectedRestaurants.map(id => DATA.RESTAURANTS.find(r => r.id === id)).filter(Boolean);
    const pts = collectRoutePoints(state.navIncludeReturn);
    const fuelAdv = computeFuelAdvice(m);
    const dc = m.destCurrency;
    const fmtDestParen = czk => dc === 'CZK' ? '' : ` (${fmtCurr(czkToCurr(czk, dc, m.rates), dc)})`;

    const lines = [
      '============================================================',
      `ROADTRIPNÍK – ITINERÁŘ: ${state.tripName || 'Moje cesta'}`,
      '============================================================',
      `Odkud → Kam: ${state.origin.name} → ${state.viaPoints.length ? state.viaPoints.map(v => v.name).join(' → ') + ' → ' : ''}${state.destination.name}`,
      `Země:        ${state.countries.map(c => `${c} (${DATA.COUNTRIES[c].name})`).join(' → ')}`,
      `Délka:       ${m.days} dní / ${state.budget.nights} nocí | Posádka: ${m.people} os.`,
      `Vozidlo:     ${prof.name} (${fmtNum(state.consumption, 1)} l/100 km, nádrž ${state.tankLiters} l)`,
      '',
      '--- ODKAZY DO NAVIGACE ---',
      `• Mapy.com:    ${buildMapyRouteUrl(pts)}`,
      `• Google Maps: ${buildGoogleRouteUrl(pts)}`,
      pts.length ? `• Waze (cíl):  ${buildWazePointUrl(pts[pts.length - 1].label, pts[pts.length - 1].coords)}` : '',
      '',
      '--- KDE DOTANKOVAT (PHM) ---',
      `• Nejlevnější na trase: ${fuelAdv.cheapest.name} (${fmtNum(fuelAdv.cheapest.czk, 2)} Kč/l${fuelAdv.cheapest.currency !== 'CZK' ? ` · ${fmtCurr(fuelAdv.cheapest.localPrice, fuelAdv.cheapest.currency)}/l` : ''})`,
      `• Nejdražší na trase:   ${fuelAdv.priciest.name} (${fmtNum(fuelAdv.priciest.czk, 2)} Kč/l${fuelAdv.priciest.currency !== 'CZK' ? ` · ${fmtCurr(fuelAdv.priciest.localPrice, fuelAdv.priciest.currency)}/l` : ''})`,
      `• Bezpečný dojezd:      ~${fmtNum(fuelAdv.safeRangeKm)} km`,
      '',
      '--- SOUHRN ROZPOČTU ---',
      `• Vzdálenost: ${fmtNum(m.totalKm)} km | Čistá jízda: ${fmtTime(m.totalHours)} | Palivo: ${fmtNum(m.totalLiters, 1)} l (${fmtCZK(m.fuelCostCZK)})`,
      `• Mýto:       ${fmtCZK(m.tollsTotalCzk)}${fmtDestParen(m.tollsTotalCzk)} | Ubytování: ${fmtCZK(m.accomCzk)} | Jídlo: ${fmtCZK(m.foodCzk)}`,
      `=> CELKEM:    ${fmtCZK(m.grandTotalCzk)}${fmtDestParen(m.grandTotalCzk)} | NA OSOBU: ${fmtCZK(m.perPersonCzk)}${fmtDestParen(m.perPersonCzk)}`,
      '',
      '--- ETAPY CESTY ---'
    ];
    m.stageDetails.forEach((st, i) => {
      lines.push(`${String(i + 1).padStart(2, '0')}. ${st.from} → ${st.to} | ${fmtNum(st.km)} km | ${fmtTime(st.hours)} | ~${fmtCZK(st.costCZK)}`);
      if (st.note) lines.push(`    Pozn.: ${st.note}`);
    });
    if (selCamp) {
      const cCurr = getCountryCurrency(selCamp.country);
      const cCzk = selCamp.priceEur * m.rates.EUR;
      const cPrice = cCurr === 'CZK' ? fmtCZK(cCzk) : `${fmtCurr(czkToCurr(cCzk, cCurr, m.rates), cCurr)} (${fmtCZK(cCzk)})`;
      lines.push('', '--- VYBRANÝ KEMP ---', `• ${selCamp.name} (${selCamp.country}) – ${selCamp.isOsm ? 'OSM' : `${fmtNum(selCamp.rating, 1)} ★`} | ${cPrice}/noc`);
    }
    if (chosenRests.length) {
      lines.push('', '--- RESTAURACE ---');
      chosenRests.forEach(r => lines.push(`• [${r.country}] ${r.name} (${r.priceTier}) – ${r.dish}`));
    }
    lines.push('', '--- PRAVIDLA ZEMÍ ---');
    state.countries.forEach(code => {
      const c = DATA.COUNTRIES[code];
      lines.push(`[${c.code} – ${c.name}] ${c.speedsText}`, `  • Zákazy: ${c.rules.bans}`, `  • Spaní:  ${c.rules.wildCamping}`, `  • Výbava: ${c.rules.equipment}`);
      if (state.hasTrailer) lines.push(`  • Přívěs: ${c.rules.trailer}`);
      if (state.withDog) lines.push(`  • Pes:    ${c.rules.dog}`);
      if (state.withDrone) lines.push(`  • Dron:   ${c.rules.drone}`);
    });
    return lines.join('\n');
  }

  function updateAll(options = {}) {
    persistCurrentState();
    const m = computeMetrics();
    renderHeaderAndLiveStrip(m);
    if (!options.skipStagesRebuild) {
      renderTab1Trasa(m);
    } else {
      updateStageSummaryPills(m);
      renderFuelAdvisor(m);
      document.getElementById('ratio-cz-label').textContent = `${state.fuelCzRatio} % tankování v ČR`;
      document.getElementById('ratio-abroad-label').textContent = `${100 - state.fuelCzRatio} % v zahraničí`;
      document.getElementById('adv-summary-text').textContent = `${fmtNum(state.consumption, 1)} l · nádrž ${state.tankLiters} l · ${fmtNum(state.fuelPriceCZK, 2)} Kč`;
      document.getElementById('route-distance-badge').textContent = `Trasa: ~${fmtNum(m.totalKm)} km (${fmtTime(m.totalHours)})`;
    }
    renderTab2Myto(m);
    renderTab3Tipy();
    renderTab4Kempy();
    renderTab5Pravidla();
    renderTab6Rozpocet(m);
  }

  function copyItineraryToClipboard() {
    const text = buildPlainTextItinerary(computeMetrics());
    document.getElementById('export-preview').value = text;
    const ok = () => showToast('✓ Itinerář vč. odkazů do navigace a tipů tankování zkopírován!');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok).catch(() => fallbackCopy(text, ok));
    } else fallbackCopy(text, ok);
  }

  function fallbackCopy(t, ok) {
    const ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); ok(); } catch { showToast('Text najdete v Rozpočtu → Textový náhled.'); }
    finally { document.body.removeChild(ta); }
  }

  function openNavModal() { updateAll(); document.getElementById('nav-modal').classList.add('open'); }
  function closeNavModal() { document.getElementById('nav-modal').classList.remove('open'); }

  // =========================================================================
  // EVENTS
  // =========================================================================
  function bindEvents() {
    // Primary Tabs
    document.querySelectorAll('.app-tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    document.querySelectorAll('[data-jump-tab]').forEach(el => el.addEventListener('click', () => switchTab(el.dataset.jumpTab)));
    document.getElementById('live-route-pill').addEventListener('click', () => switchTab('trasa'));

    // Origin / Destination autocomplete + GPS + Swap + Via
    const originInp = document.getElementById('input-origin');
    const originDd = document.getElementById('ac-origin');
    attachAutocomplete(originInp, originDd, picked => {
      state.origin = { name: picked.name, country: picked.country, coords: picked.coords };
      originInp.value = picked.name;
      syncRouteAndRebuild(false);
    });
    originInp.addEventListener('change', () => {
      const res = resolvePlaceByName(originInp.value);
      state.origin = { name: originInp.value.trim() || 'Brno', country: res.country, coords: res.coords };
      syncRouteAndRebuild(false);
    });

    const destInp = document.getElementById('input-dest');
    const destDd = document.getElementById('ac-dest');
    const applyNewDestination = destObj => {
      state.destination = destObj;
      if (destObj.country && destObj.country !== 'HR') {
        state.viaPoints = state.viaPoints.filter(v => v.id !== 'via_plitvice');
        if (state.selectedCampId === 'camp_paklenica') state.selectedCampId = null;
      }
      syncRouteAndRebuild(false);
    };
    attachAutocomplete(destInp, destDd, picked => {
      destInp.value = picked.name;
      applyNewDestination({ name: picked.name, country: picked.country, coords: picked.coords });
    });
    destInp.addEventListener('change', () => {
      const res = resolvePlaceByName(destInp.value);
      applyNewDestination({ name: destInp.value.trim() || 'Zadar', country: res.country, coords: res.coords });
    });

    document.getElementById('btn-gps-origin').addEventListener('click', detectGpsOrigin);
    document.getElementById('btn-swap-od').addEventListener('click', () => {
      [state.origin, state.destination] = [state.destination, state.origin];
      state.viaPoints.reverse();
      syncRouteAndRebuild(false);
    });
    document.getElementById('chk-roundtrip-trip').addEventListener('change', e => {
      state.roundTrip = e.target.checked;
      syncRouteAndRebuild(state.countriesManual);
    });

    document.getElementById('btn-add-via').addEventListener('click', () => {
      const id = `via_${Date.now()}`;
      state.viaPoints.push({ id, name: '', country: '', coords: null });
      renderViaList();
      const inp = document.getElementById(`via-inp-${id}`);
      if (inp) inp.focus();
    });

    const btnSaveHome = document.getElementById('btn-save-home');
    if (btnSaveHome) {
      btnSaveHome.addEventListener('click', () => {
        if (!state.origin || !state.origin.name) {
          showToast('Nejdříve zadejte výchozí místo „Odkud“.');
          return;
        }
        const prev = loadUserPrefs();
        safeStorage.set(STORAGE_PREFS, JSON.stringify({ ...prev, homeOrigin: { ...state.origin } }));
        saveUserPrefsFromState(state);
        showToast(`⌂ Domovský start „${state.origin.name}“ uložen pro příští cesty!`);
      });
    }

    document.getElementById('via-list').addEventListener('click', e => {
      const rem = e.target.closest('[data-via-remove]');
      if (rem) {
        const id = rem.dataset.viaRemove;
        const removed = state.viaPoints.find(v => v.id === id);
        if (removed && removed.restId) state.selectedRestaurants = state.selectedRestaurants.filter(r => r !== removed.restId);
        state.viaPoints = state.viaPoints.filter(v => v.id !== id);
        syncRouteAndRebuild(false);
        return;
      }
      const mv = e.target.closest('[data-via-move]');
      if (mv) {
        const idx = Number(mv.dataset.idx);
        if (mv.dataset.viaMove === 'up' && idx > 0) {
          [state.viaPoints[idx - 1], state.viaPoints[idx]] = [state.viaPoints[idx], state.viaPoints[idx - 1]];
          syncRouteAndRebuild(false);
        } else if (mv.dataset.viaMove === 'down' && idx < state.viaPoints.length - 1) {
          [state.viaPoints[idx + 1], state.viaPoints[idx]] = [state.viaPoints[idx], state.viaPoints[idx + 1]];
          syncRouteAndRebuild(false);
        }
      }
    });

    // Fuel advisor controls
    document.querySelectorAll('[data-fuel-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.fuelType = btn.dataset.fuelType;
        state.fuelPricesManual = false;
        syncAutoFuelInputsFromData();
        updateAll();
      });
    });

    const btnRefreshLive = document.getElementById('btn-refresh-live-data');
    if (btnRefreshLive) btnRefreshLive.addEventListener('click', () => fetchLiveRatesAndFuel(true));
    const btnFuelRefresh = document.getElementById('btn-fuel-refresh');
    if (btnFuelRefresh) btnFuelRefresh.addEventListener('click', () => fetchLiveRatesAndFuel(true));

    document.getElementById('btn-sync-fuel-budget').addEventListener('click', () => {
      const m = computeMetrics();
      const adv = computeFuelAdvice(m);
      const czPrice = DATA.FUEL_PRICES.CZ[state.fuelType] * m.rates.EUR;
      state.fuelPriceCZK = Number(czPrice.toFixed(2));
      state.fuelPriceEUR = Number(adv.bestForeign.eur.toFixed(2));
      state.fuelCzRatio = adv.cheapest.code === 'CZ' ? 50 : 35;
      state.fuelPricesManual = false;
      updateAll();
      showToast(`✓ Ceny (${state.fuelPriceCZK.toFixed(2)} Kč/l ČR, ${state.fuelPriceEUR.toFixed(2)} €/l zahr.) propsány do rozpočtu!`);
    });

    // Header & Nav Modal
    document.getElementById('btn-header-copy').addEventListener('click', copyItineraryToClipboard);
    document.getElementById('btn-copy-itinerary').addEventListener('click', copyItineraryToClipboard);
    document.getElementById('btn-open-nav-modal').addEventListener('click', openNavModal);
    document.getElementById('btn-export-waze-sheet').addEventListener('click', openNavModal);
    document.getElementById('btn-budget-open-nav').addEventListener('click', openNavModal);
    document.getElementById('btn-close-nav-modal').addEventListener('click', closeNavModal);
    document.getElementById('nav-modal').addEventListener('click', e => { if (e.target.id === 'nav-modal') closeNavModal(); });
    document.getElementById('btn-download-gpx').addEventListener('click', downloadGpxFile);
    document.getElementById('modal-btn-gpx').addEventListener('click', downloadGpxFile);
    document.getElementById('chk-nav-roundtrip').addEventListener('change', e => { state.navIncludeReturn = e.target.checked; updateAll(); });
    const chkBypass = document.getElementById('chk-nav-bypass');
    if (chkBypass) {
      chkBypass.addEventListener('change', e => {
        state.navAvoidCityCenters = e.target.checked;
        state.stages = buildStagesFromRoute(state);
        updateAll();
        if (state.navAvoidCityCenters) snapViaPointsToRoadCorridorOnline();
      });
    }

    // Country chain manual override
    const chainEl = document.getElementById('route-chain');
    chainEl.addEventListener('click', e => {
      const b = e.target.closest('button[data-action]'); if (!b) return;
      state.countriesManual = true;
      const a = b.dataset.action;
      if (a === 'move-left') { const i = Number(b.dataset.idx); if (i > 0) { [state.countries[i - 1], state.countries[i]] = [state.countries[i], state.countries[i - 1]]; updateAll(); } }
      else if (a === 'move-right') { const i = Number(b.dataset.idx); if (i < state.countries.length - 1) { [state.countries[i + 1], state.countries[i]] = [state.countries[i], state.countries[i + 1]]; updateAll(); } }
      else if (a === 'remove-country' && state.countries.length > 1) { state.countries = state.countries.filter(c => c !== b.dataset.code); updateAll(); }
    });
    chainEl.addEventListener('dragstart', e => { const ch = e.target.closest('.country-chip'); if (!ch) return; dragSrcIndex = Number(ch.dataset.idx); ch.classList.add('dragging'); });
    chainEl.addEventListener('dragover', e => { e.preventDefault(); const ch = e.target.closest('.country-chip'); chainEl.querySelectorAll('.country-chip').forEach(c => c.classList.remove('drag-over')); if (ch) ch.classList.add('drag-over'); });
    chainEl.addEventListener('drop', e => {
      e.preventDefault(); const ch = e.target.closest('.country-chip'); chainEl.querySelectorAll('.country-chip').forEach(c => c.classList.remove('drag-over', 'dragging'));
      if (!ch || dragSrcIndex === null) return; const ti = Number(ch.dataset.idx); if (ti === dragSrcIndex) return;
      state.countriesManual = true;
      const [mv] = state.countries.splice(dragSrcIndex, 1); state.countries.splice(ti, 0, mv); dragSrcIndex = null; updateAll();
    });
    document.getElementById('country-pool').addEventListener('click', e => {
      const b = e.target.closest('[data-add-country]');
      if (b && !state.countries.includes(b.dataset.addCountry)) {
        state.countriesManual = true;
        state.countries.push(b.dataset.addCountry);
        updateAll();
      }
    });

    // Steppers, vehicle, toggles & advanced fuel inputs
    document.querySelectorAll('.stepper-btn').forEach(b => b.addEventListener('click', () => {
      const d = Number(b.dataset.delta);
      if (b.dataset.step === 'days') { state.days = Math.max(1, Math.min(90, state.days + d)); if (!state.budget.nightsManual) state.budget.nights = Math.max(0, state.days - 1); }
      else state.people = Math.max(1, Math.min(20, state.people + d));
      updateAll({ skipStagesRebuild: true });
      document.getElementById('input-days').value = state.days; document.getElementById('input-people').value = state.people;
    }));
    document.getElementById('input-days').addEventListener('input', e => { state.days = Math.max(1, Math.min(90, Number(e.target.value) || 1)); if (!state.budget.nightsManual) state.budget.nights = Math.max(0, state.days - 1); updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-people').addEventListener('input', e => { state.people = Math.max(1, Math.min(20, Number(e.target.value) || 1)); updateAll({ skipStagesRebuild: true }); });

    document.querySelectorAll('.vehicle-btn').forEach(b => b.addEventListener('click', () => {
      const p = DATA.VEHICLE_PROFILES[b.dataset.profile]; if (!p) return;
      state.vehicleProfile = p.id; state.consumption = p.consumption; state.avgSpeed = p.speed; state.tankLiters = p.tankLiters; state.hasTrailer = p.defaultTrailer;
      state.campFilters.rooftopTent = p.id === 'rooftop'; state.campFilters.largePlots = p.id === 'caravan';
      updateAll(); showToast(`Profil: ${p.name}`);
    }));
    document.getElementById('input-consumption').addEventListener('input', e => { state.consumption = Math.max(1, Number(e.target.value) || 6.5); updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-tank').addEventListener('input', e => { state.tankLiters = Math.max(20, Math.min(180, Number(e.target.value) || 55)); updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-speed').addEventListener('input', e => { state.avgSpeed = Math.max(20, Math.min(150, Number(e.target.value) || 85)); updateAll({ skipStagesRebuild: true }); });
    document.getElementById('btn-apply-speed').addEventListener('click', () => { state.stages.forEach(s => { s.speed = state.avgSpeed; }); updateAll(); showToast(`Rychlost ${state.avgSpeed} km/h nastavena pro všechny etapy.`); });
    document.getElementById('chk-trailer').addEventListener('change', e => { state.hasTrailer = e.target.checked; updateAll(); });
    document.getElementById('chk-dog').addEventListener('change', e => { state.withDog = e.target.checked; updateAll(); if (state.withDog) showToast('Zapnut filtr „Pes povolen“ a pravidla pro psy.'); });
    document.getElementById('chk-drone').addEventListener('change', e => { state.withDrone = e.target.checked; updateAll(); if (state.withDrone) showToast('Přidána pravidla pro drony.'); });
    document.getElementById('input-fuel-czk').addEventListener('input', e => { state.fuelPriceCZK = Math.max(0, Number(e.target.value) || 0); state.fuelPricesManual = true; updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-fuel-eur').addEventListener('input', e => { state.fuelPriceEUR = Math.max(0, Number(e.target.value) || 0); state.fuelPricesManual = true; updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-fuel-ratio').addEventListener('input', e => { state.fuelCzRatio = Number(e.target.value) || 0; updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-rate-eur').addEventListener('input', e => { state.rateEUR = Math.max(1, Number(e.target.value) || 24.34); state.ratesManual = true; updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-rate-pln').addEventListener('input', e => { state.ratePLN = Math.max(0.5, Number(e.target.value) || 5.50); state.ratesManual = true; updateAll({ skipStagesRebuild: true }); });

    // Stages manual editing
    const stEl = document.getElementById('stages-timeline');
    stEl.addEventListener('click', e => {
      const eb = e.target.closest('[data-stage-edit]'); if (eb) { state.editingStageId = state.editingStageId === eb.dataset.stageEdit ? null : eb.dataset.stageEdit; updateAll(); return; }
      const db = e.target.closest('[data-stage-delete]'); if (db) { state.stages = state.stages.filter(s => s.id !== db.dataset.stageDelete); if (state.editingStageId === db.dataset.stageDelete) state.editingStageId = null; updateAll(); return; }
      const mb = e.target.closest('[data-stage-move]'); if (mb) { const i = Number(mb.dataset.idx); if (mb.dataset.stageMove === 'up' && i > 0) { [state.stages[i - 1], state.stages[i]] = [state.stages[i], state.stages[i - 1]]; updateAll(); } else if (mb.dataset.stageMove === 'down' && i < state.stages.length - 1) { [state.stages[i + 1], state.stages[i]] = [state.stages[i], state.stages[i + 1]]; updateAll(); } }
    });
    stEl.addEventListener('input', e => {
      const inp = e.target.closest('[data-stage-field]'); if (!inp) return;
      const st = state.stages.find(s => s.id === inp.dataset.stageId); if (!st) return;
      const f = inp.dataset.stageField;
      if (f === 'km' || f === 'speed') st[f] = Number(inp.value) || 0;
      else { st[f] = inp.value; if (f === 'from') st.fromCoords = null; if (f === 'to') st.toCoords = null; const c = inp.closest('.stage-card')?.querySelector('.stage-cities'); if (c) c.textContent = `${st.from} → ${st.to}`; }
      updateAll({ skipStagesRebuild: true });
    });
    document.getElementById('btn-add-stage').addEventListener('click', () => {
      const last = state.stages[state.stages.length - 1], id = `st_${Date.now()}`;
      state.stages.push({ id, from: last ? last.to : state.origin.name, to: 'Nový cíl', km: 120, speed: state.avgSpeed, note: '' });
      state.editingStageId = id; updateAll();
    });

    // TAB 2: Tolls
    document.getElementById('chk-tunnels-rt').addEventListener('change', e => { state.tunnelsRoundTrip = e.target.checked; updateAll(); });
    document.getElementById('tunnels-list').addEventListener('change', e => { const c = e.target.closest('input[data-tunnel-id]'); if (!c) return; if (c.checked) { if (!state.selectedTunnels.includes(c.dataset.tunnelId)) state.selectedTunnels.push(c.dataset.tunnelId); } else state.selectedTunnels = state.selectedTunnels.filter(x => x !== c.dataset.tunnelId); updateAll(); });
    document.getElementById('btn-add-fee').addEventListener('click', () => { const n = document.getElementById('fee-name'), a = document.getElementById('fee-amount'), name = n.value.trim(), amt = Number(a.value); if (!name || !(amt > 0)) { showToast('Zadejte název a částku.'); return; } state.customFees.push({ id: `fee_${Date.now()}`, name, amount: amt, currency: document.getElementById('fee-currency').value, roundTrip: document.getElementById('fee-rt').checked }); n.value = ''; a.value = ''; updateAll(); showToast(`Poplatek „${name}“ přidán.`); });
    document.getElementById('custom-fees-list').addEventListener('click', e => { const b = e.target.closest('[data-remove-fee]'); if (b) { state.customFees = state.customFees.filter(f => f.id !== b.dataset.removeFee); updateAll(); } });

    // TAB 3: Tipy (adds directly to Cestovat přes!)
    document.querySelectorAll('[data-tip-mode]').forEach(b => b.addEventListener('click', () => { state.tipMode = b.dataset.tipMode; renderTab3Tipy(); persistCurrentState(); }));
    document.getElementById('input-perimeter').addEventListener('input', e => { state.perimeterKm = Number(e.target.value) || 25; renderTab3Tipy(); persistCurrentState(); });
    document.querySelectorAll('[data-poi-cat]').forEach(b => b.addEventListener('click', () => { state.poiCategory = b.dataset.poiCat; renderTab3Tipy(); persistCurrentState(); }));
    document.getElementById('tips-cards-grid').addEventListener('click', e => {
      const pb = e.target.closest('[data-add-poi]');
      if (pb) {
        const poi = DATA.POIS.find(p => p.id === pb.dataset.addPoi); if (!poi) return;
        const exIdx = state.viaPoints.findIndex(v => v.poiId === poi.id);
        if (exIdx !== -1) {
          state.viaPoints.splice(exIdx, 1);
          syncRouteAndRebuild(state.countriesManual);
          showToast(`Odebráno z trasy: ${poi.name}`);
        } else {
          state.viaPoints.push({ id: `via_${Date.now()}`, name: poi.name, country: poi.country, coords: poi.coords, poiId: poi.id, isExplicitStop: true, note: `Tip po cestě (${poi.corridor})` });
          syncRouteAndRebuild(state.countriesManual);
          showToast(`✓ Přidáno do „Cestovat přes“: ${poi.name}`);
        }
        return;
      }
      const rb = e.target.closest('[data-toggle-rest]');
      if (rb) {
        const rest = DATA.RESTAURANTS.find(r => r.id === rb.dataset.toggleRest); if (!rest) return;
        if (state.selectedRestaurants.includes(rest.id)) {
          state.selectedRestaurants = state.selectedRestaurants.filter(x => x !== rest.id);
          state.viaPoints = state.viaPoints.filter(v => v.restId !== rest.id);
          syncRouteAndRebuild(state.countriesManual);
          showToast(`Odebráno: ${rest.name}`);
        } else {
          state.selectedRestaurants.push(rest.id);
          if (rest.type === 'on_way') {
            state.viaPoints.push({ id: `via_${Date.now()}`, name: rest.name, country: rest.country, coords: rest.coords, restId: rest.id, isExplicitStop: true, note: `Oběd/pauza: ${rest.dish}` });
            syncRouteAndRebuild(state.countriesManual);
          } else {
            updateAll();
          }
          showToast(`✓ Vloženo do itineráře: ${rest.name}`);
        }
      }
    });

    // TAB 4: Camps
    document.querySelectorAll('[data-camp-scope]').forEach(b => b.addEventListener('click', () => {
      state.campScope = b.dataset.campScope;
      renderTab4Kempy();
      persistCurrentState();
    }));
    const btnOsmCamps = document.getElementById('btn-find-osm-camps');
    if (btnOsmCamps) btnOsmCamps.addEventListener('click', fetchOsmCampsOnline);
    document.getElementById('camp-sort-select').addEventListener('change', e => { state.campSort = e.target.value; renderTab4Kempy(); persistCurrentState(); });
    document.getElementById('camp-country-pills').addEventListener('click', e => { const b = e.target.closest('[data-camp-country]'); if (b) { state.campCountryFilter = b.dataset.campCountry; renderTab4Kempy(); persistCurrentState(); } });
    document.getElementById('flt-rooftop').addEventListener('click', () => { state.campFilters.rooftopTent = !state.campFilters.rooftopTent; renderTab4Kempy(); persistCurrentState(); });
    document.getElementById('flt-caravan').addEventListener('click', () => { state.campFilters.largePlots = !state.campFilters.largePlots; renderTab4Kempy(); persistCurrentState(); });
    document.getElementById('flt-dog').addEventListener('click', () => { if (state.withDog) { showToast('Filtr je zapnutý volbou „Cestuji se psem“.'); return; } state.campFilters.dogFriendly = !state.campFilters.dogFriendly; renderTab4Kempy(); persistCurrentState(); });
    document.getElementById('camps-grid').addEventListener('click', e => {
      const viaBtn = e.target.closest('[data-add-camp-via]');
      if (viaBtn) {
        const c = getAllCamps().find(x => x.id === viaBtn.dataset.addCampVia);
        if (!c) return;
        const exIdx = state.viaPoints.findIndex(v => v.campId === c.id);
        if (exIdx !== -1) {
          state.viaPoints.splice(exIdx, 1);
          syncRouteAndRebuild(state.countriesManual);
          showToast(`Nocleh odebrán z trasy: ${c.name}`);
        } else {
          state.viaPoints.push({
            id: `via_${Date.now()}`,
            name: c.name,
            country: c.country,
            coords: c.coords,
            campId: c.id,
            isExplicitStop: true,
            note: `Nocleh po cestě (${c.region})`
          });
          syncRouteAndRebuild(state.countriesManual);
          showToast(`✓ Nocleh přidán do trasy: ${c.name}`);
        }
        return;
      }
      const b = e.target.closest('[data-use-camp]'); if (!b) return;
      const c = getAllCamps().find(x => x.id === b.dataset.useCamp); if (!c) return;
      const m = computeMetrics();
      const cCurr = getCountryCurrency(c.country);
      const cCzk = c.priceEur * m.rates.EUR;
      const priceLabel = cCurr === 'CZK' ? fmtCZK(cCzk) : fmtCurr(czkToCurr(cCzk, cCurr, m.rates), cCurr);
      state.selectedCampId = c.id; state.budget.nightPriceEur = c.priceEur;
      updateAll(); showToast(`✓ Kemp „${c.name}“ (${priceLabel}/noc) propsán do rozpočtu!`);
    });

    // TAB 5: Rules & Pre-Trip Checklist
    document.getElementById('rules-country-tabs').addEventListener('click', e => { const b = e.target.closest('[data-rule-country]'); if (b) { state.rulesCountry = b.dataset.ruleCountry; renderTab5Pravidla(); persistCurrentState(); } });
    document.getElementById('rules-quick-toggles').addEventListener('click', e => { const b = e.target.closest('[data-quick-toggle]'); if (!b) return; const t = b.dataset.quickToggle; if (t === 'trailer') state.hasTrailer = !state.hasTrailer; else if (t === 'dog') state.withDog = !state.withDog; else state.withDrone = !state.withDrone; updateAll(); });
    const pretripEl = document.getElementById('pretrip-checklist');
    if (pretripEl) {
      pretripEl.addEventListener('change', e => {
        const chk = e.target.closest('input[data-pretrip-id]');
        if (!chk) return;
        if (!state.checklistDone) state.checklistDone = {};
        state.checklistDone[chk.dataset.pretripId] = chk.checked;
        renderTab5Pravidla();
        persistCurrentState();
      });
    }
    const btnResetChecklist = document.getElementById('btn-reset-checklist');
    if (btnResetChecklist) {
      btnResetChecklist.addEventListener('click', () => {
        state.checklistDone = {};
        renderTab5Pravidla();
        persistCurrentState();
        showToast('Kontrolní seznam před odjezdem vynulován.');
      });
    }

    // TAB 6: Budget, Quick FX Converter & Saved Trips
    const fxLocInp = document.getElementById('input-fx-local');
    const fxCzkInp = document.getElementById('input-fx-czk');
    if (fxLocInp && fxCzkInp) {
      fxLocInp.addEventListener('input', () => {
        fxLocInp.dataset.touched = '1';
        const m = computeMetrics();
        const rCzk = currRateToCzk(m.destCurrency, m.rates);
        const val = Math.max(0, Number(fxLocInp.value) || 0);
        fxCzkInp.value = Math.round(val * rCzk);
      });
      fxCzkInp.addEventListener('input', () => {
        fxLocInp.dataset.touched = '1';
        const m = computeMetrics();
        const rCzk = currRateToCzk(m.destCurrency, m.rates) || 1;
        const val = Math.max(0, Number(fxCzkInp.value) || 0);
        const dec = DATA.CURRENCIES[m.destCurrency]?.decimals ?? 2;
        fxLocInp.value = dec === 0 ? Math.round(val / rCzk) : Number((val / rCzk).toFixed(dec));
      });
    }
    document.getElementById('input-budget-nights').addEventListener('input', e => { state.budget.nights = Math.max(0, Number(e.target.value) || 0); state.budget.nightsManual = true; updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-budget-night-eur').addEventListener('input', e => { state.budget.nightPriceEur = Math.max(0, Number(e.target.value) || 0); state.selectedCampId = null; updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-budget-food-pp').addEventListener('input', e => { state.budget.foodPerPersonDayCzk = Math.max(0, Number(e.target.value) || 0); updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-budget-acts-eur').addEventListener('input', e => { state.budget.activitiesEur = Math.max(0, Number(e.target.value) || 0); updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-budget-reserve').addEventListener('input', e => { state.budget.reservePct = Math.max(0, Math.min(50, Number(e.target.value) || 0)); updateAll({ skipStagesRebuild: true }); });
    document.getElementById('input-trip-name').addEventListener('input', e => { state.tripName = e.target.value; persistCurrentState(); document.getElementById('export-preview').value = buildPlainTextItinerary(computeMetrics()); });

    document.getElementById('btn-save-trip').addEventListener('click', () => {
      const name = (state.tripName || '').trim() || `${state.origin.name} → ${state.destination.name}`, m = computeMetrics();
      const entry = { id: `trip_${Date.now()}`, name, routeLabel: state.countries.join(' → '), totalKm: m.totalKm, totalCzk: m.grandTotalCzk, savedAt: new Date().toLocaleDateString('cs-CZ'), snapshot: JSON.parse(JSON.stringify(state)) };
      const i = savedTrips.findIndex(t => t.name.toLowerCase() === name.toLowerCase());
      if (i !== -1) savedTrips[i] = entry; else savedTrips.unshift(entry);
      persistSavedTrips(); renderSavedTripsList(); showToast(`Cesta „${name}“ uložena.`);
    });
    document.getElementById('btn-reset-trip').addEventListener('click', () => { state = createDefaultState(); updateAll(); fetchLiveRatesAndFuel(false); tryRefineRoadDistancesOnline(); switchTab('trasa'); showToast('Obnovena výchozí trasa (vaše uložené auto a předvolby zůstaly zachovány).'); });
    document.getElementById('saved-trips-list').addEventListener('click', e => {
      const lb = e.target.closest('[data-load-trip]');
      if (lb) {
        const f = savedTrips.find(t => t.id === lb.dataset.loadTrip); if (!f) return;
        const d = createDefaultState();
        state = { ...d, ...JSON.parse(JSON.stringify(f.snapshot)), origin: { ...d.origin, ...(f.snapshot.origin || {}) }, destination: { ...d.destination, ...(f.snapshot.destination || {}) }, campFilters: { ...d.campFilters, ...(f.snapshot.campFilters || {}) }, checklistDone: { ...d.checklistDone, ...(f.snapshot.checklistDone || {}) }, budget: { ...d.budget, ...(f.snapshot.budget || {}) } };
        updateAll(); tryRefineRoadDistancesOnline(); switchTab('trasa'); showToast(`Načtena cesta: „${f.name}“.`); return;
      }
      const db = e.target.closest('[data-delete-trip]');
      if (db) { savedTrips = savedTrips.filter(t => t.id !== db.dataset.deleteTrip); persistSavedTrips(); renderSavedTripsList(); showToast('Uložená cesta smazána.'); }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    switchTab(state.activeTab || 'trasa');
    updateAll();
    fetchLiveRatesAndFuel(false);
    tryRefineRoadDistancesOnline();
    window.addEventListener('pagehide', persistCurrentState);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') persistCurrentState();
    });
  });
})();
