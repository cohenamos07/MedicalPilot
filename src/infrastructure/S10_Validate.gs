/**
 * MedicalPilot — S10_Validate.gs
 * @version 2.2.0 | @updated 23/12/2026 21:58 | @service S10
 * @git https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S10_Validate.gs
 * @description שערי היומן (י1 מבנה, י2 נאמנות למסמך, י4 שלמות — _s10_jgate*, נקראים מ-S09 לפני הכתיבה ליומן),
 *              וחלון תור Claude, אימות ולמידה של אירועים רפואיים שחולצו על ידי S09.
 *              פותח Dialog לעריכה, אישור ולמידה של שדות מחולצים —
 *              עובד אך ורק על יומן_אירועים_רפואי, ברמת תת-אירוע (שורה בודדת). החלון מציג סיבת
 *              ספק, ציטוט וחוסרים אפשריים (S10_MISSING), ומאפשר להוסיף שורה לפריט חסר.
 * @impacts קריאה: יומן_אירועים_רפואי; ניהול_מיילים (S, T — חוסרים); מיפוי_קודים (תרופות BA-BF, מעבדה BG-BL).
 *          כתיבה: דוגמאות_למידה_S10 (סכימה שטוחה, שורה לכל אירוע) +
 *          עמודה H (Validation_Status="מאומת") ביומן_אירועים_רפואי, ברמת
 *          השורה הבודדת בלבד — לא ברמת כל האירועים של אותו מסמך; הוספת שורה לפריט חסר (s10_addMissingRow).
 *          כתיבה/עדכון: מיפוי_קודים (קטלוג קודי אירוע) — דרך כפתור נפרד
 *          בסייד-בר, ללא קשר לאישור/עדכון-ולמידה/למידה-יזומה (Task #209).
 *          מיפוי_קודים — כתיבה רק בתוך בלוק אירועים
 *          E-I (מבנה 6 בלוקים, task215a) — לא ברמת הגליון כולו.
 *          תלויות: S10_Sidebar.html, COLUMN_MAP.gs.
 *          ניהול_מיילים S, T — ניקוי אחרי טיפול בחוסרים (s10_closeMissing).
 *          מופעל מהאייקון "S10 שערי יומן ותור Claude" בגליון יומן_אירועים_רפואי (ViewEngine.gs).
 * @callers ViewEngine.gs (runS10ViewIconEvents), S10_Sidebar.html, S09_ExtractMedical.gs (_s10_jgate*)
 * @functions showS10Sidebar, _s10_buildPayload, _s10_calcSplitIndex,
 *            _s10_fetchTxtUrl, s10_loadRowData, s10_loadRowByNumber,
 *            s10_loadSiblingRow, s10_fetchTxtContent, s10_approve,
 *            s10_updateAndLearn, s10_learnOnly, s10_delete,
 *            _s10_fieldValue, _s10_saveToLearning, _s10_getCurrentPayload,
 *            _s10_saveEventCodeToMap, s10_saveEventCode, _s10_sourceRow, _s10_docMissing,
 *            s10_addMissingRow, s10_closeMissing, S10_JGATE (קבוע), _s10_jgateDate, _s10_jgateNumbers,
 *            _s10_jgateCatalog, _s10_jgateHasName, _s10_jgatePages, _s10_jgateWords, _s10_jgateEvent, _s10_jgateDoc
 * @changes [v2.2.0] Task #293 — שערי היומן, ציטוט, חוסרים ותור Claude
 */
// ══════════════════════════════════════════════════════════════════
// קבועים
// ══════════════════════════════════════════════════════════════════

const S10_LEARNING_SHEET  = "דוגמאות_למידה_S10"; // [v2.0.0 — Task 185] גליון חדש, סכימה שטוחה
const S10_SOURCE_SHEET    = "ניהול_מיילים";

// מבנה כל גליון יעד:
// fileIdCol  — עמודת File_ID בגליון
// sourceCol  — עמודת Source_URL בגליון
// fields     — שדות הניתנים לאימות ועריכה: { label, col }
// [v2.0.0 — Task 185] S09 כותב כעת רק ל-יומן_אירועים_רפואי — 5 הקונפיגורציות
// האחרות (תרופות_קבועות/יומן_מצב_רפואי/בדיקות_דם/בדיקות_גנטיות/
// הנחיות_רפואיות_ומשימות) הוסרו — S09 כבר לא כותב אליהן, יאוכלסו ע"י S13.
const S10_SHEET_CONFIG = {
  "יומן_אירועים_רפואי": {
    icon:      "🏥",
    fileIdCol: 12,
    sourceCol: 6,
    citationCol: 13,        // [Task #293 רכיב 5] Source_Citation — הציטוט מהמסמך, לתצוגה בחלון
    validationStatusCol: 8, // [Task 185] Validation_Status — נכתב ב-approve/updateAndLearn/learnOnly
    fields: [
      { label: "תאריך אירוע",     col: 1 },
      { label: "סוג אירוע",       col: 2 },
      { label: "מערכת רפואית",    col: 3 },
      { label: "מוסד / רופא",     col: 4 },
      { label: "סיכום ממצא",      col: 5 },
      { label: "קטגוריית ניתוב",  col: 6 }
    ]
  }
};

// ══════════════════════════════════════════════════════════════════
// נקודת כניסה — פתיחת חלון אימות
// ══════════════════════════════════════════════════════════════════

function showS10Sidebar() {
  const ss          = SpreadsheetApp.getActiveSpreadsheet();
  const activeSheet = ss.getActiveSheet();
  const sheetName   = activeSheet.getName();
  const ui          = SpreadsheetApp.getUi();

  // בדיקה שהגליון הפעיל הוא אחד מגליונות היעד
  if (!S10_SHEET_CONFIG[sheetName]) {
    ui.alert(
      "⛔ גליון לא נתמך\n\n" +
      "יש לעמוד על אחד מהגליונות הבאים:\n" +
      Object.keys(S10_SHEET_CONFIG).join("\n")
    );
    return;
  }

  const row = activeSheet.getActiveCell().getRow();
  if (row < 2) {
    ui.alert("⚠️ נא לעמוד על שורת נתונים (לא על הכותרת).");
    return;
  }

  const payload = _s10_buildPayload(ss, activeSheet, sheetName, row);
  if (!payload) {
    ui.alert("❌ לא ניתן לטעון נתוני שורה " + row);
    return;
  }

  // שמירת payload ב-ScriptProperties להעברה ל-HTML
  PropertiesService.getScriptProperties().setProperty(
    "S10_CURRENT_PAYLOAD",
    JSON.stringify(payload)
  );

  const html = HtmlService
    .createTemplateFromFile("S10_Sidebar")
    .evaluate()
    .setWidth(1100)
    .setHeight(750)
    .setTitle("S10 — אימות אירועים");

  // [Task #243] בלי מספר שורה — כותרת החלון לא מתעדכנת בניווט (המספר מוצג בתוך החלון)
  ui.showModalDialog(html, payload.icon + " S10 — " + sheetName);
}

