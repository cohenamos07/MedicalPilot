/**
 * MedicalPilot — S09_ExtractMedical.gs
 * @file    S09_ExtractMedical.gs
 * @version 2.6.0 | @updated 02/01/2027 20:45 | @service S09
 * @git https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S09_ExtractMedical.gs
 * @description חילוץ אירועים רפואיים ממסמך מאושר ליומן_אירועים_רפואי — שורה לכל נושא / ממצא נבדל, כולל
 *          Routing_Category מתוך Enum סגור של 7 ערכים. הפענוח לגליונות היעד — ב-S13, לא כאן.
 *          מסלול חדש (_s09n_*, מסמך שעבר את שערי S05-S08): הזהות מעמודה Z ← קריאת חילוץ אחת ל-Gemini (המסמך
 *          המקורי PDF / תמונה עד 15MB, אחרת טקסט המתאם של S06) ← קריאת השלמה (המסמך + השורות
 *          שכבר חולצו, מוחזר רק מה שחסר; חסר הרבה — קריאה נוספת לכל נושא ב-S09N_COMPLETE_TOPICS) ← שערי היומן של S10 (י1, י2, י4) ← כתיבה ליומן בסטטוס
 *          "עבר בדיקות" או "ממתין ל-Claude: סיבות". מסמך שחולץ בלי השלמה, ועוד לא עבר ל-S13 — מושלם באותו
 *          אייקון; השורות הקיימות לא משתנות, רק מתווספות שורות חסרות.
 *          מסלול ישן (_s09_*): שורה "מאושר" בלי תעודת זהות של השערים — שורה בודדת בלבד; האצווה הישנה — קוד מת.
 *          מסמך ביטוחי או חשבונאי שסווג (_s19_isClaimRow) — שורה בודדת מועברת ל-S19_Insurance.gs; לא באצווה.
 *          דוגמאות למידה (few-shot) מגליון דוגמאות_למידה_S10, מקובצות לפי Source_File_ID. נחלצים גם מחלות
 *          רקע (Event_Type="מחלת רקע") והיסטוריה ורקע — היסטוריה משפחתית (קרובי דם בלבד), אורח חיים, חיסון,
 *          מכשור ושתלים — כשורת "מצב רפואי" נפרדת לכל נושא (בסיס ל-A9 ב-S13); רק מידע על המטופל עצמו.
 * @impacts תנאי סף בשורה של ניהול_מיילים: עמודה M = S09_STATUS_TRIGGER ותעודת זהות ב-Z (מסלול חדש); במסלול
 *          הישן — עמודה L בקטגוריה רפואית (S09_CATEGORIES) ועמודה X (TXT_URL) לא ריקה.
 *          קריאה: ניהול_מיילים A-AA; יומן_אירועים_רפואי A-M (השלמה); דוגמאות_למידה_S10; Drive — המסמך המקורי
 *          לפי File_ID (עמודה A).
 *          כתיבה: יומן_אירועים_רפואי — שורות חדשות בלבד; ניהול_מיילים — עמודות M, S, T (סטטוס, קוד ופירוט
 *          שגיאה / חוסרים) ו-Z (שדה extract בתעודת הזהות: טוקנים, מספר שורות, complete, byTopic).
 *          תלויות: GEMINI_API_KEY (S09_GEMINI_MODEL), Drive API, COLUMN_MAP.gs, S06 / S07 (טקסט המתאם),
 *          S08_Validate.gs (_s08_gateIdentity, _s08_eventCounts), S10_Validate.gs (_s10_jgate*),
 *          S19_Insurance.gs (_s19_isClaimRow, _s19_processRow).
 * @callers runS09ViewIcon (ViewEngine.gs — אייקון "S09 חילוץ ליומן" בעמודה Q בניהול_מיילים; שורות 1-4 = אצווה)
 * @functions runS09 | _s09_processSingleRow | _s09_processBatch | _s09_checkRow |
 *          _s09_processRow | _s09_fetchFewShotExamples | _s09_buildFewShotBlock |
 *          _s09_fetchTxtContent | _s09_fetchOriginalPart | _s09_callGemini |
 *          _s09_normalizeDate | _s09_writeToSheets | _s09_writeError | _s09n_isNewPath | _s09n_processRow |
 *          _s09n_buildJournal | _s09n_textContext | _s09n_journalRows | _s09n_completeEvents | _s09n_isCovered |
 *          _s09n_completionRows | _s09n_completeRow | _s09n_writeJournal | _s09n_processBatch | _s09n_buildPrompt |
 *          _s09n_buildEventsPrompt | _s09n_buildCompletionBlock | _s09n_buildCodedPrompt | _s09n_extractEvents |
 *          _s09n_callGemini | _s09n_cleanIdentity | _s09n_normalizeDate | _s09n_writeIdentity |
 *          _s09n_findDuplicate | _s09n_dupNumbers | _s09n_checkEvent | _s09n_writeEvents
 * @changes [v2.6.0] Task #197 — מסמך תביעה או קבלה מועבר למסלול הביטוח (S19)
 */
// ══════════════════════════════════════════════════════════════════
// קבועים
// ══════════════════════════════════════════════════════════════════

const S09_SOURCE_SHEET    = "ניהול_מיילים";
const S09_LEARNING_SHEET  = "דוגמאות_למידה_S10"; // [v2.0.0 — Task 185] גליון חדש, סכימה שטוחה
const S09_CATEGORIES      = ["רפואי", "מסמך רפואי"];
const S09_STATUS_TRIGGER = "מאושר";
const S09_GEMINI_MODEL    = "gemini-2.5-flash";
const S09_MAX_EXAMPLES    = 5;
let _s09_lastFailReason = ""; // [v1.4.0 — Task 180] קוד סיבת כשל אחרון מ-_s09_callGemini, ללוג ייעודי

// [v2.0.0 — Task 185] S09 כותב כעת רק ליומן_אירועים_רפואי — 5 היעדים
// האחרים (תרופות_קבועות/יומן_מצב_רפואי/בדיקות_דם/בדיקות_גנטיות/
// הנחיות_רפואיות_ומשימות) עוברים ל-S13 (חילוץ עמוק, אחרי אימות S10/S12).
const S09_TARGET_SHEETS  = {
  events: "יומן_אירועים_רפואי"
};

// ══════════════════════════════════════════════════════════════════
// נקודת כניסה — מנגנון דואלי
// ══════════════════════════════════════════════════════════════════

function runS09() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(S09_SOURCE_SHEET);

  if (!sheet) {
    SpreadsheetApp.getUi().alert("❌ גליון '" + S09_SOURCE_SHEET + "' לא נמצא.");
    return;
  }

  const activeRow = sheet.getActiveCell().getRow();

  // [Task #293 רכיבים 4-5] שורות 1-4 (כותרת) = אצווה של המסלול החדש; האצווה הישנה (_s09_processBatch) — קוד מת
  if (activeRow >= SHEET_CONFIG[S09_SOURCE_SHEET].FIRST_DATA_ROW) {
    _s09_processSingleRow(ss, sheet, activeRow);
  } else {
    _s09n_processBatch(ss, sheet);
  }
}

// ══════════════════════════════════════════════════════════════════
// עיבוד שורה אחת
// ══════════════════════════════════════════════════════════════════

function _s09_processSingleRow(ss, sheet, row) {
  // [Task #197] מסמך ביטוחי או חשבונאי שכבר סווג → יומן_אירועים_ביטוחי (S19_Insurance.gs)
  if (_s19_isClaimRow(sheet, row)) {
    SpreadsheetApp.getUi().alert(_s19_processRow(ss, sheet, row).msg);
    return;
  }
  // [Task #293] שורה שעברה את כל השערים (M="מאושר" ו-gate בתעודת הזהות, Z) → המסלול החדש.
  // כל שורה אחרת → המסלול הישן, ללא שינוי. האצווה (_s09_processBatch) נשארת במסלול הישן בלבד.
  if (_s09n_isNewPath(sheet, row)) {
    const newResult = _s09n_processRow(ss, sheet, row);
    SpreadsheetApp.getUi().alert(newResult.msg);
    return;
  }
  // [Task #293] מסמך שכבר חולץ בלי קריאת השלמה, ועוד לא עבר ל-S13 → השלמת השורות החסרות בלבד
  if (_s09n_completionRows(ss, sheet).indexOf(row) !== -1) {
    SpreadsheetApp.getUi().alert(_s09n_completeRow(ss, sheet, row).msg);
    return;
  }
  const check = _s09_checkRow(sheet, row);
  if (!check.valid) {
    SpreadsheetApp.getUi().alert("⚠️ שורה " + row + " לא עומדת בתנאים:\n" + check.reason);
    return;
  }
  const result = _s09_processRow(ss, sheet, row);
  SpreadsheetApp.getUi().alert(result.msg);
}

// ══════════════════════════════════════════════════════════════════
// עיבוד אצווה
// ══════════════════════════════════════════════════════════════════

function _s09_processBatch(ss, sheet) {
  const lastRow = sheet.getLastRow();
  let processed = 0;
  let skipped   = 0;
  let errors    = 0;

  for (let row = 2; row <= lastRow; row++) {
    const check = _s09_checkRow(sheet, row);
    if (!check.valid) { skipped++; continue; }

    const result = _s09_processRow(ss, sheet, row);
    if (result.success) processed++;
    else errors++;

    Utilities.sleep(1500);
  }

  SpreadsheetApp.getUi().alert(
    "✅ S09 הסתיים\n" +
    "עובדו: " + processed + "\n" +
    "דולגו: " + skipped   + "\n" +
    "שגיאות: " + errors
  );
}

// ══════════════════════════════════════════════════════════════════
// בדיקת תנאי סף לשורה
// ══════════════════════════════════════════════════════════════════

function _s09_checkRow(sheet, row) {
  const status   = (sheet.getRange(row, 13).getValue() || "").toString().trim();
  const category = (sheet.getRange(row, 12).getValue() || "").toString().trim();
  const txtUrl   = (sheet.getRange(row, 24).getValue() || "").toString().trim();

  if (status !== S09_STATUS_TRIGGER)
    return { valid: false, reason: "עמודה M אינה '" + S09_STATUS_TRIGGER + "' (ערך: " + status + ")" };
  // [Task #293 — שלב ד] שורה שעברה את השערים החדשים — לא במסלול הישן (גם לא באצווה)
  if (_s08_gateIdentity(sheet.getRange(row, 26).getValue()) !== null)
    return { valid: false, reason: "שורה מהצנרת החדשה — לא מחולצת במסלול הישן" };
  if (!S09_CATEGORIES.includes(category))
    return { valid: false, reason: "עמודה L אינה רפואי (ערך: " + category + ")" };
  if (!txtUrl)
    return { valid: false, reason: "עמודה X (TXT_URL) ריקה — יש להריץ S06 תחילה" };

  return { valid: true };
}

// ══════════════════════════════════════════════════════════════════
// עיבוד שורה בודדת — הזרימה המרכזית
// ══════════════════════════════════════════════════════════════════

