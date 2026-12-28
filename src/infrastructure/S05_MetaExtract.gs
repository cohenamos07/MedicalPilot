/**
 * MedicalPilot — S05_MetaExtract.gs
 * @version 2.9.0 | @updated 28/12/2026 21:05 | @service S05
 * @git https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S05_MetaExtract.gs
 * @description שער מ1 של ניהול_מיילים (extractMetaData) — לכל שורה חדשה: סוג, גודל, החלטת השער וסטטוס pipeline.
 *              שער מ1 — לוגו וקריאוּת (_s05_gateDecision): סוג קובץ, גודל, קריאוּת (קיים, לא ריק, לא
 *              פגום; הצפנת PDF — הערה בלבד), גדול מ-15MB, לוגו (ודאי / בספק; GIF = ודאי), כפול מדויק לפי טביעה.
 *              _s05_planRow הופכת את ההחלטה לתוכנית כתיבה, _s05_applyPlan כותבת. לוגו ודאי — הקובץ לאשפה והשורה
 *              נשארת כיומן מחיקות; כפול מדויק — מסומן למחיקה מבוקרת ב-S08, לא נמחק כאן.
 *              ליבה בלי חלונות (_s05_run) — עצירה לפני מגבלת הזמן ושמירה אחרי כל שורה; הרצה חוזרת ממשיכה.
 *              מתאימה גם להרצה מתוזמנת (onlyNew — רק שורות שעוד לא נבדקו). extractMetaData מוסיפה הודעת סיום.
 * @impacts כותב לעמודות M(13), O(15), P(16), S(19), T(20); בלוגו / כפול מדויק גם R(18) ו-AA(27).
 *          דולג על שורות שכבר הומרו ויש להן TXT_URL (עמודה X).
 *          [v2.6.0] כותב רק לשורות שעדיין בשלב של S05 (M ריק / "ממתין להמרה ל-TXT" /
 *          "לא נתמך") — כל סטטוס מתקדם יותר נשאר כמו שהוא (S05_OWN_STATUSES).
 *          תלויות: Drive API, גליון ניהול_מיילים, COLUMN_MAP.gs.
 *          מופעל מהאייקון — אינו חלק מזרימת עיבוד אוטומטי.
 *          קריאה: Drive API (md5Checksum, imageMediaMetadata) ותוכן ה-PDF.
 * @callers runS05Icon (ViewEngine.gs, אייקון "S05 לוגו וקריאות" בעמודה E בניהול_מיילים)
 *          _s05_systemType — גם S06 (מתאם הקלט); _s05_bytesToLatin — גם S10 (שער י4)
 * @functions _s05_run, extractMetaData, extractMetaData_LAB, clearMetaData_LAB
 *            S05_OWN_STATUSES, S05_MAX_MS (קבועים)
 *            S05_GATE (קבוע), _s05_systemType, _s05_bytesToLatin, _s05_gateDecision,
 *            _s05_knownHashes, _s05_md5, _s05_planRow, _s05_applyPlan
 * @changes [v2.9.0] Task #293 — עצירת זמן, שמירה אחרי כל שורה, ליבה בלי חלונות
 */
// [Task #233] הסטטוסים שבתחום של S05 בלבד — S05 כותב לעמודה M רק אם הערך הנוכחי ביניהם
const S05_OWN_STATUSES = ["", "ממתין להמרה ל-TXT", "לא נתמך"];

// [Task #293] עצירה לפני מגבלת הזמן של גוגל. שורה שהתחילה — מסתיימת; הרצה חוזרת ממשיכה מהשורה הבאה
const S05_MAX_MS = 240000;

