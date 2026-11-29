/**
 * MedicalPilot — S04_DriveSync.gs
 * @version 1.3.0 | @updated 29/11/2026 19:57 | @service S04
 * @git https://raw.githubusercontent.com/cohenamos07/MedicalPilot/main/src/infrastructure/S04_DriveSync.gs
 * @description סריקת תיקיית הקליטה בדרייב וקליטת קבצים חדשים לגליון ניהול_מיילים
 *          (שורה לכל קובץ, Source="Drive_Manual"). [v1.3.0] קובץ נבדק אם הזמן שלו (המאוחר מבין
 *          תאריך ההעלאה לתיקייה ותאריך השינוי) מאוחר מ-7 ימים לפני הסריקה האחרונה; קבצי גוגל
 *          (מסמך/גליון) וקבצים באשפה מדולגים; כפילות — לפי File_ID או לפי שם קובץ שכבר קיים.
 * @impacts סריקת Drive וקליטת קבצים לגליון ניהול_מיילים.
 *          כותב לעמודות A-H ו-W. מונע כפילויות לפי File_ID.
 *          תלויות: Drive API, גליון ניהול_מיילים, Service_Folders.
 *          מופעל מהתפריט — אינו חלק מזרימת עיבוד אוטומטי.
 *          [v1.3.0] ניהול_מיילים: קורא A-H פעם אחת לכל הרצה (File_ID, Source_Title, Attachment_Name)
 *          וכותב A-H בלבד בשורה חדשה (appendRow). Script Properties: DRIVE_SYNC_LAST_RUN (קריאה וכתיבה).
 *          תלות: SHEET_CONFIG (COLUMN_MAP.gs) — FIRST_DATA_ROW של ניהול_מיילים.
 * @callers ViewEngine.gs (אייקון "[ S04 Drive ]" — syncDriveFiles) | syncDriveFiles_LAB — הרצה מהעורך
 * @functions getLastRunDate | saveLastRunDate | _s04_buildExistingIndex | preventDuplicates |
 *          _s04_scanFrom | _s04_fileTime | syncDriveFiles | syncDriveFiles_LAB
 * @changes [v1.3.0] Task #278 — קובץ שהועלה לתיקייה לא נקלט בשקט. שלוש סיבות שתוקנו: (1) ההשוואה
 *          הייתה לפי תאריך השינוי בלבד — קובץ ישן שהועלה עכשיו נחשב "ישן"; עכשיו המאוחר מבין
 *          getDateCreated ו-getLastUpdated (_s04_fileTime). (2) קובץ חדש מופיע ברשימת התיקייה
 *          באיחור של כמה דקות, וזמן הסריקה נשמר בסופה — קובץ שהועלה סמוך לסריקה דולג לתמיד;
 *          עכשיו נבדקים קבצים מ-7 ימים לפני הסריקה האחרונה (S04_LOOKBACK_DAYS, _s04_scanFrom).
 *          (3) preventDuplicates קראה את כל הגליון לכל קובץ ובדקה שם בעמודה E בלבד; עכשיו אינדקס
 *          אחד לכל הרצה (_s04_buildExistingIndex) — File_ID בעמודה A או שם בעמודות E/H, וקובץ
 *          שנוסף נכנס לאינדקס מיד. בנוסף: דילוג על קבצי גוגל (S04_GOOGLE_MIME_PREFIX — שאריות
 *          המרה וקבצים זמניים) ועל קבצים באשפה; שעון ישראל (S04_TIME_ZONE) במקום GMT+3 קבוע;
 *          בהודעת הסיום "זמן הסריקה" במקום "סריקה הבאה תתחיל מ-". אומת מול הקוד החי (diff מדויק,
 *          node --check) ובבדיקה בפועל 29/11/2026: "החיסונים שעשית.pdf" (הועלה 19:43, דולג בסריקה
 *          של 19:47) נקלט לשורה 90; 7 קבצי גוגל דולגו; 0 כפולים; 75 ישנים.
 * שינוי: [v1.2.1] הוספת @impacts וכותרת מלאה לפי סטנדרט
 *         [v1.2.0] [FIX-1] כותרת תקנית לסטנדרט המערכת
 */
// ══════════════════════════════════════════════════════════════════
// ניהול תאריך ריצה אחרונה (Incremental Sync)
// ══════════════════════════════════════════════════════════════════

function getLastRunDate() {
  try {
    const lastRunStr = PropertiesService.getScriptProperties().getProperty("DRIVE_SYNC_LAST_RUN");
    return lastRunStr ? new Date(lastRunStr) : null;
  } catch (e) {
    Logger.log("Error in getLastRunDate: " + e.message);
    return null;
  }
}