function _s09_processRow(ss, sheet, row) {
  try {
    // [Task #268] תאריך המסמך (עמודה K) נקרא כאובייקט תאריך — מומר ל-DD/MM/YYYY.
    // בעבר הומר ב-toString() גולמי, ונכתב כך ליומן כגיבוי כש-Gemini לא החזיר תאריך.
    const docDateRaw = sheet.getRange(row, 11).getValue();
    const docData = {
      fileId:    (sheet.getRange(row, 1).getValue()  || "").toString().trim(),
      docTitle:  (sheet.getRange(row, 9).getValue()  || "").toString().trim(),
      docIssuer: (sheet.getRange(row, 10).getValue() || "").toString().trim(),
      docDate:   docDateRaw instanceof Date
                   ? Utilities.formatDate(docDateRaw, Session.getScriptTimeZone(), "dd/MM/yyyy")
                   : (docDateRaw || "").toString().trim(),
      sourceUrl: (sheet.getRange(row, 23).getValue() || "").toString().trim(),
      txtUrl:    (sheet.getRange(row, 24).getValue() || "").toString().trim()
    };

    // [Task #268] המסמך המקורי (PDF/תמונה) נשלח ל-Gemini במקום קובץ ה-TXT של S06.
    // קובץ ה-TXT (רשימת מילים) נקרא רק כגיבוי — פורמט לא נתמך, קובץ מעל 15MB
    // או כשל קריאה. TXT_URL נשאר חובה בתנאי הסף (בקרת המרה וספירת מילים).
    const originalPart = _s09_fetchOriginalPart(docData.fileId);
    let txtContent = null;
    if (!originalPart) {
      txtContent = _s09_fetchTxtContent(docData.txtUrl);
      if (!txtContent) {
        _s09_writeError(sheet, row, "ACCESS", "לא ניתן לקרוא את המסמך המקורי ולא את קובץ ה-TXT — בדוק הרשאות Drive");
        return { success: false, msg: "❌ שגיאת גישה למסמך המקורי ולקובץ TXT" };
      }
    }
    const sourceLabel = originalPart ? "מסמך מקורי" : "TXT (גיבוי)";

    // [v1.1.0] שליפת דוגמאות למידה מ-S10
    const fewShotExamples = _s09_fetchFewShotExamples(ss);

    // [v2.0.0 — Task 185] קריאה יחידה בלבד — אין יותר קריאת "blood" נפרדת
    // [Task #268] פרמטר רביעי — חלק הקובץ המקורי (null = שימוש ב-txtContent)
    const result = _s09_callGemini(txtContent, docData, fewShotExamples, originalPart);
    if (!result) {
      const failReason = _s09_lastFailReason || "UNKNOWN"; // [v1.4.0 — Task 180]
      _s09_writeError(sheet, row, "PARSE_" + failReason,
        "Gemini לא החזיר JSON תקין — סיבה: " + failReason + " | מקור: " + sourceLabel);
      return { success: false, msg: "❌ שגיאת עיבוד Gemini (" + failReason + ")" };
    }

    // [v2.0.0 — Task 185] כתיבה תמיד ליומן_אירועים_רפואי בלבד — סטטוס קבוע,
    // אין יותר ענף "חולץ לגליונות" (שהיה רלוונטי כשהיו עד 6 יעדים אפשריים)
    _s09_writeToSheets(ss, result, docData);
    const statusText = "חולץ ליומן אירועים רפואי";

    sheet.getRange(row, 13).setValue(statusText);
    sheet.getRange(row, 19).setValue("");
    sheet.getRange(row, 20).setValue("");
    Logger.log("[S09] שורה " + row + " → " + statusText + " | מקור: " + sourceLabel +
      (fewShotExamples.length > 0 ? " | דוגמאות: " + fewShotExamples.length : " | ללא דוגמאות"));

    return { success: true, msg: "✅ שורה " + row + " — " + statusText + " (מקור: " + sourceLabel + ")" };

  } catch (e) {
    _s09_writeError(sheet, row, "UNKNOWN", e.message);
    Logger.log("[S09] שגיאה שורה " + row + ": " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}
// ══════════════════════════════════════════════════════════════════
// [v1.1.0] שליפת דוגמאות Few-Shot מגליון S10_למידה_רפואי
// ══════════════════════════════════════════════════════════════════

function _s09_fetchFewShotExamples(ss) {
  try {
    const learnSheet = ss.getSheetByName(S09_LEARNING_SHEET);
    if (!learnSheet) {
      Logger.log("[S09] גליון למידה לא נמצא — ממשיך ללא דוגמאות");
      return [];
    }

    // [v2.0.0 — Task 185] FIRST_DATA_ROW נקרא מ-SHEET_CONFIG (COLUMN_MAP.gs) —
    // הגליון עם 4 שורות מוגנות, לא 1 כמו בגרסה הישנה
    const firstData = (SHEET_CONFIG[S09_LEARNING_SHEET] && SHEET_CONFIG[S09_LEARNING_SHEET].FIRST_DATA_ROW) || 2;
    const lastRow   = learnSheet.getLastRow();
    if (lastRow < firstData) {
      Logger.log("[S09] גליון למידה ריק — ממשיך ללא דוגמאות");
      return [];
    }

    // [v2.0.0 — Task 185] סכימה שטוחה — שורה לכל אירוע, לא לכל מסמך.
    // קוראים buffer גדול מהשורות האחרונות ומקבצים לפי Source_File_ID,
    // כדי לא לחתוך פירוק של מסמך באמצע (מסמך אחד = עד כמה שורות אירוע).
    const bufferRows = Math.min(lastRow - firstData + 1, S09_MAX_EXAMPLES * 6);
    const startRow   = lastRow - bufferRows + 1;
    const data       = learnSheet.getRange(startRow, 1, bufferRows, 11).getValues();

    const grouped = {}; // Source_File_ID -> { complexity, events: [...] }
    const order   = [];  // סדר הופעה — לשמירת "המסמכים האחרונים" בסוף

    data.forEach(function(row) {
      const fileId          = (row[0] || "").toString().trim();
      const eventDate        = (row[2] || "").toString().trim();
      const eventType         = (row[3] || "").toString().trim();
      const medicalSystem      = (row[4] || "").toString().trim();
      const issuer               = (row[5] || "").toString().trim();
      const summary               = (row[6] || "").toString().trim();
      const routingCategory        = (row[7] || "").toString().trim();
      const complexity               = (row[8] || "").toString().trim();

      if (!fileId || !eventDate) return;

      if (!grouped[fileId]) {
        grouped[fileId] = { complexity: complexity, events: [] };
        order.push(fileId);
      }
      grouped[fileId].events.push({
        "תאריך_אירוע":     eventDate,
        "סוג_אירוע":       eventType,
        "מערכת_רפואית":    medicalSystem,
        "מוסד_רופא":       issuer,
        "סיכום_ממצא":      summary,
        "קטגוריית_ניתוב":  routingCategory
      });
    });

    // לוקחים את S09_MAX_EXAMPLES המסמכים (לא שורות) האחרונים
    const fileIds  = order.slice(-S09_MAX_EXAMPLES);
    const examples = fileIds.map(function(fid) {
      return { complexity: grouped[fid].complexity, events: grouped[fid].events };
    });

    Logger.log("[S09] נטענו " + examples.length + " דוגמאות למידה (מסמכים שלמים) מ-" + S09_LEARNING_SHEET);
    return examples;

  } catch (e) {
    Logger.log("[S09] שגיאה בשליפת דוגמאות: " + e.message);
    return [];
  }
}

// ══════════════════════════════════════════════════════════════════
// בניית בלוק Few-Shot לפרומפט
// ══════════════════════════════════════════════════════════════════

function _s09_buildFewShotBlock(examples) {
  if (!examples || examples.length === 0) return "";

  // [v2.0.0 — Task 185] כל דוגמה = פירוק שלם ומאומת של מסמך אחד למספר
  // שורות אירוע (בדיוק התבנית שה-Enum/כלל הקיבוץ בפרומפט אמור לשכפל)
  let block = "\n--- דוגמאות מאומתות מהעבר (למד מהן איך לפרק ולתייג נכון) ---\n";

  examples.forEach(function(ex, i) {
    block += "\nדוגמה " + (i + 1);
    if (ex.complexity) block += " | מורכבות: " + ex.complexity;
    block += "\n" + JSON.stringify({ events: ex.events }, null, 2) + "\n";
  });

  block += "--- סוף דוגמאות ---\n";
  return block;
}
// ══════════════════════════════════════════════════════════════════
// קריאת קובץ TXT מ-Drive
// ══════════════════════════════════════════════════════════════════

function _s09_fetchTxtContent(txtUrl) {
  let fileId = null;
  try {
    if (txtUrl.includes("/d/"))  fileId = txtUrl.split("/d/")[1].split("/")[0];
    if (txtUrl.includes("id=")) fileId = txtUrl.split("id=")[1].split("&")[0];
    if (!fileId) {
      Logger.log("[S09] לא ניתן לחלץ fileId מ-txtUrl: " + txtUrl);
      return null;
    }
    const file = DriveApp.getFileById(fileId);
    return file.getBlob().getDataAsString("UTF-8");
  } catch (e) {
    // [v1.2.4 — Task 79] רישום מפורט: fileId + txtUrl + הודעת השגיאה המדויקת,
    // כדי לדעת אם זו שגיאת הרשאה, קובץ לא נמצא, או משהו אחר
    Logger.log("[S09] שגיאת קריאת TXT — fileId: " + fileId + " | txtUrl: " + txtUrl +
      " | שגיאה: " + e.message);
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #268] קריאת המסמך המקורי מ-Drive — חלק קובץ (inline_data) ל-Gemini
// ══════════════════════════════════════════════════════════════════

function _s09_fetchOriginalPart(fileId) {
  // פורמטים נתמכים ומגבלת גודל — מוגדרים כאן ולא כקבועים גלובליים.
  // 15MB: קידוד base64 מגדיל בכ-33%, כלומר כ-20MB לבקשה אחת ל-Gemini.
  // כל פורמט אחר (מסמך גוגל, Word וכו') או קובץ גדול יותר → null → חזרה ל-TXT.
  const supportedTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
  const maxBytes       = 15 * 1024 * 1024;
  try {
    if (!fileId) return null;
    const file     = DriveApp.getFileById(fileId);
    const mimeType = file.getMimeType();
    if (supportedTypes.indexOf(mimeType) === -1) {
      Logger.log("[S09] המסמך המקורי בפורמט לא נתמך (" + mimeType + ") — fileId: " + fileId + " — חוזר ל-TXT");
      return null;
    }
    if (file.getSize() > maxBytes) {
      Logger.log("[S09] המסמך המקורי גדול מ-15MB (" + file.getSize() + " בייט) — fileId: " + fileId + " — חוזר ל-TXT");
      return null;
    }
    return { inline_data: { mime_type: mimeType, data: Utilities.base64Encode(file.getBlob().getBytes()) } };
  } catch (e) {
    Logger.log("[S09] שגיאת קריאת המסמך המקורי — fileId: " + fileId + " | שגיאה: " + e.message + " — חוזר ל-TXT");
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// קריאת Gemini — חילוץ מובנה + Few-Shot
// ══════════════════════════════════════════════════════════════════

function _s09_callGemini(txtContent, docData, fewShotExamples, originalPart) {
  let raw = null;
  _s09_lastFailReason = ""; // [v1.4.0 — Task 180]
  try {
    const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
    const url    = "https://generativelanguage.googleapis.com/v1beta/models/" +
                   S09_GEMINI_MODEL + ":generateContent?key=" + apiKey;

   // [v1.1.0] בניית בלוק הדוגמאות
    const fewShotBlock = _s09_buildFewShotBlock(fewShotExamples);

    // [v2.0.0 — Task 185] קריאה יחידה, סכימה יחידה — S09 כותב רק אירועים
    // גנריים ליומן_אירועים_רפואי. פענוח מפורט (תרופות/בדיקות/הנחיות)
    // עובר ל-S13, אחרי אימות S10/S12. אין יותר פיצול mode="general"/"blood".
    const schemaBlock = `{
  "events": [
    {
      "תאריך_אירוע": "",
      "סוג_אירוע": "",
      "מערכת_רפואית": "",
      "מוסד_רופא": "",
      "סיכום_ממצא": "",
      "קטגוריית_ניתוב": ""
    }
  ]
}`;

    // [v2.0.0 — Task 185] קטגוריית_ניתוב מוגבלת לרשימה סגורה (Enum) —
    // זהו ה"רמז" היחיד ש-S13 יקבל כדי לדעת לאן לנתב את החילוץ העמוק בעתיד.
  const rulesBlock = `כללים:
- events תמיד יכיל לפחות רשומה אחת
- קבץ פרטים לפי קטגוריית_ניתוב: פרטים ששייכים לאותה קטגוריה מתאחדים לשורה אחת
- הבחנה חשובה בתוך "מצב רפואי" מול "הנחיה": פרמטרים כמותיים ישירים של
  הממצא/הקביעה עצמה (כמו אחוז משרה בקביעת כושר עבודה, דרגת חומרה) שייכים
  ל"מצב רפואי" — לעומת הוראות התנהגות/הגבלה (כמו הימנעות ממגע, איסור נהיגה)
  ותנאי מעקב/מנהלה (תוקף, מועד ביקורת הבא) ששייכים ל"הנחיה"
- אם יש כמה תת-נושאים שונים בתוך ה"הנחיות" עצמן (למשל גם הגבלה התנהגותית
  וגם תוקף/מעקב) — פצל לשורת "הנחיה" נפרדת לכל תת-נושא, אל תאחד את כולם יחד
- המלצות והוראות למטופל שמופיעות במסמך (למשל המלצות תזונה, אורח חיים, תוספים, מעקב או בדיקות המשך) — חלץ תמיד כשורת "הנחיה" נפרדת, גם כשהן מופיעות בתוך דוח של בדיקה גנטית, בדיקת דם או ממצא אחר. אל תכלול אותן בתוך סיכום_ממצא של שורת הממצא עצמה
- רמת נטייה, רגישות או סיכון שמופיעה במסמך תועתק בדיוק במילים של המסמך — אל תשנה את הדרגה ואל תחליף את המילה (למשל אם כתוב "נמוכה" — אל תכתוב "אין נטייה"; אם כתוב "גבוהה" — אל תכתוב "מוגברת")

דוגמה ממחישה:
מסמך שמכיל: "כשיר לעבודה ב-80% משרה (4 ימים בשבוע). להימנע מחשיפה לקהל.
תוקף הקביעה 6 חודשים, לחזור לביקורת לפי הצורך" → 3 שורות אירוע:
1. קטגוריית_ניתוב="מצב רפואי", סיכום_ממצא="כשיר לעבודתו הרגילה. מגבלות: 80%
   משרה (עד 4 ימים בשבוע)"
2. קטגוריית_ניתוב="הנחיה", סיכום_ממצא="הימנעות מחשיפה לקהל"
3. קטגוריית_ניתוב="הנחיה", סיכום_ממצא="תוקף הקביעה: 6 חודשים. לחזור למרפאה
   לפי הצורך"

- קטגוריית_ניתוב חייבת להיות אחד מהערכים הבאים בדיוק, ללא שינוי או תרגום:
  "בדיקת דם" | "בדיקה גנטית" | "מרשם תרופה" | "מצב רפואי" | "ניתוח/פעולה רפואית" | "הנחיה" | "כללי"
- אם אינך בטוח לאיזו קטגוריה שייך הנושא — בחר "כללי"
- מערכת_רפואית היא מערכת הגוף שהממצא נוגע בה — לעולם לא שם התמחות, מחלקה או סוג בדיקה
  (לא "אורולוגיה", לא "פתולוגיה", לא "רדיולוגיה", לא "אונקולוגיה" וכדומה)${typeof S13_BODY_SYSTEMS !== "undefined" ? "\n- מערכת_רפואית חייבת להיות אחד מהערכים הבאים בדיוק, ללא שינוי: " + Object.keys(S13_BODY_SYSTEMS).map(function(k) { return '"' + S13_BODY_SYSTEMS[k].nameHe + '"'; }).join(" | ") : ""}
- דוגמאות: MRI של הערמונית → "מערכת הרבייה"; בדיקה פתולוגית של בלוטת התריס → "המערכת האנדוקרינית"
- אם מערכת הגוף אינה ברורה — "מערכת כללית"
- תאריכים חובה בפורמט DD/MM/YYYY עם קו נטוי (/) בלבד — לעולם לא עם נקודות (.) או מקפים (-)
- הבחנה בין אירוע עיקרי למחלת רקע: מחלה שהמסמך מזכיר רק כרקע או היסטוריה (למשל תחת "מחלות רקע",
  "אבחנות קודמות", "Background Problems", "Past History"), ואינה הנושא שבגללו נכתב המסמך ואינה
  אבחנה חדשה בו — סוג_אירוע חייב להיות "מחלת רקע" בדיוק, וקטגוריית_ניתוב "מצב רפואי"
- לשורת "מחלת רקע": תאריך_אירוע הוא תאריך האבחנה רק אם הוא מופיע במפורש במסמך; אחרת תאריך המסמך.
  לעולם אל תנחש תאריך
- לשורת "מחלת רקע": סיכום_ממצא = שם המחלה ומצבה כפי שנכתב (למשל "מאוזנת"), בלי לתאר אותה כממצא חדש
- הכלל חל על מחלות בלבד — תרופות קבועות מרשימת הרקע נשארות "מרשם תרופה" כרגיל
- דוגמה: סיכום שחרור אחרי כריתת אונת תריס בגלל סרטן תריס, עם "מחלות רקע: סוכרת מאוזנת, סרטן כליה" →
  סרטן התריס והניתוח הם אירועים רגילים; הסוכרת וסרטן הכליה הם "מחלת רקע"
- [Task #271] היסטוריה ורקע — חלץ גם את הסעיפים האלה, כל נושא כשורה נפרדת עם קטגוריית_ניתוב "מצב רפואי":
  * סוג_אירוע="היסטוריה משפחתית" — מחלות ואבחנות אצל קרובי משפחה (תחת "היסטוריה משפחתית", "מחלות במשפחה",
    "סיפור משפחתי" וכדומה). סיכום_ממצא = כל המידע כפי שנכתב: הקרוב, המחלה, גיל האבחנה. משפט שלילה מפורש
    ("ללא סיפור משפחתי", "אין מחלות במשפחה") הוא מידע — חלץ אותו כשורה בדיוק כפי שנכתב
  * סוג_אירוע="אורח חיים" — הרגלים של המטופל: עישון, אלכוהול, פעילות גופנית (למשל "מעשן 20 סיגריות ליום",
    "לא מעשן", "הפסיק לעשן ב-2010"). סיכום_ממצא כפי שנכתב, כולל כמות ושנים אם צוינו
  * סוג_אירוע="חיסון" — חיסון שניתן למטופל, שורה לכל חיסון; תאריך_אירוע = תאריך החיסון אם צוין
  * סוג_אירוע="מכשור ושתלים" — מכשיר או שתל בגוף המטופל (קוצב, סטנט, טבעת קיבה, תותב, שתל), כולל אם הוסר.
    סיכום_ממצא = המכשיר, האיבר, ומתי הושתל או הוסר אם צוין
  * תאריך_אירוע לשורות אלה — כמו "מחלת רקע": תאריך מפורש מהמסמך אם יש, אחרת תאריך המסמך; לעולם אל תנחש
  * הבחנה: המלצה למטופל לשנות הרגל (למשל "מומלץ להפסיק לעשן", "פעילות גופנית 30 דקות ביום") היא "הנחיה" —
    לא "אורח חיים". "אורח חיים" הוא רק תיאור המצב הקיים של המטופל
  * אל תחלץ סעיף שאינו מופיע במסמך — אם המסמך לא מזכיר היסטוריה משפחתית, אל תיצור שורה כזו
  * "היסטוריה משפחתית" = רק קרובי דם של המטופל (הורים, אחים, ילדים, סבים, דודים, בני דודים). משפחה של בן/בת
    הזוג (הוריו, אחיו) ובן/בת הזוג עצמו אינם היסטוריה משפחתית של המטופל — אל תחלץ אותם. מידע על ילד משותף
    שחלה — כן (הילד הוא קרוב דם), שורה אחת לכל ילד גם אם מוזכר כמה פעמים במסמך
- [Task #271] חלץ רק מידע על המטופל עצמו: בדיקה, תוצאה, ממצא או אבחנה של אדם אחר (בן/בת זוג, ילד, קרוב) אינם
  אירוע של המטופל — לא "בדיקה גנטית", לא "מצב רפואי" ולא "בדיקת דם". מידע על קרובי דם נכנס רק כ"היסטוריה משפחתית"
- [Task #271] אל תחלץ הסבר כללי או ספרותי שאינו ממצא אצל המטופל (למשל "כ-10% ממקרי הסרטן תורשתיים", שכיחות
  מחלה באוכלוסייה, רשימת תסמונות אפשריות, הסבר על דרכי תורשה). הערכת סיכון שהרופא קבע למטופל עצמו (למשל
  "קיים סיכון מוגבר לבסיס תורשתי") — כן, כ"מצב רפואי"
- אל תמציא מידע שאינו במסמך`;

    // [Task #268] מסמך מקורי מצורף כקובץ — או טקסט ה-TXT (גיבוי), כמו קודם
    const contentBlock = originalPart ? "תוכן המסמך: מצורף כקובץ המקורי." : "תוכן המסמך:\n" + txtContent;
    const prompt = `אתה מומחה לניתוח מסמכים רפואיים בעברית.
קרא את המסמך ${originalPart ? "המצורף" : "הבא"} וחלץ ממנו מידע רפואי מובנה.
${fewShotBlock}
פרטי המסמך:
- כותרת: ${docData.docTitle}
- מנפיק: ${docData.docIssuer}
- תאריך: ${docData.docDate}

${contentBlock}

החזר JSON בלבד (ללא טקסט נוסף) במבנה הבא:
${schemaBlock}

${rulesBlock}`;

    // [Task #268] הקובץ המקורי (אם יש) נשלח כחלק ראשון, לפני הטקסט — כמו בפיילוט
    const parts = originalPart ? [originalPart, { text: prompt }] : [{ text: prompt }];

    const payload = {
      contents: [{ parts: parts }],
      // [v1.2.3 — Task 79] maxOutputTokens — מניעת קיטוע תשובה ארוכה (JSON חצי)
      // [v1.4.0 — Task 180] thinkingConfig:0 מבטל "חשיבה" פנימית שצורכת טוקנים
      // מהתקציב עוד לפני כתיבת הפלט בפועל (התנהגות ברירת מחדל ב-gemini-2.5-flash);
      // maxOutputTokens הוגדל כרשת ביטחון נוספת למסמכים ארוכים באמת
      generationConfig: { temperature: 0.1, maxOutputTokens: 32768, thinkingConfig: { thinkingBudget: 0 } }
    };

    const response = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    const responseCode = response.getResponseCode();
    const bodyText      = response.getContentText();

    // [v1.2.3 — Task 79] BUG-A: בדיקת קוד HTTP לפני כל ניסיון פענוח
    if (responseCode !== 200) {
      _s09_lastFailReason = "HTTP_" + responseCode; // [v1.4.0 — Task 180]
      Logger.log("[S09] שגיאת HTTP מ-Gemini — קוד: " + responseCode +
        " | גוף תשובה (1000 תווים ראשונים): " + bodyText.substring(0, 1000));
      return null;
    }

    const json      = JSON.parse(bodyText);
    const candidate = json.candidates && json.candidates[0];

    if (!candidate) {
      _s09_lastFailReason = "NO_CANDIDATE"; // [v1.4.0 — Task 180]
      Logger.log("[S09] Gemini לא החזיר candidates — promptFeedback: " +
        JSON.stringify(json.promptFeedback || {}));
      return null;
    }

    // [v1.2.3 — Task 79] BUG-B: בדיקת finishReason — SAFETY/MAX_TOKENS גורמים
    // ל-content.parts חסר, וקודם לכן זה היה קורס בלי הסבר
    if (candidate.finishReason && candidate.finishReason !== "STOP") {
      _s09_lastFailReason = candidate.finishReason; // [v1.4.0 — Task 180] למשל MAX_TOKENS/SAFETY
      Logger.log("[S09] Gemini הסתיים עם finishReason לא תקין: " + candidate.finishReason +
        " | candidate (1000 תווים ראשונים): " + JSON.stringify(candidate).substring(0, 1000));
      return null;
    }

    const textPart = candidate.content && candidate.content.parts &&
                     candidate.content.parts[0] && candidate.content.parts[0].text;

    if (!textPart) {
      _s09_lastFailReason = "NO_TEXT_PART"; // [v1.4.0 — Task 180]
      Logger.log("[S09] Gemini החזיר candidate בלי content.parts[0].text — candidate " +
        "(1000 תווים ראשונים): " + JSON.stringify(candidate).substring(0, 1000));
      return null;
    }

    raw = textPart.trim();
    raw = raw.replace(/```json/g, "").replace(/```/g, "").trim();

    try {
      return JSON.parse(raw);
    } catch (parseErr) {
      // [v1.2.3 — Task 79] BUG-D fallback: חילוץ תת-מחרוזת JSON אם המודל הוסיף
      // טקסט עוטף לפני/אחרי ה-JSON בניגוד להוראה "החזר JSON בלבד"
      const firstBrace = raw.indexOf("{");
      const lastBrace   = raw.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        try {
          return JSON.parse(raw.substring(firstBrace, lastBrace + 1));
        } catch (innerErr) {
          _s09_lastFailReason = "JSON_PARSE"; // [v1.4.0 — Task 180]
          Logger.log("[S09] חילוץ תת-מחרוזת JSON נכשל גם הוא — raw (1000 תווים ראשונים): " +
            raw.substring(0, 1000));
          return null;
        }
      }
      _s09_lastFailReason = "JSON_PARSE"; // [v1.4.0 — Task 180]
      Logger.log("[S09] JSON.parse נכשל ולא נמצאו סוגריים מסולסלים תואמים — raw " +
        "(1000 תווים ראשונים): " + raw.substring(0, 1000));
      return null;
    }

  } catch (e) {
    _s09_lastFailReason = "EXCEPTION"; // [v1.4.0 — Task 180]
    // [v1.2.3 — Task 79] BUG-D: כעת רושם גם את raw (אם הגענו אליו) — בעבר נרשמה
    // רק e.message בלי שום הקשר לתוכן שגרם לכשל
    Logger.log("[S09] שגיאת Gemini: " + e.message +
      (raw ? " | raw (1000 תווים ראשונים): " + raw.substring(0, 1000) : ""));
    return null;
  }
}
// ══════════════════════════════════════════════════════════════════
// נורמליזציית תאריכים — [v1.5.0 — Task 182]
// ══════════════════════════════════════════════════════════════════

function _s09_normalizeDate(dateStr) {
  // ממיר DD.MM.YYYY או DD-MM-YYYY ל-DD/MM/YYYY (רשת ביטחון אם Gemini
  // לא ציית להנחיית הפרומפט). אם הפורמט כבר תקין או ריק — מוחזר כמו שהוא.
  if (!dateStr) return dateStr;
  const m = String(dateStr).trim().match(/^(\d{1,2})[.\-](\d{1,2})[.\-](\d{4})$/);
  if (!m) return dateStr;
  return m[1].padStart(2, "0") + "/" + m[2].padStart(2, "0") + "/" + m[3];
}

// ══════════════════════════════════════════════════════════════════
// כתיבה לגליונות היעד
// ══════════════════════════════════════════════════════════════════

function _s09_writeToSheets(ss, extracted, docData) {
  // [v2.0.0 — Task 185] נשאר רק בלוק events — 5 הבלוקים האחרים
  // (medications/medical_status/blood_tests/genetic_tests/instructions)
  // הוסרו לגמרי. חילוץ מפורט עובר ל-S13, אחרי אימות S10/S12.
  // [חדש] Event_Date | Event_Type | Medical_System | Issuer | Summary | Routing_Category |
  //        S_Row | Validation_Status | Extraction_Status | Duplicate_Flag | Duplicate_Target_Ref | File_ID
  // File_ID עבר מעמודה G ל-L (12) — עמודה G משמשת כעת S_Row (מחושב ע"י
  // refreshMedicalEventsRows, ViewEngine.gs). 4 העמודות שביניהן (H-K)
  // נכתבות ריקות כאן — מתמלאות ע"י S10/S13/S14 בהמשך הזרימה.
  if (extracted.events && extracted.events.length > 0) {
    const sheet = ss.getSheetByName(S09_TARGET_SHEETS.events);
    extracted.events.forEach(e => {
      sheet.appendRow([
        _s09_normalizeDate(e["תאריך_אירוע"]) || docData.docDate,
        e["סוג_אירוע"]      || "",
        e["מערכת_רפואית"]   || "כללי",
        e["מוסד_רופא"]      || docData.docIssuer,
        e["סיכום_ממצא"]     || "",
        e["קטגוריית_ניתוב"] || "",
        "",  // G = S_Row — מחושב ע"י כפתור "רענן שורות"
        "",  // H = Validation_Status
        "",  // I = Extraction_Status
        "",  // J = Duplicate_Flag
        "",  // K = Duplicate_Target_Ref
        docData.fileId  // L = File_ID
      ]);
    });
  }
}
// ══════════════════════════════════════════════════════════════════
// כתיבת שגיאה לעמודות S ו-T
// ══════════════════════════════════════════════════════════════════

function _s09_writeError(sheet, row, code, detail) {
  sheet.getRange(row, 19).setValue(code);
  sheet.getRange(row, 20).setValue(detail);
}
// ══════════════════════════════════════════════════════════════════
// [Task #293] מסלול חדש — מסמכים שעברו את שערי ניהול_מיילים (S05-S08, M="מאושר" ו-gate ב-Z).
// הזהות מ-Z → קריאה אחת ל-Gemini עם "חשיבה" לחילוץ אירועים → שערי היומן (S10: י1, י2, י4) →
// יומן_אירועים_רפואי: "עבר בדיקות" או "ממתין ל-Claude: סיבות" → S13. שורה ישנה "מאושר" → המסלול הישן.
// ══════════════════════════════════════════════════════════════════

const S09N_ENTRY_STATUSES  = ["מאושר"];
const S09N_THINKING_BUDGET = 8192;
const S09N_STATUS_DONE     = "חולץ ליומן אירועים רפואי";
const S09N_STATUS_CLAUDE   = "ממתין ל-Claude";
const S09N_STATUS_NONMED   = "סווג — לא רפואי";
const S09N_VERIFIED        = "מאומת";
const S09N_TOPICS          = ["רפואי", "ביטוחי", "חשבונאי", "משפטי", "אחר"];
const S09N_ROUTING         = ["בדיקת דם", "בדיקה גנטית", "מרשם תרופה", "מצב רפואי", "ניתוח/פעולה רפואית", "הנחיה", "כללי"];
const S09N_DUP_VALUE_RATIO = 0.8;
const S09N_DUP_MIN_VALUES  = 3;
const S09N_MAX_KEY_VALUES  = 40;
let _s09n_lastUsage = null;

// ══════════════════════════════════════════════════════════════════
// תנאי כניסה למסלול החדש — M="מאושר" אחרי כל שערי ניהול_מיילים (gate בתעודת הזהות, Z), ועמודה A מלאה.
// שורה ישנה "מאושר" (בלי gate) → המסלול הישן.
// ══════════════════════════════════════════════════════════════════

function _s09n_isNewPath(sheet, row) {
  const status = (sheet.getRange(row, 13).getValue() || "").toString().trim();
  const fileId = (sheet.getRange(row, 1).getValue()  || "").toString().trim();
  return !!fileId && S09N_ENTRY_STATUSES.indexOf(status) !== -1 &&
         _s08_gateIdentity(sheet.getRange(row, 26).getValue()) !== null;
}

// ══════════════════════════════════════════════════════════════════
// הזרימה המרכזית של המסלול החדש — שורה אחת בניהול_מיילים
// ══════════════════════════════════════════════════════════════════

function _s09n_processRow(ss, sheet, row, catalog) {
  // [Task #293 רכיבים 4-5] שורה "מאושר" אחרי כל שערי ניהול_מיילים: הזהות נלקחת מ-Z (לא נקראת שוב), קריאה אחת
  // לחילוץ אירועים, שערי היומן (_s09n_buildJournal), וכתיבה ליומן_אירועים_רפואי. מחזיר { success, msg, retry }.
  try {
    const r        = sheet.getRange(row, 1, 1, 27).getValues()[0];
    const fileId   = (r[0] || "").toString().trim();
    const identity = _s08_gateIdentity(r[25]);
    if (!identity) return { success: false, msg: "❌ שורה " + row + " — אין תעודת זהות שעברה את השערים (עמודה Z)" };
    if (identity.topic !== "רפואי") {
      return { success: false, msg: "⚠️ שורה " + row + " — הנושא \"" + identity.topic + "\" אינו רפואי, לא מחולצת" };
    }

    // מסמך שכבר יש לו שורות ביומן — חסום (חילוץ חוזר היה מכפיל אירועים)
    const existing = _s08_eventCounts(ss)[fileId] || 0;
    if (existing > 0) {
      return { success: false, msg: "⛔ שורה " + row + " — כבר יש למסמך " + existing + " שורות ביומן_אירועים_רפואי. לא חולצה שוב." };
    }

    const j = _s09n_buildJournal(ss, fileId, identity, (r[23] || "").toString().trim(), catalog);
    Logger.log("[S09N] טוקנים | שורה " + row + " | File_ID " + fileId + " | קלט " + j.usage.tokensIn + " | פלט " + j.usage.tokensOut +
      " | חשיבה " + j.usage.tokensThink + " | שניות " + j.usage.seconds + " | " + j.usage.source);

    if (j.retry) {
      _s09_writeError(sheet, row, "S09_RETRY", "עומס זמני ב-Gemini — להריץ שוב בעוד דקה");
      return { success: false, retry: true, msg: "⏸ שורה " + row + " — עומס זמני ב-Gemini. להריץ שוב בעוד דקה." };
    }

    // [Task #222] צריכת הטוקנים נשמרת בתעודת הזהות, ליד זו של שער הזהות
    identity.extract = j.usage;
    sheet.getRange(row, 26).setValue(JSON.stringify(identity));

    if (j.error || j.rows.length === 0) {
      // EMPTY — "אישור" בחלון S08 מחזיר את השורה ל"מאושר" לחילוץ חוזר
      sheet.getRange(row, 13).setValue(S09N_STATUS_CLAUDE);
      _s09_writeError(sheet, row, "EMPTY", j.error ? "החילוץ נכשל: " + j.error.substring(0, 150) : "Gemini החזיר מסמך רפואי בלי שורות אירוע");
      return { success: false, msg: "⚠️ שורה " + row + " — " + (j.error ? "החילוץ נכשל" : "אין שורות אירוע") + ", ממתין ל-Claude" };
    }

    _s09n_writeJournal(ss, j.rows);
    sheet.getRange(row, 13).setValue(S09N_STATUS_DONE);
    // חוסרים (שער י4) לא מעכבים את המסמך — נרשמים ב-S/T ומוצגים בחלון S10
    sheet.getRange(row, 19).setValue(j.missing.length ? "S10_MISSING" : "");
    sheet.getRange(row, 20).setValue(j.missing.join(" | "));
    Logger.log("[S09N] שורה " + row + " → " + S09N_STATUS_DONE + " | שורות: " + j.rows.length + " | ספק: " + j.doubt +
      " | חוסרים: " + (j.missing.join(" | ") || "אין"));
    return { success: true, msg: "✅ שורה " + row + " — " + S09N_STATUS_DONE +
      "\nשורות ליומן: " + j.rows.length + " (מתוכן בהשלמה: " + (j.usage.added || 0) + ") | עבר בדיקות: " + (j.rows.length - j.doubt) + " | ממתין ל-Claude: " + j.doubt +
      (j.missing.length ? "\nחוסרים אפשריים: " + j.missing.length + " (מוצגים בחלון S10)" : "") };

  } catch (e) {
    _s09_writeError(sheet, row, "UNKNOWN", "מסלול חדש: " + e.message);
    Logger.log("[S09N] שגיאה שורה " + row + ": " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #293 רכיבים 4-5] חילוץ אירועים + שערי היומן (י1, י2 לשורה; י4 למסמך) — קורא בלבד, לא כותב.
// מחזיר { rows, doubt, missing, usage, error, retry }; rows — מערכי A-M של יומן_אירועים_רפואי, מוכנים לכתיבה.
// ══════════════════════════════════════════════════════════════════
const S09N_STATUS_PASSED = "עבר בדיקות";

// טקסט המתאם של S06 לבדיקות השערים; textOk = הטקסט קריא (לא משובש)
function _s09n_textContext(fileId, txtUrl) {
  let body = "";
  try { body = _s07_adapterBody(txtUrl); }
  catch (e) { Logger.log("[S09N] ⚠️ טקסט המתאם לא נקרא — " + fileId + ": " + e.message); }
  return { body: body, textOk: !!body.trim() && _s06_textQuality(body).ratio <= S06_ADAPTER.GARBLE_RATIO };
}

function _s09n_buildJournal(ss, fileId, identity, txtUrl, catalog) {
  const t = _s09n_textContext(fileId, txtUrl);

  const call = _s09n_extractEvents(fileId, identity, t.textOk ? t.body : "");
  const out  = {
    rows: [], doubt: 0, missing: [], error: call.error,
    retry: /429|503/.test(call.error || ""),
    usage: { source: call.source, events: call.events.length, tokensIn: call.tokensIn, tokensOut: call.tokensOut,
             tokensThink: call.tokensThink, seconds: call.seconds }
  };
  if (call.error || call.events.length === 0) return out;

  // השלמה שנכשלה לא מפילה את החילוץ: complete נשאר false, והמסמך מושלם בהרצה הבאה של האייקון
  const cat  = catalog || _s10_jgateCatalog(ss);
  const comp = _s09n_completeEvents(fileId, identity, t, call.events, cat, out.usage);
  const rows = _s09n_journalRows(call.events.concat(comp.added), fileId, identity, t, cat);
  out.rows    = rows.rows;
  out.doubt   = rows.doubt;
  out.missing = comp.missing;
  return out;
}

// אירועים → שורות A-M של היומן, אחרי שערי י1 + י2. מחזיר { rows, doubt }
function _s09n_journalRows(events, fileId, identity, t, catalog) {
  const ctx = { identity: identity, textNums: t.textOk ? _s10_jgateNumbers(t.body) : null, text: t.textOk ? t.body : "", catalog: catalog };
  // טקסט שמתחיל ב-= או + היה נקרא בגליון כנוסחה
  const safe = function (v) { return /^[=+]/.test(v) ? "'" + v : v; };
  let doubt = 0;
  const rows = events.map(function (ev) {
    ev.docNums = ctx.textNums; // לבדיקה P7 (_s09n_checkEvent)
    const g = _s10_jgateEvent(ev, ctx);
    if (g.verdict === "ספק") doubt++;
    return [
      ev.date || identity.date,           // A — ברירת מחדל: תאריך המסמך (COLUMN_MAP)
      safe(ev.type),                      // B
      ev.system || "מערכת כללית",         // C
      safe(ev.issuer || identity.issuer), // D
      safe(ev.summary),                   // E
      ev.routing,                         // F
      "",                                 // G = S_Row — כפתור "רענן שורות"
      g.verdict === "ספק" ? S09N_STATUS_CLAUDE + ": " + g.reasons.join("; ") : S09N_STATUS_PASSED, // H
      "", "", "",                         // I-K — S13, S14
      fileId,                             // L
      safe(ev.quote)                      // M = Source_Citation
    ];
  });
  return { rows: rows, doubt: doubt };
}

// ══════════════════════════════════════════════════════════════════
// [Task #293] קריאת השלמה — Gemini מקצר לפעמים מסמך ארוך (מסמך 97: 9 שורות במקום כ-44) בלי שהתשובה נקטעת.
// הקריאה הראשונה שולחת את המסמך + השורות שכבר חולצו, ומקבלת רק פריטים שאין להם שורה. אם נוספו בה
// S09N_COMPLETE_MIN_MORE שורות ומעלה, או ששער י4 עדיין מוצא חוסרים — קריאה ממוקדת לכל נושא (Gemini מחזיר רק חלק
// מהפריטים בקריאה כללית על מסמך ארוך).
// ══════════════════════════════════════════════════════════════════
const S09N_COMPLETE_TOPICS   = [
  { name: "תרופות",   text: "תרופות בלבד: כל תרופה קבועה, מרשם, טיפול תרופתי, טיפול ביולוגי וטיפול מקומי, מכל רשימה, טבלה או משפט — שורה לכל תרופה" },
  { name: "אבחנות",   text: "אבחנות, מחלות רקע, ניתוחים, פעולות, ביופסיות ותוצאות פתולוגיה, הקרנות, אשפוזים, תופעות לוואי, רגישויות, מכשור ושתלים, הרגלים (עישון, אלכוהול, סמים) והיסטוריה משפחתית — שורה לכל אחד" },
  { name: "בדיקות",   text: "תוצאות בלבד: כל בדיקת מעבדה, כל מדידת סימנים חיוניים, וכל ממצא של דימות, מיפוי או בדיקת תפקוד, עם התאריך שלו — גם אם התוצאה מוזכרת בשורת הביקור" },
  { name: "הנחיות",   text: "הנחיות בלבד: כל המלצה, הפניה, תור, בדיקת המשך, מעקב אצל רופא או מרפאה, איזון, הוראת נטילה, היתר או הגבלה, ומתי לפנות למיון — שורה לכל אחת" }
];
const S09N_COMPLETE_MIN_MORE = 3;
const S09N_COMPLETE_WORDS    = 0.8; // חלק ממילות הפריט שמספיק להופיע בשורה קיימת כדי להיחשב כפול
const S09N_COMPLETE_SIZE     = 0.3; // אורך הפריט ביחס לשורה הקיימת — מתחת לזה הוא רק מוזכר בה

// מחזיר { added, missing, retry, error }; מעדכן את usage: טוקנים ושניות מצטברים, events, added, complete, byTopic.
// usage.complete שכבר true (השלמה כללית בלי נושאים) — מתחילים ישר מהנושאים.
function _s09n_completeEvents(fileId, identity, t, events, catalog, usage) {
  const pages = _s10_jgatePages(fileId);
  const check = function (list) { return _s10_jgateDoc(list, identity, t.body, t.textOk, pages, catalog).missing; };
  const out   = { added: [], missing: check(events), retry: false, error: "" };
  let all = events.slice();

  // קריאה אחת (topic ריק = כללית); מחזיר כמה שורות נוספו, או -1 בכישלון
  const ask = function (topic) {
    const call = _s09n_extractEvents(fileId, identity, t.textOk ? t.body : "", false,
                                     { events: all, missing: out.missing, topic: topic ? topic.text : "" });
    usage.tokensIn    += call.tokensIn;
    usage.tokensOut   += call.tokensOut;
    usage.tokensThink += call.tokensThink;
    usage.seconds      = Math.round((usage.seconds + call.seconds) * 10) / 10;
    const label = topic ? topic.name : "כללית";
    if (call.error) {
      out.error = call.error;
      out.retry = /429|503/.test(call.error);
      Logger.log("[S09N] ⚠️ השלמה (" + label + ") נכשלה — " + fileId + ": " + call.error);
      return -1;
    }
    const fresh = [];
    call.events.forEach(function (ev) {
      if (ev.summary && !_s09n_isCovered(ev, all.concat(fresh))) fresh.push(ev);
    });
    Logger.log("[S09N] השלמה (" + label + ") — " + fileId + " | הוחזרו " + call.events.length + " | חדשות " + fresh.length);
    out.added   = out.added.concat(fresh);
    all         = all.concat(fresh);
    out.missing = check(all);
    return fresh.length;
  };

  let byTopic = usage.complete === true;
  usage.complete = false;
  if (!byTopic) {
    const n = ask(null);
    byTopic = n >= S09N_COMPLETE_MIN_MORE || (n >= 0 && out.missing.length > 0);
  }
  if (byTopic && !out.error) {
    S09N_COMPLETE_TOPICS.forEach(function (topic) { if (!out.error) ask(topic); });
    if (!out.error) usage.byTopic = true;
  }
  usage.complete = !out.error;
  usage.events   = all.length;
  usage.added    = (usage.added || 0) + out.added.length;
  return out;
}

// האם הפריט כבר מופיע בשורה קיימת מאותה קטגוריה: כל המספרים שלו ורוב המילים שלו נמצאים בסיכום שלה.
// שורת "ביקור רפואי", היסטוריה משפחתית, ושורה ארוכה בהרבה מהפריט — לא נחשבות: הפריט רק מוזכר בהן וצריך שורה משלו.
function _s09n_isCovered(ev, events) {
  const tokens = function (v) { return String(v || "").toLowerCase().match(/\d+(?:\.\d+)?|[a-z\u05D0-\u05EA]{2,}/g) || []; };
  const mine   = tokens(ev.summary);
  if (!mine.length) return true;
  return events.some(function (other) {
    const special = function (re) { return re.test(other.type || "") !== re.test(ev.type || ""); };
    if (other.routing !== ev.routing || special(/ביקור/) || special(/משפחתית/)) return false;
    const has = {};
    const theirs = tokens(other.summary);
    if (mine.length / theirs.length < S09N_COMPLETE_SIZE) return false;
    theirs.forEach(function (w) { has[w] = true; });
    if (mine.some(function (w) { return /^\d/.test(w) && !has[w]; })) return false;
    return mine.filter(function (w) { return has[w]; }).length / mine.length >= S09N_COMPLETE_WORDS;
  });
}

// שורות ניהול_מיילים שחולצו במסלול החדש ואף שורת יומן שלהן לא עברה ל-S13, ועוד צריכות השלמה: בלי השלמה כלל (extract
// בלי complete), או שנשארו חוסרים (S10_MISSING) ועוד לא נשאלו לפי נושאים (byTopic)
function _s09n_completionRows(ss, sheet) {
  const firstRow = SHEET_CONFIG[S09_SOURCE_SHEET].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  if (lastRow < firstRow) return [];
  const journal = ss.getSheetByName(S09_TARGET_SHEETS.events);
  const first   = SHEET_CONFIG[S09_TARGET_SHEETS.events].FIRST_DATA_ROW;
  const state   = {}; // File_ID → "חולץ" אם שורה כלשהי כבר טופלה ב-S13 (I לא ריקה), אחרת "ממתין"
  if (journal.getLastRow() >= first) {
    journal.getRange(first, 1, journal.getLastRow() - first + 1, 12).getValues().forEach(function (r) {
      const id = String(r[11] || "").trim();
      if (id) state[id] = String(r[8] || "").trim() || state[id] === "חולץ" ? "חולץ" : "ממתין";
    });
  }
  const rows = [];
  sheet.getRange(firstRow, 1, lastRow - firstRow + 1, 26).getValues().forEach(function (r, i) {
    if (String(r[12] || "").trim() !== S09N_STATUS_DONE || state[String(r[0] || "").trim()] !== "ממתין") return;
    const identity = _s08_gateIdentity(r[25]);
    if (!identity || !identity.extract) return;
    const missing = String(r[18] || "").trim() === "S10_MISSING";
    if (!identity.extract.complete || (missing && !identity.extract.byTopic)) rows.push(i + firstRow);
  });
  return rows;
}

// השלמת מסמך אחד שכבר חולץ — מוסיף שורות חסרות לסוף היומן; שורות קיימות לא משתנות. מחזיר { success, msg, retry, added }
function _s09n_completeRow(ss, sheet, row, catalog) {
  try {
    const r        = sheet.getRange(row, 1, 1, 27).getValues()[0];
    const fileId   = (r[0] || "").toString().trim();
    const identity = _s08_gateIdentity(r[25]);
    const journal  = ss.getSheetByName(S09_TARGET_SHEETS.events);
    const first    = SHEET_CONFIG[S09_TARGET_SHEETS.events].FIRST_DATA_ROW;
    const existing = journal.getRange(first, 1, journal.getLastRow() - first + 1, 13).getDisplayValues()
      .filter(function (e) { return e[11].trim() === fileId; })
      .map(function (e) {
        return { date: e[0], type: e[1], system: e[2], issuer: e[3], summary: e[4], routing: e[5], quote: e[12] };
      });

    const t    = _s09n_textContext(fileId, (r[23] || "").toString().trim());
    const cat  = catalog || _s10_jgateCatalog(ss);
    const comp = _s09n_completeEvents(fileId, identity, t, existing, cat, identity.extract);
    const j    = _s09n_journalRows(comp.added, fileId, identity, t, cat);
    if (j.rows.length) _s09n_writeJournal(ss, j.rows);
    sheet.getRange(row, 26).setValue(JSON.stringify(identity));
    sheet.getRange(row, 19).setValue(comp.missing.length ? "S10_MISSING" : "");
    sheet.getRange(row, 20).setValue(comp.missing.join(" | "));
    Logger.log("[S09N] השלמה | שורה " + row + " | היו " + existing.length + " | נוספו " + j.rows.length + " | ספק " + j.doubt +
      " | " + (comp.error ? "❌ " + comp.error : "הושלם") + " | חוסרים: " + (comp.missing.join(" | ") || "אין"));
    return {
      success: !comp.error, retry: comp.retry, added: j.rows.length,
      msg: (comp.error ? "⏸ שורה " + row + " — ההשלמה לא הסתיימה, להריץ שוב" : "✅ שורה " + row + " — ההשלמה הסתיימה") +
        "\nשורות שהיו: " + existing.length + " | נוספו: " + j.rows.length + " | מתוכן ממתין ל-Claude: " + j.doubt
    };
  } catch (e) {
    Logger.log("[S09N] שגיאת השלמה שורה " + row + ": " + e.message);
    return { success: false, retry: false, added: 0, msg: "❌ שורה " + row + " — שגיאת השלמה: " + e.message };
  }
}

// כתיבה אחת של כל שורות המסמך לסוף היומן (הכול או כלום — לא נשאר מסמך חצי כתוב)
function _s09n_writeJournal(ss, rows) {
  const target = ss.getSheetByName(S09_TARGET_SHEETS.events);
  const first  = Math.max(target.getLastRow() + 1, SHEET_CONFIG[S09_TARGET_SHEETS.events].FIRST_DATA_ROW);
  const need   = first + rows.length - 1 - target.getMaxRows();
  if (need > 0) target.insertRowsAfter(target.getMaxRows(), need);
  target.getRange(first, 1, rows.length, rows[0].length).setValues(rows);
}

// אצווה למסלול החדש — קודם כל השורות "מאושר" שעברו את השערים, ואז השלמת מסמכים שחולצו בלי השלמה; עד מגבלת הזמן
// (הרצה חוזרת ממשיכה)
const S09N_BATCH_MAX_MS = 240000;

function _s09n_processBatch(ss, sheet) {
  const t0 = Date.now();
  const firstRow = SHEET_CONFIG[S09_SOURCE_SHEET].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  const rows = [];
  if (lastRow >= firstRow) {
    // אותו תנאי כמו _s09n_isNewPath, בקריאה אחת לכל הגליון
    sheet.getRange(firstRow, 1, lastRow - firstRow + 1, 27).getValues().forEach(function (r, i) {
      if ((r[0] || "").toString().trim() && S09N_ENTRY_STATUSES.indexOf((r[12] || "").toString().trim()) !== -1 &&
          _s08_gateIdentity(r[25]) !== null) rows.push(i + firstRow);
    });
  }
  const toComplete = _s09n_completionRows(ss, sheet); // מסמכים שחולצו לפני שהייתה קריאת השלמה, או שההשלמה שלהם נכשלה
  if (rows.length === 0 && toComplete.length === 0) {
    ss.toast("אין מסמכים לחילוץ או להשלמה", "S09 — חילוץ", 5);
    return;
  }
  const catalog = _s10_jgateCatalog(ss);
  let ok = 0, notOk = 0, stoppedAt = 0;
  for (let k = 0; k < rows.length; k++) {
    if (Date.now() - t0 > S09N_BATCH_MAX_MS) { stoppedAt = rows[k]; break; }
    const res = _s09n_processRow(ss, sheet, rows[k], catalog);
    SpreadsheetApp.flush();
    if (res.retry) { stoppedAt = rows[k]; break; }
    if (res.success) ok++;
    else { notOk++; Logger.log("[S09N] " + res.msg); }
  }
  let completed = 0, added = 0, failed = 0;
  for (let k = 0; k < toComplete.length && !stoppedAt; k++) {
    if (Date.now() - t0 > S09N_BATCH_MAX_MS) { stoppedAt = toComplete[k]; break; }
    const res = _s09n_completeRow(ss, sheet, toComplete[k], catalog);
    SpreadsheetApp.flush();
    added += res.added;
    if (res.retry) { stoppedAt = toComplete[k]; break; }
    if (res.success) completed++;
    else failed++;
  }
  const parts = [];
  if (rows.length) parts.push("חולצו " + ok + " מתוך " + rows.length + (notOk ? " | לא חולצו: " + notOk : ""));
  if (toComplete.length) parts.push("הושלמו " + completed + " מתוך " + toComplete.length + " | נוספו " + added + " שורות" +
                                    (failed ? " | לא הושלמו: " + failed : ""));
  if (stoppedAt) parts.push("נעצר לפני שורה " + stoppedAt + " — להריץ שוב");
  Logger.log("[S09N] אצווה — " + parts.join(" | "));
  ss.toast(parts.join(" | "), "S09 — חילוץ", 15);
}

// ══════════════════════════════════════════════════════════════════
// פרומפט המסלול החדש — כללי S09 הקיימים + תעודת זהות + שדות בדיקה
// (#235 נוסח קבוע וערך בלתי אפשרי | #241 תאריך היסטורי ושנה בלבד | #242 מחלה בשני ניסוחים)
// ══════════════════════════════════════════════════════════════════

function _s09n_buildPrompt(fewShotExamples) {
  const systems = typeof S13_BODY_SYSTEMS !== "undefined"
    ? Object.keys(S13_BODY_SYSTEMS).map(function(k) { return '"' + S13_BODY_SYSTEMS[k].nameHe + '"'; }).join(" | ")
    : "";
  const fewShotBlock = _s09_buildFewShotBlock(fewShotExamples);

  const schemaBlock = `{
  "identity": {
    "topic": "",
    "family": "",
    "title": "",
    "issuer": "",
    "date": "",
    "identifier": "",
    "key_values": [""]
  },
  "events": [
    {
      "תאריך_אירוע": "",
      "סוג_אירוע": "",
      "מערכת_רפואית": "",
      "מוסד_רופא": "",
      "סיכום_ממצא": "",
      "קטגוריית_ניתוב": "",
      "ערך": "",
      "טווח": "",
      "ציטוט": ""
    }
  ]
}`;

  const identityRules = `כללי identity (תעודת הזהות של המסמך — חובה בכל מסמך):
- topic — אחד בדיוק מ: ${S09N_TOPICS.map(function(t) { return '"' + t + '"'; }).join(" | ")}. מסמך שעוסק בבריאות המטופל (בדיקה, סיכום, הפניה, מרשם, חוות דעת) = "רפואי". קבלה, חשבונית, תביעת ביטוח, אישור חשבון — לא "רפואי"
- family — סוג המסמך בכמה מילים (למשל "דוח בדיקת דימות", "בדיקת מעבדה", "סיכום ביקור", "סיכום שחרור", "הפניה", "חוות דעת", "דוח פתולוגיה")
- title — הכותרת האמיתית של המסמך, כפי שכתובה בו
- issuer — המוסד או הרופא שהפיק את המסמך
- date — תאריך ביצוע הבדיקה / הניתוח / הביקור, בפורמט DD/MM/YYYY. לא תאריך הדפסה או הורדה
- identifier — מספר מזהה של הבדיקה או הדוח שכתוב במסמך (מספר דוח, מספר הזמנה, מספר דגימה, מספר פתולוגיה). אם אין — ריק
- key_values — עד ${S09N_MAX_KEY_VALUES} ערכים מספריים מהמסמך, כל אחד בדיוק כפי שנכתב (ללא יחידה). אם אין — מערך ריק`;

  const eventRules = `כללי events (רק אם topic="רפואי"; אחרת events ריק):
- events יכיל לפחות רשומה אחת
- כל פריט בשורה נפרדת: כל אבחנה, כל תרופה (עם מינון, תדירות ומשך כפי שנכתבו), כל ניתוח או פעולה, כל ביופסיה, כל טיפול (הקרנות, כימותרפיה, טיפול ביולוגי), כל הפניה וכל תופעת לוואי — שורה משלו. אל תאחד פריטים שונים לשורה אחת ואל תשמיט פריט. חריגים בלבד: (1) תוצאות מעבדה מאותו פאנל ומאותו תאריך — מותר באותה שורה; (2) מדדים חיוניים (גובה, משקל, BMI, לחץ דם, דופק) מאותו תאריך — שורה אחת, סוג_אירוע="מדידת סימנים חיוניים", קטגוריית_ניתוב="בדיקת דם"; (3) מדידות של בדיקת דימות (אקו, MRI, CT, אולטרסאונד) — שורה אחת לכל מבנה או איבר עם כל המדידות שלו, ושורה נפרדת רק למדידה חריגה או לממצא שהרופא התייחס אליו בסיכום
- סיכום ביקור: תמיד שורת "ביקור רפואי" אחת עם סיבת הפנייה, התלונות, ממצאי הבדיקה והתוכנית. כל הפניה (לבדיקה, לרופא, למכון) — שורת "הנחיה" נפרדת. רשימת תרופות, ניתוחים או אבחנות שכתובה בתוך משפט — שורה לכל פריט. אירוע עבר שמוזכר בטקסט החופשי (ביופסיה ותוצאתה, הקרנות, ניתוח, זיהום או סרולוגיה חיובית, תופעת לוואי של תרופה) — שורה משלו עם התאריך שלו
- הבחנה בתוך "מצב רפואי" מול "הנחיה": פרמטרים כמותיים ישירים של הממצא/הקביעה עצמה (כמו אחוז משרה בקביעת
  כושר עבודה, דרגת חומרה) שייכים ל"מצב רפואי" — לעומת הוראות התנהגות/הגבלה (כמו הימנעות ממגע, איסור נהיגה)
  ותנאי מעקב/מנהלה (תוקף, מועד ביקורת הבא) ששייכים ל"הנחיה"
- אם יש כמה תת-נושאים שונים בתוך ההנחיות (למשל גם הגבלה התנהגותית וגם תוקף/מעקב) — שורת "הנחיה" נפרדת לכל תת-נושא
- המלצות והוראות למטופל (תזונה, אורח חיים, תוספים, מעקב, בדיקות המשך) — תמיד שורת "הנחיה" נפרדת, גם כשהן בתוך דוח
  של בדיקה גנטית, בדיקת דם או ממצא אחר. אל תכלול אותן בסיכום_ממצא של שורת הממצא
- רמת נטייה, רגישות או סיכון תועתק בדיוק במילים של המסמך — אל תשנה את הדרגה ואל תחליף את המילה
- קטגוריית_ניתוב חייבת להיות אחד מהערכים הבאים בדיוק: ${S09N_ROUTING.map(function(t) { return '"' + t + '"'; }).join(" | ")}
- תוצאת מעבדה, תרבית, PCR או סרולוגיה — "בדיקת דם", מכל סוג דגימה. ממצא של רופא בבדיקה, מדידה או ממצא של דימות,
  מיפוי או בדיקת תפקוד — "מצב רפואי". ביקור רפואי — "מצב רפואי". "כללי" — רק מידע רפואי שלא מתאים לאף קטגוריה אחרת
- מערכת_רפואית היא מערכת הגוף שהממצא נוגע בה — לעולם לא שם התמחות, מחלקה או סוג בדיקה${systems ? "\n- מערכת_רפואית חייבת להיות אחד מהערכים הבאים בדיוק: " + systems : ""}
- דוגמאות: MRI של הערמונית → "מערכת הרבייה"; בדיקה פתולוגית של בלוטת התריס → "המערכת האנדוקרינית"
- גידול ממאיר וגרורות שלו — מערכת האיבר שבו התחיל הגידול (סרטן הכליה, גם גרורתי → "מערכת השתן"). ממצא דימות באיבר
  מסוים — המערכת של אותו איבר
- אם מערכת הגוף אינה ברורה — "מערכת כללית"
- תאריכים חובה בפורמט DD/MM/YYYY עם קו נטוי (/) בלבד
- תאריך_אירוע = תאריך ביצוע הבדיקה / הניתוח / הביקור, לא תאריך הדפסה
- אירוע היסטורי (ניתוח, אבחנה או טיפול בעבר) שיש לו תאריך במסמך — תאריך_אירוע הוא התאריך הזה, לא תאריך המסמך.
  אם מופיעה רק שנה — כתוב 01/01/YYYY. אם אין תאריך — תאריך המסמך. לעולם אל תנחש תאריך
- הבחנה בין אירוע עיקרי למחלת רקע: מחלה שהמסמך מזכיר רק כרקע או היסטוריה (תחת "מחלות רקע", "אבחנות קודמות",
  "Background Problems", "Past History"), ואינה הנושא שבגללו נכתב המסמך ואינה אבחנה חדשה בו — סוג_אירוע="מחלת רקע"
  בדיוק, וקטגוריית_ניתוב="מצב רפואי". סיכום_ממצא = שם המחלה ומצבה כפי שנכתב, בלי לתאר אותה כממצא חדש
- מחלה שמופיעה באותו מסמך בשני ניסוחים (למשל בעברית ברשימה ובאנגלית בטבלת אבחנות: "יל"ד" ו-"ESSENTIAL HYPERTENSION")
  — שורה אחת בלבד
- ממצא תקין (למשל "NORMAL LV FUNCTION", "תפקוד תקין") אינו מחלת רקע
- הכלל חל על מחלות בלבד — תרופות קבועות מרשימת הרקע נשארות "מרשם תרופה"
- היסטוריה ורקע — כל נושא כשורה נפרדת עם קטגוריית_ניתוב="מצב רפואי":
  * סוג_אירוע="היסטוריה משפחתית" — מחלות אצל קרובי דם בלבד (הורים, אחים, ילדים, סבים, דודים, בני דודים). לא בן/בת
    הזוג ולא משפחתם. משפט שלילה מפורש ("ללא סיפור משפחתי") הוא מידע — חלץ אותו כפי שנכתב
  * סוג_אירוע="אורח חיים" — עישון, אלכוהול, פעילות גופנית — כפי שנכתב, כולל כמות ושנים
  * סוג_אירוע="חיסון" — שורה לכל חיסון; תאריך_אירוע = תאריך החיסון אם צוין
  * סוג_אירוע="מכשור ושתלים" — קוצב, סטנט, טבעת קיבה, תותב, שתל, כולל אם הוסר; המכשיר, האיבר ומתי
  * המלצה לשנות הרגל היא "הנחיה" — לא "אורח חיים"
  * אל תחלץ סעיף שאינו מופיע במסמך
- חלץ רק מידע על המטופל עצמו. מידע על קרובי דם נכנס רק כ"היסטוריה משפחתית"
- אל תחלץ הסבר כללי או ספרותי שאינו ממצא אצל המטופל (שכיחות באוכלוסייה, הסבר על דרכי תורשה)
- אל תחלץ נוסח קבוע של המוסד: הסתייגות משפטית, אזהרה כללית ("קריאת המידע ללא ליווי הרופא המטפל..."),
  הפניה כללית לרופא המטפל, פרטי קשר, פרסומות
- אל תחלץ פרטים טכניים של ביצוע הבדיקה: איכות ההדמיה, אזור הסריקה, חומר ניגוד, חומר רדיואקטיבי ומינונו, קיום הפניה
  ממוחשבת, שם המחלקה המפנה
- תרופה שכתובה בעברית — הוסף בסוגריים את השם באנגלית אם הוא ידוע לך בוודאות (למשל "אוזמפיק (OZEMPIC)")
- ערך בלתי אפשרי (למשל אחוז מעל 100) או ערך שלא ברור לאיזה שדה הוא שייך — אל תשבץ אותו לפי ניחוש
- אל תמציא מידע שאינו במסמך

שדות בדיקה בכל שורת אירוע (לבקרה בלבד):
- ערך — המספר העיקרי של השורה, בדיוק כפי שנכתב במסמך ובאותו סדר (למשל "4.8*4.4*5.6"). אם אין מספר — ריק
- טווח — טווח הייחוס של הערך כפי שנכתב (למשל "96-200"). אם אין — ריק
- ציטוט — ציטוט מדויק מהמסמך, עד 200 תווים, שעליו מבוססת השורה (חייב לכלול את הערך אם יש).
  בשורת "ביקור רפואי" — מתוך התלונות או הסיכום, לא מהכותרת או מהחתימה`;

  return `אתה רופא מומחה שקורא מסמך ומחלץ ממנו מידע מובנה.
קרא את כל המסמך המצורף, כולל טבלאות, מדידות, הערות שוליים וכתב יד.
${fewShotBlock}
החזר JSON בלבד (ללא טקסט נוסף) במבנה הבא:
${schemaBlock}

${identityRules}

${eventRules}`;
}

// ══════════════════════════════════════════════════════════════════
// [#293 — שערי היומן, חלופה ג שלב 1] קריאת חילוץ בלי זהות (נקראת מ-_s09n_buildJournal)
// הזהות (כותרת, מנפיק, תאריך, סוג) מגיעה משער מ2 כנתון קלט; הקריאה מחזירה אירועים בלבד.
// כללי האירועים נלקחים מהוראת המסלול החדש הקיימת (_s09n_buildPrompt) — מקור אחד, בלי שכפול.
// מחזיר { events, source, seconds, tokensIn, tokensOut, tokensThink, error } — לא כותב לגליון.
// ══════════════════════════════════════════════════════════════════

const S09N_EVENTS_MAX_TEXT = 100000; // תווים מטקסט המתאם, כשאין קובץ מקורי נתמך

function _s09n_buildEventsPrompt(identity, fewShotExamples) {
  const full   = _s09n_buildPrompt(fewShotExamples);
  const marker = "כללי events (רק אם topic=\"רפואי\"; אחרת events ריק):";
  const at     = full.indexOf(marker);
  if (at === -1) throw new Error("NO_EVENT_RULES: כללי האירועים לא נמצאו בהוראת המסלול החדש");
  const eventRules   = "כללי events:" + full.substring(at + marker.length);
  const fewShotBlock = _s09_buildFewShotBlock(fewShotExamples);
  const id  = identity || {};
  const val = function (v) { return v ? String(v) : "לא ידוע"; };

  const schemaBlock = `{
  "events": [
    {
      "תאריך_אירוע": "",
      "סוג_אירוע": "",
      "מערכת_רפואית": "",
      "מוסד_רופא": "",
      "סיכום_ממצא": "",
      "קטגוריית_ניתוב": "",
      "ערך": "",
      "טווח": "",
      "ציטוט": ""
    }
  ]
}`;

  return `אתה רופא מומחה שקורא מסמך רפואי ומחלץ ממנו מידע מובנה.
קרא את כל המסמך המצורף, כולל טבלאות, מדידות, הערות שוליים וכתב יד.

נתוני הזהות של המסמך (נקבעו ונבדקו בשלב קודם — אל תחלץ אותם מחדש):
- סוג המסמך: ${val(id.family)}
- כותרת: ${val(id.title)}
- מנפיק: ${val(id.issuer)}
- תאריך המסמך: ${val(id.date)}
${fewShotBlock}${fewShotBlock ? "חשוב: הדוגמאות לקוחות ממסמכים אחרים — אל תעתיק מהן פריטים. חלץ רק מה שכתוב במסמך המצורף.\n" : ""}
החזר JSON בלבד (ללא טקסט נוסף) במבנה הבא:
${schemaBlock}

${eventRules}`;
}

// [Task #293] תוספת להוראת החילוץ בקריאת השלמה: השורות שכבר חולצו, ורמזים משער י4 (שמות שבטקסט ואין להם שורה)
function _s09n_buildCompletionBlock(done) {
  const list = done.events.map(function (e, i) {
    return (i + 1) + ". " + [e.date, e.type, e.routing, e.summary].join(" | ");
  }).join("\n");
  return `

קריאת השלמה — המשימה הפעם שונה: המסמך כבר חולץ פעם אחת, והחילוץ השמיט פריטים. אלה השורות שכבר קיימות:
${list}
${done.missing.length ? "\nבדיקה אוטומטית מצאה בטקסט פריטים שאולי אין להם שורה (לבדוק מול המסמך; להתעלם ממה שאינו מידע על המטופל):\n" + done.missing.join("\n") + "\n" : ""}
עבור על המסמך מההתחלה עד הסוף, סעיף אחר סעיף ושורה אחר שורה (תרופות קבועות, מחלות רקע, ניתוחים, ביופסיות,
תוצאות מעבדה, מדידות, כל ממצא בפענוח או בסיכום, הרגלים, היסטוריה משפחתית, המלצות והפניות), והחזר ב-events רק
פריטים שאין להם שורה ברשימה, לפי כל הכללים שלמעלה.
- פריט שמוזכר רק בתוך שורת "ביקור רפואי" — עדיין חסר לו שורה משלו
- פריט שכבר יש לו שורה, גם בניסוח אחר, בשפה אחרת או בקיצור — אל תחזיר שוב
- ממצא דימות תקין או "ללא שינוי" שהרופא כתב במפורש — הוא פריט, החזר אותו אם אין לו שורה
- אם לא חסר דבר — החזר {"events": []}. אל תמציא פריטים כדי למלא את הרשימה${done.topic ? "\n\nבקריאה הזו החזר " + done.topic + ". פריטים מסוג אחר — אל תחזיר." : ""}`;
}

// [#293 — שלב 2, ניסוי קודים] הוראת חילוץ עם קידוד בקריאה אחת (זרוע א) — במצב בדיקה בלבד.
// הכללים, הקטלוגים והדוגמאות המאומתות נלקחים מהוראת S13 הקיימת (_s13_buildPrompt) — בלי שכפול:
// בונים קבוצה מדומה עם כל קטגוריות הניתוב (כדי שכל קטעי הכללים ייכללו), וחותכים את הקטע שבין
// "כללים:" לבין רשימת השורות. דוגמאות S16 של אותו מסמך לא נכללות (כמו ב-S13).
const S09N_CODED_ROUTINGS = ["מצב רפואי", "ניתוח/פעולה רפואית", "בדיקת דם", "בדיקה גנטית", "מרשם תרופה", "הנחיה"];

function _s09n_buildCodedPrompt(identity, fewShotExamples, fileId) {
  const base    = _s09n_buildEventsPrompt(identity, fewShotExamples);
  const catalog = _s13_loadCatalog();
  if (catalog) catalog.examples = _s13_loadVerifiedExamples(SpreadsheetApp.getActiveSpreadsheet(), fileId);
  const dummy = {
    fileId: fileId,
    rows: S09N_CODED_ROUTINGS.map(function (r) {
      return { routingCategory: r, eventDate: "", eventType: "", medicalSystem: "", issuer: "", summary: "" };
    })
  };
  const s13  = _s13_buildPrompt(dummy, null, catalog);
  const from = s13.indexOf("כללים:");
  const to   = s13.indexOf("\n--- שורה 1 (rowIndex=0) ---");
  if (from === -1 || to === -1 || to < from) throw new Error("NO_S13_RULES: כללי S13 לא נמצאו בהוראה");
  const schemas = S09N_CODED_ROUTINGS.map(function (r) {
    return "- " + r + ": " + _s13_getSchemaBlock(r);
  }).join("\n");

  return base + `

קידוד (חובה בכל רשומה): לכל רשומה ב-events הוסף שדה "קודים" — אובייקט JSON לפי הסכימה של קטגוריית_ניתוב
של אותה רשומה (סכימות למטה), לפי הכללים והקטלוגים שלהלן. בכללים: "השורה" ו-Summary = סיכום_ממצא של הרשומה,
Routing_Category = קטגוריית_ניתוב, Event_Type = סוג_אירוע, Issuer = מוסד_רופא.
סכימת "קודים" לפי קטגוריית_ניתוב:
${schemas}

` + s13.substring(from, to);
}

// coded = true — זרוע א של ניסוי הקודים: אותה קריאה, עם קידוד (ev.codes); אחרת — שלב 1 ללא שינוי
// done = { events, missing } — קריאת השלמה: מוחזרים רק פריטים שאין להם שורה (בלי דוגמאות למידה)
function _s09n_extractEvents(fileId, identity, adapterText, coded, done) {
  const res = { events: [], source: "", seconds: 0, tokensIn: 0, tokensOut: 0, tokensThink: 0, error: "" };
  const t0 = Date.now();
  try {
    let part = _s09_fetchOriginalPart(fileId);
    if (part) {
      res.source = "קובץ מקורי";
    } else {
      const txt = String(adapterText || "").substring(0, S09N_EVENTS_MAX_TEXT);
      if (!txt.trim()) throw new Error("NO_INPUT: אין קובץ מקורי נתמך ואין טקסט מתאם");
      res.source = "טקסט מתאם";
      part = { text: "טקסט המסמך:\n" + txt };
    }
    const fewShot = done ? [] : _s09_fetchFewShotExamples(SpreadsheetApp.getActiveSpreadsheet());
    const prompt  = done ? _s09n_buildEventsPrompt(identity, fewShot) + _s09n_buildCompletionBlock(done) : coded ? _s09n_buildCodedPrompt(identity, fewShot, fileId) : _s09n_buildEventsPrompt(identity, fewShot);
    res.promptChars = prompt.length;
    let result = _s09n_callGemini(prompt, part);
    // JSON שבור גם אחרי רשת הביטחון — ניסיון חוזר אחד (כמו במסלול החדש)
    if (!result && _s09_lastFailReason === "JSON_PARSE") result = _s09n_callGemini(prompt, part);
    const u = _s09n_lastUsage || {};
    res.tokensIn    = u.promptTokenCount || 0;
    res.tokensOut   = u.candidatesTokenCount || 0;
    res.tokensThink = u.thoughtsTokenCount || 0;
    if (!result) throw new Error("PARSE_" + (_s09_lastFailReason || "UNKNOWN"));

    const str = function (v) { return v === undefined || v === null ? "" : String(v).trim(); };
    // בקריאת השלמה Gemini עשוי להחזיר מערך ישיר במקום { events }
    res.events = (Array.isArray(result) ? result : Array.isArray(result.events) ? result.events : []).map(function (e) {
      return {
        date:    _s09n_normalizeDate(str(e["תאריך_אירוע"])), // בלי השלמה מתאריך המסמך — שער י1 בודק (1.6)
        type:    str(e["סוג_אירוע"]),
        system:  str(e["מערכת_רפואית"]),
        issuer:  str(e["מוסד_רופא"]),
        summary: str(e["סיכום_ממצא"]),
        routing: str(e["קטגוריית_ניתוב"]),
        value:   str(e["ערך"]),
        range:   str(e["טווח"]),
        quote:   str(e["ציטוט"]),
        codes:   coded ? (e["קודים"] || null) : undefined
      };
    });
  } catch (e) {
    res.error = e.message;
  }
  res.seconds = Math.round((Date.now() - t0) / 100) / 10;
  return res;
}

// ══════════════════════════════════════════════════════════════════
// קריאת Gemini — מסמך מקורי + "חשיבה" (S09N_THINKING_BUDGET), JSON בלבד
// ══════════════════════════════════════════════════════════════════

function _s09n_callGemini(prompt, originalPart) {
  _s09_lastFailReason = "";
  _s09n_lastUsage = null;
  let raw = null;
  try {
    const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
    const url    = "https://generativelanguage.googleapis.com/v1beta/models/" +
                   S09_GEMINI_MODEL + ":generateContent?key=" + apiKey;
    const payload = {
      contents: [{ parts: [originalPart, { text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
        maxOutputTokens: 32768,
        thinkingConfig: { thinkingBudget: S09N_THINKING_BUDGET }
      }
    };
    const response = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    const responseCode = response.getResponseCode();
    const bodyText     = response.getContentText();
    if (responseCode !== 200) {
      _s09_lastFailReason = "HTTP_" + responseCode;
      Logger.log("[S09N] שגיאת HTTP מ-Gemini — קוד: " + responseCode + " | " + bodyText.substring(0, 1000));
      return null;
    }

    const json = JSON.parse(bodyText);
    _s09n_lastUsage = json.usageMetadata || null;
    const candidate = json.candidates && json.candidates[0];
    if (!candidate) {
      _s09_lastFailReason = "NO_CANDIDATE";
      Logger.log("[S09N] Gemini לא החזיר candidates — promptFeedback: " + JSON.stringify(json.promptFeedback || {}));
      return null;
    }
    if (candidate.finishReason && candidate.finishReason !== "STOP") {
      _s09_lastFailReason = candidate.finishReason;
      Logger.log("[S09N] finishReason לא תקין: " + candidate.finishReason);
      return null;
    }

    // חלקי "חשיבה" (thought) מסוננים — נלקח חלק הטקסט האחרון של התשובה עצמה
    const parts = (candidate.content && candidate.content.parts) || [];
    const textPart = parts.filter(function(p) { return p.text && !p.thought; }).pop();
    if (!textPart) {
      _s09_lastFailReason = "NO_TEXT_PART";
      Logger.log("[S09N] אין חלק טקסט בתשובה — " + JSON.stringify(candidate).substring(0, 1000));
      return null;
    }

    raw = textPart.text.replace(/```json/g, "").replace(/```/g, "").trim();
    try {
      return JSON.parse(raw);
    } catch (parseErr) {
      // [#293] רשת ביטחון — שתי שבירות JSON ידועות של Gemini, רצה רק אחרי כשל:
      // (1) גרשיים עבריים לא מסומנים (ד"ר, מ"מ, ז"ל) ← ״ — אותו תיקון כמו בפיילוט (qa293e3_parseLoose_);
      // (2) פסיק מיותר לפני } או ] (פסיק אחרי השדה האחרון ברשומה) — נמחק.
      const fixed = raw.replace(/([\u0590-\u05FF])"([\u0590-\u05FF])/g, "$1\u05F4$2")
                       .replace(/,(\s*[}\]])/g, "$1");
      try {
        const fixedObj = JSON.parse(fixed);
        Logger.log("[S09N] JSON תוקן ברשת הביטחון (גרשיים עבריים / פסיק מיותר)");
        return fixedObj;
      } catch (gershErr) { /* ממשיך לחיתוך סוגריים */ }
      const firstBrace = fixed.indexOf("{");
      const lastBrace  = fixed.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        try {
          return JSON.parse(fixed.substring(firstBrace, lastBrace + 1));
        } catch (innerErr) { /* ממשיך לשגיאה למטה */ }
      }
      _s09_lastFailReason = "JSON_PARSE";
      // [#293] רישום מיקום השבירה — 150 תווים לפני ואחרי, במקום רק תחילת התשובה
      const posMatch = /position (\d+)/.exec(parseErr.message || "");
      const pos      = posMatch ? Number(posMatch[1]) : -1;
      Logger.log("[S09N] JSON.parse נכשל — " + parseErr.message + " | אורך: " + raw.length +
                 (pos >= 0 ? " | סביב מיקום השבירה: " + raw.substring(Math.max(0, pos - 150), pos + 150)
                           : " | raw (1000 תווים ראשונים): " + raw.substring(0, 1000)));
      return null;
    }

  } catch (e) {
    _s09_lastFailReason = "EXCEPTION";
    Logger.log("[S09N] שגיאת Gemini: " + e.message + (raw ? " | raw: " + raw.substring(0, 1000) : ""));
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// ניקוי תעודת הזהות — נושא מתוך רשימה סגורה, תאריך מנורמל, ערכים כמחרוזות
// ══════════════════════════════════════════════════════════════════

function _s09n_cleanIdentity(id) {
  const str = function(v) { return v === undefined || v === null ? "" : String(v).trim(); };
  const topic = str(id.topic);
  const values = (Array.isArray(id.key_values) ? id.key_values : [])
    .map(str).filter(function(v) { return v !== ""; }).slice(0, S09N_MAX_KEY_VALUES);
  return {
    topic:      S09N_TOPICS.indexOf(topic) !== -1 ? topic : "אחר",
    family:     str(id.family),
    title:      str(id.title),
    issuer:     str(id.issuer),
    date:       _s09n_normalizeDate(str(id.date)),
    identifier: str(id.identifier),
    key_values: values
  };
}

// ══════════════════════════════════════════════════════════════════
// נורמליזציית תאריך — DD/MM/YYYY; נקודות ומקפים → קו נטוי; ספרה בודדת → אפס מוביל;
// שנה בלבד (YYYY) → 01/01/YYYY (#241). ערך אחר מוחזר כמו שהוא (ייתפס בבדיקת P3).
// ══════════════════════════════════════════════════════════════════

function _s09n_normalizeDate(dateStr) {
  const s = (dateStr === undefined || dateStr === null) ? "" : String(dateStr).trim();
  if (!s) return "";
  if (/^\d{4}$/.test(s)) return "01/01/" + s;
  const m = s.match(/^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{4})$/);
  if (!m) return s;
  return m[1].padStart(2, "0") + "/" + m[2].padStart(2, "0") + "/" + m[3];
}

// ══════════════════════════════════════════════════════════════════
// כתיבת תעודת הזהות לניהול_מיילים — I כותרת, J מנפיק, K תאריך, L קטגוריה, Z תעודה (JSON)
// ══════════════════════════════════════════════════════════════════

function _s09n_writeIdentity(sheet, row, identity) {
  sheet.getRange(row, 9).setValue(identity.title);
  sheet.getRange(row, 10).setValue(identity.issuer);
  // התאריך נכתב כטקסט DD/MM/YYYY (כמו S04) — אובייקט תאריך של חצות בשעון הסקריפט הוצג
  // בגליון באזור הזמן של הגליון כיום הקודם (נמצא בבדיקה: 03/12 הוצג 02/12)
  sheet.getRange(row, 11).setValue(identity.date);
  sheet.getRange(row, 12).setValue(identity.topic);
  // [#293] מצב חיתוך — התעודה לא גולשת לעמודה AA ולא מגדילה את גובה השורה (שורה חדשה לא תמיד יורשת עיצוב)
  sheet.getRange(row, 26).setValue(JSON.stringify(identity)).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
}

// ══════════════════════════════════════════════════════════════════
// שער כפולים — השוואה לכל שאר השורות בניהול_מיילים
// וטו: אותו תאריך (עמודה K, או התאריך מופיע בתעודת הזהות בעמודה Z של שורה מהמסלול החדש)
// ראיה: המזהה, או לפחות 80% מהערכים (מינימום 3), מופיעים בטקסט של השורה האחרת —
//       תעודת הזהות (Z) בשורה מהמסלול החדש, או קובץ ה-TXT של S06 (X) בשורה ישנה
// מחזיר { row, fileId, reason } או null
// ══════════════════════════════════════════════════════════════════

function _s09n_findDuplicate(sheet, row, identity) {
  if (!identity.date) return null;
  const m = identity.date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const dateForms = [m[1] + "/" + m[2] + "/" + m[3], m[1] + "." + m[2] + "." + m[3], m[1] + "-" + m[2] + "-" + m[3]];

  const values = _s09n_dupNumbers(identity.key_values);
  const ident  = identity.identifier.replace(/\s+/g, "");

  const firstData = (SHEET_CONFIG[S09_SOURCE_SHEET] && SHEET_CONFIG[S09_SOURCE_SHEET].FIRST_DATA_ROW) || 5;
  const lastRow   = sheet.getLastRow();
  if (lastRow < firstData) return null;
  const data = sheet.getRange(firstData, 1, lastRow - firstData + 1, 27).getValues();
  const tz   = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); // אזור הזמן של הגליון — כמו התצוגה בעמודה K

  // [#293] חשד כפילות שבוטל ידנית בחלון S08 — הכפתור כותב ב-V של שתי השורות "נבדק ידנית — לא
  // רלוונטי (כפול)". שורה אחרת שמסומנת כך, כשגם השורה הנוכחית מסומנת כך — מדלגים עליה (בלי לולאה).
  const dismissText = "נבדק ידנית — לא רלוונטי (כפול)";
  const selfV = (row >= firstData && row <= lastRow) ? (data[row - firstData][21] || "").toString() : "";
  const selfDismissed = selfV.indexOf(dismissText) !== -1;

  for (let i = 0; i < data.length; i++) {
    const r = firstData + i;
    if (r === row) continue;
    const otherId = (data[i][0] || "").toString().trim();
    if (!otherId) continue;
    if (selfDismissed && (data[i][21] || "").toString().indexOf(dismissText) !== -1) continue;

    // וטו — אותו תאריך: עמודה K, או (בשורה של המסלול החדש) התאריך מופיע בתעודת הזהות בעמודה Z
    const k = data[i][10];
    const otherDate = k instanceof Date ? Utilities.formatDate(k, tz, "dd/MM/yyyy") : _s09n_normalizeDate((k || "").toString());
    let text = (data[i][25] || "").toString();
    const vetoDate = otherDate === dateForms[0] ||
      (text !== "" && dateForms.some(function(f) { return text.indexOf(f) !== -1; }));
    if (!vetoDate) continue;

    // ראיה — טקסט להשוואה: תעודת הזהות (Z) בשורה של המסלול החדש; בשורה ישנה (Z ריק)
    // קובץ ה-TXT של S06 (עמודה X) — נקרא מהדרייב רק לשורות שעברו את הווטו
    if (!text) {
      const txtUrl = (data[i][23] || "").toString().trim();
      text = txtUrl ? (_s09_fetchTxtContent(txtUrl) || "") : "";
      if (!text) {
        Logger.log("[S09N] שער כפולים — שורה " + r + " באותו תאריך, אבל אין טקסט להשוואה (Z ו-TXT ריקים)");
        continue;
      }
    }

    if (ident.length >= 5 && text.replace(/\s+/g, "").indexOf(ident) !== -1) {
      return { row: r, fileId: otherId, reason: "אותו תאריך (" + identity.date + ") ואותו מזהה (" + identity.identifier + ")" };
    }
    if (values.length >= S09N_DUP_MIN_VALUES) {
      const found = values.filter(function(v) { return text.indexOf(v) !== -1; }).length;
      if (found / values.length >= S09N_DUP_VALUE_RATIO) {
        return { row: r, fileId: otherId, reason: "אותו תאריך (" + identity.date + ") ו-" + found + " מתוך " + values.length + " ערכים זהים" };
      }
    }
  }
  return null;
}

// ערכים להשוואת כפולים — רק מספרים משמעותיים (שתי ספרות לפחות או נקודה עשרונית), בלי כפילויות
function _s09n_dupNumbers(keyValues) {
  const seen = {};
  const out = [];
  keyValues.forEach(function(v) {
    (String(v).match(/\d+(?:\.\d+)?/g) || []).forEach(function(n) {
      if ((n.length >= 2 || n.indexOf(".") !== -1) && !seen[n]) { seen[n] = true; out.push(n); }
    });
  });
  return out;
}

// ══════════════════════════════════════════════════════════════════
// בדיקות ספק לשורת אירוע — מחזיר מערך סיבות; ריק = אין ספק
// P1 קטגוריה מחוץ לרשימה | P2 מערכת גוף מחוץ לרשימה | P3 תאריך חסר / לא בפורמט / לא סביר |
// P4 ערך עם כמה מידות | P5 ערך לא מספרי | P6 ערך מחוץ לטווח ולא מתואר כחריג | P7 ערך לא בציטוט
// ══════════════════════════════════════════════════════════════════

function _s09n_checkEvent(ev) {
  const reasons = [];
  if (S09N_ROUTING.indexOf(ev.routing) === -1) reasons.push("P1 קטגוריה מחוץ לרשימה");

  if (typeof S13_BODY_SYSTEMS !== "undefined") {
    const systems = Object.keys(S13_BODY_SYSTEMS).map(function(k) { return S13_BODY_SYSTEMS[k].nameHe; });
    if (systems.indexOf(ev.system) === -1) reasons.push("P2 מערכת גוף מחוץ לרשימה");
  }

  const m = ev.date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) reasons.push("P3 תאריך חסר או לא בפורמט");
  else {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (Number(m[2]) > 12 || Number(m[1]) > 31 || Number(m[3]) < 1930 || d > new Date()) reasons.push("P3 תאריך לא סביר");
  }

  const value = ev.value;
  if (value) {
    if (/\d\s*[*x×X]\s*\d/.test(value)) reasons.push("P4 ערך עם כמה מידות");
    if (!/\d/.test(value)) reasons.push("P5 ערך לא מספרי");

    // P6 — רק בשורה של מדידה אחת: בשורה עם כמה מדידות לא ידוע לאיזו מהן שייך הטווח
    const range  = ev.range.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/);
    const single = (ev.summary.match(/\d+(?:\.\d+)?/g) || []).length <= 2;
    if (range && single && /^-?\d+(\.\d+)?$/.test(value) &&
        !/חריג|גבוה|נמוך|מעל|מתחת|מוגבר|מופחת|high|low|abnormal/i.test(ev.summary)) {
      const v = Number(value), lo = Number(range[1]), hi = Number(range[2]);
      const inRange = [v, v * 10, v / 10].some(function(x) { return x >= lo && x <= hi; });
      if (!inRange) reasons.push("P6 ערך מחוץ לטווח ולא מתואר כחריג");
    }

    // P7 — הציטוט מוגבל ל-200 תווים; מספר שלא נכנס לציטוט אבל כתוב במסמך (docNums) אינו ספק
    const nums = value.match(/\d+(?:\.\d+)?/g) || [];
    if (!ev.quote || !nums.every(function(n) { return ev.quote.indexOf(n) !== -1 || (ev.docNums && ev.docNums[n]); })) {
      reasons.push("P7 ערך לא מופיע בציטוט");
    }
  }
  return reasons;
}

// ══════════════════════════════════════════════════════════════════
// כתיבה ליומן_אירועים_רפואי — 12 עמודות כמו המסלול הישן; H = "מאומת" או "ממתין ל-Claude: סיבות"
// ══════════════════════════════════════════════════════════════════

function _s09n_writeEvents(ss, events, identity, fileId) {
  const target = ss.getSheetByName(S09_TARGET_SHEETS.events);
  const str = function(v) { return v === undefined || v === null ? "" : String(v).trim(); };
  const counts = { total: 0, verified: 0, doubt: 0 };

  events.forEach(function(e) {
    const ev = {
      date:    _s09n_normalizeDate(str(e["תאריך_אירוע"])) || identity.date,
      type:    str(e["סוג_אירוע"]),
      system:  str(e["מערכת_רפואית"]) || "מערכת כללית",
      issuer:  str(e["מוסד_רופא"]) || identity.issuer,
      summary: str(e["סיכום_ממצא"]),
      routing: str(e["קטגוריית_ניתוב"]),
      value:   str(e["ערך"]),
      range:   str(e["טווח"]),
      quote:   str(e["ציטוט"])
    };
    const reasons = _s09n_checkEvent(ev);
    const validation = reasons.length ? S09N_STATUS_CLAUDE + ": " + reasons.join("; ") : S09N_VERIFIED;

    target.appendRow([
      ev.date,
      ev.type,
      ev.system,
      ev.issuer,
      ev.summary,
      ev.routing,
      "",          // G = S_Row — מחושב ע"י כפתור "רענן שורות"
      validation,  // H = Validation_Status
      "",          // I = Extraction_Status — S13
      "",          // J = Duplicate_Flag
      "",          // K = Duplicate_Target_Ref
      fileId       // L = File_ID
    ]);

    counts.total++;
    if (reasons.length) counts.doubt++; else counts.verified++;
    if (reasons.length) Logger.log("[S09N] ספק — " + ev.summary.substring(0, 60) + " | " + reasons.join("; "));
  });
  return counts;
}