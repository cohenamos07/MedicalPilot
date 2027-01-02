/**
 * @file        S19_Insurance.gs
 * @version     1.2.0 | @updated 02/01/2027 21:40 | @service S19
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S19_Insurance.gs
 * @description מסלול הביטוח (Task #197). חילוץ מסמכי תביעה ליומן_אירועים_ביטוחי — שורה לכל אירוע: קבלה, הגשה, החלטה,
 *              ערעור, תשלום. קריאת Gemini אחת למסמך (המסמך המקורי, אחרת טקסט המתאם של S06) ← בדיקות בקוד
 *              (_s19_checkEvent: רשימות סגורות, תאריכים, סכומים, והימצאות המספרים בטקסט המסמך) ← כתיבה בסטטוס
 *              "עבר בדיקות" או "ממתין ל-Claude: סיבות". מצב התביעה בהחלטה נקבע בקוד לפי הסכומים.
 *              שם המבוטח אחיד לפי S19_INSURED (_s19_insuredName), גם כשכתב היד נקרא עם טעות.
 *              קוד כיסוי — רק מהסעיפים של אותה פוליסה ב-כיסויי_פוליסה. מסמך רפואי קשור — לפי מועד השירות
 *              (_s19_medicalRef), רק כשיש התאמה אחת. פוליסה וחוברת תנאים אינן אירוע ולא נשלחות ל-Gemini.
 * @impacts     יומן_אירועים_ביטוחי — שורות חדשות בלבד, לפי שמות העמודות ב-SHEETS_MAP (COLUMN_MAP.gs).
 *              ניהול_מיילים — קריאה A-AA; כתיבה: M (סטטוס), ושדה insurance בתעודת הזהות ב-Z (טוקנים).
 *              קריאה בלבד: כיסויי_פוליסה, יומן_אירועים_רפואי, Drive (המסמך המקורי).
 *              תלויות: S09_ExtractMedical.gs (_s09_fetchOriginalPart, _s09n_textContext, _s09n_callGemini,
 *              _s09n_normalizeDate), S06_ConvertTXT.gs (S06_MASK, _s06_maskFinancial), ViewEngine.gs (_sheetColByName, INSURANCE_EVENTS_SHEET_NAME), COLUMN_MAP.gs.
 * @callers     S09_ExtractMedical.gs (_s09_processSingleRow — אייקון "[ S09 חילוץ ליומן ]" על שורה בודדת בניהול_מיילים)
 * @functions   _s19_isClaimRow | _s19_processRow | _s19_isPolicyDoc | _s19_buildPrompt | _s19_coverages | _s19_validCoverage | _s19_insuredName | _s19_hideFinancial |
 *              _s19_cleanEvent | _s19_claimStatus | _s19_checkEvent | _s19_medicalRef | _s19_writeEvents
 *              (+ S19_CATEGORIES, S19_STATUS_IN, S19_STATUS_DONE, S19_PASSED, S19_DOUBT, S19_CLOSED, S19_INSURED, S19_DECISION_CODES)
 * @changes     [v1.2.0] Task #197 — פרטי כרטיס אשראי וחשבון בנק לא נשמרים ביומן
 */

const S19_CATEGORIES  = ["ביטוחי", "חשבונאי"];
const S19_STATUS_IN   = "סווג — לא רפואי";
const S19_STATUS_DONE = "חולץ ליומן אירועים ביטוחי";
const S19_PASSED      = "עבר בדיקות";
const S19_DOUBT       = "ממתין ל-Claude";
const S19_CLOSED      = "נסגר ללא תביעה"; // Claim_Status שעמוס בוחר ביומן; S19 לא כותב אותו

// המבוטחים במשפחה — השם נכתב ביומן תמיד בצורה הזו, כי "רענן שורות" ממיין לפי שם
const S19_INSURED     = ["עמוס כהן", "אינס כהן"];

// קודי החלטה — רשימה סגורה
const S19_DECISION_CODES = {
  D01: "אושר במלואו",
  D02: "אושר לפי אחוז ההחזר בפוליסה",
  D03: "אושר עד תקרת הכיסוי",
  D04: "נוכתה השתתפות עצמית",
  D05: "הטיפול אינו מכוסה או אינו עומד בהגדרות הפוליסה",
  D06: "לא התקבל אישור מראש",
  D07: "חסרים מסמכים",
  D08: "יש לתבוע קודם מבטח אחר, או שולם על ידי מבטח אחר",
  D09: "תקופת אכשרה או התיישנות",
  D10: "מצב רפואי קודם או החרגה אישית",
  D99: "אחר"
};

