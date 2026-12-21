import type { FnoStock } from "../types/market";

/**
 * NSE F&O universe (approx. 218 names) used by the prototype.
 * Quotes / OI are deterministically simulated until the NSE bhavcopy
 * Data Vault or a live broker feed is connected.
 */
const RAW_SYMBOLS = `
RELIANCE TCS HDFCBANK ICICIBANK INFY HINDUNILVR ITC SBIN BHARTIARTL KOTAKBANK
LT AXISBANK BAJFINANCE ASIANPAINT MARUTI HCLTECH SUNPHARMA TITAN ULTRACEMCO WIPRO
NESTLEIND ONGC NTPC POWERGRID M&M TATAMOTORS TATASTEEL JSWSTEEL ADANIENT ADANIPORTS
COALINDIA GRASIM HINDALCO TECHM BAJAJFINSV BAJAJ-AUTO EICHERMOT HEROMOTOCO DRREDDY CIPLA
DIVISLAB APOLLOHOSP BRITANNIA INDUSINDBK SBILIFE HDFCLIFE BPCL IOC SHREECEM UPL
TATACONSUM LTIM ABB ACC AMBUJACEM AUROPHARMA BANDHANBNK BANKBARODA BERGEPAINT BHARATFORG
BHEL BIOCON BOSCHLTD CANBK CHOLAFIN COLPAL CONCOR CUMMINSIND DABUR DLF
ESCORTS FEDERALBNK GAIL GODREJCP GODREJPROP HAVELLS ICICIPRULI ICICIGI IDFCFIRSTB INDIGO
INDHOTEL INDUSTOWER IRCTC JINDALSTEL JUBLFOOD LICHSGFIN LUPIN MARICO MAXHEALTH MCDOWELL-N
MOTHERSON MPHASIS MRF NAUKRI NMDC OFSS PAGEIND PEL PETRONET PFC
PIDILITIND PIIND PNB POLYCAB RECLTD SAIL SBICARD SIEMENS SRF SUNTV
TATACHEM TATACOMM TATAPOWER TATAELXSI TORNTPHARM TORNTPOWER TRENT TVSMOTOR UNITDSPR VEDL
VOLTAS YESBANK ZOMATO ZYDUSLIFE ABCAPITAL ABFRL APLAPOLLO AUBANK BALKRISIND BEL
BSOFT CGPOWER COFORGE DIXON DMART HDFCAMC HFCL IDEA IEX IRFC
JIOFIN KPITTECH LICI LODHA LTF M&MFIN MANAPPURAM MFSL NHPC OBEROIRLTY
PAYTM PERSISTENT POLICYBZR RVNL SHRIRAMFIN SONACOMS SUZLON SWIGGY TATATECH TIINDIA
TITAGARH UNITYSF URBANCO VBL AARTIIND ASTRAL ATUL BATA BAYERCROP BEML
BIKAJI BORORENEW BSE CAMS CANFINHOME CDSL CENTURYPLY CESC CUB DELHIVERY
DEVYANI ELGIEQUIP EMAMILTD ENDURANCE EXIDEIND FORTIS GLENMARK GMRINFRA GNFC GODREJIND
GRANULES GSFC HAL HAPPSTMNDS HATSUN HONAUT ICICAMC IGL INDIGOPNTS INDIGO
INDUSTRIES IRB IRCON JKCEMENT JSL JUBLINGREA KALYANKJIL KANSAINER KEI
KIMS KPRMILL LALPATHLAB LAURUSLABS LICHSGFIN LINDEINDIA LLYODSENG LUXIND MAHINDCIE
MAHLOG MANKIND MEDANTA METROPOLIS MINDACORP MOIL MRPL MUTHOOTFIN NATIONALUM
NAVINFLUOR NBCC NCC NILKAMAL NUVAMA OIL ONGC (SKIP) ORACLEFIN PAYPOL
PERSISTENT PETRONET PNBHOUSING PPLPHARMA PRESTIGE PRINCEPIPE PVRINOX RAJESHEXPO RALLIS
RATNAMANI RAYMOND REDINGTON RENUKA RHFL RITES ROUTE SADBHAV SAIL SANDUMA
SAPPHIRE SAREGAMA SCHAEFFLER SHOPERSTOP SHRIRAMFIN SJVN SKFINDIA SOBHA SOLARINDS
SONATSOFTW STARHEALTH SUMICHEM SUNDARMFIN SUNPHARMA SUPREMEIND SYNGENE TANLA TATACOMM
TATAINVEST TATVA TECHNOE THERMAX TIMKEN TRIDENT TRITURBINE TTKPRESTIG UBL UCOBANK
UJJIVANSFB ULTRACEMCO UNIONBANK UNIPARTS UTIAMC VAKRANGEE VGUARD VINATIORGA WABAG
WELCORP WELSPUNLIV WESTLIFE WHIRLPOOL WOCKPHARMA ZENSARTECH ZFCVINDIA ZYDUSWELL
`;

