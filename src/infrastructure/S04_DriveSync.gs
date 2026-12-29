/**
 * MedicalPilot — S04_DriveSync.gs
 * @version 1.5.0 | @updated 29/12/2026 20:55 | @service S04
 * @git https://raw.githubusercontent.com/cohenamos07/MedicalPilot/main/src/infrastructure/S04_DriveSync.gs
 * @description סריקת תיקיות הקליטה בדרייב וקליטת קבצים חדשים לגליון ניהול_מיילים — שורה לכל קובץ.
 *          שני מקורות (S04_SOURCES), לכל אחד תיקייה, ערך Source ומועד סריקה אחרונה משלו:
 *          drive — תיקיית Docs, Source="Drive_Manual"; whatsapp — תיקיית ווטסאפ, Source="WhatsApp". קובץ נבדק אם הזמן שלו (המאוחר מבין
 *          תאריך ההעלאה לתיקייה ותאריך השינוי) מאוחר מ-7 ימים לפני הסריקה האחרונה; קבצי גוגל
 *          (מסמך/גליון) וקבצים באשפה מדולגים; כפילות — לפי File_ID בלבד. קובץ עם שם שכבר קיים
 *          נקלט, ו-S05 קובע לפי טביעה אם הוא כפול מדויק.
 *          ליבה בלי חלונות (_s04_sync) — מתאימה גם להרצה מתוזמנת; syncDriveFiles ו-syncWhatsAppFiles
 *          מוסיפות הודעת סיום.
 * @impacts סריקת Drive וקליטת קבצים לגליון ניהול_מיילים.
 *          ניהול_מיילים: קורא A-H פעם אחת לכל הרצה (File_ID, Source_Title, Attachment_Name)
 *          וכותב A-H בלבד בשורה חדשה (appendRow); B ו-G — שעון ישראל, dd/MM/yyyy HH:mm:ss.
 *          Script Properties: DRIVE_SYNC_LAST_RUN, WHATSAPP_SYNC_LAST_RUN (קריאה וכתיבה).
 *          תלויות: Drive API, גליון ניהול_מיילים, Service_Folders, SHEET_CONFIG (COLUMN_MAP.gs).
 *          מופעל מהאייקון — אינו חלק מזרימת עיבוד אוטומטי.
 * @callers ViewEngine.gs (אייקון "[ S04 Drive ]" — syncDriveFiles; אייקון "[ S03 WhatsApp ]" — syncWhatsAppFiles) |
 *          syncDriveFiles_LAB — הרצה מהעורך
 * @functions getLastRunDate | saveLastRunDate | _s04_buildExistingIndex | preventDuplicates |
 *          _s04_scanFrom | _s04_fileTime | _s04_stamp | _s04_sync | _s04_runWithMessage |
 *          syncDriveFiles | syncWhatsAppFiles | syncDriveFiles_LAB (+ S04_SOURCES)
 * @changes [v1.5.0] Task #196 — קליטה מתיקיית ווטסאפ
 */
// ══════════════════════════════════════════════════════════════════
// ניהול תאריך ריצה אחרונה (Incremental Sync)
// [Task #196] propKey — מאפיין נפרד לכל מקור (S04_SOURCES), כדי שסריקת מקור אחד לא תדלג על קבצים במקור האחר
// ══════════════════════════════════════════════════════════════════

function getLastRunDate(propKey) {
  try {
    const lastRunStr = PropertiesService.getScriptProperties().getProperty(propKey);
    return lastRunStr ? new Date(lastRunStr) : null;
  } catch (e) {
    Logger.log("Error in getLastRunDate: " + e.message);
    return null;
  }
}