// ══════════════════════════════════════════════════════════════════
// שורה שהמסלול מטפל בה — מסמך ביטוחי או חשבונאי שכבר סווג
// ══════════════════════════════════════════════════════════════════

function _s19_isClaimRow(sheet, row) {
  const r = sheet.getRange(row, 1, 1, 13).getValues()[0];
  return String(r[0] || "").trim() !== "" &&
         S19_CATEGORIES.indexOf(String(r[11] || "").trim()) !== -1 &&
         [S19_STATUS_IN, S19_STATUS_DONE].indexOf(String(r[12] || "").trim()) !== -1;
}

// ══════════════════════════════════════════════════════════════════
// הזרימה המרכזית — שורה אחת בניהול_מיילים. מחזיר { success, msg }
// ══════════════════════════════════════════════════════════════════

function _s19_processRow(ss, sheet, row) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return { success: false, msg: "⏳ חילוץ אחר רץ כרגע. נסה שוב בעוד רגע." };
  try {
    const journal = ss.getSheetByName(INSURANCE_EVENTS_SHEET_NAME);
    if (!journal) return { success: false, msg: "❌ גליון " + INSURANCE_EVENTS_SHEET_NAME + " לא נמצא" };

    const r      = sheet.getRange(row, 1, 1, 27).getValues()[0];
    const tz     = ss.getSpreadsheetTimeZone();
    const str    = function (v) { return v === undefined || v === null ? "" : String(v).trim(); };
    const fileId = str(r[0]);
    const doc    = {
      row: row, fileId: fileId, title: str(r[8]), issuer: str(r[9]), category: str(r[11]),
      date: r[10] instanceof Date ? Utilities.formatDate(r[10], tz, "dd/MM/yyyy") : _s09n_normalizeDate(str(r[10]))
    };
    let identity = null;
    try { identity = JSON.parse(str(r[25])); } catch (e) { identity = null; }
    doc.family = identity ? str(identity.family) : "";

    if (_s19_isPolicyDoc(doc)) {
      return { success: false, msg: "ℹ️ שורה " + row + " — פוליסה או חוברת תנאים. זה מקור לכיסויים, לא אירוע ביומן." };
    }

    // מסמך שכבר יש לו שורות ביומן הביטוחי — חסום (חילוץ חוזר היה מכפיל אירועים)
    const first  = SHEET_CONFIG[INSURANCE_EVENTS_SHEET_NAME].FIRST_DATA_ROW;
    const idCol  = _sheetColByName(INSURANCE_EVENTS_SHEET_NAME, "File_ID");
    const count  = journal.getLastRow() - first + 1;
    const exists = count > 0 ? journal.getRange(first, idCol, count, 1).getValues()
      .filter(function (x) { return str(x[0]) === fileId; }).length : 0;
    if (exists > 0) {
      return { success: false, msg: "⛔ שורה " + row + " — כבר יש למסמך " + exists + " שורות ב-" + INSURANCE_EVENTS_SHEET_NAME + ". לא חולצה שוב." };
    }

    const t    = _s09n_textContext(fileId, str(r[23]));
    let   part = _s09_fetchOriginalPart(fileId);
    if (!part && t.textOk) part = { text: "טקסט המסמך:\n" + t.body.substring(0, 100000) };
    if (!part) return { success: false, msg: "❌ שורה " + row + " — אין קובץ מקורי נתמך ואין טקסט קריא" };

    const coverages = _s19_coverages(ss);
    const t0        = Date.now();
    const result    = _s09n_callGemini(_s19_buildPrompt(doc, coverages), part);
    const usage     = _s09n_lastUsage || {};
    if (!result) {
      const reason = _s09_lastFailReason || "UNKNOWN";
      return { success: false, msg: /429|503/.test(reason)
        ? "⏸ שורה " + row + " — עומס זמני ב-Gemini. להריץ שוב בעוד דקה."
        : "❌ שורה " + row + " — החילוץ נכשל (" + reason + "). הסטטוס לא השתנה." };
    }

    const list = (Array.isArray(result) ? result : Array.isArray(result.events) ? result.events : []);
    if (list.length === 0) {
      return { success: false, msg: "ℹ️ שורה " + row + " — לא נמצא במסמך אירוע ביטוחי או קבלה רפואית. הסטטוס לא השתנה." };
    }

    const events = list.map(function (raw) {
      const ev = _s19_cleanEvent(raw, doc);
      _s19_hideFinancial(ev, t);
      ev.coverage    = _s19_validCoverage(ev, coverages);
      const medical  = _s19_medicalRef(ss, ev, tz);
      ev.medicalRef  = medical.fileId;
      if (medical.title) ev.summary += (ev.summary ? " | " : "") + "מסמך רפואי: " + medical.title;
      ev.reasons     = _s19_checkEvent(ev, t);
      return ev;
    });
    _s19_writeEvents(journal, events, doc, tz);
    sheet.getRange(row, 13).setValue(S19_STATUS_DONE);

    if (identity) { // צריכת הטוקנים — בתעודת הזהות, ליד זו של שאר השירותים
      identity.insurance = { events: events.length, tokensIn: usage.promptTokenCount || 0, tokensOut: usage.candidatesTokenCount || 0,
                             tokensThink: usage.thoughtsTokenCount || 0, seconds: Math.round((Date.now() - t0) / 1000) };
      sheet.getRange(row, 26).setValue(JSON.stringify(identity));
    }

    const doubt = events.filter(function (ev) { return ev.reasons.length; }).length;
    Logger.log("[S19] שורה " + row + " → " + S19_STATUS_DONE + " | אירועים: " + events.length + " | ספק: " + doubt);
    return { success: true, msg: "✅ שורה " + row + " — " + S19_STATUS_DONE + "\nאירועים: " + events.length +
      " | עבר בדיקות: " + (events.length - doubt) + " | ממתין ל-Claude: " + doubt };
  } catch (e) {
    Logger.log("[S19] שגיאה שורה " + row + ": " + e.message);
    return { success: false, msg: "❌ שגיאה בשורה " + row + ": " + e.message };
  } finally {
    lock.releaseLock();
  }
}

