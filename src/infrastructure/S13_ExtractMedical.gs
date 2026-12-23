/**
 * @file        S13_ExtractMedical.gs
 * @version     1.16.0 | @updated 23/12/2026 20:35 | @service S13
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S13_ExtractMedical.gs
 * @description שירות חילוץ עמוק. קורא שורות מוכנות (Validation_Status="מאומת" או "עבר בדיקות", Extraction_Status ריק)
 *              מיומן_אירועים_רפואי, מקבץ לפי File_ID — קריאת Gemini אחת לכל מסמך — ומפצל ל-5 גליונות
 *              היעד לפי Routing_Category (S13_TARGET_SHEETS). מבוסס קודם על תוכן שורות היומן; בניסיון חוזר
 *              (תשובה חלקית / ריקה) נשלח המסמך המקורי (PDF / תמונה עד 15MB), וטקסט ה-TXT של S06 רק אם המקור
 *              לא זמין. בבדיקה גנטית ובבדיקת דם המסמך המקורי מצורף כבר בקריאה הראשונה.
 *              לפי סוג השורה:
 *              מצב רפואי / כללי — רשימת ממצאים (Findings), שורה לכל ממצא עם קודי קטלוג (איבר, אירוע,
 *                התמחות, חומרה, אבחנה, ודאות, מצב וצד איבר), מונח בינלאומי קצר, גודל וסיבה; כל קוד מאומת
 *                מול מיפוי_קודים לפני כתיבה (Record_Status="חדש"); בדיקה תקינה → SEV5 / DX15 / CRT2;
 *                מחלת רקע → חומרה ריקה ו-CRT4; אבחנה (A8) — מצב קליני Item_Status; רגישות (A7) — קוד
 *                החומר (ATC) ותגובה; היסטוריה ורקע (A9: משפחה, אורח חיים, חיסון, מכשור) — סטטוס וקרבה.
 *              ניתוח — שורה אחת, Primary_Diagnosis = שם הניתוח, מצב וצד האיבר שנותח.
 *              בדיקת דם — שורה לכל תוצאה (ערך מספרי, יחידה, טווח, סוג דגימה); מערכת, LOINC ופאנל — ריקים
 *                להעשרה ב-S15.
 *              בדיקה גנטית — שורה לכל תכונה (פאנל, ממצא, משמעות, נטייה בסולם סגור, המלצה, גן / וריאנט /
 *                גנוטיפ / ACMG); מערכת, קוד תכונה ופאנל — ריקים להעשרה ב-S15.
 *              מרשם תרופה / הנחיה — מערכת גוף קבועה או דינמית (S13_BODY_SYSTEMS, SYS00-SYS14).
 *              למידת קודים — עד 150 שורות שאומתו ב-S16 ביומן_מצב_רפואי נשלחות בפרומפט כדוגמאות (בלי
 *              שורות המסמך הנוכחי). מערכת שאומתה ב-S10 גוברת על SYS00 / קוד לא תקין מ-Gemini (לא ב-A9).
 *              תשובת Gemini — responseMimeType JSON; מערך ישיר נעטף ל-{results} (wrapResults ב-_s13_callGemini).
 *              הגנה מהרצה כפולה: LockService (tryLock 3 שניות) ב-runS13.
 *              רק מה שכתוב במסמך: סיכום השורה + הציטוט (E + M) הם הראיה לסטטוס קליני, צד ומצב איבר, מינון, סיבה
 *              ותאריך התחלה. ציוד רפואי, מרשם שבוטל ופריט "לא בוצע" — נשארים ביומן בלבד.
 *              אצווה (_s13_runBatch) עוצרת לפני מגבלת הזמן (S13_BATCH_MAX_MS); הרצה חוזרת ממשיכה מהמסמך הבא.
 *              ניסיון חוזר משלים רק שורות שחסרות בתשובה הראשונה.
 * @impacts     יומן_אירועים_רפואי: קריאה (A-M, File_ID בעמודה L), כתיבה — Extraction_Status (I) בלבד:
 *              "חולץ" / "ציוד" / "לא נכתב". ניהול_מיילים: צריכת הטוקנים נוספת לתעודת הזהות (Z, שדה s13).
 *              כתיבה (שורות חדשות בלבד, בכתיבה מרוכזת, לא דורס): יומן_מצב_רפואי (32 עמודות — S_Row ו-
 *              Secondary_Organs נשארים ריקים), בדיקות_דם (19), בדיקות_גנטיות (17), תרופות_קבועות,
 *              הנחיות_רפואיות_ומשימות.
 *              קריאה בלבד: ניהול_מיילים (TXT_URL, גיבוי); יומן_מצב_רפואי — שורות Record_Status="מאומת"
 *              (דוגמאות, לפי שמות הכותרות בשורה 4); מיפוי_קודים — בלוקי איברים, אירוע (כולל A9 E57:H61),
 *              התמחות, חומרה, אבחנה, ודאות (CRT4), מצב איבר AD-AH, צד AI-AM ותרופות BA (S13_ALLERGEN_MAP_FIRST_COL
 *              = 53) — דרך _s16_readCatalogBlock (S16_ValidateMedicalStatus.gs, עם בדיקת typeof; לא זמינה →
 *              חילוץ בלי קודים); Drive — המסמך המקורי לפי File_ID.
 *              תלויות: S16_ValidateMedicalStatus.gs (_s16_readCatalogBlock, S16_ORGAN_STATE/SIDE_MAP_FIRST_COL),
 *              ViewEngine.gs (refreshMedicalStatusRows מחשב את S_Row), S06 (TXT).
 * @callers     runS13ViewIconEvents (ViewEngine.gs, אייקון בעמודה F ביומן_אירועים_רפואי)
 * @functions   runS13 | _s13_checkRow | _s13_getEligibleGroups | _s13_processSingleRow |
 *              _s13_processBatch | _s13_getSchemaBlock | _s13_fetchTxtUrlByFileId |
 *              _s13_fetchTxtContent | _s13_buildPrompt | _s13_normalizeDate |
 *              _s13_callGemini | _s13_buildRowValues | _s13_writeExtractedRow |
 *              _s13_processGroup | _s13_loadCatalog | _s13_validateCode | _s13_toNumber |
 *              _s13_fetchOriginalPart | _s13_genTendency | _s13_loadVerifiedExamples | _s13_runBatch |
 *              _s13_parseJson | _s13_saveUsage | _s13_notPerformed | _s13_itemStatus | _s13_isSupply |
 *              _s13_strengthOf | _s13_drugDosage | _s13_drugFrequency | _s13_dateInEvidence |
 *              _s13_reasonInEvidence | _s13_sideCode | _s13_organStateCode | _s13_measureKey | _s13_existingMeasures
 * @changes     [v1.16.0] Task #293 (+ #298, #222) — רק מה שכתוב במסמך, אצווה עם עצירת זמן, טוקנים
 */
const S13_SOURCE_SHEET = "יומן_אירועים_רפואי";

// מיפוי Routing_Category (מהאנום הסגור בן 7 הערכים) → גליון יעד
const S13_TARGET_SHEETS = {
  "בדיקת דם":              "בדיקות_דם",
  "בדיקה גנטית":           "בדיקות_גנטיות",
  "מרשם תרופה":            "תרופות_קבועות",
  "מצב רפואי":             "יומן_מצב_רפואי",
  "ניתוח/פעולה רפואית":    "יומן_מצב_רפואי",
  "הנחיה":                 "הנחיות_רפואיות_ומשימות",
  "כללי":                  "יומן_מצב_רפואי"
};

// [Task #188] מיפוי מערכות גוף — Enum סגור, קוד היררכי (SYS00-SYS14),
// מסודר לפי שכבות (מבנה→תנועה→כיסוי→בקרה→הובלה/הגנה→מערכות איבר→מולקולרי).
// הקוד הוא הערך שנכתב בפועל לתא Medical_System (לא הטקסט) — אמין יותר
// למיפוי ויזואלי עתידי (אווטאר/אינפוגרפיקה). nameHe/nameEn לתצוגה בלבד.
const S13_BODY_SYSTEMS = {
  "SYS00": { nameHe: "מערכת כללית",         nameEn: "General System"        },
  "SYS01": { nameHe: "מערכת השלד",          nameEn: "Skeletal System"       },
  "SYS02": { nameHe: "מערכת השרירים",       nameEn: "Muscular System"       },
  "SYS03": { nameHe: "מערכת הכסות",         nameEn: "Integumentary System"  },
  "SYS04": { nameHe: "מערכת העצבים",        nameEn: "Nervous System"        },
  "SYS05": { nameHe: "המערכת האנדוקרינית",  nameEn: "Endocrine System"      },
  "SYS06": { nameHe: "מערכת הדם וכלי הדם",  nameEn: "Cardiovascular System" },
  "SYS07": { nameHe: "מערכת הלימפה",        nameEn: "Lymphatic System"      },
  "SYS08": { nameHe: "מערכת החיסון",        nameEn: "Immune System"         },
  "SYS09": { nameHe: "מערכת הנשימה",        nameEn: "Respiratory System"    },
  "SYS10": { nameHe: "מערכת העיכול",        nameEn: "Digestive System"      },
  "SYS11": { nameHe: "מערכת השתן",          nameEn: "Urinary System"        },
  "SYS12": { nameHe: "מערכת הרבייה",        nameEn: "Reproductive System"   },
  "SYS13": { nameHe: "מערכות החישה",        nameEn: "Sensory Systems"       },
  "SYS14": { nameHe: "מערכת הגנים",         nameEn: "Genetic System"        }
};

// ══════════════════════════════════════════════════════════════════
// נקודת כניסה — מנגנון דואלי (שורה בודדת / אצווה), בדומה ל-runS09
// ══════════════════════════════════════════════════════════════════

function runS13() {
  const lock = LockService.getScriptLock();
  const hasLock = lock.tryLock(3000);

  if (!hasLock) {
    SpreadsheetApp.getUi().alert("⏳ S13 כבר רץ כרגע (הרצה מקבילה). נסה שוב בעוד רגע.");
    return;
  }

  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(S13_SOURCE_SHEET);

    if (!sheet) {
      SpreadsheetApp.getUi().alert("❌ גליון '" + S13_SOURCE_SHEET + "' לא נמצא.");
      return;
    }

    const activeRow = sheet.getActiveCell().getRow();
    const firstDataRow = (SHEET_CONFIG[S13_SOURCE_SHEET] && SHEET_CONFIG[S13_SOURCE_SHEET].FIRST_DATA_ROW) || 5;

    if (activeRow >= firstDataRow) {
      _s13_processSingleRow(ss, sheet, activeRow);
    } else {
      _s13_processBatch(ss, sheet);
    }
  } finally {
    lock.releaseLock();
  }
}

// ══════════════════════════════════════════════════════════════════
// בדיקת תנאי סף לשורה בודדת ביומן_אירועים_רפואי
// ══════════════════════════════════════════════════════════════════

// [Task #293 רכיב 5] סטטוסים שמותר לחלץ: "מאומת" (אדם / Claude) ו"עבר בדיקות" (שערי היומן, S09)
const S13_READY_STATUSES = ["מאומת", "עבר בדיקות"];

function _s13_checkRow(sheet, row) {
  const validationStatus  = sheet.getRange(row, 8).getValue(); // H = Validation_Status
  const extractionStatus  = sheet.getRange(row, 9).getValue(); // I = Extraction_Status

  if (S13_READY_STATUSES.indexOf(validationStatus) === -1) {
    return {
      valid: false,
      reason: "🟡 שורה " + row + " עדיין לא אומתה\n\n" +
        "עמודה H (Validation_Status) = \"" + (validationStatus || "ריק") + "\". לא ניתן לחלץ שורה שלא אומתה — " +
        "יש לאשר קודם (כפתור [S10 אימות])."
    };
  }
  if (extractionStatus) {
    return {
      valid: false,
      reason: "🔴 שורה " + row + " חסומה — כבר חולצה!\n\n" +
        "עמודה I (Extraction_Status) = '" + extractionStatus + "'. לא ניתן לחלץ שורה שכבר חולצה — " +
        "פעולה כזו הייתה יוצרת כפילות נתונים בגליונות המשניים. לחילוץ מחדש יש לאפס ידנית את התא בעמודה I."
    };
  }
  return { valid: true };
}

// ══════════════════════════════════════════════════════════════════
// סריקת כל הגליון, בחירת שורות זכאיות, קיבוץ לפי File_ID
// מחזיר: [{ fileId: "...", rows: [{ row: 6, routingCategory: "...", ... }, ...] }, ...]
// ══════════════════════════════════════════════════════════════════