function saveLastRunDate(propKey) {
  try {
    const nowStr = new Date().toISOString();
    PropertiesService.getScriptProperties().setProperty(propKey, nowStr);
  } catch (e) {
    Logger.log("Error in saveLastRunDate: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #278] אינדקס השורות הקיימות — קריאת הגליון פעם אחת לכל הרצה.
// [Task #293] קובץ מדולג רק אם ה-File_ID שלו כבר בעמודה A. שם זהה (E / H) נספר לדיווח בלבד: מסמך אחר
// עם אותו שם היה נעלם בלי הודעה. אותו קובץ שהועלה שוב מזוהה ב-S05 לפי טביעה ("כפול מדויק").
// כשל בקריאת הגליון נזרק — אינדקס ריק היה גורם לקליטה חוזרת של קבצים שכבר בגליון.
// ══════════════════════════════════════════════════════════════════

function _s04_buildExistingIndex(sheet) {
  const index = { ids: {}, names: {} };
  const firstDataRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const lastRow      = sheet.getLastRow();
  if (lastRow < firstDataRow) return index;

  sheet.getRange(firstDataRow, 1, lastRow - firstDataRow + 1, 8).getValues().forEach(function(row) { // A-H
    const id    = (row[0] || "").toString().trim(); // A = File_ID
    const title = (row[4] || "").toString().trim(); // E = Source_Title
    const att   = (row[7] || "").toString().trim(); // H = Attachment_Name
    if (id)    index.ids[id]      = true;
    if (title) index.names[title] = true;
    if (att)   index.names[att]   = true;
  });
  return index;
}

function preventDuplicates(index, fileId) {
  return !!index.ids[fileId];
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
const S04_SHEET              = "ניהול_מיילים";
const S04_MAX_MS             = 240000; // עצירה לפני מגבלת הזמן של גוגל; הרצה חוזרת ממשיכה

// [Task #196] מקורות הקליטה: תיקייה, הערך בעמודה C (Source), מאפיין הסריקה האחרונה ושם להודעות.
// לא לשנות את lastRunKey של drive — הוא נקרא גם ב-S01 (System_HealthCheck, NetworkDiagnostics).
const S04_SOURCES = {
  drive:    { folderId: "1ZT-C06MdkuVGSZrpAQdp7kzXD68d2VqN", source: "Drive_Manual",
              lastRunKey: "DRIVE_SYNC_LAST_RUN",    label: "Drive" },
  whatsapp: { folderId: "1hKgrOpPQ0NqisM1gKC0fVPXIRxy79mdz", source: "WhatsApp",
              lastRunKey: "WHATSAPP_SYNC_LAST_RUN", label: "ווטסאפ" }
};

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

// [Task #304] תאריך עם שעה ודקות, כמו בקליטה מהמייל (S03)
function _s04_stamp(date) {
  return Utilities.formatDate(date, S04_TIME_ZONE, "dd/MM/yyyy HH:mm:ss");
}

// ══════════════════════════════════════════════════════════════════
// [Task #293] ליבת הסנכרון — בלי הודעות מסך (מתאימה גם להרצה מתוזמנת).
// זורקת שגיאה אם הגליון או התיקייה לא זמינים. קובץ בודד שנכשל — נרשם, והסריקה ממשיכה; הוא ייבדק שוב
// בסריקה הבאה (מרווח 7 ימים). זמן הסריקה נשמר רק אם כל התיקייה נסרקה.
// ══════════════════════════════════════════════════════════════════

// [Task #196] src — אחד מהמקורות ב-S04_SOURCES
function _s04_sync(src) {
  const t0    = Date.now();
  const out   = { added: 0, sameName: [], known: 0, old: 0, google: 0, failed: [], stopped: false };
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(S04_SHEET);
  if (!sheet) throw new Error("הגליון '" + S04_SHEET + "' לא נמצא");

  const scanFrom = _s04_scanFrom(getLastRunDate(src.lastRunKey));
  const index    = _s04_buildExistingIndex(sheet);
  const files    = DriveApp.getFolderById(src.folderId).getFiles();

  while (files.hasNext()) {
    if (Date.now() - t0 > S04_MAX_MS) { out.stopped = true; break; }
    const file = files.next();
    let name = "";
    try {
      name = file.getName();
      if (file.isTrashed()) continue;
      if (file.getMimeType().indexOf(S04_GOOGLE_MIME_PREFIX) === 0) { out.google++; continue; }
      if (scanFrom && _s04_fileTime(file) <= scanFrom) { out.old++; continue; }

      const id = file.getId();
      if (preventDuplicates(index, id)) { out.known++; continue; }

      sheet.appendRow([id, _s04_stamp(new Date()), src.source, "N/A", name, "עמוס ידני",
                       _s04_stamp(file.getLastUpdated()), name]);
      if (index.names[name.trim()]) out.sameName.push(name);
      index.ids[id]            = true;
      index.names[name.trim()] = true;
      out.added++;
      Logger.log("[S04] " + src.label + " — נקלט: " + name);
    } catch (e) {
      out.failed.push(name || "קובץ לא מזוהה");
      Logger.log("[S04] ⚠️ קובץ נכשל: " + name + " — " + e.message);
    }
  }

  SpreadsheetApp.flush();
  if (!out.stopped) saveLastRunDate(src.lastRunKey);
  Logger.log("[S04] סנכרון " + src.label + " — " + JSON.stringify(out) + " | " + Math.round((Date.now() - t0) / 1000) + " שניות");
  return out;
}

// הפעלה מאייקון — הליבה + הודעת סיום (משותפת לשני המקורות)
function _s04_runWithMessage(src) {
  let msg;
  try {
    const res = _s04_sync(src);
    msg = (res.stopped ? "⏸ סנכרון " + src.label + " נעצר בגלל מגבלת זמן — להריץ שוב." : "סנכרון " + src.label + " הושלם.") +
      "\nנוספו " + res.added + " קבצים חדשים." +
      (res.sameName.length ? "\nמתוכם עם שם שכבר קיים (S05 יבדוק אם הם כפולים): " + res.sameName.join(", ") : "") +
      (res.failed.length ? "\n⚠️ לא נקלטו בגלל שגיאה: " + res.failed.join(", ") : "") +
      "\nזמן הסריקה: " + _s04_stamp(new Date()).substring(0, 16);
  } catch (e) {
    Logger.log("[S04] שגיאה: " + e.message);
    msg = "שגיאה: " + e.message;
  }
  SpreadsheetApp.getUi().alert(msg);
}

// אייקון "[ S04 Drive ]"
function syncDriveFiles() {
  _s04_runWithMessage(S04_SOURCES.drive);
}

// [Task #196] אייקון "[ S03 WhatsApp ]"
function syncWhatsAppFiles() {
  _s04_runWithMessage(S04_SOURCES.whatsapp);
}

// הרצה מהעורך — הליבה + סיכום בהודעה צפה (הפירוט בלוג)
function syncDriveFiles_LAB() {
  const res = _s04_sync(S04_SOURCES.drive);
  SpreadsheetApp.getActiveSpreadsheet().toast(
    "סנכרון LAB הסתיים. נוספו: " + res.added + " | ישנים שדולגו: " + res.old,
    "סנכרון Drive"
  );
}