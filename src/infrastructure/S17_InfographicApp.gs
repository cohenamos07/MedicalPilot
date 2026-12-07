/**
 * @file        S17_InfographicApp.gs
 * @version 1.9.0 | @updated 07/12/2026 20:25 | @service S17
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S17_InfographicApp.gs
 * @description יישום האינפוגרפיקה לרופא (Task #260) — צד השרת. בונה את נתוני
 *              התצוגה מהקודים בלבד (לא מקריאת המסמך): כל שורות יומן_מצב_רפואי,
 *              מקובצות למסמכים לפי File_ID ומסודרות לפי תאריך, עם קטלוגי
 *              מיפוי_קודים ואייקונים מתיקיית אייקונים_רפואיים. אותו דף תצוגה
 *              (App_Infographic.html) מוגש בשתי דרכים: יישום ווב (doGet, קישור
 *              /dev, גישה "רק אני") וחלון גדול בתוך הגליון שנפתח מאייקון בגליון
 *              יומן_אירועים_רפואי (עמודה E) על המסמך של השורה המסומנת.
 *              אין גליון פעיל ביישום ווב — הגליון נפתח לפי מזהה (openById).
 *              בניית הרשומה — שימוש חוזר ב-_labInfographic_buildRecord
 *              (ViewEngine.gs), בתוספת צד, מצב איבר, מונח, גודל וגורם.
 *              [v1.1.0] מעביר לדף גם את רשימת ההתמחויות (קטלוג) ואת טבלת כללי
 *              הסינון לפי התמחות (LAB_INFOGRAPHIC_SPECIALTY_FILTER) — למצב היסטוריה.
 *              [v1.2.0] מעבדה: s17_buildLab קורא את בדיקות_דם (כל השורות),
 *              מקבץ לבדיקה לפי LOINC_Code (בלי קוד — לפי שם), שם בינלאומי מקטלוג
 *              מאפייני המעבדה, נקודות זמן עם ערך/טווח/סימון H-L-A/אימות/File_ID.
 *              כשהמסמך של השורה המסומנת לא ביומן המצב אך נמצא במעבדה —
 *              requested="lab" (הדף נפתח בלשונית מעבדה ומדגיש את תוצאותיו).
 *              [v1.3.0] מצב נוכחי: s17_buildNow קורא את תרופות_קבועות (מאוחדות לפי
 *              החומר הפעיל — INN מקטלוג ATC; נשארת השורה עם תאריך ההתחלה המאוחר)
 *              ואת הנחיות_רפואיות_ומשימות (קוד הנחיה, יעד, תאריך יעד, פתוחה/בוצעה).
 *              s17_readSheetObjects — קריאת גליון לאובייקטים לפי כותרות שורה 4.
 *              גנטיקה: s17_buildGen קורא את בדיקות_גנטיות — שורה לכל תכונה,
 *              מאוחדות לפי Trait_Code (נשארת המאוחרת, כל המסמכים נשמרים להדגשה),
 *              שם התכונה מקטלוג התכונות, דרגת נטייה 0-3, קיצור ACMG. שורה בלי קוד
 *              תכונה — נשארת נפרדת. מסמך שנמצא רק בגנטיקה — requested="gen".
 *              [v1.4.0] פרופיל מטופל: s17_buildProfile קורא את פרופיל_מטופל (שורה 5) —
 *              מין (M/F, אחר = לא תועד), שנת לידה (1900 עד השנה הנוכחית), גיל מחושב,
 *              מקור ו-demo (Data_Source="הדגמה"); מוחזר ב-payload.profile.
 *              [v1.5.0] אזורי "לא תועד" (Task #283): s17_countSourceDocs סופרת את
 *              המסמכים השונים (File_ID) ביומן_אירועים_רפואי; s17_buildNow מחזירה
 *              now.docCount — מספר המסמכים שנבדקו, לתצוגה בלשונית מצב נוכחי.
 *              [v1.6.0] שיוך דואלי (Task #269 שלב 8): s17_readOrganLinks קוראת את בלוק
 *              שיוך_איברים (CI-CM) — איבר ראשי ומשניים לכל פריט; s17_buildLab מוסיפה לכל
 *              בדיקה organ, secondary ו-linkFrom בירושה: קוד הבדיקה ← פאנל ← Medical_System;
 *              s17_buildPayload מוסיפה לכל רשומה secondary (עמודה 30 Secondary_Organs).
 *              [v1.7.0] היסטוריה ורקע (Task #271 ב1): s17_buildPayload מוסיפה לכל רשומה
 *              itemStatus (Item_Status) ו-relation (Family_Relation) — לאריחי IPS בלשונית
 *              מצב נוכחי ולאזור "היסטוריה ורקע" במצב אירוע (App_Infographic.html v1.7.0).
 *              [v1.9.0] אייקון לפי סוג הנחיה (INS00-INS09, Task #252). ייצוא קובץ HTML עצמאי לרופא
 *              (s17_exportSnapshotForDoctor, Task #260). Task #296 — הפרופיל נקרא מהגליון פרופיל_מטופלים_מטפלים
 *              (הרשומה הראשונה מסוג מטופל; פרופיל_מטופל נמחק). "שלח לרופא": שורות שסומנו ← סינון (מטפל / בן
 *              משפחה, פעיל, אימייל) ← חלון אישור ← קובץ אחד לכל תחום פתיחה (בלי קישורי מקור, פתיחה בהיסטוריה
 *              לפי ההתמחות הראשונה) ← טיוטה בג'ימייל לכל נמען. Task #260 (מדריך) — גוף המייל: הוראות פתיחה,
 *              הפניה ללשונית המדריך ושאלות משוב, ב-HTML מימין לשמאל + טקסט פשוט לגיבוי.
 * @impacts     קריאה בלבד: יומן_מצב_רפואי ובדיקות_דם (כל השורות משורה 5, עמודות
 *              לפי שם הכותרת בשורה 4), מיפוי_קודים (בלוקים: איברים A, קוד אירוע E,
 *              התמחות J, חומרה O, ודאות Y, מצב איבר AD, צד AI, מאפייני מעבדה BG,
 *              פאנלים BS), תיקיית
 *              האייקונים בדרייב. מטמון אייקונים ב-CacheService (6 שעות, לפי
 *              מזהה קובץ). runInfographicAppIconEvents קורא את File_ID מהשורה
 *              המסומנת בגליון הפעיל. setupInfographicAppIconEvents כותב לגליון
 *              יומן_אירועים_רפואי: אייקון בתא E2 ותווית בתא E3 בלבד — לא מוחק
 *              אייקונים אחרים (אך setupMedicalEventsIcons ב-ViewEngine.gs מוחקת
 *              את כל האייקונים בגליון — אחריה יש להריץ שוב את הפונקציה הזו).
 *              הרשאות: הרשאה מלאה לגליונות (openById) והצגת חלון
 *              (script.container.ui) — auth_07/auth_08 ב-Auth_Check.gs.
 *              תלויות: ViewEngine.gs (_labInfographic_buildRecord,
 *              _labInfographic_loadIconMap, _labInfographic_blobToDataUri,
 *              LAB_INFOGRAPHIC_TRIGGER_ICON_FILE_ID, LAB_INFOGRAPHIC_SPECIALTY_FILTER),
 *              S13_ExtractMedical.gs
 *              (S13_BODY_SYSTEMS), appsscript.json (בלוק webapp).
 *              [v1.3.0] קריאה בלבד נוספת: תרופות_קבועות, הנחיות_רפואיות_ומשימות,
 *              בדיקות_גנטיות (כל השורות משורה 5, עמודות לפי שם הכותרת בשורה 4);
 *              מיפוי_קודים — בלוקים מאגר תרופות ATC BA, סוגי הנחיות BX, תכונות
 *              גנטיות BM. אין כתיבה לשום גליון.
 *              [v1.4.0] קריאה בלבד נוספת: פרופיל_מטופל (שורה 5, לפי כותרות שורה 4).
 *              [v1.5.0] קריאה בלבד נוספת: יומן_אירועים_רפואי — עמודת File_ID בלבד
 *              (לפי כותרת שורה 4).
 *              [v1.6.0] קריאה בלבד נוספת: מיפוי_קודים — בלוק שיוך_איברים CI-CM;
 *              יומן_מצב_רפואי — עמודה Secondary_Organs.
 *              [v1.7.0] קריאה בלבד נוספת: יומן_מצב_רפואי — עמודות Item_Status ו-Family_Relation
 *              (לפי שם הכותרת בשורה 4).
 *              [v1.9.0] כתיבה: פרופיל_מטופלים_מטפלים — עמודת Last_Sent בשורת נמען שנוצרה לו טיוטה; טיוטות
 *              בג'ימייל (שירות Gmail המתקדם, הרשאת gmail.modify הקיימת); קובץ HTML בתיקיית הגליון (ייצוא ידני).
 *              קריאה בלבד נוספת: פרופיל_מטופלים_מטפלים (במקום פרופיל_מטופל).
 * @callers     יישום ווב (doGet) | אייקון בגליון יומן_אירועים_רפואי, תא E2
 *              (runInfographicAppIconEvents) | הרצה ידנית מהעורך
 *              (setupInfographicAppIconEvents) | App_Infographic.html
 *              (s17_include, בתבנית)
 *              [v1.8.0] setupInfographicAppIconEvents מפנה ל-setupSheetStructure (ViewEngine.gs, Task #290)
 *              [v1.9.0] אייקון "שלח לרופא" בגליון פרופיל_מטופלים_מטפלים (s17_sendInfographicToSelected) |
 *              הרצה ידנית מהעורך (s17_exportSnapshotForDoctor)
 * @functions   doGet | s17_renderPage | runInfographicAppIconEvents |
 *              setupInfographicAppIconEvents | s17_include | s17_readCatalogBlock |
 *              s17_buildCatalogs | s17_dateToTs | s17_loadIcons | s17_buildPayload |
 *              s17_buildLab | [v1.3.0] s17_readSheetObjects | s17_buildNow |
 *              s17_buildGen | [v1.4.0] s17_buildProfile | [v1.5.0] s17_countSourceDocs |
 *              [v1.6.0] s17_readOrganLinks
 *              [v1.9.0] s17_exportSnapshotForDoctor | s17_buildSnapshotHtml | s17_stripSourceLinks |
 *              s17_sendInfographicToSelected | s17_createDraftWithHtml (+ S17_PROFILE_SHEET_NAME, S17_SEND_TYPES,
 *              S17_GMAIL_DRAFTS_URL)
 * @changes     [v1.9.0] Task #260 (+ #252, #296) — ייצוא לרופא, שליחה מגליון האנשים, מייל מימין לשמאל עם משוב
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

// [שלב 4] נתוני לשונית "עכשיו": תרופות (מאוחדות לפי החומר הפעיל — השורה עם
// תאריך ההתחלה המאוחר ביותר) והנחיות. קודים בלבד: INN מקטלוג התרופות, קוד הנחיה,
// סוג טיפול, מינון ותדירות מהעמודות המובנות. קריאה בלבד.
function s17_buildNow(ss) {
  const codeSheet = ss.getSheetByName(S17_CODE_MAP_SHEET_NAME);
  const atcNames = {};
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_ATC).forEach(function(o) { atcNames[o.code] = o.name; });
  const instrNames = {};
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_INSTR).forEach(function(o) { instrNames[o.code] = o.name; });

  const medsByKey = {};
  const meds = [];
  s17_readSheetObjects(ss, S17_MEDS_SHEET_NAME).forEach(function(r) {
    const atc = r["ATC_Code"] || "";
    const inn = (atc && atcNames[atc]) || (r["Active_Ingredient"] || r["Drug_Name"] || "").toLowerCase();
    if (!inn) return;
    const key = inn;  // איחוד לפי החומר הפעיל — שורה עם ATC ושורה בלי ATC של אותה תרופה מתאחדות
    const med = {
      key: key, atc: atc, inn: inn, system: r["Medical_System"] || "",
      dose: r["Dose_Amount"] || "", unit: r["Dose_Unit"] || "",
      perDay: r["Times_Per_Day"] || "", perWeek: r["Days_Per_Week"] || "",
      type: r["Treatment_Type"] || "", status: r["Status"] || "",
      start: r["Start_Date"] || "", end: r["End_Date"] || "",
      startTs: s17_dateToTs(r["Start_Date"]), endTs: s17_dateToTs(r["End_Date"]),
      verified: r["Enrich_Status"] === "מאומת", url: r["Source_URL"] || "", rows: 1
    };
    const prev = medsByKey[key];
    if (!prev) { medsByKey[key] = med; meds.push(med); return; }
    // איחוד לפי קוד — נשארת השורה המאוחרת (או המאומתת כשאין תאריך)
    const newer = (med.startTs || 0) > (prev.startTs || 0) ||
                  ((med.startTs || 0) === (prev.startTs || 0) && med.verified && !prev.verified);
    med.rows = prev.rows + 1;
    if (newer) { meds[meds.indexOf(prev)] = med; medsByKey[key] = med; } else { prev.rows = med.rows; }
  });

  const instructions = s17_readSheetObjects(ss, S17_INSTR_SHEET_NAME).map(function(r) {
    return {
      code: r["Instruction_Code"] || "", kind: r["Instruction_Kind"] || "",
      target: r["Target_Code"] || "", system: r["Medical_System"] || "",
      date: r["Instruction_Date"] || "", due: r["Due_Date"] || "",
      dateTs: s17_dateToTs(r["Instruction_Date"]), dueTs: s17_dateToTs(r["Due_Date"]),
      open: r["Status"] !== "בוצע", verified: r["Enrich_Status"] === "מאומת",
      url: r["Source_URL"] || ""
    };
  });

  return { meds: meds, instructions: instructions, atcNames: atcNames, instrNames: instrNames,
           docCount: s17_countSourceDocs(ss) };   // [Task #283] מסמכים שנבדקו — לאזורי "לא תועד"
}

// [שלב 4] נתוני לשונית "גנטיקה" — שורה לכל תכונה, מאוחדות לפי Trait_Code (נשארת
// השורה המאוחרת). קודים בלבד: קוד התכונה, השם מקטלוג התכונות (BM), פאנל PNL-G,
// דרגת נטייה (0-3), סמל גן / וריאנט / גנוטיפ, ACMG כקיצור. שורה בלי קוד תכונה —
// נשארת נפרדת (לא מאוחדת). קריאה בלבד.
function s17_buildGen(ss) {
  const codeSheet = ss.getSheetByName(S17_CODE_MAP_SHEET_NAME);
  const traitNames = {};
  s17_readCatalogBlock(codeSheet, S17_MAP_COL_TRAIT).forEach(function(o) { traitNames[o.code] = o.name; });

  const byKey = {};
  const traits = [];
  s17_readSheetObjects(ss, S17_GEN_SHEET_NAME).forEach(function(r, i) {
    const code = r["Trait_Code"] || "";
    const level = S17_GEN_TENDENCY_LEVEL.hasOwnProperty(r["Tendency"]) ? S17_GEN_TENDENCY_LEVEL[r["Tendency"]] : -1;
    const t = {
      key: code || ("ROW" + i), code: code, name: (code && traitNames[code]) || "",
      panel: r["Panel_Code"] || "PNL-G00", system: r["Medical_System"] || "",
      level: level, gene: r["Gene_Symbol"] || "", variant: r["Variant_ID"] || "",
      genotype: r["Genotype"] || "", acmg: S17_GEN_ACMG_ABBR[r["ACMG_Class"]] || "",
      date: r["Test_Date"] || "", dateTs: s17_dateToTs(r["Test_Date"]),
      verified: r["Enrich_Status"] === "מאומת", url: r["Source_URL"] || "",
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
  return { traits: traits };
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
// מסמנים שורה אחת או יותר של נמענים ולוחצים על האייקון:
//   (1) רק מטפל / בן משפחה, פעיל = כן, עם אימייל — השאר מדולגים עם סיבה.
//   (2) חלון אישור עם רשימת הנמענים ותחום הפתיחה של כל אחד (ההתמחות הראשונה בעמודה Specialties).
//   (3) הנתונים נבנים פעם אחת, בלי קישורי מקור; קובץ אחד לכל תחום פתיחה שונה.
//   (4) טיוטה בג'ימייל לכל נמען עם הקובץ מצורף (שירות Gmail המתקדם — הרשאה קיימת). לא נשלח —
//       עמוס בודק ולוחץ "שלח" בעצמו.
//   (5) Last_Sent לכל נמען שנוצרה לו טיוטה; הודעת סיכום.
// ══════════════════════════════════════════════════════════════════
const S17_SEND_TYPES = ["מטפל", "בן משפחה"];
const S17_GMAIL_DRAFTS_URL = "https://mail.google.com/mail/#drafts";

function s17_sendInfographicToSelected() {
  const ui = SpreadsheetApp.getUi();
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getActiveSheet();
    if (sheet.getName() !== S17_PROFILE_SHEET_NAME) {
      ui.alert("שליחה לרופא", "הפעולה זמינה רק בגליון " + S17_PROFILE_SHEET_NAME + ".", ui.ButtonSet.OK);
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
      ui.alert("שליחה לרופא", "יש לסמן שורה אחת או יותר של נמענים (משורה " + S17_FIRST_DATA_ROW +
        " והלאה) ואז ללחוץ על האייקון.", ui.ButtonSet.OK);
      return;
    }

    const lastCol = sheet.getLastColumn();
    const headers = sheet.getRange(S17_HEADER_ROW, 1, 1, lastCol).getValues()[0];
    const col = function(name) { return headers.indexOf(name); };
    const need = ["Person_Type", "Full_Name", "Email", "Specialties", "Active", "Last_Sent"];
    const missing = need.filter(function(n) { return col(n) === -1; });
    if (missing.length) {
      ui.alert("שליחה לרופא", "חסרות עמודות בגליון: " + missing.join(", "), ui.ButtonSet.OK);
      return;
    }
    const block = sheet.getRange(rows[0], 1, rows[rows.length - 1] - rows[0] + 1, lastCol).getValues();

    // שם התמחות → קוד SPEC לפי הקטלוג
    const specByName = {}, specName = {};
    s17_readCatalogBlock(ss.getSheetByName(S17_CODE_MAP_SHEET_NAME), S17_MAP_COL_SPECIALTY).forEach(function(o) {
      if (o.name) specByName[o.name] = o.code;
      specName[o.code] = o.name || o.code;
    });

    const recipients = [], skipped = [];
    rows.forEach(function(r) {
      const v = block[r - rows[0]];
      const type  = String(v[col("Person_Type")] || "").trim();
      const name  = String(v[col("Full_Name")] || "").trim();
      const email = String(v[col("Email")] || "").trim();
      const active = String(v[col("Active")] || "").trim();
      const label = "שורה " + r + (name ? " (" + name + ")" : "");
      if (S17_SEND_TYPES.indexOf(type) === -1) { skipped.push(label + " — סוג רשומה: " + (type || "ריק")); return; }
      if (active !== "כן") { skipped.push(label + " — לא פעיל"); return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { skipped.push(label + " — אין אימייל תקין"); return; }
      const first = String(v[col("Specialties")] || "").split(",")[0].trim();
      recipients.push({ row: r, name: name, email: email, spec: specByName[first] || "", specText: first });
    });

    if (!recipients.length) {
      ui.alert("שליחה לרופא", "אין נמענים מתאימים בשורות שסומנו.\n\n" + skipped.join("\n"), ui.ButtonSet.OK);
      return;
    }

    const confirmText = "תיווצר טיוטה בג'ימייל לכל נמען, עם קובץ האינפוגרפיקה מצורף (בלי קישורים למסמכי המקור). " +
      "שום דבר לא נשלח — הבדיקה והשליחה מהטיוטות.\n\n" +
      recipients.map(function(x) {
        return "• " + (x.name || x.email) + " <" + x.email + "> — נפתח בתחום: " + (x.spec ? x.specText : "ללא סינון");
      }).join("\n") +
      (skipped.length ? "\n\nידולגו:\n" + skipped.join("\n") : "") + "\n\nלהמשיך?";
    if (ui.alert("שליחה לרופא — אישור", confirmText, ui.ButtonSet.YES_NO) !== ui.Button.YES) {
      ss.toast("בוטל — לא נוצרו טיוטות", "שליחה לרופא", 4);
      return;
    }

    ss.toast("בונה את קובץ האינפוגרפיקה…", "שליחה לרופא", 30);
    const now      = new Date();
    const stamp    = Utilities.formatDate(now, "Asia/Jerusalem", "dd-MM-yyyy_HHmm");
    const dateText = Utilities.formatDate(now, "Asia/Jerusalem", "dd/MM/yyyy");
    const sentText = Utilities.formatDate(now, "Asia/Jerusalem", "dd/MM/yyyy HH:mm");
    const fileName = "MedicalPilot_Infographic_" + stamp + ".html";

    const payload = s17_buildPayload("");
    const links = s17_stripSourceLinks(payload);
    const htmlBySpec = {};
    const done = [], failed = [];
    recipients.forEach(function(x) {
      try {
        if (!htmlBySpec.hasOwnProperty(x.spec)) htmlBySpec[x.spec] = s17_buildSnapshotHtml(payload, x.spec, true, stamp);
        // [Task #260] נוסח המייל — הוראות פתיחה, הפניה למדריך ושאלות משוב (בלי מספור ובלי אנגלית —
        // מונע היפוך כיוון בתצוגה). מוצג מיושר לימין דרך גרסת ה-HTML (s17_createDraftWithHtml).
        const body = "שלום" + (x.name ? " " + x.name : "") + ",\n\n" +
          "מצורף קובץ אינפוגרפיקה עם סיכום המידע הרפואי שלי.\n\n" +
          "איך פותחים את הקובץ:\n" +
          "א. לא ללחוץ על הקובץ בתוך המייל — בתצוגה המקדימה של הדואר הוא עלול להופיע כקוד.\n" +
          "ב. להוריד את הקובץ, רצוי במחשב או בטאבלט — בשלב זה הצפייה בטלפון אינה נתמכת בצורה מיטבית. " +
          "במחשב: לעמוד עם העכבר על הקובץ וללחוץ על החץ למטה (הורדה). בטאבלט: ללחוץ על סמל ההורדה.\n" +
          "ג. לפתוח את הקובץ שהורד בדפדפן אינטרנט: במחשב — בתיקיית ההורדות, לחיצה כפולה על הקובץ. " +
          "בטאבלט — מתיקיית ההורדות, \"פתח באמצעות\" ← הדפדפן.\n\n" +
          (x.spec ? "הקובץ נפתח בלשונית היסטוריה, מסונן לתחום: " + specName[x.spec] + " — אפשר לשנות את הסינון.\n" : "") +
          "בתוך הקובץ יש לשונית \"מדריך\" — הסבר על המסך, הסימנים ואמינות הנתונים.\n" +
          "מסמכי המקור זמינים לפי בקשה.\n" +
          "הנתונים נכונים לתאריך " + dateText + ".\n\n" +
          "אשמח למשוב קצר:\n" +
          "א. כמה זמן לקח לך להבין את התמונה הכללית — ובאיזו לשונית?\n" +
          "ב. איזה מידע חסר לך כדי להתכונן לביקור שלי?\n" +
          "ג. איזה סימן, צבע או אייקון לא היה ברור?\n" +
          "ד. האם היית מעדיף/ה לקבל תיק כזה במקום מסמכים לפני תור — ולמה?\n\n" +
          "אם הקובץ לא הגיע או לא נפתח — אשמח לדעת (מערכות דואר של בתי חולים חוסמות לפעמים קבצים מסוג זה).\n\n" +
          "בברכה";
        s17_createDraftWithHtml(x.email, "MedicalPilot — סיכום מידע רפואי באינפוגרפיקה (" + dateText + ")",
          body, fileName, htmlBySpec[x.spec]);
        sheet.getRange(x.row, col("Last_Sent") + 1).setValue(sentText + " · " + fileName);
        done.push(x);
      } catch (err) {
        Logger.log("[S17-SEND] ❌ " + x.email + ": " + err.toString());
        failed.push((x.name || x.email) + " — " + err.message);
      }
    });

    Logger.log("[S17-SEND] טיוטות: " + done.length + " | כשלים: " + failed.length + " | קישורי מקור שהוסרו: " + links +
      " | קבצים שנבנו: " + Object.keys(htmlBySpec).length);
    ui.alert("שליחה לרופא — סיכום",
      "נוצרו " + done.length + " טיוטות בג'ימייל (תיקיית \"טיוטות\"):\n" +
      done.map(function(x) { return "• " + (x.name || x.email); }).join("\n") +
      (failed.length ? "\n\nנכשלו:\n" + failed.join("\n") : "") +
      (skipped.length ? "\n\nדולגו:\n" + skipped.join("\n") : "") +
      "\n\nהטיוטות: " + S17_GMAIL_DRAFTS_URL + "\nיש לבדוק כל טיוטה ולשלוח ממנה.", ui.ButtonSet.OK);
  } catch (e) {
    Logger.log("[S17-SEND] שגיאה: " + e.toString());
    ui.alert("שגיאה בשליחה לרופא: " + e.message);
  }
}

// [Task #296] טיוטה בג'ימייל עם קובץ HTML מצורף — שירות Gmail המתקדם (הרשאת gmail.modify הקיימת).
// הודעת MIME: גוף טקסט בעברית (UTF-8) + צרופה; שם הקובץ באנגלית — נשמר נכון בכל תוכנת דואר.
// [Task #260] גוף ההודעה בשתי גרסאות (multipart/alternative): HTML מימין לשמאל — מוצג מיושר לימין בכל
// תוכנת דואר; טקסט פשוט עם סימן כיוון מימין לשמאל בתחילת כל שורה — גיבוי לתוכנה שלא מציגה HTML.
// ה-HTML נבנה מאותו טקסט (שורה = <br>), כך שהנוסח נכתב פעם אחת בלבד.
function s17_createDraftWithHtml(to, subject, bodyText, fileName, html) {
  const utf8 = Utilities.Charset.UTF_8;
  const wrap = function(b64) { return b64.replace(/.{1,76}/g, "$&\r\n"); };
  const boundary = "mp_" + Utilities.getUuid();
  const altBoundary = "mpa_" + Utilities.getUuid();
  const escHtml = function(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
  const plainText = bodyText.split("\n").map(function(l) { return l ? "\u200F" + l : l; }).join("\n");
  const bodyHtml = '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;' +
    'font-size:14px;line-height:1.6">' + escHtml(bodyText).split("\n").join("<br>") + "</div>";
  const mime = [
    "To: " + to,
    "Subject: =?UTF-8?B?" + Utilities.base64Encode(subject, utf8) + "?=",
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="' + boundary + '"',
    "",
    "--" + boundary,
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
    "",
    "--" + boundary,
    'Content-Type: text/html; charset=UTF-8; name="' + fileName + '"',
    'Content-Disposition: attachment; filename="' + fileName + '"',
    "Content-Transfer-Encoding: base64",
    "",
    wrap(Utilities.base64Encode(html, utf8)),
    "--" + boundary + "--",
    ""
  ].join("\r\n");
  return Gmail.Users.Drafts.create({ message: { raw: Utilities.base64EncodeWebSafe(mime, utf8) } }, "me");
}