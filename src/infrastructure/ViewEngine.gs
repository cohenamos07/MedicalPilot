/**
 * @file        ViewEngine.gs
 * @version 2.22.0 | @updated 31/12/2026 21:11 | @service VIEWENGINE
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/ViewEngine.gs
 * @description מנוע מבטים ואייקונים לכל הגליונות — נקרא מאייקוני הגליון בלבד, לא חלק מזרימת עיבוד אוטומטי.
 *              ניהול_מיילים — 13 אייקונים בעמודות קבועות (ICON_MAP, לעולם לא נמחקים או מוזזים): expand,
 *                systemCheck, accessCheck, gmail, whatsapp, drive, metadata, convert, classify, s08, s09, qa,
 *                archive. כל מבט = פילטר שורות + גלילה לעמודה; עמודות תמיד גלויות (חוץ מ-A בברירת מחדל).
 *                "רענן תצוגה" (לשעבר "הרחב") — דיספצ'ר לפי עמודת הסמן (COLUMN_TO_VIEWKEY) או ביטול מלא (_doExpand); כל אייקון
 *                פעולה מבטל קודם כל פילטר פעיל, כדי ש-S01-S09 / QA / S12 ירוצו על כל הגליון. S11 בקרת סטטוסים — בלי פילטר.
 *                S12 ארכיון (runArchiveView) — חסום כברירת מחדל (S12_ARCHIVE_ENABLED=false), הודעה בלבד.
 *              יומן_אירועים_רפואי — S10 שערי יומן ותור Claude, S13 פיצול ליעדים, S14 חזרות בין מסמכים, רענון שורות
 *                (מיון A-M ותיקון הפניות הכפילות J/K), אינפוגרפיקה (S17).
 *              יומן_אירועים_ביטוחי — רענון שורות (מיון לפי מבוטח ותאריך, S_Row); אימות וחזרות — שלב 3 של #197.
 *              כיסויי_פוליסה — סינון, S01/S02.
 *              יומן_מצב_רפואי — רענון שורות, QA כפולים, אימות S16, כרטיס אינפוגרפי ישן (_LAB; פונקציות
 *                _labInfographic_* משמשות גם את S17).
 *              מיפוי_קודים — רענון למידת קודי האירוע. תרופות_קבועות ושאר גליונות היעד — העשרה (S15) ואימות.
 *              מסנכרן_קבצים — הצבת אייקונים בלבד (הפונקציות ב-DevSyncInspector.gs).
 *              פרופיל_מטופלים_מטפלים — "שלח לנמען" (A, לשעבר "שלח לרופא") ו"רענן אינפוגרפיקה" (B, REFRESH_INFO,
 *                תמונת האינפוגרפיקה) — S17; סינון (C), S01/S02 (D-E, 5 עמודות מקובעות); "מצב הוספה" (onEdit):
 *                בחירה מרובה ברשימה נפתחת בעמודות Specialties / Body_Systems.
 *              כל הגליונות שב-SHEET_CONFIG (COLUMN_MAP.gs) — אייקונים בשורה 2, תוויות בשורה 3, קיבוע שורות
 *                ועמודות, רק דרך setupSheetStructure; אייקונים משותפים: רענון, אימות, QA, סינון, S02 הרשאות.
 * @impacts     ניהול_מיילים: פילטרים בלבד — לא כותב ערכים לתאים; runStatusCheck כותב צבע רקע לשורות שגויות.
 *              יומן_אירועים_רפואי: runS14ViewIconEvents כותב J/K בעקיפין (runS14, S14_QArun.gs); refreshMedicalEventsRows
 *              ממיינת את A-M, כותבת S_Row (G) ומעדכנת את J/K לשורה החדשה. updateSheetIconLabels — תוויות שורה 3 בלבד.
 *              יומן_אירועים_ביטוחי: refreshInsuranceEventsRows ממיינת את כל העמודות וכותבת S_Row.
 *              מיפוי_קודים: refreshCodeMapLearning כותב לבלוק אירועים E-I בלבד (Raw_Value בשורה הריקה הבאה).
 *              runInfographicIconMedicalStatus_LAB — קריאה בלבד (יומן_מצב_רפואי, בלוקים A-D / E-I / J-N / Y-AC
 *              דרך _s16_readCatalogBlock, LAB_INFOGRAPHIC_SPECIALTY_MAP_FIRST_COL=10, תיקיית האייקונים
 *              1LMQWPaoXisYz8OoeeUee5lW1qNJqrP-K).
 *              תרופות_קבועות וגליונות היעד: runS15EnrichIcon כותב בעקיפין (runS15Enrich, S15_EnrichCatalog.gs).
 *              setupSheetStructure / setupIcons ודומותיה — מוחקות ומציבות אייקונים, תוויות וקיבוע (שורות 2-3 בלבד,
 *              לא נתונים); אחרי setupMedicalEventsIcons יש להריץ שוב את setupInfographicAppIconEvents (S17) ואת
 *              setupGoogleAccessIcons. לא נוגעת בגיבויים, בקבוצה ב2 ובמנהל_משאבים.
 *              runToggleSheetFilterIcon — מסנן מובנה, לא כותב נתונים. onEdit (מצב הוספה) — כותב לתא שנערך בעמודות
 *              Specialties / Body_Systems בפרופיל_מטופלים_מטפלים ושומר את הערך הקודם במאפייני המסמך (MS|גליון|תא).
 *              תלויות: S01 (checkSystemMorning) | S02 (checkUserAccess, showGoogleAccessDialog — Auth_Check.gs) |
 *              S03 (runEmailIngestion) | S04 (syncDriveFiles, syncWhatsAppFiles) | S05 (extractMetaData) | S06 (run_MedicalPilot_V2_6_2,
 *              nightlyConvertBatch) | S07 (run_S07_ActiveRow, _processS07Batch) | S08 (showMainSidebar) |
 *              S09 (runS09) | S10 (showS10Sidebar) | S11 (runQAViewMain) | S13 (runS13) | S14 (runS14) |
 *              S15 (runS15Enrich, s15_showValidation) | S16 (showS16Sidebar, _s16_readCatalogBlock) | S17 |
 *              COLUMN_MAP.gs (SHEET_CONFIG).
 * @callers     אייקונים בשורה 2 של הגליונות (ניהול_מיילים, יומן_אירועים_רפואי, יומן_מצב_רפואי, מיפוי_קודים,
 *              תרופות_קבועות, בדיקות_דם, בדיקות_גנטיות, הנחיות_רפואיות_ומשימות, מסנכרן_קבצים,
 *              פרופיל_מטופלים_מטפלים) | טריגר פשוט onEdit (כל עריכה בקובץ) | הרצה ידנית מהעורך (setupIcons,
 *              setupMedicalEventsIcons, setupGoogleAccessIcons, setupSheetStructureTrial / setupSheetStructureAll)
 *              | S17_InfographicApp.gs (setupInfographicAppIconEvents → setupSheetStructure; _labInfographic_*)
 * @functions   switchView | viewEngine_buildCriteria | _removeActiveFilter | _doExpand | runExpandView |
 *              runSystemCheckIcon | runAccessCheckIcon | setupGoogleAccessIcons | runGmailIcon | runWhatsAppIcon |
 *              runDriveIcon | _restoreActiveRowAfterSwitch | runS05Icon | runS06Icon | runS07Icon | runS08ViewIcon |
 *              runS09ViewIcon | runS10ViewIcon | runQAView | runArchiveView | _s12_archiveRow | _s12_moveFileByUrl |
 *              runStatusCheck | setupIcons | cleanAndResetIcons | debugIcons | runExpandViewEvents |
 *              runS10ViewIconEvents | runS13ViewIconEvents | runS14ViewIconEvents | refreshMedicalEventsRows |
 *              _sheetColByName | refreshInsuranceEventsRows | runRefreshRowsIconInsurance |
 *              runRefreshRowsIconEvents | setupMedicalEventsIcons | runSortLearningExamplesIcon |
 *              refreshMedicalStatusRows | _codeMap_buildLookup | refreshCodeMapLearning | runRefreshIconCodeMap |
 *              runRefreshRowsIconMedicalStatus | _qaMedicalStatus_isDuplicatePair |
 *              _qaMedicalStatus_computeDuplicateGroups | runQAIconMedicalStatus | runInfographicIconMedicalStatus |
 *              setupMedicalStatusIcons | _labInfographic_blobToDataUri | _labInfographic_findEventIcons |
 *              _labInfographic_loadIconMap | _labInfographic_buildCatalogs | _labInfographic_buildRecord |
 *              runInfographicIconMedicalStatus_LAB | setupInfographicIconLab | runS15EnrichIcon | runS15ValidateIcon |
 *              setupMedicationsIcons | setupDevSyncIcons | runToggleSheetFilterIcon | onEdit |
 *              setupSheetStructureTrial | setupSheetStructureAll | setupSheetStructure | updateSheetIconLabels |
 *              _refreshEvents_rowKeys | _refreshEvents_readRefs | _refreshEvents_writeRefs | _sheetAction_scopeText |
 *              _sheetStructure_ownedScripts | runRefreshIcon | runVerifyIcon | runQAIcon | _sheetAction_notAvailable
 *              (+ S12_ARCHIVE_ENABLED, S02_ICON_SCRIPT/LABEL/ROW/TARGETS, SHEET_ICON_ROW/LABEL_ROW/MIN_ROW_HEIGHT/
 *              GROUPS/FILES/CATALOG/LEGACY_SCRIPTS/PLACEMENT, SHEET_STRUCTURE_TRIAL_SHEET,
 *              SHEET_STRUCTURE_TIME_LIMIT_MS, SHEET_STRUCTURE_RESUME_KEY, MULTI_SELECT_COLUMNS, INSURANCE_EVENTS_SHEET_NAME)
 * @changes     [v2.22.0] Task #197 — אייקונים ורענון שורות ליומן_אירועים_ביטוחי, אייקונים ל-כיסויי_פוליסה
 */
const VIEW_SHEET_NAME = "ניהול_מיילים";
const VIEW_TOTAL_COLS = 27;

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — מיפוי עמודת-סמן ← viewKey
// נקרא ע"י runExpandView (הדיספצ'ר) בלבד — קובע איזה מבט/פילטר
// יופעל כשלוחצים "הרחב" בהתאם למיקום הסמן בזמן הלחיצה.
// עמודה שלא מופיעה כאן ← ברירת מחדל (_doExpand — ביטול מלא).
// [Task #196] המספרים תוקנו למיקום האייקונים בפועל — SHEET_ICON_PLACEMENT["ניהול_מיילים"].
// הזזת אייקון שם מחייבת עדכון גם כאן וגם ב-scrollToCol (VIEW_CONFIG).
// ══════════════════════════════════════════════════════════════════

const COLUMN_TO_VIEWKEY = {
  2:  "whatsapp",
  3:  "gmail",
  4:  "drive",
  5:  "metadata",
  13: "convert",
  14: "classify",
  15: "s08",
  17: "s09",
  19: "archive"
};

// ══════════════════════════════════════════════════════════════════
// מיפוי איקונים — 13 איקונים
// [v2.7.0] S10 הוסר — עבר ליומן_אירועים_רפואי
// ══════════════════════════════════════════════════════════════════

const ICON_MAP = [
  { col: 1,  script: "runExpandView",      fileId: "1wE5IQBiguTtJmNK6PRDpl6M0s0l6nX2k", label: "[ רענן תצוגה ]"      },
  { col: 2,  script: "runSystemCheckIcon", fileId: "1MXtKBh20PUFc3oJiWPSl-3fKHDsctpnU", label: "[ S01 בדיקת מערכת ]" },
  { col: 3,  script: "runAccessCheckIcon", fileId: "15eArM62_0wmbMFoZth9w-U37XFlsVZY6", label: "[ S02 הרשאות גוגל ]"  },
  { col: 4,  script: "runGmailIcon",       fileId: "18nmNMbOSqJRr3eDHOvrhFJ_owXYcwKlV", label: "[ S03 Gmail ]"        },
  { col: 5,  script: "runWhatsAppIcon",    fileId: "1F9_oDyMLHNbgB92NlSx_WTObxuUfYpsD", label: "[ S03 WhatsApp ]"    },
  { col: 6,  script: "runDriveIcon",       fileId: "1Dka9DOf2ssie28L0oJzkB2YIa95gZRR-", label: "[ S04 Drive ]"        },
  { col: 10, script: "runS05Icon",         fileId: "1mBLGCOhUDCFyswBKu26OGNuf3KPnMUOm", label: "[ S05 לוגו וקריאות ]"    },
  { col: 11, script: "runS06Icon",         fileId: "17COhz4MPHfgLtND3Yrug-Ke987JdhB4-", label: "[ S06 מתאם קלט ]"    },
  { col: 13, script: "runS07Icon",         fileId: "1eyjIU2H13ZnTL5H9UJntV0egdbh3WyUY", label: "[ S07 זהות וסיווג ]"     },
  { col: 14, script: "runS08ViewIcon",     fileId: "1Xckh4J0FVgr2gIY6os92qlLLyMk-EyQp", label: "[ S08 כפולים ותור Claude ]"  },
  { col: 15, script: "runS09ViewIcon",     fileId: "1mX_Wi6MLfLvcmRqCe8WPvWD9hP4gpAgN", label: "[ S09 חילוץ ליומן ]"       },
  { col: 17, script: "runQAView",          fileId: "1hw2sA4t4H5-OR0k8crG7wuI5Pkh0-_3G", label: "[ S11 בקרת סטטוסים ]"          },
  { col: 22, script: "runArchiveView",     fileId: "1sHIxX5ZUy-u1MRUxqOnvM9ngVd7ew5EU", label: "[ S12 ארכיון ]"      }
];

// ══════════════════════════════════════════════════════════════════
// [v2.5.0] מיפוי איקונים לגליון יומן_אירועים_רפואי
// אותם fileId כמו ניהול_מיילים — פונקציות גנריות לגליונות יעד
// ══════════════════════════════════════════════════════════════════

const MEDICAL_EVENTS_SHEET_NAME = "יומן_אירועים_רפואי";

const MEDICAL_EVENTS_ICON_MAP = [
   {
    col:    1,
    script: "runRefreshRowsIconEvents",
    fileId: "1tI6mulUbssLeMH06jNv4Xs6hE-g_6kry",  // refresh_tasks.png — זהה לאייקון "רענן משימות" בניהול_משימות
    label:  "[ רענן שורות ]",
    bg:     "#78909C",
    fg:     "#ffffff"
  },
  {
    col:    3,
    script: "runS10ViewIconEvents",
    fileId: "1YZcEifvHAsBtstAFdtVtqNTODpxuXCkM",  // זהה ל-runS10ViewIcon
    label:  "[ S10 שערי יומן ותור Claude ]",
    bg:     "#7E57C2",
    fg:     "#ffffff"
  },
  {
    col:    4,
    script: "runS14ViewIconEvents",
    fileId: "1hw2sA4t4H5-OR0k8crG7wuI5Pkh0-_3G",  // זהה לאייקון S11
    label:  "[ S14 חזרות בין מסמכים ]",
    bg:     "#43A047",
    fg:     "#ffffff"
  },
  {
    col:    6,
    script: "runS13ViewIconEvents",
    fileId: "1xu4pi1_ahjbbLxJEmaGvpb-eEf-lBwpH",  // data distrabution.png
    label:  "[ S13 פיצול ליעדים ]",
    bg:     "#00ACC1",
    fg:     "#ffffff"
  }
];

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #206 — מיפוי איקונים לגליון יומן_מצב_רפואי
// ══════════════════════════════════════════════════════════════════

const MEDICAL_STATUS_SHEET_NAME = "יומן_מצב_רפואי";

// מיפוי מערכות גוף SYS00-SYS14 → שם קריא (שכפול מקומי של S13_BODY_SYSTEMS,
// S13_ExtractMedical.gs — ללא תלות חוצה-קבצים חדשה)
// [הרחבה, Task #206] MEDICAL_STATUS_BODY_SYSTEMS ו-MEDICAL_STATUS_EVENT_TYPE_CODES
// (קבועים קשיחים) הוסרו — שני המיפויים מנוהלים כעת בגליון מיפוי_קודים
// (ראה CODE_MAP_SHEET_NAME למטה), נטענים דינמית ב-refreshMedicalStatusRows.
const MEDICAL_STATUS_EVENT_TYPE_DEFAULT_CODE = "A00"; // בדיקה (כללי) — ברירת מחדל כשאין התאמה בגליון

const MEDICAL_STATUS_ICON_MAP = [
  {
    col:    1,
    script: "runRefreshRowsIconMedicalStatus",
    fileId: "1tI6mulUbssLeMH06jNv4Xs6hE-g_6kry",  // refresh_tasks.png — זהה לרענן שורות ביומן_אירועים_רפואי
    label:  "[ רענן שורות ]",
    bg:     "#78909C",
    fg:     "#ffffff"
  },
  {
    col:    2,
    script: "showS16Sidebar",
    fileId: "1YZcEifvHAsBtstAFdtVtqNTODpxuXCkM",  // זהה ל-runS10ViewIconEvents
    label:  "[ S16 אימות ]",
    bg:     "#7E57C2",
    fg:     "#ffffff"
  },
  {
    col:    3,
    script: "runQAIconMedicalStatus",
    fileId: "1hw2sA4t4H5-OR0k8crG7wuI5Pkh0-_3G",  // זהה ל-S14 QA
    label:  "[ QA ]",
    bg:     "#43A047",
    fg:     "#ffffff"
  },
  {
    col:    4,
    script: "runInfographicAppIconEvents",   // [Task #260] היישום החדש (S17) — במקום החלון הישן
    fileId: "1rKJ2A25ZqKM0e_YeZ8K97kOpyNCV82sC",  // anatomy.png — הוחלף בהרחבת Task #206
    label:  "[ אינפוגרפיקה ]",
    bg:     "#00ACC1",
    fg:     "#ffffff"
  }
];

// ══════════════════════════════════════════════════════════════════
// [הרחבה, Task #206 | עודכן Task #215] גליון מיפוי_קודים — 6 בלוקי-עמודות
// קבועים זה לצד זה (task215a, ראה COLUMN_MAP.gs): איברים A-D, אירועים E-I,
// התמחות J-N, חומרה O-S, אבחנה T-X, וודאות Y-AC.
// אייקון "[ רענן ]" (runRefreshIconCodeMap) מאתר Event_Type חדשים
// ביומן_מצב_רפואי ומוסיף אותם לבלוק אירועים E-I בלבד (Raw_Value בעמודה H),
// עם Event_Code/Normalized_Value ריקים למילוי ידני.
// ══════════════════════════════════════════════════════════════════

const CODE_MAP_SHEET_NAME       = "מיפוי_קודים";
const CODE_MAP_TYPE_BODY_SYSTEM = "מערכת_גוף";
const CODE_MAP_TYPE_EVENT       = "קוד_אירוע";

const CODE_MAP_ICON_MAP = [
  {
    col:    1,
    script: "runRefreshIconCodeMap",
    fileId: "1tI6mulUbssLeMH06jNv4Xs6hE-g_6kry",  // refresh_tasks.png — זהה לשאר אייקוני הרענון
    label:  "[ רענן ]",
    bg:     "#78909C",
    fg:     "#ffffff"
  }
];

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #256 — גליון תרופות_קבועות: אייקוני העשרה (S15) ואימות.
// האייקונים מוצבים ע"י setupMedicationsIcons (בסוף הקובץ) — שורה 2,
// תוויות בשורה 3. runS15EnrichIcon כללי (S15 מזהה את התחום לפי הגליון
// הפעיל) — אותה תמונה תשמש בעתיד גם בבדיקות דם/גנטיות/הנחיות.
// ══════════════════════════════════════════════════════════════════

