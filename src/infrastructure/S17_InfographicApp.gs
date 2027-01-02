/**
 * @file        S17_InfographicApp.gs
 * @version 1.14.0 | @updated 02/01/2027 20:17 | @service S17
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S17_InfographicApp.gs
 * @description יישום האינפוגרפיקה לרופא (Task #260) — צד השרת. בונה את נתוני התצוגה מהקודים בלבד (לא
 *              מקריאת המסמך) ומגיש את App_Infographic.html בשתי דרכים: יישום ווב (doGet, גישה "רק אני")
 *              וחלון גדול בתוך הגליון מאייקון בעמודה E ביומן_אירועים_רפואי, על המסמך של השורה המסומנת.
 *              הגליון נפתח לפי מזהה (openById). רכיבי הנתונים:
 *              רשומות — כל שורות יומן_מצב_רפואי, מקובצות למסמכים לפי File_ID ומסודרות לפי תאריך (בניית
 *                הרשומה — _labInfographic_buildRecord ב-ViewEngine.gs, בתוספת צד, מצב איבר, מונח, גודל,
 *                גורם, איברי ייחוס, סטטוס וקרבה); קטלוגים, אייקונים, התמחויות וכללי סינון.
 *              מעבדה (s17_buildLab) — בדיקות_דם מקובצות לפי LOINC (בלי קוד — לפי שם), שם בינלאומי מקטלוג
 *                מאפייני המעבדה, נקודות זמן עם ערך, טווח, סימון H/L/A, אימות ו-File_ID; איבר מטרה וייחוס
 *                בירושה LOINC ← פאנל ← מערכת (בלוק שיוך_איברים); שם קצר וטווח ייחוס לפי מין המטופל מבלוק
 *                טווחי_ייחוס (s17_readRefRanges — מאתר את הבלוק לפי התווית בשורה 3), רק לנקודה בלי טווח
 *                מהמסמך. מסמך שנמצא רק במעבדה / בגנטיקה — requested="lab" / "gen".
 *              מצב נוכחי (s17_buildNow) — תרופות מאוחדות לפי חומר פעיל (INN מקטלוג ATC): המסמך האחרון קובע לפי
 *                Doc_Date (s17_docDates), המינון מהמסמך האחרון שיש בו מינון (s17_medDose), "הופסק" ותאריך "נכון ל-";
 *                הנחיות (קוד, יעד, תאריך יעד, פתוחה/בוצעה) — יעד שזהה לתאריך המסמך נחשב בלי יעד, נוסח קבוע לא מוצג,
 *                הנחיה זהה פעם אחת; מספר המסמכים שנבדקו (s17_countSourceDocs).
 *                המלצה לתביעת ביטוח (INS10) לא נכנסת לנתוני התצוגה בכלל.
 *              גנטיקה (s17_buildGen) — שורה לכל תכונה (מאוחדת לפי Trait_Code; שורה בלי קוד לא מוצגת), נטייה 0-3, ACMG.
 *              בעיות רפואיות — שם אחיד לפי מילון שמות נרדפים (S17_PROBLEM_SYNONYMS); ממצא שאינו בעיה והסבר כללי
 *                ממכתב ייעוץ גנטי מסומנים ולא נכנסים לרשימת הבעיות.
 *              תמונות איברים (s17_loadOrganPack) — קובץ organ_pack.json מהדרייב, להגדלת איבר בלשונית היסטוריה.
 *              פרופיל (s17_buildProfile) — הרשומה הראשונה מסוג מטופל בפרופיל_מטופלים_מטפלים: מין, שנת
 *                לידה, גיל, הדגמה.
 *              "רענן אינפוגרפיקה" (s17_refreshInfographic) — הרענון המשותף (s17_refreshCore): בניית הנתונים
 *                בלי קישורי מקור ← סנכרון עותק הצפייה (s17_syncViewCopy: נמענים + קובץ לכל תחום פתיחה ותמיד
 *                גם ALL, מפוצל לתאים ב-s17_splitChunks ונבדק בקריאה חוזרת) ← מפתח הקישור האישי (s17_ownerKey,
 *                נשמר רק במאפייני הסקריפט) ו-SHA-256 שלו ללשונית "הגדרות" בעותק (s17_writeOwnerHash) ←
 *                עמודות R-U בגליון האנשים: Viewer_Link (?p=Person_ID), Owner_Link (?o=מפתח, שורת המטופל),
 *                WhatsApp_Link (wa.me — s17_waNumber: 05X ← 972, חו"ל כמו שהוא) ו-Link_Updated. בלי הודעות.
 *              "שלח לנמען" (s17_sendInfographicToSelected, לשעבר "שלח לרופא") — שורות שסומנו ← בדיקה
 *                (s17_checkRecipients: מטפל / בן משפחה, פעיל, אימייל, מזהה תקין ולא כפול) ← הרענון המשותף ←
 *                חלון תצוגה מקדימה (s17_buildPreviewHtml: האינפוגרפיקה המלאה + פס שליחה, ☑ מייל / ☐ ווטסאפ) ←
 *                s17_sendFromPreview: בודקת שוב מול הגליון, מייל ישיר (טיוטה שנשלחת מיד, s17_mailBody),
 *                טקסט ווטסאפ להעתקה ידנית (s17_waText) ו-Last_Sent "תאריך שעה · מייל + ווטסאפ".
 *                ייצוא ידני של קובץ HTML עצמאי: s17_exportSnapshotForDoctor.
 * @impacts     קריאה: יומן_מצב_רפואי, בדיקות_דם, תרופות_קבועות, הנחיות_רפואיות_ומשימות, בדיקות_גנטיות,
 *              פרופיל_מטופלים_מטפלים (עמודות לפי כותרות שורה 4, נתונים משורה 5); יומן_אירועים_רפואי —
 *              File_ID; ניהול_מיילים — File_ID, Doc_Date; organ_pack.json (תיקיית תמונות_איברים);
 *              מיפוי_קודים — לפי מספרי עמודה קבועים: איברים A, אירוע E, התמחות J, חומרה O,
 *              ודאות Y, מצב איבר AD, צד AI, תרופות BA, מאפייני מעבדה BG, תכונות BM, פאנלים BS, הנחיות BX,
 *              שיוך_איברים CI-CM; לפי תווית: טווחי_ייחוס (כרגע CO-CT); תיקיית האייקונים בדרייב (מטמון
 *              CacheService, 6 שעות, לפי מזהה קובץ).
 *              כתיבה: יומן_אירועים_רפואי — אייקון בתא E2 ותווית בתא E3 בלבד (setupInfographicAppIconEvents;
 *              setupMedicalEventsIcons ב-ViewEngine.gs מוחקת את כל האייקונים — אחריה יש להריץ שוב);
 *              פרופיל_מטופלים_מטפלים — Last_Sent ועמודות R-U (Viewer_Link, Owner_Link, WhatsApp_Link,
 *              Link_Updated — נדרסות בכל רענון); מייל ישיר לנמען (שירות Gmail המתקדם — טיוטה + שליחה,
 *              gmail.modify); עותק הצפייה MedicalPilot_Infographic_View — לשוניות נמענים ותוכן נכתבות מחדש
 *              בכל רענון / שליחה, לשונית הגדרות — שורת Owner_Key_Hash בלבד (נוצרת אם חסרה; יומן_כניסות לא
 *              נוגעים); מאפייני הסקריפט — S17_OWNER_KEY; קובץ HTML בתיקיית הגליון (ייצוא ידני).
 *              הרשאות: openById, script.container.ui (auth_07/auth_08 ב-Auth_Check.gs).
 *              תלויות: ViewEngine.gs (_labInfographic_buildRecord, _labInfographic_loadIconMap,
 *              _labInfographic_blobToDataUri, LAB_INFOGRAPHIC_TRIGGER_ICON_FILE_ID,
 *              LAB_INFOGRAPHIC_SPECIALTY_FILTER), S13_ExtractMedical.gs (S13_BODY_SYSTEMS),
 *              S15_EnrichCatalog.gs (_s15_isInsuranceRow), appsscript.json
 *              (בלוק webapp), פרויקט הצפייה MedicalPilot_Viewer (S18_LinkViewer.gs — מבנה הלשוניות ותבנית
 *              המזהה).
 * @callers     יישום ווב (doGet) | אייקון ביומן_אירועים_רפואי, תא E2 (runInfographicAppIconEvents) |
 *              אייקונים בפרופיל_מטופלים_מטפלים: "שלח לנמען" A2 (s17_sendInfographicToSelected), "רענן
 *              אינפוגרפיקה" B2 (s17_refreshInfographic) | פס השליחה בתצוגה המקדימה (s17_sendFromPreview) |
 *              App_Infographic.html (s17_include, בתבנית) | הרצה ידנית מהעורך (setupInfographicAppIconEvents
 *              — מפנה ל-setupSheetStructure ב-ViewEngine.gs; s17_exportSnapshotForDoctor)
 * @functions   doGet | s17_renderPage | runInfographicAppIconEvents | setupInfographicAppIconEvents |
 *              s17_include | s17_readCatalogBlock | s17_buildCatalogs | s17_dateToTs | s17_loadIcons | s17_loadOrganPack |
 *              s17_readOrganLinks | s17_readRefRanges | s17_buildLab | s17_readSheetObjects |
 *              s17_countSourceDocs | s17_docDates | s17_medDose | s17_buildNow | s17_buildGen | s17_buildProfile | s17_buildPayload |
 *              s17_exportSnapshotForDoctor | s17_buildSnapshotHtml | s17_stripSourceLinks | s17_syncViewCopy |
 *              s17_splitChunks | s17_pidRowMap | s17_readPeople | s17_specMaps | s17_checkRecipients |
 *              s17_ownerKey | s17_sha256Hex | s17_writeOwnerHash | s17_waNumber | s17_waText | s17_waLink |
 *              s17_refreshCore | s17_refreshInfographic | s17_sendInfographicToSelected | s17_escHtml |
 *              s17_buildPreviewHtml | s17_mailBody | s17_sendFromPreview | s17_createDraftWithHtml
 *              (+ S17_PROFILE_SHEET_NAME, S17_SEND_TYPES, S17_GMAIL_DRAFTS_URL, S17_VIEW_SHEET_ID,
 *              S17_VIEW_URL, S17_VIEW_PID_PATTERN, S17_VIEW_DEFAULT_KEY, S17_VIEW_CHUNK_CHARS,
 *              S17_OWNER_KEY_PROP, S17_VIEW_SETTINGS, S17_OWNER_HASH_KEY, S17_WA_BASE, S17_LINK_COLS,
 *              S17_MAP_COL_LINK, S17_REF_BLOCK_LABEL, S17_MAIL_SHEET_NAME, S17_ORGAN_PACK_ID,
 *              S17_ORGAN_VIEW_ICONS, S17_PROBLEM_SYNONYMS, S17_NOT_PROBLEM, S17_BOILERPLATE_INSTR)
 * @changes     [v1.14.0] Task #197 — המלצות לתביעת ביטוח לא מוצגות
 */

// ══════════════════════════════════════════════════════════════════
// [Task #260] יישום ווב עצמאי לאינפוגרפיקה — שלב 1: מצב אירוע (מסמך)
// הפריסה: "הפעל בתור: אני", "למי יש גישה: רק אני".
// אין גליון פעיל ביישום ווב — הגליון נפתח לפי מזהה (openById), והקטלוג
// נקרא בפונקציה מקבילה ל-_s16_readCatalogBlock שמקבלת את הגליון כפרמטר.
// בניית הרשומה — שימוש חוזר ב-_labInfographic_buildRecord (ViewEngine.gs),
// בתוספת שדות צד/מצב איבר/מונח/גודל/גורם שהיא אינה מחזירה.
// קריאה בלבד — לא כותב לשום גליון.
// ══════════════════════════════════════════════════════════════════

const S17_SPREADSHEET_ID      = "1uYnt-wleYpuk1ZrX7fTn2HDZ12PNWBEFRDGqHQN_U4I";
const S17_SOURCE_SHEET_NAME   = "יומן_מצב_רפואי";
const S17_CODE_MAP_SHEET_NAME = "מיפוי_קודים";
const S17_HEADER_ROW          = 4;
const S17_FIRST_DATA_ROW      = 5;
const S17_ICON_CACHE_PREFIX   = "S17_ICON_";
const S17_ICON_CACHE_SECONDS  = 21600;   // 6 שעות — המקסימום של CacheService
const S17_ICON_CACHE_MAX_LEN  = 95000;   // מגבלת ערך במטמון ~100KB

// בלוקי הקטלוג במיפוי_קודים (עמודה ראשונה של כל בלוק)
const S17_MAP_COL_ORGAN     = 1;   // A-D  איברים
const S17_MAP_COL_EVENT     = 5;   // E-I  קודי אירוע
const S17_MAP_COL_SPECIALTY = 10;  // J-N  התמחויות
const S17_MAP_COL_SEVERITY  = 15;  // O-S  חומרה
const S17_MAP_COL_CERTAINTY = 25;  // Y-AC ודאות
const S17_MAP_COL_STATE     = 30;  // AD-AH מצב איבר
const S17_MAP_COL_SIDE      = 35;  // AI-AM צד איבר
const S17_MAP_COL_LAB       = 59;  // BG-BL מאפייני מעבדה (LOINC)
const S17_MAP_COL_PANEL     = 71;  // BS-BW פאנלים