// [Task #293 — שלב ד] שער מ1 בייצור: לכל שורה בשלב של S05 (S05_OWN_STATUSES) — החלטת השער
// (_s05_gateDecision) → תוכנית כתיבה (_s05_planRow) → כתיבה. לוגו ודאי — הקובץ לאשפה, השורה נשארת
// כיומן מחיקות; כפול מדויק — מסומן למחיקה מבוקרת ב-S08 (R "מאושר למחיקה"), לא נמחק כאן.
// ליבה בלי הודעות מסך. onlyNew=true — רק שורות עם M ריק (הרצה מתוזמנת: בלי בדיקה חוזרת של "לא נתמך"
// ושל שורות שכבר ממתינות להמרה). מחזיר { total, processed, errors, remaining, counts }
function _s05_run(onlyNew) {
  const t0    = Date.now();
  const out   = { total: 0, processed: 0, errors: 0, remaining: 0, counts: {} };
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ניהול_מיילים");
  if (!sheet) throw new Error("גליון ניהול_מיילים לא נמצא");

  const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const lastRow = sheet.getLastRow();
  if (lastRow < firstRow) return out;

  const allData = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, 27).getValues();
  const candidates = [];
  for (let i = 0; i < allData.length; i++) {
    const fileId   = (allData[i][0] || "").toString().trim();
    const currentM = (allData[i][12] || "").toString().trim();
    // [Task #233] S05 נוגע רק בשורות שעדיין בשלב שלו — כל סטטוס מתקדם יותר נשאר כמו שהוא
    if (fileId && (onlyNew ? currentM === "" : S05_OWN_STATUSES.indexOf(currentM) !== -1)) candidates.push(i);
  }
  out.total = candidates.length;
  if (candidates.length === 0) return out;

  const known = _s05_knownHashes(allData, candidates);

  for (let k = 0; k < candidates.length; k++) {
    // לפחות שורה אחת בכל הרצה, גם אם חישוב הטביעות היה ארוך
    if (k > 0 && Date.now() - t0 > S05_MAX_MS) break;
    const i      = candidates[k];
    const rowNum = i + firstRow;
    const fileId = (allData[i][0] || "").toString().trim();
    try {
      const gate = _s05_gateDecision(fileId, known.logo, known.file);
      const plan = _s05_planRow(gate, (allData[i][23] || "").toString().trim(), allData, firstRow);
      _s05_applyPlan(sheet, rowNum, plan);
      if (gate.md5 && plan.m !== "לוגו — נמחק" && plan.m !== "כפול מדויק" && !known.file[gate.md5]) {
        known.file[gate.md5] = { row: rowNum, fileId: fileId };
      }
      out.counts[plan.m] = (out.counts[plan.m] || 0) + 1;
      out.processed++;
    } catch (e) {
      sheet.getRange(rowNum, 19).setValue("ACCESS");
      sheet.getRange(rowNum, 20).setValue("שגיאת גישה: " + e.message.substring(0, 80));
      out.errors++;
    }
    SpreadsheetApp.flush(); // נשמר מיד — כדי שלוגו שהועבר לאשפה לא יישאר עם שורה לא מעודכנת
  }

  out.remaining = out.total - out.processed - out.errors;
  Logger.log("[S05] שער מ1 — " + JSON.stringify(out) + " | " + Math.round((Date.now() - t0) / 1000) + " שניות");
  return out;
}

// הפעלה מהאייקון — הליבה + הודעת סיום
function extractMetaData() {
  const ss  = SpreadsheetApp.getActiveSpreadsheet();
  const res = _s05_run(false);
  if (res.total === 0) {
    ss.toast("אין שורות בשלב של S05 (M ריק / ממתין להמרה ל-TXT / לא נתמך)", "S05 — שער מ1", 5);
    return;
  }
  ss.getSheetByName("ניהול_מיילים").getRange(2, 13).activate();
  const summary = Object.keys(res.counts).map(function (k) { return k + ": " + res.counts[k]; }).join(" | ");
  ss.toast("עובדו: " + res.processed + " | שגיאות: " + res.errors + (summary ? " | " + summary : "") +
           (res.remaining ? " | ⏸ נעצר, נשארו " + res.remaining + " — להריץ שוב" : ""), "S05 — שער מ1", 8);
}