// פוליסה או חוברת תנאים — ולא מכתב על תביעה שמזכיר פוליסה
function _s19_isPolicyDoc(doc) {
  const text = doc.family + " " + doc.title;
  return /פוליס/.test(text) && !/תביע|החזר|החלט|דחי|ערעור|תשלום|קבלה/.test(text);
}

// ══════════════════════════════════════════════════════════════════
// הוראות החילוץ
// ══════════════════════════════════════════════════════════════════

function _s19_buildPrompt(doc, coverages) {
  const values = function (name) {
    return SHEETS_MAP[INSURANCE_EVENTS_SHEET_NAME].filter(function (c) { return c.name === name; })[0].values.split("|")
      .filter(function (v) { return v !== S19_CLOSED; }).join(" | ");
  };
  const codes = Object.keys(S19_DECISION_CODES).map(function (k) { return "  " + k + " = " + S19_DECISION_CODES[k]; }).join("\n");
  const cover = coverages.map(function (c) { return "  " + c.code + " = " + c.name + " (פוליסה " + c.policy + ", " + c.insurer + ")"; }).join("\n");

  return "אתה מחלץ אירועי ביטוח ממסמך ישראלי שמצורף לבקשה. כתוב רק מה שכתוב במסמך. אסור להשלים, לחשב או לנחש. " +
    "שדה שאין לו ערך במסמך — מחרוזת ריקה.\n\n" +
    "פרטי המסמך מהסיווג: כותרת: " + doc.title + " | מנפיק: " + doc.issuer + " | תאריך: " + doc.date + " | קטגוריה: " + doc.category +
    (doc.family ? " | סוג: " + doc.family : "") + "\n\n" +
    "מה נחשב אירוע:\n" +
    "- קבלה: קבלה או חשבונית על שירות רפואי (בדיקה, טיפול, ניתוח, התייעצות, תרופה, אשפוז). קבלה על דבר אחר — אינה אירוע. " +
    "רק כשהמסמך עצמו הוא קבלה של ספק השירות. טופס תביעה או מכתב של מבטח שמפרט קבלות — לא קבלה.\n" +
    "- הגשה: טופס או בקשה שהמבוטח הגיש למבטח, גם אם הוא מפרט בתוכו הוצאות וקבלות. טופס אחד = אירוע אחד.\n" +
    "- החלטה: מכתב של המבטח שמאשר, מאשר חלקית או דוחה.\n" +
    "- ערעור: פנייה חוזרת על החלטה.\n" +
    "- תשלום: הודעה על תשלום שבוצע. מכתב החלטה שמודיע גם שהכסף יועבר הוא אירוע אחד: החלטה.\n" +
    "אירוע נפרד לכל תביעה ולכל שירות שיש לו סכום משלו. רשימת תביעות — אירוע לכל שורה ברשימה.\n" +
    "פוליסה, תנאי ביטוח, פרסום או כרטיס ביקור — events ריק.\n\n" +
    "השדות לכל אירוע:\n" +
    "- event_date: קבלה — תאריך הקבלה; הגשה — תאריך החתימה; החלטה — תאריך המכתב; תשלום — תאריך התשלום. DD/MM/YYYY\n" +
    "- event_type: " + values("Event_Type") + "\n" +
    "- insured_name: המבוטח או המטופל — שם פרטי ואחריו שם משפחה, בעברית\n" +
    "- insured_id: מספר הזהות של המבוטח, אם כתוב. משמש להשוואה בלבד ולא נשמר\n" +
    "- issuer: המבטח; בקבלה — ספק השירות\n" +
    "- branch: " + values("Insurance_Branch") + " (קבלה רפואית: בריאות)\n" +
    "- claim_status: " + values("Claim_Status") + " (בקבלה — ריק)\n" +
    "- claim_number, policy_number, receipt_number: כפי שמודפסים. אסור לכתוב כאן מספר תעודת זהות, כרטיס אשראי או חשבון בנק\n" +
    "- amount_submitted: הסכום שנתבע, או הסכום ששולם בקבלה כולל מע\"מ. מספר בלבד\n" +
    "- amount_approved: הסכום שאושר או שולם. מספר בלבד\n" +
    "- summary: משפט אחד קצר בעברית: שם השירות הרפואי ומה קרה. שם השירות — מכל עמודי המסמך, גם מהנספח לחשבונית " +
    "(למשל \"אקו דופלר\", ולא \"פעולות\"). בקבלה — לציין אם כתוב \"השתתפות עצמית\" או מספר התחייבות\n" +
    "- decision_code: רק בהחלטה, מהרשימה:\n" + codes + "\n" +
    "- decision_reason: נימוק ההחלטה כפי שכתוב, בקצרה\n" +
    "- action_required: מה המבוטח נדרש לעשות; ריק אם אין דרישה\n" +
    "- deadline: מועד אחרון, רק אם כתוב תאריך מפורש. לא לחשב התיישנות\n" +
    "- service_date: התאריך שבו ניתן השירות הרפואי. DD/MM/YYYY\n" +
    "- service_code: קוד של השירות הרפואי כפי שמודפס (למשל 93307). לא מספר שובר, מסוף, תיק אשפוז, התחייבות או חשבונית\n" +
    "- coverage_code: הסעיף בפוליסה שלפיו המסמך אישר או דחה, רק אם הוא חד משמעי ומתוך הרשימה. אחרת ריק:\n" + (cover || "  (אין)") + "\n" +
    "- quote: ציטוט קצר מהמסמך שמוכיח את האירוע (עד 15 מילים)\n" +
    "אסור לכתוב בשום שדה פרטי כרטיס אשראי (גם לא 4 ספרות אחרונות, תוקף או שובר) או מספר בנק, סניף וחשבון.\n\n" +
    "החזר JSON בלבד: {\"events\":[{\"event_date\":\"\",\"event_type\":\"\",\"insured_name\":\"\",\"insured_id\":\"\",\"issuer\":\"\",\"branch\":\"\"," +
    "\"claim_status\":\"\",\"claim_number\":\"\",\"policy_number\":\"\",\"receipt_number\":\"\",\"amount_submitted\":\"\"," +
    "\"amount_approved\":\"\",\"summary\":\"\",\"decision_code\":\"\",\"decision_reason\":\"\",\"action_required\":\"\"," +
    "\"deadline\":\"\",\"service_date\":\"\",\"service_code\":\"\",\"coverage_code\":\"\",\"quote\":\"\"}]}";
}