// [שלב 3] גליון המעבדה — תוצאה לשורה (Task #263)
const S17_LAB_SHEET_NAME    = "בדיקות_דם";

// [שלב 4] לשונית "עכשיו" — תרופות והנחיות (Task #256, #261)
const S17_MEDS_SHEET_NAME   = "תרופות_קבועות";
const S17_INSTR_SHEET_NAME  = "הנחיות_רפואיות_ומשימות";
const S17_MAP_COL_ATC       = 53;  // BA-BF מאגר תרופות (ATC)
const S17_MAP_COL_INSTR     = 76;  // BX-CB סוגי הנחיות

// [שלב 4] לשונית "גנטיקה" — שורה לכל תכונה (Task #264)
const S17_GEN_SHEET_NAME    = "בדיקות_גנטיות";
const S17_MAP_COL_TRAIT     = 65;  // BM-BR תכונות_גנטיות
const S17_GEN_TENDENCY_LEVEL = { "אין": 0, "נמוכה": 1, "בינונית": 2, "גבוהה": 3 };
const S17_GEN_ACMG_ABBR = { "פתוגני": "P", "כנראה פתוגני": "LP", "משמעות לא ודאית": "VUS",
                            "כנראה שפיר": "LB", "שפיר": "B" };

// [Task #293] ניהול_מיילים — תאריך המסמך (Doc_Date) לפי File_ID; קובע איזו שורת תרופה היא העדכנית
const S17_MAIL_SHEET_NAME   = "ניהול_מיילים";
// [Task #293] חבילת תמונות האיברים (תיקיית תמונות_איברים) — קובץ JSON אחד: מפתח תמונה ← data URI
const S17_ORGAN_PACK_ID     = "1y3aNNlB2ERc1NAQNvQq1LeyqRT4zhWBA";
// [Task #293] אייקוני הסמנים בלשונית היסטוריה (App_Infographic) — נטענים גם כשאין רשומה עם הקוד עצמו
const S17_ORGAN_VIEW_ICONS  = ["SYS00", "SYS00A", "SYS01", "SYS01B", "SYS01I", "SYS01J", "SYS01O", "SYS02A", "SYS03A",
  "SYS04", "SYS04A", "SYS05B", "SYS05D", "SYS05E", "SYS06A", "SYS06B", "SYS06E", "SYS07A", "SYS09A", "SYS09C", "SYS09F",
  "SYS10A", "SYS10B", "SYS10C", "SYS10F", "SYS10I", "SYS11A", "SYS12A", "SYS13", "SYS13A", "SYS13B"];
// [Task #293] שמות נרדפים של אותה אבחנה — מוצגים כבעיה אחת, בשם הראשון. הכלל הראשון שמתאים קובע.
const S17_PROBLEM_SYNONYMS = [
  [/^(controlled )?(niddm|iddm|dm|t2dm)$|diabetes/i,                       "type 2 diabetes (T2DM)"],
  [/^htn$|hypertension/i,                                                  "hypertension (HTN)"],
  [/lipid(a)?emia|cholesterol/i,                                           "dyslipidemia"],
  [/^osa$|sleep apnea|^apnea|central (apnea|events)|^ohs$/i,               "sleep apnea (OSA)"],
  [/^bph$|prostatic hyperplasia/i,                                         "benign prostatic hyperplasia (BPH)"],
  [/^s\/p nephrectomy$/i,                                                  "s/p nephrectomy"],
  [/\brcc\b|renal cell|metastatic carcinoma/i,                             "renal cell carcinoma (RCC)"],
  [/^s\/p hemithyroidectomy$/i,                                            "s/p hemithyroidectomy"],
  [/thyroid carcinoma|papillary carcinoma|follicular carcinoma/i,          "thyroid carcinoma"],
  [/pathologic(al)? fracture/i,                                            "pathological fracture"],
  [/^gerd$|reflux/i,                                                       "GERD"],
  [/sleeve|bariatric/i,                                                    "bariatric surgery (sleeve)"],
  [/obes|overweight/i,                                                     "obesity"],
  [/an(a)?emia/i,                                                          "anemia"],
  [/dilated (ascending )?aorta/i,                                          "dilated ascending aorta"],
  [/enlarged lymph|lymphadenopathy/i,                                      "lymphadenopathy"],
  [/bullous/i,                                                             "bullous lesions"],
  [/daytime sleepiness|fatigue/i,                                          "fatigue"],
  [/white coverings|membranous coverings/i,                                "oral mucosal lesions"]
];
// [Task #293] רישום טכני שאינו בעיה רפואית — לא מוצג ברשימת הבעיות
const S17_NOT_PROBLEM = /^(background diseases|no complications|antibiotic therapy|oncology|low risk|fit for work|normal\b.*|no .*|wound normal)$/i;
// [Task #293] נוסח קבוע של מכתבים — לא הנחיה אישית, לא מוצג
const S17_BOILERPLATE_INSTR = /צילומים קודמים|בדיקות קודמות להשווא|לפנות לרופא המטפל (עם דוח|אשר יסביר)|להגיע עם מכתב זה/;

// משפחות קוד אירוע שמייצגות את המסמך עצמו (בדיקה/אשפוז) — לכותרת המסמך
const S17_DOC_EVENT_FAMILIES = ["A0", "A1", "A2", "A3", "A4", "A5", "A6"];

// [Task #260] הפעלה מגליון יומן_אירועים_רפואי — אייקון בעמודה E, שורה 2
const S17_EVENTS_SHEET_NAME    = "יומן_אירועים_רפואי";
const S17_EVENTS_ICON_COL      = 5;   // E
const S17_EVENTS_ICON_ROW      = 2;
const S17_EVENTS_LABEL         = "[ אינפוגרפיקה ]";
const S17_EVENTS_ICON_SCRIPT   = "runInfographicAppIconEvents";
const S17_DIALOG_WIDTH         = 1400;  // הגליון מקטין אוטומטית לגודל החלון
const S17_DIALOG_HEIGHT        = 900;

// בניית דף התצוגה — משותף ליישום הווב (web) ולחלון בתוך הגליון (dialog)
// [Task #296] opts (לא חובה): payload — נתונים שכבר נבנו (קובץ לנמענים — נבנים פעם אחת);
// openSpecialty — קוד SPEC לפתיחה בלשונית היסטוריה מסוננת; recipientMode — קובץ לנמען חיצוני.
function s17_renderPage(docKey, hostMode, opts) {
  opts = opts || {};
  const payload = opts.payload || s17_buildPayload(docKey || "");
  payload.hostMode      = hostMode;
  payload.openSpecialty = opts.openSpecialty || "";
  payload.recipientMode = !!opts.recipientMode;
  const template = HtmlService.createTemplateFromFile("App_Infographic");
  // הגנה מפני סגירת תגית script בתוך הנתונים
  template.dataJson = JSON.stringify(payload).replace(/</g, "\\u003c");
  return template.evaluate()
    .setTitle("MedicalPilot — אינפוגרפיקה")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  return s17_renderPage(params.doc || "", "web");
}

// [Task #260] אייקון האינפוגרפיקה בגליון יומן_אירועים_רפואי — פותח את
// התצוגה בחלון גדול שמכסה את הגליון, על המסמך של השורה המסומנת (File_ID).
// יציאה — כפתור "סגור" בחלון, חזרה לגליון.
function runInfographicAppIconEvents() {
  try {
    const ui    = SpreadsheetApp.getUi();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    let fileId = "";
    const activeRow = sheet.getActiveCell().getRow();
    if (activeRow >= S17_FIRST_DATA_ROW) {
      const lastCol = sheet.getLastColumn();
      const headers = sheet.getRange(S17_HEADER_ROW, 1, 1, lastCol).getValues()[0];
      const fileCol = headers.indexOf("File_ID") + 1;
      if (fileCol > 0) {
        fileId = (sheet.getRange(activeRow, fileCol).getValue() || "").toString().trim();
      }
    }
    const html = s17_renderPage(fileId, "dialog")
      .setWidth(S17_DIALOG_WIDTH)
      .setHeight(S17_DIALOG_HEIGHT);
    ui.showModalDialog(html, "MedicalPilot — אינפוגרפיקה");
  } catch (e) {
    Logger.log("[S17] שגיאה ב-runInfographicAppIconEvents: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// [Task #260] הכנסת אייקון האינפוגרפיקה לגליון יומן_אירועים_רפואי (עמודה E,
// שורה 2) ותווית בשורה 3. הרצה ידנית פעם אחת. לא מוחקת אייקונים אחרים, ולא
// משכפלת אם האייקון כבר קיים.
// שים לב: setupMedicalEventsIcons (ViewEngine.gs) מוחקת את כל האייקונים
// בגליון — אחרי הרצתה יש להריץ שוב את הפונקציה הזו.
function setupInfographicAppIconEvents() {
  // [Task #290] הופנתה לתוכנית האחת (setupSheetStructure, ViewEngine.gs) — האייקון מוצב שם לפי המפה
  setupSheetStructure(S17_EVENTS_SHEET_NAME);
}

// הכללת קובץ HTML נוסף בתוך התבנית (App_BodyModels)
function s17_include(fileName) {
  return HtmlService.createHtmlOutputFromFile(fileName).getContent();
}

// מקבילה ל-_s16_readCatalogBlock — מקבלת את הגליון כפרמטר
function s17_readCatalogBlock(codeSheet, mapFirstCol) {
  const options = [];
  if (!codeSheet) return options;
  const lastRow = codeSheet.getLastRow();
  if (lastRow < S17_FIRST_DATA_ROW) return options;
  const data = codeSheet.getRange(S17_FIRST_DATA_ROW, mapFirstCol,
    lastRow - S17_FIRST_DATA_ROW + 1, 5).getValues();
  data.forEach(function(rowVals) {
    const code = (rowVals[0] || "").toString().trim();
    if (!code) return;
    options.push({
      code: code,
      name: (rowVals[1] || "").toString().trim(),
      desc: (rowVals[2] || "").toString().trim(),
      raw:  (rowVals[3] || "").toString().trim()
    });
  });
  return options;
}

// קטלוגים במבנה ש-_labInfographic_buildRecord מצפה לו + בלוקים נוספים
function s17_buildCatalogs(ss) {
  const codeSheet = ss.getSheetByName(S17_CODE_MAP_SHEET_NAME);
  const catalogs = {
    organs: {}, eventFamilies: {}, certainty: {}, specialties: [],
    severity: {}, states: {}, sides: {}
  };
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_ORGAN).forEach(function(o) {
    catalogs.organs[o.code] = o.name;
  });
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_EVENT).forEach(function(o) {
    catalogs.eventFamilies[o.code] = o.name;
  });
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_SPECIALTY).forEach(function(o) {
    catalogs.specialties.push({ code: o.code, name: o.name || o.code });
  });
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_SEVERITY).forEach(function(o) {
    catalogs.severity[o.code] = o.name;
  });
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_CERTAINTY).forEach(function(o) {
    catalogs.certainty[o.code] = { name: o.name, raw: o.raw };
  });
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_STATE).forEach(function(o) {
    catalogs.states[o.code] = o.name;
  });
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_SIDE).forEach(function(o) {
    catalogs.sides[o.code] = o.name;
  });
  return catalogs;
}