// ══════════════════════════════════════════════════════════════════
// בניית Payload — נתוני שורה מלאים לממשק
// ══════════════════════════════════════════════════════════════════

function _s10_buildPayload(ss, sheet, sheetName, row) {
  try {
    const config   = S10_SHEET_CONFIG[sheetName];
    const fileId   = (sheet.getRange(row, config.fileIdCol).getValue() || "").toString().trim();
    let sourceUrl = (sheet.getRange(row, config.sourceCol).getValue() || "").toString().trim();

    if (!fileId) return null;

    // [v1.0.3 — Task 66] fallback: אם הערך בעמודת sourceCol אינו URL בפועל
    // (למשל "יומן_אירועים_רפואי" — Task 65 לא כותב sourceUrl לשם, העמודה
    // היא בפועל Routing_Category) — נבנה קישור Drive ישירות מ-fileId,
    // שהוא בעצמו ה-File_ID של המסמך המקורי.
    if (!sourceUrl.startsWith("http")) {
      sourceUrl = "https://drive.google.com/file/d/" + fileId + "/view";
    }

    // חישוב Split_Index — X/Y בזמן טעינה
    const splitData = _s10_calcSplitIndex(sheet, row, config.fileIdCol, fileId);

    // שליפת TXT_URL מניהול_מיילים לפי fileId
    const txtUrl = _s10_fetchTxtUrl(ss, fileId);

    // שליפת שדות
    // שליפת שדות
    // [Task 66] עיצוב Date אמיתי כ-DD/MM/YYYY במקום toString() גולמי
    const fields = config.fields.map(function(f) {
      const rawValue = sheet.getRange(row, f.col).getValue();
      let value;
      if (rawValue instanceof Date) {
        value = Utilities.formatDate(rawValue, Session.getScriptTimeZone(), "dd/MM/yyyy");
      } else {
        value = (rawValue || "").toString();
      }
      return { label: f.label, col: f.col, value: value };
    });

    // [Task #293 רכיב 5] תור Claude: סטטוס השורה וסיבת הספק, הציטוט, וחוסרים אפשריים במסמך (שער י4)
    const status   = (sheet.getRange(row, config.validationStatusCol).getValue() || "").toString().trim();
    const isQueue  = status.indexOf(S10_QUEUE_STATUS) === 0;
    const citation = (sheet.getRange(row, config.citationCol).getValue() || "").toString().trim();

    // שליפת lastRow בגליון הפעיל
    const lastRow = sheet.getLastRow();

    // [Task #209] הצעות קטלוג ממיפוי_קודים — קריאה בלבד, בעזרת הפונקציה
    // הגנרית הקיימת ב-ViewEngine.gs (_codeMap_buildLookup). מערכת גוף —
    // רשימה סגורה להצעה בלבד. קוד אירוע — נשלח כמפה מלאה {rawText:{code,name}}
    // כדי שהצד-לקוח יבדוק התאמה בלי תקשורת נוספת עם השרת.
    const bodySystemLookup     = _codeMap_buildLookup(CODE_MAP_TYPE_BODY_SYSTEM);
    const medicalSystemOptions = Object.keys(bodySystemLookup).map(function(k) { return bodySystemLookup[k]; });
    const eventTypeMap         = _codeMap_buildLookup(CODE_MAP_TYPE_EVENT);

    return {
      row:        row,
      lastRow:    lastRow,
      sheetName:  sheetName,
      icon:       config.icon,
      fileId:     fileId,
      sourceUrl:  sourceUrl,
      txtUrl:     txtUrl,
      splitX:     splitData.x,
      splitY:     splitData.y,
      splitLabel: splitData.x + "/" + splitData.y,
      siblingRows: splitData.siblingRows,
      fields:     fields,
      status:      isQueue ? S10_QUEUE_STATUS : status,
      isQueue:     isQueue,
      queueReason: isQueue ? status.substring(S10_QUEUE_STATUS.length).replace(/^:\s*/, "") : "",
      citation:    citation,
      missing:     _s10_docMissing(ss, fileId),
      medicalSystemOptions: medicalSystemOptions,
      eventTypeMap:         eventTypeMap
    };

  } catch (e) {
    Logger.log("[S10] _s10_buildPayload שגיאה: " + e.message);
    return null;
  }
}
// ══════════════════════════════════════════════════════════════════
// חישוב Split_Index — X/Y לפי fileId בגליון
// ══════════════════════════════════════════════════════════════════

function _s10_calcSplitIndex(sheet, currentRow, fileIdCol, fileId) {
  const lastRow    = sheet.getLastRow();
  const siblingRows = [];

  if (lastRow < 2) return { x: 1, y: 1, siblingRows: [currentRow] };

  const allFileIds = sheet.getRange(2, fileIdCol, lastRow - 1, 1).getValues();

  for (let i = 0; i < allFileIds.length; i++) {
    const id = (allFileIds[i][0] || "").toString().trim();
    if (id === fileId) siblingRows.push(i + 2); // +2 כי מתחילים משורה 2
  }

  const x = siblingRows.indexOf(currentRow) + 1;
  const y = siblingRows.length;

  return { x: x > 0 ? x : 1, y: y > 0 ? y : 1, siblingRows: siblingRows };
}

// ══════════════════════════════════════════════════════════════════
// שליפת TXT_URL מגליון ניהול_מיילים לפי fileId
// ══════════════════════════════════════════════════════════════════