function buildSymbols(): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const raw of RAW_SYMBOLS.split(/\s+/)) {
    const symbol = raw.trim();
    if (!symbol || symbol === "(SKIP)" || seen.has(symbol)) continue;
    seen.add(symbol);
    list.push(symbol);
  }
  return list.slice(0, 218);
}

export const FNO_SYMBOLS: string[] = buildSymbols();

const TOP_NAMES: Record<string, string> = {
  RELIANCE: "Reliance Industries",
  TCS: "Tata Consultancy Services",
  HDFCBANK: "HDFC Bank",
  ICICIBANK: "ICICI Bank",
  INFY: "Infosys",
  HINDUNILVR: "Hindustan Unilever",
  ITC: "ITC",
  SBIN: "State Bank of India",
  BHARTIARTL: "Bharti Airtel",
  KOTAKBANK: "Kotak Mahindra Bank",
  LT: "Larsen & Toubro",
  AXISBANK: "Axis Bank",
  BAJFINANCE: "Bajaj Finance",
  ASIANPAINT: "Asian Paints",
  MARUTI: "Maruti Suzuki",
  HCLTECH: "HCL Technologies",
  SUNPHARMA: "Sun Pharmaceutical",
  TITAN: "Titan Company",
  ULTRACEMCO: "UltraTech Cement",
  WIPRO: "Wipro",
  NESTLEIND: "Nestle India",
  ONGC: "Oil & Natural Gas Corp",
  NTPC: "NTPC",
  POWERGRID: "Power Grid Corp",
  "M&M": "Mahindra & Mahindra",
  TATAMOTORS: "Tata Motors",
  TATASTEEL: "Tata Steel",
  JSWSTEEL: "JSW Steel",
  ADANIENT: "Adani Enterprises",
  ADANIPORTS: "Adani Ports & SEZ",
  COALINDIA: "Coal India",
  HINDALCO: "Hindalco Industries",
  TECHM: "Tech Mahindra",
  BAJAJFINSV: "Bajaj Finserv",
  "BAJAJ-AUTO": "Bajaj Auto",
  EICHERMOT: "Eicher Motors",
  HEROMOTOCO: "Hero MotoCorp",
  DRREDDY: "Dr. Reddy's Labs",
  CIPLA: "Cipla",
  DIVISLAB: "Divi's Laboratories",
  APOLLOHOSP: "Apollo Hospitals",
  BRITANNIA: "Britannia Industries",
  INDUSINDBK: "IndusInd Bank",
  SBILIFE: "SBI Life Insurance",
  HDFCLIFE: "HDFC Life Insurance",
  ZOMATO: "Zomato",
  PAYTM: "One97 Communications",
  DMART: "Avenue Supermarts",
  DIXON: "Dixon Technologies",
  IRCTC: "Indian Railway Catering",
  HAL: "Hindustan Aeronautics",
  BEL: "Bharat Electronics",
  LICI: "Life Insurance Corp",
  JIOFIN: "Jio Financial Services",
  TATAPOWER: "Tata Power",
  TATACONSUM: "Tata Consumer Products",
  TATAELXSI: "Tata Elxsi",
  TRENT: "Trent",
  VEDL: "Vedanta",
  ZYDUSLIFE: "Zydus Lifesciences",
  HAVELLS: "Havells India",
  POLYCAB: "Polycab India",
  PIDILITIND: "Pidilite Industries",
  SIEMENS: "Siemens",
  ABB: "ABB India",
  DLF: "DLF",
  INDIGO: "InterGlobe Aviation",
  INDHOTEL: "Indian Hotels",
  GODREJCP: "Godrej Consumer Products",
  DABUR: "Dabur India",
  MARICO: "Marico",
  COLPAL: "Colgate-Palmolive India",
  BERGEPAINT: "Berger Paints India",
  BOSCHLTD: "Bosch",
  MRF: "MRF",
  PAGEIND: "Page Industries",
  SHREECEM: "Shree Cement",
  AMBUJACEM: "Ambuja Cements",
  ACC: "ACC",
  TVSMOTOR: "TVS Motor",
  MOTHERSON: "Samvardhana Motherson",
  SONACOMS: "Sona Comstar",
  BALKRISIND: "Balkrishna Industries",
  BHARATFORG: "Bharat Forge",
  BHEL: "Bharat Heavy Electricals",
  SAIL: "Steel Authority of India",
  NMDC: "NMDC",
  JINDALSTEL: "Jindal Steel & Power",
  CANBK: "Canara Bank",
  PNB: "Punjab National Bank",
  BANKBARODA: "Bank of Baroda",
  UNIONBANK: "Union Bank of India",
  IDFCFIRSTB: "IDFC First Bank",
  FEDERALBNK: "Federal Bank",
  AUBANK: "AU Small Finance Bank",
  BANDHANBNK: "Bandhan Bank",
  CHOLAFIN: "Cholamandalam Investment",
  BAJAJHLDNG: "Bajaj Holdings",
  MUTHOOTFIN: "Muthoot Finance",
  MANAPPURAM: "Manappuram Finance",
  PFC: "Power Finance Corp",
  RECLTD: "REC",
  IRFC: "Indian Railway Finance Corp",
  HUDCO: "HUDCO",
  LTF: "L&T Finance",
  SBICARD: "SBI Cards & Payment Services",
  HDFCAMC: "HDFC Asset Management",
  ICICIPRULI: "ICICI Prudential Life",
  ICICIGI: "ICICI Lombard General Insurance",
  ICICAMC: "ICICI Prudential AMC",
  CAMS: "Computer Age Management Services",
  CDSL: "Central Depository Services",
  BSE: "BSE",
  MCX: "Multi Commodity Exchange",
  IEX: "Indian Energy Exchange",
  ANGELONE: "Angel One",
  PERSISTENT: "Persistent Systems",
  COFORGE: "Coforge",
  MPHASIS: "Mphasis",
  LTIM: "LTIMindtree",
  OFSS: "Oracle Financial Services",
  KPITTECH: "KPIT Technologies",
  CYIENT: "Cyient",
  SONATSOFTW: "Sonata Software",
  ZENSARTECH: "Zensar Technologies",
  BSOFT: "Birlasoft",
  TATATECH: "Tata Technologies",
  CGPOWER: "CG Power & Industrial Solutions",
  "SUZLON": "Suzlon Energy",
  INOXWIND: "Inox Wind",
  BORORENEW: "Borosil Renewables",
  WAAREEENER: "Waaree Energies",
  PREMIERENE: "Premier Energies",
  NHPC: "NHPC",
  SJVN: "SJVN",
  TORNTPOWER: "Torrent Power",
  JSWENERGY: "JSW Energy",
  ADANIGREEN: "Adani Green Energy",
  ADANIPOWER: "Adani Power",
  TATACHEM: "Tata Chemicals",
  TATACOMM: "Tata Communications",
  UPL: "UPL",
  PIIND: "PI Industries",
  SRF: "SRF",
  ATUL: "Atul",
  AARTIIND: "Aarti Industries",
  NAVINFLUOR: "Navin Fluorine",
  DEEPAKNTR: "Deepak Nitrite",
  VINATIORGA: "Vinati Organics",
  ALKEM: "Alkem Laboratories",
  AUROPHARMA: "Aurobindo Pharma",
  LUPIN: "Lupin",
  TORNTPHARM: "Torrent Pharmaceuticals",
  GLENMARK: "Glenmark Pharmaceuticals",
  BIOCON: "Biocon",
  LAURUSLABS: "Laurus Labs",
  GRANULES: "Granules India",
  AJANTPHARM: "Ajanta Pharma",
  IPCALAB: "IPCA Laboratories",
  MANKIND: "Mankind Pharma",
  MAXHEALTH: "Max Healthcare Institute",
  FORTIS: "Fortis Healthcare",
  LALPATHLAB: "Dr Lal PathLabs",
  METROPOLIS: "Metropolis Healthcare",
  MEDANTA: "Global Health (Medanta)",
  SYNGENE: "Syngene International",
  GODREJIND: "Godrej Industries",
  GODREJPROP: "Godrej Properties",
  OBEROIRLTY: "Oberoi Realty",
  LODHA: "Macrotech Developers",
  PRESTIGE: "Prestige Estates Projects",
  SOBHA: "Sobha",
  PHOENIXLTD: "Phoenix Mills",
  BRIGADE: "Brigade Enterprises",
  MAHLIFE: "Mahindra Lifespace",
  SUNTECK: "Sunteck Realty",
  CONCOR: "Container Corp of India",
  DELHIVERY: "Delhivery",
  BLUEDART: "Blue Dart Express",
  IRCON: "Ircon International",
  RVNL: "Rail Vikas Nigam",
  NBCC: "NBCC India",
  NCC: "NCC",
  GRINFRA: "GR Infraprojects",
  PNCINFRA: "PNC Infratech",
  KEC: "KEC International",
  THERMAX: "Thermax",
  CUMMINSIND: "Cummins India",
  TIMKEN: "Timken India",
  SCHAEFFLER: "Schaeffler India",
  SKFINDIA: "SKF India",
  GRINDWELL: "Grindwell Norton",
  CARBORUNIV: "Carborundum Universal",
  AIAENG: "AIA Engineering",
  HONAUT: "Honeywell Automation",
  "3MINDIA": "3M India",
  "ELGIEQUIP": "Elgi Equipments",
  "LAXMIMACH": "Lakshmi Machine Works",
  "VOLTAS": "Voltas",
  "BLUESTARCO": "Blue Star",
  "CROMPTON": "Crompton Greaves Consumer",
  "WHIRLPOOL": "Whirlpool of India",
  "AMBER": "Amber Enterprises",
  "PGEL": "PG Electroplast",
  "VGUARD": "V-Guard Industries",
  "KEI": "KEI Industries",
  "RRKABEL": "RR Kabel",
  "FINCABLES": "Finolex Cables",
  "APLAPOLLO": "APL Apollo Tubes",
  "JINDALSAW": "Jindal Saw",
  "WELCORP": "Welspun Corp",
  "WELSPUNLIV": "Welspun Living",
  "TRIDENT": "Trident",
  "VARDHACRLC": "Vardhman Acrylics",
  "KPRMILL": "KPR Mill",
  "ABFRL": "Aditya Birla Fashion",
  "SHOPERSTOP": "Shoppers Stop",
  "VMART": "V-Mart Retail",
  "JUBLFOOD": "Jubilant FoodWorks",
  "DEVYANI": "Devyani International",
  "SAPPHIRE": "Sapphire Foods",
  "WESTLIFE": "Westlife Foodworld",
  "BARBEQUE": "Barbeque-Nation Hospitality",
  "RESTAURANT": "Restaurant Brands Asia",
  "VBL": "Varun Beverages",
  "UBL": "United Breweries",
  "UNITDSPR": "United Spirits",
  "MCDOWELL-N": "United Spirits (McDowell)",
  "RADICO": "Radico Khaitan",
  "EMAMILTD": "Emami",
  "JYOTHYLAB": "Jyothy Labs",
  "BAJAJCON": "Bajaj Consumer Care",
  "PATANJALI": "Patanjali Foods",
  "AWL": "Adani Wilmar",
  "KALYANKJIL": "Kalyan Jewellers",
  "RAJESHEXPO": "Rajesh Exports",
  "PCJEWELLER": "PC Jeweller",
  "SENCO": "Senco Gold",
  "THANGAMAYL": "Thangamayil Jewellery",
};