// תאריך DD/MM/YYYY → חותמת זמן (או null)
function s17_dateToTs(text) {
  const m = (text || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime() : null;
}

// אייקונים כ-data URI, עם מטמון לפי מזהה קובץ (החלפת קובץ = מזהה חדש)
function s17_loadIcons(keys, iconMap) {
  const icons = {};
  const cache = CacheService.getScriptCache();
  const fileIdByKey = {};
  keys.forEach(function(key) {
    fileIdByKey[key] = key.indexOf("FILE:") === 0 ? key.substring(5) : (iconMap[key] || "");
  });
  const cacheKeys = [];
  Object.keys(fileIdByKey).forEach(function(key) {
    if (fileIdByKey[key]) cacheKeys.push(S17_ICON_CACHE_PREFIX + fileIdByKey[key]);
  });
  let cached = {};
  try { cached = cacheKeys.length ? cache.getAll(cacheKeys) : {}; } catch (e) { cached = {}; }

  const toStore = {};
  Object.keys(fileIdByKey).forEach(function(key) {
    const fileId = fileIdByKey[key];
    if (!fileId) { icons[key] = ""; return; }
    const ck = S17_ICON_CACHE_PREFIX + fileId;
    if (cached[ck]) { icons[key] = cached[ck]; return; }
    try {
      const uri = _labInfographic_blobToDataUri(fileId);
      icons[key] = uri;
      if (uri.length <= S17_ICON_CACHE_MAX_LEN) toStore[ck] = uri;
    } catch (e) {
      icons[key] = "";
    }
  });
  try {
    if (Object.keys(toStore).length) cache.putAll(toStore, S17_ICON_CACHE_SECONDS);
  } catch (e) {
    Logger.log("[S17] שמירת אייקונים במטמון נכשלה: " + e.message);
  }
  return icons;
}

// [Task #293] תמונות האיברים לזום בלשונית היסטוריה — קובץ אחד מהדרייב (קריאה אחת). הקובץ חסר או פגום —
// אובייקט ריק: הזום מוצג בלי תמונה, שאר התצוגה לא נפגעת.
function s17_loadOrganPack() {
  try {
    return JSON.parse(DriveApp.getFileById(S17_ORGAN_PACK_ID).getBlob().getDataAsString("UTF-8"));
  } catch (e) {
    Logger.log("[S17] ⚠️ תמונות האיברים לא נטענו: " + e.message);
    return {};
  }
}

// [Task #269] בלוק שיוך_איברים (CI-CM) במיפוי_קודים: Item_Code | Item_Type | Organ_Code |
// Link_Role (ראשי/משני) | Description. מחזיר מפה קוד פריט → { primary, secondary[] }.
// איבר ראשי אחד לפריט (הראשון שנמצא), משניים ללא הגבלה. קריאה בלבד.
const S17_MAP_COL_LINK = 87;  // CI-CM שיוך_איברים

function s17_readOrganLinks(codeSheet) {
  const links = {};
  if (!codeSheet) return links;
  const lastRow = codeSheet.getLastRow();
  if (lastRow < S17_FIRST_DATA_ROW) return links;
  codeSheet.getRange(S17_FIRST_DATA_ROW, S17_MAP_COL_LINK, lastRow - S17_FIRST_DATA_ROW + 1, 4).getValues()
    .forEach(function(r) {
      const item = (r[0] || "").toString().trim();
      const organ = (r[2] || "").toString().trim();
      if (!item || !organ) return;
      const link = links[item] || (links[item] = { primary: "", secondary: [] });
      if ((r[3] || "").toString().trim() === "ראשי") { if (!link.primary) link.primary = organ; }
      else if (link.secondary.indexOf(organ) === -1) link.secondary.push(organ);
    });
  return links;
}

// [Task #294] בלוק טווחי_ייחוס במיפוי_קודים (כרגע CO-CT): Item_Code | Short_Name | Sex | Ref_Low |
// Ref_High | Description. הבלוק מאותר לפי התווית בשורה 3 — לא לפי מספר עמודה, כך שהוספת עמודה
// לפניו לא שוברת את הקריאה. מחזיר מפה LOINC → { short, ranges: { M|F|ALL: [low, high] } };
// null = אין גבול. שורה ראשונה לכל קוד ומין גוברת. קריאה בלבד.
const S17_REF_BLOCK_LABEL = "טווחי_ייחוס";

function s17_readRefRanges(codeSheet) {
  const refs = {};
  if (!codeSheet) return refs;
  const lastRow = codeSheet.getLastRow();
  const lastCol = codeSheet.getLastColumn();
  if (lastRow < S17_FIRST_DATA_ROW || lastCol < 1) return refs;
  const labels = codeSheet.getRange(S17_HEADER_ROW - 1, 1, 1, lastCol).getValues()[0];   // שורה 3 — תוויות הבלוקים
  let first = -1;
  for (let i = 0; i < labels.length; i++) {
    if (String(labels[i]).trim() === S17_REF_BLOCK_LABEL) { first = i + 1; break; }
  }
  if (first === -1 || first + 4 > lastCol) {
    Logger.log("[S17] ⚠️ בלוק " + S17_REF_BLOCK_LABEL + " לא נמצא במיפוי_קודים — בלי השלמת טווחים ושמות קצרים");
    return refs;
  }
  function num(v) {
    if (v === "" || v === null || v === undefined) return null;
    const n = Number(String(v).replace(",", "."));
    return isNaN(n) ? null : n;
  }
  codeSheet.getRange(S17_FIRST_DATA_ROW, first, lastRow - S17_FIRST_DATA_ROW + 1, 5).getValues()
    .forEach(function(r) {
      const code = (r[0] || "").toString().trim();
      if (!code) return;
      const ref = refs[code] || (refs[code] = { short: "", ranges: {} });
      const short = (r[1] || "").toString().trim();
      if (short && !ref.short) ref.short = short;
      const sex = (r[2] || "").toString().trim().toUpperCase() || "ALL";
      const low = num(r[3]), high = num(r[4]);
      if ((low !== null || high !== null) && !ref.ranges[sex]) ref.ranges[sex] = [low, high];
    });
  return refs;
}

// [שלב 3] נתוני המעבדה ללשונית "מעבדה" — כל השורות (כמו ביומן המצב), מקובצות
// לבדיקה לפי LOINC_Code (בלי קוד — לפי שם הבדיקה), כל בדיקה עם נקודות הזמן שלה.
// שם הבדיקה — השם הבינלאומי מקטלוג מאפייני המעבדה; סימון H/L/A — מעמודת הסטטוס
// (רשימה סגורה), ואם ריקה — מהשוואת הערך לטווח. קריאה בלבד.
function s17_buildLab(ss) {
  const result = { tests: [], panels: {} };
  const sheet = ss.getSheetByName(S17_LAB_SHEET_NAME);
  if (!sheet) return result;
  const codeSheet = ss.getSheetByName(S17_CODE_MAP_SHEET_NAME);
  const labNames = {};
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_LAB).forEach(function(o) { labNames[o.code] = o.name; });
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_PANEL).forEach(function(o) { result.panels[o.code] = o.name; });

  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < S17_FIRST_DATA_ROW) return result;
  const headers = sheet.getRange(S17_HEADER_ROW, 1, 1, lastCol).getValues()[0];
  const col = {};
  headers.forEach(function(name, idx) { col[name] = idx; });
  const values = sheet.getRange(S17_FIRST_DATA_ROW, 1, lastRow - S17_FIRST_DATA_ROW + 1, lastCol).getValues();

  function cell(row, name) {
    const i = col[name];
    if (i === undefined) return "";
    const v = row[i];
    if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), "dd/MM/yyyy");
    return (v === null || v === undefined) ? "" : v.toString().trim();
  }
  function num(text) {
    if (text === "") return null;
    const n = Number(String(text).replace(",", "."));
    return isNaN(n) ? null : n;
  }
  const STATUS_FLAG = { "תקין": "N", "גבוה": "H", "נמוך": "L", "לא תקין": "A" };

  const byKey = {};
  values.forEach(function(row) {
    const name = cell(row, "Test_Name");
    const loinc = cell(row, "LOINC_Code");
    const date = cell(row, "Test_Date");
    if (!name && !loinc) return;
    const key = loinc || ("NAME:" + name);
    let test = byKey[key];
    if (!test) {
      test = { key: key, loinc: loinc, name: (loinc && labNames[loinc]) || name,
               panel: cell(row, "Panel_Code"), system: cell(row, "Medical_System"),
               specimen: cell(row, "Specimen"), unit: cell(row, "Unit"), points: [] };
      byKey[key] = test;
      result.tests.push(test);
    }
    if (!test.unit) test.unit = cell(row, "Unit");
    const v = num(cell(row, "Value_Num"));
    const low = num(cell(row, "Ref_Low"));
    const high = num(cell(row, "Ref_High"));
    let flag = STATUS_FLAG[cell(row, "Status")] || "";
    if (!flag && v !== null) {
      flag = (low !== null && v < low) ? "L" : (high !== null && v > high) ? "H" : (low !== null || high !== null) ? "N" : "";
    }
    test.points.push({
      date: date, ts: s17_dateToTs(date), v: v, value: cell(row, "Value"),
      low: low, high: high, flag: flag,
      verified: cell(row, "Enrich_Status") === "מאומת",
      url: cell(row, "Source_URL"),
      file: cell(row, "File_ID")
    });
  });
  // [Task #269] איבר מטרה ואיברי ייחוס לכל בדיקה — ירושה: קוד הבדיקה (LOINC) ← הפאנל ←
  // מערכת הגוף (Medical_System, בלי איברי ייחוס). linkFrom = הרמה שממנה נלקח השיוך.
  const links = s17_readOrganLinks(codeSheet);
  result.tests.forEach(function(t) {
    t.points.sort(function(a, b) { return (a.ts || 0) - (b.ts || 0); });
    const own = t.loinc && links[t.loinc] && links[t.loinc].primary ? links[t.loinc] : null;
    const pnl = !own && t.panel && links[t.panel] && links[t.panel].primary ? links[t.panel] : null;
    const link = own || pnl;
    t.organ = link ? link.primary : t.system;
    t.secondary = link ? link.secondary.slice() : [];
    t.linkFrom = own ? "LOINC" : pnl ? "PNL" : "SYS";
  });
  // [Task #294] שם קצר וטווח ייחוס מבלוק טווחי_ייחוס, לפי LOINC ומין המטופל (אחרת ALL). הטווח משלים
  // רק נקודה שאין לה טווח מהמסמך; סימון H/L מחושב רק כשאין סימון מהמסמך. השם המלא נשמר ב-fullName.
  const refs = s17_readRefRanges(codeSheet);
  const sex = s17_buildProfile(ss).sex;
  result.tests.forEach(function(t) {
    const ref = t.loinc ? refs[t.loinc] : null;
    if (!ref) return;
    if (ref.short) { t.fullName = t.name; t.name = ref.short; }
    const rng = (sex && ref.ranges[sex]) || ref.ranges.ALL;
    if (!rng) return;
    t.points.forEach(function(p) {
      if (p.low !== null || p.high !== null) return;
      p.low = rng[0]; p.high = rng[1];
      if (!p.flag && p.v !== null) {
        p.flag = (p.low !== null && p.v < p.low) ? "L" : (p.high !== null && p.v > p.high) ? "H" : "N";
      }
    });
  });
  return result;
}

// [שלב 4] קריאת גליון לרשימת אובייקטים לפי שמות הכותרות בשורה 4 (קריאה בלבד)
function s17_readSheetObjects(ss, sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < S17_FIRST_DATA_ROW) return [];
  const headers = sheet.getRange(S17_HEADER_ROW, 1, 1, lastCol).getValues()[0];
  const values = sheet.getRange(S17_FIRST_DATA_ROW, 1, lastRow - S17_FIRST_DATA_ROW + 1, lastCol).getValues();
  const out = [];
  values.forEach(function(row) {
    if (!row.some(function(v) { return v !== "" && v !== null; })) return;
    const obj = {};
    headers.forEach(function(name, i) {
      if (!name) return;
      const v = row[i];
      obj[name] = (v instanceof Date) ? Utilities.formatDate(v, Session.getScriptTimeZone(), "dd/MM/yyyy")
                : (v === null || v === undefined) ? "" : v.toString().trim();
    });
    out.push(obj);
  });
  return out;
}

// [Task #283] מספר המסמכים שנבדקו — File_ID שונים בגליון יומן_אירועים_רפואי (כל
// מסמך שעבר את S09). מוצג באזורי "לא תועד" בלשונית מצב נוכחי. עמודה לפי שם הכותרת
// בשורה 4; גליון או עמודה חסרים — 0. קריאה בלבד.
function s17_countSourceDocs(ss) {
  const sheet = ss.getSheetByName(S17_EVENTS_SHEET_NAME);
  if (!sheet) return 0;
  const lastRow = sheet.getLastRow();
  if (lastRow < S17_FIRST_DATA_ROW) return 0;
  const headers = sheet.getRange(S17_HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0];
  const col = headers.indexOf("File_ID") + 1;
  if (col < 1) return 0;
  const ids = {};
  sheet.getRange(S17_FIRST_DATA_ROW, col, lastRow - S17_FIRST_DATA_ROW + 1, 1).getValues()
    .forEach(function(r) { const v = (r[0] || "").toString().trim(); if (v) ids[v] = true; });
  return Object.keys(ids).length;
}

// [Task #293] תאריך המסמך לפי File_ID, מ-ניהול_מיילים. עמודות לפי שם הכותרת בשורה 4.
// מחזיר { File_ID: "DD/MM/YYYY" }; גליון או עמודה חסרים — מפה ריקה. קריאה בלבד.
function s17_docDates(ss) {
  const out = {};
  s17_readSheetObjects(ss, S17_MAIL_SHEET_NAME).forEach(function(r) {
    if (r["File_ID"] && s17_dateToTs(r["Doc_Date"]) !== null) out[r["File_ID"]] = r["Doc_Date"];
  });
  return out;
}

// [Task #293] המנה של שורת תרופה אחת. מנה משולבת (5/160 MG) נקראת מעמודת Dosage המקורית; נטילה
// לסירוגין — הטקסט המקורי; אחרת — מהעמודות המובנות. אין מנה — null.
function s17_medDose(r) {
  const raw  = r["Dosage"] || "";
  const freq = r["Frequency"] || "";
  if (/לסירוגין|alternat/i.test(freq + " " + raw)) return { text: freq || raw };
  const combo = raw.match(/^\s*(\d+(?:\.\d+)?\/\d+(?:\.\d+)?)\s*(mg|mcg)\b(?!\s*\/)/i);
  const dose  = combo ? combo[1] : (r["Dose_Amount"] || "");
  if (!dose) return null;
  return { dose: dose, unit: (combo ? combo[2] : (r["Dose_Unit"] || "")).toLowerCase(),
           perDay: r["Times_Per_Day"] || "", perWeek: r["Days_Per_Week"] || "" };
}