function _s13_getEligibleGroups(sheet) {
  const firstDataRow = (SHEET_CONFIG[S13_SOURCE_SHEET] && SHEET_CONFIG[S13_SOURCE_SHEET].FIRST_DATA_ROW) || 5;
  const lastRow = sheet.getLastRow();
  if (lastRow < firstDataRow) return [];

  const numRows = lastRow - firstDataRow + 1;
  const data = sheet.getRange(firstDataRow, 1, numRows, 13).getValues(); // A:M

  const groupsByFileId = {};

  data.forEach(function(rowData, idx) {
    const rowNum            = firstDataRow + idx;
    const eventDate          = rowData[0];
    const eventType          = rowData[1];
    const medicalSystem      = rowData[2];
    const issuer             = rowData[3];
    const summary            = rowData[4];
    const routingCategory    = rowData[5];
    const validationStatus   = rowData[7];
    const extractionStatus   = rowData[8];
    const fileId              = rowData[11]; // L = File_ID (הועבר מ-G)
    const citation            = rowData[12]; // M = Source_Citation ([Task #293] ראיה — מה כתוב במסמך)

    if (S13_READY_STATUSES.indexOf(validationStatus) === -1 || extractionStatus) return;
    if (!fileId) return;

    if (!groupsByFileId[fileId]) {
      groupsByFileId[fileId] = { fileId: fileId, rows: [] };
    }

    groupsByFileId[fileId].rows.push({
      row:             rowNum,
      eventDate:       eventDate,
      eventType:       eventType,
      medicalSystem:   medicalSystem,
      issuer:          issuer,
      summary:         summary,
      citation:        citation,
      validated:       validationStatus === "מאומת", // אדם / Claude אישרו; אחרת — עבר בדיקות קוד בלבד
      routingCategory: routingCategory
    });
  });

  return Object.keys(groupsByFileId).map(function(key) { return groupsByFileId[key]; });
}

// ══════════════════════════════════════════════════════════════════
// עיבוד שורה בודדת — מאתר את כל הקבוצה (אותו File_ID) ומעבד אותה כולה
// ══════════════════════════════════════════════════════════════════

function _s13_processSingleRow(ss, sheet, row) {
  const check = _s13_checkRow(sheet, row);
  if (!check.valid) {
    SpreadsheetApp.getUi().alert(check.reason);
    return;
  }

  const fileId = sheet.getRange(row, 12).getValue(); // L = File_ID (הועבר מ-G)
  const groups = _s13_getEligibleGroups(sheet);
  const group  = groups.filter(function(g) { return g.fileId === fileId; })[0];

  if (!group) {
    SpreadsheetApp.getUi().alert("⚠️ לא נמצאה קבוצת שורות זכאיות עבור File_ID: " + fileId);
    return;
  }
Logger.log("[S13] עיבוד שורה בודדת — File_ID: " + fileId + " | " + group.rows.length + " שורות בקבוצה");
  const result = _s13_processGroup(ss, sheet, group);
  // [Task #281] ההודעה מציגה בנפרד שורות מקור שחולצו ושורות יעד שנכתבו בפועל
  SpreadsheetApp.getUi().alert(
    result.success
      ? ("✅ הושלם — חולצו " + result.written + " שורות מקור | נכתבו " + result.targetRows + " שורות לגליונות היעד" + (result.failed ? (" | נכשלו: " + result.failed) : "") +
         (result.supplies ? (" | ציוד רפואי (לא נכתב): " + result.supplies) : "") +
         (result.duplicates ? (" | מדידות שכבר קיימות (לא נכתבו): " + result.duplicates) : "") +
         (result.skipped ? (" | בוטל / לא בוצע (לא נכתב): " + result.skipped) : ""))
      : result.retry
        ? "⏸ עומס זמני ב-Gemini — לא נכתב דבר. להריץ שוב בעוד דקה."
        : ("❌ החילוץ נכשל — 0 שורות נכתבו. בדוק Logger לפירוט.")
  );
}

// ══════════════════════════════════════════════════════════════════
// עיבוד אצווה — כל הקבוצות הזכאיות בגליון
// ══════════════════════════════════════════════════════════════════

// [Task #293] עצירה לפני מגבלת 6 הדקות של גוגל. מסמך שהתחיל — מסתיים; הרצה חוזרת ממשיכה מהמסמך הבא,
// כי שורה שחולצה כבר מסומנת בעמודה I
const S13_BATCH_MAX_MS = 210000;

function _s13_processBatch(ss, sheet) {
  const b = _s13_runBatch(ss, sheet);
  if (b.total === 0) {
    SpreadsheetApp.getUi().alert("אין שורות שממתינות לחילוץ ביומן.");
    return;
  }
  SpreadsheetApp.getUi().alert(
    (b.remaining ? "⏸ האצווה נעצרה — נשארו " + b.remaining + " מסמכים. " + (b.retry ? "עומס זמני ב-Gemini, להריץ שוב בעוד דקה." : "להריץ שוב להמשך.")
                 : "✅ האצווה הושלמה") + "\n\n" +
    "מסמכים: " + b.done + " מתוך " + b.total + "\n" +
    "שורות מקור שחולצו: " + b.written + " | שורות יעד: " + b.targetRows + " | נכשלו: " + b.failed +
    (b.supplies ? "\nציוד רפואי (לא נכתב): " + b.supplies : "") +
    (b.duplicates ? "\nמדידות שכבר קיימות (לא נכתבו): " + b.duplicates : "") +
    (b.skipped ? "\nבוטל / לא בוצע (לא נכתב): " + b.skipped : "")
  );
}

// ליבת האצווה — בלי הודעות מסך (מתאימה גם להרצה מתוזמנת). הקטלוג נטען פעם אחת לכל ההרצה
function _s13_runBatch(ss, sheet) {
  const t0     = Date.now();
  const groups = _s13_getEligibleGroups(sheet);
  const out    = { total: groups.length, done: 0, remaining: 0, retry: false,
                   written: 0, targetRows: 0, failed: 0, supplies: 0, duplicates: 0, skipped: 0 };
  Logger.log("[S13] אצווה — נמצאו " + groups.length + " קבוצות (File_ID) זכאיות לחילוץ");
  const catalog = groups.length ? _s13_loadCatalog() : null;

  for (let k = 0; k < groups.length; k++) {
    if (k > 0 && Date.now() - t0 > S13_BATCH_MAX_MS) break;
    Logger.log("[S13] File_ID: " + groups[k].fileId + " | " + groups[k].rows.length + " שורות");
    const result = _s13_processGroup(ss, sheet, groups[k], catalog);
    SpreadsheetApp.flush();
    if (result.retry) { out.retry = true; break; }
    out.done++;
    ["written", "targetRows", "failed", "supplies", "duplicates", "skipped"].forEach(function(key) { out[key] += result[key]; });
  }
  out.remaining = out.total - out.done;
  Logger.log("[S13] אצווה — " + JSON.stringify(out) + " | " + Math.round((Date.now() - t0) / 1000) + " שניות");
  return out;
}
// ══════════════════════════════════════════════════════════════════
// [Task #188] קונפיגורציית Gemini — זהה ל-S09 (תיקוני #180)
// ══════════════════════════════════════════════════════════════════

const S13_GEMINI_MODEL = "gemini-2.5-flash";

// ══════════════════════════════════════════════════════════════════
// בלוק סכימה — השדות המדויקים שנדרשים מ-Gemini לכל Routing_Category,
// לפי COLUMN_MAP.gs (5 גליונות היעד). מוחזר כטקסט להטמעה בפרומפט.
// ══════════════════════════════════════════════════════════════════