const MEDICATIONS_SHEET_NAME = "תרופות_קבועות";

const MEDICATIONS_ICON_MAP = [
  {
    col:    1,
    script: "runS15EnrichIcon",
    fileId: "1GitZgGy_JmlNyQIqBq5KyBS6ZEuZjsnj",  // catalog_enrich.png — אייקון העשרת קטלוג
    label:  "[ S15 העשרה ]",
    bg:     "#FFA000",
    fg:     "#ffffff"
  },
  {
    col:    2,
    script: "runS15ValidateIcon",
    fileId: "1YZcEifvHAsBtstAFdtVtqNTODpxuXCkM",  // verifyMedicalData.png — זהה ל-S16 אימות
    label:  "[ S16 אימות ]",
    bg:     "#7E57C2",
    fg:     "#ffffff"
  }
];

// ══════════════════════════════════════════════════════════════════
// צבעי שורה 3 לפי עמודה
// [v2.3.0] S11 QA הוזז מ-21 ל-17
// ══════════════════════════════════════════════════════════════════

const ROW3_COLORS = {
  1:  { bg: "#78909C", fg: "#ffffff" },
  2:  { bg: "#90A4AE", fg: "#ffffff" },
  3:  { bg: "#90A4AE", fg: "#ffffff" },
  4:  { bg: "#4CAF50", fg: "#ffffff" },
  5:  { bg: "#25D366", fg: "#ffffff" },
  6:  { bg: "#4CAF50", fg: "#ffffff" },
  10: { bg: "#FF9800", fg: "#ffffff" },
  11: { bg: "#FF9800", fg: "#ffffff" },
  13: { bg: "#7E57C2", fg: "#ffffff" },
  14: { bg: "#7E57C2", fg: "#ffffff" },
  15: { bg: "#7E57C2", fg: "#ffffff" },
  16: { bg: "#7E57C2", fg: "#ffffff" },
  17: { bg: "#29B6F6", fg: "#ffffff" },
  22: { bg: "#F44336", fg: "#ffffff" }
};

// ══════════════════════════════════════════════════════════════════
// VIEW_CONFIG — הגדרת מבטים
// [v2.3.0] qa.scrollToCol עודכן מ-21 ל-17
// ══════════════════════════════════════════════════════════════════

const VIEW_CONFIG = {

  expand: {
    label:       "הרחב — כל השורות",
    scrollToCol: 2,
    filter:      null
  },

  systemCheck: {
    label:       "בדיקת מערכת",
    scrollToCol: 2,
    filter:      null
  },

  accessCheck: {
    label:       "בדיקת הרשאות",
    scrollToCol: 2,
    filter:      null
  },

  gmail: {
    label:       "Gmail",
    scrollToCol: 3,
    filter:      { col: 3, type: "eq", value: "Gmail" }
  },

  whatsapp: {
    label:       "WhatsApp",
    scrollToCol: 2,
    filter:      { col: 3, type: "eq", value: "WhatsApp" }
  },

  drive: {
    label:       "Drive",
    scrollToCol: 4,
    filter:      { col: 3, type: "eq", value: "Drive_Manual" }
  },

  metadata: {
    label:       "S05 לוגו וקריאות",
    scrollToCol: 8,
    filter:      {
      col:     13,
      type:    "formula",
      formula: '=OR($M1="",$M1="ממתין להמרה ל-TXT")'
    }
  },

  convert: {
    label:       "S06 מתאם קלט",
    scrollToCol: 13,
    filter:      { col: 13, type: "eq", value: "ממתין להמרה ל-TXT" }
  },

  classify: {
    label:       "S07 זהות וסיווג",
    scrollToCol: 14,
    filter:      { col: 13, type: "eq", value: "הומר ל-TXT" }
  },

  s08: {
    label:       "S08 כפולים ותור Claude",
    scrollToCol: 15,
    filter:      {
      col:     13,
      type:    "formula",
      formula: '=OR(AND($M1="מחולץ",NOT(ISBLANK($X1))),NOT(ISBLANK($R1)))'
    }
  },

  s09: {
    label:       "S09 חילוץ ליומן",
    scrollToCol: 17,
    filter:      { col: 13, type: "eq", value: "מאושר" }
  },

  s10: {
    label:       "S10 שערי יומן ותור Claude",
    scrollToCol: 16,
    filter:      { col: 13, type: "eq", value: "חולץ לגליונות" }
  },

  qa: {
    label:       "S11 בקרת סטטוסים",
    scrollToCol: 17,
    filter:      null  // [v2.4.0] QA עובד על כל הגליון — אין פילטר שורות
  },

  archive: {
    label:       "S12 ארכיון",
    scrollToCol: 1,
    filter:      {
      col:     13,
      type:    "formula",
      formula: '=OR($M1="הופץ",$M1="הושלם")'
    }
  }
};

// ══════════════════════════════════════════════════════════════════
// switchView — מנוע המבטים המרכזי
// ══════════════════════════════════════════════════════════════════

function switchView(viewKey) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(VIEW_SHEET_NAME);

    if (!sheet) {
      SpreadsheetApp.getUi().alert("גיליון '" + VIEW_SHEET_NAME + "' לא נמצא.");
      return;
    }

    const config = VIEW_CONFIG[viewKey];
    if (!config) {
      SpreadsheetApp.getUi().alert("מבט לא מוכר: " + viewKey);
      return;
    }

    sheet.setFrozenRows(4);

    _removeActiveFilter(sheet);

    if (config.filter) {
      const lastRow     = Math.max(sheet.getLastRow(), 5);
      const filterRange = sheet.getRange(4, 1, lastRow - 3, VIEW_TOTAL_COLS);
      const filter      = filterRange.createFilter();
      const criteria    = viewEngine_buildCriteria(config.filter);
      if (criteria) {
        filter.setColumnFilterCriteria(config.filter.col, criteria);
      }
    }

    if (config.scrollToCol) {
      sheet.getRange(4, config.scrollToCol).activate();
    }

    Logger.log("[ViewEngine] מבט פעיל: " + config.label + " | עמודה: " + config.scrollToCol);

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-switchView: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה בהחלפת מבט: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// viewEngine_buildCriteria — בניית קריטריון פילטר
// ══════════════════════════════════════════════════════════════════

function viewEngine_buildCriteria(filterDef) {
  try {
    if (filterDef.type === "eq") {
      return SpreadsheetApp.newFilterCriteria().whenTextEqualTo(filterDef.value).build();
    }
    if (filterDef.type === "contains") {
      return SpreadsheetApp.newFilterCriteria().whenTextContains(filterDef.value).build();
    }
    if (filterDef.type === "notContains") {
      return SpreadsheetApp.newFilterCriteria().whenTextDoesNotContain(filterDef.value).build();
    }
    if (filterDef.type === "formula") {
      return SpreadsheetApp.newFilterCriteria().whenFormulaSatisfied(filterDef.formula).build();
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה בבניית קריטריון: " + e.toString());
  }
  return null;
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — _removeActiveFilter — helper מרוכז
// מבטל כל פילטר בסיסי פעיל בגליון, אם קיים. נקרא מ-switchView,
// _doExpand, וכל אייקוני הפעולה (ביטחון מלא — לא תלוי מיקום סמן).
// ══════════════════════════════════════════════════════════════════

function _removeActiveFilter(sheet) {
  const existingFilter = sheet.getFilter();
  if (existingFilter) {
    existingFilter.remove();
    SpreadsheetApp.flush();
  }
}

// ══════════════════════════════════════════════════════════════════
// _doExpand — ביטול מוחלט של כל הפילטרים + גלילה אמיתית לתחילת הגליון
// [v2.2.0] flush() אחרי remove() — reset מוחלט בכל מצב
// [v2.8.1] Task 128 — תוקן באג שהתגלה באימות חי: activate() על A1
// לבדו לא גורר גלילה חזותית, כי A1 יושב בשורות הקפואות (1-4) שתמיד
// גלויות — Sheets לא "מזיז" את חלון התצוגה לתא שכבר גלוי. הפתרון:
// מפעילים activate() קודם על שורת הנתונים הראשונה (5, לא קפואה) —
// זה כן מכריח גלילה של אזור הנתונים לראש הגליון — ורק אז חוזרים ל-A1,
// כדי שהתא הפעיל הסופי יישאר A1 (התנהגות "קונטרול הום" מלאה: גם
// גלילה אמיתית וגם מיקום סמן ב-A1).
// ══════════════════════════════════════════════════════════════════

function _doExpand() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(VIEW_SHEET_NAME);

    _removeActiveFilter(sheet);

    const firstDataRow = SHEET_CONFIG[VIEW_SHEET_NAME].FIRST_DATA_ROW;
    sheet.getRange(firstDataRow, 1).activate();
    SpreadsheetApp.flush();
    sheet.getRange(1, 1).activate();

    Logger.log("[ViewEngine] _doExpand — reset מוחלט + גלילה אמיתית לתחילת הגליון");

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-_doExpand: " + e.toString());
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runExpandView — דיספצ'ר רב-תכליתי
// עמודת הסמן בזמן הלחיצה קובעת את הפעולה:
//   עמודה ∈ COLUMN_TO_VIEWKEY → switchView(viewKey) (הפעלת מבט/פילטר)
//   כל עמודה אחרת (כולל A)    → _doExpand() (ביטול מלא)
// ══════════════════════════════════════════════════════════════════

function runExpandView() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(VIEW_SHEET_NAME);

    if (!sheet) {
      SpreadsheetApp.getUi().alert("גיליון '" + VIEW_SHEET_NAME + "' לא נמצא.");
      return;
    }

    const activeCol   = sheet.getActiveCell().getColumn();
    const originalRow = sheet.getActiveCell().getRow();
    const viewKey     = COLUMN_TO_VIEWKEY[activeCol];

    if (viewKey) {
      switchView(viewKey);
      _restoreActiveRowAfterSwitch(sheet, originalRow);
      Logger.log("[ViewEngine] runExpandView — עמודה " + activeCol + " → מבט: " + viewKey);
    } else {
      _doExpand();
      Logger.log("[ViewEngine] runExpandView — עמודה " + activeCol + " ללא מבט ממופה → הרחב רגיל");
    }

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runExpandView: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runSystemCheckIcon — עמודה B — S01
// switchView הוסרה — _removeActiveFilter תמיד, ללא תלות בסמן
// ══════════════════════════════════════════════════════════════════

function runSystemCheckIcon() {
  // [Task #241] ניקוי סינון רק כשמופעל מ-ניהול_מיילים — כמו S02 (runAccessCheckIcon)
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getActiveSheet().getName() === VIEW_SHEET_NAME) {
    _removeActiveFilter(ss.getSheetByName(VIEW_SHEET_NAME));
  }
  checkSystemMorning();
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runAccessCheckIcon — עמודה C — S02
// switchView הוסרה — _removeActiveFilter תמיד, ללא תלות בסמן
// [Task #255] S02 — "בדיקת הרשאות גוגל". האייקון כללי — מוצב בכמה גליונות
// (setupGoogleAccessIcons); ניקוי סינון רק כשמופעל מ-ניהול_מיילים.
// requireAllScopes ראשונה, לפני כל גישה לגליון: חסרה הרשאה — ההרצה נעצרת
// ו-Google מציגה מסך הסכמה אחד; הכול מאושר — חלון הבדיקה (Auth_Check.gs).
// אסור לעטוף ב-try/catch — הלכידה מונעת את מסך ההסכמה.
// ══════════════════════════════════════════════════════════════════

function runAccessCheckIcon() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getActiveSheet().getName() === VIEW_SHEET_NAME) {
    _removeActiveFilter(ss.getSheetByName(VIEW_SHEET_NAME));
  }

  showGoogleAccessDialog();
}

// [Task #255] הצבת אייקון S02 ותווית בגליונות המרכזיים. בטוחה להרצה חוזרת:
// גליון שכבר יש בו אייקון S02 — רק התווית מתעדכנת. הרצה מהעורך; דוח ביומן.
// שים לב: setupIcons / setupMedicalEventsIcons / setupMedicalStatusIcons ודומותיהן
// מוחקות את כל האייקונים בגליון שלהן — אחריהן יש להריץ שוב את הפונקציה הזו.
const S02_ICON_SCRIPT = "runAccessCheckIcon";
const S02_ICON_LABEL  = "[ S02 הרשאות גוגל ]";
const S02_ICON_ROW    = 2;
const S02_ICON_TARGETS = [
  { sheet: "ניהול_מיילים",            col: 3 },   // C
  { sheet: "יומן_אירועים_רפואי",       col: 7 },   // G
  { sheet: "יומן_מצב_רפואי",           col: 5 },   // E
  { sheet: "בדיקות_דם",                col: 3 },   // C
  { sheet: "תרופות_קבועות",            col: 3 },   // C
  { sheet: "בדיקות_גנטיות",            col: 3 },   // C
  { sheet: "הנחיות_רפואיות_ומשימות",   col: 3 }    // C
];