// [שלב 4] נתוני לשונית "עכשיו": תרופות והנחיות. קודים בלבד: INN מקטלוג התרופות, קוד הנחיה,
// סוג טיפול, מינון ותדירות. קריאה בלבד.
// [Task #293] תרופה = כל השורות של אותו חומר פעיל. המסמך האחרון קובע (לפי Doc_Date, לא Start_Date):
// מצב (הופסק), תאריך סיום ו"נכון ל-". המינון — מהמסמך האחרון שיש בו מינון, עם כל החוזקים שבו.
// סוג טיפול חסר — מהשורה האחרונה של אותו חומר שיש בה סוג.
// הנחיות: יעד שזהה לתאריך המסמך — בלי יעד; נוסח קבוע לא מוצג; הנחיה פתוחה זהה — פעם אחת (האחרונה).
function s17_buildNow(ss) {
  const codeSheet = ss.getSheetByName(S17_CODE_MAP_SHEET_NAME);
  const atcNames = {};
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_ATC).forEach(function(o) { atcNames[o.code] = o.name; });
  const instrNames = {};
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_INSTR).forEach(function(o) {
    if (!_s15_isInsuranceRow(o.code, "")) instrNames[o.code] = o.name;   // [Task #197]
  });

  const docDates = s17_docDates(ss);
  const groups = {};
  const order = [];
  s17_readSheetObjects(ss, S17_MEDS_SHEET_NAME).forEach(function(r) {
    const atc = r["ATC_Code"] || "";
    const inn = (atc && atcNames[atc]) || (r["Active_Ingredient"] || r["Drug_Name"] || "").toLowerCase();
    if (!inn) return;
    const docDate = docDates[r["File_ID"]] || r["Start_Date"] || "";
    if (!groups[inn]) { groups[inn] = []; order.push(inn); }
    groups[inn].push({ r: r, atc: atc, docDate: docDate, ts: s17_dateToTs(docDate) || 0 });
  });
  const meds = order.map(function(inn) {
    const rows = groups[inn].slice().sort(function(a, b) { return b.ts - a.ts; });   // מהמסמך החדש לישן
    const first = function(test) { return rows.filter(test)[0] || null; };
    const last = rows.filter(function(x) { return x.ts === rows[0].ts; });
    const withDose = first(function(x) { return !!s17_medDose(x.r); });
    const doses = [];
    const seen = {};
    if (withDose) {
      rows.filter(function(x) { return x.ts === withDose.ts; }).forEach(function(x) {
        const d = s17_medDose(x.r);
        if (!d) return;
        const k = JSON.stringify(d);
        if (!seen[k]) { seen[k] = true; doses.push(d); }
      });
      doses.sort(function(a, b) { return (parseFloat(b.dose) || 0) - (parseFloat(a.dose) || 0); });
    }
    const withType = first(function(x) { return !!x.r["Treatment_Type"]; });
    const withSys  = first(function(x) { return x.r["Medical_System"] && x.r["Medical_System"] !== "SYS00"; }) ||
                     first(function(x) { return !!x.r["Medical_System"]; });   // מערכת ספציפית עדיפה על "כללית"
    const withAtc  = first(function(x) { return !!x.atc; });
    const ending   = last.filter(function(x) { return !!x.r["End_Date"]; })[0] || null;
    const lead     = ending || last[0];
    return {
      key: inn, atc: withAtc ? withAtc.atc : "", inn: inn, system: withSys ? withSys.r["Medical_System"] : "",
      doses: doses, doseDate: withDose ? withDose.docDate : "",
      type: withType ? withType.r["Treatment_Type"] : "",
      stopped: last.every(function(x) { return x.r["Status"] === "הופסק"; }),
      start: lead.r["Start_Date"] || "", end: ending ? ending.r["End_Date"] : "",
      startTs: s17_dateToTs(lead.r["Start_Date"]), endTs: ending ? s17_dateToTs(ending.r["End_Date"]) : null,
      asOf: rows[0].docDate, asOfTs: rows[0].ts || null,
      coded: last.some(function(x) { return x.r["Enrich_Status"] === "מאומת"; }),
      url: last[0].r["Source_URL"] || "", rows: rows.length
    };
  });

  const instructions = [];
  const openByText = {};
  s17_readSheetObjects(ss, S17_INSTR_SHEET_NAME).forEach(function(r) {
    // [Task #197] המלצה לתביעת ביטוח — ענייני המטופל, לא מוצגת לצוות רפואי
    if (_s15_isInsuranceRow(r["Instruction_Code"], r["Task_Type"])) return;
    const text = r["Task_Description"] || "";
    if (S17_BOILERPLATE_INSTR.test(text)) return;
    const due = (r["Due_Date"] && r["Due_Date"] !== r["Instruction_Date"]) ? r["Due_Date"] : "";
    const x = {
      code: r["Instruction_Code"] || "", kind: r["Instruction_Kind"] || "",
      target: r["Target_Code"] || "", system: r["Medical_System"] || "",
      date: r["Instruction_Date"] || "", due: due,
      dateTs: s17_dateToTs(r["Instruction_Date"]), dueTs: s17_dateToTs(due),
      open: r["Status"] !== "בוצע", coded: r["Enrich_Status"] === "מאומת",
      url: r["Source_URL"] || ""
    };
    const k = x.open && text ? text.replace(/[\s.,;]+/g, " ").trim() : "";
    const prev = k ? openByText[k] : null;
    if (prev) {
      if ((x.dateTs || 0) > (prev.dateTs || 0)) { instructions[instructions.indexOf(prev)] = x; openByText[k] = x; }
      return;
    }
    if (k) openByText[k] = x;
    instructions.push(x);
  });

  return { meds: meds, instructions: instructions, atcNames: atcNames, instrNames: instrNames,
           docCount: s17_countSourceDocs(ss) };   // [Task #283] מסמכים שנבדקו — לאזורי "לא תועד"
}

// [שלב 4] נתוני לשונית "גנטיקה" — שורה לכל תכונה, מאוחדות לפי Trait_Code (נשארת
// השורה המאוחרת). קודים בלבד: קוד התכונה, השם מקטלוג התכונות (BM), פאנל PNL-G,
// דרגת נטייה (0-3), סמל גן / וריאנט / גנוטיפ, ACMG כקיצור. [Task #293] שורה בלי קוד
// תכונה — לא מוצגת. files — כל המסמכים בגליון. קריאה בלבד.
function s17_buildGen(ss) {
  const codeSheet = ss.getSheetByName(S17_CODE_MAP_SHEET_NAME);
  const traitNames = {};
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_TRAIT).forEach(function(o) { traitNames[o.code] = o.name; });

  const byKey = {};
  const traits = [];
  const genFiles = {};   // [Task #293] כל המסמכים שיש להם שורות בגליון הגנטיקה
  s17_readSheetObjects(ss, S17_GEN_SHEET_NAME).forEach(function(r) {
    const code = r["Trait_Code"] || "";
    if (r["File_ID"]) genFiles[r["File_ID"]] = true;
    if (!code) return;     // [Task #293] שורה בלי קוד תכונה (למשל בדיקה של בן משפחה מתוך מכתב הייעוץ) — לא מוצגת
    const level = S17_GEN_TENDENCY_LEVEL.hasOwnProperty(r["Tendency"]) ? S17_GEN_TENDENCY_LEVEL[r["Tendency"]] : -1;
    const t = {
      key: code, code: code, name: (code && traitNames[code]) || "",
      panel: r["Panel_Code"] || "PNL-G00", system: r["Medical_System"] || "",
      level: level, gene: r["Gene_Symbol"] || "", variant: r["Variant_ID"] || "",
      genotype: r["Genotype"] || "", acmg: S17_GEN_ACMG_ABBR[r["ACMG_Class"]] || "",
      date: r["Test_Date"] || "", dateTs: s17_dateToTs(r["Test_Date"]),
      coded: r["Enrich_Status"] === "מאומת", url: r["Source_URL"] || "",
      file: r["File_ID"] || "", files: r["File_ID"] ? [r["File_ID"]] : [], rows: 1
    };
    const prev = byKey[t.key];
    if (!prev) { byKey[t.key] = t; traits.push(t); return; }
    // כל המסמכים של התכונה נשמרים — להדגשת המסמך שסומן בגליון
    const files = prev.files.concat(t.files.filter(function(f) { return prev.files.indexOf(f) === -1; }));
    t.rows = prev.rows + 1;
    if ((t.dateTs || 0) >= (prev.dateTs || 0)) { t.files = files; traits[traits.indexOf(prev)] = t; byKey[t.key] = t; }
    else { prev.rows = t.rows; prev.files = files; }
  });
  return { traits: traits, files: Object.keys(genFiles) };
}

// [Task #271] פרופיל המטופל (שלב א) — מין ושנת לידה.
// [Task #296] מהגליון פרופיל_מטופלים_מטפלים — הרשומה הראשונה מסוג "מטופל" (המבנה תומך בכמה מטופלים;
// ב-POC — מטופל אחד). עמודה Sex (ו-Patient_Sex של הגליון הישן כגיבוי).
// הגיל מחושב לפי השנה הנוכחית. ערך מין שאינו M/F, או שנה לא תקינה — נחשבים "לא תועד".
// demo=true כשמקור הנתון "הדגמה" — מסומן בתצוגה. גליון חסר — כל השדות ריקים. קריאה בלבד.
const S17_PROFILE_SHEET_NAME = "פרופיל_מטופלים_מטפלים";

function s17_buildProfile(ss) {
  const rows = s17_readSheetObjects(ss, S17_PROFILE_SHEET_NAME);
  const patients = rows.filter(function(x) { return (x["Person_Type"] || "") === "מטופל"; });
  const r = patients.length ? patients[0] : (rows.length && !rows[0]["Person_Type"] ? rows[0] : {});
  const sexRaw = (r["Sex"] || r["Patient_Sex"] || "").toUpperCase();
  const sex = (sexRaw === "M" || sexRaw === "F") ? sexRaw : "";
  const year = parseInt(r["Birth_Year"], 10);
  const thisYear = new Date().getFullYear();
  const birthYear = (year >= 1900 && year <= thisYear) ? year : null;
  return {
    sex:       sex,
    birthYear: birthYear,
    age:       birthYear !== null ? thisYear - birthYear : null,
    source:    r["Data_Source"] || "",
    demo:      (r["Data_Source"] || "") === "הדגמה"
  };
}