// הכיסויים מ-כיסויי_פוליסה: קוד, שם, מבטח, מספר פוליסה. קריאה בלבד
function _s19_coverages(ss) {
  const name  = "כיסויי_פוליסה";
  const sheet = ss.getSheetByName(name);
  const first = SHEET_CONFIG[name].FIRST_DATA_ROW;
  if (!sheet || sheet.getLastRow() < first) return [];
  const col = function (c) { return _sheetColByName(name, c) - 1; };
  return sheet.getRange(first, 1, sheet.getLastRow() - first + 1, SHEETS_MAP[name].length).getValues().map(function (r) {
    return { code: String(r[col("Coverage_Code")]).trim(), name: String(r[col("Coverage_Name")]).trim(),
             insurer: String(r[col("Insurer")]).trim(), policy: String(r[col("Policy_Number")]).trim() };
  }).filter(function (c) { return c.code; });
}

// קוד כיסוי נשמר רק אם הוא קיים, ומספר הפוליסה במסמך זהה לזה של הכיסוי
function _s19_validCoverage(ev, coverages) {
  const hit = coverages.filter(function (c) { return c.code === ev.coverage && c.policy && c.policy === ev.policyNumber; })[0];
  return hit ? hit.code : "";
}

// ══════════════════════════════════════════════════════════════════
// ניקוי התשובה של Gemini — מחרוזות, תאריכים ומספרים
// ══════════════════════════════════════════════════════════════════