// טביעות ידועות לשער מ1: לוגואים שכבר נמחקו (מעמודה T — "md5:...") וקבצים שכבר בגליון (כל שורה שאינה
// מועמדת, אינה לוגו ואינה כפול מדויק). מחושב מחדש בכל הרצה — בלי עמודה נוספת (החלטת עמוס 21/12).
function _s05_knownHashes(allData, candidates) {
  const out = { logo: {}, file: {} };
  const isCandidate = {};
  candidates.forEach(function (i) { isCandidate[i] = true; });
  for (let i = 0; i < allData.length; i++) {
    const fileId = (allData[i][0] || "").toString().trim();
    const m      = (allData[i][12] || "").toString().trim();
    if (m === "לוגו — נמחק") {
      const h = (allData[i][19] || "").toString().match(/md5:([0-9a-f]{32})/);
      if (h) out.logo[h[1]] = true;
      continue;
    }
    if (!fileId || isCandidate[i] || m === "כפול מדויק") continue;
    const md5 = _s05_md5(fileId);
    if (md5 && !out.file[md5]) out.file[md5] = { row: i + SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW, fileId: fileId };
  }
  return out;
}

function _s05_md5(fileId) {
  try {
    return Drive.Files.get(fileId).md5Checksum || "";
  } catch (e) {
    return "";
  }
}

// תוכנית כתיבה לשורה לפי החלטת השער ומודל הסטטוסים (21/12/2026) — פונקציה טהורה, לא כותבת.
// מחזיר { m, o, p, r, s, t, aa, trash } — undefined = לא לגעת בעמודה; "" = לנקות.
function _s05_planRow(gate, linkX, allData, firstRow) {
  const plan = { m: "", o: gate.fileType || "", p: gate.sizeFormatted || "", r: undefined, s: "", t: "", aa: undefined, trash: false };
  const reasons = gate.reasons.join(" | ");
  switch (gate.verdict) {
    case "תקין":
      plan.m = linkX ? "הומר ל-TXT" : "ממתין להמרה ל-TXT";
      plan.t = reasons;  // הערות בלבד (גדול מ-15MB, הצפנת הרשאות)
      break;
    case "לא קריא":
      if (gate.fileType === "לא נתמך") {
        plan.m = "לא נתמך";
        plan.s = "UNSUPPORTED";
      } else {
        plan.m = "ממתין ל-Claude";
        plan.s = "UNREADABLE";
      }
      plan.t = reasons;
      break;
    case "לוגו ודאי":
      plan.m = "לוגו — נמחק";
      plan.r = "לוגו מאושר";
      plan.s = "LOGO";
      plan.t = reasons + (gate.md5 ? " | md5:" + gate.md5 : "");
      plan.trash = true;
      break;
    case "לוגו בספק":
      plan.m = "ממתין ל-Claude";
      plan.r = "חשוד כלוגו";
      plan.t = reasons;
      break;
    case "כפול מדויק": {
      const src = allData[gate.duplicateOf - firstRow] || [];
      plan.m  = "כפול מדויק";
      plan.r  = "מאושר למחיקה — כפול מדויק של שורה " + gate.duplicateOf;
      plan.aa = (src[0] || "").toString().trim();  // AA = File_ID של שורת המקור (המוסכמה של S08)
      plan.t  = reasons;
      break;
    }
    default:
      plan.m = "ממתין ל-Claude";
      plan.t = "החלטת שער לא מוכרת: " + gate.verdict + (reasons ? " | " + reasons : "");
  }
  return plan;
}

function _s05_applyPlan(sheet, rowNum, plan) {
  if (plan.trash) {
    const fileId = (sheet.getRange(rowNum, 1).getValue() || "").toString().trim();
    DriveApp.getFileById(fileId).setTrashed(true);
  }
  sheet.getRange(rowNum, 15).setValue(plan.o);
  sheet.getRange(rowNum, 16).setValue(plan.p);
  sheet.getRange(rowNum, 13).setValue(plan.m);
  if (plan.r !== undefined) sheet.getRange(rowNum, 18).setValue(plan.r);
  sheet.getRange(rowNum, 19).setValue(plan.s);
  sheet.getRange(rowNum, 20).setValue(plan.t);
  if (plan.aa !== undefined) sheet.getRange(rowNum, 27).setValue(plan.aa);
}

function extractMetaData_LAB() {
  Logger.log("--- תחילת ריצת LAB: MetaExtract v2.4 ---");
  extractMetaData();
  Logger.log("--- סיום ---");
}