// בניית כל הנתונים ליישום: רשומות, מסמכים, אייקונים, קטלוגים
function s17_buildPayload(requestedDocKey) {
  const ss    = SpreadsheetApp.openById(S17_SPREADSHEET_ID);
  const sheet = ss.getSheetByName(S17_SOURCE_SHEET_NAME);
  if (!sheet) return { error: "הגליון " + S17_SOURCE_SHEET_NAME + " לא נמצא." };

  const lastCol = sheet.getLastColumn();
  const lastRow = sheet.getLastRow();
  const headers = sheet.getRange(S17_HEADER_ROW, 1, 1, lastCol).getValues()[0];
  const colIndexByName = {};
  headers.forEach(function(name, idx) { colIndexByName[name] = idx + 1; });

  const iconMap  = _labInfographic_loadIconMap();
  const catalogs = s17_buildCatalogs(ss);

  function readExtra(rowValues, name) {
    const col = colIndexByName[name];
    if (!col) return "";
    const val = rowValues[col - 1];
    return (val === null || val === undefined) ? "" : val.toString().trim();
  }

  const records = [];
  if (lastRow >= S17_FIRST_DATA_ROW) {
    const allValues = sheet.getRange(S17_FIRST_DATA_ROW, 1,
      lastRow - S17_FIRST_DATA_ROW + 1, lastCol).getValues();
    allValues.forEach(function(rowValues, i) {
      const rowNum = S17_FIRST_DATA_ROW + i;
      const rec = _labInfographic_buildRecord(rowNum, rowValues, colIndexByName, iconMap, catalogs);
      if (!rec) return;
      rec.eventName     = rec.eventCode ? (catalogs.eventFamilies[rec.eventCode] || "") : "";
      rec.sideCode      = readExtra(rowValues, "Organ_Side_Code");
      rec.stateCode     = readExtra(rowValues, "Organ_State_Code");
      rec.findingTerm   = readExtra(rowValues, "Finding_Term");
      rec.findingSize   = readExtra(rowValues, "Finding_Size");
      rec.findingCause  = readExtra(rowValues, "Finding_Cause");
      rec.fileId        = readExtra(rowValues, "File_ID");
      rec.sourceUrl     = readExtra(rowValues, "Source_URL");
      rec.primaryDx     = readExtra(rowValues, "Primary_Diagnosis");
      rec.allergenCode  = readExtra(rowValues, "Allergen_Code");
      // [Task #269] איברי ייחוס (משניים) — עמודה 30, קודי איבר מופרדים בפסיק
      rec.secondary     = readExtra(rowValues, "Secondary_Organs").split(",")
        .map(function(s) { return s.trim(); }).filter(Boolean);
      // [Task #271 ב1] סטטוס הפריט וקרבה — לאריחי היסטוריה ורקע (IPS) ולמצב אירוע
      rec.itemStatus    = readExtra(rowValues, "Item_Status");
      rec.relation      = readExtra(rowValues, "Family_Relation");
      rec.verified      = rec.recordStatus === "מאומת";
      records.push(rec);
    });
  }

  // קיבוץ למסמכים לפי File_ID (שורה בלי File_ID — מסמך משלה)
  const docsByKey = {};
  const docs = [];
  records.forEach(function(rec, idx) {
    const key = rec.fileId || ("ROW" + rec.row);
    let doc = docsByKey[key];
    if (!doc) {
      doc = { key: key, sourceUrl: rec.sourceUrl, issuer: rec.docIssuer,
              date: "", ts: null, recordIdx: [], headIdx: -1 };
      docsByKey[key] = doc;
      docs.push(doc);
    }
    doc.recordIdx.push(idx);
    if (!doc.sourceUrl && rec.sourceUrl) doc.sourceUrl = rec.sourceUrl;
    if (!doc.issuer && rec.docIssuer) doc.issuer = rec.docIssuer;
    // תאריך המסמך = התאריך המאוחר ביותר בשורותיו (מחלות רקע מתוארכות לעבר)
    const ts = s17_dateToTs(rec.eventDate);
    if (ts !== null && (doc.ts === null || ts > doc.ts)) { doc.ts = ts; doc.date = rec.eventDate; }
    // שורת הכותרת: הראשונה ממשפחת בדיקה/אשפוז, אחרת השורה הראשונה
    const fam = rec.eventCode ? rec.eventCode.substring(0, 2) : "";
    const headFam = doc.headIdx >= 0 ? (records[doc.headIdx].eventCode || "").substring(0, 2) : "";
    if (doc.headIdx < 0 ||
        (S17_DOC_EVENT_FAMILIES.indexOf(fam) !== -1 && S17_DOC_EVENT_FAMILIES.indexOf(headFam) === -1)) {
      doc.headIdx = idx;
    }
  });
  docs.sort(function(a, b) {
    if (a.ts === null && b.ts === null) return 0;
    if (a.ts === null) return 1;
    if (b.ts === null) return -1;
    return a.ts - b.ts;
  });

  // מסמך פתיחה: לפי פרמטר doc בקישור, אחרת המסמך המתוארך האחרון
  let startDoc = docs.length - 1;
  for (let j = docs.length - 1; j >= 0; j--) {
    if (docs[j].ts !== null) { startDoc = j; break; }
  }
  // requestedFound=false — המסמך שהתבקש עוד לא חולץ ליומן_מצב_רפואי
  let requestedFound = false;
  if (requestedDocKey) {
    docs.forEach(function(d, i) { if (d.key === requestedDocKey) { startDoc = i; requestedFound = true; } });
  }

  // אייקונים — כל מפתח פעם אחת
  const keySet = {};
  records.forEach(function(r) {
    [r.systemIconKey, r.organ.iconKey, r.markerIconKey, r.eventIconKey, r.recoIconKey]
      .forEach(function(k) { if (k) keySet[k] = true; });
  });
  if (iconMap["RECO"]) keySet["RECO"] = true;
  S17_ORGAN_VIEW_ICONS.forEach(function(k) { if (iconMap[k]) keySet[k] = true; });   // [Task #293]

  // [שלב 3] מעבדה — ואייקון מערכת הגוף לכל פאנל (לפי Medical_System)
  const lab = s17_buildLab(ss);
  lab.tests.forEach(function(t) { if (t.system && iconMap[t.system]) keySet[t.system] = true; });
  // [שלב 4] עכשיו — תרופות והנחיות, ואייקון מערכת לכל אחת
  const now = s17_buildNow(ss);
  now.meds.concat(now.instructions).forEach(function(x) {
    if (x.system && iconMap[x.system]) keySet[x.system] = true;
  });
  // [Task #252] אייקון סוג ההנחיה (INS00-INS09, שם הקובץ = הקוד) — בתיקיית אייקונים_רפואיים
  now.instructions.forEach(function(x) { if (x.code && iconMap[x.code]) keySet[x.code] = true; });
  // [שלב 4] גנטיקה — תכונות, ואייקון מערכת לכל אחת
  const gen = s17_buildGen(ss);
  gen.traits.forEach(function(t) { if (t.system && iconMap[t.system]) keySet[t.system] = true; });
  // [Task #293] אבחנה (A8) ממסמך ייעוץ גנטי — הסבר כללי על תסמונות, לא אבחנה של המטופל; שם אחיד לאבחנה
  records.forEach(function(r) {
    if (!/^A8/.test(r.eventCode || "")) return;
    r.counsel = gen.files.indexOf(r.fileId) !== -1;
    const term = (r.findingTerm || r.diagnosis.name || "").trim();
    const syn = S17_PROBLEM_SYNONYMS.filter(function(x) { return x[0].test(term); })[0];
    r.canon = syn ? syn[1] : "";
    r.notProblem = r.counsel || S17_NOT_PROBLEM.test(term) || (r.severity.code === "SEV5" && !r.itemStatus);
  });
  // [שלב 3] המסמך של השורה המסומנת לא ביומן המצב — אולי הוא מסמך מעבדה או גנטיקה
  let requestedWhere = requestedDocKey ? (requestedFound ? "found" : "missing") : "";
  if (requestedWhere === "missing" && lab.tests.some(function(t) {
        return t.points.some(function(pt) { return pt.file === requestedDocKey; }); })) {
    requestedWhere = "lab";
  }
  if (requestedWhere === "missing" && gen.traits.some(function(t) { return t.files.indexOf(requestedDocKey) !== -1; })) {
    requestedWhere = "gen";
  }
  const icons = s17_loadIcons(Object.keys(keySet), iconMap);

  const systemNames = {};
  if (typeof S13_BODY_SYSTEMS !== "undefined") {
    Object.keys(S13_BODY_SYSTEMS).forEach(function(code) {
      systemNames[code] = S13_BODY_SYSTEMS[code].nameHe;
    });
  }

  return {
    records:     records,
    docs:        docs,
    startDoc:    startDoc,
    requested:   requestedWhere,
    requestedKey: requestedDocKey,
    icons:       icons,
    organImgs:   s17_loadOrganPack(),    // [Task #293] תמונות האיברים (App_Infographic)
    systemNames: systemNames,
    organNames:  catalogs.organs,
    severity:    catalogs.severity,
    states:      catalogs.states,
    sides:       catalogs.sides,
    // [שלב 2] סינון לפי התמחות — רשימת ההתמחויות מהקטלוג וטבלת הכללים מ-ViewEngine.gs
    specialties:     catalogs.specialties,
    specialtyFilter: (typeof LAB_INFOGRAPHIC_SPECIALTY_FILTER !== "undefined") ? LAB_INFOGRAPHIC_SPECIALTY_FILTER : {},
    lab:         lab,
    now:         now,
    gen:         gen,
    profile:     s17_buildProfile(ss),   // [Task #271] פרופיל מטופל — פס עליון ובחירת דמות הגוף
    builtAt:     Utilities.formatDate(new Date(), "Asia/Jerusalem", "dd/MM/yyyy HH:mm")
  };
}

// ══════════════════════════════════════════════════════════════════
// [Task #260 סעיף ה] קובץ תמונת מצב של האינפוגרפיקה — לשיתוף עם רופא
// שאינו מחובר למערכת. בונה את דף התצוגה המלא (s17_renderPage במצב web —
// בלי כפתור "סגור") ושומר אותו כקובץ HTML עצמאי בתיקייה של הגליון.
// הנתונים והאייקונים מוטמעים בקובץ — אין טעינה חיצונית ואין קריאה לשרת.
// כל הרצה יוצרת קובץ חדש עם תאריך ושעה בשם (לא דורסת קובץ קודם).
// קריאה בלבד מהגליונות — לא כותבת לשום גליון.
// שימוש: הרץ מהעורך את s17_exportSnapshotForDoctor → קישור לקובץ ביומן הביצוע.
// ══════════════════════════════════════════════════════════════════

function s17_exportSnapshotForDoctor() {
  const tag = "[T260-SNAPSHOT] ";
  try {
    const stamp = Utilities.formatDate(new Date(), "Asia/Jerusalem", "dd-MM-yyyy_HHmm");
    // [Task #296] בניית הקובץ — בפונקציה המשותפת (גם לשליחה לנמענים). כאן: כל הנתונים, עם קישורי המקור
    const html = s17_buildSnapshotHtml(null, "", false, stamp);
    if (!html) { Logger.log(tag + "❌ דף התצוגה נבנה ריק — לא נשמר קובץ"); return; }

    const ssFile  = DriveApp.getFileById(S17_SPREADSHEET_ID);
    const parents = ssFile.getParents();
    const folder  = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
    const name    = "MedicalPilot_אינפוגרפיקה_" + stamp + ".html";
    const file    = folder.createFile(name, html, MimeType.HTML);

    Logger.log(tag + "✅ נשמר: " + name);
    Logger.log(tag + "תיקייה: " + folder.getName());
    Logger.log(tag + "גודל: " + Math.round(html.length / 1024) + " KB");
    Logger.log(tag + "קישור: " + file.getUrl());
  } catch (e) {
    Logger.log(tag + "❌ שגיאה: " + e.message);
  }
}