function _s19_cleanEvent(raw, doc) {
  const str  = function (k) { return raw[k] === undefined || raw[k] === null ? "" : String(raw[k]).trim(); };
  const num  = function (k) {
    const s = str(k).replace(/[^\d.]/g, "");
    return s && !isNaN(Number(s)) ? Number(s) : "";
  };
  // בטופס בכתב יד השנה נכתבת לפעמים בשתי ספרות (8.2.26)
  const date = function (k) {
    return str(k) ? _s09n_normalizeDate(str(k).replace(/^(\d{1,2})[.\/\-](\d{1,2})[.\/\-](\d{2})$/, "$1/$2/20$3")) : "";
  };
  const ev = {
    date: date("event_date") || doc.date, type: str("event_type"), insured: str("insured_name"), issuer: str("issuer") || doc.issuer,
    branch: str("branch"), status: str("claim_status"), claimNumber: str("claim_number"), policyNumber: str("policy_number"),
    receipt: str("receipt_number"), submitted: num("amount_submitted"), approved: num("amount_approved"), summary: str("summary"),
    decisionCode: str("decision_code").toUpperCase(), decisionReason: str("decision_reason"), action: str("action_required"),
    deadline: date("deadline"), serviceDate: date("service_date"), serviceCode: str("service_code"),
    coverage: str("coverage_code"), quote: str("quote")
  };
  // מספר הזהות של המבוטח נקרא לפעמים כמספר פוליסה, תביעה או קבלה — נמחק. קוד שירות: עד 6 תווים (CPT, קוד שיניים)
  const bare = function (v) { return String(v).replace(/\D/g, "").replace(/^0+/, ""); };
  const id   = bare(str("insured_id"));
  if (id) ["policyNumber", "claimNumber", "receipt"].forEach(function (f) { if (bare(ev[f]) === id) ev[f] = ""; });
  if (!/^[A-Za-z]?\d{3,5}[A-Za-z]?$/.test(ev.serviceCode)) ev.serviceCode = "";
  const name = _s19_insuredName(ev.insured);
  ev.readName   = name.exact ? "" : ev.insured; // נקרא אחרת מהשם הידוע — השורה תסומן לבדיקה
  ev.insured    = name.name;
  ev.isInsuranceDoc = doc.category === "ביטוחי";
  if (ev.type !== "החלטה") ev.decisionCode = "";
  ev.status = _s19_claimStatus(ev);
  return ev;
}

// פרטי תשלום לא נכתבים ביומן: בשדות הטקסט הם מוסתרים, ומספר שלא מופיע בטקסט שהוסתרו בו פרטים — נמחק
function _s19_hideFinancial(ev, t) {
  ["summary", "decisionReason", "action", "quote"].forEach(function (f) { ev[f] = _s06_maskFinancial(ev[f]).text; });
  if (t.body.indexOf(S06_MASK) === -1) return;
  ["claimNumber", "policyNumber", "receipt", "serviceCode"].forEach(function (f) {
    if (ev[f] && t.body.indexOf(ev[f]) === -1) ev[f] = "";
  });
}