function _s13_getSchemaBlock(routingCategory) {
  switch (routingCategory) {

    // [Task #263] מעבדה ומדדים — רשימת תוצאות (פריט לכל מאפיין שנמדד)
    case "בדיקת דם":
      return '{"Results":[{"Test_Name":"","Category":"","Value":"","Value_Num":"מספר או ריק","Unit":"",' +
        '"Ref_Low":"מספר או ריק","Ref_High":"מספר או ריק","Normal_Range":"","Status":"תקין|גבוה|נמוך|לא תקין",' +
        '"Specimen":"דם|שתן|צואה|מדידה|אחר","Doctor_Note":""}]}';

    // [Task #264] גנטיקה — רשימת תכונות (פריט לכל תכונה או גן שנבדקו)
    case "בדיקה גנטית":
      return '{"Results":[{"Panel_Name":"","Finding":"","Clinical_Significance":"","Tendency":"אין|נמוכה|בינונית|גבוהה או ריק",' +
        '"Gene_Symbol":"","Variant_ID":"","Genotype":"","Gene_Variant":"",' +
        '"ACMG_Class":"פתוגני|כנראה פתוגני|משמעות לא ודאית|כנראה שפיר|שפיר או ריק","Recommendation":""}]}';

    case "מרשם תרופה":
      return '{"Drug_Name":"","Active_Ingredient":"","Dosage":"","Frequency":"","Treatment_Reason":"","Start_Date":"DD/MM/YYYY","End_Date":"DD/MM/YYYY","Status":"פעיל|הופסק"}';

    case "הנחיה":
         return '{"Task_Description":"","Task_Type":"","Due_Date":"DD/MM/YYYY","Status":"פתוח|בוצע","Medical_System":"קוד SYS00-SYS14 בלבד"}';

    // [Task #224] ניתוח — אותה סכימה + מצב וצד האיבר שנותח
    case "ניתוח/פעולה רפואית":
      return '{"Medical_System":"קוד SYS00-SYS14 בלבד","Organ_Code":"קוד איבר מהקטלוג או ריק",' +
        '"Event_Code":"קוד מהקטלוג או ריק","Specialty_Code":"קוד מהקטלוג או ריק",' +
        '"Severity_Code":"קוד מהקטלוג או ריק","Diagnosis_Code":"קוד מהקטלוג או ריק",' +
        '"Certainty_Code":"קוד מהקטלוג או ריק","Organ_State_Code":"קוד מהקטלוג או ריק",' +
        '"Organ_Side_Code":"קוד מהקטלוג או ריק","Primary_Diagnosis":"","Severity_Status":"","Recommendations":""}';

    case "מצב רפואי":
    case "כללי":
    default:
      // [Task #220 שלב ב] נוספו 6 שדות קוד מתוך קטלוג מיפוי_קודים
      // [Task #262] + Allergen_Code ו-Reaction — רק לשורת רגישות (קוד אירוע A7)
      // [Task #279] רשימת Findings — פריט לכל ממצא, + מצב וצד איבר לכל פריט (כלל 12)
      // [Task #281] + Finding_Term / Finding_Size / Finding_Cause לכל פריט (כלל 13)
      // [Task #271 ב1] + Item_Status / Family_Relation לכל פריט (כלל 14 — שורות A9)
      // [Task #282] Item_Status גם בשורות אבחנה A8 (כלל 15 — מצב קליני), נוסף "בהפוגה"
      return '{"Findings":[{"Medical_System":"קוד SYS00-SYS14 בלבד","Organ_Code":"קוד איבר מהקטלוג או ריק",' +
        '"Event_Code":"קוד מהקטלוג או ריק","Specialty_Code":"קוד מהקטלוג או ריק",' +
        '"Severity_Code":"קוד מהקטלוג או ריק","Diagnosis_Code":"קוד מהקטלוג או ריק",' +
        '"Certainty_Code":"קוד מהקטלוג או ריק","Organ_State_Code":"קוד מהקטלוג או ריק",' +
        '"Organ_Side_Code":"קוד מהקטלוג או ריק","Allergen_Code":"קוד ATC מהקטלוג או ריק",' +
        '"Reaction":"","Primary_Diagnosis":"","Severity_Status":"","Recommendations":"",' +
        '"Finding_Term":"מונח בינלאומי קצר","Finding_Size":"מספר+יחידה או ריק","Finding_Cause":"post-op או חומר פעיל או ריק",' +
        '"Item_Status":"פעיל|כרוני|בהפוגה|חלף|נשלל או ריק","Family_Relation":"קרבה מהרשימה או ריק"}]}';
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #220 שלב ב] טעינת קטלוג מיפוי_קודים — דרך הפונקציה הקיימת
// _s16_readCatalogBlock (S16_ValidateMedicalStatus.gs, אותו פרויקט),
// באותה שיטה שבה ViewEngine.gs (כרטיס אינפוגרפי) כבר משתמש בה.
// אם אינה זמינה — מחזיר null והחילוץ ממשיך בלי קודי קטלוג (כמו בעבר).
// מחזיר: { eventCode, specialty, severity, diagnosis, certainty, organ }
// — כל אחד מערך options [{code, name, raw, desc, row}].
// [Task #224] + organState, organSide (בלוקים AD-AH / AI-AM; ריקים אם S16 ישן).
// [Task #262] + allergen — בלוק התרופות (BA-BF) כקטלוג החומרים הגורמים לרגישות.
// ══════════════════════════════════════════════════════════════════

// [Task #262] רגישויות ואלרגיות — בלוק התרופות במיפוי_קודים (BA, עמודה 53)
// משמש כקטלוג החומרים הגורמים; שורת רגישות מזוהה לפי קוד אירוע מסדרת A7.
const S13_ALLERGEN_MAP_FIRST_COL     = 53;
const S13_ALLERGY_EVENT_CODE_PREFIX  = "A7";

// [Task #271 ב1] היסטוריה ורקע — משפחת אירוע A9 (A9A היסטוריה משפחתית, A9B אורח חיים,
// A9C חיסון, A9D מכשור ושתלים). סטטוס הפריט (עמודה 31) וקרבה (עמודה 32) — רשימות סגורות;
// ערך שאינו ברשימה נכתב ריק. הקרבה נכתבת רק בשורת A9A.
const S13_HISTORY_EVENT_CODE_PREFIX  = "A9";
const S13_FAMILY_EVENT_CODE          = "A9A";
const S13_VACCINE_EVENT_CODE         = "A9C";
const S13_ITEM_STATUSES    = ["פעיל", "כרוני", "בהפוגה", "חלף", "נשלל"];
const S13_FAMILY_RELATIONS = ["אב", "אם", "אח", "אחות", "בן", "בת", "סב", "סבתא", "דוד", "דודה", "בן דוד", "בת דודה", "אחר"];

// [Task #282] מצב קליני של אבחנה — סטטוס הפריט (עמודה 31) גם בשורות משפחת אירוע A8
// (אבחנה, מחלת רקע). "בהפוגה" נוסף לרשימה הסגורה (למשל סרטן אחרי טיפול ללא עדות למחלה).
const S13_DIAGNOSIS_EVENT_CODE_PREFIX = "A8";

// [Task #230] למידת קודים — השורות המאומתות ב-S16 (Record_Status="מאומת") ביומן_מצב_רפואי
// נשלחות כדוגמאות בפרומפט: טקסט השורה ← הקודים הסופיים שאושרו. תקרה — האחרונות לפי סדר השורות.
const S13_EXAMPLES_SHEET_NAME = "יומן_מצב_רפואי";
const S13_EXAMPLES_MAX        = 150;
const S13_EXAMPLES_FIELDS     = [
  ["Medical_System", "Medical_System"], ["Organ_Code", "Organ_Code"], ["Event_Code", "Event_Code"],
  ["Specialty_Code", "Specialty_Code"], ["Severity_Code", "Severity_Code"], ["Diagnosis_Code", "Diagnosis_Code"],
  ["Diagnosis_Certainty", "Certainty_Code"], ["Organ_State_Code", "Organ_State_Code"],
  ["Organ_Side_Code", "Organ_Side_Code"], ["Item_Status", "Item_Status"], ["Family_Relation", "Family_Relation"]
];

function _s13_loadCatalog() {
  if (typeof _s16_readCatalogBlock !== "function" || typeof S16_CODE_FIELDS === "undefined" ||
      typeof S16_CERTAINTY_MAP_FIRST_COL === "undefined" || typeof S16_ORGAN_MAP_FIRST_COL === "undefined") {
    Logger.log("[S13] קטלוג מיפוי_קודים לא זמין (S16) — חילוץ ללא קודי קטלוג");
    return null;
  }
  try {
    const catalog = {};
    S16_CODE_FIELDS.forEach(function(f) {
      catalog[f.key] = _s16_readCatalogBlock(f.mapFirstCol).options;
    });
    catalog.certainty = _s16_readCatalogBlock(S16_CERTAINTY_MAP_FIRST_COL).options;
    // בבלוק האיברים נשארים רק קודי איבר (SYS12A וכו') — קודי המערכת עצמם (5 תווים) מוחרגים
    catalog.organ = _s16_readCatalogBlock(S16_ORGAN_MAP_FIRST_COL).options.filter(function(o) {
      return o.code.length > 5;
    });
    // [Task #224] מצב וצד איבר אחרי ניתוח (בלוקים AD-AH / AI-AM) — רק אם S16 v2.4.0+
    catalog.organState = (typeof S16_ORGAN_STATE_MAP_FIRST_COL !== "undefined")
      ? _s16_readCatalogBlock(S16_ORGAN_STATE_MAP_FIRST_COL).options : [];
    catalog.organSide  = (typeof S16_ORGAN_SIDE_MAP_FIRST_COL !== "undefined")
      ? _s16_readCatalogBlock(S16_ORGAN_SIDE_MAP_FIRST_COL).options : [];
    // [Task #262] קטלוג החומרים הגורמים — קודי ATC מבלוק התרופות
    catalog.allergen   = _s16_readCatalogBlock(S13_ALLERGEN_MAP_FIRST_COL).options;
    return catalog;
  } catch (e) {
    Logger.log("[S13] שגיאת קריאת קטלוג מיפוי_קודים: " + e.message + " — חילוץ ללא קודי קטלוג");
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #230] דוגמאות מאומתות ללמידת קודים — קריאה בלבד מיומן_מצב_רפואי.
// כל שורה עם Record_Status="מאומת" (אושרה ב-S16) הופכת לדוגמה אחת:
// "Event_Type | Primary_Diagnosis → שדה=קוד, ..." (רק שדות שאינם ריקים).
// שורות מאותו מסמך (excludeFileId) לא נכללות — כדי ש-Gemini לא יעתיק את עצמו
// בחילוץ חוזר. עד S13_EXAMPLES_MAX דוגמאות — האחרונות לפי סדר השורות.
// עמודות לפי שם הכותרת בשורה 4. שגיאה → מערך ריק (החילוץ ממשיך בלי דוגמאות).
// ══════════════════════════════════════════════════════════════════

function _s13_loadVerifiedExamples(ss, excludeFileId) {
  try {
    const sheet = ss.getSheetByName(S13_EXAMPLES_SHEET_NAME);
    if (!sheet || sheet.getLastRow() < 5) return [];
    const lastCol = sheet.getLastColumn();
    const headers = sheet.getRange(4, 1, 1, lastCol).getValues()[0];
    const col = {};
    headers.forEach(function(name, idx) { col[(name || "").toString().trim()] = idx; });
    if (col["Record_Status"] === undefined) return [];
    const cell = function(row, name) {
      const idx = col[name];
      if (idx === undefined) return "";
      const v = row[idx];
      return (v === null || v === undefined) ? "" : v.toString().trim();
    };
    const values = sheet.getRange(5, 1, sheet.getLastRow() - 4, lastCol).getValues();
    const examples = [];
    values.forEach(function(row) {
      if (cell(row, "Record_Status") !== "מאומת") return;
      if (excludeFileId && cell(row, "File_ID") === excludeFileId) return;
      const text = (cell(row, "Event_Type") + " | " + cell(row, "Primary_Diagnosis")).substring(0, 200);
      const codes = [];
      S13_EXAMPLES_FIELDS.forEach(function(f) {
        const v = cell(row, f[0]);
        if (v) codes.push(f[1] + "=" + v);
      });
      if (codes.length) examples.push(text + " → " + codes.join(", "));
    });
    return examples.slice(-S13_EXAMPLES_MAX);
  } catch (e) {
    Logger.log("[S13] שגיאת קריאת דוגמאות מאומתות: " + e.message + " — חילוץ בלי דוגמאות");
    return [];
  }
}
// ══════════════════════════════════════════════════════════════════
// [Task #220 שלב ב] אימות קוד שהחזיר Gemini מול הקטלוג — מחזיר את
// האפשרות {code, name, ...} רק אם הקוד קיים בקטלוג; אחרת null.
// systemCode (לאיבר בלבד) — הקוד חייב להתחיל בקוד המערכת שנבחרה.
// ══════════════════════════════════════════════════════════════════

function _s13_validateCode(options, code, systemCode) {
  const c = (code || "").toString().trim();
  if (!c || !options) return null;
  const match = options.filter(function(o) { return o.code === c; })[0];
  if (!match) return null;
  if (systemCode && c.indexOf(systemCode) !== 0) return null;
  return match;
}
// ══════════════════════════════════════════════════════════════════
// שליפת TXT_URL מניהול_מיילים לפי File_ID — לשימוש כ-fallback בלבד
// ══════════════════════════════════════════════════════════════════

function _s13_fetchTxtUrlByFileId(fileId) {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ניהול_מיילים");
  if (!sheet) return null;

  const firstDataRow = (SHEET_CONFIG["ניהול_מיילים"] && SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW) || 5;
  const lastRow = sheet.getLastRow();
  if (lastRow < firstDataRow) return null;

  const data = sheet.getRange(firstDataRow, 1, lastRow - firstDataRow + 1, 24).getValues(); // A:X

  for (let i = 0; i < data.length; i++) {
    if (data[i][0] === fileId) {
      return data[i][23] || null; // X = TXT_URL
    }
  }
  return null;
}

// ══════════════════════════════════════════════════════════════════
// שליפת תוכן TXT בפועל — זהה ללוגיקה ב-S09 (_s09_fetchTxtContent)
// ══════════════════════════════════════════════════════════════════

function _s13_fetchTxtContent(txtUrl) {
  let fileId = null;
  try {
    if (!txtUrl) return null;
    if (txtUrl.includes("/d/")) fileId = txtUrl.split("/d/")[1].split("/")[0];
    if (txtUrl.includes("id=")) fileId = txtUrl.split("id=")[1].split("&")[0];
    if (!fileId) {
      Logger.log("[S13] לא ניתן לחלץ fileId מ-txtUrl: " + txtUrl);
      return null;
    }
    const file = DriveApp.getFileById(fileId);
    return file.getBlob().getDataAsString("UTF-8");
  } catch (e) {
    Logger.log("[S13] שגיאת קריאת TXT — fileId: " + fileId + " | txtUrl: " + txtUrl + " | שגיאה: " + e.message);
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// בניית הפרומפט המלא לקבוצת שורות (אותו File_ID) — חלופה א':
// תוכן שורות היומן בלבד. fallbackTxt מוזרק רק אם קיים (מוחלט בשלב הקריאה).
// ══════════════════════════════════════════════════════════════════

function _s13_buildPrompt(group, fallbackTxt, catalog) {
  const bodySystemsListStr = Object.keys(S13_BODY_SYSTEMS)
    .map(function(code) { return code + "=" + S13_BODY_SYSTEMS[code].nameHe; })
    .join(", ");

  let rowsBlock = "";
  group.rows.forEach(function(r, idx) {
    rowsBlock += "\n--- שורה " + (idx + 1) + " (rowIndex=" + idx + ") ---\n";
    rowsBlock += "Routing_Category: " + r.routingCategory + "\n";
    rowsBlock += "Event_Date: " + r.eventDate + "\n";
    rowsBlock += "Event_Type: " + r.eventType + "\n";
    // [Task #271 ב1] המערכת אומתה ידנית ב-S10 — מחייבת (היה: "ייתכן שגוי")
    // [Task #293] שורה שעברה בדיקות קוד בלבד — ברירת מחדל, לא "אומת ידנית"
    rowsBlock += (r.validated
      ? "Medical_System (אומת ידנית — מחייב; שנה רק אם הפריט שייך בבירור למערכת אחרת, " +
        "למשל איבר ממערכת אחרת או מחלה של קרוב משפחה): "
      : "Medical_System (הוצע בחילוץ — ברירת מחדל; לכל פריט בחר את המערכת של האיבר שלו): ") + r.medicalSystem + "\n";
    rowsBlock += "Issuer: " + r.issuer + "\n";
    rowsBlock += "Summary: " + r.summary + "\n";
    rowsBlock += "סכימת JSON נדרשת לשורה זו: " + _s13_getSchemaBlock(r.routingCategory) + "\n";
  });

  let prompt =
    "אתה מומחה לחילוץ מידע רפואי מובנה. קיבלת " + group.rows.length + " שורות אירוע " +
    "שכבר סווגו וסוכמו (מסמך אחד, File_ID: " + group.fileId + "). לכל שורה — החזר אובייקט JSON " +
    "יחיד לפי הסכימה המצוינת עבורה. בסיס החילוץ הוא תוכן השורה עצמה (Summary ושאר השדות). " +
    "אם שדה נדרש חסר/לא ברור מתוך השורה בלבד — ואם סופק טקסט מסמך מלא בהמשך, חפש בו את הפרט החסר.\n" +
    "כללים: (1) תאריכים תמיד בפורמט DD/MM/YYYY בלבד, לעולם לא נקודות. " +
    "(2) עבור שורות עם סכימת Medical_System — Medical_System חייב להיות אחד מהקודים הבאים בלבד: " +
    bodySystemsListStr + ". אם לא ברור — קוד SYS00.\n";

  // [Task #220 שלב ב] קטלוג קודים — רק אם יש בקבוצה שורה שמנותבת ליומן_מצב_רפואי
  const needsCatalog = catalog && group.rows.some(function(r) {
    return (S13_TARGET_SHEETS[r.routingCategory] || S13_TARGET_SHEETS["כללי"]) === "יומן_מצב_רפואי";
  });

  if (needsCatalog) {
    const listOf = function(options, extraOf) {
      return (options || []).map(function(o) {
        const extra = (extraOf(o) || "").toString().substring(0, 100);
        return o.code + "=" + o.name + (extra ? " (" + extra + ")" : "");
      }).join("\n");
    };
    prompt +=
      "(3) שדות *_Code — בחר קוד אך ורק מהרשימות שלהלן (מתוך הקטלוג). אם אין קוד מתאים בבירור — השאר ריק. " +
      "לעולם אל תמציא קוד שאינו ברשימה. Organ_Code חייב להתחיל בקוד ה-Medical_System שנבחר " +
      "(למשל SYS12A תחת SYS12) — אם האיבר שייך למערכת אחרת, בחר את המערכת של האיבר. " +
      "Specialty_Code = ההתמחות של הרופא/המכון שהפיק את המסמך (לפי Issuer ו-Event_Type).\n" +
      "(4) Recommendations — רק המלצה אישית למטופל במסמך הזה. אל תעתיק טבלאות מקרא, הסברי סיווג " +
      "כלליים (למשל טבלת הסבר PIRADS) או נוסח סטנדרטי של הדוח. אם אין המלצה אישית מפורשת — " +
      "\"אין המלצה מפורשת בדוח\".\n" +
      "(5) שורה עם Event_Type \"מחלת רקע\" היא מחלה שאובחנה בעבר ומוזכרת במסמך כרקע בלבד: " +
      "Severity_Code ו-Severity_Status נשארים ריקים, ו-Certainty_Code = CRT4. " +
      "אל תסיק חומרה או ודאות כאילו זה ממצא חדש.\n" +
      // [Task #224] שורות ניתוח — מצב וצד האיבר, ושם הניתוח כאבחנה העיקרית
      "(6) שורה עם Routing_Category \"ניתוח/פעולה רפואית\": Primary_Diagnosis = שם הניתוח/הפעולה " +
      "שבוצעו בפועל, בעברית ובמונח המקורי בסוגריים (למשל \"כריתת אונה שמאל של בלוטת התריס " +
      "(Hemithyroidectomy)\") — לא ממצא, גוש או אבחנה אחרת מהמסמך. Organ_Code = האיבר שנותח. " +
      "Organ_State_Code = מצב האיבר אחרי הניתוח, מקטלוג מצב האיבר (כריתה חלקית/אונה → הוסר חלקית, " +
      "כריתה מלאה → הוסר, ניתוח שלא הסיר רקמה → קיים). Organ_Side_Code = הצד של האיבר שנותח, " +
      "מקטלוג הצד, לפי הכותרת, האבחנה ושם הניתוח. אם הטקסט סותר את עצמו לגבי הצד (למשל \"אונה " +
      "שמאל\" בכותרת ו\"האונה הימנית\" בגוף) — השאר Organ_Side_Code ריק. LAT0 רק לאיבר ללא צדדים שנותח " +
      "כולו (למשל קיבה, ערמונית). איבר עם אונות/צדדים (תריס, ריאה, כבד, כליה) — הצד של מה שנותח (למשל " +
      "כריתת אונה שמאל של התריס → LAT2). אם הצד לא מופיע בשום מקום — השאר ריק, לא LAT0. בכל סוגי השורות: אל תעתיק " +
      "צד או מצב איבר מהדוגמאות המאומתות — רק מה שכתוב במסמך הזה.\n" +
      // [Task #262] שורות רגישות/אלרגיה — קוד אירוע A7, חומר גורם ותגובה
      "(7) שורה שמתארת רגישות, אלרגיה או תופעת לוואי לחומר או לתרופה: Event_Code מסדרת A7 בלבד " +
      "(A7A = אלרגיה — תגובה חיסונית כמו פריחה, נפיחות, קוצר נשימה; A7B = רגישות או אי-סבילות; " +
      "A7C = תופעת לוואי לתרופה במינון טיפולי). Primary_Diagnosis = \"רגישות ל-\" + שם החומר כפי שמופיע " +
      "במסמך. Allergen_Code = קוד ה-ATC של החומר מקטלוג Allergen_Code בלבד — אם החומר אינו ברשימה, השאר " +
      "ריק. Reaction = התגובה כפי שמתוארת במסמך, בעברית (למשל \"כאבי שרירים\"); אם לא מצוינת — ריק. " +
      "בכל שורה אחרת Allergen_Code ו-Reaction נשארים ריקים.\n" +
      // [Task #236] בדיקה תקינה — קוד חומרה SEV5 וקוד אבחנה DX15, רק כשכל הממצאים בשורה תקינים
      "(11) שורת בדיקה שכל הממצאים בה תקינים (למשל \"תפקוד סיסטולי תקין\", NORMAL, ללא ממצא): " +
      "Severity_Code = SEV5, Diagnosis_Code = DX15, Certainty_Code = CRT2. אם בשורה יש לפחות ממצא חריג אחד " +
      "(תקין חלקית, למשל \"NORMAL LV FUNCTION. DILATED ASCENDING AORTA\") — קודד לפי הממצא החריג, ולא SEV5 " +
      "או DX15. שורת \"מחלת רקע\" — לפי כלל (5) בלבד.\n" +
      // [Task #279] ממצאים — פריט נפרד לכל ממצא בשורת מצב רפואי, עם איבר, צד ומצב איבר משלו
      "(12) שורה עם Routing_Category \"מצב רפואי\" או \"כללי\": החזר ב-Findings פריט נפרד לכל ממצא, " +
      "אבחנה או מצב שמופיעים בשורה (למשל פענוח הדמיה עם כמה ממצאים, או רשימת מחלות רקע מופרדת בפסיקים — " +
      "כל אחד פריט). שורה עם ממצא אחד — פריט אחד. כל פריט מקבל את כל שדות הסכימה. Primary_Diagnosis = הממצא " +
      "הזה בלבד, בעברית ובמונח המקורי בסוגריים אם קיים, כולל גודל אם מופיע (למשל \"הימטומה תת-קופסית 3.3 ס\"מ " +
      "באונה הימנית של הכבד\"). Organ_Code ו-Medical_System = האיבר והמערכת של הממצא הזה. Organ_Side_Code = " +
      "הצד של הממצא מקטלוג הצד (LAT1 ימין, LAT2 שמאל, LAT3 דו-צדדי, LAT0 איבר ללא צדדים); אם הצד לא מופיע או " +
      "שהטקסט סותר את עצמו לגבי הצד — ריק. Organ_State_Code = OST2 לאיבר שהוסר במלואו (\"מצב לאחר כריתת...\"), " +
      "OST1 לאיבר שהוסר חלקית, אחרת ריק. Severity_Code ו-Certainty_Code — לכל ממצא בנפרד. ממצא שמתואר כ\"שינויים " +
      "צפויים לאחר ניתוח\" — ציין זאת ב-Severity_Status. אל תמציא ממצא שאינו בשורה, אל תאחד שני ממצאים לפריט " +
      "אחד, ואל תוסיף ממצאים תקינים שאינם מופיעים בשורה. כללים (5) ו-(11) חלים על כל פריט בנפרד. מדידה עם ערך " +
      "שכתובה בשורה (למשל לחץ תוך-עיני 14 mmHg, חדות ראייה 6/7.5) — פריט משלה, פריט אחד לכל סוג מדידה, והערכים של " +
      "שני הצדדים כתובים בו ב-Primary_Diagnosis כפי שבשורה. ערך שכתוב לצד אבחנה (למשל HbA1c 6.4 לצד סוכרת) נשאר " +
      "ב-Primary_Diagnosis של אותה אבחנה. אזכור של מעקב אחר מחלה שיש לה שורה נפרדת במסמך — לא פריט נוסף.\n" +
      // [Task #281] מונח קצר, גודל וגורם לכל ממצא — לכרטיס האינפוגרפי
      "(13) בכל פריט ב-Findings מלא גם: Finding_Term = מונח רפואי בינלאומי קצר באנגלית או קיצור מקובל, עד 3 " +
      "מילים, שמזהה את סוג הממצא (למשל hematoma, nodules, HH, Ca++, osteopenia, degenerative, myelolipoma, " +
      "emphysema, s/p nephrectomy, s/p sleeve, normal) — לא שם האיבר ולא תרגום של כל המשפט. Finding_Size = הגודל " +
      "כפי שמופיע במסמך, כמספר ויחידה בלי רווח (למשל 3.3cm, 15mm, 2x3cm); אם לא צוין גודל — ריק. Finding_Cause = " +
      "הגורם לממצא רק אם המסמך מציין אותו במפורש: post-op לשינוי שמתואר כצפוי או כתוצאה מניתוח, או שם החומר הפעיל " +
      "הבינלאומי של תרופה שמתוארת כגורם (למשל pembrolizumab); אם הגורם לא מצוין במפורש — ריק, אל תסיק גורם.\n" +
      // [Task #271 ב1] היסטוריה ורקע — משפחת אירוע A9: היסטוריה משפחתית, אורח חיים, חיסון, מכשור ושתלים
      "(14) שורה שמתארת היסטוריה ורקע — Event_Code מסדרת A9 בלבד, וכלל (12) חל (פריט נפרד לכל פריט): " +
      "A9A = היסטוריה משפחתית — פריט נפרד לכל קרוב ואבחנה. Primary_Diagnosis = הקרוב, האבחנה והגיל כפי שבמסמך " +
      "(למשל \"דודה — סרקומה בעצם הרגל, אובחנה בגיל 21\"). Family_Relation = הקרבה, אחת מ: " +
      S13_FAMILY_RELATIONS.join("|") + ". Diagnosis_Code ו-Medical_System לפי המחלה של הקרוב. Organ_Code, " +
      "Organ_State_Code ו-Organ_Side_Code תמיד ריקים — זה איבר של הקרוב, לא של המטופל. משפט שלילה מפורש " +
      "(\"ללא סיפור משפחתי\", \"אין היסטוריה משפחתית\") = פריט אחד: Primary_Diagnosis = המשפט, Item_Status = נשלל, " +
      "Family_Relation ריק, Medical_System = SYS00. " +
      "A9B = אורח חיים (עישון, אלכוהול, פעילות גופנית) — Primary_Diagnosis כפי שבמסמך, כולל כמות אם צוינה; " +
      "Item_Status = פעיל (הרגל נוכחי) | חלף (הפסיק בעבר) | נשלל (לא מעשן, לא שותה); Finding_Term = smoker, " +
      "ex-smoker, non-smoker, alcohol או מונח קצר דומה; Medical_System = SYS00 אלא אם המסמך קושר למערכת. " +
      "A9C = חיסון — Primary_Diagnosis = שם החיסון והמנה; Allergen_Code = קוד ה-ATC של החיסון (קבוצה J07) מקטלוג " +
      "Allergen_Code בלבד, אחרת ריק; Item_Status = פעיל. " +
      "A9D = מכשור ושתלים — Primary_Diagnosis = המכשיר והאיבר (למשל \"טבעת קיבה (Gastric banding)\"); Organ_Code = " +
      "האיבר שבו נמצא המכשיר; Item_Status = פעיל אם המכשיר עדיין בגוף, חלף אם הוסר או הוחלף; Finding_Term = שם " +
      "המכשיר באנגלית (למשל gastric band, pacemaker). " +
      "בשורת A9 — Severity_Code ו-Severity_Status ריקים. Family_Relation רק בשורת A9A. Item_Status רק בשורות A9 " +
      "ו-A8 (כלל 15) — בכל שורה אחרת ריק.\n" +
      // [Task #282] מצב קליני של אבחנה — Item_Status גם בשורות משפחת אירוע A8
      "(15) שורה עם Event_Code מסדרת A8 (אבחנה, מחלת רקע) — Item_Status = המצב הקליני של האבחנה לפי המסמך: " +
      "פעיל (מחלה פעילה, בטיפול או במעקב פעיל), כרוני (מחלה כרונית מתמשכת או מאוזנת, למשל סוכרת מאוזנת), " +
      "בהפוגה (למשל סרטן אחרי טיפול ללא עדות למחלה), חלף (מחלה שנרפאה או הסתיימה), נשלל (אבחנה שנשללה " +
      "במפורש). אם המסמך לא מאפשר לקבוע — ריק; אל תנחש. בהפוגה / חלף / נשלל — רק אם המסמך הזה אומר זאת במפורש; " +
      "ניתוח שבוצע אינו הוכחה להפוגה, ואל תעתיק סטטוס מהדוגמאות המאומתות. Family_Relation ריק.\n" +
       "\n--- קטלוג Organ_Code (קוד=איבר) ---\n" + listOf(catalog.organ, function(o) { return o.desc; }) +
      "\n--- קטלוג Event_Code (קוד=סוג אירוע) ---\n" + listOf(catalog.eventCode, function(o) { return o.desc; }) +
      "\n--- קטלוג Specialty_Code ---\n" + listOf(catalog.specialty, function(o) { return o.raw; }) +
      "\n--- קטלוג Severity_Code ---\n" + listOf(catalog.severity, function(o) { return o.raw; }) +
      "\n--- קטלוג Diagnosis_Code ---\n" + listOf(catalog.diagnosis, function(o) { return o.raw; }) +
      "\n--- קטלוג Certainty_Code ---\n" + listOf(catalog.certainty, function(o) { return o.raw; }) +
      "\n--- קטלוג Organ_State_Code (מצב איבר — לשורות ניתוח וממצאים) ---\n" + listOf(catalog.organState, function(o) { return o.desc; }) +
      "\n--- קטלוג Organ_Side_Code (צד איבר — לשורות ניתוח וממצאים) ---\n" + listOf(catalog.organSide, function(o) { return o.desc; }) +
      "\n--- קטלוג Allergen_Code (קוד ATC=חומר — לשורות רגישות וחיסון בלבד) ---\n" + listOf(catalog.allergen, function(o) { return o.raw; }) +
      "\n";
    // [Task #230] דוגמאות מאומתות ידנית ב-S16 — הקידוד הסופי שאושר לשורות קודמות
    if (catalog.examples && catalog.examples.length) {
      prompt +=
        "\n--- דוגמאות מאומתות ידנית (" + catalog.examples.length + ") — הקודים הסופיים שאושרו לשורות קודמות. " +
        "לטקסט דומה העדף את אותה בחירת קודים; הדוגמאות אינן מחליפות את הקטלוג ואת הכללים ---\n" +
        catalog.examples.join("\n") + "\n";
    }
  }

  // [Task #263] שורות מעבדה ומדדים — פיצול לפריט נפרד לכל מאפיין שנמדד
  const hasLab = group.rows.some(function(r) { return r.routingCategory === "בדיקת דם"; });
  if (hasLab) {
    prompt +=
      "(8) שורה עם Routing_Category \"בדיקת דם\" (מעבדה ומדדים): החזר ב-Results פריט נפרד לכל מאפיין " +
      "שנמדד (למשל WBC, HB, GLUCOSE — כל אחד פריט). Test_Name = שם המאפיין כפי שמופיע במסמך. Category = " +
      "שם הקבוצה כפי שמופיע (למשל ביוכימיה, ספירת דם) או ריק. Value = הערך כפי שמופיע, כולל ערך טקסטואלי " +
      "(למשל \"שלילי\"). Value_Num = הערך כמספר בלבד (נקודה עשרונית), או ריק אם אינו מספרי. Unit = יחידת " +
      "המידה או ריק. Ref_Low / Ref_High = גבולות הטווח התקין כמספרים (גבול שחסר — ריק); Normal_Range = הטווח " +
      "כפי שמופיע. Status = תקין|גבוה|נמוך|לא תקין לפי הערך מול הטווח או לפי המסמך; אם אין טווח ואין " +
      "הערכה — ריק. Specimen = דם|שתן|צואה|מדידה|אחר (מדידה = מדד חיוני שנמדד בבדיקה: לחץ דם, דופק, " +
      "משקל, גובה, BMI, חום, סטורציה). לחץ דם = שני פריטים: \"לחץ דם סיסטולי\" ו\"לחץ דם דיאסטולי\", " +
      "יחידה mmHg. אל תמציא מאפיין שאינו בטקסט, ואל תחזיר פריט לסיכום כללי בלי ערך (למשל \"ביוכימיה: " +
      "לא תקינה\").\n";
  }

  // [Task #264] שורות בדיקה גנטית — פיצול לפריט נפרד לכל תכונה (אותה תבנית כמו כלל (8))
  // [Task #264] חידוד אחרי בדיקת שטח: כרטיס תכונה = פריט אחד, פאנל = כותרת הקטע,
  // המלצה מתוך "סיכום" הכרטיס, ושורת "הנחיה" באותו מסמך — פריט מאוחד אחד.
  const hasGen = group.rows.some(function(r) { return r.routingCategory === "בדיקה גנטית"; });
  if (hasGen) {
    prompt +=
      "(9) שורה עם Routing_Category \"בדיקה גנטית\": החזר ב-Results פריט נפרד לכל תכונה או גן שנבדקו " +
      "(למשל \"אומגה 3 - נטייה למחסור\", \"צפיפות העצם\" — כל אחד פריט). כרטיס תכונה אחד במסמך (כותרת אחת " +
      "עם תוצאה וסיכום) = פריט אחד בדיוק — אל תפצל כרטיס לשני פריטים גם אם משפט התוצאה מנוסח אחרת מהכותרת. " +
      "Finding = כותרת הכרטיס כפי שמופיעה במסמך. Panel_Name = כותרת הקטע שהכרטיס שייך אליו (למשל " +
      "\"פעילות גופנית\", \"העדפה לטעמים\", \"אורחות חיים\"); \"סיכום ממצאים\" היא כותרת עמוד ואינה פאנל — " +
      "בעמוד ללא כותרת קטע, Panel_Name = כותרת הקטע האחרונה שהופיעה לפניו; אם אין כלל — ריק. Clinical_Significance = " +
      "התוצאה המילולית כפי שמופיעה במסמך, מילה במילה (למשל \"אין נטייה למחסור\"). Tendency = דרגת הנטייה לפי " +
      "מילת הדרגה במסמך (גם התווית שמתחת לסרגל הדרגה), אחת מ: אין|נמוכה|בינונית|גבוהה (\"מוגברת\" → גבוהה); אם אין דרגה — ריק. Gene_Symbol = " +
      "סימול הגן לפי HGNC (למשל MTHFR), Variant_ID = מזהה dbSNP (למשל rs1801133), Genotype = הגנוטיפ (למשל C/T), " +
      "Gene_Variant = הטקסט הגולמי של הגן או הווריאנט — כל אלה רק אם מופיעים במסמך, אחרת ריק. ACMG_Class = " +
      "פתוגני|כנראה פתוגני|משמעות לא ודאית|כנראה שפיר|שפיר, רק אם הסיווג מופיע במסמך, אחרת ריק. Recommendation = " +
      "ההמלצה המעשית מתוך ה\"סיכום\" של אותו כרטיס בלבד (המשפטים שמתחילים ב\"מומלץ\", \"מומלצת\" או \"ניתן\"), " +
      "מילה במילה; אם אין — ריק. אל תמציא תכונה, גן או דרגה שאינם בטקסט.\n" +
      "(10) שורה עם Routing_Category \"הנחיה\" באותו מסמך גנטי: החזר עבורה פריט אחד בלבד (rowIndex שלה, פעם אחת), " +
      "ו-Task_Description = טקסט ההנחיה המאוחד כפי שמופיע בשורה — אל תפצל אותה להנחיה נפרדת לכל המלצה.\n";
  }

  // [Task #293] שורות תרופה — רק מה שכתוב במסמך: בלי סיבת טיפול ובלי תאריך התחלה שהוסקו
  const hasDrug = group.rows.some(function(r) { return r.routingCategory === "מרשם תרופה"; });
  if (hasDrug) {
    prompt +=
      "(16) שורה עם Routing_Category \"מרשם תרופה\": Dosage = החוזק ואחריו הכמות למנה, כפי שבמסמך (למשל " +
      "\"20 MG, 1 tab\"); אם הכמות עצמה היא המינון (למשל \"12 units\", \"1 mg\") — היא בלבד. Frequency = כפי שכתוב " +
      "במסמך, בלי פירוש. Treatment_Reason — רק אם סיבת הטיפול בתרופה הזו כתובה במסמך; לעולם אל תסיק אותה מסוג " +
      "התרופה או מאבחנות אחרות — אחרת ריק. Start_Date / End_Date — רק תאריך שכתוב במסמך כתחילת הטיפול או כסופו; " +
      "תאריך המסמך (Event_Date) אינו תאריך התחלה — אחרת ריק. Active_Ingredient = החומר הפעיל; לציוד רפואי " +
      "(חיישן, מחט, מקלון בדיקה, דוקרן) — ריק.\n";
  }

  prompt += rowsBlock;

  if (fallbackTxt) {
    prompt += "\n--- טקסט מסמך מלא (הקשר נוסף, רק אם שדה חסר מהשורות לעיל) ---\n" +
      fallbackTxt.substring(0, 60000) + "\n";
  }

  prompt +=
    "\nהחזר אך ורק JSON תקין (ללא טקסט נוסף) במבנה: " +
    '{"results":[{"rowIndex":0,"fields":{...לפי הסכימה...}},...]}' +
    " — מערך אחד עם " + group.rows.length + " איברים, לפי סדר השורות לעיל.";

  return prompt;
}
// ══════════════════════════════════════════════════════════════════
// נורמליזציית תאריכים — זהה ל-_s09_normalizeDate (רשת ביטחון)
// ══════════════════════════════════════════════════════════════════

function _s13_normalizeDate(dateStr) {
  if (!dateStr) return dateStr;
  const m = String(dateStr).trim().match(/^(\d{1,2})[.\-](\d{1,2})[.\-](\d{4})$/);
  if (!m) return dateStr;
  return m[1].padStart(2, "0") + "/" + m[2].padStart(2, "0") + "/" + m[3];
}

// ══════════════════════════════════════════════════════════════════
// [Task #268] קריאת המסמך המקורי מ-Drive — חלק קובץ (inline_data) ל-Gemini.
// זהה ללוגיקה ב-S09 (_s09_fetchOriginalPart) — אותו דפוס כמו זוג פונקציות ה-TXT.
// ══════════════════════════════════════════════════════════════════

function _s13_fetchOriginalPart(fileId) {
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
      Logger.log("[S13] המסמך המקורי בפורמט לא נתמך (" + mimeType + ") — fileId: " + fileId + " — חוזר ל-TXT");
      return null;
    }
    if (file.getSize() > maxBytes) {
      Logger.log("[S13] המסמך המקורי גדול מ-15MB (" + file.getSize() + " בייט) — fileId: " + fileId + " — חוזר ל-TXT");
      return null;
    }
    return { inline_data: { mime_type: mimeType, data: Utilities.base64Encode(file.getBlob().getBytes()) } };
  } catch (e) {
    Logger.log("[S13] שגיאת קריאת המסמך המקורי — fileId: " + fileId + " | שגיאה: " + e.message + " — חוזר ל-TXT");
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// קריאת Gemini בפועל — מקבלת פרומפט מוכן (מ-_s13_buildPrompt), מחזירה
// אובייקט מפוענח {results:[{rowIndex,fields},...]} או null בכשל.
// טיפול שגיאות זהה ל-_s09_callGemini (HTTP/finishReason/JSON parse).
// ══════════════════════════════════════════════════════════════════

let _s13_lastFailReason = "";
let _s13_usage = { calls: 0, tokensIn: 0, tokensOut: 0, tokensThink: 0 }; // מאופס בתחילת כל מסמך

// [Task #293] פענוח JSON עמיד: סוגר עודף ({...}} או ]}} באמצע) וטקסט אחרי סוף האובייקט לא פוסלים תשובה תקינה.
// תשובה קטועה (סוגריים שלא נסגרו) — שגיאה, כמו קודם
function _s13_parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (err) {
    const start = text.search(/[{\[]/);
    if (start === -1) throw err;
    const stack = [];
    let out = "", inString = false, escaped = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        out += c;
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === '"') inString = false;
        continue;
      }
      if (c === '"') inString = true;
      else if (c === "{" || c === "[") stack.push(c === "{" ? "}" : "]");
      else if (c === "}" || c === "]") {
        if (stack[stack.length - 1] !== c) continue; // סוגר עודף
        stack.pop();
      }
      out += c;
      if (stack.length === 0) return JSON.parse(out);
    }
    throw err;
  }
}

function _s13_callGemini(prompt, originalPart) {
  let raw = null;
  _s13_lastFailReason = "";
  try {
    const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
    const url    = "https://generativelanguage.googleapis.com/v1beta/models/" +
                   S13_GEMINI_MODEL + ":generateContent?key=" + apiKey;

    // [Task #268] חלק הקובץ המקורי (אופציונלי) נשלח כחלק ראשון, לפני הטקסט — כמו ב-S09
    const parts = originalPart ? [originalPart, { text: prompt }] : [{ text: prompt }];

    const payload = {
      contents: [{ parts: parts }],
      // [Task #276] responseMimeType — Gemini מחזיר JSON תקין (כולל גרשיים מסומנים בראשי תיבות עבריים), כמו S06
      generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 32768, thinkingConfig: { thinkingBudget: 0 } }
    };

    const response = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    const responseCode = response.getResponseCode();
    const bodyText      = response.getContentText();

    if (responseCode !== 200) {
      _s13_lastFailReason = "HTTP_" + responseCode;
      Logger.log("[S13] שגיאת HTTP מ-Gemini — קוד: " + responseCode +
        " | גוף תשובה (1000 תווים ראשונים): " + bodyText.substring(0, 1000));
      return null;
    }

    const json      = JSON.parse(bodyText);
    const candidate = json.candidates && json.candidates[0];

    // [Task #222] צריכת הטוקנים — מצטברת על כל הקריאות של המסמך
    const usage = json.usageMetadata || {};
    _s13_usage.calls++;
    _s13_usage.tokensIn    += usage.promptTokenCount     || 0;
    _s13_usage.tokensOut   += usage.candidatesTokenCount || 0;
    _s13_usage.tokensThink += usage.thoughtsTokenCount   || 0;

    if (!candidate) {
      _s13_lastFailReason = "NO_CANDIDATE";
      Logger.log("[S13] Gemini לא החזיר candidates — promptFeedback: " +
        JSON.stringify(json.promptFeedback || {}));
      return null;
    }

    if (candidate.finishReason && candidate.finishReason !== "STOP") {
      _s13_lastFailReason = candidate.finishReason;
      Logger.log("[S13] Gemini הסתיים עם finishReason לא תקין: " + candidate.finishReason +
        " | candidate (1000 תווים ראשונים): " + JSON.stringify(candidate).substring(0, 1000));
      return null;
    }

    const textPart = candidate.content && candidate.content.parts &&
                     candidate.content.parts[0] && candidate.content.parts[0].text;

    if (!textPart) {
      _s13_lastFailReason = "NO_TEXT_PART";
      Logger.log("[S13] Gemini החזיר candidate בלי content.parts[0].text — candidate " +
        "(1000 תווים ראשונים): " + JSON.stringify(candidate).substring(0, 1000));
      return null;
    }

    raw = textPart.trim();
    raw = raw.replace(/```json/g, "").replace(/```/g, "").trim();

    // [Task #276] יומן כשל פענוח — הודעת השגיאה ו-300 תווים סביב מקום השבירה
    const logParseContext = function(err, text) {
      const m   = String(err && err.message || "").match(/position (\d+)/);
      const pos = m ? parseInt(m[1], 10) : -1;
      Logger.log("[S13] שגיאת פענוח JSON: " + (err && err.message) + " | אורך תשובה: " + text.length +
        (pos >= 0 ? " | הקשר סביב מקום " + pos + ": " + text.substring(Math.max(0, pos - 150), pos + 150) : ""));
    };

    // [Task #280] Gemini מחזיר לפעמים את רשימת התוצאות כמערך ישיר ([{rowIndex,fields},...])
    // במקום {results:[...]} — עוטפים למבנה הצפוי, כדי שהתוצאות לא יאבדו
    const wrapResults = function(obj) { return Array.isArray(obj) ? { results: obj } : obj; };

    try {
      return wrapResults(_s13_parseJson(raw));
    } catch (parseErr) {
      _s13_lastFailReason = "JSON_PARSE";
      logParseContext(parseErr, raw);
      Logger.log("[S13] פענוח JSON נכשל — raw (1000 תווים ראשונים): " + raw.substring(0, 1000));
      return null;
    }

  } catch (e) {
    _s13_lastFailReason = "EXCEPTION";
    Logger.log("[S13] שגיאת Gemini: " + e.message +
      (raw ? " | raw (1000 תווים ראשונים): " + raw.substring(0, 1000) : ""));
    return null;
  }
}
// ══════════════════════════════════════════════════════════════════
// [Task #293] רק מה שכתוב במסמך — בדיקות קוד על תשובת Gemini לפני הכתיבה.
// evidence = סיכום השורה ביומן + הציטוט מהמסמך (עמודות E + M).
// ══════════════════════════════════════════════════════════════════

// מילים שמעידות במפורש על מצב קליני שאינו פעיל — בלעדיהן הסטטוס נכתב ריק
const S13_STATUS_EVIDENCE = {
  "בהפוגה": /הפוגה|רמיסיה|remission|\bNED\b|no evidence of (disease|recurrence)|(ללא|אין) (עדות|סימני|סימן)/i,
  "חלף":    /חלף|חלפ|נרפא|החלי[םמ]|הסתיי|לשעבר|בעבר|\bresolved\b|\bpast\b|\bformer\b|history of|\bs\/p\b|status post|(מצב|סטטוס) לאחר/i,
  "נשלל":   /נשלל|שלילת|ללא|אין |לא נמצא|ruled out|\bno\b|negative/i
};

const S13_SUPPLY_RE   = /\b(sensor|needles?|lancets?|strips?|syringes?|glucometer)\b|חיישן|מחט|דוקרנ?|מקלונ|סטיק|מזרק|מד סוכר/i;
const S13_STRENGTH_RE = /(?:\d+(?:\.\d+)?\s?\/\s?)?\d+(?:\.\d+)?\s?(?:MCG|MG|IU|G)(?:\s?\/\s?\d+(?:\.\d+)?\s?(?:MCG|MG|IU|ML))?(?![A-Z])/gi;

function _s13_itemStatus(status, evidence) {
  const need = S13_STATUS_EVIDENCE[status];
  return (!need || need.test(evidence || "")) ? status : "";
}

// צד ומצב איבר — רק אם המסמך מזכיר אותם באחת משורותיו (הדוגמאות המאומתות גרמו להעתקת צד ממסמכים אחרים); אחרת
// ריק. כשהמסמך המקורי צורף לקריאה (ctx.hasDocument) שורות היומן הן ראיה חלקית, ולכן הבדיקה לא מופעלת
const S13_SIDE_EVIDENCE = {
  "LAT1": /ימין|ימנ|[Rr]ight|RIGHT|\bR[Tt]\b|\bRE\b|\bOD\b/,
  "LAT2": /שמאל|[Ll]eft|LEFT|\bL[Tt]\b|\bLE\b|\bOS\b/
};
const S13_REMOVED_STATES   = ["OST1", "OST2"];
const S13_REMOVED_EVIDENCE = /כרית|כרות|הוסר|הסרת|הוצא|העדר|היעדר|חסר|קטוע|קטיע|לאחר|שרוול|טבעת|post|status|s\/p|ectomy|remov|resect|absent|amput|sleeve|banding/i;

function _s13_sideCode(option, ctx) {
  const need = option && !ctx.hasDocument ? S13_SIDE_EVIDENCE[option.code] : null;
  return (need && !need.test(ctx.docEvidence || "")) ? null : option;
}

function _s13_organStateCode(option, ctx) {
  if (!option || ctx.hasDocument || S13_REMOVED_STATES.indexOf(option.code) === -1) return option;
  return S13_REMOVED_EVIDENCE.test(ctx.docEvidence || "") ? option : null;
}

// מרשם שבוטל, או פריט שכל תוכנו "לא בוצע" — נשאר ביומן בלבד, לא נשלח ל-Gemini ולא נכתב לגליון יעד
function _s13_notPerformed(r) {
  const summary = (r.summary || "").toString().trim();
  if (/^לא בוצע[.\s]*$/.test(summary)) return true;
  return r.routingCategory === "מרשם תרופה" &&
    /סטטוס\s*:?\s*בוטל|מרשם\s+(ש)?בוטל|\bcancell?ed\b/i.test(summary + " " + (r.citation || ""));
}

// ציוד רפואי שנרשם במסמך כמרשם (חיישן, מחט, מקלון, דוקרן) — בלי חומר פעיל
function _s13_isSupply(fields, evidence) {
  return !(fields.Active_Ingredient || "").toString().trim() &&
    S13_SUPPLY_RE.test((fields.Drug_Name || "") + " " + (evidence || ""));
}

// חוזק יחיד מתוך טקסט ("... TAB 20MG 30 20MG" → "20 MG"); כמה חוזקים שונים → ריק (לא מנחשים)
function _s13_strengthOf(text) {
  const found = (text || "").toString().match(S13_STRENGTH_RE) || [];
  if (!found.length) return "";
  const digits = found.map(function(f) { return (f.match(/\d+(?:\.\d+)?/g) || []).join("/"); });
  if (digits.some(function(d) { return d !== digits[0]; })) return "";
  return found[found.length - 1].replace(/(\d)\s*([A-Za-z])/g, "$1 $2").trim();
}

// מינון: אם אין בו יחידת חוזק ("1 tab") — מוסיפים את החוזק מהשם או מהיומן ("20 MG, 1 tab")
function _s13_drugDosage(dosage, drugName, evidence) {
  const d = (dosage || "").toString().trim();
  if (/\d\s?(MCG|MG|IU|G|GR|UNITS?)(?![A-Z])|מ["״]?ג|מק["״]?ג|מיליגרם|מיקרוגרם|יחידות|%/i.test(d)) return d;
  const strength = _s13_strengthOf(drugName) || _s13_strengthOf(evidence);
  if (!strength) return d;
  return d ? strength + ", " + d : strength;
}

// תדירות בנוסח "Times per" של כללית: "2 Day" = פעמיים ביום, "0 Day" = לא צוין. כל נוסח אחר — ללא שינוי.
// קודם מסיום סיכום היומן (הנוסח המקורי), אחר כך מתשובת Gemini
function _s13_drugFrequency(frequency, summary) {
  const f = (frequency || "").toString().trim();
  const m = (summary || "").toString().match(/(?:^|\s)(\d+)\s+(Day|Week|Month)\s*$/i) || f.match(/^(\d+)\s*(Day|Week|Month)$/i);
  if (!m) return f;
  const n = parseInt(m[1], 10);
  if (n === 0) return "לא צוין";
  const unit = { day: "ביום", week: "בשבוע", month: "בחודש" }[m[2].toLowerCase()];
  return (n === 1 ? "פעם" : n === 2 ? "פעמיים" : n + " פעמים") + " " + unit;
}

// תאריך מתשובת Gemini — רק אם הוא (או החודש והשנה שלו) כתוב בראיה; אחרת ריק
function _s13_dateInEvidence(dateStr, evidence) {
  const norm = _s13_normalizeDate(dateStr);
  const m = String(norm || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return "";
  const d = "0?" + Number(m[1]), mo = "0?" + Number(m[2]), y = "(?:" + m[3] + "|" + m[3].slice(2) + ")", sep = "[./\\-]";
  const full  = new RegExp("(^|\\D)" + d + sep + mo + sep + y + "(\\D|$)");
  const month = new RegExp("(^|[^\\d./\\-])" + mo + sep + m[3] + "(\\D|$)");
  return (full.test(evidence || "") || (Number(m[1]) === 1 && month.test(evidence || ""))) ? norm : "";
}

// סיבת טיפול — רק אם לפחות מילה אחת ממנה (3 תווים ומעלה) כתובה בראיה; אחרת ריק
function _s13_reasonInEvidence(reason, evidence) {
  const r  = (reason || "").toString().trim();
  const ev = (evidence || "").toString().toLowerCase();
  const words = r.toLowerCase().split(/[^A-Za-zא-ת0-9]+/).filter(function(w) { return w.length >= 3; });
  return words.some(function(w) { return ev.indexOf(w) !== -1; }) ? r : "";
}

// מפתחות המדידות שכבר בגליון (תאריך | שם | ערך מספרי) — כדי לא לכתוב אותה מדידה פעמיים
function _s13_measureKey(date, name, valueNum, tz) {
  const d = date instanceof Date ? Utilities.formatDate(date, tz, "dd/MM/yyyy") : String(_s13_normalizeDate(date) || "").trim();
  return d + "|" + String(name || "").trim().toLowerCase() + "|" + String(valueNum);
}

function _s13_existingMeasures(sheet, tz) {
  const keys = {};
  const last = sheet.getLastRow();
  if (last < 5) return keys;
  sheet.getRange(5, 1, last - 4, 15).getValues().forEach(function(r) { // A = Test_Date, B = Test_Name, O = Value_Num
    if (r[14] !== "") keys[_s13_measureKey(r[0], r[1], r[14], tz)] = true;
  });
  return keys;
}

// ══════════════════════════════════════════════════════════════════
// בניית מערך הערכים לשורה בגליון היעד, לפי סדר העמודות המדויק
// ב-COLUMN_MAP.gs (SHEETS_MAP) לכל אחד מ-5 הגליונות.
// ctx = { fileId, issuer, eventDate } — נתונים משותפים מהאירוע המקורי.
// ══════════════════════════════════════════════════════════════════

function _s13_buildRowValues(routingCategory, fields, ctx) {
  const sourceUrl = "https://drive.google.com/file/d/" + ctx.fileId + "/view";

  switch (routingCategory) {

    case "בדיקת דם": {
      // [Task #263] שורה אחת לכל תוצאה (fields = פריט בודד מ-Results), 19 עמודות:
      // Test_Date | Test_Name | Category | Value | Normal_Range | Status | Doctor_Note |
      // Source_URL | File_ID | Doc_Issuer | Medical_System | LOINC_Code | Panel_Code |
      // Specimen | Value_Num | Unit | Ref_Low | Ref_High | Enrich_Status.
      // Medical_System, LOINC_Code, Panel_Code ו-Enrich_Status נשארים ריקים — S15
      // ממלא אותם מהקטלוג (בוטל "דם תמיד SYS06"). Specimen מחוץ לרשימה → "אחר".
      const specimenRaw = (fields.Specimen || "").toString().trim();
      const specimen    = S13_LAB_SPECIMENS.indexOf(specimenRaw) !== -1 ? specimenRaw : "אחר";
      // [Task #293] מדד חיוני בלי טווח ובלי הערכה במסמך — הסטטוס ריק (לא מסיקים "תקין")
      const hasRange    = [fields.Ref_Low, fields.Ref_High, fields.Normal_Range].some(function(v) {
        return v !== null && v !== undefined && v.toString().trim() !== "";
      });
      const assessed    = /תקין|תקינ|גבוה|נמוך|חריג|normal|high|low|elevated/i.test(ctx.evidence || "");
      const labStatus   = (specimen === "מדידה" && !hasRange && !assessed) ? "" : (fields.Status || "");
      return [
        _s13_normalizeDate(ctx.eventDate),
        fields.Test_Name || "",
        fields.Category || "",
        fields.Value || "",
        fields.Normal_Range || "",
        labStatus,
        fields.Doctor_Note || "",
        sourceUrl,
        ctx.fileId,
        ctx.issuer || "",
        "",
        "",
        "",
        specimen,
        _s13_toNumber(fields.Value_Num),
        fields.Unit || "",
        _s13_toNumber(fields.Ref_Low),
        _s13_toNumber(fields.Ref_High),
        ""
      ];
    }

    case "בדיקה גנטית": {
      // [Task #264] שורה אחת לכל תכונה (fields = פריט בודד מ-Results), 17 עמודות:
      // Test_Date | Panel_Name | Gene_Variant | Finding | Clinical_Significance |
      // Recommendation | Source_URL | File_ID | Medical_System | Trait_Code |
      // Panel_Code | Tendency | Gene_Symbol | Variant_ID | Genotype | ACMG_Class |
      // Enrich_Status. Medical_System, Trait_Code, Panel_Code ו-Enrich_Status נשארים
      // ריקים — S15 ממלא מהקטלוג (בוטל "גנטיקה תמיד SYS14"). Finding = שם התכונה,
      // Clinical_Significance = התוצאה המילולית כפי שבמסמך; Tendency מנורמלת לסולם
      // הסגור (_s13_genTendency); ACMG_Class רק מתוך 5 הדרגות, אחרת ריק.
      const acmgRaw = (fields.ACMG_Class || "").toString().trim();
      return [
        _s13_normalizeDate(ctx.eventDate),
        fields.Panel_Name || "",
        fields.Gene_Variant || "",
        fields.Finding || "",
        fields.Clinical_Significance || "",
        fields.Recommendation || "",
        sourceUrl,
        ctx.fileId,
        "",
        "",
        "",
        _s13_genTendency(fields.Tendency),
        fields.Gene_Symbol || "",
        fields.Variant_ID || "",
        fields.Genotype || "",
        S13_GEN_ACMG.indexOf(acmgRaw) !== -1 ? acmgRaw : "",
        ""
      ];
    }

    case "מרשם תרופה":

      // Drug_Name | Active_Ingredient | Dosage | Frequency | Treatment_Reason | Start_Date | End_Date | Status | Doc_Issuer | Source_URL | File_ID
      return [
        fields.Drug_Name || "",
        fields.Active_Ingredient || "",
        // [Task #293] מינון עם החוזק, תדירות מתורגמת, סיבה ותאריך התחלה — רק אם כתובים במסמך
        _s13_drugDosage(fields.Dosage, fields.Drug_Name, ctx.evidence),
        _s13_drugFrequency(fields.Frequency, ctx.summary),
        _s13_reasonInEvidence(fields.Treatment_Reason, ctx.evidence),
        _s13_dateInEvidence(fields.Start_Date, ctx.evidence),
        _s13_normalizeDate(fields.End_Date) || "",
        fields.Status || "פעיל",
        ctx.issuer || "",
        sourceUrl,
        ctx.fileId,
        "SYS00"
      ];

    case "הנחיה":

      // Instruction_Date | Doc_Issuer | Task_Description | Task_Type | Due_Date | Status | Source_URL | File_ID
      return [
        _s13_normalizeDate(ctx.eventDate),
        ctx.issuer || "",
        fields.Task_Description || "",
        fields.Task_Type || "",
        _s13_normalizeDate(fields.Due_Date) || "",
        fields.Status || "פתוח",
        sourceUrl,
        ctx.fileId,
        fields.Medical_System || "SYS00"
      ];

    
    case "מצב רפואי":
    case "ניתוח/פעולה רפואית":
    case "כללי":
    default: {
      // [Task #214] תוקן ל-21 העמודות בפועל של יומן_מצב_רפואי אחרי מיגרציית
      // המבנה (COLUMN_MAP.gs, task214a, 10/09/2026).
      // [Task #220 שלב ב] הורחב ל-22 עמודות (Organ_Code) ו-10 שדות הקידוד
      // מתמלאים מקודי Gemini — רק קוד שקיים בקטלוג (_s13_validateCode),
      // יחד עם השם המנורמל שלו. קוד לא תקין/חסר → ריק. Record_Status="חדש"
      // — הקודים הם הצעה בלבד עד אימות ב-S16.
      // Event_Date | Event_Type | Primary_Diagnosis | Severity_Status |
      // Recommendations | Doc_Issuer | Record_Status | S_Row |
      // Specialty_Name | Medical_System_Name | Event_Code | Event_Description |
      // Severity_Name | Diagnosis_Name | Diagnosis_Certainty | Source_URL |
      // File_ID | Medical_System | Specialty_Code | Severity_Code | Diagnosis_Code | Organ_Code |
      // Organ_State_Code | Organ_Side_Code ([Task #224] ניתוח; [Task #279] גם ממצאים) |
      // Allergen_Code | Reaction ([Task #262] — רק בשורת רגישות A7, אחרת ריקים) |
      // Finding_Term | Finding_Size | Finding_Cause ([Task #281] — מונח קצר, גודל וגורם לכל ממצא, או ריק) |
      // Secondary_Organs (ריק — S16) | Item_Status | Family_Relation ([Task #271 ב1]).
      // S_Row מחושב ע"י VIEWENGINE (refreshMedicalStatusRows) — נשאר ריק כאן.
      // Medical_System_Name נגזר מקוד המערכת הסופי (לא מהטקסט החופשי של S09).
      const cat       = ctx.catalog || {};
      const rawSys    = (fields.Medical_System || "").toString().trim();
      let   sysCode   = S13_BODY_SYSTEMS[rawSys] ? rawSys : "SYS00";
      const eventCode = _s13_validateCode(cat.eventCode, fields.Event_Code);
      const specialty = _s13_validateCode(cat.specialty, fields.Specialty_Code);
      // [Task #271 ב1] היסטוריה ורקע — משפחת אירוע A9 (מאומת מול הקטלוג):
      // A9A היסטוריה משפחתית — איבר, מצב וצד תמיד ריקים (איבר של קרוב, לא של המטופל);
      // A9C חיסון — קוד החיסון (ATC J07) בעמודת החומר, כמו חומר גורם ברגישות.
      const isHistory = !!eventCode && eventCode.code.indexOf(S13_HISTORY_EVENT_CODE_PREFIX) === 0;
      const isFamily  = isHistory && eventCode.code === S13_FAMILY_EVENT_CODE;
      const isVaccine = isHistory && eventCode.code === S13_VACCINE_EVENT_CODE;
      // [Task #271 ב1] רשת ביטחון — מערכת שאומתה ידנית ב-S10 גוברת על מערכת כללית/קוד לא תקין
      // מ-Gemini. לא בשורות היסטוריה ורקע (A9) — לפי כלל (14) יש להן כלל מערכת מכוון משלהן.
      if (sysCode === "SYS00" && !isHistory) {
        const verifiedSys = (ctx.medicalSystem || "").toString().trim();
        const verifiedCode = Object.keys(S13_BODY_SYSTEMS).filter(function(code) {
          return code === verifiedSys || S13_BODY_SYSTEMS[code].nameHe === verifiedSys;
        })[0];
        if (verifiedCode && verifiedCode !== "SYS00") sysCode = verifiedCode;
      }
      const organ     = isFamily ? null : _s13_validateCode(cat.organ, fields.Organ_Code, sysCode);
           // [Task #223] מחלת רקע — חומרה ריקה, ודאות נאכפת ל-CRT4 ("רקע ידוע") בלי קשר לתשובת Gemini
           // [Task #271 ב1] אותו כלל גם לשורת היסטוריה ורקע (A9)
      const isBackground = (ctx.eventType || "").toString().trim() === "מחלת רקע";
      const noSeverity   = isBackground || isHistory;
      const severity  = noSeverity ? null : _s13_validateCode(cat.severity,  fields.Severity_Code);
      const diagnosis = _s13_validateCode(cat.diagnosis, fields.Diagnosis_Code);
      const certainty = _s13_validateCode(cat.certainty, noSeverity ? "CRT4" : fields.Certainty_Code);
      // [Task #224] מצב וצד איבר — רק קוד שקיים בקטלוג (אחרת ריק)
      // [Task #279] לא רק בשורת ניתוח — גם בכל ממצא של מצב רפואי (מצב וצד לכל ממצא)
      const organState = isFamily ? null : _s13_organStateCode(_s13_validateCode(cat.organState, fields.Organ_State_Code), ctx);
      const organSide  = isFamily ? null : _s13_sideCode(_s13_validateCode(cat.organSide,  fields.Organ_Side_Code), ctx);
      // [Task #262] חומר גורם ותגובה — רק בשורת רגישות (קוד אירוע A7 מאומת מול הקטלוג),
      // וקוד החומר רק אם קיים בקטלוג התרופות (אחרת ריק — שם החומר נשאר ב-Primary_Diagnosis)
      // [Task #271 ב1] קוד החומר מותר גם בשורת חיסון (A9C); התגובה — רק ברגישות
      const isAllergy = !!eventCode && eventCode.code.indexOf(S13_ALLERGY_EVENT_CODE_PREFIX) === 0;
      const allergen  = (isAllergy || isVaccine) ? _s13_validateCode(cat.allergen, fields.Allergen_Code) : null;
      const reaction  = isAllergy ? (fields.Reaction || "").toString().trim() : "";
      // [Task #271 ב1] סטטוס הפריט וקרבה — רק ערך מהרשימה הסגורה (אחרת ריק); סטטוס רק ב-A9, קרבה רק ב-A9A
      const itemStatusRaw = (fields.Item_Status || "").toString().trim();
      // [Task #282] סטטוס גם בשורת אבחנה A8 (מצב קליני)
      const isDiagnosis   = !!eventCode && eventCode.code.indexOf(S13_DIAGNOSIS_EVENT_CODE_PREFIX) === 0;
      // [Task #293] אבחנה (A8): "בהפוגה" / "חלף" / "נשלל" — רק אם המסמך אומר זאת, אחרת ריק
      const itemStatusOk  = ((isHistory || isDiagnosis) && S13_ITEM_STATUSES.indexOf(itemStatusRaw) !== -1) ? itemStatusRaw : "";
      const itemStatus    = isDiagnosis ? _s13_itemStatus(itemStatusOk, ctx.evidence) : itemStatusOk;
      const relationRaw   = (fields.Family_Relation || "").toString().trim();
      const relation      = (isFamily && S13_FAMILY_RELATIONS.indexOf(relationRaw) !== -1) ? relationRaw : "";
      return [
        _s13_normalizeDate(ctx.eventDate),
        ctx.eventType || "",
        fields.Primary_Diagnosis || "",
        noSeverity ? "" : (fields.Severity_Status || ""),
        fields.Recommendations || "",
        ctx.issuer || "",
        "חדש",
        "",
        specialty ? specialty.name : "",
        S13_BODY_SYSTEMS[sysCode].nameHe,
        eventCode ? eventCode.code : "",
        eventCode ? eventCode.name : "",
        severity  ? severity.name  : "",
        diagnosis ? diagnosis.name : "",
        certainty ? certainty.code : "",
        sourceUrl,
        ctx.fileId,
        sysCode,
        specialty ? specialty.code : "",
        severity  ? severity.code  : "",
        diagnosis ? diagnosis.code : "",
        organ     ? organ.code     : "",
        organState ? organState.code : "",
        organSide  ? organSide.code  : "",
        allergen   ? allergen.code   : "",
        reaction,
        (fields.Finding_Term  || "").toString().trim(),
        (fields.Finding_Size  || "").toString().trim(),
        (fields.Finding_Cause || "").toString().trim(),
        "",
        itemStatus,
        relation
      ];
    }
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #263] מעבדה ומדדים — סוגי דגימה מותרים, והמרת ערך למספר
// (מחרוזת עם פסיק עשרוני או רווחים → מספר; ערך לא מספרי → ריק)
// ══════════════════════════════════════════════════════════════════

const S13_LAB_SPECIMENS = ["דם", "שתן", "צואה", "מדידה", "אחר"];

// [Task #264] גנטיקה — דרגות נטייה (סולם 4 דרגות) וסיווג ACMG (5 דרגות).
// ערך מחוץ לרשימה (אחרי נרמול מילים נרדפות) נכתב ריק.
const S13_GEN_TENDENCIES = ["אין", "נמוכה", "בינונית", "גבוהה"];
const S13_GEN_TENDENCY_SYNONYMS = { "מוגברת": "גבוהה", "גבוה": "גבוהה", "בינוני": "בינונית", "נמוך": "נמוכה" };
const S13_GEN_ACMG = ["פתוגני", "כנראה פתוגני", "משמעות לא ודאית", "כנראה שפיר", "שפיר"];

function _s13_toNumber(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return isFinite(value) ? value : "";
  const s = value.toString().trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return "";
  return parseFloat(s);
}

// [Task #264] נרמול דרגת נטייה לסולם הסגור — ערך לא מוכר → ריק
function _s13_genTendency(value) {
  const s = (value || "").toString().trim();
  if (S13_GEN_TENDENCIES.indexOf(s) !== -1) return s;
  return S13_GEN_TENDENCY_SYNONYMS[s] || "";
}

// ══════════════════════════════════════════════════════════════════
// כתיבת שורה בודדת לגליון היעד המתאים, לפי S13_TARGET_SHEETS
// [Task #263] בדיקת דם — שורה לכל פריט ב-Results, בכתיבה מרוכזת אחת
// [Task #264] בדיקה גנטית — אותו מסלול: שורה לכל תכונה ב-Results
// ══════════════════════════════════════════════════════════════════

// [Task #281] מחזירה את מספר שורות היעד שנכתבו בפועל (0 = כישלון, אלא אם ctx.supply / ctx.duplicates)
function _s13_writeExtractedRow(ss, routingCategory, fields, ctx) {
  const targetSheetName = S13_TARGET_SHEETS[routingCategory] || S13_TARGET_SHEETS["כללי"];
  const sheet = ss.getSheetByName(targetSheetName);

  if (!sheet) {
    Logger.log("[S13] גליון יעד לא נמצא: " + targetSheetName + " (routingCategory: " + routingCategory + ")");
    return 0;
  }

  // [Task #293] ציוד רפואי — נשאר ביומן האירועים בלבד, לא נכתב לתרופות
  if (routingCategory === "מרשם תרופה" && _s13_isSupply(fields, ctx.evidence)) {
    ctx.supply = true;
    Logger.log("[S13] ציוד רפואי — לא נכתב ל-" + targetSheetName + ": " + (fields.Drug_Name || ctx.summary));
    return 0;
  }

  if (routingCategory === "בדיקת דם" || routingCategory === "בדיקה גנטית") {
    const isGen = routingCategory === "בדיקה גנטית";
    const items = Array.isArray(fields.Results) ? fields.Results : [fields];
    let listRows = items.filter(function(it) {
      if (!it) return false;
      return isGen
        ? ((it.Finding || "").toString().trim() || (it.Gene_Symbol || "").toString().trim())
        : ((it.Test_Name || "").toString().trim() || (it.Value || "").toString().trim());
    }).map(function(it) {
      return _s13_buildRowValues(routingCategory, it, ctx);
    });
    if (listRows.length === 0) {
      Logger.log("[S13] אין " + (isGen ? "תכונות גנטיות" : "תוצאות מעבדה") + " לכתיבה | File_ID: " + ctx.fileId);
      return 0;
    }
    // [Task #293] מדידה (לחץ דם, משקל...) שכבר קיימת בגליון — אותו תאריך, שם וערך — לא נכתבת שוב
    if (!isGen && listRows.some(function(r) { return r[13] === "מדידה"; })) {
      const tz       = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
      const existing = _s13_existingMeasures(sheet, tz);
      const before   = listRows.length;
      listRows = listRows.filter(function(r) {
        return !(r[13] === "מדידה" && r[14] !== "" && existing[_s13_measureKey(r[0], r[1], r[14], tz)]);
      });
      ctx.duplicates = before - listRows.length;
      if (ctx.duplicates) Logger.log("[S13] " + ctx.duplicates + " מדידות כבר קיימות ב-" + targetSheetName + " — לא נכתבו שוב");
      if (listRows.length === 0) return 0;
    }
    sheet.getRange(sheet.getLastRow() + 1, 1, listRows.length, listRows[0].length).setValues(listRows);
    Logger.log("[S13] נכתבו " + listRows.length + (isGen ? " תכונות" : " תוצאות") + " ל-" + targetSheetName + " | File_ID: " + ctx.fileId);
    return listRows.length;
  }

  // [Task #279] ממצאים — שורה לכל פריט ב-Findings ביומן_מצב_רפואי, בכתיבה מרוכזת אחת
  // (אותה תבנית כמו בדיקת דם). שורת ניתוח נשארת שורה אחת. תאימות לאחור: תשובה
  // בלי Findings (פריט בודד) נכתבת כשורה אחת כמו קודם.
  if (targetSheetName === "יומן_מצב_רפואי" && routingCategory !== "ניתוח/פעולה רפואית" &&
      Array.isArray(fields.Findings)) {
    const findingRows = fields.Findings.filter(function(it) {
      return it && (it.Primary_Diagnosis || "").toString().trim();
    }).map(function(it) {
      return _s13_buildRowValues(routingCategory, it, ctx);
    });
    if (findingRows.length === 0) {
      Logger.log("[S13] אין ממצאים לכתיבה ב-Findings | File_ID: " + ctx.fileId);
      return 0;
    }
    sheet.getRange(sheet.getLastRow() + 1, 1, findingRows.length, findingRows[0].length).setValues(findingRows);
    Logger.log("[S13] נכתבו " + findingRows.length + " ממצאים ל-" + targetSheetName + " | File_ID: " + ctx.fileId);
    return findingRows.length;
  }

  const rowValues = _s13_buildRowValues(routingCategory, fields, ctx);
  sheet.appendRow(rowValues);
  Logger.log("[S13] נכתבה שורה ל-" + targetSheetName + " | File_ID: " + ctx.fileId);
  return 1;
}
// ══════════════════════════════════════════════════════════════════
// עיבוד קבוצה מלאה: פרומפט → Gemini → (fallback ל-TXT אם חלקי) →
// כתיבה לגליונות היעד → סימון Extraction_Status="חולץ" על כל שורה
// שטופלה בהצלחה. מחזירה {success, retry, written, failed, targetRows, supplies, duplicates, skipped}.
// [Task #281] written = שורות מקור שחולצו | targetRows = שורות יעד שנכתבו בפועל
// ══════════════════════════════════════════════════════════════════

function _s13_processGroup(ss, sourceSheet, group, sharedCatalog) {
  const t0 = Date.now();
  _s13_usage = { calls: 0, tokensIn: 0, tokensOut: 0, tokensThink: 0 };
  const out = { success: false, retry: false, written: 0, failed: 0, targetRows: 0, supplies: 0, duplicates: 0, skipped: 0 };

  // [Task #293] מרשם שבוטל / "לא בוצע" — מסומן ביומן ולא נשלח ל-Gemini
  const rows = group.rows.filter(function(r) {
    if (!_s13_notPerformed(r)) return true;
    sourceSheet.getRange(r.row, 9).setValue("לא נכתב"); // I = Extraction_Status
    Logger.log("[S13] שורה " + r.row + " — בוטל / לא בוצע, לא נכתב ליעד: " + r.summary);
    out.skipped++;
    return false;
  });
  if (rows.length === 0) { out.success = true; return out; }
  group = { fileId: group.fileId, rows: rows };

  // [Task #220 שלב ב] קטלוג מיפוי_קודים — פעם אחת לכל מסמך, או משותף לכל האצווה (_s13_runBatch)
  const catalog = sharedCatalog || _s13_loadCatalog();
  // [Task #230] דוגמאות מאומתות (S16) — בלי שורות המסמך הנוכחי
  if (catalog) catalog.examples = _s13_loadVerifiedExamples(ss, group.fileId);

  // תוצאות תקינות בלבד: rowIndex שקיים בקבוצה, ושדות (גם אם הוחזרו בלי העטיפה fields)
  const validResults = function(response) {
    const list = response && Array.isArray(response.results) ? response.results : [];
    return list.filter(function(r) { return r && group.rows[r.rowIndex] !== undefined; }).map(function(r) {
      return { rowIndex: Number(r.rowIndex), fields: r.fields || r };
    }).filter(function(r) { // פריט ריק לא נכתב כשורה ריקה — נחשב חסר
      return Object.keys(r.fields).some(function(k) { return k !== "rowIndex" && r.fields[k] !== "" && r.fields[k] !== null; });
    });
  };
  const missingRows = function(results) {
    const have = {};
    results.forEach(function(r) { have[r.rowIndex] = true; });
    return group.rows.map(function(r, idx) { return idx; }).filter(function(idx) { return !have[idx]; });
  };
  const readText = function() {
    const txtUrl = _s13_fetchTxtUrlByFileId(group.fileId);
    return txtUrl ? _s13_fetchTxtContent(txtUrl) : null;
  };
  const busy = function() { return /^HTTP_(429|503)$/.test(_s13_lastFailReason); };

  // [Task #264] בדיקה גנטית ובדיקת דם (רשימת תוצאות) — המסמך עצמו הוא מקור
  // הנתונים (פאנל, המלצה לכל תכונה, גן, טווחים), ולא רק סיכום שורת היומן.
  // לכן המסמך המקורי מצורף כבר בקריאה הראשונה. שאר הסוגים — ללא שינוי.
  // [Task #293] מקור שלא ניתן לצרף (Word, מסמך גוגל, מעל 15MB) — טקסט ההמרה כבר בקריאה הראשונה
  const needsDocument = group.rows.some(function(r) {
    return r.routingCategory === "בדיקה גנטית" || r.routingCategory === "בדיקת דם";
  });
  let originalPart = needsDocument ? _s13_fetchOriginalPart(group.fileId) : null;
  let hasDocument  = !!originalPart;
  let response;

  if (originalPart) {
    response = _s13_callGemini(_s13_buildPrompt(group, "המסמך המקורי מצורף לבקשה זו כקובץ — הוא המקור העיקרי: חלץ ממנו את כל השדות שבסכימה, גם אם אינם מופיעים בשורות לעיל.", catalog), originalPart);
    Logger.log("[S13] File_ID " + group.fileId + " — קריאה ראשונה עם המסמך המקורי (רשימת תוצאות)");
  } else {
    const text  = needsDocument ? readText() : null;
    hasDocument = !!text;
    response = _s13_callGemini(_s13_buildPrompt(group, text, catalog));
  }
  if (!response && busy()) { out.retry = true; return out; }

  let results = validResults(response);
  const missing = missingRows(results);

  // חלופה א' — נופל להקשר המסמך המלא רק אם התשובה חלקית/ריקה.
  // [Task #268] קודם המסמך המקורי (PDF/תמונה) מצורף כקובץ; טקסט ה-TXT רק אם
  // המקור לא זמין (פורמט לא נתמך, קובץ מעל 15MB או כשל קריאה) — כמו ב-S09.
  // [Task #298] הניסיון החוזר משלים רק את השורות החסרות — תוצאות הקריאה הראשונה לא נדרסות
  if (missing.length) {
    Logger.log("[S13] File_ID " + group.fileId + " — חסרות " + missing.length + " מתוך " + group.rows.length + " שורות (סיבה: " +
      (_s13_lastFailReason || "תוצאות חסרות") + "), מנסה שוב עם המסמך המקורי (או TXT כגיבוי)");

    originalPart = originalPart || _s13_fetchOriginalPart(group.fileId);
    const text = originalPart ? null : readText();
    if (originalPart || text) {
      response = _s13_callGemini(_s13_buildPrompt(group, originalPart
        ? "המסמך המקורי מצורף לבקשה זו כקובץ — חפש בו את הפרט החסר." : text, catalog), originalPart);
      Logger.log("[S13] File_ID " + group.fileId + " — ניסיון חוזר עם " + (originalPart ? "המסמך המקורי" : "TXT (גיבוי)"));
      const added = validResults(response).filter(function(r) { return missing.indexOf(r.rowIndex) !== -1; });
      added.forEach(function(r) { r.hasDocument = true; });
      results = results.concat(added);
    }
  }

  if (results.length === 0) {
    out.retry  = busy();
    out.failed = group.rows.length;
    Logger.log("[S13] File_ID " + group.fileId + " — כשל מלא, אין תוצאות לכתיבה (סיבה: " +
      (_s13_lastFailReason || "לא ידועה") + ")");
    return out;
  }

  const docEvidence = group.rows.map(function(r) { return (r.summary || "") + " " + (r.citation || ""); }).join(" ");

  // כל התוצאות של שורת יומן אחת נכתבות יחד, ואז השורה מסומנת פעם אחת
  group.rows.forEach(function(eventRow, idx) {
    const mine = results.filter(function(r) { return r.rowIndex === idx; });
    let rowsWritten = 0, supply = false, existing = 0;

    mine.forEach(function(result) {
      const ctx = {
        fileId:        group.fileId,
        issuer:        eventRow.issuer,
        eventDate:     eventRow.eventDate,
        eventType:     eventRow.eventType,
        medicalSystem: eventRow.medicalSystem,
        summary:       (eventRow.summary || "").toString(),
        evidence:      (eventRow.summary || "") + " " + (eventRow.citation || ""), // [Task #293] מה כתוב במסמך
        docEvidence:   docEvidence,
        hasDocument:   hasDocument || !!result.hasDocument,
        catalog:       catalog
      };
      rowsWritten += _s13_writeExtractedRow(ss, eventRow.routingCategory, result.fields, ctx);
      supply       = supply || !!ctx.supply;
      existing    += ctx.duplicates || 0;
    });

    out.duplicates += existing;
    if (supply) out.supplies++;

    if (rowsWritten > 0 || supply || existing) {
      sourceSheet.getRange(eventRow.row, 9).setValue(supply && !rowsWritten ? "ציוד" : "חולץ"); // I = Extraction_Status
      out.written++;
      out.targetRows += rowsWritten;
    } else {
      out.failed++;
      Logger.log("[S13] שורה " + eventRow.row + " — " + (mine.length ? "לא נכתבה אף שורת יעד" : "אין תוצאה") + ", נשארת ממתינה: " + eventRow.summary);
    }
  });

  out.success = out.written > 0;
  _s13_saveUsage(ss, group.fileId, Math.round((Date.now() - t0) / 1000));
  Logger.log("[S13] File_ID " + group.fileId + " הושלם — חולצו: " + out.written + " | שורות יעד: " + out.targetRows + " | נכשלו: " + out.failed +
    " | ציוד: " + out.supplies + " | מדידות קיימות: " + out.duplicates + " | לא נכתב: " + out.skipped);
  return out;
}

// [Task #222] צריכת הטוקנים של S13 — בתעודת הזהות של המסמך (ניהול_מיילים, עמודה Z, שדה s13), ליד זו של S07 ו-S09.
// שורה ישנה בלי תעודת זהות — ביומן ההרצה בלבד. כשל ברישום לא מפיל את החילוץ
function _s13_saveUsage(ss, fileId, seconds) {
  const usage = Object.assign({ seconds: seconds }, _s13_usage);
  Logger.log("[S13] טוקנים | File_ID " + fileId + " | " + JSON.stringify(usage));
  try {
    const sheet = ss.getSheetByName("ניהול_מיילים");
    const first = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
    const ids   = sheet.getRange(first, 1, sheet.getLastRow() - first + 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if ((ids[i][0] || "").toString().trim() !== fileId) continue;
      const cell = sheet.getRange(first + i, 26); // Z = תעודת זהות
      const raw  = (cell.getValue() || "").toString().trim();
      if (!raw) return;
      const identity = JSON.parse(raw);
      identity.s13 = usage;
      cell.setValue(JSON.stringify(identity));
      return;
    }
  } catch (e) {
    Logger.log("[S13] ⚠️ רישום הטוקנים נכשל: " + e.message);
  }
}