// [Task #296] בניית קובץ HTML עצמאי של האינפוגרפיקה — משותף לייצוא מהעורך ולשליחה לנמענים.
// payload — נתונים שכבר נבנו (null = בנייה עכשיו); openSpecialty — קוד SPEC לסינון הפתיחה
// (ריק = בלי סינון); recipientMode — קובץ לנמען (בלי קישורי מקור, הערה בתחתית).
// כותרת לשונית ו-viewport — בקובץ עצמאי אין את הגדרות החלון של HtmlService.
function s17_buildSnapshotHtml(payload, openSpecialty, recipientMode, stamp) {
  let html = s17_renderPage("", "web", {
    payload: payload, openSpecialty: openSpecialty, recipientMode: recipientMode
  }).getContent();
  if (!html) return "";
  const charsetTag = '<meta charset="utf-8">';
  if (html.indexOf(charsetTag) !== -1) {
    html = html.replace(charsetTag, charsetTag +
      '\n<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '\n<title>MedicalPilot — אינפוגרפיקה ' + stamp + '</title>');
  } else {
    Logger.log("[S17] ⚠️ לא נמצאה תגית charset — הקובץ נבנה בלי כותרת לשונית");
  }
  return html;
}

// [Task #296] הסרת קישורי מסמכי המקור (דרייב / מסמכי גוגל) מהנתונים — בקובץ לנמען חיצוני
// קישור כזה נפתח כ"אין גישה" וחושף את שם המסמך בבקשת הגישה. רק שדות url / sourceUrl.
// מחזירה את מספר הקישורים שהוסרו. משנה את האובייקט שהתקבל.
function s17_stripSourceLinks(obj) {
  let removed = 0;
  (function walk(o) {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (!o || typeof o !== "object") return;
    Object.keys(o).forEach(function(k) {
      const v = o[k];
      if ((k === "url" || k === "sourceUrl") && typeof v === "string" && /google\.com/.test(v)) {
        o[k] = ""; removed++;
      } else if (v && typeof v === "object") {
        walk(v);
      }
    });
  })(obj);
  return removed;
}

// ══════════════════════════════════════════════════════════════════
// [Task #296] אייקון "שלח לרופא" בגליון פרופיל_מטופלים_מטפלים — שיתוף "תיק לפני תור".
// [Task #299] התווית: "שלח לנמען"; נוסף "רענן אינפוגרפיקה". הזרימה המעודכנת — בהערה שלפני
// s17_sendInfographicToSelected. הקבועים כאן משותפים לשליחה, לרענון ולסנכרון עותק הצפייה.
// (S17_GMAIL_DRAFTS_URL — מהזרימה הקודמת של טיוטות; נשאר עד סוף הפיתוח.)
// ══════════════════════════════════════════════════════════════════
const S17_SEND_TYPES = ["מטפל", "בן משפחה"];
const S17_GMAIL_DRAFTS_URL = "https://mail.google.com/mail/#drafts";

// [Task #297] עותק הצפייה ופרויקט הצפייה (MedicalPilot_Viewer, S18_LinkViewer.gs). מבנה הלשוניות —
// לפי S18_LinkViewer.gs, כותרות בשורה 1. הקישור — הפריסה הקבועה (עדכון גרסה לא משנה אותו).
const S17_VIEW_SHEET_ID     = "1Lwywqso3nT34yZHvDDMIV0W4sMGxEig4g67L9FiLwA0";
const S17_VIEW_URL          = "https://script.google.com/macros/s/AKfycbzsaAt2SaVm1NAx-IhwIt-1jcJZGMoHtHSeh2X0JAFCYv11kRT7LwNNwOf1D8zKka_UUQ/exec";
const S17_VIEW_PID_PATTERN  = /^P\d{3,5}$/;   // זהה ל-S18_PID_PATTERN
const S17_VIEW_DEFAULT_KEY  = "ALL";          // נמען בלי תחום פתיחה — זהה ל-S18_CONTENT_DEFAULT
const S17_VIEW_CHUNK_CHARS  = 45000;          // מגבלת תא בגליון — 50,000 תווים
// [Task #299] הקישור האישי, לשונית ההגדרות בעותק, ווטסאפ ועמודות הקישורים בגליון האנשים
const S17_OWNER_KEY_PROP    = "S17_OWNER_KEY";   // מאפייני הסקריפט בפרויקט הראשי — המפתח עצמו נשמר רק כאן
const S17_VIEW_SETTINGS     = "הגדרות";          // Key | Value — זהה ל-S18_SHEET_SETTINGS
const S17_OWNER_HASH_KEY    = "Owner_Key_Hash";  // זהה ל-S18_OWNER_HASH_KEY
const S17_WA_BASE           = "https://wa.me/";
const S17_LINK_COLS         = ["Viewer_Link", "Owner_Link", "WhatsApp_Link", "Link_Updated"];  // R-U

// [Task #297] סנכרון עותק הצפייה. all — כל שורות גליון האנשים (משורה 5); col — אינדקס עמודה לפי שם;
// specByName — שם התמחות ← קוד SPEC; payload — נתונים בלי קישורי מקור; sentText — תאריך הבנייה.
// (1) נמענים: כל המטפלים ובני המשפחה עם מזהה תקין — Active נשמר כמו בגליון (לא פעיל = חסום בקישור).
// (2) תוכן: קובץ לכל תחום פתיחה של נמען פעיל עם אימייל; התוכן הקודם נמחק (כולם מאותו תאריך).
// קריאה חוזרת של התוכן — אם אינו זהה, נזרקת שגיאה ולא נוצרות טיוטות.
// מחזירה { recipients, keys, kb }.
function s17_syncViewCopy(all, col, specByName, payload, stamp, sentText) {
  const tag = "[S17-VIEW] ";
  const view = SpreadsheetApp.openById(S17_VIEW_SHEET_ID);
  const recSheet  = view.getSheetByName("נמענים");
  const contSheet = view.getSheetByName("תוכן");
  if (!recSheet || !contSheet) throw new Error("בעותק הצפייה חסרות הלשוניות נמענים / תוכן");

  // (1) נמענים
  const recRows = [["Person_ID", "Full_Name", "Email", "Open_Specialty", "Active"]];
  const keys = [];
  // [Task #297] מזהה כפול לא נכתב לעותק — הקישור שלו לא ישלח קוד לאף אחד
  const pidRows = s17_pidRowMap(all, col);
  const dupPids = [];
  all.forEach(function(v) {
    const type = String(v[col("Person_Type")] || "").trim();
    const pid  = String(v[col("Person_ID")] || "").trim().toUpperCase();
    if (S17_SEND_TYPES.indexOf(type) === -1 || !S17_VIEW_PID_PATTERN.test(pid)) return;
    if (pidRows[pid].length > 1) {
      if (dupPids.indexOf(pid) === -1) dupPids.push(pid);
      return;
    }
    const email  = String(v[col("Email")] || "").trim();
    const active = String(v[col("Active")] || "").trim() === "כן" ? "כן" : "לא";
    const first  = String(v[col("Specialties")] || "").split(",")[0].trim();
    const spec   = specByName[first] || "";
    recRows.push([pid, String(v[col("Full_Name")] || "").trim(), email, spec, active]);
    const key = spec || S17_VIEW_DEFAULT_KEY;
    if (active === "כן" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && keys.indexOf(key) === -1) keys.push(key);
  });
  // [Task #299] התצוגה המלאה (ALL) נכתבת תמיד — הקישור האישי (?o=) נפתח רק בה, וגם נמען שתחומו
  // לא נמצא בתוכן. בלי זה, כשלכל הנמענים יש תחום — הקישור האישי מקבל "התוכן אינו זמין".
  if (keys.indexOf(S17_VIEW_DEFAULT_KEY) === -1) keys.push(S17_VIEW_DEFAULT_KEY);

  // (2) תוכן — קובץ לכל תחום פתיחה
  const contRows = [["Content_Key", "Part_No", "Built_At", "Chunk"]];
  const htmlByKey = {};
  let totalChars = 0;
  keys.forEach(function(key) {
    const html = s17_buildSnapshotHtml(payload, key === S17_VIEW_DEFAULT_KEY ? "" : key, true, stamp);
    if (!html) throw new Error("קובץ האינפוגרפיקה נבנה ריק (" + key + ")");
    htmlByKey[key] = html;
    totalChars += html.length;
    s17_splitChunks(html).forEach(function(c, i) { contRows.push([key, String(i + 1), sentText, c]); });
  });

  recSheet.clearContents();
  recSheet.getRange(1, 1, recRows.length, 5).setNumberFormat("@").setValues(recRows);
  contSheet.clearContents();
  contSheet.getRange(1, 1, contRows.length, 4).setNumberFormat("@").setValues(contRows);
  SpreadsheetApp.flush();

  // קריאה חוזרת — כל קובץ חייב להיות זהה למה שנבנה
  if (contRows.length > 1) {
    const back = contSheet.getRange(2, 1, contRows.length - 1, 4).getValues();
    keys.forEach(function(key) {
      const text = back.filter(function(r) { return String(r[0]) === key; })
        .sort(function(a, b) { return Number(a[1]) - Number(b[1]); })
        .map(function(r) { return String(r[3]); }).join("");
      if (text !== htmlByKey[key]) {
        throw new Error("התוכן בעותק הצפייה אינו זהה לקובץ שנבנה (" + key + ": " + text.length +
          " מול " + htmlByKey[key].length + " תווים)");
      }
    });
  }
  const kb = Math.round(totalChars / 1024);
  Logger.log(tag + "✅ נמענים: " + (recRows.length - 1) + " | תוכן: " + keys.join(", ") + " | " +
    (contRows.length - 1) + " חלקים | " + kb + " KB | קריאה חוזרת זהה" +
    (dupPids.length ? " | ⚠️ מזהים כפולים שלא נכתבו: " + dupPids.join(", ") : ""));
  return { recipients: recRows.length - 1, keys: keys, kb: kb };
}

// [Task #297] פיצול טקסט לחלקים של עד S17_VIEW_CHUNK_CHARS תווים. חלק לא מתחיל ב- = + - @
// (הגליון יפרש אותו כנוסחה) ולא בגרש ' (הגליון מוחק גרש בתחילת תא — נמצא 10/12/2026: תו אחד
// אבד וקריאה חוזרת נכשלה) — גם עם עיצוב טקסט, ליתר ביטחון.
function s17_splitChunks(text) {
  const out = [];
  let pos = 0;
  while (pos < text.length) {
    let end = Math.min(pos + S17_VIEW_CHUNK_CHARS, text.length);
    while (end < text.length && "=+-@'".indexOf(text.charAt(end)) !== -1) end--;
    out.push(text.substring(pos, end));
    pos = end;
  }
  return out;
}

// [Task #297] מיפוי מזהה ← מספרי השורות בגליון שבהן הוא מופיע (כל סוגי הרשומות, גם מטופל).
// all — שורות הגליון משורה S17_FIRST_DATA_ROW; col — אינדקס עמודה לפי שם. מזהה ריק — לא נספר.
function s17_pidRowMap(all, col) {
  const map = {};
  all.forEach(function(v, i) {
    const pid = String(v[col("Person_ID")] || "").trim().toUpperCase();
    if (!pid) return;
    (map[pid] = map[pid] || []).push(S17_FIRST_DATA_ROW + i);
  });
  return map;
}

// ══════════════════════════════════════════════════════════════════
// [Task #299] פונקציות עזר משותפות ל"רענן אינפוגרפיקה" ול"שלח לנמען"
// ══════════════════════════════════════════════════════════════════

// קריאת גליון האנשים: כל השורות משורה S17_FIRST_DATA_ROW, אינדקס עמודה לפי שם (כותרות שורה 4)
// ורשימת העמודות הנדרשות שחסרות בגליון.
function s17_readPeople(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(S17_HEADER_ROW, 1, 1, lastCol).getValues()[0]
    .map(function(h) { return String(h).trim(); });
  const col = function(name) { return headers.indexOf(name); };
  const need = ["Person_Type", "Person_ID", "Full_Name", "Email", "Mobile", "Specialties", "Active", "Last_Sent"]
    .concat(S17_LINK_COLS);
  const missing = need.filter(function(n) { return col(n) === -1; });
  const all = lastRow >= S17_FIRST_DATA_ROW
    ? sheet.getRange(S17_FIRST_DATA_ROW, 1, lastRow - S17_FIRST_DATA_ROW + 1, lastCol).getValues()
    : [];
  return { all: all, col: col, missing: missing };
}

// שם התמחות ← קוד SPEC, וקוד SPEC ← שם — לפי הקטלוג במיפוי_קודים
function s17_specMaps(ss) {
  const specByName = {}, specName = {};
  s17_readCatalogBlock(ss.getSheetByName(S17_CODE_MAP_SHEET_NAME), S17_MAP_COL_SPECIALTY).forEach(function(o) {
    if (o.name) specByName[o.name] = o.code;
    specName[o.code] = o.name || o.code;
  });
  return { specByName: specByName, specName: specName };
}

// בדיקת השורות שסומנו: רק מטפל / בן משפחה, פעיל = כן, אימייל תקין, מזהה תקין ולא כפול.
// מחזירה { recipients, skipped }. לכל נמען: row, pid, name, email, spec (קוד), specText (שם), wa (מספר
// לווטסאפ, או ריק אם אין נייד תקין).
function s17_checkRecipients(rows, all, col, specMaps) {
  const pidRows = s17_pidRowMap(all, col);
  const recipients = [], skipped = [];
  rows.forEach(function(r) {
    const v = all[r - S17_FIRST_DATA_ROW];
    if (!v) { skipped.push("שורה " + r + " — שורה ריקה"); return; }
    const type   = String(v[col("Person_Type")] || "").trim();
    const pid    = String(v[col("Person_ID")] || "").trim().toUpperCase();
    const name   = String(v[col("Full_Name")] || "").trim();
    const email  = String(v[col("Email")] || "").trim();
    const active = String(v[col("Active")] || "").trim();
    const label  = "שורה " + r + (name ? " (" + name + ")" : "");
    if (S17_SEND_TYPES.indexOf(type) === -1) { skipped.push(label + " — סוג רשומה: " + (type || "ריק")); return; }
    if (active !== "כן") { skipped.push(label + " — לא פעיל"); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { skipped.push(label + " — אין אימייל תקין"); return; }
    if (!S17_VIEW_PID_PATTERN.test(pid)) { skipped.push(label + " — אין מזהה תקין (Person_ID)"); return; }
    if (pidRows[pid].length > 1) {
      skipped.push(label + " — מזהה כפול " + pid + " (שורות " + pidRows[pid].join(", ") + ") — יש לתקן בגליון");
      return;
    }
    const first = String(v[col("Specialties")] || "").split(",")[0].trim();
    recipients.push({
      row: r, pid: pid, name: name, email: email,
      spec: specMaps.specByName[first] || "", specText: first,
      wa: s17_waNumber(v[col("Mobile")])
    });
  });
  return { recipients: recipients, skipped: skipped };
}

// המפתח של הקישור האישי — נוצר פעם אחת ונשמר במאפייני הסקריפט של הפרויקט הראשי בלבד
// (64 תווים הקסדצימליים ממקור אקראי של גוגל — תואם ל-S18_KEY_PATTERN).
function s17_ownerKey() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty(S17_OWNER_KEY_PROP) || "";
  if (!/^[A-Za-z0-9]{32,64}$/.test(key)) {
    key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "").toLowerCase();
    props.setProperty(S17_OWNER_KEY_PROP, key);
    Logger.log("[S17-REFRESH] נוצר מפתח חדש לקישור האישי");
  }
  return key;
}

// SHA-256 של מחרוזת, כ-64 תווים הקסדצימליים — זהה ל-s18_sha256Hex_ בפרויקט הצפייה
function s17_sha256Hex(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function(b) { const v = (b + 256) % 256; return (v < 16 ? "0" : "") + v.toString(16); }).join("");
}

// כתיבת ה-SHA-256 של המפתח ללשונית ההגדרות בעותק הצפייה (Key | Value, כותרות בשורה 1).
// הלשונית נוצרת אם חסרה; שורת Owner_Key_Hash מתעדכנת או נוספת. קריאה חוזרת — אחרת שגיאה.
function s17_writeOwnerHash(view, hash) {
  let sh = view.getSheetByName(S17_VIEW_SETTINGS);
  if (!sh) sh = view.insertSheet(S17_VIEW_SETTINGS);
  if (String(sh.getRange(1, 1).getValue()).trim() !== "Key") {
    sh.getRange(1, 1, 1, 2).setValues([["Key", "Value"]]);
  }
  const lastRow = Math.max(sh.getLastRow(), 1);
  let row = -1;
  if (lastRow >= 2) {
    const keys = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0]).trim() === S17_OWNER_HASH_KEY) { row = i + 2; break; }
    }
  }
  if (row === -1) row = lastRow + 1;
  sh.getRange(row, 1, 1, 2).setNumberFormat("@").setValues([[S17_OWNER_HASH_KEY, hash]]);
  SpreadsheetApp.flush();
  if (String(sh.getRange(row, 2).getValue()).trim() !== hash) {
    throw new Error("Owner_Key_Hash לא נכתב כראוי ללשונית " + S17_VIEW_SETTINGS + " בעותק הצפייה");
  }
}

// נייד לווטסאפ: 05X (10 ספרות) ← 972 בלי ה-0; 5X בלי 0 מוביל (9 ספרות) ← 972; מספר בחו"ל —
// ספרות בלבד, 8-15 ספרות, כמו שהוא. אחרת — ריק (אין קישור ווטסאפ).
function s17_waNumber(mobile) {
  const d = String(mobile === null || mobile === undefined ? "" : mobile).replace(/\D/g, "");
  if (/^05\d{8}$/.test(d)) return "972" + d.substring(1);
  if (/^5\d{8}$/.test(d)) return "972" + d;
  if (/^[1-9]\d{7,14}$/.test(d)) return d;
  return "";
}

// [Task #299] נוסח הודעת הווטסאפ (אושר 14/12/2026) — משותף לכפתור ההעתקה ולקישור wa.me שבעמודה T
function s17_waText(name, viewerLink) {
  return "שלום" + (name ? " " + name : "") + ",\n" +
    "זה קישור אישי לצפייה בסיכום המידע הרפואי שלי באינפוגרפיקה:\n" +
    viewerLink + "\n" +
    "בכניסה יישלח אליך קוד חד-פעמי למייל. מומלץ לפתוח במחשב או בטאבלט.\n" +
    "הקישור אישי — נא לא להעביר אותו לאחרים.\n" +
    "תודה";
}

