import { describe, expect, it } from "vitest";
import {
  eachWeekday,
  extractZipEntries,
  filenameFromUrl,
  nseUrlsFor,
  parseCashBhavcopy,
  parseCorporateActionsCsv,
  parseExpiryCalendarCsv,
  parseFnoBhavcopy,
  parseLotSizesCsv,
  toIsoDate,
} from "./vault.mjs";

describe("NSE bhavcopy parsing", () => {
  it("parses old-format cash bhavcopy", () => {
    const csv = [
      "SYMBOL,SERIES,DATE1,PREV_CLOSE,OPEN_PRICE,HIGH_PRICE,LOW_PRICE,LAST_PRICE,CLOSE_PRICE,AVG_PRICE,TTL_TRD_QNTY,TURNOVER_LACS,NO_OF_TRADES,DELIV_QTY,DELIV_PER",
      "RELIANCE,EQ,02-Jan-2025,1200.00,1205.00,1220.00,1195.00,1210.00,1212.50,1208.00,5000000,6000.50,40000,2000000,40.00",
    ].join("\n");
    const rows = parseCashBhavcopy(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ symbol: "RELIANCE", series: "EQ", close: 1212.5, prevClose: 1200, volume: 5000000 });
    expect(rows[0].value).toBeCloseTo(600050000, 0);
  });

  it("parses UDiFF cash bhavcopy", () => {
    const csv = [
      "TradDt,BizDt,Sgmt,Src,FinInstrmTp,FinInstrmId,ISIN,TckrSymb,SctySrs,XpryDt,FininstrmActlXpryDt,StrkPric,OptnTp,FinInstrmNm,OpnPric,HghPric,LwPric,ClsPric,LastPric,PrvsClsgPric,UndrlygPric,SttlmPric,OpnIntrst,ChngInOpnIntrst,TtlTradgVol,TtlTrfVal,TtlNbOfTxsExctd",
      "2025-01-02,2025-01-02,CM,NSE,STK,1234,INE002A01018,RELIANCE,EQ,,,,,RELIANCE INDUSTRIES,1205,1220,1195,1212.5,1210,1200,,1212.5,,,5000000,600050000,40000",
    ].join("\n");
    const rows = parseCashBhavcopy(csv);
    expect(rows[0]).toMatchObject({ symbol: "RELIANCE", close: 1212.5, volume: 5000000, value: 600050000 });
  });

  it("parses old-format F&O bhavcopy including options and futures", () => {
    const csv = [
      "INSTRUMENT,SYMBOL,EXPIRY_DT,STRIKE_PR,OPTION_TYP,OPEN,HIGH,LOW,CLOSE,SETTLE_PR,CONTRACTS,VAL_INLAKH,OPEN_INT,CHG_IN_OI,TIMESTAMP",
      "FUTIDX,NIFTY,30-Jan-2025,0,XX,23000,23100,22950,23050,23055,100000,500000,200000,5000,02-Jan-2025",
      "OPTIDX,NIFTY,30-Jan-2025,23000,CE,150,180,140,170,172,80000,200000,500000,-10000,02-Jan-2025",
      "OPTIDX,NIFTY,30-Jan-2025,23000,PE,140,160,120,130,132,90000,220000,600000,15000,02-Jan-2025",
    ].join("\n");
    const rows = parseFnoBhavcopy(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ instrument: "FUTIDX", symbol: "NIFTY", expiryDate: "2025-01-30", optionType: "" });
    expect(rows[1]).toMatchObject({ instrument: "OPTIDX", optionType: "CE", strike: 23000, openInterest: 500000 });
    expect(rows[1].value).toBeCloseTo(200000 * 100000, 0);
  });

  it("parses UDiFF F&O bhavcopy", () => {
    const csv = [
      "TradDt,BizDt,Sgmt,Src,FinInstrmTp,FinInstrmId,ISIN,TckrSymb,SctySrs,XpryDt,FininstrmActlXpryDt,StrkPric,OptnTp,FinInstrmNm,OpnPric,HghPric,LwPric,ClsPric,LastPric,PrvsClsgPric,UndrlygPric,SttlmPric,OpnIntrst,ChngInOpnIntrst,TtlTradgVol,TtlTrfVal,TtlNbOfTxsExctd,NewBrdLotQty",
      "2025-01-02,2025-01-02,FO,NSE,IDO,1,,NIFTY,,2025-01-30,2025-01-30,23000,CE,NIFTY OPT,150,180,140,170,170,160,23050,172,500000,-10000,80000,200000,1234,75",
      "2025-01-02,2025-01-02,FO,NSE,IDF,2,,NIFTY,,2025-01-30,2025-01-30,0,,NIFTY FUT,23000,23100,22950,23050,23050,22950,,23055,200000,5000,100000,500000,999,75",
    ].join("\n");
    const rows = parseFnoBhavcopy(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ instrument: "OPTIDX", optionType: "CE", expiryDate: "2025-01-30", strike: 23000 });
    expect(rows[1]).toMatchObject({ instrument: "FUTIDX", optionType: "", expiryDate: "2025-01-30" });
  });

  it("parses reference CSVs for corporate actions, lot sizes and expiries", () => {
    expect(parseCorporateActionsCsv("symbol,ex_date,action_type,ratio,dividend_amount\nTCS,2025-01-15,DIVIDEND,,10")).toEqual([
      { symbol: "TCS", exDate: "2025-01-15", actionType: "DIVIDEND", ratio: "", dividendAmount: 10 },
    ]);
    expect(parseLotSizesCsv("symbol,effective_from,lot_size\nNIFTY,2025-01-01,75")).toEqual([
      { symbol: "NIFTY", effectiveFrom: "2025-01-01", lotSize: 75 },
    ]);
    expect(parseExpiryCalendarCsv("exchange,symbol,expiry_date,expiry_type\nNSE,NIFTY,2025-01-30,monthly")).toEqual([
      { exchange: "NSE", symbol: "NIFTY", expiryDate: "2025-01-30", expiryType: "monthly" },
    ]);
  });
});