// השם האחיד של המבוטח: אותן מילים בכל סדר — התאמה מלאה; טעות של אות אחת במילה (כתב יד) — מתוקן, exact=false.
// שם שאינו ברשימה נשאר כמו שנקרא
function _s19_insuredName(raw) {
  const words = String(raw || "").replace(/[^\u05D0-\u05EA\s]/g, " ").split(/\s+/).filter(String);
  const near  = function (a, b) { // מרחק של אות אחת לכל היותר, באותו אורך
    return a.length === b.length && a.split("").filter(function (ch, i) { return ch !== b[i]; }).length <= 1;
  };
  const match = function (test) {
    const hits = S19_INSURED.filter(function (full) {
      return full.split(" ").every(function (w) { return words.some(function (x) { return test(x, w); }); });
    });
    return hits.length === 1 ? hits[0] : "";
  };
  const same = match(function (a, b) { return a === b; });
  if (same) return { name: same, exact: true };
  const fuzzy = match(near);
  return { name: fuzzy || String(raw || "").trim(), exact: false };
}

// מצב התביעה: בקבלה — ריק; בהגשה — "הוגש"; בהחלטה עם שני סכומים — לפי היחס ביניהם
function _s19_claimStatus(ev) {
  if (ev.type === "קבלה")  return "";
  if (ev.type === "הגשה")  return "הוגש";
  if (ev.type === "ערעור") return "בערעור";
  if (ev.type === "תשלום") return "שולם";
  if (ev.submitted !== "" && ev.approved !== "") {
    return ev.approved === 0 ? "נדחה" : ev.approved < ev.submitted ? "אושר חלקית" : "אושר";
  }
  return ev.status;
}

// ══════════════════════════════════════════════════════════════════
// בדיקות האירוע — מחזיר רשימת סיבות לספק; ריקה = עבר
// ══════════════════════════════════════════════════════════════════

function _s19_checkEvent(ev, t) {
  const out    = [];
  const list   = function (name) {
    return SHEETS_MAP[INSURANCE_EVENTS_SHEET_NAME].filter(function (c) { return c.name === name; })[0].values.split("|");
  };
  const toTime = function (s) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
    if (!m) return null;
    const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
    return d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[1]) ? d.getTime() : null;
  };

  if (list("Event_Type").indexOf(ev.type) === -1)         out.push("סוג אירוע לא ברשימה: " + (ev.type || "ריק"));
  if (list("Insurance_Branch").indexOf(ev.branch) === -1) out.push("ענף לא ברשימה: " + (ev.branch || "ריק"));
  if (ev.type !== "קבלה" && list("Claim_Status").indexOf(ev.status) === -1) out.push("מצב תביעה לא ברשימה: " + (ev.status || "ריק"));
  if (ev.type === "החלטה" && !S19_DECISION_CODES[ev.decisionCode])          out.push("אין קוד החלטה תקין");
  if (!ev.summary) out.push("אין תקציר");
  if (ev.type === "קבלה" && ev.isInsuranceDoc) out.push("מסמך ביטוחי שנקרא כקבלה — ייתכן שזו הגשה");
  if (ev.readName !== "") out.push("שם המבוטח נקרא \"" + ev.readName + "\"");

  const when    = toTime(ev.date);
  const service = ev.serviceDate ? toTime(ev.serviceDate) : null;
  if (when === null)                                            out.push("תאריך אירוע לא תקין: " + (ev.date || "ריק"));
  else if (when > Date.now())                                   out.push("תאריך אירוע עתידי");
  if (ev.serviceDate && service === null)                       out.push("מועד שירות לא תקין: " + ev.serviceDate);
  if (when !== null && service !== null && service > when)      out.push("מועד השירות אחרי האירוע");
  if (ev.deadline && toTime(ev.deadline) === null)              out.push("מועד אחרון לא תקין: " + ev.deadline);

  if (ev.type === "קבלה" && ev.submitted === "")                out.push("קבלה בלי סכום");
  if (ev.submitted !== "" && ev.approved !== "" && ev.approved > ev.submitted) out.push("הסכום שאושר גבוה מהסכום שהוגש");

  // המספרים שנכתבו חייבים להופיע במסמך. בטופס בכתב יד הטקסט חלקי, ולכן השורה עוברת לבדיקה ולא נפסלת
  if (!t.textOk) {
    out.push("אין טקסט קריא להשוואת המספרים");
  } else {
    const text   = t.body.replace(/(\d),(?=\d{3})/g, "$1");
    const tokens = {};
    (text.match(/\d+(?:\.\d+)?/g) || []).forEach(function (n) { tokens[String(Number(n))] = true; tokens[n] = true; });
    const has = function (v) { return v === "" || v === 0 || tokens[String(v)] || tokens[String(Number(v))]; };
    [["סכום שהוגש", ev.submitted], ["סכום שאושר", ev.approved], ["מספר תביעה", ev.claimNumber], ["מספר קבלה", ev.receipt],
     ["מספר פוליסה", ev.policyNumber]].forEach(function (x) {
      const parts = typeof x[1] === "number" ? [x[1]] : (x[1].match(/\d+/g) || []);
      if (!parts.every(has)) out.push(x[0] + " לא נמצא בטקסט המסמך: " + x[1]);
    });
  }
  return out;
}