const SECTORS = [
  "Banking",
  "IT",
  "Oil & Gas",
  "Auto",
  "Pharma",
  "FMCG",
  "Metals",
  "Infra",
  "Realty",
  "Power",
  "Finance",
  "Capital Goods",
  "Chemicals",
  "Telecom",
  "Consumer Durables",
  "Retail",
  "Cement",
  "Aviation",
  "Media",
  "Healthcare",
];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateStock(symbol: string, index: number): FnoStock {
  const rand = mulberry32(hashString(symbol));
  const base = 80 + rand() * 3900;
  const changePct = Number(((rand() - 0.46) * 5.2).toFixed(2));
  const previousClose = Number((base / (1 + changePct / 100)).toFixed(2));
  const ltp = Number((previousClose * (1 + changePct / 100)).toFixed(2));
  const volume = Math.round((0.4 + rand() * 9) * 1_000_000);
  const oiChangePct = Number(((rand() - 0.45) * 22).toFixed(2));
  const pcr = Number((0.45 + rand() * 1.35).toFixed(2));
  const step = base > 1500 ? 50 : base > 500 ? 20 : base > 150 ? 10 : 2.5;
  const atm = Math.round(ltp / step) * step;
  const callWall = Number((atm + step * Math.ceil(1 + rand() * 3)).toFixed(2));
  const putWall = Number((atm - step * Math.ceil(1 + rand() * 3)).toFixed(2));
  return {
    symbol,
    name: TOP_NAMES[symbol] ?? symbol,
    sector: SECTORS[index % SECTORS.length],
    ltp,
    previousClose,
    changePct,
    volume,
    oiChangePct,
    pcr,
    callWall,
    putWall,
  };
}

export const FNO_STOCKS: FnoStock[] = FNO_SYMBOLS.map(generateStock);

export const FNO_UNIVERSE_SIZE = FNO_STOCKS.length;