describe("vault dates and NSE URLs", () => {
  it("normalises date formats", () => {
    expect(toIsoDate("02-Jan-2025")).toBe("2025-01-02");
    expect(toIsoDate("2/1/2025")).toBe("2025-01-02");
    expect(toIsoDate("2025-01-02")).toBe("2025-01-02");
    expect(toIsoDate("bad")).toBe("");
  });

  it("builds old and UDiFF NSE URLs", () => {
    const oldCash = nseUrlsFor("cash", "2021-01-04");
    expect(oldCash[0]).toBe("https://archives.nseindia.com/content/historical/EQUITIES/2021/JAN/cm04JAN2021bhav.csv.zip");
    const oldFno = nseUrlsFor("fno", "2023-06-29");
    expect(oldFno[0]).toBe("https://archives.nseindia.com/content/historical/DERIVATIVES/2023/JUN/fo29JUN2023bhav.csv.zip");
    const newCash = nseUrlsFor("cash", "2025-01-02");
    expect(newCash[0]).toBe("https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_20250102_F_0000.csv.zip");
    const newFno = nseUrlsFor("fno", "2025-01-02");
    expect(newFno[0]).toBe("https://nsearchives.nseindia.com/content/fo/BhavCopy_NSE_FO_0_0_0_20250102_F_0000.csv.zip");
    expect(filenameFromUrl(newFno[0])).toBe("BhavCopy_NSE_FO_0_0_0_20250102_F_0000.csv.zip");
  });

  it("lists weekdays between dates", () => {
    expect(eachWeekday("2025-01-03", "2025-01-07")).toEqual(["2025-01-03", "2025-01-06", "2025-01-07"]);
  });

  it("rejects non-zip buffers in ZIP extractor", () => {
    expect(() => extractZipEntries(Buffer.from("not a zip"))).toThrow(/ZIP/);
  });
});