function setupGoogleAccessIcons() {
  // [Task #290] הופנתה לתוכנית האחת — S02 מוצב בכל הגליונות המנוהלים (אחרון, החלטה 9).
  // ההרצה ממשיכה מהגליון שנעצר בו אם עברו 4 דקות — יש להריץ שוב עד "הסתיים".
  setupSheetStructureAll();
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runGmailIcon — עמודה C — S03 Gmail
// switchView הוסרה — _removeActiveFilter תמיד, ללא תלות בסמן.
// הפעלת פילטר gmail עצמו עברה ל"רענן תצוגה" (עמודה C + COLUMN_TO_VIEWKEY)
// ══════════════════════════════════════════════════════════════════

function runGmailIcon() {
  const ui      = SpreadsheetApp.getUi();
  const sheet   = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
  _removeActiveFilter(sheet);
  const confirm = ui.alert(
    "S03 — סריקת Gmail",
    "האם להריץ סריקת Gmail ומשיכת מיילים חדשים?",
    ui.ButtonSet.YES_NO
  );
  if (confirm === ui.Button.YES) {
    runEmailIngestion();
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runWhatsAppIcon — עמודה B — S03 WhatsApp
// [Task #196] קליטת קבצים חדשים מתיקיית ווטסאפ בדרייב (syncWhatsAppFiles, S04_DriveSync.gs).
// הפעלת פילטר whatsapp — ב"רענן תצוגה" (עמודה B + COLUMN_TO_VIEWKEY)
// ══════════════════════════════════════════════════════════════════

function runWhatsAppIcon() {
  const ui      = SpreadsheetApp.getUi();
  const sheet   = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
  _removeActiveFilter(sheet);
  const confirm = ui.alert(
    "S03 — קליטה מווטסאפ",
    "האם לסרוק את תיקיית ווטסאפ בדרייב ולקלוט קבצים חדשים?",
    ui.ButtonSet.YES_NO
  );
  if (confirm === ui.Button.YES) {
    syncWhatsAppFiles();
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runDriveIcon — עמודה D — S04 Drive
// switchView הוסרה — _removeActiveFilter תמיד, ללא תלות בסמן.
// הפעלת פילטר drive עצמו עברה ל"רענן תצוגה" (עמודה D + COLUMN_TO_VIEWKEY)
// ══════════════════════════════════════════════════════════════════

function runDriveIcon() {
  const ui      = SpreadsheetApp.getUi();
  const sheet   = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
  _removeActiveFilter(sheet);
  const confirm = ui.alert(
    "S04 — סריקת Drive",
    "האם להריץ סריקת Drive וסנכרון קבצים חדשים?",
    ui.ButtonSet.YES_NO
  );
  if (confirm === ui.Button.YES) {
    syncDriveFiles();
  }
}


// ══════════════════════════════════════════════════════════════════
// [Task 83] שחזור השורה הפעילה המקורית אחרי switchView
// switchView מפעילה activate() על שורה 4 (לצורך גלילה לעמודה) —
// זה דורס את activeRow שהמשתמש עמד עליו. הפונקציה משחזרת אותו.
// [v2.8.0] נשארת רלוונטית אך ורק דרך runExpandView — המקום היחיד
// שעדיין קורא switchView (עבור העמודות שב-COLUMN_TO_VIEWKEY).
// [Task #196] אם הסמן עמד בכותרת, או שהסינון הסתיר את השורה שלו — עוברים לשורה המוצגת הראשונה.
// בלי זה חלון התצוגה נשאר בתחתית הגליון, והסינון נראה ריק למרות שיש שורות.
// ══════════════════════════════════════════════════════════════════

function _restoreActiveRowAfterSwitch(sheet, originalRow) {
  const firstRow = SHEET_CONFIG[VIEW_SHEET_NAME].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  const col      = sheet.getActiveCell().getColumn();
  SpreadsheetApp.flush();

  if (originalRow >= firstRow && originalRow <= lastRow && !sheet.isRowHiddenByFilter(originalRow)) {
    sheet.getRange(originalRow, col).activate();
    return;
  }

  for (let row = firstRow; row <= lastRow; row++) {
    if (!sheet.isRowHiddenByFilter(row)) {
      sheet.getRange(row, col).activate();
      return;
    }
  }

  SpreadsheetApp.getActiveSpreadsheet().toast("אין כרגע שורות שמתאימות למבט הזה.", "רענן תצוגה");
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runS05Icon — עמודה E — S05 לוגו וקריאות
// switchView הוסרה — _removeActiveFilter תמיד, ללא תלות בסמן.
// הפעלת פילטר metadata עצמו עברה ל"רענן תצוגה" (עמודה E + COLUMN_TO_VIEWKEY)
// ══════════════════════════════════════════════════════════════════

function runS05Icon() {
  try {
    const ui      = SpreadsheetApp.getUi();
    const sheet   = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
    _removeActiveFilter(sheet);
    const confirm = ui.alert(
      "S05 — לוגו וקריאות",
      "הפעולה בודקת את כל השורות החדשות בגיליון:\nסוג הקובץ, לוגו, קריאוּת וכפול מדויק.\n\nהאם להמשיך?",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof extractMetaData === "function") {
        SpreadsheetApp.getActiveSpreadsheet().toast("מריץ S05 — לוגו וקריאות...", "MedicalPilot", 3);
        extractMetaData();
      } else {
        ui.alert("שגיאה", "הפונקציה extractMetaData לא נמצאה ב-S05_MetaExtract.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS05Icon: " + e.toString());
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runS06Icon — עמודה M — S06 מתאם קלט
// switchView + originalRow/_restoreActiveRowAfterSwitch (Task 83) הוסרו —
// אין יותר switchView כאן שדורס activeRow. _removeActiveFilter תמיד.
// הפעלת פילטר convert עצמו עברה ל"רענן תצוגה" (עמודה M + COLUMN_TO_VIEWKEY)
// ══════════════════════════════════════════════════════════════════

function runS06Icon() {
  try {
    const ui     = SpreadsheetApp.getUi();
    const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
    _removeActiveFilter(sheet);
    const choice = ui.alert(
      "S06 — מתאם קלט",
      "בחר מצב הרצה:\n\n" +
      "כן  — הרץ על השורה הנוכחית בלבד\n" +
      "לא  — הרץ אצווה על כל הגיליון\n" +
      "ביטול — חזור",
      ui.ButtonSet.YES_NO_CANCEL
    );
    if (choice === ui.Button.YES) {
      if (typeof run_MedicalPilot_V2_6_2 === "function") {
        run_MedicalPilot_V2_6_2();
      } else {
        ui.alert("שגיאה", "הפונקציה run_MedicalPilot_V2_6_2 לא נמצאה ב-S06_ConvertTXT.", ui.ButtonSet.OK);
      }
    } else if (choice === ui.Button.NO) {
      if (typeof nightlyConvertBatch === "function") {
        SpreadsheetApp.getActiveSpreadsheet().toast("מריץ S06 — אצווה מלאה...", "MedicalPilot", 3);
        nightlyConvertBatch();
      } else {
        ui.alert("שגיאה", "הפונקציה nightlyConvertBatch לא נמצאה ב-S06_ConvertTXT.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS06Icon: " + e.toString());
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runS07Icon — עמודה N — S07 זהות וסיווג
// switchView + originalRow/_restoreActiveRowAfterSwitch (Task 83) הוסרו —
// אין יותר switchView כאן שדורס activeRow. _removeActiveFilter תמיד.
// הפעלת פילטר classify עצמו עברה ל"רענן תצוגה" (עמודה N + COLUMN_TO_VIEWKEY)
// ══════════════════════════════════════════════════════════════════

function runS07Icon() {
  try {
    const ui     = SpreadsheetApp.getUi();
    const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
    _removeActiveFilter(sheet);
    const choice = ui.alert(
      "S07 — זהות וסיווג",
      "בחר מצב הרצה:\n\n" +
      "כן  — הרץ על השורה הנוכחית בלבד\n" +
      "לא  — הרץ אצווה על כל הגיליון\n" +
      "ביטול — חזור",
      ui.ButtonSet.YES_NO_CANCEL
    );
    if (choice === ui.Button.YES) {
      if (typeof run_S07_ActiveRow === "function") {
        run_S07_ActiveRow();
      } else {
        ui.alert("שגיאה", "הפונקציה run_S07_ActiveRow לא נמצאה ב-S07_Classify.", ui.ButtonSet.OK);
      }
    } else if (choice === ui.Button.NO) {
      if (typeof _processS07Batch === "function") {
        const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ניהול_מיילים");
        SpreadsheetApp.getActiveSpreadsheet().toast("מריץ S07 — אצווה מלאה...", "MedicalPilot", 3);
        _processS07Batch(sheet, 3);
      } else {
        ui.alert("שגיאה", "הפונקציה _processS07Batch לא נמצאה ב-S07_Classify.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS07Icon: " + e.toString());
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runS08ViewIcon — עמודה O — S08 אימות ידני
// switchView + originalRow/_restoreActiveRowAfterSwitch (Task 83) הוסרו —
// אין יותר switchView כאן שדורס activeRow. _removeActiveFilter תמיד —
// פתרון ישיר לחשד השורש של Task 123 ("לא נמצאו נתוני שורה" תחת פילטר ישן).
// הפעלת פילטר s08 עצמו עברה ל"רענן תצוגה" (עמודה O + COLUMN_TO_VIEWKEY)
// ══════════════════════════════════════════════════════════════════

function runS08ViewIcon() {
  try {
    const ui     = SpreadsheetApp.getUi();
    const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
    _removeActiveFilter(sheet);
    // [Task #293 — שלב ד] "לא" = אצוות שער הכפולים (מ4); "כן" = כמו קודם, ובשורה חדשה "עבר סיווג" — השער עליה
    const choice = ui.alert(
      "S08 — כפולים ותור Claude",
      "בוטל כל פילטר פעיל בגיליון.\n\n" +
      "כן  — השורה הנוכחית: חלון האימות (בשורה חדשה במצב \"עבר סיווג\" — בדיקת כפולים)\n" +
      "לא  — בדיקת כפולים לכל השורות החדשות במצב \"עבר סיווג\"\n" +
      "ביטול — חזור",
      ui.ButtonSet.YES_NO_CANCEL
    );
    if (choice === ui.Button.YES) {
      if (typeof showMainSidebar === "function") {
        showMainSidebar();
      } else {
        ui.alert("שגיאה", "הפונקציה showMainSidebar לא נמצאה.", ui.ButtonSet.OK);
      }
    } else if (choice === ui.Button.NO) {
      if (typeof _s08_gateBatch === "function") {
        SpreadsheetApp.getActiveSpreadsheet().toast("בודק כפולים...", "S08 — שער כפולים", 3);
        _s08_gateBatch();
      } else {
        ui.alert("שגיאה", "הפונקציה _s08_gateBatch לא נמצאה.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS08ViewIcon: " + e.toString());
    // [v2.8.3] Task 147 — הצגת השגיאה בפועל למשתמש, במקום כישלון שקט.
    // עטוף ב-try/catch נפרד: אם השגיאה המקורית היא כשל הרשאה על ה-UI
    // עצמו, גם הקריאה הזו עלולה להיכשל — לא רוצים שגיאה לא-מטופלת.
    try {
      SpreadsheetApp.getUi().alert(
        "⚠️ שגיאה באייקון S08",
        "אירעה שגיאה: " + e.message + "\n\nאם זו שגיאת הרשאה — לחץ על אייקון S02 (בדיקת הרשאות גוגל) ובחר \"בחירת הכול\" במסך של Google, ונסה שוב.",
        SpreadsheetApp.getUi().ButtonSet.OK
      );
    } catch (e2) {
      Logger.log("[ViewEngine] גם הצגת שגיאת runS08ViewIcon נכשלה: " + e2.toString());
    }
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runS09ViewIcon — עמודה Q — S09 חילוץ אירועים
// switchView + originalRow/_restoreActiveRowAfterSwitch (Task 84-fix) הוסרו —
// אין יותר switchView כאן שדורס activeRow. _removeActiveFilter תמיד.
// הפעלת פילטר s09 עצמו עברה ל"רענן תצוגה" (עמודה Q + COLUMN_TO_VIEWKEY)
// ══════════════════════════════════════════════════════════════════

function runS09ViewIcon() {
  try {
    const ui    = SpreadsheetApp.getUi();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
    _removeActiveFilter(sheet);
    const confirm = ui.alert(
      "S09 — חילוץ ליומן",
      "בוטל כל פילטר פעיל בגיליון.\n" + _sheetAction_scopeText(sheet, "כל המסמכים במצב \"מאושר\"") + "\n\nהאם להריץ חילוץ עכשיו?",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof runS09 === "function") {
        runS09();
      } else {
        ui.alert("שגיאה", "הפונקציה runS09 לא נמצאה.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS09ViewIcon: " + e.toString());
    // [v2.8.3] Task 147 — הצגת השגיאה בפועל למשתמש, במקום כישלון שקט.
    // עטוף ב-try/catch נפרד: אם השגיאה המקורית היא כשל הרשאה על ה-UI
    // עצמו, גם הקריאה הזו עלולה להיכשל — לא רוצים שגיאה לא-מטופלת.
    try {
      SpreadsheetApp.getUi().alert(
        "⚠️ שגיאה באייקון S09",
        "אירעה שגיאה: " + e.message + "\n\nאם זו שגיאת הרשאה — לחץ על אייקון S02 (בדיקת הרשאות גוגל) ובחר \"בחירת הכול\" במסך של Google, ונסה שוב.",
        SpreadsheetApp.getUi().ButtonSet.OK
      );
    } catch (e2) {
      Logger.log("[ViewEngine] גם הצגת שגיאת runS09ViewIcon נכשלה: " + e2.toString());
    }
  }
}

// ══════════════════════════════════════════════════════════════════
// runS10ViewIcon — עמודה P — S10 שערי יומן ותור Claude (ניהול_מיילים)
// [v2.7.0] הוסר מ-ICON_MAP — לא מחובר יותר לאייקון בגליון. נשארה
// פונקציונלית כקוד מת ליתר ביטחון.
// ══════════════════════════════════════════════════════════════════

function runS10ViewIcon() {
  try {
    const ui      = SpreadsheetApp.getUi();
    switchView("s10");
    const confirm = ui.alert(
      "S10 — שערי יומן ותור Claude",
      "עברת למבט אימות אירועים.\nהאם לפתוח את מסך האימות?",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof showS10Sidebar === "function") {
        showS10Sidebar();
      } else {
        ui.alert("שגיאה", "הפונקציה showS10Sidebar לא נמצאה.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS10ViewIcon: " + e.toString());
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.0] Task 128 — runQAView — S11 בקרת סטטוסים
// [v2.3.0] הוזז מעמודה U(21) לעמודה Q(17)
// [v2.4.0] QA לא מפעיל פילטר שורות — עובד על כל הגליון
// [v2.8.0] נוסף _removeActiveFilter — ליתר ביטחון, עקבי עם שאר 11
// אייקוני הפעולה, אף כי QA ממילא לא בנה פילטר בעצמו
// ══════════════════════════════════════════════════════════════════

function runQAView() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(VIEW_SHEET_NAME);
  _removeActiveFilter(sheet);
  if (sheet) sheet.getRange(4, 17).activate();
  if (typeof runQAViewMain === "function") {
    runQAViewMain();
  } else {
    SpreadsheetApp.getUi().alert("שגיאה", "הפונקציה runQAViewMain לא נמצאה ב-S11_QArun.", SpreadsheetApp.getUi().ButtonSet.OK);
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.9.1] Task 198 — runArchiveView — עמודה V — S12 ארכיון אמיתי
// שדרוג מ"מבט מסונן בלבד" (v2.8.0) לארכוב אמיתי: מעביר את השורה הפעילה
// (אם זכאית — Pipeline_Status="חולץ ליומן אירועים") לטאב
// ניהול_מיילים_ארכיון, ומעביר (moveTo, לא Copy) את קבצי המקור+TXT
// לתיקיית Drive "ארכיון". פועל על שורה בודדת (סמן), עם דיאלוג אישור —
// אותו קונספט כמו שאר האייקונים בפרויקט. אינו נוגע יותר בפילטר תצוגה —
// זה הוחלף לגמרי בהעברה פיזית לטאב נפרד.
// ══════════════════════════════════════════════════════════════════

// [Task #200] מתג חסימה לארכוב (S12) — false = חסום. האייקון בעמודה V ופריט
// התפריט "ארכוב מסמכים (S12)" מציגים הודעה בלבד, בלי לגעת בשורה או בקבצים.
const S12_ARCHIVE_ENABLED = false;

function runArchiveView() {
  try {
    const ui    = SpreadsheetApp.getUi();

    // [Task #200] חסימה זמנית — הארכוב מוחק שורה ומעביר קבצים בדרייב, וטרם נבדק
    // מקצה לקצה. להפעלה: לשנות את S12_ARCHIVE_ENABLED ל-true (מעל הפונקציה).
    if (!S12_ARCHIVE_ENABLED) {
      ui.alert(
        "S12 — ארכוב",
        "הארכוב חסום זמנית (Task #200) — לא בוצע שום שינוי.\n" +
        "הפעולה מוחקת שורה ומעבירה קבצים בדרייב, וטרם נבדקה מקצה לקצה.",
        ui.ButtonSet.OK
      );
      return;
    }

    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(VIEW_SHEET_NAME);
    const row   = sheet.getActiveCell().getRow();

    if (row < SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW) {
      ui.alert("יש לבחור שורת נתונים תחילה.");
      return;
    }

    const pipelineStatus = (sheet.getRange(row, 13).getValue() || "").toString().trim(); // Pipeline_Status
    if (pipelineStatus !== "חולץ ליומן אירועים" && pipelineStatus !== "חולץ ליומן אירועים רפואי") {
      ui.alert(
        "S12 — ארכוב",
        "השורה לא זכאית לארכוב.\nPipeline_Status נוכחי: \"" + (pipelineStatus || "(ריק)") + "\"\nנדרש: \"חולץ ליומן אירועים רפואי\".",
        ui.ButtonSet.OK
      );
      return;
    }

    const fileId  = (sheet.getRange(row, 1).getValue() || "").toString().trim();
    const confirm = ui.alert(
      "S12 — ארכוב",
      "לארכב את שורה " + row + " (File_ID: " + fileId + ")?\n" +
      "הקבצים יועברו לתיקיית \"ארכיון\" ב-Drive, השורה תועבר לטאב ניהול_מיילים_ארכיון.",
      ui.ButtonSet.YES_NO
    );
    if (confirm !== ui.Button.YES) return;

    const result = _s12_archiveRow(sheet, row);
    if (result.success) {
      ui.alert("S12 — הושלם", result.msg, ui.ButtonSet.OK);
    } else {
      ui.alert("שגיאה", result.msg, ui.ButtonSet.OK);
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runArchiveView: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task 198] _s12_archiveRow — לוגיקת הארכוב עצמה. סדר בטוח: (1) הזזת
// קבצים ב-Drive (הפיך — הקבצים ממשיכים להתקיים, רק במיקום אחר), (2)
// כתיבת השורה לטאב הארכיון, (3) אימות קריאה-חוזרת, (4) רק אז מחיקת
// השורה המקורית. לפי לקח Task 123 — הסרת פילטר פעיל לפני שינוי מבני.
// ══════════════════════════════════════════════════════════════════

function _s12_archiveRow(sheet, row) {
  try {
    const ss = sheet.getParent();

    const existingFilter = sheet.getFilter();
    if (existingFilter) {
      existingFilter.remove();
      SpreadsheetApp.flush();
    }

    const rowValues = sheet.getRange(row, 1, 1, 27).getValues()[0];

    const folders       = DriveApp.getFoldersByName("ארכיון");
    const archiveFolder = folders.hasNext() ? folders.next() : DriveApp.createFolder("ארכיון");

    const moveSource = _s12_moveFileByUrl(rowValues[22], archiveFolder); // col 23 — Source_URL
    if (!moveSource.success) {
      return { success: false, msg: "❌ ארכוב בוטל: " + moveSource.msg };
    }
    const moveTxt = _s12_moveFileByUrl(rowValues[23], archiveFolder); // col 24 — TXT_URL
    if (!moveTxt.success) {
      return { success: false, msg: "❌ ארכוב בוטל: " + moveTxt.msg };
    }

    const archiveSheetName = "ניהול_מיילים_ארכיון";
    const archiveSheet     = ss.getSheetByName(archiveSheetName);
    if (!archiveSheet) {
      return { success: false, msg: "❌ ארכוב בוטל: טאב \"" + archiveSheetName + "\" לא קיים. יש להריץ קודם את task198_createArchiveSheetNoUI (QA_Tests.gs)." };
    }

    const archiveFirstRow  = SHEET_CONFIG[archiveSheetName].FIRST_DATA_ROW;
    const archiveLastRow   = archiveSheet.getLastRow();
    const targetArchiveRow = Math.max(archiveLastRow + 1, archiveFirstRow);
    archiveSheet.getRange(targetArchiveRow, 1, 1, 27).setValues([rowValues]);
    SpreadsheetApp.flush();

    const verifyFileId = (archiveSheet.getRange(targetArchiveRow, 1).getValue() || "").toString().trim();
    if (verifyFileId !== (rowValues[0] || "").toString().trim()) {
      return { success: false, msg: "❌ ארכוב בוטל: אימות הכתיבה לטאב הארכיון נכשל (File_ID לא תואם)." };
    }

    sheet.deleteRow(row);

    if (typeof s08_fixReferencesAfterDelete === "function") {
      s08_fixReferencesAfterDelete();
    }
    SpreadsheetApp.flush();

    return {
      success: true,
      msg: "✅ שורה אורכבה בהצלחה.\nFile_ID: " + rowValues[0] + "\nיעד: " + archiveSheetName + " (שורה " + targetArchiveRow + ")\nקבצים הועברו לתיקיית \"ארכיון\"."
    };
  } catch (e) {
    Logger.log("[S12] שגיאת _s12_archiveRow: " + e.message);
    return { success: false, msg: "❌ שגיאה בארכוב: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task 198] _s12_moveFileByUrl — מעביר קובץ בודד לתיקיית יעד לפי
// כתובת URL (אותו דפוס חילוץ ID כמו _s08_trashDriveFile הקיים).
// URL ריק = אין קובץ להעביר, לא נחשב כישלון.
// ══════════════════════════════════════════════════════════════════

function _s12_moveFileByUrl(url, targetFolder) {
  try {
    if (!url) return { success: true, msg: "" };
    let id = null;
    if (url.includes("/d/")) id = url.split("/d/")[1].split("/")[0];
    if (url.includes("id=")) id = url.split("id=")[1].split("&")[0];
    if (!id) return { success: false, msg: "כתובת קובץ לא תקינה: " + url };
    DriveApp.getFileById(id).moveTo(targetFolder);
    return { success: true, msg: "" };
  } catch (e) {
    Logger.log("[S12] לא ניתן להעביר קובץ: " + e.message);
    return { success: false, msg: e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// runStatusCheck — [v2.3.0] צביעת שורות שגויות באדום
// שורה שגויה = Error_Code (S=19) מלא
// שורה תקינה = Error_Code ריק
// ══════════════════════════════════════════════════════════════════

function runStatusCheck() {
  try {
    const ss      = SpreadsheetApp.getActiveSpreadsheet();
    const sheet   = ss.getSheetByName(VIEW_SHEET_NAME);
    const lastRow = sheet.getLastRow();

    if (lastRow < 5) {
      SpreadsheetApp.getUi().alert("אין שורות נתונים לבדיקה.");
      return;
    }

    const ERROR_COL   = 19;        // S = Error_Code
    const COLOR_ERROR = "#FFCDD2"; // אדום בהיר
    const COLOR_OK    = "#E3F2FD"; // תכלת בהיר (ברירת מחדל גליון)
    const COLOR_EMPTY = "#ffffff"; // לבן — שורה ריקה

    let countError = 0;
    let countOk    = 0;

    for (var row = 5; row <= lastRow; row++) {
      const fileId    = sheet.getRange(row, 1).getValue();
      const errorCode = sheet.getRange(row, ERROR_COL).getValue();
      const rowRange  = sheet.getRange(row, 1, 1, VIEW_TOTAL_COLS);

      if (!fileId) {
        rowRange.setBackground(COLOR_EMPTY);
        continue;
      }

      if (errorCode && String(errorCode).trim() !== "") {
        rowRange.setBackground(COLOR_ERROR);
        countError++;
      } else {
        rowRange.setBackground(COLOR_OK);
        countOk++;
      }
    }

    SpreadsheetApp.flush();
    SpreadsheetApp.getActiveSpreadsheet().toast(
      "✅ תקינות: " + countOk + " | ❌ שגויות: " + countError,
      "MedicalPilot — Status Check", 5
    );
    Logger.log("[ViewEngine] runStatusCheck — תקינות: " + countOk + " | שגויות: " + countError);

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runStatusCheck: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה ב-runStatusCheck: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// setupIcons — הכנה חד פעמית של כל 13 האיקונים
// להרצה ידנית בלבד
// ══════════════════════════════════════════════════════════════════

function setupIcons() {
  // [Task #290] הופנתה לתוכנית האחת (setupSheetStructure, סוף הקובץ) — לא מוחקת עוד את כל התמונות בגליון
  setupSheetStructure(VIEW_SHEET_NAME);
}

// ══════════════════════════════════════════════════════════════════
// cleanAndResetIcons — מחיקה מוחלטת + setupIcons מחדש
// ══════════════════════════════════════════════════════════════════

function cleanAndResetIcons() {
  // [Task #290] הופנתה לתוכנית האחת (setupSheetStructure, סוף הקובץ) — לא מוחקת עוד את כל התמונות בגליון
  setupSheetStructure(VIEW_SHEET_NAME);
}

// ══════════════════════════════════════════════════════════════════
// debugIcons — אבחון מצב האיקונים
// ══════════════════════════════════════════════════════════════════

function debugIcons() {
  try {
    const ss     = SpreadsheetApp.getActiveSpreadsheet();
    const sheet  = ss.getSheetByName(VIEW_SHEET_NAME);
    const images = sheet.getImages();

    Logger.log("[ViewEngine] debugIcons — סה\"כ איקונים: " + images.length);

    images.forEach(function(img) {
      const cell = img.getAnchorCell();
      Logger.log(
        "[ViewEngine] " + img.getAltTextTitle() +
        " | שורה: "    + cell.getRow() +
        " | עמודה: "   + cell.getColumn() +
        " | offsetX: " + img.getAnchorCellXOffset()
      );
    });

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-debugIcons: " + e.toString());
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.5.0] runExpandViewEvents — עמודה A בגליונות יעד
// ביטול פילטר על הגליון הפעיל (לא ניהול_מיילים)
// ══════════════════════════════════════════════════════════════════

function runExpandViewEvents() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getActiveSheet();

    const existingFilter = sheet.getFilter();
    if (existingFilter) {
      existingFilter.remove();
      SpreadsheetApp.flush();
    }

    sheet.getRange(1, 1).activate();
    Logger.log("[ViewEngine] runExpandViewEvents — reset על: " + sheet.getName());

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runExpandViewEvents: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.5.0] runS10ViewIconEvents — עמודה C בגליונות יעד
// S10 אימות אירועים — ללא switchView (לא קשור לניהול_מיילים)
// ══════════════════════════════════════════════════════════════════

function runS10ViewIconEvents() {
  try {
    const ui      = SpreadsheetApp.getUi();
    const sheet   = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const confirm = ui.alert(
      "S10 — שערי יומן ותור Claude",
      "גליון: " + sheet.getName() + "\n" +
      "האם לפתוח את מסך האימות?",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof showS10Sidebar === "function") {
        showS10Sidebar();
      } else {
        ui.alert("שגיאה", "הפונקציה showS10Sidebar לא נמצאה.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS10ViewIconEvents: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [v2.8.6] runS13ViewIconEvents — עמודה F ביומן_אירועים_רפואי
// חילוץ עמוק לגליונות היעד לפי Routing_Category — S13 טרם מומש (Task #188)
// ══════════════════════════════════════════════════════════════════

function runS13ViewIconEvents() {
  try {
    const ui      = SpreadsheetApp.getUi();
    const sheet   = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const confirm = ui.alert(
      "S13 — פיצול ליעדים",
      "גליון: " + sheet.getName() + "\n" +
      _sheetAction_scopeText(sheet, "כל המסמכים שממתינים ביומן") + "\n\n" +
      "כן — להריץ | לא — לבטל",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof runS13 === "function") {
        runS13();
      } else {
        ui.alert("שירות S13 טרם מומש (Task #188).");
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS13ViewIconEvents: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════════
// [v2.8.7] runS14ViewIconEvents — עמודה D ביומן_אירועים_רפואי
// בדיקת כפילויות (Task #187) — ניקוד + Union-Find, קורא runS14()
// מ-S14_QArun.gs. לא מוחק שורות, רק מסמן (J/K).
// ══════════════════════════════════════════════════════════════════

function runS14ViewIconEvents() {
  try {
    const ui      = SpreadsheetApp.getUi();
    const sheet   = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const confirm = ui.alert(
      "S14 — חזרות בין מסמכים",
      "גליון: " + sheet.getName() + "\n" +
      "האם לסרוק את כל השורות ולסמן כפילויות (Event_Date/Medical_System/Issuer/Routing_Category/Summary)?",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof runS14 === "function") {
        const result = runS14();
        if (result.error) {
          ui.alert("שגיאה", result.error, ui.ButtonSet.OK);
        } else {
          ui.alert(
            "S14 — הושלם",
            "נסרקו: " + result.scanned + " שורות\n" +
            "קבוצות כפילות: " + result.groups + "\n" +
            "סומנו/עודכנו: " + result.flagged + "\n" +
            "נוקו (כבר לא כפולות): " + result.cleared,
            ui.ButtonSet.OK
          );
        }
      } else {
        ui.alert("שירות S14 טרם מומש.");
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS14ViewIconEvents: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] refreshMedicalEventsRows — לוגיקת רענון שורות ביומן_אירועים_רפואי
// (1) מיון הגליון: Routing_Category(F) → Medical_System(C) → Event_Date(A)
// (2) בניית Map חד-פעמי וטרי של ניהול_מיילים: File_ID(A) → מספר שורה
// (3) לכל שורה — חיפוש S_Row (עמודה G) לפי File_ID (עמודה L=12) מול ה-Map
// ללא cache — סריקה מלאה טרייה בכל הרצה, לפי בקשה מפורשת.
// ══════════════════════════════════════════════════════════════════

function refreshMedicalEventsRows() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MEDICAL_EVENTS_SHEET_NAME);
    if (!sheet) {
      return { error: "גליון '" + MEDICAL_EVENTS_SHEET_NAME + "' לא נמצא." };
    }

    const emailSheet = ss.getSheetByName(VIEW_SHEET_NAME);
    if (!emailSheet) {
      return { error: "גליון '" + VIEW_SHEET_NAME + "' לא נמצא." };
    }

    const firstDataRow = SHEET_CONFIG[MEDICAL_EVENTS_SHEET_NAME].FIRST_DATA_ROW;
    const lastRow       = sheet.getLastRow();
    if (lastRow < firstDataRow) {
      return { sorted: 0, updated: 0, notFound: 0 };
    }
    const numRows = lastRow - firstDataRow + 1;

    // [Task #293] הפניות הכפילות (J/K) שומרות מספר שורה — נקראות לפני המיון ומעודכנות אחריו
    const refs = _refreshEvents_readRefs(sheet, firstDataRow, numRows);

    // (1) מיון: F → C → A. כל 13 העמודות (A-M) — הציטוט מהמסמך (M) חייב לזוז עם השורה שלו
    sheet.getRange(firstDataRow, 1, numRows, 13).sort([
      { column: 6, ascending: true },
      { column: 3, ascending: true },
      { column: 1, ascending: true }
    ]);

    // (2) Map טרי: File_ID (ניהול_מיילים, עמודה A) → מספר שורה
    const emailFirstDataRow = SHEET_CONFIG[VIEW_SHEET_NAME].FIRST_DATA_ROW;
    const emailLastRow      = emailSheet.getLastRow();
    const fileIdToRow = {};
    if (emailLastRow >= emailFirstDataRow) {
      const emailIds = emailSheet.getRange(emailFirstDataRow, 1, emailLastRow - emailFirstDataRow + 1, 1).getValues();
      emailIds.forEach(function(r, idx) {
        const id = (r[0] || "").toString().trim();
        if (id) fileIdToRow[id] = emailFirstDataRow + idx;
      });
    }

    // (3) חישוב S_Row (עמודה G) מול File_ID (עמודה L=12) אחרי המיון
    const data     = sheet.getRange(firstDataRow, 1, numRows, 12).getValues();
    const newSCol  = [];
    let updated    = 0;
    let notFound   = 0;

    data.forEach(function(row) {
      const fileId    = (row[11] || "").toString().trim(); // L = File_ID
      const sourceRow = fileIdToRow[fileId];
      if (sourceRow) {
        newSCol.push([sourceRow]);
        updated++;
      } else {
        newSCol.push([""]);
        if (fileId) notFound++;
      }
    });

    sheet.getRange(firstDataRow, 7, numRows, 1).setValues(newSCol);
    _refreshEvents_writeRefs(sheet, firstDataRow, numRows, refs);

    return { sorted: numRows, updated: updated, notFound: notFound };

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-refreshMedicalEventsRows: " + e.toString());
    return { error: e.message };
  }
}

// [Task #293 / #234] הפניות "כפול מאושר — שורה N" לאורך המיון. לפני: לכל שורה מסומנת — תוכן השורה שלה ותוכן
// שורת היעד. אחרי: איתור שתיהן לפי התוכן וכתיבת המספר החדש. הפניה שהיעד שלה לא נמצא — נשארת כמו שהייתה.
function _refreshEvents_rowKeys(sheet, firstDataRow, numRows) {
  return sheet.getRange(firstDataRow, 1, numRows, 13).getDisplayValues().map(function(r) {
    return JSON.stringify([r[0], r[1], r[2], r[3], r[4], r[5], r[7], r[8], r[11], r[12]]); // בלי G, J, K
  });
}

function _refreshEvents_readRefs(sheet, firstDataRow, numRows) {
  const marks = sheet.getRange(firstDataRow, 10, numRows, 2).getDisplayValues();
  if (!marks.some(function(m) { return m[0] || m[1]; })) return [];
  const keys = _refreshEvents_rowKeys(sheet, firstDataRow, numRows);
  const refs = [];
  marks.forEach(function(m, i) {
    const t = Number(m[1]) - firstDataRow;
    if (/^כפול מאושר — שורה \d+$/.test(m[0]) && keys[t] !== undefined) {
      refs.push({ self: keys[i], j: m[0], target: keys[t] });
    }
  });
  return refs;
}

function _refreshEvents_writeRefs(sheet, firstDataRow, numRows, refs) {
  if (!refs.length) return;
  const keys  = _refreshEvents_rowKeys(sheet, firstDataRow, numRows);
  const range = sheet.getRange(firstDataRow, 10, numRows, 2);
  const marks = range.getValues();
  const used  = {};
  refs.forEach(function(ref) {
    let self = -1, target = -1;
    keys.forEach(function(k, i) {
      if (self === -1 && !used[i] && k === ref.self && String(marks[i][0]) === ref.j) self = i;
    });
    if (self === -1) return;
    used[self] = true;
    keys.forEach(function(k, i) { if (target === -1 && i !== self && k === ref.target) target = i; });
    if (target === -1) return;
    marks[self] = ["כפול מאושר — שורה " + (target + firstDataRow), target + firstDataRow];
  });
  range.setValues(marks);
}

// ══════════════════════════════════════════════════════════════════
// [חדש] runRefreshRowsIconEvents — עמודה A ביומן_אירועים_רפואי
// מחליף את runExpandViewEvents באייקון (הפונקציה הישנה נשארת בקובץ,
// לא נמחקת, פשוט אינה מקושרת יותר מה-ICON_MAP)
// ══════════════════════════════════════════════════════════════════

function runRefreshRowsIconEvents() {
  try {
    const ui      = SpreadsheetApp.getUi();
    const sheet   = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const confirm = ui.alert(
      "רענון שורות",
      "גליון: " + sheet.getName() + "\n" +
      "האם למיין את הגליון (קטגוריית ניתוב → מערכת רפואית → תאריך) ולעדכן שורת מקור (S_Row) מול ניהול_מיילים?",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof refreshMedicalEventsRows === "function") {
        const result = refreshMedicalEventsRows();
        if (result.error) {
          ui.alert("שגיאה", result.error, ui.ButtonSet.OK);
        } else {
          ui.alert(
            "רענון שורות — הושלם",
            "מוין: " + result.sorted + " שורות\n" +
            "עודכנו (S_Row נמצא): " + result.updated + "\n" +
            "לא נמצא מקור: " + result.notFound,
            ui.ButtonSet.OK
          );
        }
      } else {
        ui.alert("שגיאה", "הפונקציה refreshMedicalEventsRows לא נמצאה.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runRefreshRowsIconEvents: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [Task #197] רענון שורות ביומן_אירועים_ביטוחי — מיון לפי מבוטח ואז תאריך, ועדכון S_Row מול ניהול_מיילים לפי
// File_ID. העמודות מאותרות לפי שם ב-SHEETS_MAP (COLUMN_MAP.gs) ולא לפי מספר קבוע — הסדר שונה מהיומן הרפואי.
// ══════════════════════════════════════════════════════════════════
const INSURANCE_EVENTS_SHEET_NAME = "יומן_אירועים_ביטוחי";

function _sheetColByName(sheetName, colName) {
  const def = (SHEETS_MAP[sheetName] || []).filter(function(c) { return c.name === colName; })[0];
  if (!def) throw new Error("עמודה " + colName + " לא מוגדרת לגליון " + sheetName);
  return def.col;
}

function refreshInsuranceEventsRows() {
  try {
    const name  = INSURANCE_EVENTS_SHEET_NAME;
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(name);
    const mail  = ss.getSheetByName(VIEW_SHEET_NAME);
    if (!sheet) return { error: "גליון '" + name + "' לא נמצא." };
    if (!mail)  return { error: "גליון '" + VIEW_SHEET_NAME + "' לא נמצא." };

    const first   = SHEET_CONFIG[name].FIRST_DATA_ROW;
    const numRows = sheet.getLastRow() - first + 1;
    if (numRows < 1) return { sorted: 0, updated: 0, notFound: 0 };

    // המיון על כל העמודות המוגדרות — כדי שכל שורה תזוז בשלמותה
    sheet.getRange(first, 1, numRows, SHEETS_MAP[name].length).sort([
      { column: _sheetColByName(name, "Insured_Name"), ascending: true },
      { column: _sheetColByName(name, "Event_Date"),   ascending: true }
    ]);

    const rowByFileId = {};
    const mailFirst   = SHEET_CONFIG[VIEW_SHEET_NAME].FIRST_DATA_ROW;
    const mailRows    = mail.getLastRow() - mailFirst + 1;
    if (mailRows > 0) {
      mail.getRange(mailFirst, 1, mailRows, 1).getValues().forEach(function(r, i) {
        const id = (r[0] || "").toString().trim();
        if (id) rowByFileId[id] = mailFirst + i;
      });
    }

    let updated = 0, notFound = 0;
    const sRows = sheet.getRange(first, _sheetColByName(name, "File_ID"), numRows, 1).getValues().map(function(r) {
      const id = (r[0] || "").toString().trim();
      if (rowByFileId[id]) { updated++; return [rowByFileId[id]]; }
      if (id) notFound++;
      return [""];
    });
    sheet.getRange(first, _sheetColByName(name, "S_Row"), numRows, 1).setValues(sRows);
    return { sorted: numRows, updated: updated, notFound: notFound };
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-refreshInsuranceEventsRows: " + e.toString());
    return { error: e.message };
  }
}

function runRefreshRowsIconInsurance() {
  const ui = SpreadsheetApp.getUi();
  const confirm = ui.alert(
    "רענון שורות",
    "גליון: " + INSURANCE_EVENTS_SHEET_NAME + "\n" +
    "האם למיין את הגליון (מבוטח → תאריך) ולעדכן שורת מקור (S_Row) מול ניהול_מיילים?",
    ui.ButtonSet.YES_NO
  );
  if (confirm !== ui.Button.YES) return;
  const result = refreshInsuranceEventsRows();
  if (result.error) { ui.alert("שגיאה", result.error, ui.ButtonSet.OK); return; }
  ui.alert(
    "רענון שורות — הושלם",
    "מוין: " + result.sorted + " שורות\n" +
    "עודכנו (S_Row נמצא): " + result.updated + "\n" +
    "לא נמצא מקור: " + result.notFound,
    ui.ButtonSet.OK
  );
}

// ══════════════════════════════════════════════════════════════════
// [v2.5.0] setupMedicalEventsIcons — הכנסת 2 איקונים אוטומטית
// לגליון יומן_אירועים_רפואי — שורה 2
// עמודה A = runExpandViewEvents | עמודה C = runS10ViewIconEvents
// ══════════════════════════════════════════════════════════════════

function setupMedicalEventsIcons() {
  // [Task #290] הופנתה לתוכנית האחת (setupSheetStructure, סוף הקובץ) — לא מוחקת עוד את כל התמונות בגליון
  setupSheetStructure(MEDICAL_EVENTS_SHEET_NAME);
}
// ══════════════════════════════════════════════════════════════════
// [v2.8.4] Task 154 — runSortLearningExamplesIcon — גיליון דוגמאות_למידה
// אייקון קבוע, לשימוש חוזר — ממיין את כל שורות הדוגמאות לפי מנפיק
// (עמודה B), כדי שיהיה קל לעמוס לראות אילו מנפיקים כבר מיוצגים.
// אינו משפיע על לוגיקת S07 (שסורקת את כל הגיליון בלי תלות בסדר,
// ראה Task 156) — זה כלי נוחות אנושי בלבד.
// ══════════════════════════════════════════════════════════════════

function runSortLearningExamplesIcon() {
  const sheetName = "דוגמאות_למידה";
  try {
    const ui    = SpreadsheetApp.getUi();
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      ui.alert("שגיאה", "גליון לא נמצא: " + sheetName, ui.ButtonSet.OK);
      return;
    }

    const firstDataRow = (SHEET_CONFIG[sheetName] && SHEET_CONFIG[sheetName].FIRST_DATA_ROW) || 2;
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow < firstDataRow) {
      ui.alert("אין שורות נתונים למיין בגליון " + sheetName + ".");
      return;
    }

    const numRows = lastRow - firstDataRow + 1;
    const range   = sheet.getRange(firstDataRow, 1, numRows, lastCol);
    range.sort({ column: 2, ascending: true }); // עמודה 2 = Issuer

    ui.alert("✅ " + numRows + " דוגמאות מוינו לפי מנפיק בגליון " + sheetName);
    Logger.log("[ViewEngine] runSortLearningExamplesIcon — מוינו " + numRows + " שורות");

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runSortLearningExamplesIcon: " + e.toString());
    try {
      SpreadsheetApp.getUi().alert("⚠️ שגיאה במיון", e.message, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch (e2) {
      Logger.log("[ViewEngine] גם הצגת שגיאת runSortLearningExamplesIcon נכשלה: " + e2.toString());
    }
  }
}

// ══════════════════════════════════════════════════════════════════
// [עודכן] Task #214 — refreshMedicalStatusRows — לוגיקת רענון שורות
// ביומן_מצב_רפואי, אחרי מיגרציית המבנה ל-21 עמודות (task214a, 10/09/2026):
// (1) מיון תלת-רמתי: Specialty_Code (S=19) → Medical_System (R=18) →
//     Event_Date (A=1) — טווח המיון כולל את כל 21 העמודות.
// (2) בניית Map חד-פעמי וטרי של ניהול_מיילים: File_ID(A) → מספר שורה
// (3) לכל שורה — חישוב S_Row (עמודה H=8) לפי File_ID (עמודה Q=17)
// ללא cache — סריקה מלאה טרייה בכל הרצה.
// [הוסר] פענוח Body_System_Normalized/ET_CODE/Event_Type_Normalized —
// שלושת השדות הוסרו מהגליון במיגרציה (task214a); לפי ההערה המפורשת
// ב-S13_ExtractMedical.gs הם "היו מחושבים, אין להם עוד תפקיד". הוחלפו
// במנגנון תיוג הקודים החדש (Specialty/Severity/Diagnosis/Certainty),
// שייבנה ב-S16_ValidateMedicalStatus.gs (מחוץ לתחום התיקון הזה).
// ══════════════════════════════════════════════════════════════════

function refreshMedicalStatusRows() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MEDICAL_STATUS_SHEET_NAME);
    if (!sheet) {
      return { error: "גליון '" + MEDICAL_STATUS_SHEET_NAME + "' לא נמצא." };
    }

    const emailSheet = ss.getSheetByName(VIEW_SHEET_NAME);
    if (!emailSheet) {
      return { error: "גליון '" + VIEW_SHEET_NAME + "' לא נמצא." };
    }

    const firstDataRow = SHEET_CONFIG[MEDICAL_STATUS_SHEET_NAME].FIRST_DATA_ROW;
    const lastRow       = sheet.getLastRow();
    if (lastRow < firstDataRow) {
      return { sorted: 0, updated: 0, notFound: 0 };
    }
    const numRows  = lastRow - firstDataRow + 1;
    const NUM_COLS = sheet.getLastColumn(); // [Task #228] רוחב דינמי — כולל Organ_Code (22) ועמודות עתידיות

    // (1) מיון תלת-רמתי: S (Specialty_Code) → R (Medical_System) → A (Event_Date)
    sheet.getRange(firstDataRow, 1, numRows, NUM_COLS).sort([
      { column: 19, ascending: true },
      { column: 18, ascending: true },
      { column: 1,  ascending: true }
    ]);

    // (2) Map טרי: File_ID (ניהול_מיילים, עמודה A) → מספר שורה
    const emailFirstDataRow = SHEET_CONFIG[VIEW_SHEET_NAME].FIRST_DATA_ROW;
    const emailLastRow      = emailSheet.getLastRow();
    const fileIdToRow = {};
    if (emailLastRow >= emailFirstDataRow) {
      const emailIds = emailSheet.getRange(emailFirstDataRow, 1, emailLastRow - emailFirstDataRow + 1, 1).getValues();
      emailIds.forEach(function(r, idx) {
        const id = (r[0] || "").toString().trim();
        if (id) fileIdToRow[id] = emailFirstDataRow + idx;
      });
    }

    // (3) חישוב S_Row (עמודה H=8) מול File_ID (עמודה Q=17) אחרי המיון
    const data    = sheet.getRange(firstDataRow, 1, numRows, NUM_COLS).getValues();
    const newSCol = [];
    let updated   = 0;
    let notFound  = 0;

    data.forEach(function(row) {
      const fileId    = (row[16] || "").toString().trim(); // Q = File_ID
      const sourceRow = fileIdToRow[fileId];
      if (sourceRow) {
        newSCol.push([sourceRow]);
        updated++;
      } else {
        newSCol.push([""]);
        if (fileId) notFound++;
      }
    });

    sheet.getRange(firstDataRow, 8, numRows, 1).setValues(newSCol);

    return { sorted: numRows, updated: updated, notFound: notFound };

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-refreshMedicalStatusRows: " + e.toString());
    return { error: e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [תוקן, Task #214] _codeMap_buildLookup — גליון מיפוי_קודים כבר לא
// שטוח (Type|Key|Normalized_Value|Raw_Value); הוא 6 בלוקי-עמודות
// קבועים זה לצד זה (task215a, ראה COLUMN_MAP.gs): איברים A-D, אירועים
// E-I, התמחות J-N, חומרה O-S, אבחנה T-X, וודאות Y-AC. הפונקציה הזו
// משרתת שני "types" בלבד (כמו קודם): CODE_MAP_TYPE_BODY_SYSTEM קוראת
// מבלוק איברים A-D, CODE_MAP_TYPE_EVENT קוראת מבלוק אירועים E-I.
// חתימת הפונקציה וצורת ה-Map המוחזרת נשארו זהות למה שהיה (S10/S16
// תלויים בכך) — רק מקור הקריאה בגליון תוקן.
// refreshCodeMapLearning ו-runRefreshIconCodeMap (מתחת) תוקנו ב-Task #215
// — קוראות וכותבות לבלוק אירועים E-I בלבד, לפי Raw_Value (H).
// ══════════════════════════════════════════════════════════════════

function _codeMap_buildLookup(type) {
  const map   = {};
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CODE_MAP_SHEET_NAME);
  if (!sheet) return map;

  const firstDataRow = (SHEET_CONFIG[CODE_MAP_SHEET_NAME] && SHEET_CONFIG[CODE_MAP_SHEET_NAME].FIRST_DATA_ROW) || 5;
  const lastRow       = sheet.getLastRow();
  if (lastRow < firstDataRow) return map;

  const numRows = lastRow - firstDataRow + 1;

  if (type === CODE_MAP_TYPE_EVENT) {
    // בלוק אירועים (E-I): Event_Code | Normalized_Value | Description | Raw_Value | Icon_Link.
    // מפתח החיפוש = Raw_Value (H), הערך המוחזר = {code: Event_Code(E), name: Normalized_Value(F)} — כפי שהיה.
    const data = sheet.getRange(firstDataRow, 5, numRows, 5).getValues();
    data.forEach(function(row) {
      const code   = (row[0] || "").toString().trim(); // E = Event_Code
      const name   = (row[1] || "").toString().trim(); // F = Normalized_Value
      const rawKey = (row[3] || "").toString().trim(); // H = Raw_Value
      if (rawKey && code) {
        map[rawKey] = { code: code, name: name };
      }
    });
  } else {
    // בלוק איברים (A-D): Organ_Code | Normalized_Value | Raw_Value | Icon_Link.
    // מפתח החיפוש = Organ_Code (A), הערך המוחזר = Normalized_Value (B) — כפי שהיה.
    // מסנן רק שורות ברמת המערכת (SYS00-SYS14, בלי אות סיפא) — שורות תת-האיבר
    // (SYS00A, SYS00B...) שנוספו ב-task215a לא נכללות, כדי לשמור על 15 האפשרויות
    // המקוריות ב-medicalSystemOptions (S10) ולהתאים ל-SHEETS_MAP (Medical_System: SYS00-SYS14).
    const data = sheet.getRange(firstDataRow, 1, numRows, 4).getValues();
    data.forEach(function(row) {
      const key   = (row[0] || "").toString().trim(); // A = Organ_Code
      const value = (row[1] || "").toString().trim(); // B = Normalized_Value
      if (key && value && /^SYS\d{2}$/.test(key)) {
        map[key] = value;
      }
    });
  }
  return map;
}

function refreshCodeMapLearning() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const codeSheet = ss.getSheetByName(CODE_MAP_SHEET_NAME);
    if (!codeSheet) {
      return { error: "גליון '" + CODE_MAP_SHEET_NAME + "' לא נמצא." };
    }

    const statusSheet = ss.getSheetByName(MEDICAL_STATUS_SHEET_NAME);
    if (!statusSheet) {
      return { error: "גליון '" + MEDICAL_STATUS_SHEET_NAME + "' לא נמצא." };
    }

    // איסוף Event_Type ייחודיים מיומן_מצב_רפואי (עמודה B)
    const statusFirstRow = SHEET_CONFIG[MEDICAL_STATUS_SHEET_NAME].FIRST_DATA_ROW;
    const statusLastRow  = statusSheet.getLastRow();
    const seen = {};
    if (statusLastRow >= statusFirstRow) {
      const values = statusSheet.getRange(statusFirstRow, 2, statusLastRow - statusFirstRow + 1, 1).getValues();
      values.forEach(function(r) {
        const t = (r[0] || "").toString().trim();
        if (t) seen[t] = true;
      });
    }

    // [תוקן, Task #215] גליון מיפוי_קודים הוא 6 בלוקי-עמודות קבועים
    // (task215a, ראה COLUMN_MAP.gs) — אין יותר עמודת "Type". קריאה מבלוק
    // אירועים בלבד (E-I): Event_Code | Normalized_Value | Description |
    // Raw_Value | Icon_Link. Event_Type גולמיים קיימים = Raw_Value (H).
    // השורה האחרונה עם תוכן מחושבת בתוך בלוק האירועים עצמו בלבד — לא
    // getLastRow() הכללי, כי בלוקים אחרים (למשל איברים A-D) ארוכים יותר
    // (אותה שיטה כמו _s10_saveEventCodeToMap ב-S10_Validate.gs).
    const codeFirstRow = (SHEET_CONFIG[CODE_MAP_SHEET_NAME] && SHEET_CONFIG[CODE_MAP_SHEET_NAME].FIRST_DATA_ROW) || 5;
    const codeLastRow  = codeSheet.getLastRow();
    const existing = {};
    let lastEventRow = codeFirstRow - 1; // עדיין אין שורות בבלוק אירועים
    if (codeLastRow >= codeFirstRow) {
      const rows = codeSheet.getRange(codeFirstRow, 5, codeLastRow - codeFirstRow + 1, 5).getValues();
      rows.forEach(function(r, i) {
        const rowCode = (r[0] || "").toString().trim(); // E = Event_Code
        const rowRaw  = (r[3] || "").toString().trim(); // H = Raw_Value
        const hasAny  = rowCode || rowRaw || (r[1] || "") || (r[2] || "") || (r[4] || "");
        if (hasAny) lastEventRow = codeFirstRow + i;
        if (rowRaw) existing[rowRaw] = true;
      });
    }

    // הוספת שורות חדשות לערכים שלא קיימים עדיין — Event_Code/Normalized_Value/
    // Description/Icon_Link נכתבים ריקים למילוי ידני; Raw_Value (H) מקבל את
    // הטקסט הגולמי. כתיבה לעמודות E-I בלבד — לא נוגעת בבלוקים אחרים באותה שורה.
    const toAdd = [];
    Object.keys(seen).forEach(function(t) {
      if (!existing[t]) toAdd.push(["", "", "", t, ""]);
    });

    if (toAdd.length > 0) {
      codeSheet.getRange(lastEventRow + 1, 5, toAdd.length, 5).setValues(toAdd);
    }

    return { added: toAdd.length };

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-refreshCodeMapLearning: " + e.toString());
    return { error: e.message };
  }
}

function runRefreshIconCodeMap() {
  try {
    const ui    = SpreadsheetApp.getUi();
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getActiveSheet();
    if (sheet.getName() !== CODE_MAP_SHEET_NAME) {
      ui.alert("שגיאה", "יש להפעיל את האייקון מתוך גליון '" + CODE_MAP_SHEET_NAME + "'.", ui.ButtonSet.OK);
      return;
    }
    if (typeof refreshCodeMapLearning === "function") {
      const result = refreshCodeMapLearning();
      // [Task #215] כתיבה מיידית לגליון לפני הצגת ההודעה — ui.alert חוסם את
      // הריצה, וללא flush הערכים החדשים מופיעים רק אחרי לחיצה על "אישור".
      SpreadsheetApp.flush();
      if (result.error) {
        ui.alert("שגיאה", result.error, ui.ButtonSet.OK);
      } else if (result.added > 0) {
        ui.alert("✅ רענון הושלם", "נוספו " + result.added + " ערכי Event_Type חדשים לבלוק אירועים (E-I).\nיש למלא Event_Code ו-Normalized_Value ידנית.", ui.ButtonSet.OK);
      } else {
        ui.alert("✅ רענון הושלם", "לא נמצאו ערכי Event_Type חדשים — כל הערכים ביומן_מצב_רפואי כבר קיימים בבלוק אירועים (E-I).", ui.ButtonSet.OK);
      }
    } else {
      ui.alert("שגיאה", "הפונקציה refreshCodeMapLearning לא נמצאה.", ui.ButtonSet.OK);
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runRefreshIconCodeMap: " + e.toString());
  }
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #206 — runRefreshRowsIconMedicalStatus — עמודה A ביומן_מצב_רפואי
// ══════════════════════════════════════════════════════════════════

function runRefreshRowsIconMedicalStatus() {
  try {
    const ui      = SpreadsheetApp.getUi();
    const sheet   = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const confirm = ui.alert(
      "רענון שורות",
      "גליון: " + sheet.getName() + "\n" +
      "האם למיין את הגליון (מערכת גוף → תאריך), לפענח את שם מערכת הגוף ולעדכן שורת מקור (S_Row) מול ניהול_מיילים?",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof refreshMedicalStatusRows === "function") {
        const result = refreshMedicalStatusRows();
        if (result.error) {
          ui.alert("שגיאה", result.error, ui.ButtonSet.OK);
        } else {
          ui.alert(
            "רענון שורות — הושלם",
            "מוין: " + result.sorted + " שורות\n" +
            "פוענחו (שם מערכת גוף): " + result.decoded + "\n" +
            "עודכנו (S_Row נמצא): " + result.updated + "\n" +
            "לא נמצא מקור: " + result.notFound,
            ui.ButtonSet.OK
          );
        }
      } else {
        ui.alert("שגיאה", "הפונקציה refreshMedicalStatusRows לא נמצאה.", ui.ButtonSet.OK);
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runRefreshRowsIconMedicalStatus: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #206 — QA כפילויות ביומן_מצב_רפואי: מערכת גוף זהה +
// חפיפת תאריכים + דמיון טקסט (Primary_Diagnosis), בדומה במבנה ל-S14
// (S14_QArun.gs, Union-Find) — אך קריאה בלבד: הגליון אינו כולל עמודות
// Duplicate_Flag/Duplicate_Target_Ref, כך שהתוצאה מדווחת בדיאלוג בלבד
// ואינה נכתבת לגליון.
// ══════════════════════════════════════════════════════════════════
const QA_MEDICAL_STATUS_TEXT_RATIO_MIN = 0.5; // יחס אורך מינימלי בין שני Primary_Diagnosis להכלה

function _qaMedicalStatus_isDuplicatePair(rowA, rowB) {
  // מערכת גוף זהה (חובה) — J=Medical_System (עמודה 10)
  const sysA = (rowA[9] || "").toString().trim().toLowerCase();
  const sysB = (rowB[9] || "").toString().trim().toLowerCase();
  if (!sysA || !sysB || sysA !== sysB) return false;

  // חפיפת תאריכים (חובה) — A=Event_Date (עמודה 1)
  const dateA = _medDate_normalizeDate((rowA[0] || "").toString().trim());
  const dateB = _medDate_normalizeDate((rowB[0] || "").toString().trim());
  if (!dateA || !dateB || dateA !== dateB) return false;

  // דמיון טקסט (חובה) — D=Primary_Diagnosis (עמודה 4)
  const diagA = (rowA[3] || "").toString().trim().toLowerCase();
  const diagB = (rowB[3] || "").toString().trim().toLowerCase();
  if (!diagA || !diagB) return false;

  const shorter = Math.min(diagA.length, diagB.length);
  const longer  = Math.max(diagA.length, diagB.length);
  const lengthRatioOk = (shorter / longer) >= QA_MEDICAL_STATUS_TEXT_RATIO_MIN;
  return lengthRatioOk && (diagA === diagB || diagA.indexOf(diagB) !== -1 || diagB.indexOf(diagA) !== -1);
}

function _qaMedicalStatus_computeDuplicateGroups(allData, firstRow) {
  const parent = {};

  function find(x) {
    if (!(x in parent)) parent[x] = x;
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  function union(a, b) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  }

  const n = allData.length;
  for (let i = 0; i < n; i++) find(i + firstRow);

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (_qaMedicalStatus_isDuplicatePair(allData[i], allData[j])) {
        union(i + firstRow, j + firstRow);
      }
    }
  }

  const groupsByRoot = {};
  for (let i = 0; i < n; i++) {
    const row  = i + firstRow;
    const root = find(row);
    if (!groupsByRoot[root]) groupsByRoot[root] = [];
    groupsByRoot[root].push(row);
  }

  const groups = [];
  Object.keys(groupsByRoot).forEach(function(root) {
    if (groupsByRoot[root].length > 1) groups.push(groupsByRoot[root]);
  });

  return groups;
}

function runQAIconMedicalStatus() {
  try {
    const ui    = SpreadsheetApp.getUi();
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MEDICAL_STATUS_SHEET_NAME);
    if (!sheet) {
      ui.alert("שגיאה", "גליון '" + MEDICAL_STATUS_SHEET_NAME + "' לא נמצא.", ui.ButtonSet.OK);
      return;
    }

    const confirm = ui.alert(
      "QA — בדיקת כפילויות",
      "גליון: " + sheet.getName() + "\n" +
      "האם לסרוק את כל השורות ולאתר כפילויות חשודות (מערכת גוף זהה + תאריך זהה + דמיון אבחנה)?",
      ui.ButtonSet.YES_NO
    );
    if (confirm !== ui.Button.YES) return;

    const firstDataRow = SHEET_CONFIG[MEDICAL_STATUS_SHEET_NAME].FIRST_DATA_ROW;
    const lastRow       = sheet.getLastRow();
    if (lastRow < firstDataRow) {
      ui.alert("אין שורות נתונים לבדיקה.");
      return;
    }

    const numRows = lastRow - firstDataRow + 1;
    const allData = sheet.getRange(firstDataRow, 1, numRows, 12).getValues();
    const groups  = _qaMedicalStatus_computeDuplicateGroups(allData, firstDataRow);

    if (groups.length === 0) {
      ui.alert("QA — הושלם", "נסרקו " + allData.length + " שורות. לא נמצאו כפילויות חשודות.", ui.ButtonSet.OK);
      return;
    }

    const groupsText = groups.map(function(g) { return "שורות " + g.join(", "); }).join("\n");
    ui.alert(
      "QA — נמצאו כפילויות חשודות",
      "נסרקו " + allData.length + " שורות.\n" +
      "קבוצות חשודות: " + groups.length + "\n\n" + groupsText + "\n\n" +
      "לא בוצע שינוי בגליון — לבדיקה ידנית בלבד.",
      ui.ButtonSet.OK
    );

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runQAIconMedicalStatus: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #206 — runInfographicIconMedicalStatus — V1 טקסטואלי:
// קיבוץ שורות יומן_מצב_רפואי לפי מערכת גוף (Medical_System_Name),
// ממוין לפי Event_Date בתוך כל קבוצה. אינו האווטאר התלת-מימדי מהחזון —
// טווח נפרד (ראה Task #206, ניהול_משימות).
// ══════════════════════════════════════════════════════════════════

function runInfographicIconMedicalStatus() {
  try {
    const ui    = SpreadsheetApp.getUi();
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MEDICAL_STATUS_SHEET_NAME);
    if (!sheet) {
      ui.alert("שגיאה", "גליון '" + MEDICAL_STATUS_SHEET_NAME + "' לא נמצא.", ui.ButtonSet.OK);
      return;
    }

    const firstDataRow = SHEET_CONFIG[MEDICAL_STATUS_SHEET_NAME].FIRST_DATA_ROW;
    const lastRow       = sheet.getLastRow();
    if (lastRow < firstDataRow) {
      ui.alert("אין שורות נתונים להצגה.");
      return;
    }

    const numRows = lastRow - firstDataRow + 1;
    const data    = sheet.getRange(firstDataRow, 1, numRows, 12).getValues();

    const groups = {};
    data.forEach(function(row) {
      const sysName = (row[2] || "לא מזוהה").toString().trim() || "לא מזוהה"; // C=Medical_System_Name
      const date     = (row[0] || "").toString().trim();                      // A=Event_Date
      const diag     = (row[3] || "").toString().trim();                      // D=Primary_Diagnosis
      if (!groups[sysName]) groups[sysName] = [];
      groups[sysName].push({ date: date, diag: diag });
    });

    Object.keys(groups).forEach(function(sysName) {
      groups[sysName].sort(function(a, b) {
        const da = _medDate_normalizeDate(a.date) || "";
        const db = _medDate_normalizeDate(b.date) || "";
        return da.localeCompare(db);
      });
    });

    let text = "";
    Object.keys(groups).sort().forEach(function(sysName) {
      text += "🔹 " + sysName + " (" + groups[sysName].length + ")\n";
      groups[sysName].forEach(function(item) {
        text += "   " + (item.date || "—") + " — " + (item.diag || "(ללא אבחנה)") + "\n";
      });
      text += "\n";
    });

    ui.alert("אינפוגרפיקה — V1 (ציר זמן לפי מערכת גוף)", text || "אין נתונים.", ui.ButtonSet.OK);

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runInfographicIconMedicalStatus: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #206 — setupMedicalStatusIcons — הכנסת 4 איקונים אוטומטית
// לגליון יומן_מצב_רפואי — שורה 2
// עמודה A = רענן שורות | עמודה B = אימות S16 | עמודה C = QA | עמודה D = אינפוגרפיקה
// ══════════════════════════════════════════════════════════════════

function setupMedicalStatusIcons() {
  // [Task #290] הופנתה לתוכנית האחת (setupSheetStructure, סוף הקובץ) — לא מוחקת עוד את כל התמונות בגליון
  setupSheetStructure(MEDICAL_STATUS_SHEET_NAME);
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #212 — פיילוט אינפוגרפיקה רב-שכבתית (חלון HTML, דמות גוף
// כללית + אייקוני אירוע לחיצים) — פועל אך ורק על גליון ניסוי_
// יומן_מצב_רפואי. עצמאי לחלוטין מ-runInfographicIconMedicalStatus /
// MEDICAL_STATUS_ICON_MAP / setupMedicalStatusIcons (ייצור) — אין נגיעה
// באף אחד מהם.
// מיפוי האייקון לכל שורה מבוסס כרגע על התאמת מילת-מפתח בטקסט השורה
// (Medical_System_Name + Event_Code + Event_Description) — פתרון זמני
// לפיילוט, עד שעמודת Icon_Link בניסוי_מיפוי_קודים תאוכלס בפועל.
// ══════════════════════════════════════════════════════════════════

const LAB_INFOGRAPHIC_SHEET_NAME           = "ניסוי_ יומן_מצב_רפואי";
const LAB_INFOGRAPHIC_FIRST_DATA_ROW       = 5;
const LAB_INFOGRAPHIC_BODY_IMAGE_FILE_ID   = "1AEjeyJoGRnBj6tXKSEmhxCtCwQjuA8Ao"; // icons8-human-body-100.png
const LAB_INFOGRAPHIC_TRIGGER_ICON_FILE_ID = "1rKJ2A25ZqKM0e_YeZ8K97kOpyNCV82sC"; // anatomy.png — זהה לטריגר בייצור

// [Task #214] תיקיית האייקונים בדרייב — אייקון נמצא לפי שם קובץ = קוד
// (למשל SYS12.png, A0.svg, A0A.png). החלפת אייקון = העלאת קובץ באותו שם
// (אם קיימים שניים באותו שם — נבחר המעודכן ביותר). ללא שינוי קוד.
// [Task #232] התיקייה הוחלפה לאייקונים_רפואיים — הסט המאושר (SVG + PNG ישנים, כולל RECO).
const LAB_INFOGRAPHIC_ICON_FOLDER_ID = "1GBO9kR3R8te8-apNMBT4uDcV1dEDtkU_";

// [Task #214] מיקום סמן מערכת הגוף על דמות הגוף (אחוזים מתוך אזור התצוגה).
// מערכות שאינן ממוקמות באזור אחד (כללית/עור/לימפה/חיסון/גנים) — ללא
// מיקום, מוצגות כסמן "מערכתי" במרכז.
const LAB_INFOGRAPHIC_SYSTEM_POSITIONS = {
  "SYS01": { top: "80%", left: "38%" }, // שלד — רגל
  "SYS02": { top: "42%", left: "27%" }, // שרירים — זרוע
  "SYS04": { top: "11%", left: "50%" }, // עצבים — ראש
  "SYS05": { top: "22%", left: "50%" }, // אנדוקרינית — צוואר
  "SYS06": { top: "33%", left: "57%" }, // לב וכלי דם — חזה שמאל
  "SYS09": { top: "33%", left: "43%" }, // נשימה — חזה ימין
  "SYS10": { top: "46%", left: "50%" }, // עיכול — בטן
  "SYS11": { top: "50%", left: "38%" }, // שתן — כליות
  "SYS12": { top: "58%", left: "50%" }, // רבייה — אגן
  "SYS13": { top: "9%",  left: "62%" }  // חישה — עיניים
};

// [Task #219] מיקום סמן לפי קוד איבר (Organ_Code, עמודה 22) — גובר על מיקום
// המערכת. איבר בלי מיקום כאן מוצג במיקום המערכת שלו.
const LAB_INFOGRAPHIC_ORGAN_POSITIONS = {
  "SYS12A": { top: "60%", left: "50%" }  // ערמונית — אגן, מתחת לסמן הרבייה
};

// [Task #219] האיבר נקבע מעכשיו לפי קוד (Organ_Code) ולא לפי מילת מפתח —
// נשארו כאן רק מילות מפתח לסוג הבדיקה (MODALITY).
const LAB_INFOGRAPHIC_EVENT_ICON_KEYWORDS = [
  { keyword: "MRI",     fileId: "1CPoGKmh_jvYyofOhA-y4LO6ak79uo5Ps", type: "MODALITY", label: "MRI" } // MRI.png
];

function _labInfographic_blobToDataUri(fileId) {
  const blob = DriveApp.getFileById(fileId).getBlob();
  return "data:" + blob.getContentType() + ";base64," + Utilities.base64Encode(blob.getBytes());
}

function _labInfographic_findEventIcons(text) {
  return LAB_INFOGRAPHIC_EVENT_ICON_KEYWORDS.filter(function(entry) {
    return text.indexOf(entry.keyword) !== -1;
  });
}

// [Task #214] מפת אייקונים מתיקיית הדרייב: שם קובץ ללא סיומת → מזהה קובץ.
// כפילות שם — נשמר הקובץ שעודכן אחרון.
function _labInfographic_loadIconMap() {
  const map = {};
  const updated = {};
  try {
    const files = DriveApp.getFolderById(LAB_INFOGRAPHIC_ICON_FOLDER_ID).getFiles();
    while (files.hasNext()) {
      const f = files.next();
      const key = f.getName().replace(/\.[^.]+$/, "").trim();
      const t = f.getLastUpdated().getTime();
      if (!map[key] || t > updated[key]) {
        map[key] = f.getId();
        updated[key] = t;
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] _labInfographic_loadIconMap שגיאה: " + e.message);
  }
  return map;
}

// [Task #211] טבלת סינון לפי התמחות — מצב "היסטוריה" בכרטיס האינפוגרפי.
// כל התמחות מציגה את הרשומות שמערכת הגוף שלהן (Medical_System) או קטגוריית
// האבחנה שלהן (Diagnosis_Code) מופיעה ברשימה. all:true = כל הרשומות.
// טבלה קבועה בקוד — ללא שינוי בקטלוג מיפוי_קודים (הוספת עמודה לבלוק
// ההתמחות הייתה מזיזה את כל הבלוקים שאחריו). אושרה ע"י עמוס 25/10/2026.
const LAB_INFOGRAPHIC_SPECIALTY_FILTER = {
  "SPEC00": { all: true },                                                    // כללית/משפחה
  "SPEC01": { all: true },                                                    // פנימית
  "SPEC02": { systems: ["SYS06"],          dx: ["DX02"] },                    // קרדיולוגיה
  "SPEC03": { systems: ["SYS04"],          dx: ["DX03"] },                    // נוירולוגיה
  "SPEC04": { systems: ["SYS01", "SYS02"], dx: ["DX04"] },                    // אורתופדיה
  "SPEC05": { systems: ["SYS11", "SYS12"], dx: ["DX06", "DX07"] },            // אורולוגיה
  "SPEC06": { systems: ["SYS12"],          dx: ["DX07"] },                    // גינקולוגיה
  "SPEC07": { systems: ["SYS13"],          dx: [] },                          // עיניים
  "SPEC08": { systems: ["SYS13", "SYS09"], dx: [] },                          // אף אוזן גרון
  "SPEC09": { systems: ["SYS03"],          dx: ["DX11"] },                    // עור
  "SPEC10": { systems: ["SYS04"],          dx: ["DX10"] },                    // פסיכיאטריה
  "SPEC11": { all: true },                                                    // כירורגיה כללית
  "SPEC12": { systems: [],                 dx: ["DX01"] },                    // אונקולוגיה
  "SPEC13": { systems: ["SYS01", "SYS02", "SYS08"], dx: [] },                 // ראומטולוגיה
  "SPEC14": { systems: ["SYS05"],          dx: ["DX09"] },                    // אנדוקרינולוגיה
  "SPEC15": { systems: ["SYS10"],          dx: ["DX05"] },                    // גסטרואנטרולוגיה
  "SPEC16": { systems: ["SYS09"],          dx: ["DX08"] },                    // ריאות
  "SPEC17": { all: true },                                                    // רפואה תעסוקתית
  "SPEC18": { all: true }                                                     // רדיולוגיה/דימות
};

// [Task #211] בלוק ההתמחות במיפוי_קודים (J-N) — עמודה ראשונה של הבלוק.
const LAB_INFOGRAPHIC_SPECIALTY_MAP_FIRST_COL = 10;

// [Task #211] קריאת בלוקי הקטלוג פעם אחת לכל פתיחת חלון (במקום קריאה
// נפרדת לכל רשומה) — איברים, משפחות אירוע, ודאות, התמחויות. אם פונקציית
// הקריאה של S16 אינה זמינה — מוחזרים מילונים ריקים (הכרטיס מציג קודים).
function _labInfographic_buildCatalogs() {
  const catalogs = { organs: {}, eventFamilies: {}, certainty: {}, specialties: [] };
  if (typeof _s16_readCatalogBlock !== "function") return catalogs;

  if (typeof S16_ORGAN_MAP_FIRST_COL !== "undefined") {
    _s16_readCatalogBlock(S16_ORGAN_MAP_FIRST_COL).options.forEach(function(o) {
      catalogs.organs[o.code] = o.name;
    });
  }
  _s16_readCatalogBlock(5).options.forEach(function(o) {
    catalogs.eventFamilies[o.code] = (o.name || "").trim();
  });
  if (typeof S16_CERTAINTY_MAP_FIRST_COL !== "undefined") {
    _s16_readCatalogBlock(S16_CERTAINTY_MAP_FIRST_COL).options.forEach(function(o) {
      catalogs.certainty[o.code] = { name: o.name, raw: o.raw };
    });
  }
  _s16_readCatalogBlock(LAB_INFOGRAPHIC_SPECIALTY_MAP_FIRST_COL).options.forEach(function(o) {
    catalogs.specialties.push({ code: o.code, name: o.name || o.code });
  });
  return catalogs;
}

// [Task #211] בניית רשומה אחת משורה ביומן_מצב_רפואי — הלוגיקה הקיימת של
// הכרטיס הבודד (Task #214/#219), מופרדת לשימוש חוזר לכל השורות.
// האייקונים מוחזרים כמפתחות (קוד מתיקיית האייקונים, או "FILE:" + מזהה קובץ
// לאייקון מילת מפתח) — ההמרה לתמונה נעשית פעם אחת לכל מפתח בפונקציה הראשית.
// מחזירה null לשורה בלי Medical_System_Name / Medical_System / Event_Code.
function _labInfographic_buildRecord(rowNum, rowValues, colIndexByName, iconMap, catalogs) {
  function readField(name) {
    const col = colIndexByName[name];
    if (!col) return "";
    const val = rowValues[col - 1];
    if (val instanceof Date) return Utilities.formatDate(val, Session.getScriptTimeZone(), "dd/MM/yyyy");
    return (val === null || val === undefined) ? "" : val.toString().trim();
  }

  const sysName    = readField("Medical_System_Name");
  const eventCode  = readField("Event_Code");
  const eventDesc  = readField("Event_Description");
  const systemCode = readField("Medical_System");

  if (!sysName && !eventCode && !systemCode) return null;

  // שם מערכת הגוף לתצוגה נגזר מהקוד המאומת (Medical_System, נכתב ע"י S16)
  const systemDisplay = (systemCode && typeof S13_BODY_SYSTEMS !== "undefined" && S13_BODY_SYSTEMS[systemCode])
    ? S13_BODY_SYSTEMS[systemCode].nameHe
    : sysName;

  // מילות מפתח לסוג הבדיקה (MODALITY) — בטקסט הגולמי של השורה
  const combinedText = [sysName, systemDisplay, eventCode, eventDesc,
                        readField("Event_Type"), readField("Primary_Diagnosis")].join(" ");
  const matchedIcons  = _labInfographic_findEventIcons(combinedText);
  const modalityMatch = matchedIcons.filter(function(m) { return m.type === "MODALITY"; })[0];

  const eventFamily = eventCode ? eventCode.substring(0, 2) : "";

  const systemIconKey = iconMap[systemCode] ? systemCode : "";

  // איבר מקוד מאומת (Organ_Code) — שם מבלוק A-D, אייקון לפי שם קובץ = קוד
  const organCode    = readField("Organ_Code");
  const organName    = organCode ? (catalogs.organs[organCode] || "") : "";
  const organIconKey = (organCode && iconMap[organCode]) ? organCode : "";
  const markerIconKey = organIconKey || systemIconKey;
  const markerPos = LAB_INFOGRAPHIC_ORGAN_POSITIONS[organCode]
    || LAB_INFOGRAPHIC_SYSTEM_POSITIONS[systemCode] || null;
  // מפתח המיקום לקיבוץ סמנים במצב היסטוריה: איבר שיש לו מיקום, אחרת מערכת
  // שיש לה מיקום, אחרת "מערכתי" (ללא מיקום על הגוף)
  const positionKey = LAB_INFOGRAPHIC_ORGAN_POSITIONS[organCode] ? organCode
    : (LAB_INFOGRAPHIC_SYSTEM_POSITIONS[systemCode] ? systemCode : "");

  // אייקון האירוע: קוד העלה (A0A) ← מילת מפתח (MRI) ← משפחת הקוד (A0)
  let eventIconKey = "";
  if (eventCode && iconMap[eventCode]) eventIconKey = eventCode;
  else if (modalityMatch) eventIconKey = "FILE:" + modalityMatch.fileId;
  else if (eventFamily && iconMap[eventFamily]) eventIconKey = eventFamily;

  const eventCategory = eventFamily ? (catalogs.eventFamilies[eventFamily] || "") : "";

  // ודאות — שם מבלוק Y-AC; דירוג (למשל PIRADS 4) ממילת מפתח עם ספרה
  const certaintyCode = readField("Diagnosis_Certainty");
  let certaintyName   = "";
  let certaintyDetail = "";
  const certMatch = certaintyCode ? catalogs.certainty[certaintyCode] : null;
  if (certMatch) {
    certaintyName = certMatch.name;
    const gradeKeywords = (certMatch.raw || "").split(",").map(function(k) { return k.trim(); })
      .filter(function(k) { return k && /\d/.test(k); });
    [readField("Severity_Status"), readField("Primary_Diagnosis")].some(function(text) {
      const found = gradeKeywords.filter(function(k) { return text.indexOf(k) !== -1; })[0];
      if (found) certaintyDetail = found;
      return !!found;
    });
  }

  const recommendation = readField("Recommendations");
  const recoIconKey    = (recommendation && iconMap["RECO"]) ? "RECO" : "";

  // [Task #211] חותמת זמן לציר הזמן — מתאריך האירוע (DD/MM/YYYY)
  const eventDate = readField("Event_Date");
  let eventTs = null;
  const dm = eventDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dm) eventTs = new Date(Number(dm[3]), Number(dm[2]) - 1, Number(dm[1])).getTime();

  return {
    row:           rowNum,
    system:        systemDisplay || "—",
    systemCode:    systemCode,
    systemIconKey: systemIconKey,
    organ:         { code: organCode, name: organName || organCode, iconKey: organIconKey },
    markerIconKey: markerIconKey,
    markerPos:     markerPos,
    positionKey:   positionKey,
    eventCode:     eventCode,
    eventDesc:     eventDesc || "(ללא תיאור)",
    eventIconKey:  eventIconKey,
    eventCategory: eventCategory,
    eventDate:     eventDate,
    eventTs:       eventTs,
    recordStatus:  readField("Record_Status"),
    docIssuer:     readField("Doc_Issuer"),
    specialty:     { name: readField("Specialty_Name"), code: readField("Specialty_Code") },
    severity:      { name: readField("Severity_Name"),  code: readField("Severity_Code") },
    diagnosis:     { name: readField("Diagnosis_Name"), code: readField("Diagnosis_Code") },
    certainty:     { name: certaintyName, code: certaintyCode, detail: certaintyDetail },
    recommendation: recommendation,
    recoIconKey:   recoIconKey
  };
}

function runInfographicIconMedicalStatus_LAB() {
  // [Task #260] החלון הישן (LAB_Infographic.html) הוצא משימוש — האייקון בגליון
  // יומן_מצב_רפואי פותח את יישום האינפוגרפיקה החדש (S17_InfographicApp.gs) על
  // המסמך של השורה המסומנת (File_ID). השם נשמר כי הוא משויך לתמונת האייקון בגליון.
  runInfographicAppIconEvents();
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #212 — setupInfographicIconLab — מכניסה אייקון טריגר בודד
// לחלון האינפוגרפיקה (עמודה F, שורה 2) לגליון ניסוי_ יומן_מצב_רפואי,
// באותה מוסכמת אייקונים כמו setupMedicalStatusIcons (ייצור) — ללא נגיעה
// בה. בטוחה להרצה חוזרת — אינה משכפלת את האייקון אם הוא כבר קיים.
// ══════════════════════════════════════════════════════════════════

function setupInfographicIconLab() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(LAB_INFOGRAPHIC_SHEET_NAME);
    const ui    = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + LAB_INFOGRAPHIC_SHEET_NAME + "' לא נמצא.");
      return;
    }

    const alreadyExists = sheet.getImages().some(function(img) {
      return img.getScript && img.getScript() === "runInfographicIconMedicalStatus_LAB";
    });
    if (alreadyExists) {
      ui.alert("⚠️ האייקון כבר קיים בגליון — לא בוצע שינוי כדי למנוע שכפול.");
      return;
    }

    const col = 6; // F
    const row = 2;
    const rowHeight = sheet.getRowHeight(row);
    const iconSize  = Math.max(30, rowHeight - 4);
    const colWidth  = sheet.getColumnWidth(col);
    const offsetX   = Math.max(0, Math.floor((colWidth - iconSize) / 2));

    const blob = DriveApp.getFileById(LAB_INFOGRAPHIC_TRIGGER_ICON_FILE_ID).getBlob();
    const img  = sheet.insertImage(blob, col, row);
    img.setAltTextTitle("runInfographicIconMedicalStatus_LAB");
    img.assignScript("runInfographicIconMedicalStatus_LAB");
    img.setWidth(iconSize);
    img.setHeight(iconSize);
    img.setAnchorCell(sheet.getRange(row, col));
    img.setAnchorCellXOffset(offsetX);
    img.setAnchorCellYOffset(2);

    const labelCell = sheet.getRange(3, col);
    labelCell.setValue("[ אינפוגרפיקה - ניסוי ]");
    labelCell.setBackground("#00ACC1");
    labelCell.setFontColor("#ffffff");
    labelCell.setFontWeight("bold");
    labelCell.setFontSize(9);
    labelCell.setHorizontalAlignment("center");
    labelCell.setVerticalAlignment("middle");

    SpreadsheetApp.flush();
    ui.alert("✅ אייקון האינפוגרפיקה (פיילוט) הוכנס לגליון '" + LAB_INFOGRAPHIC_SHEET_NAME + "', עמודה F.");

  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-setupInfographicIconLab: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #256 — runS15EnrichIcon — עמודה A בגליון תרופות_קבועות
// העשרת קטלוג (S15_EnrichCatalog.gs) — אישור, ואז runS15Enrich().
// כללי: S15 מזהה את התחום לפי הגליון הפעיל.
// ══════════════════════════════════════════════════════════════════

function runS15EnrichIcon() {
  try {
    const ui      = SpreadsheetApp.getUi();
    const sheet   = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const confirm = ui.alert(
      "S15 — העשרת קטלוג",
      "גליון: " + sheet.getName() + "\n" +
      "האם להריץ העשרה לשורות שעמודת הסטטוס שלהן ריקה?\n" +
      "ייכתבו הצעות בלבד (סטטוס \"הוצע\") — הקטלוג לא משתנה.",
      ui.ButtonSet.YES_NO
    );
    if (confirm === ui.Button.YES) {
      if (typeof runS15Enrich === "function") {
        runS15Enrich();
      } else {
        ui.alert("שירות S15 לא נמצא (S15_EnrichCatalog.gs).");
      }
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS15EnrichIcon: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #256 — runS15ValidateIcon — עמודה B בגליון תרופות_קבועות
// פתיחת חלון האימות (S16, מסך תרופות) — ימומש בשלב 4 של המשימה.
// עד אז: הודעה בלבד.
// ══════════════════════════════════════════════════════════════════

function runS15ValidateIcon() {
  try {
    const ui = SpreadsheetApp.getUi();
    if (typeof s15_showValidation === "function") {
      s15_showValidation();
    } else {
      ui.alert("חלון אימות התרופות טרם מומש (Task #256, שלב 4).");
    }
  } catch (e) {
    Logger.log("[ViewEngine] שגיאה ב-runS15ValidateIcon: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #256 — setupMedicationsIcons — הכנסת 2 איקונים לגליון
// תרופות_קבועות — שורה 2, תוויות בשורה 3. אותו דפוס כמו
// setupMedicalStatusIcons. הרצה ידנית חד-פעמית מהעורך.
// עמודה A = העשרה S15 | עמודה B = אימות S16
// ══════════════════════════════════════════════════════════════════

function setupMedicationsIcons() {
  // [Task #290] הופנתה לתוכנית האחת (setupSheetStructure, סוף הקובץ) — לא מוחקת עוד את כל התמונות בגליון
  setupSheetStructure(MEDICATIONS_SHEET_NAME);
}
// ══════════════════════════════════════════════════════════════════
// [Task #277] מסנכרן_קבצים — אייקונים בשורה 2, תוויות בשורה 3.
// עד Task #277 האייקונים הוצבו ידנית; עכשיו באותו דפוס כמו שאר הגליונות
// (setupMedicationsIcons). הרצה ידנית חד-פעמית מהעורך.
// כל פונקציות האייקונים (DevSyncInspector.gs) פועלות לפי השורה המסומנת,
// לא לפי עמודת האייקון — לכן אפשר להזיז אייקון בלי לשנות את הפונקציה.
// אייקון הסנכרון לגיט הועבר מעמודה C לעמודה K (מעל Sync_Status).
// ══════════════════════════════════════════════════════════════════

const DEV_SYNC_ICON_MAP = [
  {
    col:    1,
    script: "devSync_RunScanButton",
    fileId: "15WNzjTXyT-ZZljSV7RYIENAObIyxEJ8Z",  // איקון הפק דוח.png
    label:  "[ הרץ דוח מערכת ]"
  },
  {
    col:    2,
    script: "devSync_NavigateToImpacts",
    fileId: "1ZDJhVUwZlTdbBchyw6O8RSGlPUJZPua1",  // frog.png
    label:  "↷ [קפוץ לתא ]"
  },
  {
    col:    4,
    script: "devSync_SyncToEditor",
    fileId: "1fMTzURY0J7zIPztuKjiv2-rJFJmNJGQF",  // Github.png
    label:  "↓ [ סנכרן מהגיט > לעורך >]"
  },
  {
    col:    11,
    script: "devSync_SyncToGit",
    fileId: "1eUE7splzU0BU58bxtRW-7zkPD-ahSUzU",  // google-apps-script.png
    label:  "↑ [ סנכרן מהעורך > לגיט ]"
  }
];

const DEV_SYNC_ICON_LABEL_BG = "#00ffff";   // תכלת — כמו התוויות שהוצבו ידנית
const DEV_SYNC_ICON_LABEL_FG = "#000000";
const DEV_SYNC_ICON_LAST_COL = 15;          // A-O — עמודות הנתונים של הגליון

function setupDevSyncIcons() {
  // [Task #290] הופנתה לתוכנית האחת (setupSheetStructure, סוף הקובץ) — לא מוחקת עוד את כל התמונות בגליון
  setupSheetStructure("מסנכרן_קבצים");
}

// ══════════════════════════════════════════════════════════════════
// [Task #290] מבנה גליונות ואייקוני הפעלה — תוכנית אחת
// מקור ההחלטות: מסמך האפיון אפיון_מבנה_גליונות_ואייקונים.md (החלטות 1-10).
// • מנהלת רק גליון שמופיע ב-SHEET_CONFIG (COLUMN_MAP.gs) עם GROUP א1/א2/ב1 —
//   גיבויים, גליונות ב2 ו-מנהל_משאבים (#291) לעולם לא נגעים.
// • בטוחה להרצה חוזרת: מוחקת רק אייקונים/ציורים ששייכים לפונקציה מהקטלוג
//   (כולל פונקציות ישנות שהוחלפו), מציבה לפי המפה, מקבעת לפי SHEET_CONFIG,
//   כותבת תוויות בשורה 3 ומנקה רק תוויות אייקונים ישנות ("[ ... ]").
// • אייקוני הגליון — מעל העמודה הרלוונטית / באזור המקובע; S01 ו-S02 תמיד
//   אחרונים (החלטה 9). קיבוע העמודות לא משתנה (FROZEN_COLS ב-COLUMN_MAP.gs).
// • הרצה מהעורך: setupSheetStructureTrial (גליון אחד) / setupSheetStructureAll.
// ══════════════════════════════════════════════════════════════════

const SHEET_ICON_ROW            = 2;
const SHEET_ICON_LABEL_ROW      = 3;
const SHEET_ICON_MIN_ROW_HEIGHT = 45;
const SHEET_ICON_GROUPS         = ["א1", "א2", "ב1"];
const SHEET_STRUCTURE_TRIAL_SHEET = "ניהול_מיילים";

// קבצים בתיקיית אייקוני_מערכת (1LMQWPaoXisYz8OoeeUee5lW1qNJqrP-K)
const SHEET_ICON_FILES = {
  systemCheck:  "1MXtKBh20PUFc3oJiWPSl-3fKHDsctpnU",  // systemcheck.png
  access:       "15eArM62_0wmbMFoZth9w-U37XFlsVZY6",  // checkAuthorization.png
  refresh:      "1tI6mulUbssLeMH06jNv4Xs6hE-g_6kry",  // refresh_tasks.png
  verify:       "1YZcEifvHAsBtstAFdtVtqNTODpxuXCkM",  // verifyMedicalData.png
  qa:           "1hw2sA4t4H5-OR0k8crG7wuI5Pkh0-_3G",  // runQAView.png
  refreshView:  "1wE5IQBiguTtJmNK6PRDpl6M0s0l6nX2k",  // RefreshTaskManager.png — "רענן תצוגה" (החליף את runExpandView.png)
  gmail:        "18nmNMbOSqJRr3eDHOvrhFJ_owXYcwKlV",  // runGmailView.png
  whatsapp:     "1F9_oDyMLHNbgB92NlSx_WTObxuUfYpsD",  // whatsapp.png
  drive:        "1Dka9DOf2ssie28L0oJzkB2YIa95gZRR-",  // runDriveView.png
  metadata:     "1mBLGCOhUDCFyswBKu26OGNuf3KPnMUOm",  // runMetadataView.png
  convert:      "17COhz4MPHfgLtND3Yrug-Ke987JdhB4-",  // runConvertView.png
  classify:     "1eyjIU2H13ZnTL5H9UJntV0egdbh3WyUY",  // runClassifyView.png
  s08:          "1Xckh4J0FVgr2gIY6os92qlLLyMk-EyQp",  // S08-Manual Verification&Learning.png
  extract:      "1mX_Wi6MLfLvcmRqCe8WPvWD9hP4gpAgN",  // runExtractView.png
  archive:      "1sHIxX5ZUy-u1MRUxqOnvM9ngVd7ew5EU",  // runArchiveView.png
  infographic:  "1rKJ2A25ZqKM0e_YeZ8K97kOpyNCV82sC",  // anatomy.png
  s13:          "1xu4pi1_ahjbbLxJEmaGvpb-eEf-lBwpH",  // data distrabution.png
  enrich:       "1GitZgGy_JmlNyQIqBq5KyBS6ZEuZjsnj",  // catalog_enrich.png
  priority:     "15_eiVu6gUC98xM0DathVhMl_lkdDi2Gq",  // down-arrow.png
  closeTask:    "1DQJyAwkYirZFcLyZHH5Riv6aqVjODKeD",  // close task.png
  dailySummary: "1P-2flwpq_7_nzmJ5KCjnzk5OIYTQcTFN",  // Daily Summary Icon.png
  devReport:    "15WNzjTXyT-ZZljSV7RYIENAObIyxEJ8Z",  // איקון הפק דוח.png
  devJump:      "1ZDJhVUwZlTdbBchyw6O8RSGlPUJZPua1",  // frog.png
  devToEditor:  "1fMTzURY0J7zIPztuKjiv2-rJFJmNJGQF",  // Github.png
  devToGit:     "1eUE7splzU0BU58bxtRW-7zkPD-ahSUzU",  // google-apps-script.png
  sendToDoctor: "1vx4wRmS8u2VuM1RKi9oILgGvwz0Ll89e",  // sendToDoctor.png — [Task #296]
  filterSheet:  "1eXw0P-z0bxRioJh5zvSlgT7M346iWCtK"   // filterSheet.png — [Task #296]
};

// קטלוג אייקוני ההפעלה — מפתח → פונקציה, קובץ, תווית וצבעי ברירת מחדל
const SHEET_ICON_CATALOG = {
  S01:           { script: "runSystemCheckIcon",          file: "systemCheck",  label: "[ S01 בדיקת מערכת ]",     bg: "#90A4AE", fg: "#ffffff" },
  S02:           { script: "runAccessCheckIcon",          file: "access",       label: "[ S02 הרשאות גוגל ]",     bg: "#90A4AE", fg: "#ffffff" },
  REFRESH:       { script: "runRefreshIcon",              file: "refresh",      label: "[ רענן ]",                bg: "#78909C", fg: "#ffffff" },
  VERIFY:        { script: "runVerifyIcon",               file: "verify",       label: "[ אימות ]",               bg: "#7E57C2", fg: "#ffffff" },
  QA:            { script: "runQAIcon",                   file: "qa",           label: "[ QA ]",                  bg: "#43A047", fg: "#ffffff" },
  EXPAND:        { script: "runExpandView",               file: "refreshView",  label: "[ רענן תצוגה ]",          bg: "#78909C", fg: "#ffffff" },
  GMAIL:         { script: "runGmailIcon",                file: "gmail",        label: "[ S03 Gmail ]",           bg: "#4CAF50", fg: "#ffffff" },
  WHATSAPP:      { script: "runWhatsAppIcon",             file: "whatsapp",     label: "[ S03 WhatsApp ]",        bg: "#25D366", fg: "#ffffff" },
  DRIVE:         { script: "runDriveIcon",                file: "drive",        label: "[ S04 Drive ]",           bg: "#4CAF50", fg: "#ffffff" },
  S05:           { script: "runS05Icon",                  file: "metadata",     label: "[ S05 לוגו וקריאות ]",        bg: "#FF9800", fg: "#ffffff" },
  S06:           { script: "runS06Icon",                  file: "convert",      label: "[ S06 מתאם קלט ]",        bg: "#FF9800", fg: "#ffffff" },
  S07:           { script: "runS07Icon",                  file: "classify",     label: "[ S07 זהות וסיווג ]",        bg: "#7E57C2", fg: "#ffffff" },
  S08:           { script: "runS08ViewIcon",              file: "s08",          label: "[ S08 כפולים ותור Claude ]",      bg: "#7E57C2", fg: "#ffffff" },
  S09:           { script: "runS09ViewIcon",              file: "extract",      label: "[ S09 חילוץ ליומן ]",           bg: "#7E57C2", fg: "#ffffff" },
  S12:           { script: "runArchiveView",              file: "archive",      label: "[ S12 ארכיון ]",          bg: "#F44336", fg: "#ffffff" },
  INFOGRAPHIC:   { script: "runInfographicAppIconEvents", file: "infographic",  label: "[ אינפוגרפיקה ]",         bg: "#00ACC1", fg: "#ffffff" },
  S13:           { script: "runS13ViewIconEvents",        file: "s13",          label: "[ S13 פיצול ליעדים ]",           bg: "#00ACC1", fg: "#ffffff" },
  S15_ENRICH:    { script: "runS15EnrichIcon",            file: "enrich",       label: "[ S15 העשרה ]",           bg: "#FFA000", fg: "#ffffff" },
  SORT_ISSUER:   { script: "runSortLearningExamplesIcon", file: "refresh",      label: "[ מיין לפי מנפיק ]",      bg: "#00FFFF", fg: "#000000" },
  TASK_PRIORITY: { script: "task_ChangePriority",         file: "priority",     label: "[ תעדף משימות ]",         bg: "#00FFFF", fg: "#000000" },
  TASK_STATUS:   { script: "task_ToggleStatus",           file: "closeTask",    label: "[ עדכן סטטוס סגירה ]",    bg: "#00FFFF", fg: "#000000" },
  TASK_REPORT:   { script: "task_EndOfDay",                file: "dailySummary", label: "[ הרץ סיכום יומי ]",      bg: "#00FFFF", fg: "#000000" },
  DEV_SCAN:      { script: "devSync_RunScanButton",       file: "devReport",    label: "[ הרץ דוח מערכת ]",       bg: "#00FFFF", fg: "#000000" },
  DEV_JUMP:      { script: "devSync_NavigateToImpacts",   file: "devJump",      label: "↷ [קפוץ לתא ]",           bg: "#00FFFF", fg: "#000000" },
  DEV_TO_EDITOR: { script: "devSync_SyncToEditor",        file: "devToEditor",  label: "↓ [ סנכרן מהגיט > לעורך >]", bg: "#00FFFF", fg: "#000000" },
  DEV_TO_GIT:    { script: "devSync_SyncToGit",           file: "devToGit",     label: "↑ [ סנכרן מהעורך > לגיט ]", bg: "#00FFFF", fg: "#000000" },
  // [Task #299] התווית "שלח לרופא" ← "שלח לנמען" (גם בני משפחה); אותה פונקציה ואותה תמונה
  SEND_DOCTOR:   { script: "s17_sendInfographicToSelected", file: "sendToDoctor", label: "[ שלח לנמען ]",    bg: "#00ACC1", fg: "#ffffff" },
  // [Task #299] עדכון עותק הצפייה וקישורי הנמענים (R-U) בלי שליחת הודעות — תמונת האינפוגרפיקה הקיימת
  REFRESH_INFO:  { script: "s17_refreshInfographic",     file: "infographic",  label: "[ רענן אינפוגרפיקה ]", bg: "#00ACC1", fg: "#ffffff" },
  FILTER:        { script: "runToggleSheetFilterIcon",    file: "filterSheet",  label: "[ סינון ]",         bg: "#78909C", fg: "#ffffff" }
};

// פונקציות שהיו מוצמדות לאייקונים לפני #290 והוחלפו באייקון משותף —
// אייקון/ציור שמוצמד אליהן נמחק בהרצה (הפונקציות עצמן נשארות כמימוש פנימי)
const SHEET_ICON_LEGACY_SCRIPTS = [
  "runRefreshRowsIconEvents", "runRefreshRowsIconMedicalStatus", "runRefreshIconCodeMap", "task_RefreshList", "task_SessionStart",
  "runS10ViewIconEvents", "showS16Sidebar", "runS15ValidateIcon", "runS10ViewIcon",
  "runQAView", "runS14ViewIconEvents", "runQAIconMedicalStatus",
  "runInfographicIconMedicalStatus", "runInfographicIconMedicalStatus_LAB", "runExpandViewEvents", "task_RunReport"
];

// מפת ההצבה — col = עמודה (1 = A). label/bg/fg בהצבה גוברים על הקטלוג.
// row3Base — צבע רקע לתא בשורה 3 שממנו נוקתה תווית ישנה. noLabels — לא נוגעים בשורה 3.
// colWidths — רוחב עמודות מקובעות (כדי שיישאר מקום לגלילה). iconNotes — הערת הריחוף בשורת האייקונים = שם האייקון.
const SHEET_ICON_PLACEMENT = {
  "ניהול_מיילים": { row3Base: "#37474F", iconNotes: true,
    colWidths: { 1: 100, 2: 115, 3: 95, 4: 90, 5: 190, 6: 100, 7: 100 }, icons: [
    { col: 1,  icon: "EXPAND" },
    { col: 2,  icon: "WHATSAPP" },
    { col: 3,  icon: "GMAIL" },
    { col: 4,  icon: "DRIVE" },
    { col: 5,  icon: "S05" },
    { col: 13, icon: "S06" },
    { col: 14, icon: "S07" },
    { col: 15, icon: "S08" },
    { col: 17, icon: "S09" },
    { col: 18, icon: "QA", label: "[ S11 בקרת סטטוסים ]", bg: "#29B6F6" },
    { col: 19, icon: "S12" },
    { col: 20, icon: "S01" },
    { col: 21, icon: "S02" }
  ]},
  "יומן_אירועים_רפואי": { row3Base: "#CFE2F3", icons: [
    { col: 1, icon: "REFRESH", label: "[ רענן שורות ]" },
    { col: 3, icon: "VERIFY",  label: "[ S10 שערי יומן ותור Claude ]" },
    { col: 4, icon: "QA",      label: "[ S14 חזרות בין מסמכים ]" },
    { col: 5, icon: "INFOGRAPHIC" },
    { col: 6, icon: "S13" },
    { col: 7, icon: "S01" },
    { col: 8, icon: "S02" }
  ]},
  // [Task #197] אותם אייקונים ואותם תאים כמו ביומן הרפואי; בלי אינפוגרפיקה ובלי S13. אימות וחזרות — יחוברו בשלב 3
  "יומן_אירועים_ביטוחי": { row3Base: "#CFE2F3",
    colWidths: { 1: 105, 2: 90, 3: 110, 4: 150 }, icons: [
    { col: 1, icon: "REFRESH", label: "[ רענן שורות ]" },
    { col: 3, icon: "VERIFY" },
    { col: 4, icon: "QA", label: "[ חזרות בין מסמכים ]" },
    { col: 7, icon: "S01" },
    { col: 8, icon: "S02" }
  ]},
  "כיסויי_פוליסה": { row3Base: "#CFE2F3",
    colWidths: { 1: 120, 2: 220 }, icons: [
    { col: 1, icon: "FILTER" },
    { col: 3, icon: "S01" },
    { col: 4, icon: "S02" }
  ]},
  "יומן_מצב_רפואי": { row3Base: "#CFE2F3", icons: [
    { col: 1, icon: "REFRESH", label: "[ רענן שורות ]" },
    { col: 2, icon: "VERIFY",  label: "[ S16 אימות ]" },
    { col: 3, icon: "QA" },
    { col: 4, icon: "INFOGRAPHIC" },
    { col: 5, icon: "S01" },
    { col: 6, icon: "S02" }
  ]},
  "בדיקות_דם": { row3Base: "#FFFFFF", icons: [
    { col: 1, icon: "S15_ENRICH" },
    { col: 2, icon: "VERIFY", label: "[ S16 אימות ]" },
    { col: 3, icon: "S01" },
    { col: 4, icon: "S02" }
  ]},
  "בדיקות_גנטיות": { row3Base: "#FFFFFF", icons: [
    { col: 1, icon: "S15_ENRICH" },
    { col: 2, icon: "VERIFY", label: "[ S16 אימות ]" },
    { col: 3, icon: "S01" },
    { col: 4, icon: "S02" }
  ]},
  "תרופות_קבועות": { row3Base: "#CFE2F3", icons: [
    { col: 1, icon: "S15_ENRICH" },
    { col: 2, icon: "VERIFY", label: "[ S16 אימות ]" },
    { col: 3, icon: "S01" },
    { col: 4, icon: "S02" }
  ]},
  "הנחיות_רפואיות_ומשימות": { row3Base: "#FFFFFF", icons: [
    { col: 1, icon: "S15_ENRICH" },
    { col: 2, icon: "VERIFY", label: "[ S16 אימות ]" },
    { col: 3, icon: "S01" },
    { col: 4, icon: "S02" }
  ]},
  "מיפוי_קודים": { noLabels: true, icons: [   // שורה 3 = שמות בלוקים; forceLabel — תווית רק בתא ריק (B3, C3)
    { col: 1, icon: "REFRESH" },
    { col: 2, icon: "S01", forceLabel: true },
    { col: 3, icon: "S02", forceLabel: true }
  ]},
  "דוגמאות_למידה": { row3Base: "#00FFFF", icons: [
    { col: 1, icon: "SORT_ISSUER" },
    { col: 2, icon: "S01" },
    { col: 3, icon: "S02" }
  ]},
  "דוגמאות_למידה_S10": { row3Base: "#FFFFFF", icons: [
    { col: 1, icon: "S01" },
    { col: 2, icon: "S02" }
  ]},
  // [Task #296] החליף את פרופיל_מטופל (הוסר 07/12/2026) — שליחת האינפוגרפיקה לנמענים שסומנו + סינון
  // [Task #299] + "רענן אינפוגרפיקה" בעמודה B; "שלח לרופא" ← "שלח לנמען"; S01/S02 אחרונים (D-E, 5 עמודות מקובעות)
  "פרופיל_מטופלים_מטפלים": { row3Base: "#FFFFFF", icons: [
    { col: 1, icon: "SEND_DOCTOR" },
    { col: 2, icon: "REFRESH_INFO" },
    { col: 3, icon: "FILTER" },
    { col: 4, icon: "S01" },
    { col: 5, icon: "S02" }
  ]},
  "ניהול_מיילים_ארכיון": { row3Base: "#FFFFFF", icons: [
    { col: 1, icon: "S01" },
    { col: 2, icon: "S02" }
  ]},
  "ניהול_משימות": { row3Base: "#FFFFFF", icons: [
    { col: 1, icon: "REFRESH", label: "[ רענן משימות ]", bg: "#00FFFF", fg: "#000000" },
    { col: 2, icon: "TASK_PRIORITY" },
    { col: 3, icon: "TASK_STATUS" },
    { col: 4, icon: "TASK_REPORT" },
    { col: 5, icon: "S01" },
    { col: 6, icon: "S02" }
  ]},
  "מסנכרן_קבצים": { row3Base: "#FFFFFF", icons: [
    { col: 1,  icon: "DEV_SCAN" },
    { col: 2,  icon: "DEV_JUMP" },
    { col: 4,  icon: "DEV_TO_EDITOR" },
    { col: 11, icon: "DEV_TO_GIT" },
    { col: 12, icon: "S01" },
    { col: 13, icon: "S02" }
  ]}
};

// [Task #296] אייקון "סינון" — הפעלה/כיבוי של המסנן המובנה של הגליון על טבלת הנתונים
// (משורת הכותרות לפי SHEET_CONFIG ועד השורה והעמודה האחרונות). כללי — לכל גליון שמוגדר
// ב-SHEET_CONFIG. מסנן קיים — מוסר (הנתונים לא משתנים, רק ההסתרה מתבטלת). לא כותב נתונים.
function runToggleSheetFilterIcon() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getActiveSheet();
    const name  = sheet.getName();
    const cfg   = SHEET_CONFIG[name];
    if (!cfg) {
      ss.toast("לגליון " + name + " אין הגדרה ב-SHEET_CONFIG — הסינון לא הופעל", "סינון", 5);
      return;
    }
    const existing = sheet.getFilter();
    if (existing) {
      existing.remove();
      ss.toast("הסינון הוסר — כל השורות מוצגות", "סינון", 4);
      return;
    }
    const lastRow = Math.max(sheet.getLastRow(), cfg.HEADER_ROW + 1);
    const lastCol = sheet.getLastColumn();
    sheet.getRange(cfg.HEADER_ROW, 1, lastRow - cfg.HEADER_ROW + 1, lastCol).createFilter();
    ss.toast("הסינון הופעל — לחיצה על החץ בכותרת עמודה: סינון לפי ערכים או חיפוש טקסט", "סינון", 6);
  } catch (e) {
    Logger.log("[Filter] שגיאה ב-runToggleSheetFilterIcon: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה בסינון: " + e.message);
  }
}

// [Task #296] "מצב הוספה" — בחירה מרובה ברשימה נפתחת (גוגל אינה מאפשרת להפעיל בחירה מרובה מקוד).
// טריגר פשוט onEdit: רץ בכל עריכה בקובץ, ויוצא מיד אם זה לא גליון ועמודה שמוגדרים כאן.
// בחירת ערך מהרשימה בתא שכבר יש בו ערך — הערך מתווסף עם פסיק; ערך שכבר קיים בתא — מוסר.
// תא ריק — הערך נכתב כרגיל; מחיקת התא (Delete) — מנקה כרגיל; הקלדה ידנית עם פסיק — לא נוגעים.
// הערך הקודם: e.oldValue, ואם גוגל לא מעבירה אותו (קורה ברשימה נפתחת) — מהזיכרון שנשמר בעריכה
// הקודמת של אותו תא (מאפייני המסמך, מפתח לפי גליון ותא). הזיכרון מתעדכן בכל עריכה בעמודות האלה.
const MULTI_SELECT_COLUMNS = {
  "פרופיל_מטופלים_מטפלים": ["Specialties", "Body_Systems"]
};

function onEdit(e) {
  // [Task #213] הלוגיקה הקודמת (גליון ניסוי) — עברה לכאן מ-QA_Tests.gs (onEdit_DL_Task213), אם עדיין קיימת
  try {
    if (typeof _labJournal_autoFillClassificationCode === "function") _labJournal_autoFillClassificationCode(e);
  } catch (err) {
    Logger.log("[onEdit] שגיאה ב-_labJournal_autoFillClassificationCode: " + err.toString());
  }

  // [Task #296] מצב הוספה
  try {
    if (!e || !e.range) return;
    const sheet = e.range.getSheet();
    const names = MULTI_SELECT_COLUMNS[sheet.getName()];
    if (!names) return;
    if (e.range.getNumRows() !== 1 || e.range.getNumColumns() !== 1) return;
    const cfg = SHEET_CONFIG[sheet.getName()];
    if (!cfg || e.range.getRow() < cfg.FIRST_DATA_ROW) return;
    const header = sheet.getRange(cfg.HEADER_ROW, e.range.getColumn()).getValue();
    if (names.indexOf(header) === -1) return;

    const props = PropertiesService.getDocumentProperties();
    const key   = "MS|" + sheet.getSheetId() + "|" + e.range.getA1Notation();
    const added = (e.value === undefined || e.value === null) ? "" : String(e.value).trim();
    const old   = (e.oldValue !== undefined && e.oldValue !== null)
      ? String(e.oldValue).trim() : (props.getProperty(key) || "").trim();

    let result = added;
    if (added && old && added.indexOf(",") === -1) {
      const items = old.split(",").map(function(s) { return s.trim(); }).filter(function(s) { return s; });
      const pos = items.indexOf(added);
      if (pos === -1) items.push(added); else items.splice(pos, 1);
      result = items.join(", ");
      if (result !== added) e.range.setValue(result);
    }
    if (result) props.setProperty(key, result); else props.deleteProperty(key);
  } catch (err) {
    Logger.log("[onEdit] שגיאה במצב הוספה: " + err.toString());
  }
}

// ── הרצה ──────────────────────────────────────────────────────────

function setupSheetStructureTrial() {
  setupSheetStructure(SHEET_STRUCTURE_TRIAL_SHEET);
}

// [Task #290] הרצה על כל הגליונות — עם שמירת התקדמות: מגבלת הריצה של גוגל היא 6 דקות,
// ולכן אחרי SHEET_STRUCTURE_TIME_LIMIT_MS נעצרים בין גליונות, שומרים את הגליון הבא
// במאפייני הסקריפט, ובהרצה הבאה ממשיכים ממנו. בסיום מלא — ההתקדמות נמחקת.
const SHEET_STRUCTURE_TIME_LIMIT_MS = 4 * 60 * 1000;
const SHEET_STRUCTURE_RESUME_KEY    = "SHEET_STRUCTURE_NEXT_INDEX";

function setupSheetStructureAll() {
  const props = PropertiesService.getScriptProperties();
  const names = Object.keys(SHEET_ICON_PLACEMENT);
  let i = parseInt(props.getProperty(SHEET_STRUCTURE_RESUME_KEY) || "0", 10);
  if (isNaN(i) || i < 0 || i >= names.length) i = 0;
  if (i > 0) Logger.log("[Structure] ▶️ ממשיך מהגליון: " + names[i] + " (" + (i + 1) + "/" + names.length + ")");

  const started   = Date.now();
  const blobCache = {};
  for (; i < names.length; i++) {
    if (Date.now() - started > SHEET_STRUCTURE_TIME_LIMIT_MS) {
      props.setProperty(SHEET_STRUCTURE_RESUME_KEY, String(i));
      Logger.log("[Structure] ⏸️ נעצר לפני מגבלת הזמן — הרץ שוב את setupSheetStructureAll להמשך מהגליון: " + names[i]);
      return;
    }
    setupSheetStructure(names[i], blobCache);
  }
  props.deleteProperty(SHEET_STRUCTURE_RESUME_KEY);
  Logger.log("[Structure] ✅ הסתיים — " + names.length + " גליונות");
}

function setupSheetStructure(sheetName, blobCache) {
  const tag = "[Structure] " + sheetName + " — ";
  blobCache = blobCache || {};
  try {
    const cfg       = SHEET_CONFIG[sheetName];
    const placement = SHEET_ICON_PLACEMENT[sheetName];
    if (!cfg || SHEET_ICON_GROUPS.indexOf(cfg.GROUP) === -1) {
      Logger.log(tag + "⛔ לא מנוהל (אין ב-SHEET_CONFIG או קבוצה לא מנוהלת) — דילוג");
      return;
    }
    if (!placement) {
      Logger.log(tag + "⛔ אין מפת הצבה — דילוג");
      return;
    }
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
    if (!sheet) {
      Logger.log(tag + "❌ הגליון לא נמצא");
      return;
    }

    // 1. מחיקת אייקונים וציורים ששייכים לקטלוג בלבד
    const owned = _sheetStructure_ownedScripts();
    let removedImages = 0, keptImages = 0, removedDrawings = 0;
    sheet.getImages().forEach(function(img) {
      let script = "";
      try { script = img.getScript() || ""; } catch (err) { script = ""; }
      let alt = "";
      try { alt = img.getAltTextTitle() || ""; } catch (err) { alt = ""; }
      const cell = img.getAnchorCell();
      // שארית של הרצה שנקטעה: תמונה בשורת האייקונים בלי פונקציה ובלי תיאור
      const orphan = (script === "" && alt === "" && cell.getRow() === SHEET_ICON_ROW);
      if (owned[script] || owned[alt] || orphan) {
        if (orphan) Logger.log(tag + "🗑️ שארית הרצה קודמת הוסרה: " + cell.getA1Notation());
        img.remove();
        removedImages++;
      } else {
        keptImages++;
        Logger.log(tag + "ℹ️ תמונה לא מהקטלוג נשארה: " + cell.getA1Notation() + " | script='" + script + "' | alt='" + alt + "'");
      }
    });
    sheet.getDrawings().forEach(function(dr) {
      let action = "";
      try { action = dr.getOnAction() || ""; } catch (err) { action = ""; }
      if (owned[action]) {
        Logger.log(tag + "🗑️ ציור הוסר: " + action);
        dr.remove();
        removedDrawings++;
      } else {
        Logger.log(tag + "ℹ️ ציור לא מהקטלוג נשאר: onAction='" + action + "'");
      }
    });
    SpreadsheetApp.flush();

    // 2. קיבוע שורות ועמודות לפי SHEET_CONFIG
    sheet.setFrozenRows(cfg.FROZEN_ROWS);
    Object.keys(placement.colWidths || {}).forEach(function(c) {
      sheet.setColumnWidth(Number(c), placement.colWidths[c]);
    });
    sheet.setFrozenColumns(cfg.FROZEN_COLS || 0);

    // 3. גובה שורת האייקונים
    if (sheet.getRowHeight(SHEET_ICON_ROW) < SHEET_ICON_MIN_ROW_HEIGHT) {
      sheet.setRowHeight(SHEET_ICON_ROW, SHEET_ICON_MIN_ROW_HEIGHT);
    }
    const iconSize = Math.max(30, sheet.getRowHeight(SHEET_ICON_ROW) - 4);

    // 4. ניקוי תוויות אייקונים ישנות בשורה 3 (רק בעמודות שלא מקבלות אייקון)
    const placedCols = {};
    placement.icons.forEach(function(p) { placedCols[p.col] = true; });
    let clearedLabels = 0;
    if (!placement.noLabels) {
      const lastCol = Math.max(sheet.getLastColumn(), 1);
      const row3 = sheet.getRange(SHEET_ICON_LABEL_ROW, 1, 1, lastCol).getValues()[0];
      row3.forEach(function(val, i) {
        const col = i + 1;
        if (placedCols[col]) return;
        if (/^\s*(?:[↷↓↑]\s*)?\[/.test(String(val || ""))) {
          sheet.getRange(SHEET_ICON_LABEL_ROW, col).clearContent().setBackground(placement.row3Base || "#FFFFFF");
          clearedLabels++;
        }
      });
    }

    // 5. הצבת האייקונים ותוויות
    let placed = 0;
    placement.icons.forEach(function(p) {
      const def = SHEET_ICON_CATALOG[p.icon];
      try {
        if (!def) throw new Error("אייקון לא בקטלוג: " + p.icon);
        const fileId = SHEET_ICON_FILES[def.file];
        if (!blobCache[fileId]) blobCache[fileId] = DriveApp.getFileById(fileId).getBlob();
        const offsetX = Math.max(0, Math.floor((sheet.getColumnWidth(p.col) - iconSize) / 2));

        const img = sheet.insertImage(blobCache[fileId].copyBlob(), p.col, SHEET_ICON_ROW);
        img.setAltTextTitle(def.script);
        img.assignScript(def.script);
        img.setWidth(iconSize);
        img.setHeight(iconSize);
        img.setAnchorCell(sheet.getRange(SHEET_ICON_ROW, p.col));
        img.setAnchorCellXOffset(offsetX);
        img.setAnchorCellYOffset(2);

        if (!placement.noLabels || p.forceLabel) {
          sheet.getRange(SHEET_ICON_LABEL_ROW, p.col)
            .setValue(p.label || def.label)
            .setBackground(p.bg || def.bg)
            .setFontColor(p.fg || def.fg)
            .setFontWeight("bold")
            .setFontSize(9)
            .setHorizontalAlignment("center")
            .setVerticalAlignment("middle");
        }
        placed++;
      } catch (err) {
        Logger.log(tag + "❌ " + p.icon + " בעמודה " + p.col + " — " + err.message);
      }
    });

    // 6. הערות ריחוף — הישנות (שמות ועמודות קודמים) נמחקות, ולכל אייקון נכתב שמו
    if (placement.iconNotes) {
      sheet.getRange(SHEET_ICON_ROW, 1, 1, sheet.getLastColumn()).clearNote();
      placement.icons.forEach(function(p) {
        const label = p.label || (SHEET_ICON_CATALOG[p.icon] || {}).label || "";
        sheet.getRange(SHEET_ICON_ROW, p.col).setNote(label.replace(/[\[\]]/g, "").trim());
      });
    }
    SpreadsheetApp.flush();

    Logger.log(tag + "✅ הוצבו " + placed + "/" + placement.icons.length +
      " | נמחקו: " + removedImages + " תמונות, " + removedDrawings + " ציורים" +
      " | נשארו (לא מהקטלוג): " + keptImages +
      " | תוויות ישנות נוקו: " + clearedLabels +
      " | קיבוע: " + cfg.FROZEN_ROWS + " שורות, " + (cfg.FROZEN_COLS || 0) + " עמודות");

  } catch (e) {
    Logger.log(tag + "❌ שגיאה: " + e.toString());
  }
}

function _sheetStructure_ownedScripts() {
  const owned = {};
  Object.keys(SHEET_ICON_CATALOG).forEach(function(k) { owned[SHEET_ICON_CATALOG[k].script] = true; });
  SHEET_ICON_LEGACY_SCRIPTS.forEach(function(s) { owned[s] = true; });
  return owned;
}

// [Task #257] עדכון התוויות בשורה 3 בלבד, לפי SHEET_ICON_PLACEMENT — בלי למחוק ולהציב אייקונים. הרצה מהעורך, בטוחה
// להרצה חוזרת.
function updateSheetIconLabels() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let changed = 0;
  Object.keys(SHEET_ICON_PLACEMENT).forEach(function(name) {
    const placement = SHEET_ICON_PLACEMENT[name];
    const sheet     = ss.getSheetByName(name);
    if (!sheet) { Logger.log("[Labels] ❌ " + name + " — הגליון לא נמצא"); return; }
    placement.icons.forEach(function(p) {
      if (placement.noLabels && !p.forceLabel) return;
      const label = p.label || SHEET_ICON_CATALOG[p.icon].label;
      const cell  = sheet.getRange(SHEET_ICON_LABEL_ROW, p.col);
      const old   = String(cell.getValue() || "");
      if (old === label) return;
      cell.setValue(label);
      changed++;
      Logger.log("[Labels] " + name + " " + cell.getA1Notation() + ": " + (old || "(ריק)") + " ← " + label);
    });
  });
  Logger.log("[Labels] ✅ הסתיים — עודכנו " + changed + " תוויות");
}

// מה ירוץ לפי מיקום הסמן: שורת נתונים = המסמך של השורה; שורות 1-4 = אצווה (S09, S13)
function _sheetAction_scopeText(sheet, batchText) {
  const row   = sheet.getActiveCell().getRow();
  const first = SHEET_CONFIG[sheet.getName()].FIRST_DATA_ROW;
  return row >= first ? "ירוץ: המסמך של שורה " + row + " בלבד." : "⚠️ ירוץ: אצווה — " + batchText + ".";
}

// ── אייקונים משותפים לפי סוג פעולה — מזהים את הגליון הפעיל ─────────

function runRefreshIcon() {
  const name = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet().getName();
  switch (name) {
    case MEDICAL_EVENTS_SHEET_NAME: runRefreshRowsIconEvents();        return;
    case MEDICAL_STATUS_SHEET_NAME: runRefreshRowsIconMedicalStatus(); return;
    case INSURANCE_EVENTS_SHEET_NAME: runRefreshRowsIconInsurance();   return; // [Task #197]
    case CODE_MAP_SHEET_NAME:       runRefreshIconCodeMap();           return;
    case "ניהול_משימות":
      if (typeof task_RefreshList === "function") { task_RefreshList(); return; }
      break;
  }
  _sheetAction_notAvailable("רענן", name);
}

function runVerifyIcon() {
  const name = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet().getName();
  switch (name) {
    case MEDICAL_EVENTS_SHEET_NAME: runS10ViewIconEvents(); return;
    case MEDICAL_STATUS_SHEET_NAME:
      if (typeof showS16Sidebar === "function") { showS16Sidebar(); return; }
      break;
    case "בדיקות_דם":
    case "בדיקות_גנטיות":
    case "תרופות_קבועות":
    case "הנחיות_רפואיות_ומשימות":
      runS15ValidateIcon(); return;
  }
  _sheetAction_notAvailable("אימות", name);
}

function runQAIcon() {
  const name = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet().getName();
  switch (name) {
    case VIEW_SHEET_NAME:           runQAView();              return;
    case MEDICAL_EVENTS_SHEET_NAME: runS14ViewIconEvents();   return;
    case MEDICAL_STATUS_SHEET_NAME: runQAIconMedicalStatus(); return;
  }
  _sheetAction_notAvailable("QA", name);
}

function _sheetAction_notAvailable(actionLabel, sheetName) {
  Logger.log("[Structure] פעולה '" + actionLabel + "' לא מוגדרת לגליון: " + sheetName);
  SpreadsheetApp.getUi().alert("הפעולה \"" + actionLabel + "\" לא מוגדרת לגליון " + sheetName + ".");
}