// ══════════════════════════════════════════════════════════════════
// המסמך הרפואי הקשור — מסמך רפואי אחד ויחיד בניהול_מיילים שתאריכו הוא מועד השירות. יותר מאחד — ריק
// ══════════════════════════════════════════════════════════════════

function _s19_medicalRef(ss, ev, tz) {
  if (!ev.serviceDate) return { fileId: "", title: "" };
  const sheet = ss.getSheetByName("ניהול_מיילים");
  const first = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const hits  = sheet.getRange(first, 1, sheet.getLastRow() - first + 1, 13).getValues().filter(function (r) {
    if (String(r[11]).trim() !== "רפואי" || !String(r[0]).trim()) return false;
    const d = r[10] instanceof Date ? Utilities.formatDate(r[10], tz, "dd/MM/yyyy") : String(r[10]).trim();
    return d === ev.serviceDate;
  });
  return hits.length === 1 ? { fileId: String(hits[0][0]).trim(), title: String(hits[0][8]).trim() } : { fileId: "", title: "" };
}

// ══════════════════════════════════════════════════════════════════
// כתיבה אחת של כל שורות המסמך לסוף היומן, לפי שמות העמודות
// ══════════════════════════════════════════════════════════════════

function _s19_writeEvents(journal, events, doc, tz) {
  const cols  = SHEETS_MAP[INSURANCE_EVENTS_SHEET_NAME];
  const first = Math.max(journal.getLastRow() + 1, SHEET_CONFIG[INSURANCE_EVENTS_SHEET_NAME].FIRST_DATA_ROW);
  const need  = first + events.length - 1 - journal.getMaxRows();
  if (need > 0) journal.insertRowsAfter(journal.getMaxRows(), need);

  // תאריך תקין נכתב כתאריך לפי אזור הזמן של הגליון; אחר — כטקסט, והשורה כבר מסומנת לבדיקה
  const day  = function (s) { return /^\d{2}\/\d{2}\/\d{4}$/.test(s) ? Utilities.parseDate(s, tz, "dd/MM/yyyy") : s; };
  const safe = function (v) { return /^[=+]/.test(v) ? "'" + v : v; };
  const rows = events.map(function (ev) {
    const v = {
      Event_Date: day(ev.date), Event_Type: ev.type, Insured_Name: safe(ev.insured), Issuer: safe(ev.issuer),
      Insurance_Branch: ev.branch, Claim_Status: ev.status, Claim_Number: ev.claimNumber, Amount_Submitted: ev.submitted,
      Amount_Approved: ev.approved, Summary: safe(ev.summary), Decision_Code: ev.decisionCode, Decision_Reason: safe(ev.decisionReason),
      Action_Required: safe(ev.action), Deadline: day(ev.deadline), Service_Date: day(ev.serviceDate), Service_Code: ev.serviceCode,
      Receipt_Number: ev.receipt, Policy_Number: ev.policyNumber, Coverage_Code: ev.coverage, Medical_Event_Ref: ev.medicalRef,
      S_Row: doc.row, Validation_Status: ev.reasons.length ? S19_DOUBT + ": " + ev.reasons.join("; ") : S19_PASSED,
      Extraction_Status: "", Duplicate_Flag: "", Duplicate_Target_Ref: "", File_ID: doc.fileId, Source_Citation: safe(ev.quote)
    };
    return cols.map(function (c) {
      if (v[c.name] === undefined) throw new Error("חסר ערך לעמודה " + c.name);
      return v[c.name];
    });
  });
  journal.getRange(first, 1, rows.length, cols.length).setValues(rows);
}