function clearMetaData_LAB() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ניהול_מיילים");
  if (!sheet) return;
  const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const lastRow = sheet.getLastRow();
  if (lastRow < firstRow) return;
  sheet.getRange(firstRow, 13, lastRow - firstRow + 1).clearContent();
  sheet.getRange(firstRow, 15, lastRow - firstRow + 1).clearContent();
  sheet.getRange(firstRow, 16, lastRow - firstRow + 1).clearContent();
  sheet.getRange(firstRow, 18, lastRow - firstRow + 1).clearContent();
  sheet.getRange(firstRow, 19, lastRow - firstRow + 1).clearContent();
  sheet.getRange(firstRow, 20, lastRow - firstRow + 1).clearContent();
  ss.toast("עמודות המטא-דאטה נוקו", "איפוס LAB", 5);
}

// ══════════════════════════════════════════════════════════════════
// [Task #293] שער מ1 — החלטת השער לקובץ בודד (לוגו וקריאוּת). פונקציה טהורה: לא כותבת לגליון ולא
// לדרייב, ואינה מחוברת לזרימה הקיימת של S05 (extractMetaData ללא שינוי). חיבור לייצור — שלב ד.
// סימני לוגו נבדקים רק בקובץ תמונה (PDF / Word / גליון לעולם אינם לוגו). שני סימנים = לוגו ודאי;
// סימן אחד = לוגו בספק. ספים לפי מדידה א2 (19/12/2026): כל הלוגואים בתיקיות הקליטה עד 5KB חוץ מ-GIF;
// מסמך מצולם — מאות KB.
// knownLogoHashes — אובייקט { md5: true } של טביעות לוגו שכבר נמחקו (בייצור: מעמודה T של שורות הלוגו).
// ══════════════════════════════════════════════════════════════════
const S05_GATE = {
  LOGO_MAX_BYTES:  10 * 1024,
  DOUBT_MAX_BYTES: 50 * 1024,
  AI_MAX_BYTES:    15 * 1024 * 1024,
  MIN_SIDE_PX:     300,
  PDF_SCAN_BYTES:  65536,
  NAME_RE:         /^(image\d{3}|logo|signature|outlook|[0-9a-f]{8}-[0-9a-f]{4}-)/i
};

function _s05_systemType(mime) {
  const m = (mime || "").toLowerCase();
  if (m === "application/pdf") return "SYSTEM_PDF";
  if (m.indexOf("image/") === 0) return "SYSTEM_IMG";
  if (m === "application/vnd.google-apps.document") return "SYSTEM_GDOC";
  if (m === "application/vnd.google-apps.spreadsheet" ||
      m === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      m === "application/vnd.ms-excel") return "SYSTEM_SHEET";
  if (m === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      m === "application/msword") return "SYSTEM_DOCX";
  if (m.indexOf("text/") === 0) return "SYSTEM_TXT";
  return "לא נתמך";
}

// בתים (מספרים עם סימן) → מחרוזת לטינית, לחיפוש סימנים במבנה ה-PDF
function _s05_bytesToLatin(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    s += String.fromCharCode.apply(null, bytes.slice(i, i + 8192).map(function (b) { return b & 255; }));
  }
  return s;
}

