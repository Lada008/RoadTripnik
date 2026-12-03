/* ==========================================================================
   RoadTripník – Databáze míst pro našeptávač, aktuálních cen PHM v Evropě,
   mýta, zastávek, kempů, restaurací, pravidel zemí a GPS souřadnic.
   ========================================================================== */

window.ROADTRIPNIK_DATA = (() => {
  const VEHICLE_PROFILES = {
    car: { id: 'car', name: 'Běžné auto', consumption: 6.5, speed: 90, defaultTrailer: false, tankLiters: 55 },
    rooftop: { id: 'rooftop', name: 'Auto + střešní stan', consumption: 8.2, speed: 85, defaultTrailer: false, tankLiters: 60 },
    caravan: { id: 'caravan', name: 'Karavan / obytňák', consumption: 10.5, speed: 75, defaultTrailer: true, tankLiters: 75 }
  };

  const ALL_COUNTRIES = ['CZ', 'AT', 'SI', 'HR', 'SK', 'PL', 'HU', 'IT', 'DE', 'BA', 'ME'];

  const DEFAULT_RATES = {
    EUR: 24.335,
    PLN: 5.502,
    HUF: 0.0663,
    BAM: 12.442,
    date: '2026-12-02',
    source: 'ČNB / ECB'
  };

  const CURRENCIES = {
    CZK: { code: 'CZK', symbol: 'Kč', name: 'Česká koruna', decimals: 0 },
    EUR: { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
    PLN: { code: 'PLN', symbol: 'zł', name: 'Polský zlotý', decimals: 2 },
    HUF: { code: 'HUF', symbol: 'Ft', name: 'Maďarský forint', decimals: 0 },
    BAM: { code: 'BAM', symbol: 'KM', name: 'Bosenská marka', decimals: 2 }
  };

  const FUEL_META = {
    date: '2026-12-03',
    source: 'EK Weekly Oil Bulletin'
  };

  // Aktuální ceny PHM v Evropě (EUR/l, EK Weekly Oil Bulletin / EU data – automaticky aktualizováno přes live-data.json)
  // + dálniční přirážka a praktický tip pro tankování v dané zemi
  const FUEL_PRICES = {
    CZ: {
      petrol95: 1.576,
      diesel: 1.783,
      lpg: 0.76,
      highwayExtra: 0.14,
      tip: 'Před odjezdem dotankujte plnou mimo dálnici (např. Mikulov, Břeclav, Rozvadov) – vyplatí se oproti dálnicím v AT, DE i IT.'
    },
    AT: {
      petrol95: 1.531,
      diesel: 1.901,
      lpg: 0.98,
      highwayExtra: 0.48,
      tip: 'NIKDY netankujte přímo na rakouské dálnici (přirážka +10 až +14 Kč/l)! Stačí sjet 2 km do nejbližší obce (JET, Hofer Diskont, Avanti).'
    },
    SI: {
      petrol95: 1.395,
      diesel: 1.666,
      lpg: 0.95,
      highwayExtra: 0.28,
      tip: 'Ve Slovinsku jsou ceny státem regulované POUZE mimo dálnice! Sjeďte na sjezdu (Maribor, Ptuj, Postojna) a natankujte za skvělou cenu.'
    },
    HR: {
      petrol95: 1.615,
      diesel: 1.945,
      lpg: 0.86,
      highwayExtra: 0.04,
      tip: 'Chorvatsko má jednotné regulované ceny základního paliva i na dálnicích (INA, Crodux, Petrol) – pozor jen na dražší prémiová paliva „Class Plus“!'
    },
    SK: {
      petrol95: 1.571,
      diesel: 1.854,
      lpg: 0.78,
      highwayExtra: 0.16,
      tip: 'Ceny jsou blízko českým, na dálnici D1/D2 bývá palivo o 3–4 Kč/l dražší než ve městech.'
    },
    PL: {
      petrol95: 1.313,
      diesel: 1.633,
      lpg: 0.72,
      highwayExtra: 0.18,
      tip: 'Jedno z nejlevnějších paliv v EU! Pokud jedete přes Polsko, určitě dotankujte plnou před opuštěním země (Orlen, Circle K mimo dálnici).'
    },
    HU: {
      petrol95: 1.569,
      diesel: 1.876,
      lpg: 0.92,
      highwayExtra: 0.18,
      tip: 'Mimo dálnice v Maďarsku natankujete za slušnou cenu (MOL, Auchan). Na dálnici M1/M7 jsou ceny citelně vyšší.'
    },
    IT: {
      petrol95: 1.928,
      diesel: 2.190,
      lpg: 0.78,
      highwayExtra: 0.30,
      tip: 'Drahý benzín i nafta! Vždy volte samoobslužný stojan „SELF“ (obsluha „SERVITO“ přidá +5 Kč/l) a vyhněte se čerpačkám na autostrádě. LPG je naopak levné.'
    },
    DE: {
      petrol95: 1.862,
      diesel: 2.095,
      lpg: 1.04,
      highwayExtra: 0.42,
      tip: 'Německé dálniční pumpy (Autobahntankstelle) patří k nejdražším v Evropě! Sjeďte k Autohofu u sjezdu nebo natankujte ještě v ČR/PL/AT mimo dálnici.'
    },
    BA: {
      petrol95: 1.523,
      diesel: 1.848,
      lpg: 0.81,
      highwayExtra: 0.05,
      tip: 'Výhodné palivo na Balkáně! Při cestě k jižnímu Jadranu nebo do Černé Hory se vyplatí vzít plnou v Bosně (Energopetrol, INA, Gazprom).'
    },
    ME: {
      petrol95: 1.490,
      diesel: 1.680,
      lpg: 0.78,
      highwayExtra: 0.03,
      tip: 'Ceny jsou státem regulované a jednotné po celé zemi (Eko, INA, Petrol) – výhodnější než v Chorvatsku i Itálii.'
    }
  };

  // Tranzitní koridory mezi zeměmi pro automatickou detekci průjezdních zemí
  const CORRIDOR_TRANSIT = {
    'CZ-HR': ['AT', 'SI'],
    'CZ-SI': ['AT'],
    'CZ-IT': ['AT'],
    'CZ-BA': ['AT', 'SI', 'HR'],
    'CZ-ME': ['AT', 'SI', 'HR'],
    'CZ-HU': ['SK'],
    'SK-HR': ['HU'],
    'SK-SI': ['AT'],
    'SK-IT': ['AT'],
    'SK-BA': ['HU', 'HR'],
    'SK-ME': ['HU', 'HR'],
    'PL-HR': ['CZ', 'AT', 'SI'],
    'PL-SI': ['CZ', 'AT'],
    'PL-IT': ['CZ', 'AT'],
    'PL-AT': ['CZ'],
    'PL-HU': ['SK'],
    'DE-HR': ['AT', 'SI'],
    'DE-SI': ['AT'],
    'DE-IT': ['AT'],
    'AT-HR': ['SI'],
    'AT-BA': ['SI', 'HR'],
    'AT-ME': ['SI', 'HR'],
    'SI-BA': ['HR'],
    'SI-ME': ['HR'],
    'HU-ME': ['HR', 'BA'],
    'HU-BA': ['HR'],
    'IT-HR': ['SI'],
    'HR-ME': []
  };

  // Rozsáhlá databáze míst pro okamžitý našeptávač (města, regiony, ostrovy, hraniční přechody)
  // transitCoords = bod na dálničním obchvatu / hlavním tahu (použije se při "Cestovat přes", aby navigace nevedla do centra!)
  const PLACES_DB = [
    // CZ
    { name: 'Brno', region: 'Jihomoravský kraj', country: 'CZ', coords: [49.1951, 16.6068], transitCoords: [49.1538, 16.5975], transitLabel: 'D1/D52 Brno-jih' },
    { name: 'Praha', region: 'Hlavní město', country: 'CZ', coords: [50.0755, 14.4378], transitCoords: [49.9922, 14.5130], transitLabel: 'D0 Pražský okruh' },
    { name: 'Ostrava', region: 'Moravskoslezský kraj', country: 'CZ', coords: [49.8209, 18.2625], transitCoords: [49.8458, 18.2119], transitLabel: 'D1 obchvat' },
    { name: 'Olomouc', region: 'Olomoucký kraj', country: 'CZ', coords: [49.5938, 17.2509], transitCoords: [49.5668, 17.2695], transitLabel: 'D35/D46 obchvat' },
    { name: 'Plzeň', region: 'Plzeňský kraj', country: 'CZ', coords: [49.7384, 13.3736], transitCoords: [49.7016, 13.3845], transitLabel: 'D5 obchvat' },
    { name: 'České Budějovice', region: 'Jihočeský kraj', country: 'CZ', coords: [48.9745, 14.4743], transitCoords: [48.9720, 14.5190], transitLabel: 'D3 obchvat' },
    { name: 'Hradec Králové', region: 'Královéhradecký kraj', country: 'CZ', coords: [50.2104, 15.8252], transitCoords: [50.2285, 15.7640], transitLabel: 'D11/D35 uzel' },
    { name: 'Pardubice', region: 'Pardubický kraj', country: 'CZ', coords: [50.0343, 15.7812], transitCoords: [50.0560, 15.7620], transitLabel: 'I/37 obchvat' },
    { name: 'Liberec', region: 'Liberecký kraj', country: 'CZ', coords: [50.7663, 15.0543], transitCoords: [50.7495, 15.0510], transitLabel: 'I/35 průtah' },
    { name: 'Zlín', region: 'Zlínský kraj', country: 'CZ', coords: [49.2244, 17.6628], transitCoords: [49.2102, 17.5390], transitLabel: 'D55 Otrokovice' },
    { name: 'Luhačovice', region: 'Zlínský kraj (lázně)', country: 'CZ', coords: [49.0998, 17.7575] },
    { name: 'Polichno', region: 'Zlínský kraj (u Luhačovic)', country: 'CZ', coords: [49.0802, 17.7163] },
    { name: 'Uherský Brod', region: 'Zlínský kraj', country: 'CZ', coords: [49.0251, 17.6472], transitCoords: [49.0298, 17.6480], transitLabel: 'I/50 obchvat' },
    { name: 'Uherské Hradiště', region: 'Zlínský kraj', country: 'CZ', coords: [49.0698, 17.4597], transitCoords: [49.0762, 17.4345], transitLabel: 'D55 / I/50' },
    { name: 'Otrokovice', region: 'Zlínský kraj', country: 'CZ', coords: [49.2094, 17.5309], transitCoords: [49.2102, 17.5390], transitLabel: 'D55 obchvat' },
    { name: 'Vizovice', region: 'Zlínský kraj', country: 'CZ', coords: [49.2225, 17.8544] },
    { name: 'Slavičín', region: 'Zlínský kraj', country: 'CZ', coords: [49.0877, 17.8736] },
    { name: 'Bojkovice', region: 'Zlínský kraj', country: 'CZ', coords: [49.0389, 17.8161] },
    { name: 'Valašské Klobouky', region: 'Zlínský kraj', country: 'CZ', coords: [49.1400, 18.0075] },
    { name: 'Vsetín', region: 'Zlínský kraj', country: 'CZ', coords: [49.3387, 17.9962] },
    { name: 'Valašské Meziříčí', region: 'Zlínský kraj', country: 'CZ', coords: [49.4718, 17.9711] },
    { name: 'Rožnov pod Radhoštěm', region: 'Zlínský kraj', country: 'CZ', coords: [49.4585, 18.1430] },
    { name: 'Kroměříž', region: 'Zlínský kraj', country: 'CZ', coords: [49.2979, 17.3931], transitCoords: [49.3130, 17.3860], transitLabel: 'D1 exit Kroměříž' },
    { name: 'Přerov', region: 'Olomoucký kraj', country: 'CZ', coords: [49.4551, 17.4509] },
    { name: 'Prostějov', region: 'Olomoucký kraj', country: 'CZ', coords: [49.4719, 17.1118], transitCoords: [49.4695, 17.1430], transitLabel: 'D46 obchvat' },
    { name: 'Šumperk', region: 'Olomoucký kraj', country: 'CZ', coords: [49.9653, 16.9706] },
    { name: 'Hodonín', region: 'Jihomoravský kraj', country: 'CZ', coords: [48.8489, 17.1324], transitCoords: [48.8615, 17.1080], transitLabel: 'I/55 obchvat' },
    { name: 'Kyjov', region: 'Jihomoravský kraj', country: 'CZ', coords: [49.0102, 17.1225] },
    { name: 'Vyškov', region: 'Jihomoravský kraj', country: 'CZ', coords: [49.2775, 16.9990], transitCoords: [49.2665, 17.0010], transitLabel: 'D1 exit Vyškov' },
    { name: 'Blansko', region: 'Jihomoravský kraj', country: 'CZ', coords: [49.3631, 16.6445] },
    { name: 'Opava', region: 'Moravskoslezský kraj', country: 'CZ', coords: [49.9387, 17.9026] },
    { name: 'Frýdek-Místek', region: 'Moravskoslezský kraj', country: 'CZ', coords: [49.6856, 18.3504], transitCoords: [49.6695, 18.3540], transitLabel: 'D48 obchvat' },
    { name: 'Nový Jičín', region: 'Moravskoslezský kraj', country: 'CZ', coords: [49.5943, 18.0103] },
    { name: 'Jihlava', region: 'Kraj Vysočina', country: 'CZ', coords: [49.3961, 15.5912], transitCoords: [49.4295, 15.6025], transitLabel: 'D1 exit 112' },
    { name: 'Třebíč', region: 'Kraj Vysočina', country: 'CZ', coords: [49.2149, 15.8817] },
    { name: 'Ústí nad Labem', region: 'Ústecký kraj', country: 'CZ', coords: [50.6607, 14.0323], transitCoords: [50.6840, 13.9780], transitLabel: 'D8 obchvat' },
    { name: 'Teplice', region: 'Ústecký kraj', country: 'CZ', coords: [50.6404, 13.8245] },
    { name: 'Most', region: 'Ústecký kraj', country: 'CZ', coords: [50.5030, 13.6362] },
    { name: 'Karlovy Vary', region: 'Karlovarský kraj', country: 'CZ', coords: [50.2319, 12.8712] },
    { name: 'Tábor', region: 'Jihočeský kraj', country: 'CZ', coords: [49.4144, 14.6578], transitCoords: [49.4125, 14.7060], transitLabel: 'D3 obchvat' },
    { name: 'Písek', region: 'Jihočeský kraj', country: 'CZ', coords: [49.3088, 14.1475] },
    { name: 'Mladá Boleslav', region: 'Středočeský kraj', country: 'CZ', coords: [50.4113, 14.9032], transitCoords: [50.4050, 14.9330], transitLabel: 'D10 obchvat' },
    { name: 'Kolín', region: 'Středočeský kraj', country: 'CZ', coords: [50.0281, 15.2006] },
    { name: 'Trutnov', region: 'Královéhradecký kraj', country: 'CZ', coords: [50.5610, 15.9127] },
    { name: 'Náchod', region: 'Královéhradecký kraj', country: 'CZ', coords: [50.4167, 16.1629] },
    { name: 'Mikulov', region: 'Jižní Morava (přechod AT)', country: 'CZ', coords: [48.8056, 16.6378], transitCoords: [48.7985, 16.6335], transitLabel: 'I/52 tah na AT' },
    { name: 'Znojmo', region: 'Jižní Morava', country: 'CZ', coords: [48.8555, 16.0488], transitCoords: [48.8425, 16.0590], transitLabel: 'I/38 směr AT' },
    { name: 'Břeclav', region: 'Jižní Morava (D2)', country: 'CZ', coords: [48.7590, 16.8820], transitCoords: [48.7555, 16.8490], transitLabel: 'D2 uzel Břeclav' },
    { name: 'Český Krumlov', region: 'Jižní Čechy', country: 'CZ', coords: [48.8127, 14.3175] },
    { name: 'Lipno nad Vltavou', region: 'Šumava', country: 'CZ', coords: [48.6391, 14.2286] },
    // AT
    { name: 'Vídeň (Wien)', region: 'Rakousko', country: 'AT', coords: [48.2082, 16.3738], transitCoords: [48.1178, 16.3324], transitLabel: 'obchvat S1/A2 Vösendorf' },
    { name: 'Wiener Neustadt', region: 'Dolní Rakousko (A2)', country: 'AT', coords: [47.8151, 16.2465], transitCoords: [47.8045, 16.2055], transitLabel: 'A2 Südautobahn' },
    { name: 'Štýrský Hradec (Graz)', region: 'Štýrsko', country: 'AT', coords: [47.0707, 15.4395], transitCoords: [47.0014, 15.4056], transitLabel: 'uzel A2/A9 Graz-West' },
    { name: 'Linec (Linz)', region: 'Horní Rakousko', country: 'AT', coords: [48.3069, 14.2858], transitCoords: [48.2412, 14.2735], transitLabel: 'uzel A1/A7 Linz' },
    { name: 'Salzburg', region: 'Salcbursko', country: 'AT', coords: [47.8095, 13.0550], transitCoords: [47.7820, 12.9760], transitLabel: 'uzel A1/A10 Salzburg' },
    { name: 'Innsbruck', region: 'Tyrolsko', country: 'AT', coords: [47.2692, 11.4041], transitCoords: [47.2465, 11.4045], transitLabel: 'uzel A12/A13 Brenner' },
    { name: 'Villach', region: 'Korutany', country: 'AT', coords: [46.6111, 13.8558], transitCoords: [46.6315, 13.8890], transitLabel: 'uzel A2/A10/A11 Villach' },
    { name: 'Klagenfurt (Wörthersee)', region: 'Korutany', country: 'AT', coords: [46.6247, 14.3053], transitCoords: [46.6455, 14.3075], transitLabel: 'A2 obchvat Klagenfurt' },
    { name: 'Zell am See', region: 'Salcbursko', country: 'AT', coords: [47.3235, 12.7968] },
    { name: 'Hallstatt', region: 'Solná komora', country: 'AT', coords: [47.5622, 13.6493] },
    { name: 'Schladming (Dachstein)', region: 'Štýrsko', country: 'AT', coords: [47.3924, 13.6869] },
    { name: 'Grossglockner (Heiligenblut)', region: 'Korutany / Alpy', country: 'AT', coords: [47.0397, 12.8427] },
    // SI
    { name: 'Maribor', region: 'Slovinsko (tah HR)', country: 'SI', coords: [46.5547, 15.6459], transitCoords: [46.4945, 15.6894], transitLabel: 'uzel A1/A4 Slivnica' },
    { name: 'Lublaň (Ljubljana)', region: 'Slovinsko', country: 'SI', coords: [46.0569, 14.5058], transitCoords: [46.0402, 14.4328], transitLabel: 'obchvat A1/A2 Kozarje' },
    { name: 'Jezero Bled', region: 'Julské Alpy', country: 'SI', coords: [46.3683, 14.1146] },
    { name: 'Bohinjské jezero', region: 'Triglavský NP', country: 'SI', coords: [46.2835, 13.8602] },
    { name: 'Bovec / Kobarid (Soča)', region: 'Údolí řeky Soči', country: 'SI', coords: [46.2475, 13.5790] },
    { name: 'Piran / Portorož', region: 'Slovinské pobřeží', country: 'SI', coords: [45.5283, 13.5683] },
    { name: 'Koper', region: 'Slovinské pobřeží', country: 'SI', coords: [45.5481, 13.7302], transitCoords: [45.5450, 13.7580], transitLabel: 'A1/H5 obchvat' },
    { name: 'Ptuj', region: 'Východní Slovinsko', country: 'SI', coords: [46.4201, 15.8702], transitCoords: [46.4495, 15.8875], transitLabel: 'A4 tah na Macelj' },
    { name: 'Postojna', region: 'Kras (SI)', country: 'SI', coords: [45.7744, 14.2153], transitCoords: [45.7640, 14.2125], transitLabel: 'A1 uzel Postojna' },
    // HR
    { name: 'Starigrad-Paklenica', region: 'Severní Dalmácie (HR)', country: 'HR', coords: [44.2943, 15.4397] },
    { name: 'Zadar', region: 'Severní Dalmácie', country: 'HR', coords: [44.1194, 15.2314], transitCoords: [44.1325, 15.3982], transitLabel: 'A1 uzel Zadar' },
    { name: 'Plitvická jezera', region: 'Lika (HR)', country: 'HR', coords: [44.8654, 15.5820] },
    { name: 'Záhřeb (Zagreb)', region: 'Chorvatsko', country: 'HR', coords: [45.8150, 15.9819], transitCoords: [45.7642, 15.8620], transitLabel: 'obchvat A3/A1 Lučko' },
    { name: 'Karlovac', region: 'Chorvatsko (A1 / D1)', country: 'HR', coords: [45.4929, 15.5553], transitCoords: [45.5125, 15.5520], transitLabel: 'A1 uzel Karlovac' },
    { name: 'Varaždin', region: 'Severní Chorvatsko (A4)', country: 'HR', coords: [46.3057, 16.3366], transitCoords: [46.3080, 16.3955], transitLabel: 'A4 uzel Varaždin' },
    { name: 'Split', region: 'Střední Dalmácie', country: 'HR', coords: [43.5081, 16.4402], transitCoords: [43.5833, 16.5992], transitLabel: 'A1 uzel Dugopolje' },
    { name: 'Makarska', region: 'Makarská riviéra', country: 'HR', coords: [43.2969, 17.0178], transitCoords: [43.3560, 17.0720], transitLabel: 'A1 Zagvozd / tunel Sv. Ilija' },
    { name: 'Živogošće (Živogoště)', region: 'Makarská riviéra', country: 'HR', coords: [43.1869, 17.1636], aliases: ['zivogoste', 'zivogosce', 'blato', 'mala duba', 'dole'] },
    { name: 'Brela', region: 'Makarská riviéra', country: 'HR', coords: [43.3688, 16.9293] },
    { name: 'Baška Voda', region: 'Makarská riviéra', country: 'HR', coords: [43.3569, 16.9495] },
    { name: 'Tučepi', region: 'Makarská riviéra', country: 'HR', coords: [43.2683, 17.0558] },
    { name: 'Podgora', region: 'Makarská riviéra', country: 'HR', coords: [43.2422, 17.0772] },
    { name: 'Igrane', region: 'Makarská riviéra', country: 'HR', coords: [43.2003, 17.1419] },
    { name: 'Drvenik', region: 'Makarská riviéra', country: 'HR', coords: [43.1536, 17.2481] },
    { name: 'Zaostrog', region: 'Makarská riviéra', country: 'HR', coords: [43.1394, 17.2797] },
    { name: 'Gradac', region: 'Makarská riviéra', country: 'HR', coords: [43.1056, 17.3408] },
    { name: 'Orebić (Pelješac)', region: 'Jižní Dalmácie', country: 'HR', coords: [42.9856, 17.1753] },
    { name: 'Dubrovník', region: 'Jižní Dalmácie', country: 'HR', coords: [42.6507, 18.0944] },
    { name: 'Šibenik', region: 'Dalmácie', country: 'HR', coords: [43.7350, 15.8952], transitCoords: [43.7497, 15.9675], transitLabel: 'A1 uzel Šibenik' },
    { name: 'Vodice', region: 'Severní Dalmácie', country: 'HR', coords: [43.7608, 15.7789] },
    { name: 'Primošten', region: 'Střední Dalmácie', country: 'HR', coords: [43.5861, 15.9228] },
    { name: 'Rogoznica', region: 'Střední Dalmácie', country: 'HR', coords: [43.5247, 15.9675] },
    { name: 'Trogir', region: 'Střední Dalmácie', country: 'HR', coords: [43.5164, 16.2502], transitCoords: [43.5515, 16.2580], transitLabel: 'A1/D8 nad Trogirem' },
    { name: 'Omiš', region: 'Střední Dalmácie', country: 'HR', coords: [43.4447, 16.6886] },
    { name: 'Biograd na Moru', region: 'Severní Dalmácie', country: 'HR', coords: [43.9383, 15.4453] },
    { name: 'Pakoštane / Drage', region: 'Severní Dalmácie', country: 'HR', coords: [43.9117, 15.5094] },
    { name: 'Nin / Vir', region: 'Severní Dalmácie', country: 'HR', coords: [44.2414, 15.1783] },
    { name: 'Murter / Tisno', region: 'Severní Dalmácie', country: 'HR', coords: [43.8206, 15.5886] },
    { name: 'Rijeka', region: 'Kvarner', country: 'HR', coords: [45.3271, 14.4422], transitCoords: [45.3490, 14.4420], transitLabel: 'A7 obchvat Rijeky' },
    { name: 'Crikvenica / Novi Vinodolski', region: 'Kvarner', country: 'HR', coords: [45.1769, 14.6928] },
    { name: 'Senj / Karlobag', region: 'Kvarner / Velebit', country: 'HR', coords: [44.9894, 14.9058] },
    { name: 'Pula / Medulin', region: 'Istrie', country: 'HR', coords: [44.8666, 13.8496] },
    { name: 'Rovinj', region: 'Istrie', country: 'HR', coords: [45.0812, 13.6387] },
    { name: 'Poreč / Novigrad / Umag', region: 'Istrie', country: 'HR', coords: [45.2272, 13.5947] },
    { name: 'Rabac', region: 'Istrie', country: 'HR', coords: [45.0789, 14.1558] },
    { name: 'Ostrov Krk (Baška / Punat)', region: 'Kvarner', country: 'HR', coords: [45.0258, 14.5756] },
    { name: 'Ostrov Pag (Novalja)', region: 'Severní Dalmácie', country: 'HR', coords: [44.5578, 14.8866] },
    { name: 'Ostrov Rab', region: 'Kvarner', country: 'HR', coords: [44.7569, 14.7603] },
    { name: 'Ostrov Lošinj (Mali Lošinj)', region: 'Kvarner', country: 'HR', coords: [44.5306, 14.4686] },
    { name: 'Ostrov Cres', region: 'Kvarner', country: 'HR', coords: [44.9600, 14.4083] },
    { name: 'Ostrov Brač (Bol / Supetar)', region: 'Střední Dalmácie', country: 'HR', coords: [43.2617, 16.6550] },
    { name: 'Ostrov Hvar', region: 'Střední Dalmácie', country: 'HR', coords: [43.1729, 16.4411] },
    { name: 'Ostrov Korčula', region: 'Jižní Dalmácie', country: 'HR', coords: [42.9606, 17.1353] },
    // SK
    { name: 'Bratislava', region: 'Slovensko', country: 'SK', coords: [48.1486, 17.1077], transitCoords: [48.1280, 17.0940], transitLabel: 'D1/D2 obchvat' },
    { name: 'Žilina', region: 'Severní Slovensko', country: 'SK', coords: [49.2231, 18.7394], transitCoords: [49.2360, 18.7050], transitLabel: 'D1/D3 obchvat' },
    { name: 'Liptovský Mikuláš (Liptovská Mara)', region: 'Liptov', country: 'SK', coords: [49.0836, 19.6118], transitCoords: [49.0955, 19.6050], transitLabel: 'D1 exit L. Mikuláš' },
    { name: 'Poprad / Vysoké Tatry', region: 'Tatry', country: 'SK', coords: [49.0614, 20.2980], transitCoords: [49.0695, 20.2850], transitLabel: 'D1 uzel Poprad' },
    { name: 'Košice', region: 'Východní Slovensko', country: 'SK', coords: [48.7164, 21.2611], transitCoords: [48.6980, 21.2390], transitLabel: 'obchvat Košice' },
    { name: 'Banská Bystrica', region: 'Střední Slovensko', country: 'SK', coords: [48.7363, 19.1462], transitCoords: [48.7295, 19.1520], transitLabel: 'R1 obchvat' },
    // PL
    { name: 'Hel (poloostrov Hel)', region: 'Pomořansko / Balt', country: 'PL', coords: [54.6081, 18.8013], aliases: ['hel', 'poloostrov hel', 'chalupy', 'kosa hel'] },
    { name: 'Władysławowo / Chałupy (Hel)', region: 'Pomořansko / Balt', country: 'PL', coords: [54.7913, 18.4050], aliases: ['wladyslawowo', 'chalupy', 'kuznica', 'jastarnia'] },
    { name: 'Gdaňsk / Sopoty (Balt)', region: 'Pomořansko', country: 'PL', coords: [54.3520, 18.6466], aliases: ['gdansk', 'sopot', 'gdynia', 'trojmesti'] },
    { name: 'Łeba (Słowiński NP)', region: 'Pomořansko / Balt', country: 'PL', coords: [54.7606, 17.5553], aliases: ['leba', 'duny'] },
    { name: 'Toruň (Toruń)', region: 'Kujavsko-Pomořansko', country: 'PL', coords: [53.0138, 18.5984], transitCoords: [52.9890, 18.7050], transitLabel: 'A1 obchvat Toruň' },
    { name: 'Lodž (Łódź)', region: 'Střední Polsko', country: 'PL', coords: [51.7592, 19.4560], transitCoords: [51.7890, 19.6310], transitLabel: 'A1 východní obchvat Łódź' },
    { name: 'Čenstochová (Częstochowa)', region: 'Slezsko', country: 'PL', coords: [50.8118, 19.1203], transitCoords: [50.8180, 19.0480], transitLabel: 'A1 obchvat Częstochowa' },
    { name: 'Katovice (Katowice)', region: 'Slezsko', country: 'PL', coords: [50.2649, 19.0238], transitCoords: [50.2440, 19.0180], transitLabel: 'A4/A1 obchvat' },
    { name: 'Krakov (Kraków)', region: 'Malopolsko', country: 'PL', coords: [50.0647, 19.9450], transitCoords: [50.0080, 19.8660], transitLabel: 'A4 jižní obchvat' },
    { name: 'Zakopane', region: 'Polské Tatry', country: 'PL', coords: [49.2992, 19.9496] },
    { name: 'Vratislav (Wrocław)', region: 'Dolní Slezsko', country: 'PL', coords: [51.1079, 17.0385], transitCoords: [51.0530, 16.9570], transitLabel: 'A4/A8 uzel Wrocław' },
    { name: 'Karpacz (Krkonoše PL)', region: 'Dolní Slezsko', country: 'PL', coords: [50.7744, 15.7586] },
    { name: 'Varšava (Warszawa)', region: 'Mazovsko', country: 'PL', coords: [52.2297, 21.0122], transitCoords: [52.1480, 20.9960], transitLabel: 'S2 jižní obchvat' },
    { name: 'Mikołajki (Mazury)', region: 'Mazurská jezera', country: 'PL', coords: [53.8027, 21.5707], aliases: ['mazury', 'mikolajki'] },
    // HU
    { name: 'Budapešť', region: 'Maďarsko', country: 'HU', coords: [47.4979, 19.0402], transitCoords: [47.3760, 19.0180], transitLabel: 'M0 okruh Budapešti' },
    { name: 'Balaton (Siófok / Balatonfüred)', region: 'Balaton', country: 'HU', coords: [46.9062, 18.0558], transitCoords: [46.8895, 18.0580], transitLabel: 'M7 u Balatonu' },
    { name: 'Győr', region: 'Severozápadní HU', country: 'HU', coords: [47.6875, 17.6504], transitCoords: [47.6570, 17.6580], transitLabel: 'M1 dálniční tah' },
    // IT
    { name: 'Lago di Garda (Peschiera / Riva)', region: 'Severní Itálie', country: 'IT', coords: [45.5764, 10.7069] },
    { name: 'Benátky / Cavallino (Jadran)', region: 'Benátsko', country: 'IT', coords: [45.4408, 12.3155], transitCoords: [45.5120, 12.2280], transitLabel: 'A57 Tangenziale Mestre' },
    { name: 'Bibione / Caorle / Grado', region: 'Severní Jadran IT', country: 'IT', coords: [45.6361, 13.0581] },
    { name: 'Terst (Trieste)', region: 'Furlansko', country: 'IT', coords: [45.6495, 13.7768], transitCoords: [45.6760, 13.8470], transitLabel: 'RA13 obchvat' },
    { name: 'Cortina d’Ampezzo (Dolomity)', region: 'Dolomity', country: 'IT', coords: [46.5405, 12.1357] },
    { name: 'Bolzano (Jižní Tyrolsko)', region: 'Dolomity', country: 'IT', coords: [46.4983, 11.3548], transitCoords: [46.4730, 11.3310], transitLabel: 'A22 Brennerská dálnice' },
    { name: 'Verona', region: 'Benátsko', country: 'IT', coords: [45.4384, 10.9916], transitCoords: [45.4020, 10.9740], transitLabel: 'A4/A22 uzel Verona' },
    { name: 'Florencie (Toskánsko)', region: 'Toskánsko', country: 'IT', coords: [43.7696, 11.2558], transitCoords: [43.7650, 11.1780], transitLabel: 'A1 obchvat Florencie' },
    { name: 'Tarvisio', region: 'Julské Alpy IT', country: 'IT', coords: [46.5050, 13.5776], transitCoords: [46.5110, 13.5715], transitLabel: 'A23 uzel Tarvisio' },
    // DE
    { name: 'Mnichov (München)', region: 'Bavorsko', country: 'DE', coords: [48.1351, 11.5820], transitCoords: [48.1980, 11.7350], transitLabel: 'A99 okruh Mnichova' },
    { name: 'Drážďany (Dresden)', region: 'Sasko', country: 'DE', coords: [51.0504, 13.7373], transitCoords: [51.0310, 13.6620], transitLabel: 'A4/A17 Dresden-West' },
    { name: 'Řezno (Regensburg)', region: 'Bavorsko', country: 'DE', coords: [49.0134, 12.1016], transitCoords: [48.9990, 12.0620], transitLabel: 'A3/A93 Kreuz Regensburg' },
    { name: 'Berchtesgaden / Königssee', region: 'Bavorské Alpy', country: 'DE', coords: [47.6302, 13.0017] },
    { name: 'Füssen (Neuschwanstein)', region: 'Allgäu', country: 'DE', coords: [47.5696, 10.7004] },
    { name: 'Norimberk (Nürnberg)', region: 'Bavorsko', country: 'DE', coords: [49.4521, 11.0767], transitCoords: [49.4060, 11.1690], transitLabel: 'A3/A9 Kreuz Nürnberg' },
    // BA
    { name: 'Mostar', region: 'Hercegovina (BA)', country: 'BA', coords: [43.3438, 17.8078], transitCoords: [43.3480, 17.8260], transitLabel: 'M17 průtah' },
    { name: 'Sarajevo', region: 'Bosna a Hercegovina', country: 'BA', coords: [43.8563, 18.4131], transitCoords: [43.8540, 18.2990], transitLabel: 'A1 obchvat' },
    { name: 'Jajce', region: 'Střední Bosna', country: 'BA', coords: [44.3420, 17.2706] },
    // ME
    { name: 'Kotor (Boka Kotorská)', region: 'Černá Hora', country: 'ME', coords: [42.4247, 18.7712] },
    { name: 'Budva', region: 'Jadranské pobřeží ME', country: 'ME', coords: [42.2911, 18.8403] },
    { name: 'Žabljak (NP Durmitor)', region: 'Severní Černá Hora', country: 'ME', coords: [43.1545, 19.1233] }
  ];

  const COUNTRIES = {
    CZ: {
      code: 'CZ', name: 'Česko', currency: 'CZK', speeds: { city: 50, road: 90, highway: 130, trailer: 80 }, speedsText: '50 / 90 / 130 (přívěs 80)',
      calcToll(days, hasTrailer, rates, opts) {
        if (opts && opts.hasCzAnnual) return { label: 'Roční známka (již mám)', detail: 'Zahrnuto jako 0 Kč – vlastní platná e-známka.', currency: 'CZK', amountLocal: 0, amountCZK: 0, amountEUR: 0, surchargeNote: null };
        const is10 = days <= 10, czk = is10 ? 290 : 460;
        return { label: is10 ? 'Elektronická známka 10 dní' : 'Elektronická známka 30 dní', detail: hasTrailer ? 'Přívěs v ČR nevyžaduje druhou známku (pokud tažné auto ≤ 3,5 t).' : 'Platí pro vozidla do 3,5 t (edalnice.cz).', currency: 'CZK', amountLocal: czk, amountCZK: czk, amountEUR: czk / rates.EUR, surchargeNote: hasTrailer ? 'Vozidlo nad 3,5 t (obytňák) podléhá výkonovému mýtu (OBU).' : null };
      },
      rules: {
        bans: 'Autokamery jsou povoleny pro osobní účely (nesmí bránit výhledu). Aktivní antiradary (rušičky) zakázány, Waze tolerováno. Alkohol 0,0 ‰.',
        wildCamping: 'Volné kempování (oheň, markýza, židle) zakázáno. Nouzové přespání v autě (1 noc bez kempování) mimo CHKO/NP bývá tolerováno.',
        equipment: 'Reflexní vesta, trojúhelník, autolékárnička. Od listopadu do března zimní pneu při sněhu/ledu. Známka čistě elektronická (edalnice.cz).',
        trailer: 'S přívěsem max. 80 km/h (100 km/h jen dle TP). Pozor na celkovou hmotnost soupravy > 3,5 t (nutné B96 nebo B+E).',
        dog: 'Pes musí být v autě zajištěn. Před cestou do zahraničí vyřiďte Europas, čip a očkování proti vzteklině (min. 21 dní před odjezdem).',
        drone: 'Registrace u ÚCL (dron.caa.cz), štítek na dronu. Zákaz letu v národních parcích bez povolení a v CTR letišť.'
      }
    },
    AT: {
      code: 'AT', name: 'Rakousko', currency: 'EUR', speeds: { city: 50, road: 100, highway: 130, trailer: '80–100' }, speedsText: '50 / 100 / 130 (přívěs 80–100)',
      calcToll(days, hasTrailer, rates) {
        let baseEur, label;
        if (days <= 1) { baseEur = 9.60; label = 'Digitální známka 1 den'; }
        else if (days <= 10) { baseEur = 12.80; label = 'Digitální známka 10 dní'; }
        else { baseEur = 32.00; label = 'Digitální známka 2 měsíce'; }
        const totalEur = baseEur + (hasTrailer ? 42.00 : 0);
        return { label, detail: days > 10 ? 'POZOR: 2měsíční digitální známka koupená online soukromou osobou platí až za 18 dní!' : '1denní a 10denní digitální známka ASFINAG platí okamžitě.', currency: 'EUR', amountLocal: totalEur, amountEUR: totalEur, amountCZK: totalEur * rates.EUR, surchargeNote: hasTrailer ? 'Odhad GO-Box (+42 € tam a zpět) pro obytňák > 3,5 t. Auto ≤ 3,5 t s přívěsem druhou známku neplatí.' : null };
      },
      rules: {
        bans: 'Autokamery jsou v Rakousku přísně omezeny (DSGVO – pokuty až 10 000 €, doporučeno kameru sundat nebo vypnout!). Antiradary zakázány, hlásiče radarů raději vypnout.',
        wildCamping: 'Kempování nadivoko zakázáno (přísně v Tyrolsku, Korutanech a u jezer – pokuty až 14 500 €). Mimo obce a CHKO jen krátké nouzové přespání na 1 noc.',
        equipment: 'Reflexní vesty pro celou posádku v kabině, trojúhelník, lékárnička. DŮLEŽITÉ: 2měsíční/roční digitální známka koupená online soukromou osobou má 18denní ochrannou lhůtu! Pro okamžitou platnost kupte na benzince nebo jako podnikatel.',
        trailer: 'S brzděným přívěsem > 750 kg max. 80 km/h. ZÁKAZ PRO PŘÍVĚSY na strmých průsmycích: Wurzenpass (18 %), Loiblpass (17 %), Turracher Höhe, Katschberg B99, Zirler Berg!',
        dog: 'Europas, čip, vzteklina. POZOR: V rakouské MHD, vlacích a na VŠECH lanovkách je povinný náhubek (Maulkorb) a vodítko – bez náhubku vás do lanovky nepustí!',
        drone: 'Registrace u Austro Control (dronespace.at) a povinné pojištění odpovědnosti dronu. Zákaz v národních parcích (Hohe Tauern), u heliportů a nad davy.'
      }
    },
    SI: {
      code: 'SI', name: 'Slovinsko', currency: 'EUR', speeds: { city: 50, road: 90, highway: 130, trailer: '80–100' }, speedsText: '50 / 90 / 130 (přívěs 80–100)',
      calcToll(days, hasTrailer, rates) {
        const is7 = days <= 7, baseEur = is7 ? 16.00 : 32.00, totalEur = hasTrailer ? baseEur * 2 : baseEur;
        return { label: hasTrailer ? (is7 ? 'E-vinjeta 7 dní (třída 2B)' : 'E-vinjeta 30 dní (třída 2B)') : (is7 ? 'E-vinjeta 7 dní (třída 2A)' : 'E-vinjeta 30 dní (třída 2A)'), detail: 'Elektronická známka na SPZ (evinjeta.dars.si), platí okamžitě. Při cestě 8+ dní je nutná 30denní.', currency: 'EUR', amountLocal: totalEur, amountEUR: totalEur, amountCZK: totalEur * rates.EUR, surchargeNote: hasTrailer ? 'Navýšení na třídu 2B (výška nad přední nápravou ≥ 1,3 m / obytňák = 2× cena).' : null };
      },
      rules: {
        bans: 'Autokamery tolerovány pro soukromé účely (nezveřejňovat SPZ). Antiradary zakázány. Alkohol max. 0,5 ‰ (mladí řidiči 0,0 ‰).',
        wildCamping: 'Kempování nadivoko i přespávání v autě mimo kempy a PZA je PŘÍSNĚ ZAKÁZÁNO, zejména v Triglavském NP, u Bledu a pobřeží (pokuty 200–500 €).',
        equipment: 'Reflexní vesty pro celou posádku, trojúhelník, lékárnička, náhradní žárovky. Celoroční svícení povinné. Hlídejte výšku 1,30 m pro třídu 2B.',
        trailer: 'Na dálnici max. 100 km/h (souprava do 3,5 t), jinak 80 km/h. ZÁKAZ PRO KARAVANY na průsmyku Vršič a Mangartské silnici.',
        dog: 'Europas, čip, vzteklina. Na veřejných místech a v Triglavském NP povinné vodítko.',
        drone: 'EASA registrace, ověřit zóny u CAA Slovenia. Přísný zákaz v Triglavském NP, nad Vintgarem, hradem Bled a nad plážemi.'
      }
    },
    HR: {
      code: 'HR', name: 'Chorvatsko', currency: 'EUR', speeds: { city: 50, road: 90, highway: 130, trailer: 90 }, speedsText: '50 / 90 / 130 (přívěs 90)',
      calcToll(days, hasTrailer, rates, opts) {
        const lat = opts?.destCoords?.[0] ?? 44.2;
        const mult = opts?.roundTrip === false ? 1 : 2;
        let oneWay = 24.00, zoneDesc = 'Severní Dalmácie (Zadar / Paklenica / Šibenik)';
        if (lat >= 44.75) { oneWay = 13.50; zoneDesc = 'Istrie / Kvarner / Záhřeb'; }
        else if (lat < 43.65) { oneWay = 31.00; zoneDesc = 'Střední a Jižní Dalmácie (Split / Makarská / Živogošće)'; }
        const unit = hasTrailer ? Number((oneWay * 1.52).toFixed(2)) : oneWay;
        const totalEur = Number((unit * mult).toFixed(2));
        return {
          label: hasTrailer ? `Úsekové mýto kat. II/III (${mult === 2 ? 'tam i zpět' : '1 cesta'})` : `Úsekové mýto kat. I (${mult === 2 ? 'tam i zpět' : '1 cesta'})`,
          detail: `Odhad dle cíle: ${zoneDesc} (${oneWay.toFixed(2)} €/cesta). S krabičkou ENC sleva 21,7 %.`,
          currency: 'EUR', amountLocal: totalEur, amountEUR: totalEur, amountCZK: totalEur * rates.EUR,
          surchargeNote: hasTrailer ? `Vyšší mýtná kategorie II/III pro soupravu / karavan (~${unit.toFixed(2)} €/cesta).` : null
        };
      },
      rules: {
        bans: 'Autokamery povoleny. Antiradary zakázány. Telefon jen s hands-free. Alkohol max. 0,5 ‰ (do 24 let 0,0 ‰).',
        wildCamping: 'Kempování nadivoko i přespání v autě/střešním stanu mimo kempy je PŘÍSNĚ ZAKÁZÁNO po celé zemi (noční kontroly, pokuty 200–400 €/os.).',
        equipment: 'Reflexní vesta, trojúhelník (u soupravy s přívěsem DVA trojúhelníky!), lékárnička, náhradní žárovky, přídavná zrcátka pro karavan.',
        trailer: 'S přívěsem max. 90 km/h na dálnici, 80 km/h mimo obec. Nutné 2 trojúhelníky! Pozor na vítr Bora u Sveti Rok a Maslenického mostu.',
        dog: 'Europas, čip, vzteklina. Zákaz psů na běžné pláže – využívejte psí pláže (Plaža za pse). Zákaz teriérů typu bull bez FCI PP.',
        drone: 'Povinná registrace v portálu AMC Portal (CCAA) a nahlášení letu před vzletem! Přísný zákaz v NP Plitvice, Krka, Paklenica a nad plážemi.'
      }
    },
    SK: {
      code: 'SK', name: 'Slovensko', currency: 'EUR', speeds: { city: 50, road: 90, highway: 130, trailer: 90 }, speedsText: '50 / 90 / 130 (přívěs 90)',
      calcToll(days, hasTrailer, rates) {
        const is10 = days <= 10, single = is10 ? 10.80 : 17.10, totalEur = hasTrailer ? single * 2 : single;
        return { label: is10 ? 'E-známka 10 dní' : 'E-známka 30 dní', detail: 'Elektronická známka na SPZ (eznamka.sk).', currency: 'EUR', amountLocal: totalEur, amountEUR: totalEur, amountCZK: totalEur * rates.EUR, surchargeNote: hasTrailer ? `Automaticky připočtena 2. známka pro přívěs O2 (+${single.toFixed(2)} €) – na SK povinná u soupravy > 3,5 t!` : null };
      },
      rules: {
        bans: 'Autokamery nesmí bránit výhledu. Antiradary zakázány (pokuta až 300 €). Alkohol 0,0 ‰!',
        wildCamping: 'V národních parcích (TANAP, Malá Fatra, Slovenský ráj) a CHKO (od 3. st.) nocování mimo vyhrazená místa zakázáno.',
        equipment: 'Vesty pro celou posádku v kabině, lékárnička, trojúhelník, rezerva/opravná sada. Celoroční svícení.',
        trailer: 'Max. 90 km/h. DŮLEŽITÉ: U soupravy nad 3,5 t musíte koupit DRUHOU dálniční známku na SPZ přívěsu (O2)!',
        dog: 'Europas, čip, vzteklina. V TANAPu povoleno jen na vodítku a na vybraných trasách.',
        drone: 'EASA registrace, ochranná pásma letišť a zákaz letu v NP bez souhlasu správy.'
      }
    },
    PL: {
      code: 'PL', name: 'Polsko', currency: 'PLN', speeds: { city: 50, road: 90, highway: 140, trailer: 80 }, speedsText: '50 / 90 / 140 (přívěs 80)',
      calcToll(days, hasTrailer, rates) {
        const totalPln = hasTrailer ? 140 : 0;
        const czk = totalPln * rates.PLN;
        return {
          label: hasTrailer ? 'Elektronické mýto e-TOLL PL (>3,5 t)' : 'Státní dálnice a rychlostní silnice ZDARMA (0 zł)',
          detail: hasTrailer
            ? `Souprava nad 3,5 t platí e-TOLL PL na dálnicích i rychlostních silnicích. Kurz ${rates.PLN.toFixed(2)} Kč/zł.`
            : 'Všechny státní dálnice (A1/A2/A4 GDDKiA) i rychlostní silnice (S3/S5/S7/S8) jsou do 3,5 t zdarma! Pokud jedete po soukromém úseku (A1 Toruń–Gdaňsk, A4 Katowice–Krakov, A2), zaškrtněte jej níže.',
          currency: 'PLN', amountLocal: totalPln, amountCZK: czk, amountEUR: czk / rates.EUR,
          surchargeNote: hasTrailer ? 'Souprava nad 3,5 t musí mít registraci v systému e-TOLL PL (odhad ~140 zł).' : null
        };
      },
      rules: {
        bans: 'Autokamery povoleny. Antiradary zakázány. Alkohol max. 0,2 ‰. Celoroční svícení.',
        wildCamping: 'Program „Zanocuj w lesie“ umožňuje bezplatné nocování v označených lesích. U Baltu a v NP zakázáno.',
        equipment: 'Hasicí přístroj (cizincům silně doporučen), trojúhelník, reflexní vesta. Platí se ve zlotých (PLN / zł).',
        trailer: 'Max. 80 km/h na dálnici, 70 km/h mimo obec. Soupravy nad 3,5 t povinně podléhají e-TOLL PL.',
        dog: 'Europas, čip, vzteklina. Do většiny polských NP (včetně polských Tater – TPN) je vstup se psem zakázán!',
        drone: 'Před každým vzletem povinný check-in v aplikaci DroneTower (PAŻP). Zákaz v NP bez povolení.'
      }
    },
    HU: {
      code: 'HU', name: 'Maďarsko', currency: 'HUF', speeds: { city: 50, road: 90, highway: 130, trailer: 80 }, speedsText: '50 / 90 / 130 (přívěs 80)',
      calcToll(days, hasTrailer, rates) {
        let baseHuf, label;
        if (days <= 1) { baseHuf = 5550; label = 'E-Matrica D1 – 1 den'; }
        else if (days <= 10) { baseHuf = 6900; label = 'E-Matrica D1 – 10 dní'; }
        else { baseHuf = 11170; label = 'E-Matrica D1 – 30 dní'; }
        const totalHuf = hasTrailer ? baseHuf * 2 : baseHuf;
        const czk = totalHuf * (rates.HUF || 0.0663);
        return {
          label,
          detail: `Elektronická známka na SPZ (nemzetiutdij.hu). Uschovejte doklad 2 roky! Kurz 100 Ft = ${((rates.HUF || 0.0663) * 100).toFixed(2)} Kč.`,
          currency: 'HUF', amountLocal: totalHuf, amountCZK: czk, amountEUR: czk / rates.EUR,
          surchargeNote: hasTrailer ? `Připočtena známka kat. U pro přívěs (+${baseHuf.toLocaleString('cs-CZ')} Ft) u vozidel kat. D2.` : null
        };
      },
      rules: {
        bans: 'Autokamery omezeny (nezveřejňovat osoby). Antiradary zakázány. Alkohol přísně 0,0 ‰!',
        wildCamping: 'Zakázáno v NP a u Balatonu. Mimo chráněná území tolerováno 24h přespání bez kempování.',
        equipment: 'Vesty pro všechny v kabině, trojúhelník, lékárnička typu B, náhradní žárovky. Platí se ve forintech (HUF / Ft).',
        trailer: 'Max. 80 km/h na dálnici, 70 km/h mimo obec. Dodávky/obytňáky (D2) potřebují pro přívěs známku U.',
        dog: 'Europas, čip, vzteklina. U Balatonu využívejte vyhrazené psí pláže (Fonyód, Keszthely).',
        drone: 'V obydlených oblastech vyžadováno povolení a aplikace mydronespace + EASA registrace.'
      }
    },
    IT: {
      code: 'IT', name: 'Itálie', currency: 'EUR', speeds: { city: 50, road: 90, highway: 130, trailer: 80 }, speedsText: '50 / 90 / 130 (přívěs 80)',
      calcToll(days, hasTrailer, rates, opts) {
        const lat = opts?.destCoords?.[0] ?? 45.4;
        const mult = opts?.roundTrip === false ? 1 : 2;
        let oneWay = 21.00, zoneDesc = 'Lago di Garda / Benátky / severní Jadran';
        if (lat >= 45.75) { oneWay = 13.00; zoneDesc = 'Dolomity / Jižní Tyrolsko / Terst'; }
        else if (lat < 44.5) { oneWay = 32.00; zoneDesc = 'Toskánsko a jižněji'; }
        const unit = hasTrailer ? Number((oneWay * 1.45).toFixed(2)) : oneWay;
        const totalEur = Number((unit * mult).toFixed(2));
        return {
          label: hasTrailer ? `Úsekové mýto třída 3/4 (${mult === 2 ? 'tam i zpět' : '1 cesta'})` : `Úsekové mýto třída A (${mult === 2 ? 'tam i zpět' : '1 cesta'})`,
          detail: `Odhad dle cíle: ${zoneDesc} (${oneWay.toFixed(2)} €/cesta).`,
          currency: 'EUR', amountLocal: totalEur, amountEUR: totalEur, amountCZK: totalEur * rates.EUR,
          surchargeNote: hasTrailer ? 'Vyšší sazba dle počtu náprav (3–4 nápravy).' : null
        };
      },
      rules: {
        bans: 'Autokamery povoleny. Antiradary zakázány. Pozor na ZTL zóny v centrech měst – automatické pokuty z kamer!',
        wildCamping: 'Kempování nadivoko zakázáno. Výborně fungují levné „Area di Sosta Camper“ (stellplatzy).',
        equipment: 'Vesty pro celou posádku, trojúhelník. Při přepravě kol vzadu povinná homologovaná šrafovaná tabule (50×50 cm)!',
        trailer: 'Max. 80 km/h na dálnici, 70 km/h mimo obec! ZÁKAZ PRO KARAVANY v řadě dolomitských průsmyků (Stelvio, Gavia).',
        dog: 'Europas, čip, vzteklina. Vždy mějte u sebe vodítko (max. 1,5 m) a náhubek. Skvělá síť psích pláží (Bau Beach).',
        drone: 'Registrace na D-Flight (nutný italský QR kód na dron!) a povinné pojištění. Zákaz v Dolomitech, Benátkách a nad plážemi.'
      }
    },
    DE: {
      code: 'DE', name: 'Německo', currency: 'EUR', speeds: { city: 50, road: 100, highway: '130*', trailer: '80–100' }, speedsText: '50 / 100 / dopor. 130 (přívěs 80–100)',
      calcToll(days, hasTrailer) {
        return { label: 'Dálnice zdarma (do 3,5 t)', detail: 'Osobní auta i soukromé obytné vozy neplatí dálniční poplatek.', currency: 'EUR', amountLocal: 0, amountEUR: 0, amountCZK: 0, surchargeNote: hasTrailer ? 'Soukromé obytňáky a karavany jsou od Toll Collect osvobozeny.' : null };
      },
      rules: {
        bans: 'HLÁSIČE RADARŮ (vč. Waze/Blitzer.de v mobilu řidiče i spolujezdce!) jsou v DE PŘÍSNĚ ZAKÁZÁNY (pokuta 75 € + bod).',
        wildCamping: 'Jednorázové přespání na parkovišti k obnově sil (max. 10 h, bez kempování) je legální.',
        equipment: 'Lékárnička (DIN 13164), trojúhelník, vesta. Do center měst zelená ekologická známka (Umweltplakette).',
        trailer: 'Max. 80 km/h (100 km/h jen s německou plaketou Tempo 100 po kontrole TÜV/DEKRA).',
        dog: 'Europas, čip, vzteklina. Pozor na lokální omezení bojových plemen.',
        drone: 'EASA registrace + pojištění. Zóny v aplikaci Dipul. Zákaz nad dálnicemi, železnicí, řekami a v NP.'
      }
    },
    BA: {
      code: 'BA', name: 'Bosna a Hercegovina', currency: 'BAM', speeds: { city: 50, road: 80, highway: 130, trailer: 80 }, speedsText: '50 / 80 / 130 (přívěs 80)',
      calcToll(days, hasTrailer, rates, opts) {
        const mult = opts?.roundTrip === false ? 1 : 2;
        const unitBam = hasTrailer ? 13.50 : 7.50;
        const totalBam = Number((unitBam * mult).toFixed(2));
        const czk = totalBam * (rates.BAM || rates.EUR / 1.95583);
        return {
          label: hasTrailer ? `Úsekové mýto A1 kat. II (${mult === 2 ? 'tam i zpět' : '1 cesta'})` : `Úsekové mýto A1 kat. I (${mult === 2 ? 'tam i zpět' : '1 cesta'})`,
          detail: 'Krátké dálniční úseky. Platba v konvertibilních markách (KM / BAM), kartou nebo v EUR.',
          currency: 'BAM', amountLocal: totalBam, amountCZK: czk, amountEUR: czk / rates.EUR,
          surchargeNote: hasTrailer ? 'Vyšší sazba kat. II pro soupravu/karavan.' : null
        };
      },
      rules: {
        bans: 'Autokamery povoleny. Antiradary zakázány. Alkohol max. 0,3 ‰. Časté stacionární radary v obcích.',
        wildCamping: 'Oficiálně zakázáno; v horách POZOR NA ZBYTKOVÁ MINOVÁ POLE mimo zpevněné a značené cesty!',
        equipment: 'Zelená karta povinně na hranicích, pas doporučen, trojúhelník, lékárnička, vesta, žárovky, tažné lano! BA není v EU – vypněte data! Měna: KM (BAM).',
        trailer: 'Max. 80 km/h. Klikaté horské silnice s neosvětlenými tunely.',
        dog: 'Europas, čip, vzteklina + před cestou ověřte titraci protilátek proti vzteklině pro zpětný návrat do EU!',
        drone: 'Přísná regulace (BHDCA) – vyžaduje předchozí registraci a povolení.'
      }
    },
    ME: {
      code: 'ME', name: 'Černá Hora', currency: 'EUR', speeds: { city: 50, road: 80, highway: 100, trailer: 80 }, speedsText: '50 / 80 / 100 (přívěs 80)',
      calcToll(days, hasTrailer, rates, opts) {
        const mult = opts?.roundTrip === false ? 1 : 2;
        const unitEur = hasTrailer ? 13.00 : 6.00;
        const totalEur = Number((unitEur * mult).toFixed(2));
        return { label: hasTrailer ? `Tunel Sozina / trajekt Boka (${mult === 2 ? '2×' : '1×'})` : `Tunel Sozina / trajekt Boka (${mult === 2 ? '2×' : '1×'})`, detail: 'Úsekové mýto A1, tunel Sozina nebo trajekt Kamenari–Lepetane.', currency: 'EUR', amountLocal: totalEur, amountEUR: totalEur, amountCZK: totalEur * rates.EUR, surchargeNote: hasTrailer ? 'Zahrnut příplatek za délku soupravy na trajektu v Boce Kotorské.' : null };
      },
      rules: {
        bans: 'Antiradary zakázány. Alkohol max. 0,3 ‰. Celoroční svícení. ME není v EU – vypněte mobilní roaming (kupte eSIM)!',
        wildCamping: 'Zakázáno (přísné kontroly v NP Durmitor, Lovćen a u moře). Rodinné kempy stojí jen 12–25 €.',
        equipment: 'Zelená karta na hranicích, cestovní pas, trojúhelník, vesta, lékárnička, žárovky. Platí se eurem (€).',
        trailer: 'Max. 80 km/h. NEVHODNÉ PRO KARAVANY: Kotor Serpentine (25 úzkých zatáček) a Durmitor Ring!',
        dog: 'Europas, čip, vzteklina + před cestou vyřiďte titraci protilátek proti vzteklině pro zpětný vstup do EU!',
        drone: 'Dovoz dronu vyžaduje předchozí povolení ministerstva a registraci u ACV. Přísný zákaz v NP Durmitor a nad Kotorem.'
      }
    }
  };

  // Úsekové poplatky, tunely, trajekty a soukromé koncesní dálnice – ZOBRAZUJÍ SE POUZE PRO ZEMĚ NA VAŠÍ AKTUÁLNÍ TRASE!
  const ALPINE_TUNNELS = [
    // Rakousko / Alpy
    { id: 'karawanken', name: 'Karawankentunnel (A11 AT/SI)', desc: 'Hraniční tunel Villach ↔ Jesenice (Bled/Lublaň)', requiredCountries: ['AT', 'SI'], currency: 'EUR', oneWayAmount: 8.80, trailerExtraOneWay: 0 },
    { id: 'tauern', name: 'Tauernautobahn (A10 Tauerntunnel + Katschberg)', desc: 'Alpský tah Salzburg ↔ Villach', requiredCountries: ['AT'], anyOfCountries: ['SI', 'IT', 'HR'], currency: 'EUR', oneWayAmount: 14.50, trailerExtraOneWay: 0 },
    { id: 'brenner', name: 'Brennerautobahn (A13 AT/IT)', desc: 'Průsmyk Innsbruck ↔ Brenner (Dolomity / Garda)', requiredCountries: ['AT', 'IT'], currency: 'EUR', oneWayAmount: 12.00, trailerExtraOneWay: 0 },
    { id: 'pyhrn', name: 'Pyhrnautobahn (A9 Bosruck + Gleinalm)', desc: 'Trasa Linz ↔ Graz', requiredCountries: ['AT'], anyOfCountries: ['SI', 'HR'], currency: 'EUR', oneWayAmount: 18.50, trailerExtraOneWay: 0 },
    // Chorvatsko
    { id: 'ferry_hr', name: 'Trajekt Jadrolinija (Pag / Krk–Cres / Brač)', desc: 'Ostrovní převoz – při soupravě automatický příplatek za délku', requiredCountries: ['HR'], currency: 'EUR', oneWayAmount: 26.00, trailerExtraOneWay: 22.00 },
    // Polsko (jen soukromé koncesní úseky – ostatní státní dálnice do 3,5 t jsou zdarma!)
    { id: 'pl_a1_amber', name: 'Polsko A1: Toruń ↔ Gdaňsk (AmberOne)', desc: 'Soukromý úsek směrem k Baltu (v létě občas zvýhodněn/zdarma – ověřte před odjezdem)', requiredCountries: ['PL'], currency: 'PLN', oneWayAmount: 29.90, trailerExtraOneWay: 41.00 },
    { id: 'pl_a4_krakow', name: 'Polsko A4: Katowice ↔ Krakov (Stalexport)', desc: 'Placený úsek mezi Katovicemi a Krakovem (2× mýtnice po 18 zł)', requiredCountries: ['PL'], currency: 'PLN', oneWayAmount: 36.00, trailerExtraOneWay: 34.00 },
    { id: 'pl_a2_konin', name: 'Polsko A2: Świecko ↔ Konin (Autostrada Wlkp.)', desc: 'Západovýchodní tah od Německa směrem na Poznaň a Varšavu', requiredCountries: ['PL'], currency: 'PLN', oneWayAmount: 141.00, trailerExtraOneWay: 115.00 }
  ];

  const POIS = [
    { id: 'poi_mikulov', name: 'Mikulov – Svatý kopeček a zámek', country: 'CZ', category: 'mesta', detourKm: 5, coords: [48.8056, 16.6378], corridor: 'Tah Brno → Vídeň (D52)', desc: 'Ideální první pauza před hranicí, káva na náměstí a výhled na Pálavu.' },
    { id: 'poi_lednice', name: 'Lednicko-valtický areál & Minaret', country: 'CZ', category: 'mesta', detourKm: 11, coords: [48.8017, 16.8055], corridor: 'Tah D2 / D52 jižní Morava', desc: 'Zámecký park UNESCO, procházka kolem rybníků, velké parkoviště.' },
    { id: 'poi_krumlov', name: 'Český Krumlov – zámecká zahrada', country: 'CZ', category: 'mesta', detourKm: 18, coords: [48.8127, 14.3175], corridor: 'Tah Č. Budějovice → Linz', desc: 'Historické meandry Vltavy před přejezdem do Rakouska.' },
    { id: 'poi_olomouc', name: 'Olomouc – Sloup Nejsvětější Trojice', country: 'CZ', category: 'mesta', detourKm: 6, coords: [49.5938, 17.2509], corridor: 'Tah D35 / D46 Morava → sever', desc: 'Historické náměstí UNESCO, skvělá káva a krátká pauza kousek od dálnice.' },
    { id: 'poi_helfstyn', name: 'Hrad Helfštýn (u Lipníka n. Bečvou)', country: 'CZ', category: 'mesta', detourKm: 8, coords: [49.5186, 17.6289], corridor: 'Tah D1 Morava → Ostrava / PL', desc: 'Mohutný hrad nad Moravskou bránou s moderním skleněným zastřešením paláce.' },
    { id: 'poi_vitkovice', name: 'Dolní Vítkovice & Bolt Tower (Ostrava)', country: 'CZ', category: 'vyhlidky', detourKm: 6, coords: [49.8195, 18.2818], corridor: 'Tah D1 Ostrava → Polsko (A1)', desc: 'Unikátní industriální areál vysokých pecí s vyhlídkovou kavárnou těsně před hranicí PL.' },
    { id: 'poi_cesky_raj', name: 'Hruboskalsko a hrad Trosky (Český ráj)', country: 'CZ', category: 'priroda', detourKm: 10, coords: [50.5446, 15.1977], corridor: 'Tah D10 Praha → sever / PL', desc: 'Skalní město a vyhlídka Mariánská cesta kousek od tahu na Liberec a Polsko.' },
    { id: 'poi_graz', name: 'Štýrský Hradec (Graz) – Schlossberg', country: 'AT', category: 'mesta', detourKm: 8, coords: [47.0757, 15.4375], corridor: 'Tah A2 / A9 Vídeň → Maribor', desc: 'Historické jádro kousek od dálnice, výtah ve skále na vyhlídku.' },
    { id: 'poi_barenschutz', name: 'Soutěska Bärenschützklamm (Mixnitz)', country: 'AT', category: 'priroda', detourKm: 18, coords: [47.3340, 15.3887], corridor: 'Tah S35 / A9 u Grazu', desc: 'Legendární alpská soutěska se 164 žebříky nad vodopády.' },
    { id: 'poi_grunersee', name: 'Zelené jezero (Grüner See, Tragöß)', country: 'AT', category: 'priroda', detourKm: 29, coords: [47.5422, 15.0558], corridor: 'Tah S6 Semmering → Bruck', desc: 'Smaragdové horské jezero obklopené stěnami Hochschwabu.' },
    { id: 'poi_pyramidenkogel', name: 'Rozhledna Pyramidenkogel (Wörthersee)', country: 'AT', category: 'vyhlidky', detourKm: 14, coords: [46.6090, 14.1449], corridor: 'Tah A2 Graz → Villach', desc: 'Nejvyšší dřevěná rozhledna světa s panoramatem korutanských jezer.' },
    { id: 'poi_hochosterwitz', name: 'Hrad Hochosterwitz', country: 'AT', category: 'mesta', detourKm: 22, coords: [46.7554, 14.4536], corridor: 'Tah S37 / A2 Korutany', desc: 'Monumentální hrad se 14 branami na vápencové skále.' },
    { id: 'poi_liechtenstein', name: 'Soutěska Liechtensteinklamm', country: 'AT', category: 'priroda', detourKm: 12, coords: [47.3137, 13.1904], corridor: 'Tah A10 Salzburg → Villach', desc: 'Hluboká alpská soutěska s točitým schodištěm Helix.' },
    { id: 'poi_hallstatt', name: 'Hallstatt & Skywalk', country: 'AT', category: 'vyhlidky', detourKm: 38, coords: [47.5622, 13.6493], corridor: 'Solná komora', desc: 'Ikonické alpské městečko a vyhlídka 360 m nad jezerem.' },
    { id: 'poi_riesneralm', name: 'Vinařská stezka Südsteirische Weinstraße', country: 'AT', category: 'vyhlidky', detourKm: 10, coords: [46.6746, 15.5656], corridor: 'Tah A9 před hranicí SI', desc: '„Štýrské Toskánsko“ plné vinic a vyhlídek těsně před Slovinskem.' },
    { id: 'poi_ptuj', name: 'Ptuj – nejstarší slovinské město', country: 'SI', category: 'mesta', detourKm: 9, coords: [46.4201, 15.8702], corridor: 'Tah A4 Maribor → Macelj', desc: 'Kouzelná zastávka pár minut z dálnice směr Záhřeb, hrad nad Drávou.' },
    { id: 'poi_postojna', name: 'Postojnská jeskyně & Predjamský hrad', country: 'SI', category: 'priroda', detourKm: 8, coords: [45.7830, 14.2038], corridor: 'Tah A1 Lublaň → Koper', desc: 'Krasový systém s vláčkem a hrad vytesaný ve 123m skalní stěně.' },
    { id: 'poi_bled', name: 'Jezero Bled & vyhlídka Ojstrica', country: 'SI', category: 'vyhlidky', detourKm: 12, coords: [46.3636, 14.0938], corridor: 'Tah A2 Karawanken → Lublaň', desc: 'Ostrov s kostelíkem, hrad na skále a 20min výšlap na Ojstricu.' },
    { id: 'poi_vintgar', name: 'Soutěska Vintgar (řeka Radovna)', country: 'SI', category: 'priroda', detourKm: 16, coords: [46.3917, 14.0844], corridor: 'Tah A2 u Bledu', desc: 'Dřevěné lávky nad tyrkysovými peřejemi a vodopádem Šum.' },
    { id: 'poi_lublan', name: 'Lublaň – Trojmostí a nábřeží', country: 'SI', category: 'mesta', detourKm: 6, coords: [46.0511, 14.5062], corridor: 'Křižovatka A1 / A2', desc: 'Kompaktní centrum ideální na 2hodinovou pauzu a dobrou kávu.' },
    { id: 'poi_soca', name: 'Údolí řeky Soči & Velika Korita', country: 'SI', category: 'priroda', detourKm: 48, coords: [46.3385, 13.6497], corridor: 'Kranjska Gora / Bovec', desc: 'Ledovcová smaragdová řeka v kaňonu, ráj pro střešní stany.' },
    { id: 'poi_piran', name: 'Piran – benátský mys a hradby', country: 'SI', category: 'mesta', detourKm: 20, coords: [45.5283, 13.5683], corridor: 'Koper → Istrie', desc: 'Nejmalebnější pobřežní město Slovinska.' },
    { id: 'poi_rastoke', name: 'Rastoke – vodní mlýny a vodopády', country: 'HR', category: 'priroda', detourKm: 6, coords: [45.1204, 15.5880], corridor: 'Stará silnice D1 Karlovac → Plitvice', desc: '„Malé Plitvice“ – dřevěné mlýnice nad tyrkysovými kaskádami.' },
    { id: 'poi_plitvice', name: 'Národní park Plitvická jezera', country: 'HR', category: 'priroda', detourKm: 14, coords: [44.8654, 15.5820], corridor: 'Tah D1 / A1 Otočac', desc: '16 propojených jezer UNESCO. Rezervujte vstupenky online předem!' },
    { id: 'poi_paklenica', name: 'Kaňon Velika Paklenica (Velebit)', country: 'HR', category: 'priroda', detourKm: 10, coords: [44.3168, 15.4628], corridor: 'Tah A1 Maslenica → Starigrad', desc: 'Monumentální kaňon jen 10 min od dálnice a 5 min od moře.' },
    { id: 'poi_tulove', name: 'Vyhlídka Tulove Grede (Majstorska cesta)', country: 'HR', category: 'vyhlidky', detourKm: 22, coords: [44.2625, 15.6587], corridor: 'Velebit nad tunelem Sveti Rok', desc: 'Šotolinová horská silnice z filmů o Vinnetouovi s výhledem na Jadran.' },
    { id: 'poi_krka', name: 'Národní park Krka – Skradinski buk', country: 'HR', category: 'priroda', detourKm: 12, coords: [43.8058, 15.9647], corridor: 'Tah A1 sjezd Skradin', desc: 'Travertinové vodopády a plavba lodí ze Skradinu.' },
    { id: 'poi_zadar', name: 'Zadar – Mořské varhany & Pozdrav slunci', country: 'HR', category: 'vyhlidky', detourKm: 8, coords: [44.1173, 15.2200], corridor: 'Tah A1 sjezd Zadar', desc: 'Nejkrásnější západ slunce na Jadranu za zvuku mořských vln.' },
    { id: 'poi_rovinj', name: 'Rovinj – staré město', country: 'HR', category: 'mesta', detourKm: 24, coords: [45.0812, 13.6387], corridor: 'Istrijský Ypsilon A9', desc: 'Barevné domy těsně nad mořem a benátská zvonice.' },
    { id: 'poi_trogir', name: 'Trogir – ostrovní město UNESCO', country: 'HR', category: 'mesta', detourKm: 15, coords: [43.5164, 16.2502], corridor: 'Tah A1 u Splitu', desc: 'Kamenné uličky, pevnost Kamerlengo a promenáda s palmami.' },
    { id: 'poi_cicmany', name: 'Čičmany – malovaná vesnice', country: 'SK', category: 'mesta', detourKm: 24, coords: [48.9565, 18.5168], corridor: 'Tah D1 Trenčín → Žilina', desc: 'Unikátní roubenky s bílými geometrickými vzory.' },
    { id: 'poi_diery', name: 'Jánošíkovy diery (Malá Fatra)', country: 'SK', category: 'priroda', detourKm: 18, coords: [49.2608, 19.0764], corridor: 'Tah D1 Žilina → Martin', desc: 'Okružní trasa přes soutěsky, žebříky a horské potoky.' },
    { id: 'poi_strbske', name: 'Štrbské pleso (Vysoké Tatry)', country: 'SK', category: 'vyhlidky', detourKm: 12, coords: [49.1225, 20.0586], corridor: 'Tah D1 sjezd Štrba', desc: 'Nenáročná procházka kolem tatranského ledovcového plesa.' },
    { id: 'poi_spis', name: 'Spišský hrad', country: 'SK', category: 'mesta', detourKm: 6, coords: [48.9995, 20.7681], corridor: 'Tah D1 Poprad → Prešov', desc: 'Jeden z největších hradních komplexů střední Evropy u D1.' },
    // PL – Jantarová dálnice A1 (Ostrava → Balt/Hel), západ i jih
    { id: 'poi_pszczyna', name: 'Zámek Pszczyna & zubří obora', country: 'PL', category: 'mesta', detourKm: 15, coords: [49.9776, 18.9432], corridor: 'Tah A1 / DK1 u Katovic', desc: 'Krásný zámecký park s původními interiéry a oborou se zubry kousek za hranicí.' },
    { id: 'poi_czestochowa', name: 'Jasná Hora – Čenstochová', country: 'PL', category: 'mesta', detourKm: 7, coords: [50.8125, 19.0972], corridor: 'Tah A1 Katovice → Łódź', desc: 'Slavný pevnostní klášter s vyhlídkovou věží přímo u dálnice A1.' },
    { id: 'poi_lodz_manufaktura', name: 'Manufaktura Łódź (cihlová továrna)', country: 'PL', category: 'mesta', detourKm: 12, coords: [51.7797, 19.4449], corridor: 'Tah A1 / A2 střední Polsko', desc: 'Zrekonstruovaný industriální komplex z červených cihel s restauracemi – skvělá pauza v půlce cesty.' },
    { id: 'poi_torun', name: 'Toruň – gotické centrum UNESCO', country: 'PL', category: 'mesta', detourKm: 8, coords: [53.0103, 18.6048], corridor: 'Tah A1 směr Gdaňsk / Hel', desc: 'Rodiště Mikuláše Koperníka a vyhlášené toruňské perníky hned u dálnice A1.' },
    { id: 'poi_malbork', name: 'Křižácký hrad Malbork (UNESCO)', country: 'PL', category: 'mesta', detourKm: 24, coords: [54.0397, 19.0281], corridor: 'Tah A1 před Gdaňskem', desc: 'Největší cihlový hrad na světě na řece Nogat – absolutní klenot kousek před Baltem.' },
    { id: 'poi_gdansk', name: 'Gdaňsk – Długi Targ a Motława', country: 'PL', category: 'mesta', detourKm: 5, coords: [54.3485, 18.6531], corridor: 'Konec A1 / Trojměstí → Hel', desc: 'Hanzovní přístavní město s barevnými domy, jeřábem Żuraw a jantarovými uličkami.' },
    { id: 'poi_sopoty', name: 'Sopoty – nejdelší dřevěné molo v Evropě', country: 'PL', category: 'vyhlidky', detourKm: 5, coords: [54.4472, 18.5748], corridor: 'Trojměstí po cestě na Hel', desc: '511 m dlouhé dřevěné molo vybíhající do Gdaňského zálivu a lázeňská promenáda.' },
    { id: 'poi_hel_fokarium', name: 'Hel – Fokarium, maják & cíp poloostrova', country: 'PL', category: 'vyhlidky', detourKm: 2, coords: [54.6033, 18.8012], corridor: 'Poloostrov Hel (cíl)', desc: 'Záchranná stanice baltských tuleňů, maják a „začátek Polska“ na samé špičce kosy.' },
    { id: 'poi_slowinski_duny', name: 'Pohyblivé duny Słowiński NP (Łeba)', country: 'PL', category: 'priroda', detourKm: 25, coords: [54.7565, 17.4694], corridor: 'Pomořansko / Balt', desc: '„Polská Sahara“ – až 40 m vysoké bílé písečné duny mezi mořem a jezerem.' },
    { id: 'poi_wroclaw', name: 'Vratislav (Wrocław) – Rynek a trpaslíci', country: 'PL', category: 'mesta', detourKm: 8, coords: [51.1100, 17.0320], corridor: 'Tah S8 / A8 Dolní Slezsko', desc: 'Jedno z nejhezčích polských náměstí a ostrov Tumski se stovkami bronzových trpaslíků.' },
    { id: 'poi_wieliczka', name: 'Solný důl Wieliczka', country: 'PL', category: 'mesta', detourKm: 8, coords: [49.9836, 20.0558], corridor: 'Tah A4 u Krakova', desc: 'Podzemní solná katedrála UNESCO, hned u obchvatu A4.' },
    { id: 'poi_krakov', name: 'Krakov – Wawel a Kazimierz', country: 'PL', category: 'mesta', detourKm: 10, coords: [50.0540, 19.9354], corridor: 'Tah A4 / S7', desc: 'Královské město s vyhlášenou gastronomií.' },
    { id: 'poi_bledne', name: 'Stolové hory – Błędne Skały', country: 'PL', category: 'priroda', detourKm: 15, coords: [50.4784, 16.2889], corridor: 'Náchod → Kladsko', desc: 'Labyrint pískovcových skal kousek za českými hranicemi.' },
    { id: 'poi_dunajec', name: 'Průlom Dunajce (Pieniny)', country: 'PL', category: 'priroda', detourKm: 32, coords: [49.4139, 20.4150], corridor: 'Zakopane → Nowy Targ', desc: 'Vápencový kaňon s plavbou na vorech i cyklostezkou.' },
    { id: 'poi_fusine', name: 'Lago di Fusine (Julské Alpy)', country: 'IT', category: 'priroda', detourKm: 12, coords: [46.4796, 13.6716], corridor: 'Tah A23 u Tarvisia', desc: 'Dvě tyrkysová ledovcová jezera pod stěnou Mangartu.' },
    { id: 'poi_miramare', name: 'Terst – zámek Miramare', country: 'IT', category: 'mesta', detourKm: 10, coords: [45.7026, 13.7124], corridor: 'Tah A4 Terst → SI', desc: 'Bílý habsburský zámek na skalním útesu nad mořem.' },
    { id: 'poi_sirmione', name: 'Sirmione na Lago di Garda', country: 'IT', category: 'vyhlidky', detourKm: 14, coords: [45.4922, 10.6085], corridor: 'Tah A4 / A22', desc: 'Poloostrov s vodním hradem a výbornou zmrzlinou.' },
    { id: 'poi_braies', name: 'Lago di Braies (Dolomity)', country: 'IT', category: 'priroda', detourKm: 35, coords: [46.6943, 12.0854], corridor: 'Brenner → údolí Pusteria', desc: 'Nejfotogeničtější jezero Dolomit.' },
    { id: 'poi_giau', name: 'Passo Giau (2 236 m n. m.)', country: 'IT', category: 'vyhlidky', detourKm: 45, coords: [46.4828, 12.0544], corridor: 'Okruh Cortina d’Ampezzo', desc: 'Velkolepá alpská vyhlídka na dolomitské štíty.' },
    { id: 'poi_gyor', name: 'Győr – barokní centrum', country: 'HU', category: 'mesta', detourKm: 8, coords: [47.6875, 17.6504], corridor: 'Tah M1', desc: 'Příjemná zastávka u dálnice s kavárnami a lázněmi.' },
    { id: 'poi_tihany', name: 'Poloostrov Tihany (Balaton)', country: 'HU', category: 'vyhlidky', detourKm: 15, coords: [46.9143, 17.8891], corridor: 'Tah M7 směr HR', desc: 'Levandulová pole, opatství a panoramatický výhled na Balaton.' },
    { id: 'poi_regensburg', name: 'Řezno – Kamenný most', country: 'DE', category: 'mesta', detourKm: 6, coords: [49.0223, 12.0972], corridor: 'Tah A93 / A3', desc: 'Centrum UNESCO a historická klobásárna u Dunaje.' },
    { id: 'poi_konigssee', name: 'Königssee & Berchtesgaden', country: 'DE', category: 'priroda', detourKm: 22, coords: [47.5895, 12.9882], corridor: 'Tah A8', desc: 'Fjordovité alpské jezero pod Watzmannem.' },
    { id: 'poi_mostar', name: 'Mostar – Starý most', country: 'BA', category: 'mesta', detourKm: 12, coords: [43.3373, 17.8150], corridor: 'Tah M17 údolí Neretvy', desc: 'Kamenný oblouk UNESCO a káva z džezvy nad Neretvou.' },
    { id: 'poi_kravica', name: 'Vodopády Kravica', country: 'BA', category: 'priroda', detourKm: 18, coords: [43.1561, 17.6080], corridor: 'U hranice HR (Metković)', desc: '120 m široký amfiteátr vodopádů s koupáním.' },
    { id: 'poi_kotor', name: 'Kotor & vyhlídka Serpentine', country: 'ME', category: 'vyhlidky', detourKm: 10, coords: [42.4247, 18.7712], corridor: 'Boka Kotorská', desc: 'Dramatický záliv připomínající fjordy a starobylé hradby.' },
    { id: 'poi_durmitor', name: 'NP Durmitor – Černé jezero', country: 'ME', category: 'priroda', detourKm: 38, coords: [43.1449, 19.0897], corridor: 'Žabljak', desc: 'Ledovcové jezero pod vrcholem Medjed.' }
  ];

  const CAMPS = [
    { id: 'camp_dole', name: 'Camp Dole – Živogošće (Živogoště)', country: 'HR', region: 'Makarská riviéra (Blato)', coords: [43.1731, 17.1856], rating: 4.6, priceEur: 39, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Oblíbený kemp pod pohořím Biokovo přímo u 700 m dlouhé oblázkové pláže v borovém stínu.' },
    { id: 'camp_paklenica', name: 'Bluesun Camp Paklenica', country: 'HR', region: 'Starigrad-Paklenica', coords: [44.2943, 15.4397], rating: 4.7, priceEur: 42, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Borovicový les přímo u oblázkové pláže a 2 km od kaňonu Paklenica.' },
    { id: 'camp_strasko', name: 'Camping Straško', country: 'HR', region: 'Ostrov Pag (Novalja)', coords: [44.5446, 14.8837], rating: 4.8, priceEur: 54, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Stinný kemp v dubovém háji, 2 km pláže, 16A přípojky i psí pláž.' },
    { id: 'camp_cikat', name: 'Camping Čikat', country: 'HR', region: 'Ostrov Lošinj', coords: [44.5349, 14.4472], rating: 4.9, priceEur: 58, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Jeden z nejlépe hodnocených kempů na Jadranu v borovém lese u tyrkysové zátoky.' },
    { id: 'camp_bor', name: 'Camp Bor (Krk)', country: 'HR', region: 'Ostrov Krk', coords: [45.0285, 14.5658], rating: 4.6, priceEur: 38, rooftopTent: true, largePlots: false, dogFriendly: true, desc: 'Klidnější rodinný kemp v olivovém háji, skvělý pro střešní stany.' },
    { id: 'camp_sirena', name: 'Aminess Sirena Campsite', country: 'HR', region: 'Novigrad (Istrie)', coords: [45.3114, 13.5701], rating: 4.7, priceEur: 46, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Terasovité parcely s vodou a elektřinou v borovém háji.' },
    { id: 'camp_korana', name: 'Camp Korana (Plitvice)', country: 'HR', region: 'Plitvická jezera', coords: [44.9378, 15.6327], rating: 4.5, priceEur: 32, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Travnatá louka jen 8 km od vstupu č. 1 do Plitvic. Ideální tranzitní nocleh.' },
    { id: 'camp_zaton', name: 'Zaton Holiday Resort', country: 'HR', region: 'Zadar / Nin', coords: [44.2286, 15.1670], rating: 4.6, priceEur: 62, rooftopTent: false, largePlots: true, dogFriendly: false, desc: 'Písečná pláž a obří parcely (100+ m²) pro velké karavany.' },
    { id: 'camp_sobec', name: 'Camping Šobec', country: 'SI', region: 'Lesce / Bled', coords: [46.3563, 14.1518], rating: 4.8, priceEur: 44, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Legendární kemp mezi Sávou a borovým lesem, 2 km od Bledu.' },
    { id: 'camp_koren', name: 'Kamp Koren Kobarid', country: 'SI', region: 'Údolí řeky Soči', coords: [46.2484, 13.5886], rating: 4.8, priceEur: 39, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Ekokemp přímo u smaragdové Soči, parádní pro overlanding a střešní stany.' },
    { id: 'camp_menina', name: 'Camping Menina', country: 'SI', region: 'Údolí Savinje', coords: [46.3228, 14.9182], rating: 4.6, priceEur: 36, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Přírodní kemp u horské řeky s vlastním jezírkem.' },
    { id: 'camp_grubhof', name: 'Camping Park Grubhof', country: 'AT', region: 'St. Martin bei Lofer', coords: [47.5675, 12.6975], rating: 4.9, priceEur: 49, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Špičkový alpský kemp u řeky Saalach, XXL parcely s 16A elektřinou.' },
    { id: 'camp_brunner', name: 'Camping Brunner am See', country: 'AT', region: 'Millstätter See', coords: [46.7745, 13.6552], rating: 4.7, priceEur: 45, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Kemp na břehu teplého korutanského jezera u A10.' },
    { id: 'camp_seecamp', name: 'Seecamp Zell am See', country: 'AT', region: 'Zell am See', coords: [47.3422, 12.8095], rating: 4.5, priceEur: 48, rooftopTent: true, largePlots: false, dogFriendly: true, desc: 'Výhled na ledovec Kitzsteinhorn a přímý vstup do jezera.' },
    { id: 'camp_bellaitalia', name: 'Camping Bella Italia', country: 'IT', region: 'Peschiera del Garda', coords: [45.4426, 10.6815], rating: 4.6, priceEur: 56, rooftopTent: true, largePlots: true, dogFriendly: false, desc: 'Skvěle vybavený kemp na jižním břehu Gardy.' },
    { id: 'camp_seiser', name: 'Camping Seiser Alm', country: 'IT', region: 'Jižní Tyrolsko', coords: [46.5263, 11.5393], rating: 4.9, priceEur: 55, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Prémiový horský kemp v Dolomitech.' },
    { id: 'camp_marina', name: 'Camping Marina di Venezia', country: 'IT', region: 'Cavallino-Treporti', coords: [45.4461, 12.4443], rating: 4.8, priceEur: 60, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Obrovská písečná pláž a samostatná psí pláž.' },
    { id: 'camp_mara', name: 'Mara Camping (Liptovský Trnovec)', country: 'SK', region: 'Liptovská Mara', coords: [49.1157, 19.5469], rating: 4.5, priceEur: 28, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Přímo na břehu Liptovské Mary s výhledem na Tatry.' },
    { id: 'camp_betula', name: 'Camping Villa Betula', country: 'SK', region: 'Liptovská Sielnica', coords: [49.1319, 19.5143], rating: 4.7, priceEur: 32, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Čistý rodinný kemp se skvělým zázemím pod Tatrami.' },
    // PL – Hel, Balt, tah A1 (Katovice / Čenstochová / Toruň), Krakov, Mazury, hory
    { id: 'camp_hel_kaper', name: 'Camping Małe Morze / Kaper (poloostrov Hel)', country: 'PL', region: 'Poloostrov Hel (začátek kosy)', coords: [54.7825, 18.4310], rating: 4.6, priceEur: 31, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Skvělý kemp hned na začátku helské kosy u Puckého zálivu, ideální pro kitesurfing a střešní stany.' },
    { id: 'camp_polaris_hel', name: 'Camping Polaris (poloostrov Hel – Chałupy)', country: 'PL', region: 'Poloostrov Hel (Balt)', coords: [54.7606, 18.5015], rating: 4.7, priceEur: 30, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Legendární surfařský kemp na kose Hel mezi zálivem a otevřeným mořem, ideální pro střešní stan.' },
    { id: 'camp_hel_gora', name: 'Camping Helkamp (město Hel)', country: 'PL', region: 'Město Hel (špička poloostrova)', coords: [54.6114, 18.8140], rating: 4.5, priceEur: 28, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Lesní kemp v borovicích pár minut pěšky od centra Helu, Fokaria i široké baltské pláže.' },
    { id: 'camp_sopot34', name: 'Camping 34 / Sopot Kamienny Potok', country: 'PL', region: 'Sopoty / Trojměstí', coords: [54.4555, 18.5605], rating: 4.5, priceEur: 31, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Přímo u moře mezi Sopotami a Gdyní, čisté zázemí a cyklostezka podél pobřeží.' },
    { id: 'camp_stogi_gdansk', name: 'Camping Stogi Nr 218 (Gdaňsk)', country: 'PL', region: 'Gdaňsk / Balt', coords: [54.3652, 18.7279], rating: 4.6, priceEur: 28, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Oblíbený kemp v borovém lese 400 m od široké písčité pláže a tramvají do centra Gdaňsku.' },
    { id: 'camp_tramp_torun', name: 'Camping Tramp (Toruň – tah A1 Balt)', country: 'PL', region: 'Toruň (po cestě na Balt)', coords: [53.0018, 18.6095], rating: 4.5, priceEur: 23, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Ideální tranzitní nocleh po cestě z ČR na Balt – výhled přes Vislu na gotickou Toruň.' },
    { id: 'camp_olenka_czestochowa', name: 'Camping Oleńka Nr 76 (Čenstochová – A1)', country: 'PL', region: 'Čenstochová (tah A1)', coords: [50.8112, 19.0853], rating: 4.5, priceEur: 22, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Klidný kemp přímo na cestě po dálnici A1 směrem k Baltu, 10 min pěšky od Jasné Hory.' },
    { id: 'camp_katowice_215', name: 'Camping 215 Katowice (Dolina Trzech Stawów)', country: 'PL', region: 'Katovice (tah A1/A4)', coords: [50.2389, 19.0381], rating: 4.4, priceEur: 24, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Zelený městský kemp u rybníků hned u sjezdu z A4/A1 – ideální první zastávka v Polsku.' },
    { id: 'camp_ambre_leba', name: 'Camping Ambre (Łeba)', country: 'PL', region: 'Łeba / Słowiński NP', coords: [54.7634, 17.5612], rating: 4.7, priceEur: 29, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Moderní kemp kousek od pohyblivých písečných dun a pláže.' },
    { id: 'camp_wodniak_mazury', name: 'Camping Wodniak (Mikołajki – Mazury)', country: 'PL', region: 'Mazurská jezera', coords: [53.7997, 21.5731], rating: 4.6, priceEur: 24, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Přímo u mazurských jezer, molo, půjčovna kajaků a klidný stín.' },
    { id: 'camp_smok_krakow', name: 'Camping Smok (Krakov)', country: 'PL', region: 'Krakov / A4', coords: [50.0442, 19.8698], rating: 4.6, priceEur: 27, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Výborný klidný kemp u jižního obchvatu A4 s přímým spojem do centra Krakova.' },
    { id: 'camp_66', name: 'Camp66 (Ściegny u Karpacze)', country: 'PL', region: 'Krkonoše', coords: [50.7932, 15.7745], rating: 4.8, priceEur: 29, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Výhledový kemp na polské straně Sněžky, ohniště a bistro.' },
    { id: 'camp_krokiew', name: 'Camping Pod Krokwią', country: 'PL', region: 'Zakopane (Tatry)', coords: [49.2827, 19.9647], rating: 4.4, priceEur: 26, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Strategická poloha pod můstky kousek od tatranských dolin.' },
    { id: 'camp_fured', name: 'Balatontourist Füred Camping', country: 'HU', region: 'Balatonfüred', coords: [46.9498, 17.8820], rating: 4.5, priceEur: 38, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Velký kemp na severním břehu Balatonu s vlastní pláží.' },
    { id: 'camp_arena_bp', name: 'Arena Camping Budapest', country: 'HU', region: 'Budapešť (tranzit)', coords: [47.4988, 19.1395], rating: 4.6, priceEur: 30, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Klidný městský kemp s metrem do centra, skvělý na 1–2 noci po cestě.' },
    { id: 'camp_hopfensee', name: 'Camping Hopfensee', country: 'DE', region: 'Füssen (Allgäu)', coords: [47.6033, 10.6746], rating: 4.8, priceEur: 50, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Pětihvězdičkový celoroční kemp u jezera pod Alpami.' },
    { id: 'camp_blagaj', name: 'Auto Camp Blagaj (Aganluk)', country: 'BA', region: 'Blagaj u Mostaru', coords: [43.2577, 17.8980], rating: 4.8, priceEur: 20, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Klidný kemp na břehu čisté řeky Buny, 15 min od Mostaru.' },
    { id: 'camp_razvrsje', name: 'Auto Camp Razvršje', country: 'ME', region: 'Žabljak (Durmitor)', coords: [43.1497, 19.1066], rating: 4.7, priceEur: 18, rooftopTent: true, largePlots: false, dogFriendly: true, desc: 'Horský kemp v borovém lese kousek od Černého jezera.' },
    // CZ – Morava, Zlínsko, severní Morava, jižní Čechy, sever
    { id: 'camp_merkur', name: 'Autokemp Merkur Pasohlávky', country: 'CZ', region: 'Nové Mlýny (tah AT)', coords: [48.8983, 16.5675], rating: 4.4, priceEur: 27, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Klasika pod Pálavou přímo na trase směr Rakousko.' },
    { id: 'camp_luhacovice', name: 'ATC Luhačovice (u přehrady)', country: 'CZ', region: 'Luhačovice / Zlínsko', coords: [49.1156, 17.7720], rating: 4.5, priceEur: 24, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Klidný kemp přímo u Luhačovické přehrady s cyklostezkou do lázní.' },
    { id: 'camp_roznov', name: 'Camping Rožnov pod Radhoštěm', country: 'CZ', region: 'Beskydy / Valašsko', coords: [49.4590, 18.1618], rating: 4.7, priceEur: 26, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Moderní kemp pod Radhoštěm, výborná základna pro Beskydy nebo tah na SK/PL.' },
    { id: 'camp_olesna', name: 'Autokemp Olešná (Frýdek-Místek)', country: 'CZ', region: 'Frýdek-Místek (tah Ostrava/PL)', coords: [49.6695, 18.3168], rating: 4.5, priceEur: 24, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Přímo u přehrady Olešná s výhledem na Lysou horu a rychlým nájezdem na tah směr Polsko.' },
    { id: 'camp_lipno', name: 'Camping Lipno Modřín', country: 'CZ', region: 'Lipno / Šumava', coords: [48.6361, 14.2188], rating: 4.6, priceEur: 28, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Přímo u přehrady Lipno, skvělá zastávka před přejezdem do Horního Rakouska.' },
    { id: 'camp_sedmihorky', name: 'Autokemp Sedmihorky', country: 'CZ', region: 'Český ráj (tah PL)', coords: [50.5621, 15.1972], rating: 4.7, priceEur: 26, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Krásný kemp pod Hruboskalskem, parádní zastávka na cestě do Polska.' },
    { id: 'camp_graz_central', name: 'Camping Central Graz', country: 'AT', region: 'Graz / Štýrsko (tah A2/A9)', coords: [47.0398, 15.3944], rating: 4.4, priceEur: 36, rooftopTent: true, largePlots: true, dogFriendly: true, desc: 'Strategický tranzitní kemp u sjezdu Graz-West, ideální na přespání po cestě na jih.' }
  ];

  const RESTAURANTS = [
    { id: 'rest_u_tety_mikulov', type: 'on_way', name: 'Motorest Stará Pošta (Pohořelice / Mikulov)', country: 'CZ', detourKm: 5, coords: [48.9472, 16.5335], priceTier: '€', parking: 'Velké parkoviště i pro soupravu', dish: 'Svíčková na smetaně, poctivý vývar a koláč', desc: 'Rychlá zastávka před rakouskou hranicí na tahu D52.' },
    { id: 'rest_rohlenka', type: 'on_way', name: 'Motorest Rohlenka (D1 směr Olomouc / Ostrava)', country: 'CZ', detourKm: 2, coords: [49.1932, 16.7745], priceTier: '€', parking: 'Obří parkoviště přímo na D1', dish: 'Poctivá česká kuchyně a káva na cestu', desc: 'Rychlá klasika hned u sjezdu z D1 při cestě na sever Moravy.' },
    { id: 'rest_klimkovice_d1', type: 'on_way', name: 'Restaurace u D1 (Klimkovice / Ostrava)', country: 'CZ', detourKm: 6, coords: [49.7945, 18.1412], priceTier: '€', parking: 'Prostorné parkoviště u sjezdu D1', dish: 'Hovězí vývar, smažák nebo guláš před hranicí', desc: 'Spolehlivý oběd těsně před přejezdem z Ostravy do Polska.' },
    { id: 'rest_oldtimer_zobern', type: 'on_way', name: 'Oldtimer Raststation Zöbern (A2 směr Graz)', country: 'AT', detourKm: 5, coords: [47.5150, 16.1252], priceTier: '€€', parking: 'Obří dálniční parkoviště pro karavany', dish: 'Wiener Schnitzel s bramborovým salátem & štrúdl', desc: 'Čerstvě připravovaná rakouská klasika přímo na A2.' },
    { id: 'rest_steirereck_pogusch', type: 'on_way', name: 'Gasthof Zum Forsthaus (u A9 / Mixnitz)', country: 'AT', detourKm: 11, coords: [47.3304, 15.3672], priceTier: '€€', parking: 'Prostorné parkoviště za hostincem', dish: 'Štýrské smažené kuře (Backhendl) s dýňovým olejem', desc: 'Poctivý štýrský zájezdní hostinec mimo dálniční shon.' },
    { id: 'rest_trojane', type: 'on_way', name: 'Gostišče Trojane (legendární koblihy)', country: 'SI', detourKm: 6, coords: [46.1885, 14.8832], priceTier: '€', parking: 'Velké parkoviště s místy pro karavany', dish: 'Obří trojanské koblihy (krofi) + jota polévka', desc: 'Povinná slovinská roadtrip zastávka na sjezdu z A1.' },
    { id: 'rest_ribic_ptuj', type: 'on_way', name: 'Gostilna Ribič (u Ptuje)', country: 'SI', detourKm: 9, coords: [46.4184, 15.8686], priceTier: '€€', parking: 'Pohodlné parkování u Drávy', dish: 'Grilovaný pstruh nebo slovinské žlikrofi', desc: 'Klidná terasa nad řekou pár minut z tahu Maribor → Záhřeb.' },
    { id: 'rest_macola', type: 'on_way', name: 'Restoran Macola (Korenica, D1 u Plitvic)', country: 'HR', detourKm: 6, coords: [44.7453, 15.7069], priceTier: '€€', parking: 'Obrovské parkoviště i pro dlouhé soupravy', dish: 'Jehněčí na rožni nebo čevapi v lepinji', desc: 'Ikonický chorvatský motorest na staré silnici D1.' },
    { id: 'rest_degenija', type: 'on_way', name: 'Restoran Degenija (Rakovica u Plitvic)', country: 'HR', detourKm: 10, coords: [44.9718, 15.6500], priceTier: '€€', parking: 'Prostorné parkoviště u D1', dish: 'Domácí peka, grilovaný pstruh z řeky Gacka', desc: 'Moderní, skvěle hodnocená kuchyně kousek před Plitvicemi.' },
    { id: 'rest_salas_krajinka', type: 'on_way', name: 'Salaš Krajinka (u Ružomberku)', country: 'SK', detourKm: 5, coords: [49.1069, 19.2485], priceTier: '€', parking: 'Velké parkoviště u hlavního tahu', dish: 'Brynzové halušky se slaninou a čerstvá žinčica', desc: 'Nejznámější slovenský salaš s vlastní pekárnou.' },
    { id: 'rest_karczma_a1_czestochowa', type: 'on_way', name: 'Karczma u Chłopa / Zajazd u A1 (Čenstochová)', country: 'PL', detourKm: 6, coords: [50.7680, 19.1240], priceTier: '€', parking: 'Velké parkoviště i pro soupravy u A1', dish: 'Poctivý žurek s vejcem, pierogi ruskie a schabowy', desc: 'Výborná polská kuchyně přímo na Jantarové dálnici A1 směrem na sever.' },
    { id: 'rest_karczma_torun', type: 'on_way', name: 'Karczma Spichrz (Toruň u tahu A1)', country: 'PL', detourKm: 9, coords: [53.0085, 18.6075], priceTier: '€€', parking: 'Parkování u nábřeží Visly', dish: 'Kachna s jablky, žurek v chlebu a toruňské perníky', desc: 'Stylová zastávka zhruba dvě hodiny před Baltem.' },
    { id: 'rest_karczma_bida', type: 'on_way', name: 'Karczma Bida (u Bolesławce / A4)', country: 'PL', detourKm: 8, coords: [51.2465, 15.6231], priceTier: '€', parking: 'Velké parkoviště i pro obytňáky', dish: 'Žurek v chlebu a obří řízek „Schabowy“', desc: 'Stylová polská hospoda s obřími porcemi na tahu A4.' },
    { id: 'rest_csarda_gellert', type: 'on_way', name: 'Paprika Csárda (Hegyeshalom u M1)', country: 'HU', detourKm: 7, coords: [47.9125, 17.1520], priceTier: '€€', parking: 'Velké parkoviště pro auta i přívěsy', dish: 'Kotlíkový guláš a rybí polévka Halászlé', desc: 'Tradiční maďarská čárda kousek od hranic.' },
    { id: 'rest_trattoria_tarvisio', type: 'on_way', name: 'Osteria Al Vecchio Skilift (Tarvisio)', country: 'IT', detourKm: 6, coords: [46.5067, 13.5414], priceTier: '€€', parking: 'Parkování u lanovky Monte Lussari', dish: 'Domácí Frico a těstoviny s hříbky', desc: 'První poctivé italské espresso hned po přejezdu z AT.' },
    { id: 'rest_autohof_de', type: 'on_way', name: 'Bavorský Gasthof Alter Wirt (u A8/A9)', country: 'DE', detourKm: 9, coords: [47.8295, 12.1558], priceTier: '€€', parking: 'Klidné parkoviště pro větší vůz', dish: 'Bavorská pečeně s knedlíkem', desc: 'Poctivý bavorský hostinec místo drahých dálničních bufetů.' },
    { id: 'rest_zdrava_voda', type: 'on_way', name: 'Restoran Zdrava Voda (Jablanica, M17)', country: 'BA', detourKm: 5, coords: [43.6552, 17.7647], priceTier: '€', parking: 'Velké parkoviště u silnice', dish: 'Proslulé jehněčí na rožni z Jablanice', desc: 'Gastronomická legenda Bosny na trase Sarajevo → Mostar.' },
    { id: 'rest_pod_volat', type: 'on_way', name: 'Konoba Ćatovića Mlini (Morinj, Boka)', country: 'ME', detourKm: 6, coords: [42.4879, 18.6502], priceTier: '€€', parking: 'Soukromé parkoviště u vjezdu', dish: 'Čerstvé ryby na grilu, černé rizoto ze sépie', desc: 'Zahrada u starého vodního mlýna u Boky Kotorské.' },

    { id: 'rest_maszoperia_hel', type: 'at_dest', name: 'Restauracja Maszoperia (Hel)', country: 'PL', location: 'Poloostrov Hel (centrum)', coords: [54.6076, 18.8035], priceTier: '€€', dish: 'Čerstvá baltská treska (dorsz), halibut & kašubská rybí polévka', desc: 'Vyhlášený kašubský rybí podnik přímo v Helu s poctivými porcemi čerstvých ryb.' },
    { id: 'rest_bar_przystan_sopot', type: 'at_dest', name: 'Bar Przystań (Sopoty – na pláži)', country: 'PL', location: 'Sopoty / Trojměstí', coords: [54.4328, 18.5798], priceTier: '€€', dish: 'Legendární rybí polévka a pečený platýz s hranolkami', desc: 'Kultovní rybářská restaurace přímo na písčité pláži u moře.' },
    { id: 'rest_mandu_gdansk', type: 'at_dest', name: 'Pierogarnia Mandu (Gdaňsk)', country: 'PL', location: 'Gdaňsk – centrum', coords: [54.3551, 18.6476], priceTier: '€', dish: 'Ručně dělané vařené i pečené pirohy (kachní, lososové, borůvkové)', desc: 'Nejoblíbenější pirožkárna v Trojměstí s otevřenou kuchyní.' },
    { id: 'rest_konoba_marinko', type: 'at_dest', name: 'Konoba Marinko (Starigrad-Paklenica)', country: 'HR', location: 'Starigrad / Zadar', coords: [44.2981, 15.4373], priceTier: '€€', dish: 'Chobotnice pod pekou & grilované kalamáry', desc: 'Rodinná dalmatská konoba mimo turistické pasti.' },
    { id: 'rest_konoba_malo_misto', type: 'at_dest', name: 'Konoba Malo Misto (Zadar)', country: 'HR', location: 'Zadar – staré město', coords: [44.1135, 15.2286], priceTier: '€€', dish: 'Pašticada s domácími noky a pražma', desc: 'Oblíbený zadarský podnik v boční uličce s férovými cenami.' },
    { id: 'rest_konoba_didova_kuca', type: 'at_dest', name: 'Konoba Didova Kuća (Pag – Šimuni)', country: 'HR', location: 'Ostrov Pag', coords: [44.4694, 14.9613], priceTier: '€€', dish: 'Pažský ovčí sýr, pršut a buzara ze slávek', desc: 'Autentická kamenná konoba kousek od kempu Straško.' },
    { id: 'rest_bistro_la_puntulina', type: 'at_dest', name: 'Konoba Kantinon (Rovinj)', country: 'HR', location: 'Istrie – Rovinj', coords: [45.0806, 13.6352], priceTier: '€€€', dish: 'Istrijské fuži s černými lanýži', desc: 'Špičková istrijská gastronomie u přístavu.' },
    { id: 'rest_hisa_polonka', type: 'at_dest', name: 'Hiša Polonka (Kobarid)', country: 'SI', location: 'Údolí Soči', coords: [46.2476, 13.5794], priceTier: '€€', dish: 'Frika (bramborovo-sýrová specialita) a pivo Feo', desc: 'Fantastická lokální kuchyně za rozumné ceny.' },
    { id: 'rest_ostarija_peglez', type: 'at_dest', name: 'Oštarija Peglez’n (Bled)', country: 'SI', location: 'Jezero Bled', coords: [46.3676, 14.1095], priceTier: '€€', dish: 'Pstruh z Radovny a blejská kremšnita', desc: 'Oblíbený lokální podnik kousek od promenády.' },
    { id: 'rest_buschenschank_at', type: 'at_dest', name: 'Buschenschank Tement / Sattlerhof', country: 'AT', location: 'Jižní Štýrsko', coords: [46.6789, 15.5880], priceTier: '€€', dish: 'Brettljause (prkénko domácích uzenin a sýrů)', desc: 'Večeře s výhledem na štýrské vinice.' },
    { id: 'rest_alm_zell', type: 'at_dest', name: 'Kupferkessel (Zell am See)', country: 'AT', location: 'Salcbursko', coords: [47.3248, 12.7972], priceTier: '€€', dish: 'Kasnocken na pánvi a Kaiserschmarrn', desc: 'Poctivá horská kuchyně po alpských túrách.' },
    { id: 'rest_trattoria_garda', type: 'at_dest', name: 'Osteria al Braciere (Peschiera)', country: 'IT', location: 'Lago di Garda', coords: [45.4393, 10.6952], priceTier: '€€', dish: 'Bigoli s ragú a pizza z pece na dřevo', desc: 'Živá italská osterie s férovými cenami.' },
    { id: 'rest_baita_dolomity', type: 'at_dest', name: 'Rifugio Fuciade (Dolomity)', country: 'IT', location: 'Dolomity', coords: [46.4024, 11.8322], priceTier: '€€€', dish: 'Canederli a polenta s jelením ragú', desc: 'Horská chata spojující italskou a tyrolskou kuchyni.' },
    { id: 'rest_koliba_liptov', type: 'at_dest', name: 'Koliba Gréta (Liptovská Sielnica)', country: 'SK', location: 'Liptov', coords: [49.1269, 19.5126], priceTier: '€', dish: 'Strapačky, pečené koleno a pirohy', desc: 'Tradiční liptovská koliba u Liptovské Mary.' },
    { id: 'rest_pierogarnia_pl', type: 'at_dest', name: 'Karczma Po Zbóju (Zakopane)', country: 'PL', location: 'Polské Tatry', coords: [49.2953, 19.9519], priceTier: '€', dish: 'Grilovaný oscypek s brusinkami a pierogi', desc: 'Góralská atmosféra a skvělé polské speciality.' },
    { id: 'rest_halaszcsarda_hu', type: 'at_dest', name: 'Kistücsök Étterem (Balatonszemes)', country: 'HU', location: 'Balaton', coords: [46.8087, 17.7755], priceTier: '€€€', dish: 'Candát z Balatonu (Fogas)', desc: 'Jedna z nejlepších restaurací u Balatonu.' },
    { id: 'rest_sadrvan_mostar', type: 'at_dest', name: 'Restoran Šadrvan (Mostar)', country: 'BA', location: 'Mostar', coords: [43.3379, 17.8141], priceTier: '€', dish: 'Bosenský talíř (čevapi, pljeskavica) + baklava', desc: 'Klasika v srdci starého Mostaru.' },
    { id: 'rest_konoba_scala', type: 'at_dest', name: 'Konoba Scala Santa (Kotor)', country: 'ME', location: 'Boka Kotorská', coords: [42.4239, 18.7704], priceTier: '€€', dish: 'Njegušský pršut a grilované kalamáry', desc: 'Kouzelná zahrádka ve starém městě Kotoru.' }
  ];

  return {
    VEHICLE_PROFILES,
    ALL_COUNTRIES,
    DEFAULT_RATES,
    CURRENCIES,
    FUEL_META,
    FUEL_PRICES,
    CORRIDOR_TRANSIT,
    PLACES_DB,
    COUNTRIES,
    ALPINE_TUNNELS,
    POIS,
    CAMPS,
    RESTAURANTS
  };
})();