// קישור wa.me עם ההודעה המוכנה — נשמר בעמודה T (WhatsApp_Link) כגיבוי
function s17_waLink(number, name, viewerLink) {
  return S17_WA_BASE + number + "?text=" + encodeURIComponent(s17_waText(name, viewerLink));
}

// רענון משותף: בניית הנתונים (בלי קישורי מקור) ← סנכרון עותק הצפייה ← מפתח אישי + Owner_Key_Hash
// בלשונית ההגדרות ← עמודות R-U בגליון האנשים (Viewer_Link לנמען תקין, Owner_Link לשורת המטופל,
// WhatsApp_Link לנמען עם נייד תקין, Link_Updated). שום הודעה לא נשלחת.
// מחזירה { sync, links, payload, stamp, sentText, viewerCount, waCount, ownerCount }.
function s17_refreshCore(sheet, people, specMaps, now) {
  const tag = "[S17-REFRESH] ";
  const col = people.col;
  const stamp    = Utilities.formatDate(now, "Asia/Jerusalem", "dd-MM-yyyy_HHmm");
  const sentText = Utilities.formatDate(now, "Asia/Jerusalem", "dd/MM/yyyy HH:mm");

  const payload = s17_buildPayload("");
  const links = s17_stripSourceLinks(payload);
  const sync = s17_syncViewCopy(people.all, col, specMaps.specByName, payload, stamp, sentText);

  const key = s17_ownerKey();
  s17_writeOwnerHash(SpreadsheetApp.openById(S17_VIEW_SHEET_ID), s17_sha256Hex(key));

  // עמודות R-U — עמודה אחר עמודה (לפי שם הכותרת), בעיצוב טקסט
  const pidRows = s17_pidRowMap(people.all, col);
  let viewerCount = 0, waCount = 0, ownerCount = 0;
  const out = people.all.map(function(v) {
    const type = String(v[col("Person_Type")] || "").trim();
    const pid  = String(v[col("Person_ID")] || "").trim().toUpperCase();
    const name = String(v[col("Full_Name")] || "").trim();
    let viewer = "", owner = "", wa = "";
    if (type === "מטופל") {
      owner = S17_VIEW_URL + "?o=" + key;
      ownerCount++;
    } else if (S17_SEND_TYPES.indexOf(type) !== -1 && S17_VIEW_PID_PATTERN.test(pid) && pidRows[pid].length === 1) {
      viewer = S17_VIEW_URL + "?p=" + pid;
      viewerCount++;
      const num = s17_waNumber(v[col("Mobile")]);
      if (num) { wa = s17_waLink(num, name, viewer); waCount++; }
    }
    return [viewer, owner, wa, (viewer || owner) ? sentText : ""];
  });
  if (out.length) {
    S17_LINK_COLS.forEach(function(name, i) {
      sheet.getRange(S17_FIRST_DATA_ROW, col(name) + 1, out.length, 1).setNumberFormat("@")
        .setValues(out.map(function(r) { return [r[i]]; }));
    });
  }
  SpreadsheetApp.flush();
  Logger.log(tag + "✅ עמודות R-U: " + viewerCount + " קישורי נמען, " + waCount + " ווטסאפ, " +
    ownerCount + " קישור אישי | Owner_Key_Hash נכתב ואומת");
  return { sync: sync, links: links, payload: payload, stamp: stamp, sentText: sentText,
           viewerCount: viewerCount, waCount: waCount, ownerCount: ownerCount };
}