function _s05_gateDecision(fileId, knownLogoHashes, knownFileHashes) {
  // knownFileHashes — אובייקט { md5: { row, fileId } } של קבצים שכבר קיימים בגליון. טביעה זהה = אותו קובץ
  // בדיוק (בייט אחר בייט) → "כפול מדויק" בלי קריאת בינה מלאכותית (אומת 19/12: 6=26, 7=25, 13=18, 48=56).
  // הצפנת PDF — הערה בלבד (הצפנת הרשאות; קריאוּת אמיתית נבדקת בהמרה). GIF — לוגו ודאי לבדו.
  const res = {
    fileId: fileId || "", name: "", mime: "", fileType: "", sizeBytes: 0, sizeFormatted: "",
    md5: "", width: "", height: "", tooLarge: false, duplicateOf: "", verdict: "תקין", reasons: []
  };
  let file;
  try {
    if (!fileId) throw new Error("אין File_ID");
    file = DriveApp.getFileById(fileId);
  } catch (e) {
    res.verdict = "לא קריא";
    res.reasons.push("הקובץ לא נגיש בדרייב: " + e.message);
    return res;
  }

  res.name          = file.getName();
  res.mime          = file.getMimeType();
  res.fileType      = _s05_systemType(res.mime);
  res.sizeBytes     = file.getSize();
  res.sizeFormatted = Math.round(res.sizeBytes / 1024) + " KB";
  const isGoogle    = res.mime.indexOf("application/vnd.google-apps.") === 0;

  if (file.isTrashed()) {
    res.verdict = "לא קריא";
    res.reasons.push("הקובץ באשפה");
    return res;
  }
  if (res.fileType === "לא נתמך") {
    res.verdict = "לא קריא";
    res.reasons.push("סוג קובץ לא נתמך: " + res.mime);
    return res;
  }
  if (!isGoogle && res.sizeBytes === 0) {
    res.verdict = "לא קריא";
    res.reasons.push("קובץ ריק (0 בתים)");
    return res;
  }
  if (!isGoogle && res.sizeBytes > S05_GATE.AI_MAX_BYTES) {
    res.tooLarge = true;
    res.reasons.push("גדול מ-15MB — יישלח טקסט במקום הקובץ");
  }

  try {
    const meta = Drive.Files.get(fileId);
    res.md5 = meta.md5Checksum || "";
    if (meta.imageMediaMetadata) {
      res.width  = meta.imageMediaMetadata.width  || "";
      res.height = meta.imageMediaMetadata.height || "";
    }
  } catch (e) {
    res.reasons.push("נתוני קובץ מורחבים לא זמינים: " + e.message);
  }

  // קריאוּת PDF — חתימת התחלה תקינה, וסימן הצפנה בתחילת הקובץ או בסופו
  if (res.fileType === "SYSTEM_PDF") {
    try {
      const bytes = file.getBlob().getBytes();
      const head  = _s05_bytesToLatin(bytes.slice(0, 5));
      if (head.indexOf("%PDF") !== 0) {
        res.verdict = "לא קריא";
        res.reasons.push("PDF פגום — אין חתימת %PDF בתחילת הקובץ");
        return res;
      }
      const n    = S05_GATE.PDF_SCAN_BYTES;
      const scan = _s05_bytesToLatin(bytes.slice(0, n)) + _s05_bytesToLatin(bytes.slice(Math.max(0, bytes.length - n)));
      if (scan.indexOf("/Encrypt") !== -1) res.reasons.push("הערה: PDF עם הצפנת הרשאות (/Encrypt)");
    } catch (e) {
      res.verdict = "לא קריא";
      res.reasons.push("קריאת תוכן ה-PDF נכשלה: " + e.message);
      return res;
    }
  }

  // סימני לוגו — רק בקובץ תמונה
  if (res.fileType === "SYSTEM_IMG") {
    const signals = [];
    if (res.sizeBytes <= S05_GATE.LOGO_MAX_BYTES) signals.push("גודל עד 10KB");
    else if (res.sizeBytes <= S05_GATE.DOUBT_MAX_BYTES) signals.push("גודל 10-50KB");
    if (res.mime === "image/gif") signals.push("קובץ GIF");
    if (res.width && res.height && Math.min(res.width, res.height) < S05_GATE.MIN_SIDE_PX) {
      signals.push("ממדים קטנים (" + res.width + "×" + res.height + ")");
    }
    if (S05_GATE.NAME_RE.test(res.name)) signals.push("שם בתבנית לוגו");
    if (res.md5 && knownLogoHashes && knownLogoHashes[res.md5]) signals.push("טביעה של לוגו שכבר נמחק");

    if (signals.length >= 2 || res.mime === "image/gif") res.verdict = "לוגו ודאי";
    else if (signals.length === 1 && res.verdict === "תקין") res.verdict = "לוגו בספק";
    signals.forEach(function (s) { res.reasons.push(s); });
  }

  // כפול מדויק — טביעה זהה לקובץ אחר שכבר בגליון (רק אם הקובץ לא סווג כלוגו)
  const twin = res.md5 && knownFileHashes ? knownFileHashes[res.md5] : null;
  if (twin && twin.fileId !== res.fileId && res.verdict !== "לוגו ודאי") {
    res.duplicateOf = twin.row;
    res.verdict = "כפול מדויק";
    res.reasons.push("טביעה זהה לשורה " + twin.row + " — אותו קובץ בדיוק");
  }
  return res;
}