function saveLastRunDate() {
  try {
    const nowStr = new Date().toISOString();
    PropertiesService.getScriptProperties().setProperty("DRIVE_SYNC_LAST_RUN", nowStr);
  } catch (e) {
    Logger.log("Error in saveLastRunDate: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #278] בדיקת כפולים — אינדקס אחד לכל הרצה (קריאת הגליון פעם אחת)
// קובץ נחשב כפול אם ה-File_ID שלו כבר בעמודה A, או ששמו כבר מופיע
// בעמודה E (Source_Title) או בעמודה H (Attachment_Name) — כמו קובץ שהגיע
// קודם מהמייל ונשמר בתיקייה כעותק עם מזהה אחר.
// ══════════════════════════════════════════════════════════════════

function _s04_buildExistingIndex(sheet) {
  const index = { ids: {}, names: {} };
  try {
    const firstDataRow = (SHEET_CONFIG["ניהול_מיילים"] && SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW) || 5;
    const lastRow      = sheet.getLastRow();
    if (lastRow < firstDataRow) return index;

    const data = sheet.getRange(firstDataRow, 1, lastRow - firstDataRow + 1, 8).getValues(); // A-H
    data.forEach(function(row) {
      const id    = (row[0] || "").toString().trim(); // A = File_ID
      const title = (row[4] || "").toString().trim(); // E = Source_Title
      const att   = (row[7] || "").toString().trim(); // H = Attachment_Name
      if (id)    index.ids[id]      = true;
      if (title) index.names[title] = true;
      if (att)   index.names[att]   = true;
    });
  } catch (e) {
    Logger.log("Error in _s04_buildExistingIndex: " + e.message);
  }
  return index;
}

function preventDuplicates(index, fileId, fileName) {
  const name = (fileName || "").toString().trim();
  return !!(index.ids[fileId] || (name && index.names[name]));
}

// ══════════════════════════════════════════════════════════════════
// [Task #278] הגדרות הסריקה:
// S04_LOOKBACK_DAYS — מרווח ביטחון: נבדקים קבצים מ-7 ימים לפני הסריקה האחרונה,
//   כי קובץ חדש מופיע ברשימת התיקייה בדרייב באיחור של כמה דקות — בלי המרווח
//   קובץ שהועלה סמוך לסריקה נחשב "ישן" לתמיד. בדיקת הכפולים מונעת קליטה כפולה.
// S04_GOOGLE_MIME_PREFIX — קבצי גוגל (מסמך/גליון) בתיקייה הם שאריות המרה וקבצים
//   זמניים, לא מסמכים שהועלו — מדולגים.
// S04_TIME_ZONE — שעון ישראל (קיץ וחורף), במקום GMT+3 קבוע.
// ══════════════════════════════════════════════════════════════════

const S04_LOOKBACK_DAYS      = 7;
const S04_GOOGLE_MIME_PREFIX = "application/vnd.google-apps.";
const S04_TIME_ZONE          = "Asia/Jerusalem";

function _s04_scanFrom(lastRun) {
  return lastRun ? new Date(lastRun.getTime() - S04_LOOKBACK_DAYS * 24 * 60 * 60 * 1000) : null;
}

// ══════════════════════════════════════════════════════════════════
// [Task #278] זמן הקובץ להשוואה מול הסריקה האחרונה — המאוחר מבין תאריך
// ההעלאה לתיקייה (getDateCreated) ותאריך השינוי (getLastUpdated).
// קובץ ישן שהועלה עכשיו נשאר עם תאריך שינוי ישן — ולכן דולג בעבר.
// ══════════════════════════════════════════════════════════════════

function _s04_fileTime(file) {
  const created = file.getDateCreated();
  const updated = file.getLastUpdated();
  return created > updated ? created : updated;
}

// ══════════════════════════════════════════════════════════════════
// סנכרון Drive — גרסת PROD
// ══════════════════════════════════════════════════════════════════

function syncDriveFiles() {
  const folderId  = "1ZT-C06MdkuVGSZrpAQdp7kzXD68d2VqN";
  const sheetName = "ניהול_מיילים";
  const ss        = SpreadsheetApp.getActiveSpreadsheet();
  const sheet     = ss.getSheetByName(sheetName);

  if (!sheet) {
    SpreadsheetApp.getUi().alert("שגיאה: הגליון '" + sheetName + "' לא נמצא.");
    return;
  }

  const lastRun  = getLastRunDate();
  const scanFrom = _s04_scanFrom(lastRun);
  const folder   = DriveApp.getFolderById(folderId);
  const files    = folder.getFiles();
  const index    = _s04_buildExistingIndex(sheet);
  let addedCount = 0;

  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;
    if (file.getMimeType().indexOf(S04_GOOGLE_MIME_PREFIX) === 0) continue;

    const fileTime = _s04_fileTime(file);
    if (scanFrom && fileTime <= scanFrom) continue;

    const lastUpdatedDate = file.getLastUpdated();
    const name           = file.getName();
    const lastUpdatedStr = Utilities.formatDate(lastUpdatedDate, S04_TIME_ZONE, "dd/MM/yyyy");
    const id             = file.getId();
    const now            = Utilities.formatDate(new Date(), S04_TIME_ZONE, "dd/MM/yyyy");

    if (!preventDuplicates(index, id, name)) {
      sheet.appendRow([id, now, "Drive_Manual", "N/A", name, "עמוס ידני", lastUpdatedStr, name]);
      index.ids[id]     = true;
      index.names[name] = true;
      addedCount++;
    }
  }

  const currentRunTime = Utilities.formatDate(new Date(), S04_TIME_ZONE, "dd/MM/yyyy HH:mm");
  saveLastRunDate();
  SpreadsheetApp.getUi().alert(
    "הסנכרון הושלם.\nנוספו " + addedCount + " קבצים חדשים.\nזמן הסריקה: " + currentRunTime
  );
}

// ══════════════════════════════════════════════════════════════════
// סנכרון Drive — גרסת LAB (עם לוגים מפורטים)
// ══════════════════════════════════════════════════════════════════

function syncDriveFiles_LAB() {
  Logger.log("--- התחלת ריצת סנכרון LAB ---");

  const folderId  = "1ZT-C06MdkuVGSZrpAQdp7kzXD68d2VqN";
  const sheetName = "ניהול_מיילים";
  const ss        = SpreadsheetApp.getActiveSpreadsheet();
  const sheet     = ss.getSheetByName(sheetName);

  const lastRun  = getLastRunDate();
  const scanFrom = _s04_scanFrom(lastRun);
  Logger.log("תאריך סריקה אחרונה: " + (lastRun ? lastRun.toISOString() : "מעולם לא הורץ") +
    " | נבדקים קבצים מ: " + (scanFrom ? scanFrom.toISOString() : "ההתחלה"));

  if (!sheet) {
    Logger.log("שגיאה קריטית: הגליון לא נמצא");
    return;
  }

  const folder         = DriveApp.getFolderById(folderId);
  const files          = folder.getFiles();
  const index          = _s04_buildExistingIndex(sheet);
  let addedCount       = 0;
  let skippedCount     = 0;
  let oldFilesSkipped  = 0;
  let googleSkipped    = 0;

  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;

    const name = file.getName();
    if (file.getMimeType().indexOf(S04_GOOGLE_MIME_PREFIX) === 0) {
      googleSkipped++;
      continue;
    }

    const fileTime = _s04_fileTime(file);

    if (scanFrom && fileTime <= scanFrom) {
      Logger.log("דולג — קובץ ישן: " + name);
      oldFilesSkipped++;
      continue;
    }

    const lastUpdatedDate = file.getLastUpdated();
    const lastUpdatedStr = Utilities.formatDate(lastUpdatedDate, S04_TIME_ZONE, "dd/MM/yyyy");
    const id             = file.getId();
    const now            = Utilities.formatDate(new Date(), S04_TIME_ZONE, "dd/MM/yyyy");

    Logger.log("בודק קובץ חדש/מעודכן: " + name);

    if (!preventDuplicates(index, id, name)) {
      sheet.appendRow([id, now, "Drive_Manual", "N/A", name, "עמוס ידני", lastUpdatedStr, name]);
      index.ids[id]     = true;
      index.names[name] = true;
      addedCount++;
      Logger.log("סטטוס: חדש → נוסף לגליון");
    } else {
      skippedCount++;
      Logger.log("סטטוס: כפול → דולג");
    }
  }

  saveLastRunDate();
  Logger.log("--- סיום סנכרון LAB ---");
  Logger.log("סיכום: " + addedCount + " נוספו | " + skippedCount + " כפולים | " + oldFilesSkipped + " ישנים | " +
    googleSkipped + " קבצי גוגל");

  ss.toast(
    "סנכרון LAB הסתיים. נוספו: " + addedCount + " | ישנים שדולגו: " + oldFilesSkipped,
    "סנכרון Drive"
  );
}