// ══════════════════════════════════════════════════════════════════
// [Task #299] אייקון "רענן אינפוגרפיקה" בגליון פרופיל_מטופלים_מטפלים — עדכון עותק הצפייה
// וקישורי הנמענים (R-U) לפי הנתונים של היום. שום הודעה לא נשלחת — מי שכבר קיבל קישור רואה
// את הגרסה החדשה בכניסה הבאה (הקישור לנמען קבוע).
// ══════════════════════════════════════════════════════════════════
function s17_refreshInfographic() {
  const ui = SpreadsheetApp.getUi();
  const title = "רענן אינפוגרפיקה";
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(S17_PROFILE_SHEET_NAME);
    if (!sheet) { ui.alert(title, "הגליון " + S17_PROFILE_SHEET_NAME + " לא נמצא.", ui.ButtonSet.OK); return; }
    const people = s17_readPeople(sheet);
    if (people.missing.length) {
      ui.alert(title, "חסרות עמודות בגליון: " + people.missing.join(", "), ui.ButtonSet.OK);
      return;
    }
    ss.toast("בונה את האינפוגרפיקה ומעדכן את עותק הצפייה…", title, 60);
    const r = s17_refreshCore(sheet, people, s17_specMaps(ss), new Date());
    Logger.log("[S17-REFRESH] קישורי מקור שהוסרו: " + r.links + " | עותק הצפייה: " + r.sync.recipients +
      " נמענים, תוכן: " + r.sync.keys.join(", ") + " (" + r.sync.kb + " KB)");
    ui.alert(title + " — סיכום",
      "עותק הצפייה עודכן (" + r.sentText + "): " + r.sync.recipients + " נמענים, " +
      r.sync.keys.length + " קבצי אינפוגרפיקה (" + r.sync.kb + " KB).\n\n" +
      "קישורים בעמודות R-U: " + r.viewerCount + " נמענים, מתוכם " + r.waCount + " עם ווטסאפ" +
      (r.ownerCount ? ", והקישור האישי בשורת המטופל." : ".") + "\n\n" +
      "לא נשלחה שום הודעה. מי שכבר קיבל קישור יראה את הגרסה החדשה בכניסה הבאה.", ui.ButtonSet.OK);
  } catch (e) {
    Logger.log("[S17-REFRESH] שגיאה: " + e.toString());
    ui.alert("שגיאה ברענון האינפוגרפיקה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #299] אייקון "שלח לנמען" (לשעבר "שלח לרופא") — מסמנים שורה אחת או יותר של נמענים:
//   (1) בדיקת השורות (s17_checkRecipients) — השאר מדולגים עם סיבה.
//   (2) רענון משותף (s17_refreshCore) — עותק הצפייה וקישורי R-U, כך שהתצוגה המקדימה זהה למה שהנמען יקבל.
//   (3) חלון תצוגה מקדימה: האינפוגרפיקה המלאה + פס שליחה (s17_buildPreviewHtml) — לכל נמען ☑ מייל / ☐ ווטסאפ.
//   (4) "שלח" ← s17_sendFromPreview: מייל ישיר, Last_Sent, וכפתור "פתח ווטסאפ" לכל נמען שסומן.
// ══════════════════════════════════════════════════════════════════
function s17_sendInfographicToSelected() {
  const ui = SpreadsheetApp.getUi();
  const title = "שלח לנמען";
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getActiveSheet();
    if (sheet.getName() !== S17_PROFILE_SHEET_NAME) {
      ui.alert(title, "הפעולה זמינה רק בגליון " + S17_PROFILE_SHEET_NAME + ".", ui.ButtonSet.OK);
      return;
    }

    // השורות שסומנו (גם כמה טווחים), משורת הנתונים הראשונה והלאה
    const marked = {};
    const rangeList = sheet.getActiveRangeList();
    const ranges = rangeList ? rangeList.getRanges() : [sheet.getActiveRange()];
    const lastRow = sheet.getLastRow();
    ranges.forEach(function(r) {
      for (let i = r.getRow(); i < r.getRow() + r.getNumRows() && i <= lastRow; i++) {
        if (i >= S17_FIRST_DATA_ROW) marked[i] = true;
      }
    });
    const rows = Object.keys(marked).map(Number).sort(function(a, b) { return a - b; });
    if (!rows.length) {
      ui.alert(title, "יש לסמן שורה אחת או יותר של נמענים (משורה " + S17_FIRST_DATA_ROW +
        " והלאה) ואז ללחוץ על האייקון.", ui.ButtonSet.OK);
      return;
    }

    const people = s17_readPeople(sheet);
    if (people.missing.length) {
      ui.alert(title, "חסרות עמודות בגליון: " + people.missing.join(", "), ui.ButtonSet.OK);
      return;
    }
    const specMaps = s17_specMaps(ss);
    const check = s17_checkRecipients(rows, people.all, people.col, specMaps);
    if (!check.recipients.length) {
      ui.alert(title, "אין נמענים מתאימים בשורות שסומנו.\n\n" + check.skipped.join("\n"), ui.ButtonSet.OK);
      return;
    }

    ss.toast("בונה את האינפוגרפיקה ומעדכן את עותק הצפייה…", title, 60);
    const r = s17_refreshCore(sheet, people, specMaps, new Date());
    const html = s17_buildPreviewHtml(r.payload, r.stamp, check.recipients, check.skipped);
    ui.showModalDialog(
      HtmlService.createHtmlOutput(html).setWidth(S17_DIALOG_WIDTH).setHeight(S17_DIALOG_HEIGHT),
      title + " — תצוגה מקדימה (כפי שהנמען יראה)");
  } catch (e) {
    Logger.log("[S17-SEND] שגיאה: " + e.toString());
    ui.alert("שגיאה בשליחה לנמען: " + e.message);
  }
}

// טקסט בטוח להצגה בתוך HTML
function s17_escHtml(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// דף התצוגה המקדימה: קובץ האינפוגרפיקה לנמען (תצוגה מלאה, בלי סינון) + פס שליחה קבוע בתחתית.
// הפס מוזרק לפני </body> — הקובץ עצמו לא משתנה. כל השמות בפס מתחילים ב-s17 (בלי התנגשות עם הקובץ).
// [Task #299] ווטסאפ: כפתור "העתק הודעה לווטסאפ" לכל נמען — ההודעה מועתקת ללוח ומדביקים ידנית בשיחה
// בווטסאפ הפתוח (במקום קישור wa.me שעובר בדף ביניים). אם ההעתקה נחסמת — ההודעה מוצגת בתיבה לסימון והעתקה.
function s17_buildPreviewHtml(payload, stamp, recipients, skipped) {
  let html = s17_buildSnapshotHtml(payload, "", true, stamp);
  if (!html) throw new Error("קובץ האינפוגרפיקה נבנה ריק");
  const items = recipients.map(function(x) { return { row: x.row, pid: x.pid }; });
  const rowsHtml = recipients.map(function(x) {
    return '<tr><td>' + s17_escHtml(x.name || x.email) + '</td>' +
      '<td dir="ltr" style="text-align:right">' + s17_escHtml(x.email) + '</td>' +
      '<td>' + s17_escHtml(x.spec ? x.specText : "ללא סינון") + '</td>' +
      '<td><label><input type="checkbox" id="s17m_' + x.row + '" checked> מייל</label></td>' +
      '<td><label' + (x.wa ? '' : ' title="אין נייד תקין בעמודה Mobile"') + '><input type="checkbox" id="s17w_' +
      x.row + '"' + (x.wa ? '' : ' disabled') + '> ווטסאפ' + (x.wa ? '' : ' (אין נייד)') + '</label></td></tr>';
  }).join("");
  const bar =
    '<div id="s17SendBar" dir="rtl" style="position:fixed;left:0;right:0;bottom:0;z-index:2147483000;' +
    'background:#ffffff;border-top:3px solid #00ACC1;box-shadow:0 -2px 10px rgba(0,0,0,.2);' +
    'font:14px Arial,sans-serif;color:#1f2d3d;direction:rtl;text-align:right;max-height:45vh;overflow:auto">' +
    '<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:#e0f7fa">' +
    '<b style="flex:1">שליחה לנמענים — הנתונים עודכנו בעותק הצפייה. סמן ערוצים ולחץ "שלח".</b>' +
    '<button type="button" id="s17Toggle" onclick="s17ToggleBar()" style="padding:4px 10px">הסתר ▼</button></div>' +
    '<div id="s17BarBody" style="padding:8px 12px">' +
    '<table style="border-collapse:collapse;width:100%"><tr style="background:#f1f5f9">' +
    '<th style="text-align:right">נמען</th><th style="text-align:right">אימייל</th>' +
    '<th style="text-align:right">נפתח בתחום</th><th></th><th></th></tr>' + rowsHtml + '</table>' +
    (skipped.length ? '<div style="margin-top:6px;color:#8a5a00">ידולגו: ' +
      skipped.map(s17_escHtml).join(" · ") + '</div>' : '') +
    '<div style="margin-top:8px"><button type="button" id="s17SendBtn" onclick="s17SendNow()" ' +
    'style="padding:8px 22px;background:#00ACC1;color:#fff;border:0;border-radius:6px;font-size:15px">שלח</button> ' +
    '<button type="button" onclick="google.script.host.close()" style="padding:8px 16px">סגור בלי לשלוח</button>' +
    '<span id="s17Status" style="margin-right:12px"></span></div>' +
    '<div id="s17Results" style="margin-top:8px"></div></div></div>' +
    '<script>' +
    'var S17_ITEMS = ' + JSON.stringify(items) + ';' +
    'var S17_WA = [];' +
    'function s17Copy(btn, i) { var t = S17_WA[i]; var ok = false;' +
    ' var ta = document.createElement("textarea"); ta.value = t.text; ta.setAttribute("readonly", "");' +
    ' ta.style.position = "fixed"; ta.style.top = "-1000px"; document.body.appendChild(ta); ta.select();' +
    ' try { ok = document.execCommand("copy"); } catch (e) { ok = false; }' +
    ' document.body.removeChild(ta);' +
    ' if (!ok && navigator.clipboard) { navigator.clipboard.writeText(t.text).then(function() { s17Copied(btn, t, true); },' +
    '  function() { s17Copied(btn, t, false); }); return; }' +
    ' s17Copied(btn, t, ok); }' +
    'function s17Copied(btn, t, ok) { var note = btn.nextSibling;' +
    ' if (ok) { note.textContent = " הועתק ✓ — הדבק בשיחה עם " + t.name + " (" + t.phone + ") ולחץ שלח בווטסאפ"; return; }' +
    ' note.textContent = " ההעתקה האוטומטית נחסמה — סמן את ההודעה בתיבה (Ctrl+A) והעתק (Ctrl+C):";' +
    ' var box = document.createElement("textarea"); box.value = t.text; box.rows = 6;' +
    ' box.setAttribute("style", "display:block;width:100%;margin-top:4px;direction:rtl");' +
    ' note.parentNode.appendChild(box); box.focus(); box.select(); }' +
    'function s17ToggleBar() { var b = document.getElementById("s17BarBody"); var t = document.getElementById("s17Toggle");' +
    ' if (b.style.display === "none") { b.style.display = ""; t.textContent = "הסתר ▼"; }' +
    ' else { b.style.display = "none"; t.textContent = "הצג ▲"; } }' +
    'function s17SendNow() {' +
    ' var list = S17_ITEMS.map(function(x) { var w = document.getElementById("s17w_" + x.row);' +
    '  return { row: x.row, pid: x.pid, mail: document.getElementById("s17m_" + x.row).checked, wa: !!(w && w.checked) }; })' +
    '  .filter(function(x) { return x.mail || x.wa; });' +
    ' var st = document.getElementById("s17Status");' +
    ' if (!list.length) { st.textContent = "לא סומן אף ערוץ."; return; }' +
    ' document.getElementById("s17SendBtn").disabled = true; st.textContent = "שולח…";' +
    ' google.script.run.withSuccessHandler(function(res) {' +
    '  st.textContent = "הסתיים.";' +
    '  var box = document.getElementById("s17Results"); box.innerHTML = "";' +
    '  (res.results || []).forEach(function(x) {' +
    '   var line = document.createElement("div"); line.style.margin = "4px 0";' +
    '   line.textContent = (x.ok ? "✅ " : "❌ ") + x.name + (x.mail ? " — מייל: " + x.mail : "") + (x.msg ? " — " + x.msg : "") + " ";' +
    '   if (x.waText) { var idx = S17_WA.push({ name: x.name, phone: x.waPhone, text: x.waText }) - 1;' +
    '    var b = document.createElement("button"); b.type = "button"; b.textContent = "העתק הודעה לווטסאפ";' +
    '    b.setAttribute("style", "padding:4px 12px;background:#25D366;color:#fff;border:0;border-radius:6px;cursor:pointer");' +
    '    b.onclick = function() { s17Copy(b, idx); }; line.appendChild(b);' +
    '    line.appendChild(document.createElement("span")); }' +
    '   box.appendChild(line); });' +
    '  var note = document.createElement("div"); note.style.marginTop = "6px";' +
    '  note.textContent = "ווטסאפ: כל כפתור מעתיק את ההודעה ללוח — פותחים בווטסאפ את השיחה עם הנמען, מדביקים (Ctrl+V) ושולחים. אפשר לסגור את החלון בסיום.";' +
    '  box.appendChild(note);' +
    ' }).withFailureHandler(function(e) {' +
    '  st.textContent = "שגיאה: " + (e && e.message ? e.message : e); document.getElementById("s17SendBtn").disabled = false;' +
    ' }).s17_sendFromPreview(list); }' +
    '</script>';
  const pos = html.lastIndexOf("</body>");
  return pos !== -1 ? html.substring(0, pos) + bar + html.substring(pos) : html + bar;
}

// נוסח המייל לנמען — קישור אישי, הוראות כניסה, הפניה למדריך ושאלות משוב (בלי מספור ובלי אנגלית).
function s17_mailBody(x, specName, dateText) {
  const link = S17_VIEW_URL + "?p=" + x.pid;
  return "שלום" + (x.name ? " " + x.name : "") + ",\n\n" +
    "זה קישור אישי לצפייה בסיכום המידע הרפואי שלי באינפוגרפיקה:\n" +
    link + "\n\n" +
    "איך נכנסים:\n" +
    "א. ללחוץ על הקישור — הוא נפתח בדפדפן, בכל מכשיר.\n" +
    "ב. ללחוץ על \"שלח לי קוד כניסה\" — קוד בן 6 ספרות יישלח לכתובת המייל הזו.\n" +
    "ג. להקליד את הקוד. הקוד תקף 10 דקות, ובכל כניסה מבקשים קוד חדש.\n\n" +
    "אם הקישור לא נפתח (למשל מתוך ווטסאפ) — להעתיק אותו ולהדביק בשורת הכתובת של הדפדפן.\n" +
    "בראש הדף עשויה להופיע הודעה של גוגל על יישום שנוצר על ידי משתמש — זה תקין.\n" +
    "בשלב זה התצוגה מותאמת בעיקר למחשב ולטאבלט.\n\n" +
    (x.spec ? "האינפוגרפיקה נפתחת בלשונית היסטוריה, מסוננת לתחום: " + specName[x.spec] + " — אפשר לשנות את הסינון.\n" : "") +
    "בתוך האינפוגרפיקה יש לשונית \"מדריך\" — הסבר על המסך, הסימנים ואמינות הנתונים.\n" +
    "מסמכי המקור זמינים לפי בקשה.\n" +
    "הנתונים נכונים לתאריך " + dateText + ".\n" +
    "הקישור אישי — נא לא להעביר אותו לאחרים.\n\n" +
    "אשמח למשוב קצר:\n" +
    "א. כמה זמן לקח לך להבין את התמונה הכללית — ובאיזו לשונית?\n" +
    "ב. איזה מידע חסר לך כדי להתכונן לביקור שלי?\n" +
    "ג. איזה סימן, צבע או אייקון לא היה ברור?\n" +
    "ד. האם היית מעדיף/ה לקבל תיק כזה במקום מסמכים לפני תור — ולמה?\n\n" +
    "אם הקישור לא נפתח או שהקוד לא הגיע — אשמח לדעת.\n\n" +
    "בברכה";
}

// [Task #299] נקראת מפס השליחה בתצוגה המקדימה (google.script.run). לא מסתמכת על החלון: קוראת מחדש
// את גליון האנשים ובודקת כל נמען (s17_checkRecipients) — שורה שהשתנתה (מזהה שונה / לא פעיל) לא נשלחת.
// items — [{ row, pid, mail, wa }]. מייל — ישיר (טיוטה שנשלחת מיד, Gmail המתקדם); ווטסאפ — מוחזרים טקסט
// ההודעה והנייד, להעתקה ידנית לשיחה. Last_Sent: "תאריך שעה · מייל + ווטסאפ" לפי הערוצים שבוצעו.
function s17_sendFromPreview(items) {
  const tag = "[S17-SEND] ";
  const ss    = SpreadsheetApp.openById(S17_SPREADSHEET_ID);
  const sheet = ss.getSheetByName(S17_PROFILE_SHEET_NAME);
  if (!sheet) throw new Error("הגליון " + S17_PROFILE_SHEET_NAME + " לא נמצא");
  const people = s17_readPeople(sheet);
  if (people.missing.length) throw new Error("חסרות עמודות בגליון: " + people.missing.join(", "));
  const col = people.col;
  const specMaps = s17_specMaps(ss);
  const list = Array.isArray(items) ? items : [];
  const rows = list.map(function(it) { return Number(it.row); })
    .filter(function(r) { return r >= S17_FIRST_DATA_ROW; });
  const check = s17_checkRecipients(rows, people.all, col, specMaps);
  const byRow = {};
  check.recipients.forEach(function(x) { byRow[x.row] = x; });

  const now      = new Date();
  const dateText = Utilities.formatDate(now, "Asia/Jerusalem", "dd/MM/yyyy");
  const sentText = Utilities.formatDate(now, "Asia/Jerusalem", "dd/MM/yyyy HH:mm");
  const subject  = "MedicalPilot — סיכום מידע רפואי באינפוגרפיקה (" + dateText + ")";
  const results  = [];
  let mailOk = 0, mailFail = 0, waCount = 0;

  list.forEach(function(it) {
    const row = Number(it.row);
    const x = byRow[row];
    if (!x || x.pid !== String(it.pid || "").trim().toUpperCase()) {
      results.push({ ok: false, name: "שורה " + row, mail: "", waText: "", waPhone: "",
                     msg: "הנמען השתנה בגליון או אינו מתאים יותר — לא נשלח" });
      return;
    }
    const res = { ok: true, name: x.name || x.email, mail: "", waText: "", waPhone: "", msg: "" };
    const channels = [];
    if (it.mail) {
      try {
        const draft = s17_createDraftWithHtml(x.email, subject, s17_mailBody(x, specMaps.specName, dateText), "", "");
        Gmail.Users.Drafts.send({ id: draft.id }, "me");
        res.mail = "נשלח";
        channels.push("מייל");
        mailOk++;
      } catch (err) {
        Logger.log(tag + "❌ " + x.email + ": " + err.toString());
        res.ok = false;
        res.mail = "נכשל (" + err.message + ")";
        mailFail++;
      }
    }
    if (it.wa) {
      if (x.wa) {
        res.waText  = s17_waText(x.name, S17_VIEW_URL + "?p=" + x.pid);
        res.waPhone = x.wa;
        channels.push("ווטסאפ");
        waCount++;
      } else {
        res.ok = false;
        res.msg = "אין נייד תקין לווטסאפ";
      }
    }
    if (channels.length) {
      sheet.getRange(row, col("Last_Sent") + 1).setValue(sentText + " · " + channels.join(" + "));
    }
    results.push(res);
  });
  SpreadsheetApp.flush();
  Logger.log(tag + "מיילים שנשלחו: " + mailOk + " | נכשלו: " + mailFail + " | קישורי ווטסאפ: " + waCount);
  return { results: results };
}

// [Task #296] טיוטה בג'ימייל עם קובץ HTML מצורף — שירות Gmail המתקדם (הרשאת gmail.modify הקיימת).
// הודעת MIME: גוף טקסט בעברית (UTF-8) + צרופה; שם הקובץ באנגלית — נשמר נכון בכל תוכנת דואר.
// [Task #260] גוף ההודעה בשתי גרסאות (multipart/alternative): HTML מימין לשמאל — מוצג מיושר לימין בכל
// תוכנת דואר; טקסט פשוט עם סימן כיוון מימין לשמאל בתחילת כל שורה — גיבוי לתוכנה שלא מציגה HTML.
// ה-HTML נבנה מאותו טקסט (שורה = <br>), כך שהנוסח נכתב פעם אחת בלבד.
// [Task #297] בלי שם קובץ (fileName ריק) — טיוטה בלי צרופה (שליחת קישור). כתובת https בגוף ההודעה
// הופכת בגרסת ה-HTML לקישור לחיץ משמאל לימין.
function s17_createDraftWithHtml(to, subject, bodyText, fileName, html) {
  const utf8 = Utilities.Charset.UTF_8;
  const wrap = function(b64) { return b64.replace(/.{1,76}/g, "$&\r\n"); };
  const boundary = "mp_" + Utilities.getUuid();
  const altBoundary = "mpa_" + Utilities.getUuid();
  const escHtml = function(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
  const linkify = function(s) {
    return s.replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" dir="ltr" style="direction:ltr">$1</a>');
  };
  const plainText = bodyText.split("\n").map(function(l) { return l ? "\u200F" + l : l; }).join("\n");
  const bodyHtml = '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;' +
    'font-size:14px;line-height:1.6">' + linkify(escHtml(bodyText)).split("\n").join("<br>") + "</div>";
  const altPart = [
    'Content-Type: multipart/alternative; boundary="' + altBoundary + '"',
    "",
    "--" + altBoundary,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap(Utilities.base64Encode(plainText, utf8)),
    "--" + altBoundary,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap(Utilities.base64Encode(bodyHtml, utf8)),
    "--" + altBoundary + "--",
    ""
  ];
  const head = [
    "To: " + to,
    "Subject: =?UTF-8?B?" + Utilities.base64Encode(subject, utf8) + "?=",
    "MIME-Version: 1.0"
  ];
  let mime;
  if (!fileName) {
    mime = head.concat(altPart).join("\r\n");
  } else {
    mime = head.concat([
      'Content-Type: multipart/mixed; boundary="' + boundary + '"',
      "",
      "--" + boundary
    ], altPart, [
      "--" + boundary,
      'Content-Type: text/html; charset=UTF-8; name="' + fileName + '"',
      'Content-Disposition: attachment; filename="' + fileName + '"',
      "Content-Transfer-Encoding: base64",
      "",
      wrap(Utilities.base64Encode(html, utf8)),
      "--" + boundary + "--",
      ""
    ]).join("\r\n");
  }
  return Gmail.Users.Drafts.create({ message: { raw: Utilities.base64EncodeWebSafe(mime, utf8) } }, "me");
}