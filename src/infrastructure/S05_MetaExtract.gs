/**
 * MedicalPilot — S05_MetaExtract.gs
 * @version 2.7.0 | @updated 20/12/2026 21:15 | @service S05
 * @git https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S05_MetaExtract.gs
 * @description חילוץ מטא-דאטה מקבצי Drive — סוג, גודל וסטטוס pipeline.
 *              [Task #293] שער מ1 — לוגו וקריאוּת (_s05_gateDecision): סוג קובץ, גודל, קריאוּת (קיים, לא ריק, לא
 *              פגום; הצפנת PDF — הערה בלבד), גדול מ-15MB, לוגו (ודאי / בספק; GIF = ודאי), כפול מדויק לפי טביעה.
 *              פונקציה טהורה במצב בדיקה — לא כותבת לגליון ולא מחוברת לזרימה (חיבור — שלב ד).
 * @impacts כותב לעמודות M(13), O(15), P(16), S(19), T(20).
 *          דולג על שורות שכבר הומרו ויש להן TXT_URL (עמודה X).
 *          [v2.6.0] כותב רק לשורות שעדיין בשלב של S05 (M ריק / "ממתין להמרה ל-TXT" /
 *          "לא נתמך") — כל סטטוס מתקדם יותר נשאר כמו שהוא (S05_OWN_STATUSES).
 *          [v2.5.0] אינו כותב יותר לעמודה R (Duplicate_Flag) — ראה @changes.
 *          תלויות: Drive API, גליון ניהול_מיילים, COLUMN_MAP.gs.
 *          מופעל מהתפריט — אינו חלק מזרימת עיבוד אוטומטי.
 *          [Task #293] שער מ1: קריאה בלבד — Drive API (md5Checksum, imageMediaMetadata) ותוכן ה-PDF.
 * @callers Menu_PROD.gs, Menu_LAB.gs
 *          שער מ1 — QA_Tests.gs (qa293N) בלבד, עד שלב ד; _s05_systemType — גם S06 (מתאם הקלט)
 * @functions extractMetaData, extractMetaData_LAB, clearMetaData_LAB
 *            S05_OWN_STATUSES (קבוע)
 *            S05_GATE (קבוע), _s05_systemType, _s05_bytesToLatin, _s05_gateDecision
 * @changes [v2.7.0] Task #293 — שער מ1: לוגו, קריאוּת וכפול מדויק לפי טביעה (מצב בדיקה, לא מחובר לזרימה)
 */
// [Task #233] הסטטוסים שבתחום של S05 בלבד — S05 כותב לעמודה M רק אם הערך הנוכחי ביניהם
const S05_OWN_STATUSES = ["", "ממתין להמרה ל-TXT", "לא נתמך"];

function extractMetaData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ניהול_מיילים");
  if (!sheet) return;

  const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const lastRow = sheet.getLastRow();
  if (lastRow < firstRow) return;

  const allData = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, 26).getValues();
  let processed = 0;
  let skipped = 0;
  let errors = 0;

  for (let i = 0; i < allData.length; i++) {
    const rowNum = i + firstRow;
    const fileId = allData[i][0];
    if (!fileId) continue;

    try {
      const currentM = (allData[i][12] || "").toString().trim();
      const linkX    = (allData[i][23] || "").toString().trim();

      // [Task #233] S05 נוגע רק בשורות שעדיין בשלב שלו (ריק / ממתין להמרה / לא נתמך).
      // כל סטטוס אחר ("הומר ל-TXT", "עבר סיווג", "מאושר", "חולץ ליומן אירועים רפואי",
      // "מאושר למחיקה" וכו') — דילוג, כדי לא לדרוס שלב מתקדם יותר בשרשרת.
      if (S05_OWN_STATUSES.indexOf(currentM) === -1) {
        skipped++;
        continue;
      }

      const file     = DriveApp.getFileById(fileId);
      const mimeType = file.getMimeType();
      const sizeKB   = Math.round(file.getSize() / 1024);
      const sizeFormatted = sizeKB + " KB";

      let systemType = "לא נתמך";
      const mime = mimeType.toLowerCase();

      if (mime === "application/pdf") {
        systemType = "SYSTEM_PDF";
      } else if (mime === "image/jpeg" || mime === "image/png" || mime.includes("image/")) {
        systemType = "SYSTEM_IMG";
      } else if (mime === "application/vnd.google-apps.document") {
        systemType = "SYSTEM_GDOC";
      } else if (
        mime === "application/vnd.google-apps.spreadsheet" ||
        mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        mime === "application/vnd.ms-excel"
      ) {
        systemType = "SYSTEM_SHEET";
      } else if (
        mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        mime === "application/msword"
      ) {
        systemType = "SYSTEM_DOCX";
      } else if (mime === "text/plain" || mime === "text/csv" || mime.includes("text/")) {
        systemType = "SYSTEM_TXT";
      }

      let statusM = "";
      if (linkX !== "") {
        statusM = "הומר ל-TXT";
      } else if (systemType === "לא נתמך") {
        statusM = "לא נתמך";
      } else {
        statusM = "ממתין להמרה ל-TXT";
      }

      sheet.getRange(rowNum, 15).setValue(systemType);
      sheet.getRange(rowNum, 16).setValue(sizeFormatted);
      sheet.getRange(rowNum, 13).setValue(statusM);
      sheet.getRange(rowNum, 19).clearContent();
      sheet.getRange(rowNum, 20).clearContent();
      processed++;

    } catch (e) {
      sheet.getRange(rowNum, 19).setValue("ACCESS");
      sheet.getRange(rowNum, 20).setValue("שגיאת גישה: " + e.message.substring(0, 80));
      errors++;
    }
  }

  sheet.getRange(2, 13).activate();
  ss.toast(
    "עובדו: " + processed + " | דולגו: " + skipped + " | שגיאות: " + errors,
    "S05 MetaExtract v2.5", 5
  );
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