function _s10_fetchTxtUrl(ss, fileId) {
  try {
    const srcSheet = ss.getSheetByName(S10_SOURCE_SHEET);
    if (!srcSheet) return "";

    const lastRow = srcSheet.getLastRow();
    if (lastRow < 2) return "";

    const TXT_URL_COL = 24; // X — TXT_URL
    const FILE_ID_COL = 1;  // A — File_ID

    const ids    = srcSheet.getRange(2, FILE_ID_COL, lastRow - 1, 1).getValues();
    const urls   = srcSheet.getRange(2, TXT_URL_COL, lastRow - 1, 1).getValues();

    for (let i = 0; i < ids.length; i++) {
      if ((ids[i][0] || "").toString().trim() === fileId) {
        return (urls[i][0] || "").toString().trim();
      }
    }
    return "";
  } catch (e) {
    Logger.log("[S10] _s10_fetchTxtUrl שגיאה: " + e.message);
    return "";
  }
}

// ══════════════════════════════════════════════════════════════════
// טעינת נתוני שורה — נקרא מה-HTML בטעינה
// ══════════════════════════════════════════════════════════════════

function s10_loadRowData() {
  try {
    const payload = _s10_getCurrentPayload();
    // [Task 185] תיקון חוזה — ה-JS (window.onload) מצפה ל-payload ישירות,
    // לא לעטיפה {success,payload}. זו הייתה תקלה קיימת מקודם, לא קשורה
    // לשינויי הארכיטקטורה — התגלתה רק כשנבדק הדיאלוג קצה-לקצה בפועל.
    if (!payload) return { error: true, msg: "❌ לא נמצא payload" };
    return payload;
  } catch (e) {
    Logger.log("[S10] s10_loadRowData שגיאה: " + e.message);
    return { error: true, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// טעינת שורה לפי מספר — ניווט בתוך הגליון
// ══════════════════════════════════════════════════════════════════

// [Task #293 רכיב 5] direction (1 / -1) + queueOnly (תיבת "רק תור Claude") — עוצרים רק בשורות "ממתין ל-Claude"
function s10_loadRowByNumber(row, direction, queueOnly) {
  try {
    const payload = _s10_getCurrentPayload();
    if (!payload) return { error: true, msg: "❌ לא נמצא payload" };

    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(payload.sheetName);
    if (!sheet) return { error: true, msg: "❌ גליון לא נמצא: " + payload.sheetName };

    if (queueOnly === true && (direction === 1 || direction === -1)) {
      const lastRow  = sheet.getLastRow();
      const statuses = sheet.getRange(1, S10_SHEET_CONFIG[payload.sheetName].validationStatusCol, lastRow, 1).getValues();
      while (row >= 2 && row <= lastRow && (statuses[row - 1][0] || "").toString().trim().indexOf(S10_QUEUE_STATUS) !== 0) {
        row += direction;
      }
      if (row < 2 || row > lastRow) return { error: true, msg: "אין עוד שורות \"" + S10_QUEUE_STATUS + "\" בכיוון זה" };
    }

    const newPayload = _s10_buildPayload(ss, sheet, payload.sheetName, row);
    if (!newPayload) return { error: true, msg: "❌ לא ניתן לטעון שורה " + row };

    PropertiesService.getScriptProperties().setProperty(
      "S10_CURRENT_PAYLOAD",
      JSON.stringify(newPayload)
    );

    // [Task 185] תיקון חוזה — payload ישירות, ראה הערה למעלה
    return newPayload;
  } catch (e) {
    Logger.log("[S10] s10_loadRowByNumber שגיאה: " + e.message);
    return { error: true, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #293 רכיב 5] חוסרים אפשריים (שער י4) — S09 רושם אותם בניהול_מיילים: S="S10_MISSING", T=הרשימה
// ══════════════════════════════════════════════════════════════════

const S10_QUEUE_STATUS = "ממתין ל-Claude";
const S10_MISSING_CODE = "S10_MISSING";

// שורת המסמך בניהול_מיילים לפי File_ID — או 0
function _s10_sourceRow(srcSheet, fileId) {
  if (!srcSheet || !fileId || srcSheet.getLastRow() < 2) return 0;
  const ids = srcSheet.getRange(2, 1, srcSheet.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if ((ids[i][0] || "").toString().trim() === fileId) return i + 2;
  }
  return 0;
}

function _s10_docMissing(ss, fileId) {
  const src = ss.getSheetByName(S10_SOURCE_SHEET);
  const row = _s10_sourceRow(src, fileId);
  if (!row) return [];
  const st = src.getRange(row, 19, 1, 2).getValues()[0];
  if ((st[0] || "").toString().trim() !== S10_MISSING_CODE) return [];
  return (st[1] || "").toString().split(" | ").filter(String);
}

// כפתור "הוסף שורה לפריט חסר" — שורה חדשה בסוף היומן, עם התאריך, המוסד והמסמך של השורה הנוכחית.
// נכתבת בסוף (לא באמצע) — הוספה באמצע הייתה מזיזה את מספרי השורות שנשמרים ב-Duplicate_Target_Ref.
function s10_addMissingRow(row) {
  try {
    const payload = _s10_getCurrentPayload();
    if (!payload) return { error: true, msg: "❌ לא נמצא payload" };
    const ss     = SpreadsheetApp.getActiveSpreadsheet();
    const sheet  = ss.getSheetByName(payload.sheetName);
    const config = S10_SHEET_CONFIG[payload.sheetName];
    const src    = sheet.getRange(row, 1, 1, config.fileIdCol).getValues()[0];
    const fileId = (src[config.fileIdCol - 1] || "").toString().trim();
    if (!fileId) return { error: true, msg: "❌ לשורה הנוכחית אין File_ID" };

    const newRow = new Array(config.fileIdCol).fill("");
    newRow[0] = src[0];
    newRow[3] = src[3];
    newRow[config.validationStatusCol - 1] = S10_QUEUE_STATUS + ": שורה חדשה לפריט חסר — למלא ולשמור ב\"עדכון ולמידה\"";
    newRow[config.fileIdCol - 1] = fileId;
    sheet.appendRow(newRow);
    SpreadsheetApp.flush();
    Logger.log("[S10] נוספה שורה " + sheet.getLastRow() + " לפריט חסר — " + fileId);
    return s10_loadRowByNumber(sheet.getLastRow());
  } catch (e) {
    Logger.log("[S10] s10_addMissingRow שגיאה: " + e.message);
    return { error: true, msg: "❌ שגיאה: " + e.message };
  }
}

// כפתור "החוסרים טופלו" — מנקה את רשימת החוסרים של המסמך (S, T בניהול_מיילים)
function s10_closeMissing(row) {
  try {
    const payload = _s10_getCurrentPayload();
    if (!payload) return { success: false, msg: "❌ לא נמצא payload" };
    const src    = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(S10_SOURCE_SHEET);
    const srcRow = _s10_sourceRow(src, payload.fileId);
    if (!srcRow || (src.getRange(srcRow, 19).getValue() || "").toString().trim() !== S10_MISSING_CODE) {
      return { success: false, msg: "⚠️ אין רשימת חוסרים פתוחה למסמך הזה" };
    }
    src.getRange(srcRow, 19).setValue("");
    src.getRange(srcRow, 20).setValue("");
    Logger.log("[S10] רשימת החוסרים נסגרה — ניהול_מיילים שורה " + srcRow);
    return { success: true, msg: "✅ רשימת החוסרים של המסמך נסגרה" };
  } catch (e) {
    Logger.log("[S10] s10_closeMissing שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// טעינת שורת אח — ניווט בין שורות של אותו File_ID
// ══════════════════════════════════════════════════════════════════

function s10_loadSiblingRow(targetRow) {
  return s10_loadRowByNumber(targetRow);
}

// ══════════════════════════════════════════════════════════════════
// שליפת תוכן TXT מ-Drive
// ══════════════════════════════════════════════════════════════════

function s10_fetchTxtContent(txtUrl) {
  try {
    if (!txtUrl) return { success: false, msg: "❌ אין TXT_URL" };

    const match = txtUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (!match) return { success: false, msg: "❌ לא נמצא File ID ב-URL" };

    const fileId  = match[1];
    const file    = DriveApp.getFileById(fileId);
    const content = file.getBlob().getDataAsString("UTF-8");

    return { success: true, content: content.substring(0, 8000) };
  } catch (e) {
    Logger.log("[S10] s10_fetchTxtContent שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה בקריאת TXT: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור 1 — אישור בלבד
// ══════════════════════════════════════════════════════════════════

function s10_approve(row) {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const payload   = _s10_getCurrentPayload();
    if (!payload)   return { success: false, msg: "❌ לא נמצא payload" };

    const sheet = ss.getSheetByName(payload.sheetName);
    if (!sheet) return { success: false, msg: "❌ גליון לא נמצא: " + payload.sheetName };

    // [v1.1.0] Task 67 — שכבה ב: אימות שדות חובה לפני אישור
    const config        = S10_SHEET_CONFIG[payload.sheetName];
    const missingFields = [];
    if (config && config.fields) {
      config.fields.forEach(function(f) {
        const cellVal = (sheet.getRange(row, f.col).getValue() || "").toString().trim();
        if (!cellVal) missingFields.push(f.label);
      });
    }
    if (missingFields.length > 0) {
      return {
        success: false,
        msg: "⚠️ לא ניתן לאשר — שדות חסרים: " + missingFields.join(", ")
      };
    }

   // [Task 185] סימון Validation_Status="מאומת" — ברמת השורה הזו בלבד
    if (config && config.validationStatusCol) {
      sheet.getRange(row, config.validationStatusCol).setValue("מאומת");
    }

    Logger.log("[S10] אישור שורה " + row + " בגליון " + payload.sheetName);
    return { success: true, msg: "✅ האירוע אושר בהצלחה" };

  } catch (e) {
    Logger.log("[S10] s10_approve שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור 2 — עדכון ולמידה
// ══════════════════════════════════════════════════════════════════

function s10_updateAndLearn(row, fieldsJson, complexityLevel, correctionNote) {
  try {
    const ss      = SpreadsheetApp.getActiveSpreadsheet();
    const payload = _s10_getCurrentPayload();
    if (!payload) return { success: false, msg: "❌ לא נמצא payload" };

    const sheet = ss.getSheetByName(payload.sheetName);
    if (!sheet) return { success: false, msg: "❌ גליון לא נמצא: " + payload.sheetName };

    // עדכון שדות בגליון
    const fields = JSON.parse(fieldsJson);
    fields.forEach(function(f) {
      sheet.getRange(row, f.col).setValue(f.value || "");
    });

    // [Task 185] סימון Validation_Status="מאומת" — ברמת השורה הזו בלבד
    const config = S10_SHEET_CONFIG[payload.sheetName];
    if (config && config.validationStatusCol) {
      sheet.getRange(row, config.validationStatusCol).setValue("מאומת");
    }

    // [v2.0.0 — Task 185] שמירה לגליון למידה החדש — לפי fileId + Event_Index
    const learnResult = _s10_saveToLearning(
      payload.fileId, payload.splitX,
      fieldsJson, complexityLevel, correctionNote
    );

    if (!learnResult.success) return learnResult;

    Logger.log("[S10] עדכון ולמידה שורה " + row + " בגליון " + payload.sheetName);
    return {
      success:     true,
      isDuplicate: learnResult.isDuplicate,
      msg:         learnResult.isDuplicate
        ? "⚠️ עדכון בוצע — דוגמה זהה כבר קיימת בגליון הלמידה"
        : "💾 עדכון בוצע ונשלח לגליון הלמידה"
    };

  } catch (e) {
    Logger.log("[S10] s10_updateAndLearn שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור 3 — למידה יזומה (ללא עדכון גליון)
// ══════════════════════════════════════════════════════════════════

function s10_learnOnly(row, fieldsJson, complexityLevel, correctionNote) {
  try {
    const ss      = SpreadsheetApp.getActiveSpreadsheet();
    const payload = _s10_getCurrentPayload();
    if (!payload) return { success: false, msg: "❌ לא נמצא payload" };

    // [Task 185] סימון Validation_Status="מאומת" — למידה-יזומה = בדקת
    // ואישרת את השורה כפי שהיא, גם בלי לתקן שדות
    const sheet  = ss.getSheetByName(payload.sheetName);
    const config = S10_SHEET_CONFIG[payload.sheetName];
    if (sheet && config && config.validationStatusCol) {
      sheet.getRange(row, config.validationStatusCol).setValue("מאומת");
    }
    const learnResult = _s10_saveToLearning(
      payload.fileId, payload.splitX,
      fieldsJson, complexityLevel, correctionNote
    );

    if (!learnResult.success) return learnResult;

    Logger.log("[S10] למידה יזומה שורה " + row);
    return {
      success:     true,
      isDuplicate: learnResult.isDuplicate,
      msg:         learnResult.isDuplicate
        ? "⚠️ למידה בוצעה — דוגמה זהה כבר קיימת בגליון הלמידה"
        : "🧠 נשלח לגליון הלמידה בהצלחה"
    };

  } catch (e) {
    Logger.log("[S10] s10_learnOnly שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור 4 — מחיקת שורה
// ══════════════════════════════════════════════════════════════════

function s10_delete(row) {
  try {
    const ss      = SpreadsheetApp.getActiveSpreadsheet();
    const payload = _s10_getCurrentPayload();
    if (!payload) return { success: false, msg: "❌ לא נמצא payload" };

    const sheet = ss.getSheetByName(payload.sheetName);
    if (!sheet) return { success: false, msg: "❌ גליון לא נמצא: " + payload.sheetName };

    sheet.deleteRow(row);

    Logger.log("[S10] מחיקת שורה " + row + " בגליון " + payload.sheetName);
    return { success: true, msg: "🗑️ האירוע נמחק מגליון " + payload.sheetName };

  } catch (e) {
    Logger.log("[S10] s10_delete שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה במחיקה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.0.0 — Task 185] פונקציית עזר — שליפת ערך שדה לפי label
// ══════════════════════════════════════════════════════════════════

function _s10_fieldValue(fields, label) {
  const f = fields.find(function(x) { return x.label === label; });
  return f ? (f.value || "") : "";
}

// ══════════════════════════════════════════════════════════════════
// [v2.0.0 — Task 185] שמירה לגליון דוגמאות_למידה_S10 — סכימה שטוחה,
// שורה אחת לכל אירוע — עם בדיקת כפילות לפי Source_File_ID + Event_Index
// ══════════════════════════════════════════════════════════════════

function _s10_saveToLearning(fileId, eventIndex, fieldsJson, complexityLevel, correctionNote) {
  try {
    const ss          = SpreadsheetApp.getActiveSpreadsheet();
    const learnSheet  = ss.getSheetByName(S10_LEARNING_SHEET);

    if (!learnSheet) {
      return { success: false, msg: "❌ גליון '" + S10_LEARNING_SHEET + "' לא נמצא — הרץ task185_createLearningSheetS10NoUI תחילה" };
    }

    const fields         = JSON.parse(fieldsJson);
    const eventDate       = _s10_fieldValue(fields, "תאריך אירוע");
    const eventType        = _s10_fieldValue(fields, "סוג אירוע");
    const medicalSystem     = _s10_fieldValue(fields, "מערכת רפואית");
    const issuer              = _s10_fieldValue(fields, "מוסד / רופא");
    const summary              = _s10_fieldValue(fields, "סיכום ממצא");
    const routingCategory       = _s10_fieldValue(fields, "קטגוריית ניתוב");

    // בדיקת כפילות לפי Source_File_ID + Event_Index
    const headerRow = (SHEET_CONFIG[S10_LEARNING_SHEET] && SHEET_CONFIG[S10_LEARNING_SHEET].HEADER_ROW) || 1;
    const firstData  = (SHEET_CONFIG[S10_LEARNING_SHEET] && SHEET_CONFIG[S10_LEARNING_SHEET].FIRST_DATA_ROW) || (headerRow + 1);
    const lastRow    = learnSheet.getLastRow();
    if (lastRow >= firstData) {
      const existing = learnSheet.getRange(firstData, 1, lastRow - firstData + 1, 2).getValues();
      for (let i = 0; i < existing.length; i++) {
        const existFileId = (existing[i][0] || "").toString().trim();
        const existIndex  = (existing[i][1] || "").toString().trim();
        if (existFileId === fileId && existIndex === String(eventIndex)) {
          return { success: true, isDuplicate: true };
        }
      }
    }

    // כתיבת שורת למידה חדשה
    learnSheet.appendRow([
      fileId,                             // 1 Source_File_ID
      eventIndex,                         // 2 Event_Index
      eventDate,                          // 3 Event_Date
      eventType,                          // 4 Event_Type
      medicalSystem,                      // 5 Medical_System
      issuer,                             // 6 Issuer
      summary,                            // 7 Summary
      routingCategory,                    // 8 Routing_Category
      complexityLevel  || "",             // 9 Complexity_Level
      correctionNote   || "",             // 10 User_Correction_Note
      new Date().toLocaleString("he-IL")  // 11 Timestamp
    ]);

    Logger.log("[S10] שורת למידה נשמרה — " + fileId + " | אירוע " + eventIndex);
    return { success: true, isDuplicate: false };

  } catch (e) {
    Logger.log("[S10] _s10_saveToLearning שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה בשמירת למידה: " + e.message };
  }
}
// ══════════════════════════════════════════════════════════════════
// [Task #209] הוספת קוד אירוע חדש למיפוי_קודים — נקרא מ-s10_updateAndLearn/
// s10_learnOnly כשעמוס קובע קוד+תיאור עבור "סוג אירוע" שלא היה קטלוג לו
// [תוקן, Task #214] גליון מיפוי_קודים כבר לא שטוח (Type|Key|Normalized_
// Value|Raw_Value) — הוא 6 בלוקי-עמודות קבועים זה לצד זה (task215a, ראה
// COLUMN_MAP.gs). הפונקציה כותבת רק לבלוק אירועים E-I (Event_Code|
// Normalized_Value|Description|Raw_Value|Icon_Link) — אין יותר עמודת
// "Type" לבדיקה/כתיבה. עדכון שורה קיימת כותב לעמודות E-F בלבד. הוספת
// שורה חדשה מחפשת את השורה הריקה הבאה בתוך בלוק האירועים עצמו בלבד —
// לא sheet.getLastRow()/appendRow הכללי, כי בלוקים אחרים (למשל איברים
// A-D) עלולים להיות ארוכים יותר; כותבת רק לעמודות E-I כדי לא לדרוס
// בלוקים אחרים באותה שורה.
// ══════════════════════════════════════════════════════════════════

function _s10_saveEventCodeToMap(rawText, code, normalizedName) {
  try {
    if (!rawText || !code) return { success: true, skipped: true };

    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const codeSheet = ss.getSheetByName(CODE_MAP_SHEET_NAME);
    if (!codeSheet) {
      return { success: false, msg: "❌ גליון '" + CODE_MAP_SHEET_NAME + "' לא נמצא" };
    }

    // [Task #209, עדכון] אם Raw_Value כבר קיים בקטלוג — מעדכנים את הקוד/
    // התיאור הקיימים במקום (עמוס אישר: עדכון תמיד גובר, לא דילוג)
    const firstDataRow = (SHEET_CONFIG[CODE_MAP_SHEET_NAME] && SHEET_CONFIG[CODE_MAP_SHEET_NAME].FIRST_DATA_ROW) || 5;
    const lastRow       = codeSheet.getLastRow();
    let existingRow      = null;
    let lastEventRow     = firstDataRow - 1; // עדיין אין שורות בבלוק אירועים

    if (lastRow >= firstDataRow) {
      // בלוק אירועים בלבד (E-I): Event_Code | Normalized_Value | Description | Raw_Value | Icon_Link
      const data = codeSheet.getRange(firstDataRow, 5, lastRow - firstDataRow + 1, 5).getValues();
      for (let i = 0; i < data.length; i++) {
        const rowCode = (data[i][0] || "").toString().trim(); // E = Event_Code
        const rowRaw  = (data[i][3] || "").toString().trim(); // H = Raw_Value
        const hasAny  = rowCode || rowRaw || (data[i][1] || "") || (data[i][2] || "") || (data[i][4] || "");
        if (hasAny) lastEventRow = firstDataRow + i;
        if (rowRaw && rowRaw === rawText) {
          existingRow = firstDataRow + i;
          break;
        }
      }
    }

    if (existingRow) {
      codeSheet.getRange(existingRow, 5, 1, 2).setValues([[code, normalizedName || ""]]);
      Logger.log("[S10] קוד אירוע עודכן במיפוי_קודים — " + code + " | " + rawText);
      return { success: true, updated: true };
    }

    const newRow = lastEventRow + 1;
    codeSheet.getRange(newRow, 5, 1, 5).setValues([[code, normalizedName || "", "", rawText, ""]]);

    Logger.log("[S10] קוד אירוע חדש נוסף למיפוי_קודים — " + code + " | " + rawText);
    return { success: true, updated: false };

  } catch (e) {
    Logger.log("[S10] _s10_saveEventCodeToMap שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה בשמירת קוד אירוע: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #209, עדכון] כפתור ייעודי "עדכון קודי אירוע" — קורא ישירות
// מהסייד-בר, ללא שום קשר לגליון הלמידה או לשדות יומן_אירועים_רפואי
// ══════════════════════════════════════════════════════════════════

function s10_saveEventCode(rawText, code, normalizedName) {
  try {
    if (!rawText || !code) {
      return { success: false, msg: "❌ חסר טקסט אירוע או קוד" };
    }
    return _s10_saveEventCodeToMap(rawText, code, normalizedName);

  } catch (e) {
    Logger.log("[S10] s10_saveEventCode שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}
// ══════════════════════════════════════════════════════════════════
// פונקציית עזר — שליפת payload נוכחי
// ══════════════════════════════════════════════════════════════════

function _s10_getCurrentPayload() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty("S10_CURRENT_PAYLOAD");
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    Logger.log("[S10] _s10_getCurrentPayload שגיאה: " + e.message);
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// [#293 — שערי היומן, חלופה ג שלב 1] שערים י1 (מבנה), י2 (נאמנות למסמך), י4 (שלמות)
// פונקציות החלטה טהורות, לא כותבות לגליון (הכתיבה — _s09n_processRow ב-S09). הקלט: שורות האירוע מקריאת החילוץ
// (_s09n_extractEvents), תעודת הזהות משער מ2, וטקסט המתאם (S06). בלי קודים — בדיקות 1.2-1.3 בשלב 2.
// החלטה לשורה: "תקין" / "ספק" (→ תור Claude); הערות (כמו "ללא תאריך") אינן ספק.
// ══════════════════════════════════════════════════════════════════

const S10_JGATE = {
  CATALOG_SHEET: "מיפוי_קודים",
  CATALOG_FIRST: 5,
  DRUG_COLS:     [54, 56],        // BB Normalized_Value, BD Raw_Value
  LAB_COLS:      [60, 62, 61],    // BH Normalized_Value, BJ Raw_Value, BI Description (רק להתאמה בשורות האירוע)
  MIN_NAME_LEN:  3,
  STATUS_WORDS:  ["בוטל", "בוטלה", "הופסק", "הופסקה", "לא בוצע", "לא בוצעה", "נשלל", "נשללה"],
  BOILERPLATE:   ["קריאת המידע", "ללא ליווי הרופא", "יש להעביר את תוצאת הבדיקה", "יש להביא בדיקות קודמות",
                  "פרטי קשר", "לבירורים", "באסותא קיימת אפשרות", "נחתם דיגיטלית", "חתימה דיגיטלית"],
  HEADINGS: [
    { re: /^(תרופות|טיפול תרופתי|תרופות קבועות)/,                 routing: "מרשם תרופה" },
    { re: /^(המלצות|הנחיות|המלצה|תוכנית טיפול|תכנית טיפול)/,      routing: "הנחיה" },
    { re: /^(אבחנות|אבחנה|מחלות רקע|אבחנות קודמות)/,              routing: "מצב רפואי" },
    { re: /^(בדיקות מעבדה|תוצאות מעבדה)/,                         routing: "בדיקת דם" },
    { re: /^(ניתוחים|ניתוחים קודמים|פעולות)/,                      routing: "ניתוח/פעולה רפואית" }
  ],
  HEADING_MAX_CHARS: 30,
  DIAG_SECTION_LINES: 15,
  MIN_ROWS_PER_PAGE: 1,
  MIN_PAGES_FOR_RATIO: 3,
  // [סבב תיקון 21/12] ש1 צופף, ש2 נאמנות הציטוט, ש3 ערך איכותי
  AGG_MAX_CHARS:     300,
  QUOTE_MIN_RATIO:   0.5,
  QUOTE_MIN_WORDS:   3,
  QUALITATIVE:       /^(negative|positive|normal|abnormal|neg\.?|pos\.?|nil|trace|clear|cloudy|turbid|yellow|light-yellow|amber|שלילי|שלילית|חיובי|חיובית|תקין|תקינה|לא תקין|לא תקינה)$/i
};

// DD/MM/YYYY → Date, או null
function _s10_jgateDate(s) {
  const m = String(s || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
}

// אסימוני מספרים כמספר שלם (לא חלק ממספר אחר): "43.30" נשאר "43.30" ולא "30";
// תאריך (12.06.2025 / 12/06/2025) מפורק לחלקיו; מספר שלם מנורמל בלי אפסים מובילים ("06" → "6")
function _s10_jgateNumbers(text) {
  const set = {};
  const add = function (n) { set[/^\d+$/.test(n) ? String(Number(n)) : n] = true; };
  let rest = String(text || "").replace(/\d{1,2}[.\/\-]\d{1,2}[.\/\-]\d{2,4}/g, function (d) {
    d.split(/[.\/\-]/).forEach(add);
    return " ";
  });
  (rest.match(/\d+(?:\.\d+)?/g) || []).forEach(add);
  return set;
}

// קטלוג שמות לבדיקה 4.1 ולבדיקת שם תרופה במרשם — מקטלוג התרופות (BA-BF) ומקטלוג המעבדה (BG-BL)
function _s10_jgateCatalog(ss) {
  const out = { drugs: [], labs: [] };
  const sh = ss.getSheetByName(S10_JGATE.CATALOG_SHEET);
  if (!sh || sh.getLastRow() < S10_JGATE.CATALOG_FIRST) return out;
  const n = sh.getLastRow() - S10_JGATE.CATALOG_FIRST + 1;
  const data = sh.getRange(S10_JGATE.CATALOG_FIRST, 53, n, 12).getValues(); // BA-BL
  const pick = function (r, col) { return String(r[col - 53] || "").trim(); };
  const names = function (list) {
    const o = [];
    list.forEach(function (v) {
      if (v.length >= S10_JGATE.MIN_NAME_LEN && o.indexOf(v) === -1) o.push(v);
      const w = v.split(/\s+/)[0];
      if (w && w.length >= 4 && o.indexOf(w) === -1) o.push(w);
    });
    return o;
  };
  data.forEach(function (r) {
    const d = names(S10_JGATE.DRUG_COLS.map(function (c) { return pick(r, c); }).filter(String));
    if (d.length) out.drugs.push({ label: pick(r, 54) || d[0], text: d, events: d });
    const labText = [pick(r, 60), pick(r, 62)].filter(String);
    if (labText.length) {
      const t = names(labText);
      const desc = pick(r, 61).split(/\s+/)[0];
      const e = t.slice();
      if (desc && desc.length >= 4) e.push(desc);
      if (t.length) out.labs.push({ label: pick(r, 60) || t[0], text: t, events: e });
    }
  });
  return out;
}

// מופע של שם כמילה שלמה (לא חלק ממילה אחרת), בלי תלות באותיות גדולות/קטנות
function _s10_jgateHasName(text, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^A-Za-z\\u0590-\\u05FF0-9])" + esc + "($|[^A-Za-z\\u0590-\\u05FF0-9])", "i").test(text);
}

// מספר עמודים ב-PDF (שער י4, 4.4) — 0 אם לא PDF או לא נקרא
function _s10_jgatePages(fileId) {
  try {
    const file = DriveApp.getFileById(fileId);
    if (file.getMimeType() !== "application/pdf") return 0;
    const s = _s05_bytesToLatin(file.getBlob().getBytes());
    return (s.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
  } catch (e) {
    Logger.log("[S10 י] ⚠️ מספר עמודים לא נקרא — " + fileId + ": " + e.message);
    return 0;
  }
}

// מילות הטקסט לבדיקת נאמנות הציטוט (ש2) — מילים של 3 אותיות ומעלה, מנורמלות; מילה עברית נשמרת
// גם בלי אות שימוש בתחילתה (ו, ה, ב, ל, מ, ש, כ) — זיהוי התווים מדביק או משמיט אותיות כאלה
function _s10_jgateWords(text) {
  const set = {};
  (String(text || "").toLowerCase().match(/[a-z\u05D0-\u05EA]{3,}/g) || []).forEach(function (w) {
    set[w] = true;
    if (/^[ובלמשכה][\u05D0-\u05EA]{3,}$/.test(w)) set[w.substring(1)] = true;
  });
  return set;
}

// שערים י1 + י2 לשורת אירוע אחת
// ctx: { identity, textNums (או null אם אין טקסט תקין), text (טקסט המתאם, או "" אם אין טקסט תקין), catalog }
function _s10_jgateEvent(ev, ctx) {
  const out = { verdict: "תקין", reasons: [], notes: [] };
  const doubt = function (r) { out.verdict = "ספק"; out.reasons.push(r); };
  const all = (ev.summary || "") + " " + (ev.quote || "");

  // בדיקות הקוד הקיימות במסלול החדש (P1-P7) — בלי P3: התאריך נבדק כאן ב-1.5/1.6
  // ש3 — ערך איכותי (Negative, שלילי, תקין וכו') אינו "ערך לא מספרי"
  const qualitative = S10_JGATE.QUALITATIVE.test(String(ev.value || "").trim());
  _s09n_checkEvent(ev).forEach(function (r) {
    if (r.indexOf("P3") === 0) return;
    if (qualitative && r.indexOf("P5") === 0) return;
    doubt((/^P[12] /.test(r) ? "י1 " : "י2 ") + r);
  });

  // י1 1.1 — קטגוריה "כללי"
  if (ev.routing === "כללי") doubt("י1 1.1 קטגוריית ניתוב \"כללי\"");

  // י1 1.5 / 1.6 — תאריך
  if (!ev.date) {
    out.notes.push("ללא תאריך");
  } else {
    const d = _s10_jgateDate(ev.date);
    const docDate = _s10_jgateDate(ctx.identity && ctx.identity.date);
    if (!d || d.getDate() !== Number(ev.date.substring(0, 2)) || d.getMonth() + 1 !== Number(ev.date.substring(3, 5)) ||
        d.getFullYear() < 1930 || (d > new Date() && ev.routing !== "הנחיה")) { // ש4 — גם תאריך שעוד לא הגיע, בהנחיה בלבד
      doubt("י1 1.5 תאריך לא תקין או לא סביר");
    } else if (docDate && d > docDate && ev.routing !== "הנחיה") { // ש4 — תור עתידי בהנחיה תקין
      doubt("י1 1.5 תאריך האירוע מאוחר מתאריך המסמך (" + ctx.identity.date + ")");
    }
  }

  // י1 — מרשם חייב שם תרופה; הנחיה חייבת תיאור פעולה
  if (ev.routing === "מרשם תרופה") {
    const fromCatalog = ((ctx.catalog && ctx.catalog.drugs) || []).some(function (c) {
      return c.events.some(function (n) { return _s10_jgateHasName(all, n); });
    });
    if (!fromCatalog && !/[A-Za-z]{4,}/.test(ev.summary || "")) doubt("י1 מרשם בלי שם תרופה מזוהה");
  }
  if (ev.routing === "הנחיה" && (ev.summary || "").split(/\s+/).filter(String).length < 3) {
    doubt("י1 הנחיה בלי תיאור פעולה");
  }

  // ש1 — צופף: סיכום ארוך שמכיל כנראה כמה ממצאים (שורת "ביקור רפואי" מותרת ארוכה)
  if ((ev.summary || "").length > S10_JGATE.AGG_MAX_CHARS && !/ביקור/.test(ev.type || "")) {
    doubt("י1 ש1 סיכום ארוך (" + ev.summary.length + " תווים) — כנראה כמה ממצאים בשורה אחת");
  }

  // י2 2.3 — מילות סטטוס
  const status = S10_JGATE.STATUS_WORDS.filter(function (w) { return (ev.summary || "").indexOf(w) !== -1; });
  if (status.length) doubt("י2 2.3 מילת סטטוס: " + status.join(", "));

  // י2 2.4 — נוסח קבוע של מוסד
  const boiler = S10_JGATE.BOILERPLATE.filter(function (p) { return all.indexOf(p) !== -1; });
  if (boiler.length) doubt("י2 2.4 נוסח קבוע: " + boiler.join(", "));

  // י2 2.5 — מספרי הציטוט בטקסט המתאם (בלי מספרי טווח הייחוס — טווחי נורמה גרפיים לא נקלטים)
  if (ctx.textNums && ev.quote) {
    const rangeNums = _s10_jgateNumbers(ev.range);
    const miss = Object.keys(_s10_jgateNumbers(ev.quote)).filter(function (n) {
      return (n.length >= 2 || n.indexOf(".") !== -1) && !rangeNums[n] && !ctx.textNums[n];
    });
    if (miss.length) doubt("י2 2.5 מספרים מהציטוט שלא נמצאו בטקסט: " + miss.slice(0, 8).join(", "));
  } else if (!ctx.textNums) {
    out.notes.push("2.5 לא נבדק — אין טקסט מתאם תקין");
  }

  // י2 ש2 — נאמנות הציטוט: אחוז מילות הציטוט שנמצאות בטקסט המתאם
  if (ctx.text && ev.quote) {
    if (!ctx.textWords) ctx.textWords = _s10_jgateWords(ctx.text);
    const qWords = Object.keys(_s10_jgateWords(ev.quote));
    if (qWords.length >= S10_JGATE.QUOTE_MIN_WORDS) {
      const found = qWords.filter(function (w) { return ctx.textWords[w]; }).length;
      const ratio = found / qWords.length;
      if (ratio < S10_JGATE.QUOTE_MIN_RATIO) {
        doubt("י2 ש2 הציטוט לא נמצא בטקסט המסמך (" + Math.round(ratio * 100) + "% מהמילים)");
      }
    }
  }
  return out;
}

// שער י4 — שלמות ברמת מסמך. מחזיר { missing: [...], notes: [...] }
function _s10_jgateDoc(events, identity, text, textOk, pages, catalog) {
  const out = { missing: [], notes: [] };
  const evText = events.map(function (e) { return (e.type || "") + " " + (e.summary || "") + " " + (e.quote || ""); }).join("\n");
  const routings = events.map(function (e) { return e.routing; });

  if (!textOk) {
    out.notes.push("4.1-4.3 לא נבדקו — אין טקסט מתאם תקין");
  } else {
    // 4.1 — שם מוכר מהקטלוג שמופיע בטקסט ואין לו שורה
    [["תרופה", catalog.drugs], ["מעבדה", catalog.labs]].forEach(function (pair) {
      (pair[1] || []).forEach(function (c) {
        const inText = c.text.some(function (n) { return _s10_jgateHasName(text, n); });
        const inEvents = c.events.some(function (n) { return _s10_jgateHasName(evText, n); });
        if (inText && !inEvents) out.missing.push("4.1 " + pair[0] + ": " + c.label);
      });
    });

    // 4.2 — קודי אבחנה בפרק האבחנות מול שורות "מצב רפואי"
    const lines = text.split(/\r?\n/);
    const codes = {};
    lines.forEach(function (l, i) {
      if (!/אבחנ/.test(l)) return;
      // קוד בתחילת שורה או בסופה (עברית הפוכה), ולצדו טקסט: "401.9 יתר לחץ דם" / "יתר לחץ דם 401.9"
      lines.slice(i, i + S10_JGATE.DIAG_SECTION_LINES).forEach(function (s) {
        const m = s.match(/^\s*(\d{3}(?:\.\d{1,2})?|[A-Z]\d{2}(?:\.\d{1,2})?)\s+\S/) ||
                  s.match(/\S\s+(\d{3}(?:\.\d{1,2})?|[A-Z]\d{2}(?:\.\d{1,2})?)\s*$/);
        if (m) codes[m[1]] = true;
      });
    });
    const nCodes = Object.keys(codes).length;
    const nDiag  = routings.filter(function (r) { return r === "מצב רפואי"; }).length;
    if (nCodes > nDiag) out.missing.push("4.2 " + nCodes + " קודי אבחנה בטקסט מול " + nDiag + " שורות מצב רפואי");

    // 4.3 — כותרת פרק בלי אף שורה מהקטגוריה המתאימה
    const seen = {};
    lines.forEach(function (l) {
      const t = l.replace(/[:：]/g, "").trim();
      if (!t || t.length > S10_JGATE.HEADING_MAX_CHARS) return;
      S10_JGATE.HEADINGS.forEach(function (h) {
        if (h.re.test(t) && routings.indexOf(h.routing) === -1 && !seen[h.routing]) {
          seen[h.routing] = true;
          out.missing.push("4.3 כותרת \"" + t + "\" בלי שורת " + h.routing);
        }
      });
    });
  }

  // 4.4 — סיכום ביקור חייב שורת "ביקור רפואי"; יחס עמודים לשורות
  const kind = ((identity && identity.family) || "") + " " + ((identity && identity.title) || "");
  if (/ביקור/.test(kind) && !events.some(function (e) { return /ביקור/.test(e.type || ""); })) {
    out.missing.push("4.4 סיכום ביקור בלי שורת \"ביקור רפואי\"");
  }
  if (pages >= S10_JGATE.MIN_PAGES_FOR_RATIO && events.length < pages * S10_JGATE.MIN_ROWS_PER_PAGE) {
    out.missing.push("4.4 יחס נמוך: " + events.length + " שורות ל-" + pages + " עמודים");
  }
  return out;
}