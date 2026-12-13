
  function forceAuthNow() {
    var info   = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL);
    var status = info.getAuthorizationStatus();

    if (status === ScriptApp.AuthorizationStatus.NOT_REQUIRED) {
      SpreadsheetApp.getUi().alert("✅ Already authorized — all scopes granted.");
      return;
    }

    var url = info.getAuthorizationUrl();
    SpreadsheetApp.getUi().alert(
      "🔐 Copy this URL and open it in your browser:\n\n" + url
    );
  }
  /**
 * QA_ONETIME_forceAuthUrlToLog
 * חד-פעמית — קריאה בלבד, לא כותבת לשום גליון, לא נוגעת ב-forceAuthNow הקיימת.
 * מטרה: מפיקה כתובת אישור OAuth מלאה (ScriptApp.getAuthorizationInfo) ומדפיסה
 * אותה ל-Logger בלבד (לא ל-getUi) — כדי שאפשר להריץ אותה ישירות מהעורך
 * (▶️ Run) גם בלי הקשר UI פתוח של גיליון, בלי לזרוק שגיאת "Cannot call
 * SpreadsheetApp.getUi() from this context".
 * שימוש: הרץ מהעורך → פתח יומן ביצוע (Ctrl+Enter) → העתק את כתובת ה-URL
 * → פתח בדפדפן להשלמת אישור הרשאות מלא.
 */
function QA_ONETIME_forceAuthUrlToLog() {
  var info   = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL);
  var status = info.getAuthorizationStatus();

  if (status === ScriptApp.AuthorizationStatus.NOT_REQUIRED) {
    Logger.log("✅ Already authorized — all scopes granted.");
    return;
  }

  var url = info.getAuthorizationUrl();
  Logger.log("🔐 AUTH URL: " + url);
}
  /**
 * QA_ONETIME_scanMedicalTxtIntegrity_Task177
 * חד-פעמית — קריאה בלבד, אינה כותבת לשום גליון.
 * מטרה: סריקת קבצי TXT של שורות עם Doc_Category="רפואי" בלבד (המסמכים
 * שממשיכים בפועל ל-S09/יומן_אירועים_רפואי). מזהה שתי בעיות:
 * (1) תבנית לולאת-חזרה (Task 177) — יחס מילים-ייחודיות נמוך.
 * (2) פער גדול בין "מספר_מילים" שרשום בכותרת הקובץ לספירה בפועל —
 *     עשוי להצביע גם על קובץ ריק/לוגו-בלבד.
 * תוצאות ל-Logger.log בלבד — לא נכתב דבר לגליון.
 */
function QA_ONETIME_scanMedicalTxtIntegrity_Task177() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ניהול_מיילים");
  const lastRow = sheet.getLastRow();
  if (lastRow < 5) { Logger.log("אין נתונים."); return; }

  const TXT_URL_COL = 24; // X
  const CATEGORY_COL = 12; // L — Doc_Category
  const ISSUER_COL   = 10; // J — Doc_Issuer

  const n = lastRow - 4;
  const urls      = sheet.getRange(5, TXT_URL_COL, n, 1).getValues();
  const categories = sheet.getRange(5, CATEGORY_COL, n, 1).getValues();
  const issuers    = sheet.getRange(5, ISSUER_COL, n, 1).getValues();

  const UNIQUE_RATIO_THRESHOLD = 0.20;
  const MIN_WORDS_FOR_CHECK    = 15;
  const HEADER_MISMATCH_FACTOR = 2.0; // פער של פי 2 ומעלה = חשוד

  let suspects = [];
  let errors   = [];
  let checked  = 0;
  let skipped  = 0;

  for (let i = 0; i < urls.length; i++) {
    const row = i + 5;
    const category = (categories[i][0] || "").toString().trim();
    if (category !== "רפואי") { skipped++; continue; }

    const url = (urls[i][0] || "").toString().trim();
    if (!url) { errors.push(row + ": TXT_URL ריק"); continue; }

    const m = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (!m) { errors.push(row + ": TXT_URL לא תקין"); continue; }
    const fileId = m[1];

    try {
      const file = DriveApp.getFileById(fileId);
      const text = file.getBlob().getDataAsString("UTF-8");
      checked++;

      // חילוץ מספר_מילים מהכותרת (נכתב ע"י S06 בזמן ההמרה)
      const headerMatch = text.match(/מספר_מילים:\s*(\d+)/);
      const headerWc = headerMatch ? parseInt(headerMatch[1], 10) : null;

      // התוכן בפועל — אחרי קו ה-====
      const parts = text.split(/={10,}/);
      const body = parts.length > 1 ? parts.slice(1).join("") : text;
      const words = body.split(/\s+/).filter(function(w) { return w.length > 0; });
      const wc = words.length;

      if (wc === 0) {
        suspects.push(row + " | " + (issuers[i][0]||"") + " | 0 מילים בפועל (header=" + headerWc + ")");
        continue;
      }

      const uniqueRatio = new Set(words).size / wc;
      const flags = [];

      if (wc > MIN_WORDS_FOR_CHECK && uniqueRatio < UNIQUE_RATIO_THRESHOLD) {
        flags.push("לולאת-חזרה חשודה (יחס ייחודי=" + uniqueRatio.toFixed(3) + ")");
      }
      if (headerWc && headerWc > 0) {
        const ratio = Math.max(wc, headerWc) / Math.min(wc, headerWc);
        if (ratio >= HEADER_MISMATCH_FACTOR) {
          flags.push("פער כותרת/בפועל (header=" + headerWc + ", actual=" + wc + ")");
        }
      }

      if (flags.length > 0) {
        suspects.push(row + " | " + (issuers[i][0]||"") + " | " + flags.join(" ; "));
      }

    } catch (e) {
      errors.push(row + ": שגיאה - " + e.message);
    }
  }

  Logger.log("=== סיכום סריקה (Task 177/178) ===");
  Logger.log("שורות רפואיות שנבדקו: " + checked + " | דולגו (לא-רפואי): " + skipped);
  Logger.log("");
  Logger.log("=== חשודות (" + suspects.length + ") ===");
  suspects.forEach(function(s) { Logger.log(s); });
  Logger.log("");
  Logger.log("=== שגיאות (" + errors.length + ") ===");
  errors.forEach(function(e) { Logger.log(e); });
}
/**
 * [Task 184] פונקציה חד-פעמית — כותרות באנגלית, שורה 4, בלי getUi().
 * שמות עצמאיים (לא מ-SHEETS_MAP) — עד לעדכון נפרד של SHEETS_MAP.
 * הרצה חד-פעמית בלבד. תוצאה ב"יומן ביצוע" (Logger.log).
 */
function task184_moveHeadersEnglishNoUI() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const targets = {
    "תרופות_קבועות": [
      "Drug_Name", "Active_Ingredient", "Dosage", "Frequency",
      "Treatment_Reason", "Start_Date", "End_Date", "Status",
      "Doc_Issuer", "Source_URL", "File_ID"
    ],
    "יומן_מצב_רפואי": [
      "Event_Date", "Event_Type", "Medical_System", "Issuer",
      "Primary_Diagnosis", "Severity_Status", "Recommendations",
      "Source_URL", "File_ID", "Doc_Issuer", "Record_Status"
    ],
    "בדיקות_דם": [
      "Test_Date", "Test_Name", "Category", "Value",
      "Normal_Range", "Status", "Doctor_Note", "Source_URL",
      "File_ID", "Doc_Issuer"
    ],
    "בדיקות_גנטיות": [
      "Test_Date", "Panel_Name", "Gene_Variant", "Finding",
      "Clinical_Significance", "Recommendation", "Source_URL", "File_ID"
    ],
    "הנחיות_רפואיות_ומשימות": [
      "Instruction_Date", "Doc_Issuer", "Task_Description", "Task_Type",
      "Due_Date", "Status", "Source_URL", "File_ID"
    ]
  };

  Object.keys(targets).forEach(function(sheetName) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) { Logger.log("❌ גליון לא נמצא: " + sheetName); return; }

    const headers   = targets[sheetName];
    const headerRow = (SHEET_CONFIG[sheetName] && SHEET_CONFIG[sheetName].HEADER_ROW) || 1;
    const totalCols = headers.length;

    // כתיבת הכותרת החדשה (אנגלית) לשורה 4
    sheet.getRange(headerRow, 1, 1, totalCols).setValues([headers]);
    sheet.getRange(headerRow, 1, 1, totalCols).setFontWeight("bold");

    // ניקוי הכותרת הישנה (עברית) שנשארה בשורה 1
    if (headerRow !== 1) {
      sheet.getRange(1, 1, 1, totalCols).clearContent();
      sheet.getRange(1, 1, 1, totalCols).setFontWeight("normal");
    }

    // הקפאת 4 שורות
    sheet.setFrozenRows(4);

    Logger.log("✅ " + sheetName + " — " + totalCols + " כותרות אנגליות בשורה " + headerRow + ", 4 שורות הוקפאו");
  });

  Logger.log("--- סיום Task 184 (אנגלית) ---");
}
/**
 * [Task 184] פונקציה חד-פעמית — עיצוב 4 השורות הראשונות ב-5 גליונות היעד
 * של S09, בהתאם למודל העיצוב הקיים ב-יומן_אירועים_רפואי / דוגמאות_למידה
 * (רקע #1A3A5C בשורת הכותרת, טקסט לבן מודגש, שורות 1-3 לבנות).
 * אינה תלויה ב-SpreadsheetApp.getUi(). הרצה חד-פעמית בלבד.
 */
function task184_formatHeaderRowsNoUI() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const targets = [
    "תרופות_קבועות",
    "יומן_מצב_רפואי",
    "בדיקות_דם",
    "בדיקות_גנטיות",
    "הנחיות_רפואיות_ומשימות"
  ];

  targets.forEach(function(sheetName) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) { Logger.log("❌ גליון לא נמצא: " + sheetName); return; }

    const lastCol = sheet.getLastColumn() || sheet.getMaxColumns();

    // שורות 1-3 — רקע לבן, בלי עיצוב מיוחד
    sheet.getRange(1, 1, 3, lastCol)
      .setBackground("#FFFFFF")
      .setFontWeight("normal");

    // שורה 4 — כותרת: רקע נייבי כהה, טקסט לבן מודגש
    sheet.getRange(4, 1, 1, lastCol)
      .setBackground("#1A3A5C")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold");

    // גבהי שורות תואמים למודל
    sheet.setRowHeight(1, 15);
    sheet.setRowHeight(2, 40);
    sheet.setRowHeight(3, 15);
    sheet.setRowHeight(4, 26);

    Logger.log("✅ " + sheetName + " — עיצוב 4 שורות הושלם");
  });

  Logger.log("--- סיום עיצוב Task 184 ---");
}
/**
 * [Task 185] פונקציה חד-פעמית — יוצרת את הגליון "דוגמאות_למידה_S10"
 * (אם עדיין לא קיים), כותבת כותרות מ-SHEETS_MAP לשורה 4, מעצבת לפי
 * התקן (רקע #1A3A5C, טקסט לבן מודגש, שורות 1-3 לבנות), מקפיאה 4 שורות.
 * אינה תלויה ב-SpreadsheetApp.getUi(). הרצה חד-פעמית בלבד.
 */
function task185_createLearningSheetS10NoUI() {
  const SHEET_NAME = "דוגמאות_למידה_S10";
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let sheet = ss.getSheetByName(SHEET_NAME);
  if (sheet) {
    Logger.log("⚠️ גליון '" + SHEET_NAME + "' כבר קיים — לא נוצר מחדש, רק מעדכן כותרת/עיצוב.");
  } else {
    sheet = ss.insertSheet(SHEET_NAME);
    Logger.log("✅ גליון '" + SHEET_NAME + "' נוצר.");
  }

  const cols = SHEETS_MAP[SHEET_NAME];
  if (!cols) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP עבור: " + SHEET_NAME); return; }

  const headerRow = (SHEET_CONFIG[SHEET_NAME] && SHEET_CONFIG[SHEET_NAME].HEADER_ROW) || 4;
  const totalCols = cols.length;
  const headers   = new Array(totalCols).fill("");
  cols.forEach(function(c) { headers[c.col - 1] = c.name || ""; });

  // כתיבת הכותרת לשורה 4
  sheet.getRange(headerRow, 1, 1, totalCols).setValues([headers]);
  sheet.getRange(headerRow, 1, 1, totalCols)
    .setBackground("#1A3A5C")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");

  // שורות 1-3 — רקע לבן
  sheet.getRange(1, 1, 3, totalCols)
    .setBackground("#FFFFFF")
    .setFontWeight("normal");

  // גבהי שורות תואמים לתקן
  sheet.setRowHeight(1, 15);
  sheet.setRowHeight(2, 40);
  sheet.setRowHeight(3, 15);
  sheet.setRowHeight(4, 26);

  // הקפאת 4 שורות
  sheet.setFrozenRows(4);

  // עמודה G (Summary) רחבה יותר — טקסט חופשי ארוך
  sheet.setColumnWidth(7, 400);

  Logger.log("✅ " + SHEET_NAME + " — " + totalCols + " עמודות, כותרת בשורה " + headerRow + ", 4 שורות הוקפאו");
}
/**
 * [Task 185] פונקציה חד-פעמית — מוסיפה 2 עמודות סטטוס (H, I) לכותרת
 * (שורה 4) של יומן_אירועים_רפואי: Validation_Status, Extraction_Status.
 * אינה תלויה ב-SpreadsheetApp.getUi(). הרצה חד-פעמית בלבד.
 */
function task185_addStatusColumnsEventsNoUI() {
  const SHEET_NAME = "יומן_אירועים_רפואי";
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) { Logger.log("❌ גליון לא נמצא: " + SHEET_NAME); return; }

  const cols = SHEETS_MAP[SHEET_NAME];
  if (!cols) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP עבור: " + SHEET_NAME); return; }

  const headerRow = (SHEET_CONFIG[SHEET_NAME] && SHEET_CONFIG[SHEET_NAME].HEADER_ROW) || 4;
  const totalCols = cols.length; // 9 כעת

  const headers = new Array(totalCols).fill("");
  cols.forEach(function(c) { headers[c.col - 1] = c.name || ""; });

  // כתיבת כל שורת הכותרת (9 עמודות) — כולל 7 הקיימות (ללא שינוי בפועל) + 2 חדשות
  sheet.getRange(headerRow, 1, 1, totalCols).setValues([headers]);
  sheet.getRange(headerRow, 1, 1, totalCols)
    .setBackground("#1A3A5C")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");

  Logger.log("✅ " + SHEET_NAME + " — עודכן ל-" + totalCols + " עמודות (נוספו Validation_Status, Extraction_Status)");
}
/**
 * [Task 198] פונקציה חד-פעמית — יוצרת את הגליון "ניהול_מיילים_ארכיון"
 * (אם עדיין לא קיים), כותבת כותרות מ-SHEETS_MAP לשורה 4, מעצבת זהה
 * בפועל ל-ניהול_מיילים (רקע #1565C0 בשורת הכותרת, טקסט לבן מודגש,
 * גבהי שורות 13.5/45/15/21, הקפאת 4 שורות + עמודה A). אומת מול הגליון
 * החי (לא מהמודל הכללי של Task 184/185 — שונה בפועל). אינה תלויה
 * ב-SpreadsheetApp.getUi(). הרצה חד-פעמית בלבד.
 */
function task198_createArchiveSheetNoUI() {
  const SHEET_NAME = "ניהול_מיילים_ארכיון";
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let sheet = ss.getSheetByName(SHEET_NAME);
  if (sheet) {
    Logger.log("⚠️ גליון '" + SHEET_NAME + "' כבר קיים — לא נוצר מחדש, רק מעדכן כותרת/עיצוב.");
  } else {
    sheet = ss.insertSheet(SHEET_NAME);
    Logger.log("✅ גליון '" + SHEET_NAME + "' נוצר.");
  }

  const cols = SHEETS_MAP[SHEET_NAME];
  if (!cols) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP עבור: " + SHEET_NAME); return; }

  const headerRow = (SHEET_CONFIG[SHEET_NAME] && SHEET_CONFIG[SHEET_NAME].HEADER_ROW) || 4;
  const totalCols = cols.length;
  const headers   = new Array(totalCols).fill("");
  cols.forEach(function(c) { headers[c.col - 1] = c.name || ""; });

  // כתיבת הכותרת לשורה 4 — צבע זהה בפועל לניהול_מיילים (#1565C0)
  sheet.getRange(headerRow, 1, 1, totalCols).setValues([headers]);
  sheet.getRange(headerRow, 1, 1, totalCols)
    .setBackground("#1565C0")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");

  // שורות 1-3 — רקע לבן
  sheet.getRange(1, 1, 3, totalCols)
    .setBackground("#FFFFFF")
    .setFontWeight("normal");

  // גבהי שורות זהים בפועל לניהול_מיילים
  sheet.setRowHeight(1, 18);
  sheet.setRowHeight(2, 60);
  sheet.setRowHeight(3, 20);
  sheet.setRowHeight(4, 28);

  // הקפאת 4 שורות + עמודה A — זהה לניהול_מיילים
  sheet.setFrozenRows(4);
  sheet.setFrozenColumns(1);

  Logger.log("✅ " + SHEET_NAME + " — " + totalCols + " עמודות, כותרת בשורה " + headerRow + ", 4 שורות + עמודה A הוקפאו");
}
/**
 * qa_testS13IconPlacement_Task188prep
 * חד-פעמית — בודקת שאפשר להצמיד את אייקון S13 (עמודה F) לגליון
 * יומן_אירועים_רפואי בלי לפגוע בשני האייקונים הקיימים (A ו-C).
 * לא קוראת ל-setupMedicalEventsIcons() המלאה (שמוחקת ובונה הכל מחדש) —
 * רק שולפת את רשומת col:6 מ-MEDICAL_EVENTS_ICON_MAP ומכניסה אותה לבד,
 * כדי לבודד את הבדיקה. אינה מוחקת אייקונים קיימים.
 */
function qa_testS13IconPlacement_Task188prep() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(MEDICAL_EVENTS_SHEET_NAME);
  if (!sheet) { Logger.log("❌ גליון לא נמצא: " + MEDICAL_EVENTS_SHEET_NAME); return; }

  const mapping = MEDICAL_EVENTS_ICON_MAP.filter(function(m) { return m.col === 6; })[0];
  if (!mapping) { Logger.log("❌ לא נמצאה רשומת col:6 ב-MEDICAL_EVENTS_ICON_MAP"); return; }

  try {
    const file     = DriveApp.getFileById(mapping.fileId);
    const blob     = file.getBlob();
    const rowHeight = sheet.getRowHeight(2);
    const iconSize  = Math.max(30, rowHeight - 4);
    const colWidth  = sheet.getColumnWidth(mapping.col);
    const offsetX   = Math.max(0, Math.floor((colWidth - iconSize) / 2));

    const img = sheet.insertImage(blob, mapping.col, 2);
    img.setAltTextTitle(mapping.script);
    img.assignScript(mapping.script);
    img.setWidth(iconSize);
    img.setHeight(iconSize);
    img.setAnchorCell(sheet.getRange(2, mapping.col));
    img.setAnchorCellXOffset(offsetX);
    img.setAnchorCellYOffset(2);

    const labelCell = sheet.getRange(3, mapping.col);
    labelCell.setValue(mapping.label);
    labelCell.setBackground(mapping.bg);
    labelCell.setFontColor(mapping.fg);
    labelCell.setFontWeight("bold");
    labelCell.setFontSize(9);
    labelCell.setHorizontalAlignment("center");
    labelCell.setVerticalAlignment("middle");

    SpreadsheetApp.flush();
    Logger.log("✅ אייקון S13 הוצמד לעמודה F בהצלחה — נדרש אימות ויזואלי ידני (חפיפה/חיתוך/שדה מוסתר).");

  } catch (e) {
    Logger.log("❌ qa_testS13IconPlacement_Task188prep נכשלה: " + e.toString());
  }
}
/**
 * task188prep_setupMedicalEventsIconsNoUI
 * חד-פעמית — עותק של setupMedicalEventsIcons (ViewEngine.gs) בלי קריאות
 * ל-SpreadsheetApp.getUi(), כדי שאפשר יהיה להריץ ישירות מהעורך (בלי הקשר
 * UI פעיל). אותה לוגיקה בדיוק — מוחקת אייקונים קיימים ובונה מחדש את כל
 * 3 האייקונים לפי MEDICAL_EVENTS_ICON_MAP. הודעות הצלחה/שגיאה ל-Logger.log
 * בלבד במקום ui.alert.
 */
function task188prep_setupMedicalEventsIconsNoUI() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MEDICAL_EVENTS_SHEET_NAME);

    if (!sheet) {
      Logger.log("❌ גליון '" + MEDICAL_EVENTS_SHEET_NAME + "' לא נמצא.");
      return;
    }

    const existingImages = sheet.getImages();
    existingImages.forEach(function(img) { img.remove(); });
    SpreadsheetApp.flush();
    Logger.log("[task188prep] נמחקו: " + existingImages.length + " איקונים");

    const rowHeight = sheet.getRowHeight(2);
    const iconSize  = Math.max(30, rowHeight - 4);

    MEDICAL_EVENTS_ICON_MAP.forEach(function(mapping) {
      try {
        const file     = DriveApp.getFileById(mapping.fileId);
        const blob     = file.getBlob();
        const colWidth = sheet.getColumnWidth(mapping.col);
        const offsetX  = Math.max(0, Math.floor((colWidth - iconSize) / 2));

        const img = sheet.insertImage(blob, mapping.col, 2);
        img.setAltTextTitle(mapping.script);
        img.assignScript(mapping.script);
        img.setWidth(iconSize);
        img.setHeight(iconSize);
        img.setAnchorCell(sheet.getRange(2, mapping.col));
        img.setAnchorCellXOffset(offsetX);
        img.setAnchorCellYOffset(2);

        const labelCell = sheet.getRange(3, mapping.col);
        labelCell.setValue(mapping.label);
        labelCell.setBackground(mapping.bg);
        labelCell.setFontColor(mapping.fg);
        labelCell.setFontWeight("bold");
        labelCell.setFontSize(9);
        labelCell.setHorizontalAlignment("center");
        labelCell.setVerticalAlignment("middle");

        Logger.log("[task188prep] נוסף: " + mapping.script + " עמודה " + mapping.col);

      } catch (imgErr) {
        Logger.log("[task188prep] שגיאה: " + mapping.script + " | " + imgErr.toString());
      }
    });

    SpreadsheetApp.flush();
    Logger.log("✅ [task188prep] הושלם — 3 איקונים (A/הרחב, C/S10 אימות, F/S13 חילוץ)");

  } catch (e) {
    Logger.log("❌ [task188prep] שגיאה כללית: " + e.toString());
  }
}
/**
 * task188_addMedicalSystemColumnNoUI
 * חד-פעמית — מוסיפה בפועל את עמודת Medical_System (שנוספה ל-COLUMN_MAP.gs)
 * לסוף 4 מתוך 5 גליונות היעד (תרופות_קבועות/בדיקות_דם/בדיקות_גנטיות/
 * הנחיות_רפואיות_ומשימות). יומן_מצב_רפואי לא נכלל — כבר יש לו Medical_System
 * בעמודה 3 מההתחלה. קוראת את מספר העמודה ישירות מ-SHEETS_MAP, לא קשיח.
 * עיצוב תואם לשורת כותרת קיימת (רקע #1A3A5C, טקסט לבן מודגש).
 */
function task188_addMedicalSystemColumnNoUI() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const targets = [
    "תרופות_קבועות",
    "בדיקות_דם",
    "בדיקות_גנטיות",
    "הנחיות_רפואיות_ומשימות"
  ];

  targets.forEach(function(sheetName) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) { Logger.log("❌ גליון לא נמצא: " + sheetName); return; }

    const cols = SHEETS_MAP[sheetName];
    if (!cols) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP עבור: " + sheetName); return; }

    const colDef = cols.filter(function(c) { return c.name === "Medical_System"; })[0];
    if (!colDef) { Logger.log("❌ Medical_System לא נמצא ב-SHEETS_MAP עבור: " + sheetName); return; }

    const headerRow = (SHEET_CONFIG[sheetName] && SHEET_CONFIG[sheetName].HEADER_ROW) || 4;

    sheet.getRange(headerRow, colDef.col)
      .setValue("Medical_System")
      .setBackground("#1A3A5C")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold");

    Logger.log("✅ " + sheetName + " — Medical_System נוסף לעמודה " + colDef.col);
  });

  Logger.log("--- סיום הוספת Medical_System (Task #188) ---");
}
/**
 * בדיקת E00 עצמאית (Task #203) — קריאה בלבד, ללא כתיבה לגיליון.
 * בודקת רקורסיבית: לכל שורה בניהול_מיילים שיש לה לפחות אירוע אחד
 * ביומן_אירועים_רפואי (לפי File_ID) — בודקת התאמת M, ריקנות S/T, תקינות N.
 * מדפיסה כל ממצא ל-Logger וסיכום מספרי בסוף.
 */
function QA_ONETIME_testE00_EventLogBackcheck_Task203() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const mailSheet   = ss.getSheetByName("ניהול_מיילים");
  const eventsSheet = ss.getSheetByName("יומן_אירועים_רפואי");

  if (!mailSheet || !eventsSheet) {
    Logger.log("❌ שגיאה: לא נמצא אחד הגליונות הנדרשים");
    return;
  }

  const FIRST_DATA_ROW = 5;
  const M_EXPECTED      = "חולץ ליומן אירועים";
  const N_VALID_VALUES  = ["חולץ מלא", "חולץ חלקי"];

  // --- בניית מפת File_ID -> מספר אירועים מתוך יומן_אירועים_רפואי (עמודה G) ---
  const eventsLastRow = eventsSheet.getLastRow();
  const eventFileIdCounts = {};
  if (eventsLastRow >= FIRST_DATA_ROW) {
    const eventFileIds = eventsSheet
      .getRange(FIRST_DATA_ROW, 7, eventsLastRow - FIRST_DATA_ROW + 1, 1)
      .getValues();
    eventFileIds.forEach(function (row) {
      const fid = String(row[0] || "").trim();
      if (!fid) return;
      eventFileIdCounts[fid] = (eventFileIdCounts[fid] || 0) + 1;
    });
  }

  // --- מעבר על ניהול_מיילים ---
  const mailLastRow = mailSheet.getLastRow();
  if (mailLastRow < FIRST_DATA_ROW) {
    Logger.log("אין שורות נתונים בניהול_מיילים");
    return;
  }

  const numRows = mailLastRow - FIRST_DATA_ROW + 1;
  const fileIds = mailSheet.getRange(FIRST_DATA_ROW, 1, numRows, 1).getValues();   // A
  const mVals   = mailSheet.getRange(FIRST_DATA_ROW, 13, numRows, 1).getValues();  // M
  const nVals   = mailSheet.getRange(FIRST_DATA_ROW, 14, numRows, 1).getValues();  // N
  const sVals   = mailSheet.getRange(FIRST_DATA_ROW, 19, numRows, 1).getValues();  // S
  const tVals   = mailSheet.getRange(FIRST_DATA_ROW, 20, numRows, 1).getValues();  // T

  let checkedRows = 0;
  let findingsM = 0;
  let findingsST = 0;
  let findingsN = 0;
  let totalFindings = 0;

  for (let i = 0; i < numRows; i++) {
    const fid = String(fileIds[i][0] || "").trim();
    if (!fid) continue;

    const eventCount = eventFileIdCounts[fid] || 0;
    if (eventCount === 0) continue; // אין אירועים ביומן — לא רלוונטי ל-E00

    checkedRows++;
    const rowNum = FIRST_DATA_ROW + i;
    const mVal = String(mVals[i][0] || "").trim();
    const nVal = String(nVals[i][0] || "").trim();
    const sVal = String(sVals[i][0] || "").trim();
    const tVal = String(tVals[i][0] || "").trim();

    if (mVal !== M_EXPECTED) {
      findingsM++;
      totalFindings++;
      Logger.log(
        "⚠️ שורה " + rowNum + " | File_ID=" + fid +
        " | אירועים ביומן=" + eventCount +
        " | M שגוי: '" + mVal + "' (צפוי: '" + M_EXPECTED + "')"
      );
    }

    if (sVal !== "" || tVal !== "") {
      findingsST++;
      totalFindings++;
      Logger.log(
        "⚠️ שורה " + rowNum + " | File_ID=" + fid +
        " | S/T לא ריקים למרות חילוץ קיים | S='" + sVal + "' T='" + tVal + "'"
      );
    }

    if (N_VALID_VALUES.indexOf(nVal) === -1) {
      findingsN++;
      totalFindings++;
      Logger.log(
        "⚠️ שורה " + rowNum + " | File_ID=" + fid +
        " | N לא תקין: '" + nVal + "' (צפוי אחד מ: " + N_VALID_VALUES.join(" / ") + ")"
      );
    }
  }

  Logger.log("──────────────────────────────");
  Logger.log("סיכום בדיקת E00 (Task #203):");
  Logger.log("שורות עם אירועים ביומן שנבדקו: " + checkedRows);
  Logger.log("ממצאי M שגוי: " + findingsM);
  Logger.log("ממצאי S/T לא ריקים: " + findingsST);
  Logger.log("ממצאי N לא תקין: " + findingsN);
  Logger.log("סה\"כ ממצאים: " + totalFindings);
}

/**
 * QA_ONETIME_restoreOverwrittenDismissNotes_Task203
 * חד-פעמית — מתקנת 24 שורות בגליון ניהול_מיילים שבהן case "e0b_lock"
 * (S11_QArun.gs, לפני שנוסף guard על qaDismissNote) דרס בטעות הערות QA
 * ידניות קיימות בעמודה V (QA_Dismiss_Note) וכתב עליהן את סמן הנעילה
 * החלקית של E0B. משחזרת את הטקסט המקורי בלבד בעמודה V, ורק אחרי אימות
 * כפול לכל שורה: File_ID תואם (עמודה A) + הערך הנוכחי ב-V הוא באמת סמן
 * ה-E0B (אחרת מדלגת — כדי לא לדרוס משהו ששונה ידנית בינתיים).
 * שימוש: הרץ פעם אחת מהעורך (▶️ Run) → פתח יומן ביצוע (Ctrl+Enter) לבדיקה.
 */
function QA_ONETIME_restoreOverwrittenDismissNotes_Task203() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ניהול_מיילים");
  if (!sheet) { Logger.log("❌ גליון 'ניהול_מיילים' לא נמצא."); return; }

  const V_COL = 22; // QA_Dismiss_Note
  const E0B_MARKER = "🔒 אומת E0B — מאושר + TXT + נתונים מלאים";

  const RESTORE_DATA = [
    { row: 5,  fileId: "1Gcc666NGtgxsXYfj3vHUGruQ0Y7S0BJt", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 23, fileId: "1swdJZuuGrb0Slc-9fZZqrmT_wfUrIFQZ", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 24, fileId: "1SIsWTv4DvDCVNX1yRLZys5NR1FeI3kVV", original: "נבדק ידנית — לא רלוונטי (לוגו/ריק)" },
    { row: 29, fileId: "1VJ9IMTzXoNiGE_v1AHj5lMyTKLThvVyQ", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 32, fileId: "1Wt2EqK9iFQv36nRWf4iy0BCTunZIwM1D", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 33, fileId: "1ey9nuQ1Au4FNgRnFHVZh1qSIHHT4CFam", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 34, fileId: "1hjdPa_4j4ZvIvE6tlO2ePuKO3tkWGXkK", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 36, fileId: "1hgOMp0iPbhqTC9y6gFJbkdACNIAIDEz0", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 37, fileId: "1SMxR2hLch-qqmQ2nPSQnYmMkpRrp415h", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 38, fileId: "1HtaF5FM2m1wzCS7Irc5K1UD85ORSSnaz", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 39, fileId: "1AF7xmVZu5Wa8OVdgxh0B6iPnFKvQ2AlN", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 40, fileId: "1WpTjWZlMbf6dG1_zSaC-8QaKH-7FrktG", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 41, fileId: "1EymXIsYeEJGvsrz8vm1oVyjM9cGUOwis", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 42, fileId: "1VjdQPTUXJVW-e9MqdO1Pho7-HxTgWZA3", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 43, fileId: "1sulnp4NfBg8I_BmqDFCN1ROxlijH_Wku", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 46, fileId: "1cTZGJaAm56Cqu5ldtOmaHWLfOz9hbyKW", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 56, fileId: "1LCC-nr4cmo6vyuuHzXMro0ats-lBIOkL", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 57, fileId: "1yLQr5I1PGntbWBqAbcffj1xRcpq_GBcA", original: "נבדק ידנית — לא רלוונטי (לוגו/ריק)" },
    { row: 59, fileId: "1JRvdb6bha6aYA3YQNX6sj-G9lf5u9fnN", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 61, fileId: "1JM4ipAyZiah5NPdnE5zlEeOPTN0tfcTn", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 62, fileId: "1OBQepZ8QeuMV-M53b8-YVZs7QV3XPoGV", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 64, fileId: "1iiQoE75a8LW1VSJ1sTcuN4DEDGVAYfes", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 65, fileId: "1e6x51y7Uy2Ehd-wKReU04_VKznKE7-o7", original: "נבדק ידנית — לא רלוונטי (כפול)" },
    { row: 67, fileId: "1sVLnUC4J5X6k-8dE-otkPRA6z1nGWkfJ", original: "נבדק ידנית — לא רלוונטי (כפול)" }
  ];

  let restored = 0;
  let skipped  = 0;

  RESTORE_DATA.forEach(function(item) {
    const actualFileId = (sheet.getRange(item.row, 1).getValue() || "").toString().trim();
    if (actualFileId !== item.fileId) {
      Logger.log("⛔ דולג — שורה " + item.row + " | File_ID לא תואם (צפוי: " + item.fileId + " | בפועל: " + actualFileId + ")");
      skipped++;
      return;
    }

    const currentV = (sheet.getRange(item.row, V_COL).getValue() || "").toString().trim();
    if (currentV !== E0B_MARKER) {
      Logger.log("⛔ דולג — שורה " + item.row + " | V כבר אינו סמן E0B (בפועל: '" + currentV + "') — לא נוגעים, כנראה כבר טופל");
      skipped++;
      return;
    }

    sheet.getRange(item.row, V_COL).setValue(item.original);
    Logger.log("✅ שוחזר — שורה " + item.row + " | V='" + item.original + "'");
    restored++;
  });

  SpreadsheetApp.flush();
  Logger.log("──────────────────────────────");
  Logger.log("סיכום שחזור: " + restored + " שוחזרו | " + skipped + " דולגו מתוך " + RESTORE_DATA.length);
}
/**
 * [חדש] QA_ONETIME_migrateFileIdToL_Task_SRow — מיגרציה חד-פעמית:
 * יומן_אירועים_רפואי — העתקת File_ID מעמודה G (הישנה) לעמודה L (החדשה),
 * וניקוי G כדי שתשמש מעתה S_Row. הרץ פעם אחת בלבד, לפני הלחיצה
 * הראשונה על "רענן שורות". שימוש: הרץ מהעורך (▶️ Run) → בדוק Logger.
 */
function QA_ONETIME_migrateFileIdToL_Task_SRow() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("יומן_אירועים_רפואי");
  if (!sheet) { Logger.log("❌ גליון 'יומן_אירועים_רפואי' לא נמצא."); return; }

  const firstDataRow = 5;
  const lastRow = sheet.getLastRow();
  if (lastRow < firstDataRow) { Logger.log("אין נתונים — כלום לא הועתק."); return; }

  const numRows = lastRow - firstDataRow + 1;
  const gValues = sheet.getRange(firstDataRow, 7, numRows, 1).getValues(); // G = File_ID הישן

  let migrated = 0;
  let empty    = 0;

  const lValues = gValues.map(function(row) {
    const val = (row[0] || "").toString().trim();
    if (val) { migrated++; return [val]; }
    empty++;
    return [""];
  });

  sheet.getRange(firstDataRow, 12, numRows, 1).setValues(lValues); // כתיבה ל-L
  sheet.getRange(firstDataRow, 7, numRows, 1).clearContent();       // ניקוי G

  SpreadsheetApp.flush();
  Logger.log("──────────────────────────────");
  Logger.log("מיגרציה הושלמה: " + migrated + " הועתקו ל-L | " + empty + " היו ריקים | סה\"כ שורות: " + numRows);
}
/**
 * AAA_FORCE_OAUTH_PROMPT_ALL — פונקציה חד-פעמית לאילוץ בקשת הרשאות
 * מלאה (Drive, Gmail, UrlFetchApp, Sheets) בבת אחת. יש להריץ אותה
 * מתוך התפריט הזמני בגליון (AAA_ADD_TEMP_MENU) — לא ישירות מהעורך.
 * דפוס מוכח מ-13/07 ו-04/08/2026: הרשאות Gmail/UrlFetch דורשות
 * הקשר UI אמיתי של גליון פעיל כדי להציג את חלון ההסכמה.
 * [Task #260] נוספו שתי בדיקות: פתיחת גליון לפי מזהה (openById — הרשאה
 * מלאה לגליונות, נדרשת ליישום האינפוגרפיקה), וחלון בתוך הגליון — התוצאה
 * מוצגת בחלון אמיתי (showModalDialog); אם החלון נכשל — הודעה רגילה עם ❌.
 */
function AAA_FORCE_OAUTH_PROMPT_ALL() {
  var ui = SpreadsheetApp.getUi();
  var results = [];

  try {
    DriveApp.getRootFolder().getName();
    results.push("✅ Drive — תקין");
  } catch (e) {
    results.push("❌ Drive — " + e.message);
  }

  try {
    GmailApp.getInboxUnreadCount();
    results.push("✅ Gmail — תקין");
  } catch (e) {
    results.push("❌ Gmail — " + e.message);
  }

  try {
    UrlFetchApp.fetch("https://www.google.com");
    results.push("✅ UrlFetch (רשת חיצונית/AI) — תקין");
  } catch (e) {
    results.push("❌ UrlFetch — " + e.message);
  }

  try {
    SpreadsheetApp.getActiveSpreadsheet().getName();
    results.push("✅ Sheets — תקין");
  } catch (e) {
    results.push("❌ Sheets — " + e.message);
  }

  try {
    SpreadsheetApp.openById("1uYnt-wleYpuk1ZrX7fTn2HDZ12PNWBEFRDGqHQN_U4I").getName();
    results.push("✅ Sheets לפי מזהה (openById) — תקין");
  } catch (e) {
    results.push("❌ Sheets לפי מזהה (openById) — " + e.message);
  }

  // חלון בתוך הגליון — הצלחת ההצגה היא עצמה הבדיקה
  var lines = results.concat(["✅ חלון בתוך הגליון (Container UI) — תקין"]);
  try {
    var body = lines.map(function(line) {
      return line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }).join("<br>");
    var html = HtmlService
      .createHtmlOutput('<div style="direction:rtl;text-align:right;font-family:Arial;font-size:14px;line-height:1.8;">' + body + '</div>')
      .setWidth(560)
      .setHeight(320);
    ui.showModalDialog(html, "בדיקת הרשאות מלאה — תוצאה");
  } catch (e) {
    results.push("❌ חלון בתוך הגליון (Container UI) — " + e.message);
    ui.alert("בדיקת הרשאות מלאה — תוצאה", results.join("\n"), ui.ButtonSet.OK);
  }
}

/**
 * AAA_TEST_CONTAINER_UI_REAL — [חדש] בדיקה אמיתית של הרשאת
 * script.container.ui. בניגוד ל-ui.alert (לא דורש הרשאה זו כלל),
 * הפונקציה הזו קוראת בפועל ל-showModalDialog — הקריאה היחידה שמפעילה
 * בקשת הסכמה אמיתית לסקופ הזה. יש להריץ אך ורק מהתפריט הזמני בגליון
 * (AAA_ADD_TEMP_MENU) כדי שחלון ההסכמה של גוגל יופיע.
 */
function AAA_TEST_CONTAINER_UI_REAL() {
  var ui   = SpreadsheetApp.getUi();
  var html = HtmlService
    .createHtmlOutput('<p style="direction:rtl;text-align:right;font-family:Arial;">בדיקת הרשאת חלון הצליחה ✅</p>')
    .setWidth(300)
    .setHeight(100);
  ui.showModalDialog(html, 'בדיקת הרשאת Container UI');
}

/**
 * AAA_ADD_TEMP_MENU — מוסיפה תפריט זמני לגליון החי עם קישור ל-
 * AAA_FORCE_OAUTH_PROMPT_ALL ול-AAA_TEST_CONTAINER_UI_REAL. יש להריץ
 * פעם אחת מהעורך (▶️ Run) — זו קריאה בטוחה (SpreadsheetApp.getUi
 * בלבד) שלא דורשת הרשאה חדשה ולא אמורה להיכשל. אחרי ההרצה, תפריט
 * "🔐 תיקון הרשאות" יופיע בסרגל התפריטים של הגליון עצמו — יש ללחוץ
 * על הפריטים משם (לא מהעורך).
 */
function AAA_ADD_TEMP_MENU() {
  SpreadsheetApp.getUi()
    .createMenu('🔐 תיקון הרשאות')
    .addItem('הרץ בדיקת הרשאות מלאה', 'AAA_FORCE_OAUTH_PROMPT_ALL')
    .addItem('בדיקת הרשאת חלון (Container UI)', 'AAA_TEST_CONTAINER_UI_REAL')
    .addToUi();
}

/**
 * task206_migrateMedicalStatusColumnsNoUI
 * חד-פעמית — מסדרת מחדש את הנתונים הקיימים ביומן_מצב_רפואי מהמבנה הישן
 * (11 עמודות: Event_Date, Event_Type, Medical_System, Issuer,
 * Primary_Diagnosis, Severity_Status, Recommendations, Source_URL,
 * File_ID, Doc_Issuer, Record_Status) למבנה החדש (12 עמודות, Task #206
 * — ראה SHEETS_MAP["יומן_מצב_רפואי"], COLUMN_MAP.gs). עמודת Issuer
 * (הישנה, D) מוסרת — לפי החלטת עמוס (מוחלפת ב-Medical_System_Name).
 * Medical_System_Name (C החדשה) ו-S_Row (I החדשה) נכתבות ריקות כאן —
 * מחושבות בפועל ע"י refreshMedicalStatusRows (כפתור "רענן שורות").
 * כותבת גם את שורת הכותרת החדשה (12 שמות, מ-SHEETS_MAP, לא קשיח).
 * להריץ פעם אחת מהעורך (▶️ Run), לפני שימוש ראשון באיקוני Task #206.
 */
function task206_migrateMedicalStatusColumnsNoUI() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("יומן_מצב_רפואי");
  if (!sheet) { Logger.log("❌ גליון לא נמצא: יומן_מצב_רפואי"); return; }

  const headerRow    = (SHEET_CONFIG["יומן_מצב_רפואי"] && SHEET_CONFIG["יומן_מצב_רפואי"].HEADER_ROW) || 4;
  const firstDataRow = (SHEET_CONFIG["יומן_מצב_רפואי"] && SHEET_CONFIG["יומן_מצב_רפואי"].FIRST_DATA_ROW) || 5;
  const lastRow       = sheet.getLastRow();

  // כתיבת שורת כותרת חדשה (12 עמודות), לפי הסדר ב-SHEETS_MAP — לא קשיח
  const cols = SHEETS_MAP["יומן_מצב_רפואי"];
  if (!cols) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP עבור: יומן_מצב_רפואי"); return; }
  const sortedCols    = cols.slice().sort(function(a, b) { return a.col - b.col; });
  const headerValues  = [sortedCols.map(function(c) { return c.name; })];
  sheet.getRange(headerRow, 1, 1, sortedCols.length)
    .setValues(headerValues)
    .setBackground("#1A3A5C")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");
  Logger.log("✅ שורת כותרת עודכנה ל-12 עמודות");

  if (lastRow < firstDataRow) {
    Logger.log("--- אין שורות נתונים למיגרציה ---");
    return;
  }

  const numRows = lastRow - firstDataRow + 1;
  const oldData = sheet.getRange(firstDataRow, 1, numRows, 11).getValues();

  const newData = oldData.map(function(old) {
    return [
      old[0],   // Event_Date
      old[1],   // Event_Type
      "",       // Medical_System_Name — יחושב ע"י refreshMedicalStatusRows
      old[4],   // Primary_Diagnosis
      old[5],   // Severity_Status
      old[6],   // Recommendations
      old[10],  // Record_Status
      old[9],   // Doc_Issuer
      "",       // S_Row — יחושב ע"י refreshMedicalStatusRows
      old[2],   // Medical_System (קוד גולמי)
      old[8],   // File_ID
      old[7]    // Source_URL
    ];
  });

  // ניקוי הטווח הישן (11 עמודות) לפני כתיבת 12 החדשות
  sheet.getRange(firstDataRow, 1, numRows, 11).clearContent();
  sheet.getRange(firstDataRow, 1, numRows, 12).setValues(newData);

  Logger.log("✅ הועברו " + numRows + " שורות למבנה החדש (12 עמודות)");
  Logger.log("--- סיום מיגרציית יומן_מצב_רפואי (Task #206) ---");
}

/**
 * task206b_migrateMedicalStatusETCodeNoUI
 * חד-פעמית — מרחיבה את יומן_מצב_רפואי מהמבנה בן 12 העמודות (Task #206,
 * שלב 1) למבנה בן 13 העמודות (הרחבת Task #206, ET_CODE) — ראה
 * SHEETS_MAP["יומן_מצב_רפואי"], COLUMN_MAP.gs. ET_CODE (K החדשה) נכתבת
 * ריקה כאן — מחושבת בפועל ע"י refreshMedicalStatusRows (כפתור "רענן
 * שורות"). File_ID ו-Source_URL זזות עמודה אחת ימינה (K→L, L→M).
 * כותבת גם את שורת הכותרת החדשה (13 שמות, מ-SHEETS_MAP, לא קשיח).
 * להריץ פעם אחת מהעורך (▶️ Run), לפני שימוש ראשון ב-ET_CODE.
 */
function task206b_migrateMedicalStatusETCodeNoUI() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("יומן_מצב_רפואי");
  if (!sheet) { Logger.log("❌ גליון לא נמצא: יומן_מצב_רפואי"); return; }

  const headerRow    = (SHEET_CONFIG["יומן_מצב_רפואי"] && SHEET_CONFIG["יומן_מצב_רפואי"].HEADER_ROW) || 4;
  const firstDataRow = (SHEET_CONFIG["יומן_מצב_רפואי"] && SHEET_CONFIG["יומן_מצב_רפואי"].FIRST_DATA_ROW) || 5;
  const lastRow       = sheet.getLastRow();

  // כתיבת שורת כותרת חדשה (13 עמודות), לפי הסדר ב-SHEETS_MAP — לא קשיח
  const cols = SHEETS_MAP["יומן_מצב_רפואי"];
  if (!cols) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP עבור: יומן_מצב_רפואי"); return; }
  const sortedCols    = cols.slice().sort(function(a, b) { return a.col - b.col; });
  const headerValues  = [sortedCols.map(function(c) { return c.name; })];
  sheet.getRange(headerRow, 1, 1, sortedCols.length)
    .setValues(headerValues)
    .setBackground("#1A3A5C")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");
  Logger.log("✅ שורת כותרת עודכנה ל-13 עמודות");

  if (lastRow < firstDataRow) {
    Logger.log("--- אין שורות נתונים למיגרציה ---");
    return;
  }

  const numRows = lastRow - firstDataRow + 1;
  const oldData = sheet.getRange(firstDataRow, 1, numRows, 12).getValues();

  const newData = oldData.map(function(old) {
    return [
      old[0],   // Event_Date
      old[1],   // Event_Type
      old[2],   // Medical_System_Name
      old[3],   // Primary_Diagnosis
      old[4],   // Severity_Status
      old[5],   // Recommendations
      old[6],   // Record_Status
      old[7],   // Doc_Issuer
      old[8],   // S_Row
      old[9],   // Medical_System (קוד גולמי)
      "",       // ET_CODE — יחושב ע"י refreshMedicalStatusRows
      old[10],  // File_ID (הוזז מ-K ל-L)
      old[11]   // Source_URL (הוזז מ-L ל-M)
    ];
  });

  // ניקוי הטווח הישן (12 עמודות) לפני כתיבת 13 החדשות
  sheet.getRange(firstDataRow, 1, numRows, 12).clearContent();
  sheet.getRange(firstDataRow, 1, numRows, 13).setValues(newData);

  Logger.log("✅ הועברו " + numRows + " שורות למבנה החדש (13 עמודות)");
  Logger.log("--- סיום מיגרציית ET_CODE ביומן_מצב_רפואי (הרחבת Task #206) ---");
}

/**
 * task206c_buildCodeMapSheetNoUI
 * חד-פעמית — יוצרת את גליון מיפוי_קודים (הרחבת Task #206): טבלה אחודה
 * למערכות גוף (SYS00-SYS14) וקודי אירוע (ET_CODE) — ראה
 * SHEETS_MAP["מיפוי_קודים"], COLUMN_MAP.gs. כותבת כותרת מוגנת (3 עמודות,
 * מ-SHEETS_MAP, לא קשיח), זורעת 15 שורות מערכת_גוף התחלתיות (SYS00-SYS14,
 * זהה למיפוי הישן MEDICAL_STATUS_BODY_SYSTEMS שהוסר), ומכניסה את אייקון
 * "[ רענן ]" (CODE_MAP_ICON_MAP, ViewEngine.gs). שורות קוד_אירוע לא נזרעות
 * כאן — נוצרות בהדרגה ע"י האייקון (runRefreshIconCodeMap / refreshCodeMapLearning).
 * להריץ פעם אחת מהעורך (▶️ Run), לפני שימוש ראשון בגליון.
 */
function task206c_buildCodeMapSheetNoUI() {
  const ss  = SpreadsheetApp.getActiveSpreadsheet();
  const ui  = SpreadsheetApp.getUi();
  let sheet = ss.getSheetByName(CODE_MAP_SHEET_NAME);

  if (sheet) {
    Logger.log("⚠️ גליון '" + CODE_MAP_SHEET_NAME + "' כבר קיים — לא נוצר מחדש.");
  } else {
    sheet = ss.insertSheet(CODE_MAP_SHEET_NAME);
    Logger.log("✅ גליון '" + CODE_MAP_SHEET_NAME + "' נוצר.");
  }

  const headerRow    = SHEET_CONFIG[CODE_MAP_SHEET_NAME].HEADER_ROW;
  const firstDataRow = SHEET_CONFIG[CODE_MAP_SHEET_NAME].FIRST_DATA_ROW;

  // כתיבת שורת כותרת (3 עמודות), לפי הסדר ב-SHEETS_MAP — לא קשיח
  const cols = SHEETS_MAP[CODE_MAP_SHEET_NAME];
  if (!cols) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP עבור: " + CODE_MAP_SHEET_NAME); return; }
  const sortedCols   = cols.slice().sort(function(a, b) { return a.col - b.col; });
  const headerValues = [sortedCols.map(function(c) { return c.name; })];
  sheet.getRange(headerRow, 1, 1, sortedCols.length)
    .setValues(headerValues)
    .setBackground("#1A3A5C")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");
  try { sheet.getRange(headerRow, 1, 1, sortedCols.length).protect().setWarningOnly(true); } catch (e) {}
  sheet.setFrozenRows(headerRow);
  Logger.log("✅ שורת כותרת נכתבה (" + sortedCols.length + " עמודות)");

  // זריעת 15 שורות מערכת_גוף — רק אם עדיין אין נתונים בגליון
  const lastRow = sheet.getLastRow();
  if (lastRow < firstDataRow) {
    const bodySystems = [
      ["SYS00", "מערכת כללית"], ["SYS01", "מערכת השלד"], ["SYS02", "מערכת השרירים"],
      ["SYS03", "מערכת הכסות"], ["SYS04", "מערכת העצבים"], ["SYS05", "המערכת האנדוקרינית"],
      ["SYS06", "מערכת הדם וכלי הדם"], ["SYS07", "מערכת הלימפה"], ["SYS08", "מערכת החיסון"],
      ["SYS09", "מערכת הנשימה"], ["SYS10", "מערכת העיכול"], ["SYS11", "מערכת השתן"],
      ["SYS12", "מערכת הרבייה"], ["SYS13", "מערכות החישה"], ["SYS14", "מערכת הגנים"]
    ];
    const seedRows = bodySystems.map(function(pair) {
      return [CODE_MAP_TYPE_BODY_SYSTEM, pair[0], pair[1]];
    });
    sheet.getRange(firstDataRow, 1, seedRows.length, 3).setValues(seedRows);
    Logger.log("✅ נזרעו " + seedRows.length + " שורות מערכת_גוף");
  } else {
    Logger.log("⚠️ יש כבר נתונים בגליון — זריעת מערכות הגוף דולגה.");
  }

  // הכנסת אייקון "[ רענן ]" (מחיקת קיים + הכנסה מחדש, כמו setupMedicalStatusIcons)
  const existingImages = sheet.getImages();
  existingImages.forEach(function(img) { img.remove(); });
  SpreadsheetApp.flush();

  const rowHeight = sheet.getRowHeight(2) || 21;
  const iconSize  = Math.max(30, rowHeight - 4);

  CODE_MAP_ICON_MAP.forEach(function(mapping) {
    try {
      const file     = DriveApp.getFileById(mapping.fileId);
      const blob     = file.getBlob();
      const colWidth = sheet.getColumnWidth(mapping.col);
      const offsetX  = Math.max(0, Math.floor((colWidth - iconSize) / 2));

      const img = sheet.insertImage(blob, mapping.col, 2);
      img.setAltTextTitle(mapping.script);
      img.assignScript(mapping.script);
      img.setWidth(iconSize);
      img.setHeight(iconSize);
      img.setAnchorCell(sheet.getRange(2, mapping.col));
      img.setAnchorCellXOffset(offsetX);
      img.setAnchorCellYOffset(2);

      const labelCell = sheet.getRange(3, mapping.col);
      labelCell.setValue(mapping.label);
      labelCell.setBackground(mapping.bg);
      labelCell.setFontColor(mapping.fg);
      labelCell.setFontWeight("bold");
      labelCell.setFontSize(9);
      labelCell.setHorizontalAlignment("center");
      labelCell.setVerticalAlignment("middle");

      Logger.log("✅ אייקון נוסף: " + mapping.script + " עמודה " + mapping.col);
    } catch (imgErr) {
      Logger.log("❌ שגיאת אייקון: " + mapping.script + " | " + imgErr.toString());
    }
  });

  SpreadsheetApp.flush();
  ui.alert("✅ גליון '" + CODE_MAP_SHEET_NAME + "' מוכן — כותרת, מערכות גוף, ואייקון '[ רענן ]'.");
  Logger.log("--- סיום הקמת גליון מיפוי_קודים (הרחבת Task #206) ---");
}

/**
 * task206d_extendMedicalStatusNormalizedColsNoUI
 * חד-פעמית — מרחיבה את יומן_מצב_רפואי מהמבנה בן 13 העמודות (הרחבת
 * Task #206, ET_CODE) למבנה בן 15 העמודות (הרחבת Task #206, סבב 3) —
 * ראה SHEETS_MAP["יומן_מצב_רפואי"], COLUMN_MAP.gs. מוסיפה 2 עמודות
 * חדשות בסוף בלבד (Body_System_Normalized=14, Event_Type_Normalized=15)
 * — אין הזזת נתונים קיימים בעמודות 1-13, רק כתיבת כותרת מורחבת (15
 * שמות, מ-SHEETS_MAP, לא קשיח). שתי העמודות החדשות נשארות ריקות —
 * מחושבות בפועל ע"י refreshMedicalStatusRows (כפתור "רענן שורות").
 * להריץ פעם אחת מהעורך (▶️ Run), לפני שימוש ראשון בעמודות המנורמלות.
 */
function task206d_extendMedicalStatusNormalizedColsNoUI() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("יומן_מצב_רפואי");
  if (!sheet) { Logger.log("❌ גליון לא נמצא: יומן_מצב_רפואי"); return; }

  const headerRow = (SHEET_CONFIG["יומן_מצב_רפואי"] && SHEET_CONFIG["יומן_מצב_רפואי"].HEADER_ROW) || 4;

  // כתיבת שורת כותרת חדשה (15 עמודות), לפי הסדר ב-SHEETS_MAP — לא קשיח
  const cols = SHEETS_MAP["יומן_מצב_רפואי"];
  if (!cols) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP עבור: יומן_מצב_רפואי"); return; }
  const sortedCols   = cols.slice().sort(function(a, b) { return a.col - b.col; });
  const headerValues = [sortedCols.map(function(c) { return c.name; })];
  sheet.getRange(headerRow, 1, 1, sortedCols.length)
    .setValues(headerValues)
    .setBackground("#1A3A5C")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");
  Logger.log("✅ שורת כותרת עודכנה ל-" + sortedCols.length + " עמודות");

  Logger.log("--- סיום הרחבת יומן_מצב_רפואי לעמודות מנורמלות (הרחבת Task #206, סבב 3) ---");
}
/**
 * task212a_populateOrganCodesTestSheet
 * חד-פעמית — Task #212 (פיילוט אינפוגרפיקה רב-שכבתית, ניסוי_מיפוי_קודים).
 * בונה את הרשימה המלאה — כל אחת מ-15 מערכות הגוף (שורת האב, SYS00-SYS14)
 * ומיד אחריה שורות האיברים/הרקמות שלה (SYS00A, SYS00B...) — לגיליון
 * הניסוי ניסוי_מיפוי_קודים, מתא A31 ומטה (עמודות A=Key, B=Normalized_Val
 * בלבד — Raw_Value ו-Icon_Link נשארים ריקים). מנקה קודם את הטווח A31:B200
 * (כדי לא להשאיר שאריות מריצה קודמת), ואז כותב מחדש. כן משנה את כותרת
 * תא A4 ל-"Organ_Code" ותא E4 ל-"Event_Code". לא נוגעת בשום נתון קיים
 * מעל שורה 31. להריץ פעם אחת מהעורך (▶️ Run).
 */
function task212a_populateOrganCodesTestSheet() {
  const SHEET_NAME  = "ניסוי_מיפוי_קודים";
  const START_ROW   = 31;
  const CLEAR_ROWS  = 170; // טווח ניקוי בטוח מעל 103 השורות בפועל

  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) { Logger.log("❌ גליון לא נמצא: " + SHEET_NAME); return; }

  // כותרות עמודות
  sheet.getRange("A4").setValue("Organ_Code");
  sheet.getRange("E4").setValue("Event_Code");

  // מקור: 15 מערכות הגוף (שורת אב) + רשימת האיברים/הרקמות שלכל אחת (שורות בת)
  const systemsOrgans = [
    { sys: "SYS00", name: "מערכת כללית", organs: ["גוף שלם", "מדדים כלליים", "חום", "משקל", "חיוניות כללית"] },
    { sys: "SYS01", name: "מערכת השלד", organs: ["עצמות הגולגולת", "עמוד שדרה", "צלעות", "אגן", "גפיים", "מפרקים", "סחוסים", "רצועות"] },
    { sys: "SYS02", name: "מערכת השרירים", organs: ["שרירי שלד", "גידים", "רצועות שריר", "שרירים חלקים"] },
    { sys: "SYS03", name: "מערכת הכסות", organs: ["עור", "רקמת שומן תת-עורית", "שיער", "ציפורניים", "בלוטות זיעה וחלב"] },
    { sys: "SYS04", name: "מערכת העצבים", organs: ["מוח גדול", "מוח קטן", "גזע המוח", "חוט השדרה", "עצבים פריפריים"] },
    { sys: "SYS05", name: "המערכת האנדוקרינית", organs: ["בלוטת יותרת המוח (היפופיזה)", "תריס", "יותרת התריס", "יותרת הכליה (אדרנל)", "לבלב אנדוקריני"] },
    { sys: "SYS06", name: "מערכת הדם וכלי הדם", organs: ["לב", "עורקים", "ורידים", "נימים", "כדוריות דם", "פלזמה"] },
    { sys: "SYS07", name: "מערכת הלימפה", organs: ["קשריות לימפה (צוואר, בית שחי, מפשעה)", "צינורות לימפה", "טחול", "נוזל הלימפה"] },
    { sys: "SYS08", name: "מערכת החיסון", organs: ["מוח עצם", "תימוס", "שקדים", "נוגדנים", "תאי דם לבנים"] },
    { sys: "SYS09", name: "מערכת הנשימה", organs: ["אף", "לוע", "גרון", "קנה הנשימה", "סמפונות", "ריאות", "סרעפת"] },
    { sys: "SYS10", name: "מערכת העיכול", organs: ["פה", "ושט", "קיבה", "תריסריון", "מעי דק", "מעי גס", "תוספתן", "חלחולת (רקטום)", "כבד", "כיס מרה", "לבלב"] },
    { sys: "SYS11", name: "מערכת השתן", organs: ["כליות", "שופכנים", "שלפוחית השתן", "שופכה"] },
    { sys: "SYS12", name: "מערכת הרבייה", organs: ["ערמונית", "אשכים", "צינור הזרע", "פין", "שחלות", "חצוצרות", "רחם", "צוואר הרחם", "נרתיק"] },
    { sys: "SYS13", name: "מערכות החישה", organs: ["עיניים (ראייה)", "אוזניים (שמיעה ושיווי משקל)", "אף (ריח)", "לשון (טעם)", "עור (מישוש)"] },
    { sys: "SYS14", name: "מערכת הגנים", organs: ["DNA", "כרומוזומים", "גנים", "גרעין התא", "מבנים מולקולריים"] }
  ];

  // בניית שורות הפלט: שורת אב (SYSxx) ואז שורות הבת שלה (SYSxxA, SYSxxB...)
  const outputRows = [];
  systemsOrgans.forEach(function(entry) {
    outputRows.push([entry.sys, entry.name]);
    entry.organs.forEach(function(organName, idx) {
      const letter = String.fromCharCode(65 + idx); // A, B, C...
      outputRows.push([entry.sys + letter, organName]);
    });
  });

  // ניקוי טווח קודם (שאריות מריצה קודמת), ואז כתיבה מחדש
  sheet.getRange(START_ROW, 1, CLEAR_ROWS, 2).clearContent();
  sheet.getRange(START_ROW, 1, outputRows.length, 2).setValues(outputRows);

  SpreadsheetApp.flush();
  Logger.log("✅ נכתבו " + outputRows.length + " שורות (15 מערכות אב + האיברים שלהן), מתא A" + START_ROW +
    " עד A" + (START_ROW + outputRows.length - 1) + ", בגיליון " + SHEET_NAME);
  Logger.log("--- סיום task212a_populateOrganCodesTestSheet ---");
}
/**
 * task212b_populateEventCodesTestSheet
 * חד-פעמית — Task #212 (פיילוט אינפוגרפיקה רב-שכבתית, ניסוי_מיפוי_קודים).
 * בונה מחדש את בלוק קוד_אירוע (עמודות E-I) במבנה מלא — 5 שורות "קטגוריה"
 * (A0-A4, כל אחת עם שם הקטגוריה המלא) ומיד אחרי כל אחת כל קודי האירוע
 * שלה (36 קודים סה"כ), בדיוק כמו מבנה האב-ילדים שנבנה למערכות/איברים.
 * כותבת מתא E5 ומטה (Event_Code, Normalized_Val, Description; עמודת
 * Raw_Value משוחזרת בדיוק לפי מה שהיה קיים בשבעת הקודים המקוריים —
 * A00, A0A, A1A, A1B, A1C — והשאר נשארים ריקים). מניחה שהטווח מתחת
 * לכותרת (E5 ומטה) כבר נוקה ידנית לפני ההרצה. גם כותבת את כותרת תא
 * G4 = "Description". להריץ פעם אחת מהעורך (▶️ Run).
 */
function task212b_populateEventCodesTestSheet() {
  const SHEET_NAME = "ניסוי_מיפוי_קודים";
  const START_ROW  = 5;
  const KEY_COL     = 5; // E = Event_Code
  const DESC_COL    = 7; // G = Description

  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) { Logger.log("❌ גליון לא נמצא: " + SHEET_NAME); return; }

  sheet.getRange(4, DESC_COL).setValue("Description");

  // מקור: 5 קטגוריות, כל אחת עם שם מלא + קודי האירוע שלה
  // כל קוד: [Event_Code, Normalized_Val, Description, Raw_Value]
  const categories = [
    {
      key: "A0", name: "בדיקות דימות (המשך סדרת A0)",
      codes: [
        ["A00", "בדיקה כללית", "בדיקה גופנית / הערכה רפואית שגרתית", "בדיקת כושר עבודה"],
        ["A0A", "בדיקת MRI", "תהודה מגנטית (רקמות רכות, מוח, מפרקים, ערמונית)", "בדיקת MRI של בלוטת הערמונית"],
        ["A0B", "בדיקת CT", "טומוגרפיה ממוחשבת (ראש, חזה, בטן, אגן, אנגיו-CT)", ""],
        ["A0C", "בדיקת אולטרסאונד", "סונר / על-שמע (בטן, דרכי שתן, בלוטת התריס, כלי דם - דופלר)", ""],
        ["A0D", "צילום רנטגן (X-Ray)", "צילומי חזה, עצמות, שלד, שיניים", ""],
        ["A0E", "בדיקת PET-CT", "דימות משולב ברפואה גרעינית (אונקולוגיה, דלקות עמוקות)", ""],
        ["A0F", "מיפוי רדיואיזוטופי", "מיפוי עצמות, מיפוי בלוטת התריס, מיפוי כליות/לב", ""],
        ["A0G", "ממוגרפיה", "דימות ייעודי לרקמת השד", ""],
        ["A0H", "צפיפות עצם (DEXA)", "הערכת אוסטאופורוזיס ומסת עצם", ""]
      ]
    },
    {
      key: "A1", name: "בדיקות דם ומעבדה נוזלית (המשך סדרת A1)",
      codes: [
        ["A1A", "בדיקת דם גנטית", "ריצוף גנומי, סקר גנטי, בדיקות קריוטיפ", "דוח ממצאים גנטיים"],
        ["A1B", "בדיקת דם אנדוקרינית", "פרופיל הורמונלי (תריס, טסטוסטרון, קורטיזול ועוד)", "בדיקת מעבדה"],
        ["A1C", "בדיקת דם ביוכימיה", "תפקודי כבד, תפקודי כליות, אלקטרוליטים, שומנים, גלוקוז", "בדיקת דם"],
        ["A1D", "ספירת דם מלאה (CBC)", "כדוריות אדומות, כדוריות לבנות, טסיות, המוגלובין", ""],
        ["A1E", "בדיקת קרישת דם", "תפקודי קרישה (PT, INR, PTT, פיברינוגן)", ""],
        ["A1F", "בדיקת סמני דלקת", "שקיעת דם (ESR), חלבון מגיב C (CRP)", ""],
        ["A1G", "בדיקת סרולוגיה ואימונולוגיה", "נוגדנים, מחלות אוטואימוניות, סרולוגיה למזהמים", ""],
        ["A1H", "בדיקת סמני גידול (Tumor Markers)", "PSA (ערמונית), CEA, CA-125, AFP", ""],
        ["A1I", "בדיקת שתן כללית ותרבית", "בדיקת סטיק, מיקרוסקופיה, תרבית חיידקים, איסוף שתן", ""],
        ["A1J", "בדיקות צואה ונוזלי גוף", "דם סמוי, בדיקות פרזיטים, נוזל מפרק, נוזל שדרה (CSF)", ""]
      ]
    },
    {
      key: "A2", name: "בדיקות פיזיולוגיות, תפקודיות וחשמליות (סדרת A2 מוצעת)",
      codes: [
        ["A2A", "בדיקת אק\"ג (ECG)", "רישום הפעילות החשמלית של הלב", ""],
        ["A2B", "אקו לב (Echocardiogram)", "הערכת מבנה ותפקוד הלב ושסתומיו במאמץ/מנוחה", ""],
        ["A2C", "הולטר", "ניטור רציף של קצב לב או לחץ דם למשך 24-48 שעות", ""],
        ["A2D", "בדיקת ארגומטריה", "בדיקת מאמץ ללב על גבי מסילה או אופניים", ""],
        ["A2E", "בדיקת תפקודי ריאות (ספירומטריה)", "נפחי ריאה, קצב זרימת אוויר (אסתמה, COPD)", ""],
        ["A2F", "בדיקת EEG", "רישום גלי מוח ופעילות חשמלית מוחית", ""],
        ["A2G", "בדיקת EMG / הולכה עצבית", "הולכה עצבית ופעילות שרירית פריפרית", ""],
        ["A2H", "בדיקת שינה (פוליסומנוגרפיה)", "ניטור שינה, דום נשימה בשינה", ""],
        ["A2I", "בדיקת אורודינמיקה", "הערכת לחצים וזרימה במערכת השתן התחתונה", ""]
      ]
    },
    {
      key: "A3", name: "בדיקות אנדוסקופיות ופולשניות (סדרת A3 מוצעת)",
      codes: [
        ["A3A", "קולונוסקופיה", "הסתכלות ישירה במעי הגס והרקטום", ""],
        ["A3B", "גסטרוסקופיה", "הסתכלות בוושט, בקיבה ובתריסריון", ""],
        ["A3C", "ציסטוסקופיה", "בדיקה אנדוסקופית של שלפוחית השתן והשופכה", ""],
        ["A3D", "ברונכוסקופיה", "הסתכלות בדרכי הנשימה והריאות", ""],
        ["A3E", "צנתור אבחנתי", "הדגמת עורקים כליליים או היקפיים", ""]
      ]
    },
    {
      key: "A4", name: "בדיקות פתולוגיה וציטולוגיה (סדרת A4 מוצעת)",
      codes: [
        ["A4A", "ביופסיה מחטית (FNA / Core)", "דגימת רקמה מאיבר או גוש (ערמונית, שד, בלוטת תריס)", ""],
        ["A4B", "בדיקה היסטופתולוגית", "ניתוח רקמה שהוצאה בניתוח", ""],
        ["A4C", "בדיקה ציטולוגית", "משטחי תאים (כגון בדיקת פאפ, שטיפות שתן)", ""]
      ]
    }
  ];

  // בניית שורות הפלט: שורת קטגוריה (Key+שם מלא), ואז שורות הקודים שלה (Key+שם+תיאור+Raw_Value)
  const outputRows = [];
  categories.forEach(function(cat) {
    outputRows.push([cat.key, cat.name, "", ""]);
    cat.codes.forEach(function(codeRow) {
      outputRows.push(codeRow);
    });
  });

  sheet.getRange(START_ROW, KEY_COL, outputRows.length, 4).setValues(outputRows);

  SpreadsheetApp.flush();
  Logger.log("✅ נכתבו " + outputRows.length + " שורות (5 קטגוריות + 36 קודי אירוע), מתא E" + START_ROW +
    " עד E" + (START_ROW + outputRows.length - 1) + ", בגיליון " + SHEET_NAME);
  Logger.log("--- סיום task212b_populateEventCodesTestSheet ---");
}

/**
 * task212c_addEventCodeColumnsToTestJournal
 * חד-פעמית — Task #212 (פיילוט אינפוגרפיקה רב-שכבתית).
 * בגליון ניסוי_יומן_מצב_רפואי: מוסיפה 2 עמודות חדשות במיקום 11 (K) —
 * Event_Code (K) ו-Event_Description (L); File_ID ו-Source_URL הקיימות
 * זזות אוטומטית ל-M,N. בנוסף: מגדירה/מחליפה Data Validation בעמודה C
 * (Medical_System_Name, מקור: ניסוי_מיפוי_קודים עמודה B, משורה 31 —
 * מערכות+איברים) ובעמודה K (Event_Code, מקור: ניסוי_מיפוי_קודים עמודה F,
 * משורה 5 — קטגוריות+קודי אירוע). שני הטווחים מזוהים דינמית בזמן ריצה
 * (השורה האחרונה עם תוכן בפועל, לא קבועה בקוד). בעמודה L כותבת נוסחת
 * VLOOKUP לכל שורה (5 עד 204) שמביאה את התיאור הרפואי המלא לפי השם שנבחר
 * בעמודה K. בטוחה להרצה חוזרת — אם K4 כבר "Event_Code" עוצרת בלי לשכפל
 * עמודות. להריץ פעם אחת מהעורך (▶️ Run).
 */
function task212c_addEventCodeColumnsToTestJournal() {
  const SHEET_NAME        = "ניסוי_ יומן_מצב_רפואי";
  const CODES_SHEET_NAME  = "ניסוי_מיפוי_קודים";
  const INSERT_BEFORE_COL = 11; // K
  const FIRST_DATA_ROW    = 5;
  const PREP_ROWS         = 200; // טווח הכנה עתידי ל-Data Validation/נוסחה

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const journalSheet = ss.getSheetByName(SHEET_NAME);
  const codesSheet   = ss.getSheetByName(CODES_SHEET_NAME);
  if (!journalSheet) { Logger.log("❌ גליון לא נמצא: " + SHEET_NAME); return; }
  if (!codesSheet)   { Logger.log("❌ גליון לא נמצא: " + CODES_SHEET_NAME); return; }

  // הגנה מפני הרצה כפולה — אם העמודה כבר קיימת, לא משכפלים
  const existingK4 = journalSheet.getRange(4, INSERT_BEFORE_COL).getValue();
  if (existingK4 === "Event_Code") {
    Logger.log("⚠️ העמודה Event_Code כבר קיימת בעמודה K — לא בוצע שינוי כדי למנוע שכפול.");
    return;
  }

  // שלב 1: הוספת 2 עמודות חדשות במיקום 11 (K) — File_ID/Source_URL זזות אוטומטית ל-M,N
  journalSheet.insertColumnsBefore(INSERT_BEFORE_COL, 2);
  journalSheet.getRange(4, INSERT_BEFORE_COL).setValue("Event_Code");
  journalSheet.getRange(4, INSERT_BEFORE_COL + 1).setValue("Event_Description");

  // שלב 2: איתור דינמי של טווח קודי איברים (ניסוי_מיפוי_קודים, עמודה A, משורה 31)
  const ORGAN_START_ROW = 31;
  const organCol = codesSheet.getRange(ORGAN_START_ROW, 1, 500, 1).getValues();
  let organLastRow = ORGAN_START_ROW - 1;
  for (let i = 0; i < organCol.length; i++) {
    if (String(organCol[i][0] || "").trim() !== "") organLastRow = ORGAN_START_ROW + i;
  }
  const organNameRange = codesSheet.getRange(ORGAN_START_ROW, 2, organLastRow - ORGAN_START_ROW + 1, 1);

  // שלב 3: איתור דינמי של טווח קודי אירוע (ניסוי_מיפוי_קודים, עמודה E, משורה 5)
  const EVENT_START_ROW = 5;
  const eventCol = codesSheet.getRange(EVENT_START_ROW, 5, 500, 1).getValues();
  let eventLastRow = EVENT_START_ROW - 1;
  for (let i = 0; i < eventCol.length; i++) {
    if (String(eventCol[i][0] || "").trim() !== "") eventLastRow = EVENT_START_ROW + i;
  }
  const eventNameRange = codesSheet.getRange(EVENT_START_ROW, 6, eventLastRow - EVENT_START_ROW + 1, 1);

  // שלב 4: Data Validation בעמודה C (קוד איבר, מציג שם)
  const organRule = SpreadsheetApp.newDataValidation().requireValueInRange(organNameRange, true).setAllowInvalid(false).build();
  journalSheet.getRange(FIRST_DATA_ROW, 3, PREP_ROWS, 1).setDataValidation(organRule);

  // שלב 5: Data Validation בעמודה K (קוד אירוע, מציג שם)
  const eventRule = SpreadsheetApp.newDataValidation().requireValueInRange(eventNameRange, true).setAllowInvalid(false).build();
  journalSheet.getRange(FIRST_DATA_ROW, INSERT_BEFORE_COL, PREP_ROWS, 1).setDataValidation(eventRule);

  // שלב 6: נוסחת VLOOKUP בעמודה L — תיאור אוטומטי לפי הקוד שנבחר בעמודה K
  const formulas = [];
  for (let r = 0; r < PREP_ROWS; r++) {
    const rowNum = FIRST_DATA_ROW + r;
    formulas.push(["=IFERROR(VLOOKUP(K" + rowNum + ",'" + CODES_SHEET_NAME + "'!F:G,2,FALSE),\"\")"]);
  }
  journalSheet.getRange(FIRST_DATA_ROW, INSERT_BEFORE_COL + 1, PREP_ROWS, 1).setFormulas(formulas);

  SpreadsheetApp.flush();
  Logger.log("✅ הושלם: 2 עמודות חדשות (K=Event_Code, L=Event_Description) נוספו ב-" + SHEET_NAME + ".");
  Logger.log("✅ Data Validation עמודה C ← " + CODES_SHEET_NAME + "!B" + ORGAN_START_ROW + ":B" + organLastRow + " (" + (organLastRow - ORGAN_START_ROW + 1) + " ערכים).");
  Logger.log("✅ Data Validation עמודה K ← " + CODES_SHEET_NAME + "!F" + EVENT_START_ROW + ":F" + eventLastRow + " (" + (eventLastRow - EVENT_START_ROW + 1) + " ערכים).");
  Logger.log("✅ נוסחת VLOOKUP נכתבה בעמודה L, שורות " + FIRST_DATA_ROW + "-" + (FIRST_DATA_ROW + PREP_ROWS - 1) + ".");
  Logger.log("--- סיום task212c_addEventCodeColumnsToTestJournal ---");
}
function TEMP_listInfographicIcons() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ניסוי_ יומן_מצב_רפואי");
  var images = sheet.getImages();
  var lines = [];
  images.forEach(function(img) {
    var cell = img.getAnchorCell();
    lines.push("עמודה " + cell.getColumn() + " שורה " + cell.getRow() + " | script: " + (img.getScript() || "(אין)"));
  });
  Logger.log(lines.join("\n"));
  SpreadsheetApp.getUi().alert("אייקונים בגליון:\n\n" + lines.join("\n"));
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #213 — task213a_restructureTestJournalColumns —
// שינוי מבני חד-פעמי לגליון ניסוי_ יומן_מצב_רפואי בלבד: מרחיב מ-14 ל-21
// עמודות (7 חדשות: Specialty/Severity/Diagnosis Code+Name, Diagnosis_
// Certainty), מסדר מחדש את 14 העמודות הקיימות (תוכן קשיח בחזית, פענוחים
// אחריו, קודים גולמיים בסוף, Source_URL בעמודה נפרדת), צובע את כותרות
// שורה 4 לפי 4 קבוצות, ומנתק את 4 אייקוני הפעולה מהתוכן — מזיז אותם
// (setAnchorCell, בלי מחיקה/יצירה מחדש) לעמודות 1-4 כשורת פעולה עצמאית.
// קורא את כל הנתונים הקיימים (כותרות + שורות) למערך לפני כל שינוי וממפה
// אותם לפי שם שדה — לא לפי מיקום קבוע — כך ששום ערך לא הולך לאיבוד.
// [v2] תוקן: img.getBlob() לא קיימת ב-API — מזיזים את אובייקטי התמונה
// הקיימים עצמם (setAnchorCell), בלי לגעת ב-blob/script שלהם.
// [v3] תוקן: כללי Data Validation ישנים (task212c, על העמודות שהיו C/K)
// נשארו צמודים לתא הפיזי וחסמו כתיבת ערכים חדשים (שגיאה בתא C5) — מנקים
// clearDataValidations() בכל טווח שנמחק, לפני כתיבת המבנה החדש.
// אין נגיעה בגליון הייצור (יומן_מצב_רפואי) או בגליון מיפוי_קודים.
// ══════════════════════════════════════════════════════════════════

function task213a_restructureTestJournalColumns() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName = "ניסוי_ יומן_מצב_רפואי";
    const sheet     = ss.getSheetByName(sheetName);
    const ui        = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");
      return;
    }

    const HEADER_ROW     = 4;
    const LABEL_ROW      = 3;
    const ICON_ROW       = 2;
    const FIRST_DATA_ROW = 5;
    const OLD_LAST_COL   = 14;

    // ── שלב 1: קריאת המצב הקיים לזיכרון (לפני כל שינוי) ──

    const oldHeaders = sheet.getRange(HEADER_ROW, 1, 1, OLD_LAST_COL).getValues()[0];

    const lastRow     = sheet.getLastRow();
    const numDataRows = Math.max(0, lastRow - FIRST_DATA_ROW + 1);
    const oldData = numDataRows > 0
      ? sheet.getRange(FIRST_DATA_ROW, 1, numDataRows, OLD_LAST_COL).getValues()
      : [];

    const oldColIndexByName = {};
    oldHeaders.forEach(function(name, idx) { oldColIndexByName[name] = idx; });

    // איקונים קיימים — לא נמחקים, רק יוזזו בהמשך (setAnchorCell). שומרים
    // כרגע רק את אובייקט התמונה + תווית/רקע שורה 3, ממוינים לפי העמודה
    // הנוכחית שלהם (שמאל→ימין) כדי לשמר את הסדר היחסי.
    const existingImages = sheet.getImages();
    const iconRecords = existingImages.map(function(img) {
      const col = img.getAnchorCell().getColumn();
      return {
        img:   img,
        label: sheet.getRange(LABEL_ROW, col).getValue(),
        bg:    sheet.getRange(LABEL_ROW, col).getBackground()
      };
    }).sort(function(a, b) {
      return a.img.getAnchorCell().getColumn() - b.img.getAnchorCell().getColumn();
    });

    if (iconRecords.length !== 4) {
      ui.alert("⚠️ נמצאו " + iconRecords.length + " אייקונים בגליון (צפוי 4). עוצר בלי לשנות כלום — בדוק ידנית.");
      return;
    }

    // ── שלב 2: הגדרת הסדר החדש (21 שדות) וקבוצות הצבע ──

    const NEW_FIELDS = [
      "Event_Date", "Event_Type", "Primary_Diagnosis", "Severity_Status",
      "Recommendations", "Doc_Issuer", "Record_Status", "S_Row",
      "Medical_System_Name", "Event_Description",
      "Specialty_Name", "Severity_Name", "Diagnosis_Name", "Diagnosis_Certainty",
      "Source_URL",
      "Medical_System", "Event_Code", "File_ID",
      "Specialty_Code", "Severity_Code", "Diagnosis_Code"
    ];
    const NEW_LAST_COL = NEW_FIELDS.length; // 21

    const GROUP_COLORS = {
      hard:   "#1565C0", // מידע קשיח קיים
      tech:   "#757575", // תוספות טכניות
      decode: "#2E7D32", // פענוחי קודים
      code:   "#EF6C00"  // קודים עצמם
    };
    const FIELD_GROUP = {
      Event_Date: "hard", Event_Type: "hard", Primary_Diagnosis: "hard",
      Severity_Status: "hard", Recommendations: "hard", Medical_System_Name: "hard",
      Doc_Issuer: "tech", Record_Status: "tech", S_Row: "tech", Source_URL: "tech",
      Event_Description: "decode", Specialty_Name: "decode", Severity_Name: "decode",
      Diagnosis_Name: "decode", Diagnosis_Certainty: "decode",
      Medical_System: "code", Event_Code: "code", File_ID: "code",
      Specialty_Code: "code", Severity_Code: "code", Diagnosis_Code: "code"
    };

    // ── שלב 3: מיפוי הנתונים הישנים למיקומים החדשים (לפי שם שדה) ──

    const newData = oldData.map(function(oldRow) {
      return NEW_FIELDS.map(function(fieldName) {
        const oldIdx = oldColIndexByName[fieldName];
        return (oldIdx !== undefined) ? oldRow[oldIdx] : "";
      });
    });

    // ── שלב 4: ניקוי הטווח הישן וכתיבת המבנה החדש ──
    // (לא נוגע בשורה 2 — שם יושבות התמונות, ואין בה ערכי תא ממילא)

    const CLEAR_COLS = 30;
    sheet.getRange(LABEL_ROW, 1, 1, CLEAR_COLS).clearContent().clearDataValidations().setBackground(null);
    sheet.getRange(HEADER_ROW, 1, 1, CLEAR_COLS).clearContent().clearDataValidations().setBackground(null).setFontColor(null);
    if (lastRow >= FIRST_DATA_ROW) {
      sheet.getRange(FIRST_DATA_ROW, 1, lastRow - FIRST_DATA_ROW + 1, CLEAR_COLS).clearContent().clearDataValidations();
    }

    sheet.getRange(HEADER_ROW, 1, 1, NEW_LAST_COL).setValues([NEW_FIELDS]);
    NEW_FIELDS.forEach(function(fieldName, idx) {
      const group = FIELD_GROUP[fieldName];
      const cell  = sheet.getRange(HEADER_ROW, idx + 1);
      cell.setBackground(GROUP_COLORS[group]);
      cell.setFontColor("#ffffff");
      cell.setFontWeight("bold");
    });

    if (newData.length > 0) {
      sheet.getRange(FIRST_DATA_ROW, 1, newData.length, NEW_LAST_COL).setValues(newData);
    }

    // ── שלב 5: הזזת 4 האייקונים הקיימים לעמודות 1-4 (מנותק מתוכן) ──

    iconRecords.forEach(function(rec, idx) {
      const col      = idx + 1; // 1,2,3,4
      const img      = rec.img;
      const colWidth = sheet.getColumnWidth(col);
      const iconSize = img.getWidth();
      const offsetX  = Math.max(0, Math.floor((colWidth - iconSize) / 2));

      img.setAnchorCell(sheet.getRange(ICON_ROW, col));
      img.setAnchorCellXOffset(offsetX);
      img.setAnchorCellYOffset(2);

      const labelCell = sheet.getRange(LABEL_ROW, col);
      labelCell.setValue(rec.label);
      labelCell.setBackground(rec.bg);
      labelCell.setFontColor("#ffffff");
      labelCell.setFontWeight("bold");
      labelCell.setFontSize(9);
      labelCell.setHorizontalAlignment("center");
      labelCell.setVerticalAlignment("middle");
    });

    SpreadsheetApp.flush();

    ui.alert(
      "✅ שינוי המבנה הושלם.\n\n" +
      "21 עמודות בסדר החדש, " + newData.length + " שורות נתונים נשמרו.\n" +
      "4 אייקונים הוזזו לעמודות 1-4 (מנותקים מהתוכן)."
    );

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task213a_restructureTestJournalColumns: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #213 — task213b_restoreDataAndFreezeColumns —
// תיקון נזק מריצה קודמת (task213a v2) שנכשלה על Data Validation אחרי
// שכבר מחקה את תוכן שורות הנתונים: משחזרת את 2 שורות הנתונים המקוריות
// (מגיבוי מדויק שנשמר לפני כל שינוי מבני) לתוך המבנה החדש בן 21 העמודות,
// ומקבעת (setFrozenColumns) את 4 העמודות הראשונות — שהושמט בטעות מ-
// task213a. בודקת קודם שכותרות שורה 4 תואמות בדיוק למצופה; אם לא — עוצרת
// בלי לגעת בכלום. אין נגיעה בגליון הייצור או במיפוי_קודים.
// ══════════════════════════════════════════════════════════════════

function task213b_restoreDataAndFreezeColumns() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName = "ניסוי_ יומן_מצב_רפואי";
    const sheet     = ss.getSheetByName(sheetName);
    const ui        = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");
      return;
    }

    const HEADER_ROW     = 4;
    const FIRST_DATA_ROW = 5;

    const EXPECTED_HEADERS = [
      "Event_Date", "Event_Type", "Primary_Diagnosis", "Severity_Status",
      "Recommendations", "Doc_Issuer", "Record_Status", "S_Row",
      "Medical_System_Name", "Event_Description",
      "Specialty_Name", "Severity_Name", "Diagnosis_Name", "Diagnosis_Certainty",
      "Source_URL",
      "Medical_System", "Event_Code", "File_ID",
      "Specialty_Code", "Severity_Code", "Diagnosis_Code"
    ];

    // הגנה: לא ממשיכים אם הכותרות בפועל לא תואמות בדיוק למצופה
    const actualHeaders = sheet.getRange(HEADER_ROW, 1, 1, EXPECTED_HEADERS.length).getValues()[0];
    const headersMatch = EXPECTED_HEADERS.every(function(h, i) { return actualHeaders[i] === h; });
    if (!headersMatch) {
      ui.alert("⚠️ כותרות שורה 4 לא תואמות למצופה. עוצר בלי לגעת בנתונים.\n\nבפועל: " + actualHeaders.join(" | "));
      return;
    }

    // שחזור מדויק מגיבוי — כפי שהיה בגיליון לפני כל שינוי מבני
    const RESTORE_ROWS = [
      { // S_Row 6 — בדיקת כושר עבודה
        Event_Date: new Date(2026, 2, 2),
        Event_Type: "בדיקת כושר עבודה",
        Primary_Diagnosis: "כשיר לעבודתו הרגילה",
        Severity_Status: "קל",
        Recommendations: "מתכונת של 80% (עד ארבעה ימים בשבוע)",
        Doc_Issuer: "ד\"ר אמיר חגי וולף, מרפאה תעסוקתית ב\"ש",
        Record_Status: "חדש",
        S_Row: 6,
        Medical_System_Name: "מערכת כללית",
        Event_Description: "בדיקה גופנית / הערכה רפואית שגרתית",
        Source_URL: "https://drive.google.com/file/d/1edqk-8VWJCZ3C4jynlOHTVomzVSoYNjE/view",
        Medical_System: "SYS00",
        Event_Code: "בדיקה כללית",
        File_ID: "1edqk-8VWJCZ3C4jynlOHTVomzVSoYNjE"
      },
      { // S_Row 68 — בדיקת MRI של בלוטת הערמונית
        Event_Date: new Date(2026, 6, 31),
        Event_Type: "בדיקת MRI של בלוטת הערמונית",
        Primary_Diagnosis: "מוקד של אות ירוד ב-ADC בקוטר 5 מ\"מ, PIRADS 4 בשל האדרה החזקה",
        Severity_Status: "PIRADS 4",
        Recommendations: "",
        Doc_Issuer: "אסותא, ד\"ר בלקום יונתן",
        Record_Status: "חדש",
        S_Row: 68,
        Medical_System_Name: "מערכת הרבייה",
        Event_Description: "תהודה מגנטית (רקמות רכות, מוח, מפרקים, ערמונית)",
        Source_URL: "https://drive.google.com/file/d/1IYah6ua9iZoTJ1WKIKbMczJAszbSL_1S/view",
        Medical_System: "SYS11",
        Event_Code: "בדיקת MRI",
        File_ID: "1IYah6ua9iZoTJ1WKIKbMczJAszbSL_1S"
      }
    ];

    const rowsToWrite = RESTORE_ROWS.map(function(rec) {
      return EXPECTED_HEADERS.map(function(fieldName) {
        return (fieldName in rec) ? rec[fieldName] : "";
      });
    });

    const writeRange = sheet.getRange(FIRST_DATA_ROW, 1, rowsToWrite.length, EXPECTED_HEADERS.length);
    writeRange.clearDataValidations(); // מנקה שרידי ולידציה ישנה מהעמודות הישנות
    writeRange.setValues(rowsToWrite);

    // קיבוע 4 העמודות הראשונות — הושמט בטעות מ-task213a
    sheet.setFrozenColumns(4);

    SpreadsheetApp.flush();

    ui.alert(
      "✅ שוחזרו 2 שורות הנתונים המקוריות לתוך המבנה החדש (21 עמודות),\n" +
      "ו-4 העמודות הראשונות קובעו."
    );

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task213b_restoreDataAndFreezeColumns: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #213 — task213c_reorderClassificationColumnsAndFreeze —
// שינוי נקודתי לגליון ניסוי_ יומן_מצב_רפואי בלבד: מסדר מחדש רק את 13
// העמודות I-U (מיקום 9-21) — משבץ Specialty_Name לפני Medical_System_Name,
// מזיז את Event_Code לצמוד אחרי Medical_System_Name ומסווג אותו מחדש
// כ"פענוח" (ירוק) כי בפועל מכיל טקסט קריא ולא קוד גולמי, ומזיז את File_ID
// לצמוד ל-Source_URL ומסווג אותו מחדש כ"טכני" (אפור) — קישור וקוד זיהוי
// יחד. עמודות A-H (8 הראשונות) ו-S-U אינן זזות. מרחיב את הקיבוע מ-4 ל-5
// עמודות (A-E). קורא את הכותרות והנתונים למערך לפני כל שינוי וממפה לפי שם
// שדה — לא לפי מיקום קבוע. בודקת קודם שהכותרות בעמודות I-U תואמות בדיוק
// למצב הידוע; אם לא — עוצרת בלי לגעת בכלום. אין נגיעה בגליון הייצור או
// במיפוי_קודים, ואין נגיעה באייקונים (נשארים על A-D כפי שהם).
// ══════════════════════════════════════════════════════════════════

function task213c_reorderClassificationColumnsAndFreeze() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName = "ניסוי_ יומן_מצב_רפואי";
    const sheet     = ss.getSheetByName(sheetName);
    const ui        = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");
      return;
    }

    const HEADER_ROW     = 4;
    const FIRST_DATA_ROW = 5;
    const BLOCK_START_COL = 9;  // עמודה I
    const BLOCK_NUM_COLS  = 13; // I עד U

    // ── שלב 1: אימות שהכותרות בעמודות I-U תואמות בדיוק למצב הידוע ──

    const OLD_FIELDS = [
      "Medical_System_Name", "Event_Description", "Specialty_Name",
      "Severity_Name", "Diagnosis_Name", "Diagnosis_Certainty",
      "Source_URL", "Medical_System", "Event_Code", "File_ID",
      "Specialty_Code", "Severity_Code", "Diagnosis_Code"
    ];

    const actualHeaders = sheet.getRange(HEADER_ROW, BLOCK_START_COL, 1, BLOCK_NUM_COLS).getValues()[0];
    const headersMatch = OLD_FIELDS.every(function(h, i) { return actualHeaders[i] === h; });
    if (!headersMatch) {
      ui.alert("⚠️ כותרות עמודות I-U לא תואמות למצופה. עוצר בלי לגעת בנתונים.\n\nבפועל: " + actualHeaders.join(" | "));
      return;
    }

    // ── שלב 2: קריאת הנתונים הקיימים בבלוק I-U לזיכרון ──

    const lastRow     = sheet.getLastRow();
    const numDataRows = Math.max(0, lastRow - FIRST_DATA_ROW + 1);
    const oldData = numDataRows > 0
      ? sheet.getRange(FIRST_DATA_ROW, BLOCK_START_COL, numDataRows, BLOCK_NUM_COLS).getValues()
      : [];

    const oldIndexByName = {};
    OLD_FIELDS.forEach(function(name, idx) { oldIndexByName[name] = idx; });

    // ── שלב 3: הגדרת הסדר החדש וקבוצות הצבע המעודכנות ──

    const NEW_FIELDS = [
      "Specialty_Name", "Medical_System_Name", "Event_Code", "Event_Description",
      "Severity_Name", "Diagnosis_Name", "Diagnosis_Certainty",
      "Source_URL", "File_ID", "Medical_System",
      "Specialty_Code", "Severity_Code", "Diagnosis_Code"
    ];

    const GROUP_COLORS = {
      hard:   "#1565C0", // מידע קשיח קיים
      tech:   "#757575", // תוספות טכניות
      decode: "#2E7D32", // פענוחי קודים
      code:   "#EF6C00"  // קודים עצמם
    };
    const FIELD_GROUP = {
      Medical_System_Name: "hard",
      Event_Description:   "decode",
      Specialty_Name:       "decode",
      Severity_Name:        "decode",
      Diagnosis_Name:       "decode",
      Diagnosis_Certainty:  "decode",
      Source_URL:           "tech",
      Medical_System:       "code",
      Event_Code:           "decode", // [שינוי סיווג] מכיל טקסט קריא, לא קוד גולמי
      File_ID:              "tech",   // [שינוי סיווג] צמוד ללינק — יחידת "קישור + זיהוי"
      Specialty_Code:       "code",
      Severity_Code:        "code",
      Diagnosis_Code:       "code"
    };

    // ── שלב 4: מיפוי הנתונים הישנים למיקומים החדשים (לפי שם שדה) ──

    const newData = oldData.map(function(oldRow) {
      return NEW_FIELDS.map(function(fieldName) {
        const oldIdx = oldIndexByName[fieldName];
        return (oldIdx !== undefined) ? oldRow[oldIdx] : "";
      });
    });

    // ── שלב 5: ניקוי בלוק I-U וכתיבת הסדר החדש ──

    const headerBlock = sheet.getRange(HEADER_ROW, BLOCK_START_COL, 1, BLOCK_NUM_COLS);
    headerBlock.clearContent().clearDataValidations().setBackground(null).setFontColor(null);

    if (lastRow >= FIRST_DATA_ROW) {
      sheet.getRange(FIRST_DATA_ROW, BLOCK_START_COL, lastRow - FIRST_DATA_ROW + 1, BLOCK_NUM_COLS)
        .clearContent().clearDataValidations();
    }

    sheet.getRange(HEADER_ROW, BLOCK_START_COL, 1, NEW_FIELDS.length).setValues([NEW_FIELDS]);
    NEW_FIELDS.forEach(function(fieldName, idx) {
      const group = FIELD_GROUP[fieldName];
      const cell  = sheet.getRange(HEADER_ROW, BLOCK_START_COL + idx);
      cell.setBackground(GROUP_COLORS[group]);
      cell.setFontColor("#ffffff");
      cell.setFontWeight("bold");
    });

    if (newData.length > 0) {
      sheet.getRange(FIRST_DATA_ROW, BLOCK_START_COL, newData.length, NEW_FIELDS.length).setValues(newData);
    }

    // ── שלב 6: הרחבת הקיבוע מ-4 ל-5 עמודות (A-E) ──

    sheet.setFrozenColumns(5);

    SpreadsheetApp.flush();

    ui.alert(
      "✅ סדר עמודות I-U עודכן (" + newData.length + " שורות נתונים נשמרו),\n" +
      "Event_Code ו-File_ID סווגו מחדש בצבע, ו-5 העמודות הראשונות קובעו."
    );

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task213c_reorderClassificationColumnsAndFreeze: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #213 — task213d_recolorMedicalSystemNameAsDecode —
// שינוי סיווג צבע נקודתי בגליון ניסוי_ יומן_מצב_רפואי בלבד: עמודת
// Medical_System_Name הייתה מסווגת "קשיח" (כחול); לפי אישור עמוס היא
// מסווגת מעכשיו גם היא כ"פענוח" (ירוק), כמו Specialty_Name ו-Event_Code.
// מאתרת את העמודה לפי שם הכותרת בפועל (לא לפי מיקום קבוע) כדי לא להסתמך
// על אינדקס עמודה שעלול היה להשתנות. אין נגיעה בעמודות אחרות, בנתונים,
// בקיבוע או בגליון הייצור/מיפוי_קודים.
// ══════════════════════════════════════════════════════════════════

function task213d_recolorMedicalSystemNameAsDecode() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName = "ניסוי_ יומן_מצב_רפואי";
    const sheet     = ss.getSheetByName(sheetName);
    const ui        = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");
      return;
    }

    const HEADER_ROW = 4;
    const TARGET_FIELD = "Medical_System_Name";
    const DECODE_COLOR = "#2E7D32";

    const lastCol  = sheet.getLastColumn();
    const headers  = sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];
    const matches  = [];
    headers.forEach(function(name, idx) {
      if (name === TARGET_FIELD) matches.push(idx + 1);
    });

    if (matches.length !== 1) {
      ui.alert("⚠️ נמצאו " + matches.length + " עמודות בשם '" + TARGET_FIELD + "' (צפוי 1). עוצר בלי לגעת בכלום.");
      return;
    }

    const col  = matches[0];
    const cell = sheet.getRange(HEADER_ROW, col);
    cell.setBackground(DECODE_COLOR);
    cell.setFontColor("#ffffff");
    cell.setFontWeight("bold");

    SpreadsheetApp.flush();

    ui.alert("✅ עמודת " + TARGET_FIELD + " (עמודה " + col + ") סווגה מחדש לצבע פענוח (ירוק).");

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task213d_recolorMedicalSystemNameAsDecode: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #213 — task213e_populateClassificationCodesTestSheet —
// מוסיפה לגליון ניסוי_מיפוי_קודים 4 בלוקי מיפוי חדשים בעמודות J עד AC,
// באותו דפוס בדיוק כמו בלוק קוד_אירוע הקיים (Code, Normalized_Value,
// Description, Raw_Value, Icon_Link): Specialty (מקצוע רפואי), Severity
// (חומרה), Diagnosis (קבוצת אבחנה — לא אבחנה בודדת, יש אלפי אפשרויות),
// Diagnosis_Certainty (וודאות אבחנה). Raw_Value מכיל רשימת ניסוחים גולמיים
// מופרדת בפסיקים לכל קוד — לשימוש כדוגמאות למידה לסיווג אוטומטי. Icon_Link
// נשאר ריק בשלב זה (יתמלא ידנית בהמשך). בודקת קודם שעמודות J-AC בשורות 3-4
// ריקות; אם לא — עוצרת בלי לגעת בכלום. אין נגיעה בבלוקי הארגון/האירוע
// הקיימים (A-I) ואין נגיעה בגליון הייצור.
// ══════════════════════════════════════════════════════════════════

function task213e_populateClassificationCodesTestSheet() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName = "ניסוי_מיפוי_קודים";
    const sheet     = ss.getSheetByName(sheetName);
    const ui        = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");
      return;
    }

    const LABEL_ROW       = 3;
    const HEADER_ROW      = 4;
    const FIRST_DATA_ROW  = 5;
    const CHECK_START_COL = 10; // J
    const CHECK_NUM_COLS  = 20; // J עד AC

    // הגנה: לא ממשיכים אם כבר יש תוכן בעמודות J-AC (שורות 3-4)
    const existing   = sheet.getRange(LABEL_ROW, CHECK_START_COL, 2, CHECK_NUM_COLS).getValues();
    const hasContent = existing.some(function(row) {
      return row.some(function(v) { return v !== "" && v !== null; });
    });
    if (hasContent) {
      ui.alert("⚠️ נמצא תוכן קיים בעמודות J-AC (שורות 3-4). עוצר בלי לגעת בכלום — בדוק ידנית.");
      return;
    }

    const COL_HEADERS = ["Normalized_Value", "Description", "Raw_Value", "Icon_Link"];

    const BLOCKS = [
      {
        startCol: 10, label: "מקצוע_רפואי", codeHeader: "Specialty_Code",
        rows: [
          ["SPEC00", "כללית/משפחה",       "רפואה כללית ובדיקות שגרתיות",                    "רופא משפחה, מרפאה כללית, בדיקה שגרתית"],
          ["SPEC01", "פנימית",             "אבחון וטיפול במחלות פנימיות כלליות",             "רופא פנימי, מחלקה פנימית"],
          ["SPEC02", "קרדיולוגיה",         "מחלות לב וכלי דם",                               "קרדיולוג, מכון לב, בדיקת לב"],
          ["SPEC03", "נוירולוגיה",         "מחלות מערכת העצבים",                             "נוירולוג, מכון נוירולוגי"],
          ["SPEC04", "אורתופדיה",          "מערכת השלד והשרירים",                            "אורתופד, מכון אורתופדי, פציעת ספורט"],
          ["SPEC05", "אורולוגיה",          "דרכי השתן ומערכת הרבייה הגברית",                 "אורולוג, דרכי שתן, בלוטת הערמונית"],
          ["SPEC06", "גינקולוגיה",         "בריאות האישה ומערכת הרבייה הנשית",               "גינקולוג, נשים ויולדות"],
          ["SPEC07", "עיניים",             "ראייה ומחלות עיניים",                            "רופא עיניים, אופטומטריסט"],
          ["SPEC08", "אף אוזן גרון",       "מחלות אא\"ג",                                     "רופא אא\"ג"],
          ["SPEC09", "עור",                "מחלות עור",                                       "דרמטולוג, רופא עור"],
          ["SPEC10", "פסיכיאטריה",         "בריאות הנפש",                                     "פסיכיאטר, בריאות הנפש"],
          ["SPEC11", "כירורגיה כללית",     "ניתוחים כלליים",                                  "מנתח, כירורג, ניתוח"],
          ["SPEC12", "אונקולוגיה",         "אבחון וטיפול בגידולים סרטניים",                   "אונקולוג, מכון אונקולוגי, כימותרפיה"],
          ["SPEC13", "ראומטולוגיה",        "מחלות פרקים ומחלות דלקתיות אוטואימוניות",          "ראומטולוג"],
          ["SPEC14", "אנדוקרינולוגיה",     "בלוטות ומחלות מטבוליות",                          "אנדוקרינולוג, סוכרת, בלוטת התריס"],
          ["SPEC15", "גסטרואנטרולוגיה",    "מערכת העיכול",                                    "גסטרואנטרולוג, מערכת עיכול"],
          ["SPEC16", "ריאות",              "מחלות נשימה וריאות",                              "רופא ריאות, פולמונולוג"],
          ["SPEC17", "רפואה תעסוקתית",     "התאמת כושר עבודה ובריאות תעסוקתית",               "מרפאה תעסוקתית, כושר עבודה"],
          ["SPEC18", "רדיולוגיה/דימות",    "בדיקות דימות ופענוח",                             "מכון דימות, מכון רדיולוגי"]
        ]
      },
      {
        startCol: 15, label: "חומרה", codeHeader: "Severity_Code",
        rows: [
          ["SEV0", "קל",      "ממצא קל שאינו דורש התערבות דחופה", "קל, מינורי, PIRADS 1, PIRADS 2, שלב 1, Grade 1"],
          ["SEV1", "בינוני",  "ממצא בדרגת ביניים הדורש מעקב",     "בינוני, מתון, PIRADS 3, שלב 2, Grade 2"],
          ["SEV2", "חמור",    "ממצא משמעותי הדורש טיפול",         "חמור, קשה, PIRADS 4, PIRADS 5, שלב 3, שלב 4, Grade 3, Grade 4"],
          ["SEV3", "קריטי",   "מצב דחוף המצריך התערבות מיידית",   "קריטי, דחוף, מצב חירום, Grade 5"],
          ["SEV4", "לא צוין", "רמת חומרה לא דווחה במסמך",         "לא צוין, לא ידוע"]
        ]
      },
      {
        startCol: 20, label: "אבחנה", codeHeader: "Diagnosis_Code",
        rows: [
          ["DX00", "זיהומיות",             "מחלות זיהומיות",                          "זיהום, דלקת חיידקית, וירוס"],
          ["DX01", "אונקולוגי/גידולים",    "גידולים שפירים וממאירים",                 "גידול, סרטן, ממאירות, שאת"],
          ["DX02", "קרדיווסקולרי",         "מחלות לב וכלי דם",                        "מחלת לב, אוטם, יתר לחץ דם"],
          ["DX03", "נוירולוגי",            "מחלות מערכת העצבים",                      "שבץ, אפילפסיה"],
          ["DX04", "שרירי-שלד",            "פציעות ומחלות שלד ושרירים",               "שבר, קרע ברצועה, דלקת מפרקים"],
          ["DX05", "עיכול",                "מחלות מערכת העיכול",                      "כיב קיבה, מחלת מעי"],
          ["DX06", "שתן/כליות",            "מחלות דרכי שתן וכליות",                   "אבן בכליה, זיהום בדרכי השתן"],
          ["DX07", "רבייה",                "מחלות מערכת הרבייה",                      "PIRADS, ציסטה בשחלה"],
          ["DX08", "נשימתי",               "מחלות נשימה וריאות",                      "אסתמה, דלקת ריאות"],
          ["DX09", "אנדוקריני/מטבולי",     "מחלות בלוטות וחילוף חומרים",              "סוכרת, תפקוד תריס לקוי"],
          ["DX10", "פסיכיאטרי",            "מחלות נפש",                                "דיכאון, חרדה"],
          ["DX11", "עור",                  "מחלות עור",                                "פריחה, פסוריאזיס"],
          ["DX12", "טראומה/פציעה",         "פציעות מתאונה או טראומה",                 "פגיעה, תאונה, שבר"],
          ["DX13", "לא סווג",              "לא ניתן לסווג לקבוצה קיימת",              "לא סווג"]
        ]
      },
      {
        startCol: 25, label: "וודאות_אבחנה", codeHeader: "Certainty_Code",
        rows: [
          ["CRT0", "חשד",     "ממצא ראשוני שטרם אושר",              "חשד, ייתכן, סביר"],
          ["CRT1", "בבדיקה",  "בתהליך בירור/המתנה לתוצאות",          "בבירור, בבדיקה, ממתין לתוצאות"],
          ["CRT2", "סופי",    "אבחנה מאושרת וסופית",                 "אושר, מאובחן, סופי, מוגדר"],
          ["CRT3", "נשלל",    "האבחנה נשללה",                        "נשלל, לא נמצא"]
        ]
      }
    ];

    BLOCKS.forEach(function(block) {
      sheet.getRange(LABEL_ROW, block.startCol).setValue(block.label);
      sheet.getRange(HEADER_ROW, block.startCol, 1, 5).setValues([[block.codeHeader].concat(COL_HEADERS)]);

      const dataRows = block.rows.map(function(r) {
        return [r[0], r[1], r[2], r[3], ""]; // Icon_Link ריק בשלב זה
      });
      sheet.getRange(FIRST_DATA_ROW, block.startCol, dataRows.length, 5).setValues(dataRows);
    });

    SpreadsheetApp.flush();

    ui.alert("✅ נוספו 4 בלוקי מיפוי חדשים (Specialty, Severity, Diagnosis, Diagnosis_Certainty) בעמודות J-AC.");

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task213e_populateClassificationCodesTestSheet: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #213 — task213f_colorClassificationHeaders —
// תיקון עיצוב: כותרות העמודות (שורה 4) של 4 בלוקי המיפוי החדשים
// (Specialty, Severity, Diagnosis, Diagnosis_Certainty — עמודות J עד AC)
// נכתבו ב-task213e בלי צביעה. מיישרת אותן לעיצוב הקיים של בלוקי
// Organ_Code/Event_Code באותו גליון: רקע #1A3A5C, טקסט לבן מודגש. אין
// נגיעה בשורה 3 (כותרות-העל) — אלה אינן צבועות גם בבלוקים הקיימים. אין
// נגיעה בנתונים, בבלוקים הקיימים (A-I) או בגליון הייצור.
// ══════════════════════════════════════════════════════════════════

function task213f_colorClassificationHeaders() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName = "ניסוי_מיפוי_קודים";
    const sheet     = ss.getSheetByName(sheetName);
    const ui        = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");
      return;
    }

    const HEADER_ROW    = 4;
    const HEADER_COLOR  = "#1A3A5C";
    const BLOCK_STARTS  = [10, 15, 20, 25]; // J, O, T, Y
    const BLOCK_WIDTH   = 5;

    BLOCK_STARTS.forEach(function(startCol) {
      const range = sheet.getRange(HEADER_ROW, startCol, 1, BLOCK_WIDTH);
      range.setBackground(HEADER_COLOR);
      range.setFontColor("#ffffff");
      range.setFontWeight("bold");
    });

    SpreadsheetApp.flush();

    ui.alert("✅ כותרות 4 בלוקי המיפוי החדשים (J-AC) עוצבו כמו הבלוקים הקיימים.");

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task213f_colorClassificationHeaders: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #213 — task213g_setupClassificationDropdowns —
// קובעת רשימות בחירה (Data Validation, setAllowInvalid(true) — לא חוסם)
// בגליון ניסוי_ יומן_מצב_רפואי, שורות 5-200, על 4 עמודות: Specialty_Name
// (מקור K5:K23 במיפוי), Severity_Name (P5:P9), Diagnosis_Name (U5:U18),
// Diagnosis_Certainty (Y5:Y8 — רשימת הקודים עצמם, לפי החלטת עמוס שהשדה
// הזה נשאר קוד בלבד ללא שם מפוענח). בודקת קודם שכותרות העמודות תואמות
// למצופה; אם לא — עוצרת בלי לגעת בכלום. חד-פעמית — מריצים פעם אחת כדי
// להגדיר את הרשימות; לא צריך להריץ שוב בכל עריכה.
// ══════════════════════════════════════════════════════════════════

function task213g_setupClassificationDropdowns() {
  try {
    const ss          = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName    = "ניסוי_ יומן_מצב_רפואי";
    const mapSheetName = "ניסוי_מיפוי_קודים";
    const sheet    = ss.getSheetByName(sheetName);
    const mapSheet = ss.getSheetByName(mapSheetName);
    const ui       = SpreadsheetApp.getUi();

    if (!sheet)    { ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");    return; }
    if (!mapSheet) { ui.alert("❌ גליון '" + mapSheetName + "' לא נמצא."); return; }

    const HEADER_ROW         = 4;
    const FIRST_DATA_ROW     = 5;
    const LAST_VALIDATION_ROW = 200;

    // הגנה: ודא שכותרות העמודות הרלוונטיות ביומן תואמות בדיוק למצופה
    const EXPECTED  = { 9: "Specialty_Name", 13: "Severity_Name", 14: "Diagnosis_Name", 15: "Diagnosis_Certainty" };
    const mismatch  = Object.keys(EXPECTED).filter(function(col) {
      return sheet.getRange(HEADER_ROW, Number(col)).getValue() !== EXPECTED[col];
    });
    if (mismatch.length > 0) {
      ui.alert("⚠️ כותרות עמודות " + mismatch.join(",") + " לא תואמות למצופה. עוצר בלי לגעת בכלום.");
      return;
    }

    const numRows = LAST_VALIDATION_ROW - FIRST_DATA_ROW + 1;

    const RULES = [
      { col: 9,  mapRange: mapSheet.getRange("K5:K23") }, // Specialty_Name
      { col: 13, mapRange: mapSheet.getRange("P5:P9")  }, // Severity_Name
      { col: 14, mapRange: mapSheet.getRange("U5:U18") }, // Diagnosis_Name
      { col: 15, mapRange: mapSheet.getRange("Y5:Y8")  }  // Diagnosis_Certainty (קוד ישיר)
    ];

    RULES.forEach(function(r) {
      const rule = SpreadsheetApp.newDataValidation()
        .requireValueInRange(r.mapRange, true)
        .setAllowInvalid(true)
        .build();
      sheet.getRange(FIRST_DATA_ROW, r.col, numRows, 1).setDataValidation(rule);
    });

    SpreadsheetApp.flush();

    ui.alert("✅ נקבעו רשימות בחירה (שורות 5-200) לעמודות Specialty_Name, Severity_Name, Diagnosis_Name, Diagnosis_Certainty.");

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task213g_setupClassificationDropdowns: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [חדש] Task #213 — onEdit / _labJournal_autoFillClassificationCode —
// טריגר פשוט (פועל אוטומטית בכל עריכה בכל הקובץ — נבדק ואומת שאין onEdit
// קיים בפרויקט לפני ההוספה). יוצא מיד אם העריכה אינה בגליון ניסוי_ יומן_
// מצב_רפואי, כדי לא להשפיע על הייצור או טאבים אחרים. כשנבחר ערך באחת
// מעמודות Specialty_Name/Severity_Name/Diagnosis_Name — מחפש התאמה בבלוק
// המיפוי המתאים בגליון ניסוי_מיפוי_קודים ומעתיק את הקוד הצמוד לעמודת
// הקוד המקבילה באותה שורה. אם הערך נמחק — מנקה גם את הקוד. Diagnosis_
// Certainty אינו חלק ממנגנון זה (הוא כבר קוד ישיר, ללא עמודת קוד נפרדת).
// שגיאות נרשמות ל-Logger בלבד (בלי alert) כדי לא להפריע לעריכה רגילה
// בכל שאר הגליון.
// ══════════════════════════════════════════════════════════════════

// [Task #296] נוטרל — onEdit אחד בלבד בפרויקט (ViewEngine.gs), והוא קורא ל-_labJournal_autoFillClassificationCode.
// שתי פונקציות באותו שם — רק אחת רצה בפועל, ולכן "מצב הוספה" של #296 לא פעל. נשאר כקוד מת עד סוף הפיתוח.
function onEdit_DL_Task213(e) {
  try {
    _labJournal_autoFillClassificationCode(e);
  } catch (err) {
    Logger.log("[QA_Tests] שגיאה ב-onEdit: " + err.toString());
  }
}

function _labJournal_autoFillClassificationCode(e) {
  if (!e || !e.range) return;

  const sheet = e.range.getSheet();
  if (sheet.getName() !== "ניסוי_ יומן_מצב_רפואי") return;
  if (e.range.getNumRows() > 1 || e.range.getNumColumns() > 1) return; // התעלמות מהדבקה מרובת-תאים

  const editedRow      = e.range.getRow();
  const editedCol      = e.range.getColumn();
  const FIRST_DATA_ROW = 5;
  if (editedRow < FIRST_DATA_ROW) return;

  const mapSheet = e.source.getSheetByName("ניסוי_מיפוי_קודים");
  if (!mapSheet) return;

  const PAIRS = [
    { nameCol: 9,  codeCol: 19, mapNameCol: 11, mapCodeCol: 10, mapFirstRow: 5, mapLastRow: 23 }, // Specialty
    { nameCol: 13, codeCol: 20, mapNameCol: 16, mapCodeCol: 15, mapFirstRow: 5, mapLastRow: 9  }, // Severity
    { nameCol: 14, codeCol: 21, mapNameCol: 21, mapCodeCol: 20, mapFirstRow: 5, mapLastRow: 18 }  // Diagnosis
  ];

  const pair = PAIRS.filter(function(p) { return p.nameCol === editedCol; })[0];
  if (!pair) return;

  const selectedValue = e.range.getValue().toString().trim();
  const codeCell       = sheet.getRange(editedRow, pair.codeCol);

  if (!selectedValue) {
    codeCell.setValue("");
    return;
  }

  const numRows       = pair.mapLastRow - pair.mapFirstRow + 1;
  const lookupValues  = mapSheet.getRange(pair.mapFirstRow, pair.mapNameCol, numRows, 1).getValues();
  const lookupCodes   = mapSheet.getRange(pair.mapFirstRow, pair.mapCodeCol, numRows, 1).getValues();

  let matchedCode = "";
  for (let i = 0; i < lookupValues.length; i++) {
    if ((lookupValues[i][0] || "").toString().trim() === selectedValue) {
      matchedCode = lookupCodes[i][0];
      break;
    }
  }

  codeCell.setValue(matchedCode);
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #214 — task214a_migrateMedicalStatusJournalToProduction —
// מיגרציה חד-פעמית: מרחיבה את גליון הייצור יומן_מצב_רפואי מהמבנה הישן
// (15 עמודות, COLUMN_MAP.gs) למבנה החדש בן 21 העמודות שנבנה ואומת בגליון
// הניסוי (ניסוי_ יומן_מצב_רפואי, Task #213). מעבירה נתונים קיימים לפי שם
// שדה (לא מיקום קבוע) — עמודות מחושבות ישנות (ET_CODE, Body_System_
// Normalized, Event_Type_Normalized) מוותרות, כי אין להן מקבילה במבנה
// החדש. 9 השדות החדשים (Specialty/Severity/Diagnosis/Certainty ושדות
// הקוד הצמודים) נשארים ריקים — יתמלאו מעכשיו והלאה ע"י S13 בלבד.
// בטיחות: יוצרת גיבוי מלא (copyTo) של הגליון לפני כל שינוי — לקח נלמד
// מתקלת task213a (אובדן נתונים באמצע כתיבה) — לא מסתמכת רק על זיכרון.
// בודקת קודם שכותרות שורה 4 בפועל תואמות בדיוק למבנה הישן הידוע; אם לא
// (למשל אם המיגרציה כבר רצה) — עוצרת בלי לגעת בכלום. אין נגיעה בגליון
// הניסוי או במיפוי_קודים.
// ══════════════════════════════════════════════════════════════════

function task214a_migrateMedicalStatusJournalToProduction() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName  = "יומן_מצב_רפואי";
    const sheet      = ss.getSheetByName(sheetName);
    const ui         = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");
      return;
    }

    const HEADER_ROW     = 4;
    const FIRST_DATA_ROW = 5;
    const OLD_LAST_COL   = 15;

    // ── שלב 1: אימות שהכותרות בפועל תואמות בדיוק למבנה הישן הידוע ──

    const OLD_FIELDS = [
      "Event_Date", "Event_Type", "Medical_System_Name", "Primary_Diagnosis",
      "Severity_Status", "Recommendations", "Record_Status", "Doc_Issuer",
      "S_Row", "Medical_System", "ET_CODE", "File_ID", "Source_URL",
      "Body_System_Normalized", "Event_Type_Normalized"
    ];

    const actualHeaders = sheet.getRange(HEADER_ROW, 1, 1, OLD_LAST_COL).getValues()[0];
    const headersMatch  = OLD_FIELDS.every(function(h, i) { return actualHeaders[i] === h; });
    if (!headersMatch) {
      ui.alert("⚠️ כותרות שורה 4 לא תואמות למבנה הישן הידוע (ייתכן שהמיגרציה כבר רצה). עוצר בלי לגעת בכלום.\n\nבפועל: " + actualHeaders.join(" | "));
      return;
    }

    // ── שלב 2: גיבוי מלא של הגליון לפני כל שינוי (copyTo) ──

    const today      = new Date();
    const dateStr    = Utilities.formatDate(today, ss.getSpreadsheetTimeZone(), "dd_MM_yyyy_HHmm");
    let backupName    = "יומן_מצב_רפואי_גיבוי_" + dateStr;
    let suffix = 1;
    while (ss.getSheetByName(backupName)) {
      suffix++;
      backupName = "יומן_מצב_רפואי_גיבוי_" + dateStr + "_v" + suffix;
    }

    const backupSheet = sheet.copyTo(ss);
    backupSheet.setName(backupName);

    // ולידציה שהגיבוי אכן הצליח (מספר שורות זהה) לפני שממשיכים
    if (backupSheet.getLastRow() !== sheet.getLastRow()) {
      ui.alert("❌ הגיבוי לא תקין (מספר שורות לא תואם). עוצר בלי לגעת בגליון המקורי. הגיבוי החלקי '" + backupName + "' נשאר לבדיקה ידנית.");
      return;
    }

    // ── שלב 3: קריאת הנתונים הקיימים לזיכרון (מהגליון המקורי, לפני ניקוי) ──

    const lastRow     = sheet.getLastRow();
    const numDataRows = Math.max(0, lastRow - FIRST_DATA_ROW + 1);
    const oldData = numDataRows > 0
      ? sheet.getRange(FIRST_DATA_ROW, 1, numDataRows, OLD_LAST_COL).getValues()
      : [];

    const oldColIndexByName = {};
    OLD_FIELDS.forEach(function(name, idx) { oldColIndexByName[name] = idx; });

    // ── שלב 4: הגדרת המבנה החדש (21 שדות, זהה לניסוי_ יומן_מצב_רפואי) ──

    const NEW_FIELDS = [
      "Event_Date", "Event_Type", "Primary_Diagnosis", "Severity_Status",
      "Recommendations", "Doc_Issuer", "Record_Status", "S_Row",
      "Specialty_Name", "Medical_System_Name", "Event_Code", "Event_Description",
      "Severity_Name", "Diagnosis_Name", "Diagnosis_Certainty",
      "Source_URL", "File_ID", "Medical_System",
      "Specialty_Code", "Severity_Code", "Diagnosis_Code"
    ];
    const NEW_LAST_COL = NEW_FIELDS.length; // 21

    const GROUP_COLORS = {
      hard:   "#1565C0",
      tech:   "#757575",
      decode: "#2E7D32",
      code:   "#EF6C00"
    };
    const FIELD_GROUP = {
      Event_Date: "hard", Event_Type: "hard", Primary_Diagnosis: "hard",
      Severity_Status: "hard", Recommendations: "hard",
      Doc_Issuer: "tech", Record_Status: "tech", S_Row: "tech", Source_URL: "tech",
      Specialty_Name: "decode", Medical_System_Name: "decode", Event_Code: "decode",
      Event_Description: "decode", Severity_Name: "decode", Diagnosis_Name: "decode",
      Diagnosis_Certainty: "decode",
      File_ID: "tech",
      Medical_System: "code", Specialty_Code: "code", Severity_Code: "code",
      Diagnosis_Code: "code"
    };

    // ── שלב 5: מיפוי הנתונים הישנים למבנה החדש (לפי שם שדה) ──
    // שדות ישנים בלי מקבילה חדשה (ET_CODE, Body_System_Normalized,
    // Event_Type_Normalized) נשמטים — היו מחושבים, אין להם עוד תפקיד.
    // שדות חדשים בלי מקור ישן (Specialty_Name, Event_Code, Event_Description,
    // Severity_Name, Diagnosis_Name, Diagnosis_Certainty, Specialty_Code,
    // Severity_Code, Diagnosis_Code) נשארים ריקים.

    const newData = oldData.map(function(oldRow) {
      return NEW_FIELDS.map(function(fieldName) {
        const oldIdx = oldColIndexByName[fieldName];
        return (oldIdx !== undefined) ? oldRow[oldIdx] : "";
      });
    });

    // ── שלב 6: ניקוי הטווח הישן וכתיבת המבנה החדש ──
    // (לא נוגע בשורה 2/3 — שם יושבים האייקונים/תוויות; אלה מטופלים בנפרד)

    const CLEAR_COLS = 25;
    sheet.getRange(HEADER_ROW, 1, 1, CLEAR_COLS).clearContent().clearDataValidations().setBackground(null).setFontColor(null);
    if (lastRow >= FIRST_DATA_ROW) {
      sheet.getRange(FIRST_DATA_ROW, 1, lastRow - FIRST_DATA_ROW + 1, CLEAR_COLS).clearContent().clearDataValidations();
    }

    sheet.getRange(HEADER_ROW, 1, 1, NEW_LAST_COL).setValues([NEW_FIELDS]);
    NEW_FIELDS.forEach(function(fieldName, idx) {
      const group = FIELD_GROUP[fieldName];
      const cell  = sheet.getRange(HEADER_ROW, idx + 1);
      cell.setBackground(GROUP_COLORS[group]);
      cell.setFontColor("#ffffff");
      cell.setFontWeight("bold");
    });

    if (newData.length > 0) {
      sheet.getRange(FIRST_DATA_ROW, 1, newData.length, NEW_LAST_COL).setValues(newData);
    }

    // ── שלב 7: קיבוע 5 עמודות (A-E), זהה לניסוי ──

    sheet.setFrozenColumns(5);

    SpreadsheetApp.flush();

    ui.alert(
      "✅ מיגרציית מבנה הושלמה.\n\n" +
      "גיבוי מלא נשמר בגליון: '" + backupName + "'\n" +
      "21 עמודות בסדר החדש, " + newData.length + " שורות נתונים הועברו.\n" +
      "5 עמודות ראשונות קובעו.\n\n" +
      "האייקונים טרם הוזזו — זהו שלב נפרד (task214c)."
    );

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task214a_migrateMedicalStatusJournalToProduction: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #214 — task215a_migrateCodeMapSheetToProduction —
// מיגרציה חד-פעמית: הופכת את גליון הייצור מיפוי_קודים מהמבנה השטוח הישן
// (Type|Key|Normalized_Value|Raw_Value, ללא שורת כותרת) למבנה 6 הבלוקים
// שנבנה ואומת בגליון ניסוי_מיפוי_קודים (Task #212/#213): איברים (A-D),
// אירועים (E-I), התמחות (J-N), חומרה (O-S), אבחנה (T-X), וודאות (Y-AC).
// כל הנתונים נקראו ישירות מהגליון החי (לא רק מהקוד ההיסטורי). בלוק
// האירועים כולל 5 קטגוריות (A0-A4) עם תתי-הקודים שלהן, ובנוסף קוד עצמאי
// A5 (בדיקה כללית) בסוף הרשימה, בדיוק כפי שהוא בפועל בגליון ניסוי היום.
// קודי האירוע הישנים בייצור (A00, A0A-C, A1A-C) מוחלפים לגמרי — אין להם
// מקבילה ישירה בסכימה החדשה, בדיוק כמו שדות מחושבים ישנים שנשמטו ביומן.
// בטיחות: גיבוי מלא (copyTo) לפני כל שינוי. בודקת קודם ש-A5:D5 ו-A26:D26
// בפועל תואמים למבנה הישן הידוע (הנתונים בייצור מתחילים בשורה 5, אחרי 2
// שורות ריקות ושורת כותרת); אם לא (למשל אם המיגרציה כבר רצה) — עוצרת בלי
// לגעת בכלום. אין נגיעה בגליון הניסוי או ביומן_מצב_רפואי.
// ══════════════════════════════════════════════════════════════════

function task215a_migrateCodeMapSheetToProduction() {
  try {
    const ss        = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName  = "מיפוי_קודים";
    const sheet      = ss.getSheetByName(sheetName);
    const ui         = SpreadsheetApp.getUi();

    if (!sheet) {
      ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");
      return;
    }

    // ── שלב 1: אימות שהמבנה הישן (שטוח, ללא כותרת) עדיין קיים בפועל ──

    const firstRow = sheet.getRange(5, 1, 1, 4).getValues()[0];
    const lastRow  = sheet.getRange(26, 1, 1, 4).getValues()[0];
    const oldStructureIntact =
      firstRow[0] === "מערכת_גוף" && firstRow[1] === "SYS00" &&
      lastRow[0]  === "קוד_אירוע" && lastRow[1]  === "A1C";

    if (!oldStructureIntact) {
      ui.alert(
        "⚠️ המבנה הישן של מיפוי_קודים לא תואם לצפוי (ייתכן שהמיגרציה כבר רצה). עוצר בלי לגעת בכלום.\n\n" +
        "A5:D5 בפועל: " + firstRow.join(" | ") + "\nA26:D26 בפועל: " + lastRow.join(" | ")
      );
      return;
    }

    // ── שלב 2: גיבוי מלא של הגליון לפני כל שינוי (copyTo) ──

    const today   = new Date();
    const dateStr = Utilities.formatDate(today, ss.getSpreadsheetTimeZone(), "dd_MM_yyyy_HHmm");
    let backupName = "מיפוי_קודים_גיבוי_" + dateStr;
    let suffix = 1;
    while (ss.getSheetByName(backupName)) {
      suffix++;
      backupName = "מיפוי_קודים_גיבוי_" + dateStr + "_v" + suffix;
    }

    const backupSheet = sheet.copyTo(ss);
    backupSheet.setName(backupName);

    if (backupSheet.getLastRow() !== sheet.getLastRow()) {
      ui.alert("❌ הגיבוי לא תקין (מספר שורות לא תואם). עוצר בלי לגעת בגליון המקורי. הגיבוי החלקי '" + backupName + "' נשאר לבדיקה ידנית.");
      return;
    }

    // ── שלב 3: ניקוי כל הטווח הישן (שטוח, A-D בלבד) ──

    const CLEAR_ROWS = 200;
    const CLEAR_COLS = 29; // A עד AC
    sheet.getRange(1, 1, CLEAR_ROWS, CLEAR_COLS)
      .clearContent().clearDataValidations()
      .setBackground(null).setFontColor(null).setFontWeight("normal");

    const LABEL_ROW      = 3;
    const HEADER_ROW     = 4;
    const FIRST_DATA_ROW = 5;
    const HEADER_COLOR   = "#1A3A5C";
    const ICON_LINK       = "https://drive.google.com/drive/u/0/folders/1LMQWPaoXisYz8OoeeUee5lW1qNJqrP-K";

    // ── בלוק איברים (A-D) ──

    sheet.getRange(LABEL_ROW, 1).setValue("קוד איבר");
    sheet.getRange(HEADER_ROW, 1, 1, 4).setValues([["Organ_Code", "Normalized_Value", "Raw_Value", "Icon_Link"]]);
    sheet.getRange(HEADER_ROW, 1, 1, 4).setBackground(HEADER_COLOR).setFontColor("#ffffff").setFontWeight("bold");

    const ORGAN_SYSTEMS = [
      { sys: "SYS00", name: "מערכת כללית", organs: ["גוף שלם", "מדדים כלליים", "חום", "משקל", "חיוניות כללית"] },
      { sys: "SYS01", name: "מערכת השלד", organs: ["עצמות הגולגולת", "עמוד שדרה", "צלעות", "אגן", "גפיים", "מפרקים", "סחוסים", "רצועות"] },
      { sys: "SYS02", name: "מערכת השרירים", organs: ["שרירי שלד", "גידים", "רצועות שריר", "שרירים חלקים"] },
      { sys: "SYS03", name: "מערכת הכסות", organs: ["עור", "רקמת שומן תת-עורית", "שיער", "ציפורניים", "בלוטות זיעה וחלב"] },
      { sys: "SYS04", name: "מערכת העצבים", organs: ["מוח גדול", "מוח קטן", "גזע המוח", "חוט השדרה", "עצבים פריפריים"] },
      { sys: "SYS05", name: "המערכת האנדוקרינית", organs: ["בלוטת יותרת המוח (היפופיזה)", "תריס", "יותרת התריס", "יותרת הכליה (אדרנל)", "לבלב אנדוקריני"] },
      { sys: "SYS06", name: "מערכת הדם וכלי הדם", organs: ["לב", "עורקים", "ורידים", "נימים", "כדוריות דם", "פלזמה"] },
      { sys: "SYS07", name: "מערכת הלימפה", organs: ["קשריות לימפה (צוואר, בית שחי, מפשעה)", "צינורות לימפה", "טחול", "נוזל הלימפה"] },
      { sys: "SYS08", name: "מערכת החיסון", organs: ["מוח עצם", "תימוס", "שקדים", "נוגדנים", "תאי דם לבנים"] },
      { sys: "SYS09", name: "מערכת הנשימה", organs: ["אף", "לוע", "גרון", "קנה הנשימה", "סמפונות", "ריאות", "סרעפת"] },
      { sys: "SYS10", name: "מערכת העיכול", organs: ["פה", "ושט", "קיבה", "תריסריון", "מעי דק", "מעי גס", "תוספתן", "חלחולת (רקטום)", "כבד", "כיס מרה", "לבלב"] },
      { sys: "SYS11", name: "מערכת השתן", organs: ["כליות", "שופכנים", "שלפוחית השתן", "שופכה"] },
      { sys: "SYS12", name: "מערכת הרבייה", organs: ["ערמונית", "אשכים", "צינור הזרע", "פין", "שחלות", "חצוצרות", "רחם", "צוואר הרחם", "נרתיק"] },
      { sys: "SYS13", name: "מערכות החישה", organs: ["עיניים (ראייה)", "אוזניים (שמיעה ושיווי משקל)", "אף (ריח)", "לשון (טעם)", "עור (מישוש)"] },
      { sys: "SYS14", name: "מערכת הגנים", organs: ["DNA", "כרומוזומים", "גנים", "גרעין התא", "מבנים מולקולריים"] }
    ];

    const organRows = [];
    ORGAN_SYSTEMS.forEach(function(entry) {
      organRows.push([entry.sys, entry.name, "", (entry.sys === "SYS00") ? ICON_LINK : ""]);
      entry.organs.forEach(function(organName, idx) {
        const code = entry.sys + String.fromCharCode(65 + idx);
        const icon = (code === "SYS00A" || code === "SYS12A") ? ICON_LINK : "";
        organRows.push([code, organName, "", icon]);
      });
    });
    sheet.getRange(FIRST_DATA_ROW, 1, organRows.length, 4).setValues(organRows);

    // ── בלוק אירועים (E-I) ──

    sheet.getRange(LABEL_ROW, 5).setValue("קוד_אירוע");
    sheet.getRange(HEADER_ROW, 5, 1, 5).setValues([["Event_Code", "Normalized_Value", "Description", "Raw_Value", "Icon_Link"]]);
    sheet.getRange(HEADER_ROW, 5, 1, 5).setBackground(HEADER_COLOR).setFontColor("#ffffff").setFontWeight("bold");

    const EVENT_CATEGORIES = [
      { key: "A0", shortName: "בדיקות דימות ", desc: "בדיקות דימות (המשך סדרת A0)", codes: [
        ["A0A", "בדיקת MRI", "תהודה מגנטית (רקמות רכות, מוח, מפרקים, ערמונית)", "בדיקת MRI של בלוטת הערמונית", ICON_LINK],
        ["A0B", "בדיקת CT", "טומוגרפיה ממוחשבת (ראש, חזה, בטן, אגן, אנגיו-CT)", "", ""],
        ["A0C", "בדיקת אולטרסאונד", "סונר / על-שמע (בטן, דרכי שתן, בלוטת התריס, כלי דם - דופלר)", "", ""],
        ["A0D", "צילום רנטגן (X-Ray)", "צילומי חזה, עצמות, שלד, שיניים", "", ""],
        ["A0E", "בדיקת PET-CT", "דימות משולב ברפואה גרעינית (אונקולוגיה, דלקות עמוקות)", "", ""],
        ["A0F", "מיפוי רדיואיזוטופי", "מיפוי עצמות, מיפוי בלוטת התריס, מיפוי כליות/לב", "", ""],
        ["A0G", "ממוגרפיה", "דימות ייעודי לרקמת השד", "", ""],
        ["A0H", "צפיפות עצם (DEXA)", "הערכת אוסטאופורוזיס ומסת עצם", "", ""]
      ]},
      { key: "A1", shortName: "בדיקות דם ומעבדה נוזלית ", desc: "בדיקות דם ומעבדה נוזלית (המשך סדרת A1)", codes: [
        ["A1A", "בדיקת דם גנטית", "ריצוף גנומי, סקר גנטי, בדיקות קריוטיפ", "דוח ממצאים גנטיים", ""],
        ["A1B", "בדיקת דם אנדוקרינית", "פרופיל הורמונלי (תריס, טסטוסטרון, קורטיזול ועוד)", "בדיקת מעבדה", ""],
        ["A1C", "בדיקת דם ביוכימיה", "תפקודי כבד, תפקודי כליות, אלקטרוליטים, שומנים, גלוקוז", "בדיקת דם", ""],
        ["A1D", "ספירת דם מלאה (CBC)", "כדוריות אדומות, כדוריות לבנות, טסיות, המוגלובין", "", ""],
        ["A1E", "בדיקת קרישת דם", "תפקודי קרישה (PT, INR, PTT, פיברינוגן)", "", ""],
        ["A1F", "בדיקת סמני דלקת", "שקיעת דם (ESR), חלבון מגיב C (CRP)", "", ""],
        ["A1G", "בדיקת סרולוגיה ואימונולוגיה", "נוגדנים, מחלות אוטואימוניות, סרולוגיה למזהמים", "", ""],
        ["A1H", "בדיקת סמני גידול (Tumor Markers)", "PSA (ערמונית), CEA, CA-125, AFP", "", ""],
        ["A1I", "בדיקת שתן כללית ותרבית", "בדיקת סטיק, מיקרוסקופיה, תרבית חיידקים, איסוף שתן", "", ""],
        ["A1J", "בדיקות צואה ונוזלי גוף", "דם סמוי, בדיקות פרזיטים, נוזל מפרק, נוזל שדרה (CSF)", "", ""]
      ]},
      { key: "A2", shortName: "בדיקות פיזיולוגיות, תפקודיות וחשמליות ", desc: "בדיקות פיזיולוגיות, תפקודיות וחשמליות (סדרת A2 מוצעת)", codes: [
        ["A2A", "בדיקת אק\"ג (ECG)", "רישום הפעילות החשמלית של הלב", "", ""],
        ["A2B", "אקו לב (Echocardiogram)", "הערכת מבנה ותפקוד הלב ושסתומיו במאמץ/מנוחה", "", ""],
        ["A2C", "הולטר", "ניטור רציף של קצב לב או לחץ דם למשך 24-48 שעות", "", ""],
        ["A2D", "בדיקת ארגומטריה", "בדיקת מאמץ ללב על גבי מסילה או אופניים", "", ""],
        ["A2E", "בדיקת תפקודי ריאות (ספירומטריה)", "נפחי ריאה, קצב זרימת אוויר (אסתמה, COPD)", "", ""],
        ["A2F", "בדיקת EEG", "רישום גלי מוח ופעילות חשמלית מוחית", "", ""],
        ["A2G", "בדיקת EMG / הולכה עצבית", "הולכה עצבית ופעילות שרירית פריפרית", "", ""],
        ["A2H", "בדיקת שינה (פוליסומנוגרפיה)", "ניטור שינה, דום נשימה בשינה", "", ""],
        ["A2I", "בדיקת אורודינמיקה", "הערכת לחצים וזרימה במערכת השתן התחתונה", "", ""]
      ]},
      { key: "A3", shortName: "בדיקות אנדוסקופיות ופולשניות ", desc: "בדיקות אנדוסקופיות ופולשניות (סדרת A3 מוצעת)", codes: [
        ["A3A", "קולונוסקופיה", "הסתכלות ישירה במעי הגס והרקטום", "", ""],
        ["A3B", "גסטרוסקופיה", "הסתכלות בוושט, בקיבה ובתריסריון", "", ""],
        ["A3C", "ציסטוסקופיה", "בדיקה אנדוסקופית של שלפוחית השתן והשופכה", "", ""],
        ["A3D", "ברונכוסקופיה", "הסתכלות בדרכי הנשימה והריאות", "", ""],
        ["A3E", "צנתור אבחנתי", "הדגמת עורקים כליליים או היקפיים", "", ""]
      ]},
      { key: "A4", shortName: "בדיקות פתולוגיה וציטולוגיה ", desc: "בדיקות פתולוגיה וציטולוגיה (סדרת A4 מוצעת)", codes: [
        ["A4A", "ביופסיה מחטית (FNA / Core)", "דגימת רקמה מאיבר או גוש (ערמונית, שד, בלוטת תריס)", "", ""],
        ["A4B", "בדיקה היסטופתולוגית", "ניתוח רקמה שהוצאה בניתוח", "", ""],
        ["A4C", "בדיקה ציטולוגית", "משטחי תאים (כגון בדיקת פאפ, שטיפות שתן)", "", ""]
      ]}
    ];

    const eventRows = [];
    EVENT_CATEGORIES.forEach(function(cat) {
      eventRows.push([cat.key, cat.shortName, cat.desc, "", ""]);
      cat.codes.forEach(function(c) { eventRows.push(c); });
    });
    eventRows.push(["A5", "בדיקה כללית", "בדיקה גופנית / הערכה רפואית שגרתית", "בדיקת כושר עבודה", ""]);
    sheet.getRange(FIRST_DATA_ROW, 5, eventRows.length, 5).setValues(eventRows);

    // ── בלוק התמחות (J-N) ──

    sheet.getRange(LABEL_ROW, 10).setValue("מקצוע_רפואי");
    sheet.getRange(HEADER_ROW, 10, 1, 5).setValues([["Specialty_Code", "Normalized_Value", "Description", "Raw_Value", "Icon_Link"]]);
    sheet.getRange(HEADER_ROW, 10, 1, 5).setBackground(HEADER_COLOR).setFontColor("#ffffff").setFontWeight("bold");

    const specialtyRows = [
      ["SPEC00", "כללית/משפחה", "רפואה כללית ובדיקות שגרתיות", "רופא משפחה, מרפאה כללית, בדיקה שגרתית", ""],
      ["SPEC01", "פנימית", "אבחון וטיפול במחלות פנימיות כלליות", "רופא פנימי, מחלקה פנימית", ""],
      ["SPEC02", "קרדיולוגיה", "מחלות לב וכלי דם", "קרדיולוג, מכון לב, בדיקת לב", ""],
      ["SPEC03", "נוירולוגיה", "מחלות מערכת העצבים", "נוירולוג, מכון נוירולוגי", ""],
      ["SPEC04", "אורתופדיה", "מערכת השלד והשרירים", "אורתופד, מכון אורתופדי, פציעת ספורט", ""],
      ["SPEC05", "אורולוגיה", "דרכי השתן ומערכת הרבייה הגברית", "אורולוג, דרכי שתן, בלוטת הערמונית", ""],
      ["SPEC06", "גינקולוגיה", "בריאות האישה ומערכת הרבייה הנשית", "גינקולוג, נשים ויולדות", ""],
      ["SPEC07", "עיניים", "ראייה ומחלות עיניים", "רופא עיניים, אופטומטריסט", ""],
      ["SPEC08", "אף אוזן גרון", "מחלות אא\"ג", "רופא אא\"ג", ""],
      ["SPEC09", "עור", "מחלות עור", "דרמטולוג, רופא עור", ""],
      ["SPEC10", "פסיכיאטריה", "בריאות הנפש", "פסיכיאטר, בריאות הנפש", ""],
      ["SPEC11", "כירורגיה כללית", "ניתוחים כלליים", "מנתח, כירורג, ניתוח", ""],
      ["SPEC12", "אונקולוגיה", "אבחון וטיפול בגידולים סרטניים", "אונקולוג, מכון אונקולוגי, כימותרפיה", ""],
      ["SPEC13", "ראומטולוגיה", "מחלות פרקים ומחלות דלקתיות אוטואימוניות", "ראומטולוג", ""],
      ["SPEC14", "אנדוקרינולוגיה", "בלוטות ומחלות מטבוליות", "אנדוקרינולוג, סוכרת, בלוטת התריס", ""],
      ["SPEC15", "גסטרואנטרולוגיה", "מערכת העיכול", "גסטרואנטרולוג, מערכת עיכול", ""],
      ["SPEC16", "ריאות", "מחלות נשימה וריאות", "רופא ריאות, פולמונולוג", ""],
      ["SPEC17", "רפואה תעסוקתית", "התאמת כושר עבודה ובריאות תעסוקתית", "מרפאה תעסוקתית, כושר עבודה", ""],
      ["SPEC18", "רדיולוגיה/דימות", "בדיקות דימות ופענוח", "מכון דימות, מכון רדיולוגי", ""]
    ];
    sheet.getRange(FIRST_DATA_ROW, 10, specialtyRows.length, 5).setValues(specialtyRows);

    // ── בלוק חומרה (O-S) ──

    sheet.getRange(LABEL_ROW, 15).setValue("חומרה");
    sheet.getRange(HEADER_ROW, 15, 1, 5).setValues([["Severity_Code", "Normalized_Value", "Description", "Raw_Value", "Icon_Link"]]);
    sheet.getRange(HEADER_ROW, 15, 1, 5).setBackground(HEADER_COLOR).setFontColor("#ffffff").setFontWeight("bold");

    const severityRows = [
      ["SEV0", "קל", "ממצא קל שאינו דורש התערבות דחופה", "קל, מינורי, PIRADS 1, PIRADS 2, שלב 1, Grade 1", ""],
      ["SEV1", "בינוני", "ממצא בדרגת ביניים הדורש מעקב", "בינוני, מתון, PIRADS 3, שלב 2, Grade 2", ""],
      ["SEV2", "חמור", "ממצא משמעותי הדורש טיפול", "חמור, קשה, PIRADS 4, PIRADS 5, שלב 3, שלב 4, Grade 3, Grade 4", ""],
      ["SEV3", "קריטי", "מצב דחוף המצריך התערבות מיידית", "קריטי, דחוף, מצב חירום, Grade 5", ""],
      ["SEV4", "לא צוין", "רמת חומרה לא דווחה במסמך", "לא צוין, לא ידוע", ""]
    ];
    sheet.getRange(FIRST_DATA_ROW, 15, severityRows.length, 5).setValues(severityRows);

    // ── בלוק אבחנה (T-X) ──

    sheet.getRange(LABEL_ROW, 20).setValue("אבחנה");
    sheet.getRange(HEADER_ROW, 20, 1, 5).setValues([["Diagnosis_Code", "Normalized_Value", "Description", "Raw_Value", "Icon_Link"]]);
    sheet.getRange(HEADER_ROW, 20, 1, 5).setBackground(HEADER_COLOR).setFontColor("#ffffff").setFontWeight("bold");

    const diagnosisRows = [
      ["DX00", "זיהומיות", "מחלות זיהומיות", "זיהום, דלקת חיידקית, וירוס", ""],
      ["DX01", "אונקולוגי/גידולים", "גידולים שפירים וממאירים", "גידול, סרטן, ממאירות, שאת", ""],
      ["DX02", "קרדיווסקולרי", "מחלות לב וכלי דם", "מחלת לב, אוטם, יתר לחץ דם", ""],
      ["DX03", "נוירולוגי", "מחלות מערכת העצבים", "שבץ, אפילפסיה", ""],
      ["DX04", "שרירי-שלד", "פציעות ומחלות שלד ושרירים", "שבר, קרע ברצועה, דלקת מפרקים", ""],
      ["DX05", "עיכול", "מחלות מערכת העיכול", "כיב קיבה, מחלת מעי", ""],
      ["DX06", "שתן/כליות", "מחלות דרכי שתן וכליות", "אבן בכליה, זיהום בדרכי השתן", ""],
      ["DX07", "רבייה", "מחלות מערכת הרבייה", "PIRADS, ציסטה בשחלה", ""],
      ["DX08", "נשימתי", "מחלות נשימה וריאות", "אסתמה, דלקת ריאות", ""],
      ["DX09", "אנדוקריני/מטבולי", "מחלות בלוטות וחילוף חומרים", "סוכרת, תפקוד תריס לקוי", ""],
      ["DX10", "פסיכיאטרי", "מחלות נפש", "דיכאון, חרדה", ""],
      ["DX11", "עור", "מחלות עור", "פריחה, פסוריאזיס", ""],
      ["DX12", "טראומה/פציעה", "פציעות מתאונה או טראומה", "פגיעה, תאונה, שבר", ""],
      ["DX13", "לא סווג", "לא ניתן לסווג לקבוצה קיימת", "לא סווג", ""]
    ];
    sheet.getRange(FIRST_DATA_ROW, 20, diagnosisRows.length, 5).setValues(diagnosisRows);

    // ── בלוק וודאות אבחנה (Y-AC) ──

    sheet.getRange(LABEL_ROW, 25).setValue("וודאות_אבחנה");
    sheet.getRange(HEADER_ROW, 25, 1, 5).setValues([["Certainty_Code", "Normalized_Value", "Description", "Raw_Value", "Icon_Link"]]);
    sheet.getRange(HEADER_ROW, 25, 1, 5).setBackground(HEADER_COLOR).setFontColor("#ffffff").setFontWeight("bold");

    const certaintyRows = [
      ["CRT0", "חשד", "ממצא ראשוני שטרם אושר", "חשד, ייתכן, סביר", ""],
      ["CRT1", "בבדיקה", "בתהליך בירור/המתנה לתוצאות", "בבירור, בבדיקה, ממתין לתוצאות", ""],
      ["CRT2", "סופי", "אבחנה מאושרת וסופית", "אושר, מאובחן, סופי, מוגדר", ""],
      ["CRT3", "נשלל", "האבחנה נשללה", "נשלל, לא נמצא", ""]
    ];
    sheet.getRange(FIRST_DATA_ROW, 25, certaintyRows.length, 5).setValues(certaintyRows);

    SpreadsheetApp.flush();

    ui.alert(
      "✅ מיגרציית מיפוי_קודים הושלמה.\n\n" +
      "גיבוי מלא נשמר בגליון: '" + backupName + "'\n" +
      "6 בלוקים נבנו: איברים (" + organRows.length + "), אירועים (" + eventRows.length + "), " +
      "התמחות (" + specialtyRows.length + "), חומרה (" + severityRows.length + "), " +
      "אבחנה (" + diagnosisRows.length + "), וודאות (" + certaintyRows.length + ")."
    );

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task215a_migrateCodeMapSheetToProduction: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}
// ══════════════════════════════════════════════════════════════════
// [חדש] Task #214 — task216a_setupClassificationDropdownsProduction —
// קובעת רשימות בחירה (Data Validation, setAllowInvalid(true) — לא חוסם)
// בגליון הייצור יומן_מצב_רפואי, שורות 5-200, על 4 עמודות: Specialty_Name
// (מקור K5:K23 במיפוי_קודים), Severity_Name (P5:P9), Diagnosis_Name
// (U5:U18), Diagnosis_Certainty (Y5:Y8 — רשימת הקודים עצמם, בדיוק כמו
// בגליון הניסוי — השדה הזה נשאר קוד בלבד ללא שם מפוענח). בודקת קודם
// שכותרות העמודות תואמות למצופה; אם לא — עוצרת בלי לגעת בכלום. זהה
// במהותה ל-task213g (שהוגדרה לגליון הניסוי), כעת מול גליוני הייצור
// יומן_מצב_רפואי / מיפוי_קודים. חד-פעמית — מריצים פעם אחת כדי להגדיר
// את הרשימות; לא צריך להריץ שוב בכל עריכה.
// ══════════════════════════════════════════════════════════════════

function task216a_setupClassificationDropdownsProduction() {
  try {
    const ss          = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName    = "יומן_מצב_רפואי";
    const mapSheetName = "מיפוי_קודים";
    const sheet    = ss.getSheetByName(sheetName);
    const mapSheet = ss.getSheetByName(mapSheetName);
    const ui       = SpreadsheetApp.getUi();

    if (!sheet)    { ui.alert("❌ גליון '" + sheetName + "' לא נמצא.");    return; }
    if (!mapSheet) { ui.alert("❌ גליון '" + mapSheetName + "' לא נמצא."); return; }

    const HEADER_ROW         = 4;
    const FIRST_DATA_ROW     = 5;
    const LAST_VALIDATION_ROW = 200;

    // הגנה: ודא שכותרות העמודות הרלוונטיות ביומן תואמות בדיוק למצופה
    const EXPECTED  = { 9: "Specialty_Name", 13: "Severity_Name", 14: "Diagnosis_Name", 15: "Diagnosis_Certainty" };
    const mismatch  = Object.keys(EXPECTED).filter(function(col) {
      return sheet.getRange(HEADER_ROW, Number(col)).getValue() !== EXPECTED[col];
    });
    if (mismatch.length > 0) {
      ui.alert("⚠️ כותרות עמודות " + mismatch.join(",") + " לא תואמות למצופה. עוצר בלי לגעת בכלום.");
      return;
    }

    const numRows = LAST_VALIDATION_ROW - FIRST_DATA_ROW + 1;

    const RULES = [
      { col: 9,  mapRange: mapSheet.getRange("K5:K23") }, // Specialty_Name
      { col: 13, mapRange: mapSheet.getRange("P5:P9")  }, // Severity_Name
      { col: 14, mapRange: mapSheet.getRange("U5:U18") }, // Diagnosis_Name
      { col: 15, mapRange: mapSheet.getRange("Y5:Y8")  }  // Diagnosis_Certainty (קוד ישיר)
    ];

    RULES.forEach(function(r) {
      const rule = SpreadsheetApp.newDataValidation()
        .requireValueInRange(r.mapRange, true)
        .setAllowInvalid(true)
        .build();
      sheet.getRange(FIRST_DATA_ROW, r.col, numRows, 1).setDataValidation(rule);
    });

    SpreadsheetApp.flush();

    ui.alert("✅ נקבעו רשימות בחירה (שורות 5-200) בגליון הייצור לעמודות Specialty_Name, Severity_Name, Diagnosis_Name, Diagnosis_Certainty.");

  } catch (e) {
    Logger.log("[QA_Tests] שגיאה ב-task216a_setupClassificationDropdownsProduction: " + e.toString());
    SpreadsheetApp.getUi().alert("שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #269 שלב 6 + Task #240] מילוי חד-פעמי — איברי ייחוס (עמודה 30) ושדות
// ממצא (עמודות 27-29) בשורות יומן_מצב_רפואי. שתי הרצות מהעורך:
//   1) qa269_buildProposals — קריאה ל-Gemini עם המסמך המקורי, פעם אחת לכל File_ID
//      (_s13_fetchOriginalPart / _s13_callGemini; TXT כגיבוי), וכתיבת הצעות לגליון
//      זמני QA_הצעות_269 בלבד. היומן לא משתנה. ממשיכה מהמקום שעצרה (מגבלת זמן).
//   2) qa269_applyProposals — מעתיקה ליומן רק שורות עם ✓ בעמודה O, ורק לתאים ריקים.
//      השורה ביומן מאותרת לפי File_ID + תאריך + אבחנה (רענון היומן ממיין שורות).
// qa269_resetProgress — מאפס את ההתקדמות להרצה מחדש. חד-פעמי — למחוק אחרי השימוש.
// ══════════════════════════════════════════════════════════════════

const QA269_REVIEW_SHEET = "QA_הצעות_269";
const QA269_PROP_DONE    = "QA269_DONE_FILE_IDS";
const QA269_TIME_LIMIT   = 5 * 60 * 1000;
const QA269_MAX_SECONDARY = 4;
const QA269_HEADERS = ["Journal_Row", "File_ID", "Event_Date", "Primary_Diagnosis", "Organ_Code",
  "Cur_Term", "Cur_Size", "Cur_Cause", "Cur_Secondary",
  "Prop_Term", "Prop_Size", "Prop_Cause", "Prop_Secondary", "Reason", "Apply", "Status"];

function _qa269_dateKey(value) {
  if (value instanceof Date) return Utilities.formatDate(value, Session.getScriptTimeZone(), "dd/MM/yyyy");
  return (value || "").toString().trim();
}

function _qa269_readJournal() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(MEDICAL_STATUS_SHEET_NAME);
  const first = SHEET_CONFIG[MEDICAL_STATUS_SHEET_NAME].FIRST_DATA_ROW;
  const last  = sheet.getLastRow();
  const width = Math.min(S16_COL_SECONDARY_ORGANS, sheet.getMaxColumns());
  const values = last >= first ? sheet.getRange(first, 1, last - first + 1, width).getValues() : [];
  const rows = [];
  values.forEach(function(v, i) {
    const cell = function(col) { return col <= width ? (v[col - 1] || "").toString().trim() : ""; };
    if (!cell(S16_COL_FILE_ID)) return;
    rows.push({
      row:       first + i,
      fileId:    cell(S16_COL_FILE_ID),
      dateKey:   _qa269_dateKey(v[S16_COL_EVENT_DATE - 1]),
      eventType: cell(S16_COL_EVENT_TYPE),
      diagnosis: cell(S16_COL_PRIMARY_DIAGNOSIS),
      severity:  cell(S16_COL_SEVERITY_STATUS),
      reco:      cell(S16_COL_RECOMMENDATIONS),
      organ:     cell(S16_COL_ORGAN_CODE),
      term:      cell(S16_COL_FINDING_TERM),
      size:      cell(S16_COL_FINDING_SIZE),
      cause:     cell(S16_COL_FINDING_CAUSE),
      secondary: cell(S16_COL_SECONDARY_ORGANS)
    });
  });
  return { sheet: sheet, rows: rows };
}

// docMode: "file" — המסמך מצורף כקובץ | "txt" — טקסט המסמך בסוף הפרומפט | "none" — רק השורות
function _qa269_buildPrompt(group, organOptions, docMode, docText) {
  const nameOf = {};
  organOptions.forEach(function(o) { nameOf[o.code] = o.name; });
  const source = docMode === "file" ? "המסמך הרפואי המקורי מצורף לבקשה זו כקובץ."
               : docMode === "txt"  ? "טקסט המסמך הרפואי מופיע בסוף הבקשה."
               : "המסמך עצמו אינו זמין — הסתמך על טקסט השורות בלבד.";
  let p =
    "אתה מסייע לרופא להשלים שדות בשורות של יומן מצב רפואי שחולצו ממסמך רפואי אחד. " + source + "\n" +
    "לכל שורה החזר:\n" +
    "term = מונח רפואי בינלאומי קצר באנגלית או קיצור מקובל, עד 3 מילים, שמזהה את סוג הממצא (למשל hematoma, " +
    "nodules, HH, Ca++, osteopenia, degenerative, emphysema, s/p nephrectomy, s/p sleeve, normal) — לא שם האיבר ולא תרגום של כל המשפט.\n" +
    "size = הגודל של הממצא בשורה כפי שמופיע במסמך, כמספר ויחידה בלי רווח (למשל 3.3cm, 15mm, 2x3cm); אם לא צוין — ריק.\n" +
    "cause = הגורם לממצא רק אם המסמך מציין אותו במפורש: post-op לשינוי שמתואר כצפוי או כתוצאה מניתוח, או שם החומר " +
    "הפעיל הבינלאומי של תרופה שמתוארת כגורם (למשל pembrolizumab); אחרת ריק — אל תסיק גורם.\n" +
    "secondary = עד " + QA269_MAX_SECONDARY + " קודים מרשימת האיברים והמערכות (איברי ייחוס): איברים או מערכות נוספים " +
    "שהממצא, הגורם או ההמלצה בשורה נוגעים בהם ישירות לפי המסמך — למשל פיזור או מעורבות של איבר נוסף, המערכת שעליה " +
    "פועלת תרופה שמתוארת כגורם, או איבר שנפגע כתופעת לוואי. בלי האיבר הראשי של השורה. אם אין — רשימה ריקה. אל תנחש.\n" +
    "reason = הסבר קצר בעברית, עד 12 מילים, לבחירת secondary (ריק אם הרשימה ריקה).\n\n" +
    "--- השורות ---\n";
  group.rows.forEach(function(r, i) {
    p += "[" + i + "] סוג אירוע: " + r.eventType + " | אבחנה: " + r.diagnosis + " | חומרה: " + r.severity +
      " | המלצה: " + r.reco + " | איבר ראשי: " + (r.organ ? r.organ + " — " + (nameOf[r.organ] || "") : "לא נבחר") + "\n";
  });
  p += "\n--- רשימת האיברים והמערכות (קוד — שם) ---\n" +
    organOptions.map(function(o) { return o.code + " — " + o.name; }).join("\n");
  if (docMode === "txt") p += "\n\n--- טקסט המסמך ---\n" + docText.substring(0, 60000);
  p += '\n\nהחזר JSON בלבד, ללא טקסט נוסף: {"rows":[{"i":0,"term":"","size":"","cause":"","secondary":[""],"reason":""}]}' +
    " — פריט לכל שורה, i = המספר שבסוגריים המרובעים.";
  return p;
}

function qa269_buildProposals() {
  const start = Date.now();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const journal = _qa269_readJournal();
  const organOptions = _s16_readCatalogBlock(S16_ORGAN_MAP_FIRST_COL).options;
  const organSet = {};
  organOptions.forEach(function(o) { organSet[o.code] = true; });

  let review = ss.getSheetByName(QA269_REVIEW_SHEET);
  if (!review) {
    review = ss.insertSheet(QA269_REVIEW_SHEET);
    review.getRange(1, 1, 1, QA269_HEADERS.length).setValues([QA269_HEADERS]).setFontWeight("bold");
    review.setFrozenRows(1);
  }
  const props = PropertiesService.getScriptProperties();
  const done  = JSON.parse(props.getProperty(QA269_PROP_DONE) || "[]");

  // קיבוץ לפי File_ID, בסדר ההופעה ביומן
  const groups = [];
  const byId   = {};
  journal.rows.forEach(function(r) {
    if (!byId[r.fileId]) { byId[r.fileId] = { fileId: r.fileId, rows: [] }; groups.push(byId[r.fileId]); }
    byId[r.fileId].rows.push(r);
  });

  let processed = 0, failed = 0;
  for (let g = 0; g < groups.length; g++) {
    const group = groups[g];
    if (done.indexOf(group.fileId) !== -1) continue;
    if (Date.now() - start > QA269_TIME_LIMIT) {
      Logger.log("[QA269] ⏸ עצירה לפני מגבלת הזמן — להריץ שוב את qa269_buildProposals להמשך.");
      return;
    }

    const originalPart = _s13_fetchOriginalPart(group.fileId);
    let docMode = originalPart ? "file" : "none";
    let docText = null;
    if (!originalPart) {
      docText = _s13_fetchTxtContent(_s13_fetchTxtUrlByFileId(group.fileId));
      if (docText) docMode = "txt";
    }
    const response = _s13_callGemini(_qa269_buildPrompt(group, organOptions, docMode, docText), originalPart);
    if (!response) {
      failed++;
      Logger.log("[QA269] ❌ " + group.fileId + " — Gemini נכשל (" + _s13_lastFailReason + "), יינסה שוב בהרצה הבאה");
      continue;
    }
    const items = response.rows || [];

    const out = group.rows.map(function(r, i) {
      const it  = items.filter(function(x) { return Number(x.i) === i; })[0] || {};
      const sec = [];
      (it.secondary || []).forEach(function(c) {
        c = (c || "").toString().trim().toUpperCase();
        if (c && organSet[c] && c !== r.organ && sec.indexOf(c) === -1 && sec.length < QA269_MAX_SECONDARY) sec.push(c);
      });
      const pTerm  = r.term      ? "" : (it.term  || "").toString().trim();
      const pSize  = r.size      ? "" : (it.size  || "").toString().trim();
      const pCause = r.cause     ? "" : (it.cause || "").toString().trim();
      const pSec   = r.secondary ? "" : sec.join(", ");
      const any    = !!(pTerm || pSize || pCause || pSec);
      return [r.row, r.fileId, r.dateKey, r.diagnosis, r.organ, r.term, r.size, r.cause, r.secondary,
        pTerm, pSize, pCause, pSec, (it.reason || "").toString().trim(), any ? "✓" : "", any ? "הוצע" : "אין מה להשלים"];
    });
    review.getRange(review.getLastRow() + 1, 1, out.length, QA269_HEADERS.length).setValues(out);

    done.push(group.fileId);
    props.setProperty(QA269_PROP_DONE, JSON.stringify(done));
    processed++;
    Logger.log("[QA269] " + group.fileId + " — " + out.length + " שורות (" + docMode + ")");
  }
  Logger.log("[QA269] ✅ סיום — מסמכים בהרצה זו: " + processed + ", כשלים: " + failed +
    (failed ? " — להריץ שוב לניסיון חוזר" : "") + ". לבדוק את הגליון " + QA269_REVIEW_SHEET +
    " ואז להריץ qa269_applyProposals.");
}

function qa269_applyProposals() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const review = ss.getSheetByName(QA269_REVIEW_SHEET);
  if (!review || review.getLastRow() < 2) {
    Logger.log("[QA269] ❌ אין גליון הצעות — להריץ קודם qa269_buildProposals");
    return;
  }
  const journal  = _qa269_readJournal();
  const organSet = {};
  _s16_readCatalogBlock(S16_ORGAN_MAP_FIRST_COL).options.forEach(function(o) { organSet[o.code] = true; });
  const data = review.getRange(2, 1, review.getLastRow() - 1, QA269_HEADERS.length).getValues();

  let applied = 0, skipped = 0, cells = 0;
  data.forEach(function(v, i) {
    if ((v[14] || "").toString().trim() !== "✓") return;
    const statusCell = review.getRange(i + 2, 16);
    const fileId  = (v[1] || "").toString().trim();
    const dateKey = _qa269_dateKey(v[2]);
    const diag    = (v[3] || "").toString().trim();
    const matches = journal.rows.filter(function(r) {
      return r.fileId === fileId && r.dateKey === dateKey && r.diagnosis === diag;
    });
    if (matches.length !== 1) {
      statusCell.setValue("❌ לא אותרה שורה יחידה ביומן (" + matches.length + ")");
      skipped++;
      return;
    }
    const r = matches[0];
    const writes = [];
    const term  = (v[9]  || "").toString().trim();
    const size  = (v[10] || "").toString().trim();
    const cause = (v[11] || "").toString().trim();
    if (term  && !r.term)  writes.push([S16_COL_FINDING_TERM,  term]);
    if (size  && !r.size)  writes.push([S16_COL_FINDING_SIZE,  size]);
    if (cause && !r.cause) writes.push([S16_COL_FINDING_CAUSE, cause]);
    const sec = [];
    (v[12] || "").toString().split(",").forEach(function(c) {
      c = c.trim().toUpperCase();
      if (c && organSet[c] && c !== r.organ && sec.indexOf(c) === -1) sec.push(c);
    });
    if (sec.length && !r.secondary) writes.push([S16_COL_SECONDARY_ORGANS, sec.join(", ")]);

    writes.forEach(function(w) { journal.sheet.getRange(r.row, w[0]).setValue(w[1]); });
    cells += writes.length;
    applied++;
    statusCell.setValue(writes.length ? "✅ הוחל — שורה " + r.row + " (" + writes.length + " תאים)" : "— אין תאים ריקים להשלמה");
  });
  Logger.log("[QA269] ✅ החלה — שורות: " + applied + ", תאים שנכתבו: " + cells + ", דולגו: " + skipped +
    ". עמודת Status בגליון " + QA269_REVIEW_SHEET + " מפרטת כל שורה.");
}

function qa269_resetProgress() {
  PropertiesService.getScriptProperties().deleteProperty(QA269_PROP_DONE);
  Logger.log("[QA269] ההתקדמות אופסה. גליון " + QA269_REVIEW_SHEET + " לא נמחק — למחוק ידנית כדי להתחיל מאפס.");
}

/**
 * [Task #271] פונקציה חד-פעמית — יוצרת את הגליון "פרופיל_מטופל" (אם עדיין לא קיים),
 * כותבת כותרות מ-SHEETS_MAP לשורה 4, מעצבת לפי התקן (רקע #1A3A5C, טקסט לבן מודגש,
 * שורות 1-3 לבנות, גבהי שורות 15/40/15/26), מקפיאה 4 שורות ומגדירה תבנית תאריך
 * לעמודת Updated_Date. אינה כותבת נתונים — ערכי ההדגמה מוזנים ידנית בשורה 5.
 * אינה תלויה ב-SpreadsheetApp.getUi(). הרצה חד-פעמית מהעורך; למחוק אחרי ההרצה (#238).
 */
function qa271_createProfileSheet() {
  const SHEET_NAME = "פרופיל_מטופל";
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const cols = SHEETS_MAP[SHEET_NAME];
  const cfg  = SHEET_CONFIG[SHEET_NAME];
  if (!cols || !cfg) { Logger.log("❌ אין הגדרה ב-SHEETS_MAP / SHEET_CONFIG עבור: " + SHEET_NAME); return; }

  let sheet = ss.getSheetByName(SHEET_NAME);
  if (sheet) {
    Logger.log("⚠️ גליון '" + SHEET_NAME + "' כבר קיים — לא נוצר מחדש, רק מעדכן כותרת/עיצוב.");
  } else {
    sheet = ss.insertSheet(SHEET_NAME);
    Logger.log("✅ גליון '" + SHEET_NAME + "' נוצר.");
  }

  const headerRow = cfg.HEADER_ROW;
  const dataRow   = cfg.FIRST_DATA_ROW;
  const totalCols = cols.length;
  const headers   = new Array(totalCols).fill("");
  cols.forEach(function(c) { headers[c.col - 1] = c.name || ""; });

  // כתיבת הכותרת לשורה 4
  sheet.getRange(headerRow, 1, 1, totalCols)
    .setValues([headers])
    .setBackground("#1A3A5C")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");

  // שורות 1-3 — רקע לבן
  sheet.getRange(1, 1, 3, totalCols)
    .setBackground("#FFFFFF")
    .setFontWeight("normal");

  // גבהי שורות תואמים לתקן
  sheet.setRowHeight(1, 15);
  sheet.setRowHeight(2, 40);
  sheet.setRowHeight(3, 15);
  sheet.setRowHeight(4, 26);

  // הקפאת 4 שורות
  sheet.setFrozenRows(cfg.FROZEN_ROWS);

  // תבנית תאריך לעמודת Updated_Date בשורת הנתונים
  const dateCol = cols.filter(function(c) { return c.name === "Updated_Date"; })[0];
  if (dateCol) sheet.getRange(dataRow, dateCol.col).setNumberFormat("dd/mm/yyyy");

  // רוחב עמודות אחיד
  sheet.setColumnWidths(1, totalCols, 130);

  Logger.log("✅ " + SHEET_NAME + " — " + totalCols + " עמודות (" + headers.join(" | ") +
    "), כותרת בשורה " + headerRow + ", " + cfg.FROZEN_ROWS + " שורות הוקפאו. שורת נתונים: " + dataRow);
}

// ══════════════════════════════════════════════════════════════════
// [Task #280] אימות שורות ממתינות ביומן_אירועים_רפואי — תוכנית זמנית
// Claude בדק כל שורה מול מסמך המקור; עמוס אישר את טבלת הסבב.
// כל פריט: File_ID + תחילת התקציר (זיהוי השורה — לא לפי מספר שורה),
// set = ערכים לכתיבה לפי מספר עמודה, ובסוף Validation_Status="מאומת".
// הגנות (פריט שנכשל באחת מהן — מדולג כולו, בלי כתיבה חלקית):
//   (1) רק עמודות מורשות: B סוג אירוע, C מערכת, E תקציר. H נכתב רק כ"מאומת".
//   (2) B — רק ערך שקיים בקטלוג קודי האירוע (מיפוי_קודים, Raw_Value).
//   (3) C — רק אחת מ-15 מערכות הגוף כפי שהן כתובות במיפוי_קודים (SYS00-SYS14).
//   (4) השורה אותרה פעם אחת בדיוק, ועדיין לא חולצה (Extraction_Status ריק).
//   (5) אחרי הכתיבה — קריאה חוזרת והשוואה לכל תא.
// לא נוגעת בשום גליון אחר ובשום עמודה אחרת.
// הרצה: קודם qa280_previewBatchN (בלי כתיבה), אחר כך qa280_applyBatchN.
// למחוק בסוף הפיתוח (#238).
// ══════════════════════════════════════════════════════════════════

const QA280_SHEET        = "יומן_אירועים_רפואי";
const QA280_COL_TYPE     = 2;   // B — Event_Type
const QA280_COL_SYSTEM   = 3;   // C — Medical_System
const QA280_COL_SUMMARY  = 5;   // E — Summary
const QA280_COL_VALID    = 8;   // H — Validation_Status
const QA280_COL_EXTRACT  = 9;   // I — Extraction_Status
const QA280_COL_FILE_ID  = 12;  // L — File_ID
const QA280_ALLOWED_COLS = [QA280_COL_TYPE, QA280_COL_SYSTEM, QA280_COL_SUMMARY];

const QA280_BATCH1 = [
  { rowHint: 16, fileId: "1AF7xmVZu5Wa8OVdgxh0B6iPnFKvQ2AlN", summaryStart: "FERRITIN: 15.1 ng/mL",
    set: { 3: "מערכת הדם וכלי הדם" } },
  { rowHint: 30, fileId: "1HtaF5FM2m1wzCS7Irc5K1UD85ORSSnaz", summaryStart: "IRON: 29 ug/dL",
    set: { 3: "מערכת הדם וכלי הדם" } },
  { rowHint: 31, fileId: "1VjdQPTUXJVW-e9MqdO1Pho7-HxTgWZA3", summaryStart: "CREATININE-U SAMPLE: 186.50 mg/dL",
    set: { 3: "מערכת השתן",
           5: "CREATININE-U SAMPLE: 186.50 mg/dL. MICROALBUMIN-U SAMP: 10.83 mg/L. MICROALBUMIN/CREAT: 5.81 mg/gr (טווח נורמה: 0-30)." } },
  { rowHint: 33, fileId: "1zFZR35ay4v2s6dEQNKbje0aFkgayCQq_", summaryStart: "HEMOGLOBIN A1C %: 6.2%",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 34, fileId: "1SMxR2hLch-qqmQ2nPSQnYmMkpRrp415h", summaryStart: "FERRITIN: 50.5 ng/mL",
    set: { 3: "מערכת הדם וכלי הדם" } }
];

function qa280_previewBatch1() { _qa280_runBatch("סבב 1", QA280_BATCH1, true);  }
function qa280_applyBatch1()   { _qa280_runBatch("סבב 1", QA280_BATCH1, false); }

function _qa280_runBatch(batchName, items, dryRun) {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(QA280_SHEET);
  if (!sheet) { Logger.log("[QA280] ❌ הגליון " + QA280_SHEET + " לא נמצא"); return; }

  // ערכים מותרים — נקראים מהקטלוג החי בכל הרצה
  const systemNames = {};
  const sysMap = _codeMap_buildLookup(CODE_MAP_TYPE_BODY_SYSTEM);
  Object.keys(sysMap).forEach(function(code) { systemNames[sysMap[code]] = code; });
  const eventTypes = _codeMap_buildLookup(CODE_MAP_TYPE_EVENT);
  if (Object.keys(systemNames).length !== 15) {
    Logger.log("[QA280] ❌ עצירה — נקראו " + Object.keys(systemNames).length + " מערכות גוף מהקטלוג (צפוי 15)");
    return;
  }

  const firstRow = SHEET_CONFIG[QA280_SHEET].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  if (lastRow < firstRow) { Logger.log("[QA280] ❌ אין שורות נתונים"); return; }
  const data = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, QA280_COL_FILE_ID).getValues();

  let done = 0, skipped = 0, cells = 0, verifyFail = 0;
  items.forEach(function(item) {
    const tag = "[QA280] " + batchName + " | שורה צפויה " + item.rowHint + " | ";

    // הגנות 1-3 — בדיקת הערכים לפני חיפוש השורה
    const problems = [];
    Object.keys(item.set).forEach(function(col) {
      const c = Number(col), val = item.set[col];
      if (QA280_ALLOWED_COLS.indexOf(c) === -1) problems.push("עמודה " + c + " אינה מורשית");
      else if (typeof val !== "string" || !val.trim()) problems.push("ערך ריק בעמודה " + c);
      else if (c === QA280_COL_SYSTEM && !systemNames[val]) problems.push("\"" + val + "\" אינה מערכת גוף בקטלוג");
      else if (c === QA280_COL_TYPE && !eventTypes[val]) problems.push("\"" + val + "\" אינו סוג אירוע בקטלוג");
    });
    if (problems.length) {
      Logger.log(tag + "❌ דילוג — " + problems.join("; "));
      skipped++;
      return;
    }

    // הגנה 4 — איתור השורה
    const matches = [];
    data.forEach(function(v, i) {
      const fid     = (v[QA280_COL_FILE_ID - 1] || "").toString().trim();
      const summary = (v[QA280_COL_SUMMARY - 1] || "").toString().trim();
      if (fid === item.fileId && summary.indexOf(item.summaryStart) === 0) matches.push({ row: firstRow + i, v: v });
    });
    if (matches.length !== 1) {
      Logger.log(tag + "❌ דילוג — נמצאו " + matches.length + " שורות תואמות (נדרשת אחת)");
      skipped++;
      return;
    }
    const m = matches[0];
    if ((m.v[QA280_COL_EXTRACT - 1] || "").toString().trim()) {
      Logger.log(tag + "❌ דילוג — שורה " + m.row + " כבר חולצה (Extraction_Status מלא)");
      skipped++;
      return;
    }

    const writes = [];
    Object.keys(item.set).forEach(function(col) {
      const c = Number(col);
      const oldVal = (m.v[c - 1] || "").toString();
      if (oldVal !== item.set[col]) writes.push({ col: c, oldVal: oldVal, newVal: item.set[col] });
    });
    if ((m.v[QA280_COL_VALID - 1] || "").toString().trim() !== "מאומת") {
      writes.push({ col: QA280_COL_VALID, oldVal: (m.v[QA280_COL_VALID - 1] || "").toString(), newVal: "מאומת" });
    }
    writes.forEach(function(w) {
      Logger.log(tag + "שורה " + m.row + " עמודה " + w.col + ": \"" + w.oldVal + "\" → \"" + w.newVal + "\"");
      if (!dryRun) sheet.getRange(m.row, w.col).setValue(w.newVal);
    });

    // הגנה 5 — קריאה חוזרת והשוואה
    if (!dryRun && writes.length) {
      SpreadsheetApp.flush();
      writes.forEach(function(w) {
        const back = (sheet.getRange(m.row, w.col).getValue() || "").toString();
        if (back !== w.newVal) {
          Logger.log(tag + "⚠️ אימות נכשל — שורה " + m.row + " עמודה " + w.col + ": נקרא \"" + back + "\"");
          verifyFail++;
        }
      });
    }
    cells += writes.length;
    done++;
  });
  Logger.log("[QA280] " + (dryRun ? "🔍 תצוגה מקדימה (לא נכתב דבר)" : "✅ הוחל") + " — " + batchName +
    ": שורות " + done + ", תאים " + cells + ", דולגו " + skipped +
    (dryRun ? "" : ", כשלי אימות " + verifyFail));
}

const QA280_BATCH2 = [
  { rowHint: 35, fileId: "1VJ9IMTzXoNiGE_v1AHj5lMyTKLThvVyQ", summaryStart: "HEMOGLOBIN A1C %: 5.9% (טווח",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 36, fileId: "1Wt2EqK9iFQv36nRWf4iy0BCTunZIwM1D", summaryStart: "HB: 14.0 gr/dL",
    set: { 3: "מערכת הדם וכלי הדם",
           5: "HB: 14.0 gr/dL (טווח נורמה: 14-18); HCT: 40.4% (טווח נורמה: 42-52); RBC: 4.85 *10^6/ul (טווח נורמה: 4.7-6.1); MCV: 83.3 FI (טווח נורמה: 80-94); MCH: 28.9 pg (טווח נורמה: 27-31); MCHC: 34.7 gr/dL (טווח נורמה: 33-37); RDW-CV: 13.7% (טווח נורמה: 11.5-14.5); RDW-SD: 41.7 Fl; WBC: 6.45 *10^3/ul (טווח נורמה: 4.8-10.8); NEUT.abs: 4.77 *10^3/ul (טווח נורמה: 1.9-8); LYMP.abs: 0.99 *10^3/ul (טווח נורמה: 0.9-5.2); MONO.abs: 0.45 *10^3/ul (טווח נורמה: 0.16-1); EOS.abs: 0.20 *10^3/ul (טווח נורמה: 0-0.8); BASO abs: 0.04 *10^3/ul (טווח נורמה: 0-0.2); NEUT%: 74.0%; LYM%: 15.3%; MONO%: 7.0%; EOS %: 3.1%; BASO %: 0.6%; NORMOBLAST.abs: 0.00 *10^3/ul; NORMOBLAST.%: 0%; PLT: 216 *10^3/ul (טווח נורמה: 130-400); MPV: 12.4 FI (טווח נורמה: 7.1-11.1); PCT: 0.2700%" } },
  { rowHint: 37, fileId: "1ey9nuQ1Au4FNgRnFHVZh1qSIHHT4CFam", summaryStart: "HEMOLYTIC: 0 mg/dL",
    set: { 3: "מערכת כללית",
           5: "HEMOLYTIC: 0 mg/dL, ICTERIC: 0 mg/dL, LIPEMIC: 0 mg/dL, GLUCOSE: 127 mg/dL (טווח נורמה: 70-100), UREA: 38.8 mg/dL (טווח נורמה: 17-43), CREATININE: 0.76 mg/dL (טווח נורמה: 0.67-1.17), URIC ACID: 6.0 mg/dL (טווח נורמה: 3.5-7.2), BILIRUBIN TOTAL: 0.49 mg/dL (טווח נורמה: 0.3-1.2), SODIUM: 143 mEq/L (טווח נורמה: 135-145), POTASSIUM: 4.0 mEq/L (טווח נורמה: 3.5-5.1), CALCIUM: 9.3 mg/dL (טווח נורמה: 8.5-10.5), ALK. PHOSPHATASE: 63 U/L (טווח נורמה: 30-120), GOT (AST): 21 U/L (טווח נורמה: 0-35), GPT (ALT): 18 U/L (טווח נורמה: 0-45), IRON: 46 ug/dL (טווח נורמה: 60-160), TRANSFERRIN: 263 mg/dL (טווח נורמה: 200-360), PROTEIN-TOTAL: 6.7 gr/dL (טווח נורמה: 6.6-8.3), ALBUMIN: 4.0 gr/dL (טווח נורמה: 3.5-5.2), GLOBULIN: 2.8 gr/dL, C-REACTIVE PROTEIN: 0.39 mg/dL (טווח נורמה: 0.02-0.5), CHOLESTEROL: 137 mg/dL (ערך רצוי: פחות מ-200), TRIGLYCERIDES: 56 mg/dL (ערך רצוי: פחות מ-150), CHOLESTEROL-HDL: 57 mg/dL (ערך רצוי: יותר מ-40), CHOLESTEROL-LDL calc: 70 mg% (ערך רצוי: פחות מ-100), NON-HDL_CHOLESTEROL: 81 mg/dL" } },
  { rowHint: 38, fileId: "1hjdPa_4j4ZvIvE6tlO2ePuKO3tkWGXkK", summaryStart: "VITAMIN B12: 521.0 pg/mL",
    set: { 3: "מערכת כללית" } },
  { rowHint: 39, fileId: "1WpTjWZlMbf6dG1_zSaC-8QaKH-7FrktG", summaryStart: "HEMOGLOBIN A1C %: 5.9%",
    set: { 3: "המערכת האנדוקרינית",
           5: "HEMOGLOBIN A1C %: 5.9% (טווח נורמה: 4-5.7%)" } },
  { rowHint: 54, fileId: "1cTZGJaAm56Cqu5ldtOmaHWLfOz9hbyKW", summaryStart: "GLUCOSE - U STRIP:",
    set: { 3: "מערכת השתן",
           5: "GLUCOSE - U STRIP: OVER, BILIRUBIN- U STRIP: Negative, KETONES- U STRIP: Negative, SPECIFIC GRAV-U STRI: 1.020, PROTEIN- U STRIP: 10 mg/dL, NITRITE- U STRIP: Negative, LEUCOCYTES - U STRIP: Negative, RBC calc. - U STRIP: Negative, UROBILINOGEN-U STRIP: Normal, PH- U STRIP: 7.5 (טווח נורמה: 4.5-7.8), ASCORBIC ACID-USTRIP: Negative, COLOR-SED: Light-Yellow, CLARITY-SED: Clear" } },
  { rowHint: 59, fileId: "1sulnp4NfBg8I_BmqDFCN1ROxlijH_Wku", summaryStart: "PT-INR: 0.95",
    set: { 3: "מערכת הדם וכלי הדם",
           5: "PT-INR: 0.95, PT-SEC: 11.30 Sec (טווח נורמה: 10-13.5), PT %: 108%, CONTROL PT: 11.9 Sec, FIBRINOGEN CALCU: 524 mg/dL (טווח נורמה: 200-500), APTT-sec: 28.3 Sec (טווח נורמה: 26-39), CONTROL PTT: 28.5 Sec." } }
];

function qa280_previewBatch2() { _qa280_runBatch("סבב 2", QA280_BATCH2, true);  }
function qa280_applyBatch2()   { _qa280_runBatch("סבב 2", QA280_BATCH2, false); }

const QA280_BATCH3 = [
  { rowHint: 232, fileId: "1-8qa71FoPl_kdIAHB2lEwb0F4TurwUcZ", summaryStart: "קצב סינוס עם ממוצע של 65 לדקה",
    set: { 3: "מערכת הדם וכלי הדם" } },
  { rowHint: 226, fileId: "1TbnTKvIpcVoM3L4QNfze6_f-BjLBGTIW", summaryStart: "הפניה לבדיקה פתולוגית של תירואיד שמאל",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 227, fileId: "1TbnTKvIpcVoM3L4QNfze6_f-BjLBGTIW", summaryStart: "התקבלה צנצנת מסומנת",
    set: { 3: "המערכת האנדוקרינית" } }
];

function qa280_previewBatch3() { _qa280_runBatch("סבב 3", QA280_BATCH3, true);  }
function qa280_applyBatch3()   { _qa280_runBatch("סבב 3", QA280_BATCH3, false); }

const QA280_BATCH4_FILE = "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f";
const QA280_BATCH4 = [
  { rowHint: 69, fileId: QA280_BATCH4_FILE, summaryStart: "מעקב ואיזון סכרת ולחץ דם",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 70, fileId: QA280_BATCH4_FILE, summaryStart: "להמשיך מעקב וטיפול אורולוג",
    set: { 3: "מערכת השתן" } },
  { rowHint: 76, fileId: QA280_BATCH4_FILE, summaryStart: "דיאטה דלת קלוריות",
    set: { 3: "מערכת כללית" } },
  { rowHint: 79, fileId: QA280_BATCH4_FILE, summaryStart: "לבצע הולטר ואקו לב",
    set: { 3: "מערכת הדם וכלי הדם" } },
  { rowHint: 102, fileId: QA280_BATCH4_FILE, summaryStart: "מעקב רופא עיניים שגרתי",
    set: { 3: "מערכות החישה" } },


  { rowHint: 127, fileId: QA280_BATCH4_FILE, summaryStart: "חשד לליקוי שמיעה באוזן ימין",
    set: { 3: "מערכות החישה" } },
  { rowHint: 130, fileId: QA280_BATCH4_FILE, summaryStart: "OSA-BI-PAP TREATMENT",
    set: { 2: "מחלת רקע",
           3: "מערכת כללית" } },
  { rowHint: 177, fileId: QA280_BATCH4_FILE, summaryStart: "HYPERCHOLESTEROLEMIA - TREATED",
    set: { 2: "מחלת רקע",
           3: "מערכת הדם וכלי הדם" } },
  { rowHint: 180, fileId: QA280_BATCH4_FILE, summaryStart: "מבחן מאמץ בשיטת ברוס",
    set: { 3: "מערכת הדם וכלי הדם",
           5: "מבחן מאמץ בשיטת ברוס: דופק במנוחה: 78, לחץ דם במנוחה: 125/75. שיא המאמץ: דופק: 143, לחץ דם: 180/65. המבחן נמשך 09.43 דקות והסתיים בקצב לב של 91% עקב הגעה לדופק מטרה, 11.5 METS. סוף התאוששות: דופק: 93, לחץ דם: 160/65. תלונות במאמץ: לא היו. א.ק.ג במנוחה: קצב סינוס, תקין, שינויים לא ספציפיים בSTT. שינויים ב-ST-T: לא נצפו. תגובה של לחץ דם במאמץ: תקינה. הפרעות קצב: נצפו APB'S, Couplet, Triplet. סבירות נמוכה לקיום איסכמיה במאמץ." } },
  { rowHint: 221, fileId: QA280_BATCH4_FILE, summaryStart: "בדיקה שגרתית עין שמאל",
    set: { 3: "מערכות החישה",
           5: "בדיקת רופא עיניים שגרתית: ראייה — עין ימין SGL 6/6, עין שמאל SGL 6/9 (PH 6/9). לחץ תוך עיני — ימין 14, שמאל 15. עדשה — ימין NS+, שמאל PSC עדין בחלק תחתון ו-NS. קרקעית תקינה בשתי העיניים (דיסקה, מקולה, רשתית צמודה, כלי דם). אישון מורחב תרופתית. סיכום בדיקה: תקינה. ללא סימני DR בשתי העיניים." } },
  { rowHint: 225, fileId: QA280_BATCH4_FILE, summaryStart: "בדיקה רקטלית: ערמונית לא תקינה",
    set: { 3: "מערכת הרבייה" } },
  { rowHint: 240, fileId: QA280_BATCH4_FILE, summaryStart: "תפקודי ריאה: תקינה",
    set: { 3: "מערכת הנשימה" } },
  { rowHint: 260, fileId: QA280_BATCH4_FILE, summaryStart: "DISOTHIAZIDE P.O 25 mg",
    set: { 3: "מערכת כללית",
           5: "DISOTHIAZIDE P.O 25 mg 1 X 1 ביום, GLUCOMIN caplets 850 mg P.O 850 mg 1 X 2 ביום, MICROPIRIN E.C. caplets 75mg P.O 75 mg 1 X 1 ביום, OMNIC cap 0.4 mg 1 X 1 ביום, T.NEXIUM 40MG X1D, S\\C OZEMPIC 1.5 X1WEEK, T.DUPLEX 5/160MG X1D, T.DUPLEX 10\\160MG X1D, T.STATOR 10MG X1D, T.FORXIGA 10MG X1D, T.BETMIGA 50MG X1D" } }
];

function qa280_previewBatch4() { _qa280_runBatch("סבב 4", QA280_BATCH4, true);  }
function qa280_applyBatch4()   { _qa280_runBatch("סבב 4", QA280_BATCH4, false); }

const QA280_BATCH5_FILE = "1hXhqjB1dDjtC1DlJXWKdmS_4jd1UlV59";
const QA280_BATCH5 = [
  { rowHint: 155, fileId: QA280_BATCH5_FILE, summaryStart: "DIABETES MELLITUS",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 156, fileId: QA280_BATCH5_FILE, summaryStart: "HYPERTENSION ESSENTIAL",
    set: { 3: "מערכת הדם וכלי הדם" } },
  { rowHint: 157, fileId: QA280_BATCH5_FILE, summaryStart: "HYPERCHOLESTEROLEMIA",
    set: { 3: "מערכת הדם וכלי הדם" } },
  { rowHint: 158, fileId: QA280_BATCH5_FILE, summaryStart: "FATTY LIVER",
    set: { 3: "מערכת העיכול" } },
  { rowHint: 163, fileId: QA280_BATCH5_FILE, summaryStart: "BMI >30",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 167, fileId: QA280_BATCH5_FILE, summaryStart: "PROSTATIC HYPERPLASIA",
    set: { 3: "מערכת הרבייה" } },
  { rowHint: 168, fileId: QA280_BATCH5_FILE, summaryStart: "RENAL CELL CARCINOMA",
    set: { 3: "מערכת השתן" } },
  { rowHint: 172, fileId: QA280_BATCH5_FILE, summaryStart: "FOLLICULAR AND PAPILLARY CARCINOMA",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 174, fileId: QA280_BATCH5_FILE, summaryStart: "רגישות ל-SIMVASTATIN",
    set: { 3: "מערכת כללית" } },
  { rowHint: 263, fileId: QA280_BATCH5_FILE, summaryStart: "DOXAZOSIN MESYLATE CPL 2MG",
    set: { 3: "מערכת כללית",
           5: "DOXAZOSIN MESYLATE CPL 2MG (1 טבליות ביום), SENSOR LIBRE 2 FREESTYLE (2 יחידות בחודש), FREESTYLE PEN NEEDLE 31GX6MM (1 יחידות ביום), INS NOVORAPID FLEX PEN 5X3ML 100IU/1ML (12 יחידות ביום), INSULIN GLARGINE INJ 100UNIT/1 100UNIT/1ML (12 יחידות ביום), CABOMETYX## TAB 40MG (1 טבליות ביום), CABOMETYX ##TAB 60MG (1 טבליות ביום), LEVOTHYROXINE SODIUM TAB 50MCG (1 טבליות ביום), OZEMPIC 1MG 3ML PR.PEN (1 מיליגרם בשבוע), DISOTHIAZIDE 25MG TAB (1 טבליות ביום), BETMIGA PR 50MG TAB (1 טבליות ביום), OMNIC OCAS 0.4MG TAB (1 טבליות ביום), AMLODIPINE-VALSARTAN 5/160 MG (2 טבליות ביום), IRON COMFORT (ALTM.) STICK PWD (1 שקית אבקה ביום), METFORMIN HCL TAB 850MG (2 טבליות ביום), ESOMEPRAZOLE TAB 40MG (1 טבליות ביום), STRIP FREESTYLE FREEDOM LITE B (2 יחידות ביום), AMLODIPINE-VALSARTAN 10/160 MG (1 טבליות ביום), FORXIGA 10MG TAB (1 טבליות ביום), ROSUVASTATIN TAB 10MG (1 טבליות ביום), LANCET 28G (1 יחידות ביום), MICROPIRIN 100MG TAB (1 טבליות ביום)." } }
];

function qa280_previewBatch5() { _qa280_runBatch("סבב 5", QA280_BATCH5, true);  }
function qa280_applyBatch5()   { _qa280_runBatch("סבב 5", QA280_BATCH5, false); }


const QA280_BATCH6_LUNG  = "1jG88uNOUyhoY7gb7HdQCuRpYtHT9HnEN";
const QA280_BATCH6_ASSUTA = "1OFvNBFGlrNMmb52gFU4e51ddApaup1SN";
const QA280_BATCH6 = [
  { rowHint: 19, fileId: QA280_BATCH6_LUNG, summaryStart: "eGFR 103.52",
    set: { 3: "מערכת השתן" } },
  { rowHint: 111, fileId: QA280_BATCH6_LUNG, summaryStart: "הפניה לביצוע ספירומטריה פשוטה",
    set: { 3: "מערכת הנשימה" } },
  { rowHint: 112, fileId: QA280_BATCH6_LUNG, summaryStart: "הומלץ על טיפול ב-BIPAP",
    set: { 3: "מערכת הנשימה" } },
  { rowHint: 237, fileId: QA280_BATCH6_LUNG, summaryStart: "איפיון MIXED 7805",
    set: { 3: "מערכת הנשימה" } },
  { rowHint: 239, fileId: QA280_BATCH6_LUNG, summaryStart: "נינוח נשימתית",
    set: { 3: "מערכת הנשימה" } },
  { rowHint: 71, fileId: QA280_BATCH6_ASSUTA, summaryStart: "ביצוע בדיקת דם לתפקודי בלוטת התריס",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 94, fileId: QA280_BATCH6_ASSUTA, summaryStart: "משככי כאבים:",
    set: { 3: "מערכת כללית" } },
  { rowHint: 147, fileId: QA280_BATCH6_ASSUTA, summaryStart: "קשר נוקשה 2 ס\"מ",
    set: { 3: "המערכת האנדוקרינית" } },
  { rowHint: 209, fileId: QA280_BATCH6_ASSUTA, summaryStart: "ללא סיבוכים, ללא צרידות",
    set: { 3: "המערכת האנדוקרינית" } }
];

function qa280_previewBatch6() { _qa280_runBatch("סבב 6", QA280_BATCH6, true);  }
function qa280_applyBatch6()   { _qa280_runBatch("סבב 6", QA280_BATCH6, false); }

// [Task #280] סבב 6ב — הוספת עובדה משורה 222 (שתימחק) לשורה 221 של אותו ביקור,
// לפני המחיקה. שורה 222 הפכה את צדי העיניים — רק משפט הרקע נלקח ממנה (נבדק מול עמוד 7 במקור).
const QA280_BATCH6B = [
  { rowHint: 221, fileId: QA280_BATCH4_FILE, summaryStart: "בדיקת רופא עיניים שגרתית",
    set: { 5: "בדיקת רופא עיניים שגרתית: רקע — נותח בשנת 2007 להסרת משקפיים בשיטת MONOVISION; ללא תלונות עיניות. ראייה — עין ימין SGL 6/6, עין שמאל SGL 6/9 (PH 6/9). לחץ תוך עיני — ימין 14, שמאל 15. עדשה — ימין NS+, שמאל PSC עדין בחלק תחתון ו-NS. קרקעית תקינה בשתי העיניים (דיסקה, מקולה, רשתית צמודה, כלי דם). אישון מורחב תרופתית. סיכום בדיקה: תקינה. ללא סימני DR בשתי העיניים." } }
];

function qa280_previewBatch6B() { _qa280_runBatch("סבב 6ב", QA280_BATCH6B, true);  }
function qa280_applyBatch6B()   { _qa280_runBatch("סבב 6ב", QA280_BATCH6B, false); }

// ══════════════════════════════════════════════════════════════════
// [Task #280] מחיקת שורות מיותרות ביומן_אירועים_רפואי — תוכנית זמנית
// הרשימה: "רשימת מחיקות לסוף" ב-claude/QA280_verification_log.md (64 שורות; 244 ו-245 הוצאו מהרשימה — מידע שאינו קיים במקום אחר).
// כל פריט: [מספר שורה, File_ID, תחילת התקציר].
// הגנות — אם אחת נכשלת, לא נמחקת שום שורה ולא נכתב שום תא:
//   (1) בכל שורה ברשימה: File_ID זהה, התקציר מתחיל בטקסט הצפוי,
//       והשורה לא מאומתת ולא חולצה (H ו-I ריקות).
//   (2) כל הפניית כפילות (J/K) בשורה שנשארת — בפורמט "כפול מאושר — שורה X".
// הפניות J/K בשורות שנשארות: מעודכנות למספר השורה החדש; אם השורה המקורית
// נמחקת — J ו-K מנוקות.
// סדר הביצוע: קודם תיקוני J/K (לפי המספרים הישנים), אחר כך מחיקה מלמטה למעלה,
// ובסוף קריאה חוזרת: השוואת כל השורות שנשארו (File_ID + תקציר) ושל J/K.
// לא נוגעת בשום גליון אחר ובשום עמודה אחרת.
// הרצה: קודם qa280_previewDelete (בלי כתיבה), אחר כך qa280_applyDelete.
// למחוק בסוף הפיתוח (#238).
// ══════════════════════════════════════════════════════════════════

const QA280_COL_DUP_FLAG = 10;  // J — Duplicate_Flag
const QA280_COL_DUP_REF  = 11;  // K — Duplicate_Target_Ref
const QA280_DUP_PREFIX   = "כפול מאושר — שורה ";

const QA280_DELETE_ROWS = [
  [42, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "COMPLETE BLOOD COUNT"],
  [43, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "GLUCOSE-U STRIP: OVE"],
  [44, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "GLUCOSE: 144 (70-100"],
  [45, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "PSA: 5.330. בוצע במכ"],
  [46, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "HIV Ag/ab combo: שלי"],
  [47, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "OCCULT BLOOD STOOL:"],
  [48, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "WBC 7.82 (תקין), RBC"],
  [49, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "GLUCOSE-U STRIP OVER"],
  [50, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "GLUCOSE 144 (לא תקין"],
  [51, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "PSA 5.330 (לא תקין)."],
  [52, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "HIV Ag/ab combo שליל"],
  [53, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "OCCULT BLOOD STOOL ש"],
  [55, "1LCC-nr4cmo6vyuuHzXMro0ats-lBIOkL", "GLUCOSE - U STRIP: N"],
  [62, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "יעוץ א.א.ג עקב ירידה"],
  [63, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "יעוץ א.א.ג עקב ירידה"],
  [64, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "להמשיך מעקב וטיפול א"],
  [65, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "להמשיך מעקב וטיפול א"],
  [72, "1zFZR35ay4v2s6dEQNKbje0aFkgayCQq_", "בדיקות המוגדרות מידע"],
  [75, "1-422Gce42j0L2neZGPPwbb-5L2RS9Qsg", "הנך מתבקש להעביר עות"],
  [77, "1HtaF5FM2m1wzCS7Irc5K1UD85ORSSnaz", "בדיקת TRANSFERRIN מב"],
  [78, "1Wt2EqK9iFQv36nRWf4iy0BCTunZIwM1D", "בדיקות המוגדרות מידע"],
  [82, "1ey9nuQ1Au4FNgRnFHVZh1qSIHHT4CFam", "ALK. PHOSPHATASE: ער"],
  [83, "1hjdPa_4j4ZvIvE6tlO2ePuKO3tkWGXkK", "אין צורך בבדיקת רמת"],
  [93, "1OFvNBFGlrNMmb52gFU4e51ddApaup1SN", "במידה ונלקחה ביופסיה"],
  [103, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "מעקב רופא עיניים שגר"],
  [104, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "מעקב רופא עיניים שגר"],
  [105, "1TbnTKvIpcVoM3L4QNfze6_f-BjLBGTIW", "קריאת המידע הרפואי ל"],
  [106, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "לבצע הולטר ואקו לב ל"],
  [107, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "לבצע הולטר ואקו לב ל"],
  [114, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "דיאטה דלת קלוריות, ס"],
  [115, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "מעקב ואיזון סכרת ולח"],
  [116, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "הנך מתבקש להעביר עות"],
  [117, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "דיאטה דלת קלוריות, ס"],
  [118, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "מעקב ואיזון סכרת ולח"],
  [121, "1hXmYMAKTsV7SRKTs2xJxvrSWvux1u5hq", "ככל האפשר, להימנע מח"],
  [122, "1hXmYMAKTsV7SRKTs2xJxvrSWvux1u5hq", "תוקף החלטה: 6 חודשים"],
  [125, "1icG7kRjZCG7J6MOjOfgLcUdyENt0xKLw", "נבדק/ה על ידי דר' פי"],
  [126, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "סיכום בדיקת סקר תקופ"],
  [128, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "אוזן ימין: חשד לליקו"],
  [129, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "אוזן ימין: חשד לליקו"],
  [140, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "NIDDM - NON INSULIN"],
  [143, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "BPH - BENIGN HYPERTR"],
  [144, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "ANEMIA (2859)"],
  [175, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "מבחן מאמץ: לא תקין"],
  [176, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "HYPERTENSION (4019)"],
  [178, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "APBS, COUPLER, TRIPL"],
  [179, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "א.ק.ג במנוחה: קצב סי"],
  [196, "1yBQX0f9zACgbA_0gvnth_uvVS1RZwD9f", "OBESITY (2780), Gast"],
  [222, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "בן 64, ברקע יל\"ד סכר"],
  [223, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "בן 64, ברקע יל\"ד סכר"],
  [233, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "בשיטת ברוס. הנבדק נו"],
  [234, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "בשיטת ברוס, הנבדק נו"],
  [241, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "בדיקת סקר תקופתית. ת"],
  [243, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "אב: מחלת לב, סכרת, י"],
  [246, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "משקל: 111 קג. גובה:"],
  [247, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "OBESITY, S\\P SLEEVE"],
  [248, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "בדיקת סקר תקופתית. ת"],
  [249, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "HYPERTENSION, NIDDM-"],
  [251, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "נשימה: OSA-BI-PAP TR"],
  [252, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "א.ק.ג במנוחה: קצב סי"],
  [253, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "OBESITY, S\\P SLEEVE"],
  [255, "1hXmYMAKTsV7SRKTs2xJxvrSWvux1u5hq", "כשיר לעבודתו הרגילה."],
  [275, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "DISOTHIAZIDE P.O 25"],
  [276, "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw", "DISOTHIAZIDE P.O 25"]
];

function qa280_previewDelete() { _qa280_runDelete(true);  }
function qa280_applyDelete()   { _qa280_runDelete(false); }

function _qa280_runDelete(dryRun) {
  const tag   = "[QA280-DEL] ";
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(QA280_SHEET);
  if (!sheet) { Logger.log(tag + "❌ הגליון " + QA280_SHEET + " לא נמצא"); return; }

  const firstRow = SHEET_CONFIG[QA280_SHEET].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  if (lastRow < firstRow) { Logger.log(tag + "❌ אין שורות נתונים"); return; }
  const data = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, QA280_COL_FILE_ID).getValues();
  const cell = function(v, col) { return (v[col - 1] === null || v[col - 1] === undefined) ? "" : v[col - 1].toString().trim(); };

  // הגנה 1 — בדיקת כל שורה ברשימת המחיקה
  const problems = [];
  const delSet   = {};
  QA280_DELETE_ROWS.forEach(function(item) {
    const row = item[0], fid = item[1], start = item[2];
    if (delSet[row]) { problems.push("שורה " + row + " מופיעה ברשימה פעמיים"); return; }
    delSet[row] = true;
    const v = data[row - firstRow];
    if (!v) { problems.push("שורה " + row + " מחוץ לטווח הנתונים"); return; }
    if (cell(v, QA280_COL_FILE_ID) !== fid) {
      problems.push("שורה " + row + ": File_ID בגליון \"" + cell(v, QA280_COL_FILE_ID) + "\" ולא \"" + fid + "\"");
    } else if (cell(v, QA280_COL_SUMMARY).indexOf(start) !== 0) {
      problems.push("שורה " + row + ": התקציר אינו מתחיל ב-\"" + start + "\"");
    } else if (cell(v, QA280_COL_VALID) || cell(v, QA280_COL_EXTRACT)) {
      problems.push("שורה " + row + ": השורה מאומתת או חולצה — לא נמחקת");
    }
  });

  const delRows = Object.keys(delSet).map(Number).sort(function(a, b) { return a - b; });
  const newRowOf = function(oldRow) {
    let shift = 0;
    for (let i = 0; i < delRows.length && delRows[i] < oldRow; i++) shift++;
    return oldRow - shift;
  };

  // הגנה 2 — הפניות J/K בשורות שנשארות
  const refFixes = [];
  data.forEach(function(v, i) {
    const row = firstRow + i;
    if (delSet[row]) return;
    const kText = cell(v, QA280_COL_DUP_REF);
    const jText = cell(v, QA280_COL_DUP_FLAG);
    if (!kText && !jText) return;
    const k = Number(kText);
    if (!kText || isNaN(k) || k < firstRow) { problems.push("שורה " + row + ": ערך לא תקין בעמודה K (\"" + kText + "\")"); return; }
    if (jText !== QA280_DUP_PREFIX + k) { problems.push("שורה " + row + ": עמודה J בפורמט לא צפוי (\"" + jText + "\")"); return; }
    if (delSet[k]) {
      refFixes.push({ row: row, oldJ: jText, oldK: k, newJ: "", newK: "" });
    } else if (newRowOf(k) !== k) {
      refFixes.push({ row: row, oldJ: jText, oldK: k, newJ: QA280_DUP_PREFIX + newRowOf(k), newK: newRowOf(k) });
    }
  });

  if (problems.length) {
    problems.forEach(function(p) { Logger.log(tag + "❌ " + p); });
    Logger.log(tag + "❌ עצירה — נמצאו " + problems.length + " בעיות. לא נמחקה שום שורה ולא נכתב שום תא.");
    return;
  }

  // מצב צפוי אחרי ההרצה — לאימות
  const expected = [];
  data.forEach(function(v, i) {
    if (!delSet[firstRow + i]) expected.push(cell(v, QA280_COL_FILE_ID) + "|" + cell(v, QA280_COL_SUMMARY));
  });

  Logger.log(tag + "שורות למחיקה (" + delRows.length + "): " + delRows.join(", "));
  refFixes.forEach(function(f) {
    Logger.log(tag + "הפניה — שורה " + f.row + " (אחרי המחיקה: " + newRowOf(f.row) + "): \"" + f.oldJ + "\" → " +
      (f.newJ ? "\"" + f.newJ + "\"" : "ניקוי J ו-K (השורה המקורית נמחקת)"));
  });
  Logger.log(tag + "צפוי: " + data.length + " שורות נתונים → " + expected.length + ", הפניות לתיקון " + refFixes.length);

  if (dryRun) {
    Logger.log(tag + "🔍 תצוגה מקדימה (לא נכתב דבר) — שורות למחיקה " + delRows.length + ", הפניות לתיקון " + refFixes.length);
    return;
  }

  // שלב 1 — תיקוני J/K לפי המספרים הישנים
  refFixes.forEach(function(f) {
    sheet.getRange(f.row, QA280_COL_DUP_FLAG, 1, 2).setValues([[f.newJ, f.newK]]);
  });
  SpreadsheetApp.flush();

  // שלב 2 — מחיקה מלמטה למעלה, בקבוצות של שורות רצופות
  const desc = delRows.slice().reverse();
  let idx = 0;
  while (idx < desc.length) {
    const end = desc[idx];
    let start = end;
    while (idx + 1 < desc.length && desc[idx + 1] === start - 1) { start--; idx++; }
    sheet.deleteRows(start, end - start + 1);
    idx++;
  }
  SpreadsheetApp.flush();

  // שלב 3 — קריאה חוזרת והשוואה
  let verifyFail = 0;
  const newLast = sheet.getLastRow();
  const after = sheet.getRange(firstRow, 1, newLast - firstRow + 1, QA280_COL_FILE_ID).getValues();
  if (after.length !== expected.length) {
    Logger.log(tag + "⚠️ אימות נכשל — נקראו " + after.length + " שורות נתונים, צפוי " + expected.length);
    verifyFail++;
  }
  for (let i = 0; i < Math.min(after.length, expected.length); i++) {
    const key = cell(after[i], QA280_COL_FILE_ID) + "|" + cell(after[i], QA280_COL_SUMMARY);
    if (key !== expected[i]) {
      Logger.log(tag + "⚠️ אימות נכשל — שורה " + (firstRow + i) + " אינה השורה הצפויה");
      verifyFail++;
      if (verifyFail > 10) break;
    }
  }
  refFixes.forEach(function(f) {
    const v = after[newRowOf(f.row) - firstRow];
    if (!v || cell(v, QA280_COL_DUP_FLAG) !== f.newJ || cell(v, QA280_COL_DUP_REF) !== String(f.newK)) {
      Logger.log(tag + "⚠️ אימות נכשל — הפניה בשורה " + newRowOf(f.row));
      verifyFail++;
    }
  });
  Logger.log(tag + "✅ הוחל — נמחקו " + delRows.length + " שורות, תוקנו " + refFixes.length +
    " הפניות, נשארו " + after.length + " שורות נתונים, כשלי אימות " + verifyFail);
}

// ══════════════════════════════════════════════════════════════════
// [Task #280] אישור שורות המעבדה של 12 התדפיסים שחולצו 01/12/2026 — תוכנית זמנית
// במקום אימות ידני של 83 שורות בחלון S16. לכל שורה קוראת ל-s15_labApprove —
// אותה פונקציה שחלון האימות קורא לה בלחיצה על "אישור" (כולל עדכון הקטלוג).
// תיקונים שאושרו ע"י עמוס (01/12/2026 16:24): 6 קודי LOINC שגויים שהעשרה הציעה,
// ומערכת כללית (SYS00) למדדי איכות הדגימה. כל שאר הערכים — כפי שההעשרה כתבה.
// הגנות: רק שורות ב-12 הקבצים ובסטטוס "הוצע"; קוד שגוי מוחלף רק אם הוא בדיוק
// הקוד הצפוי; קוד חדש לקטלוג — רק אם יש לו שם ותיאור ברשימה; ערכים מספריים
// תקינים. בעיה אחת — עצירה בלי שום כתיבה. עצירה אחרי 4 דקות — הרצה חוזרת ממשיכה.
// הרצה: קודם qa280_previewLabApprove (בלי כתיבה), אחר כך qa280_applyLabApprove.
// למחוק בסוף הפיתוח (#238).
// ══════════════════════════════════════════════════════════════════

const QA280_LAB_FILES = [
  "1AF7xmVZu5Wa8OVdgxh0B6iPnFKvQ2AlN", "1HtaF5FM2m1wzCS7Irc5K1UD85ORSSnaz",
  "1SMxR2hLch-qqmQ2nPSQnYmMkpRrp415h", "1VJ9IMTzXoNiGE_v1AHj5lMyTKLThvVyQ",
  "1VjdQPTUXJVW-e9MqdO1Pho7-HxTgWZA3", "1WpTjWZlMbf6dG1_zSaC-8QaKH-7FrktG",
  "1Wt2EqK9iFQv36nRWf4iy0BCTunZIwM1D", "1cTZGJaAm56Cqu5ldtOmaHWLfOz9hbyKW",
  "1ey9nuQ1Au4FNgRnFHVZh1qSIHHT4CFam", "1hjdPa_4j4ZvIvE6tlO2ePuKO3tkWGXkK",
  "1sulnp4NfBg8I_BmqDFCN1ROxlijH_Wku", "1zFZR35ay4v2s6dEQNKbje0aFkgayCQq_"
];
const QA280_LAB_MAX_ROWS = 83;

// שם בדיקה → [הקוד שההעשרה הציעה, הקוד הנכון]
const QA280_LAB_FIX_CODE = {
  "TRANSFERRIN":          ["3048-6",  "3034-6"],
  "MICROALBUMIN-U SAMP":  ["14958-3", "14957-5"],
  "ASCORBIC ACID-USTRIP": ["14955-9", "5768-7"],
  "COLOR-SED":            ["30313-1", "5778-6"],
  "CLARITY-SED":          ["30312-3", "32167-9"],
  "PT %":                 ["5903-0",  "5894-1"]
};

// שם בדיקה → מערכת גוף (מדדי איכות דגימה — לא איבר)
const QA280_LAB_FIX_SYSTEM = {
  "HEMOLYTIC": "SYS00",
  "ICTERIC":   "SYS00",
  "LIPEMIC":   "SYS00"
};

// קודים חדשים לקטלוג: קוד → [שם רכיב, תיאור]
const QA280_LAB_NEW_CODES = {
  "2276-4":  ["Ferritin", "פריטין — מאגרי ברזל"],
  "2498-4":  ["Iron", "ברזל בדם"],
  "3034-6":  ["Transferrin", "טרנספרין — חלבון נשא ברזל"],
  "2161-8":  ["Creatinine Urine", "קריאטינין בשתן"],
  "14957-5": ["Microalbumin Urine", "מיקרואלבומין בשתן"],
  "14959-1": ["Microalbumin/Creatinine Urine", "יחס מיקרואלבומין לקריאטינין בשתן"],
  "1988-5":  ["C Reactive Protein", "חלבון מגיב C — סמן דלקת"],
  "43396-1": ["Cholesterol non-HDL", "כולסטרול שאינו HDL"],
  "2132-9":  ["Vitamin B12", "ויטמין B12"],
  "5768-7":  ["Ascorbate Urinalysis", "ויטמין C בשתן (מקלון)"],
  "5778-6":  ["Color of Urine", "צבע השתן"],
  "32167-9": ["Clarity of Urine", "צלילות השתן"],
  "6301-6":  ["INR", "יחס קרישה מנורמל"],
  "5902-2":  ["Prothrombin Time", "זמן פרותרומבין (שניות)"],
  "5894-1":  ["Prothrombin Time actual/normal", "זמן פרותרומבין באחוזים"],
  "3255-7":  ["Fibrinogen", "פיברינוגן"],
  "14979-9": ["aPTT", "זמן טרומבופלסטין חלקי משופעל"]
};

function qa280_previewLabApprove() { _qa280_runLabApprove(true);  }
function qa280_applyLabApprove()   { _qa280_runLabApprove(false); }

function _qa280_runLabApprove(dryRun) {
  const tag     = "[QA280-LAB] ";
  const started = Date.now();
  const C       = S15_LAB_COLS;
  const ss      = SpreadsheetApp.getActiveSpreadsheet();
  const sheet   = ss.getSheetByName(S15_LAB_SHEET);
  if (!sheet) { Logger.log(tag + "❌ הגליון " + S15_LAB_SHEET + " לא נמצא"); return; }

  const firstRow = SHEET_CONFIG[S15_LAB_SHEET].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  if (lastRow < firstRow) { Logger.log(tag + "❌ אין שורות נתונים"); return; }
  const data = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, C.enrich).getValues();
  const cell = function(v, col) { return (v[col - 1] === null || v[col - 1] === undefined) ? "" : v[col - 1].toString().trim(); };

  const catalog = _s15_readCatalog(ss, _s15_getDomain(S15_LAB_SHEET));
  const inCatalog = {};
  catalog.forEach(function(e) { inCatalog[e.code] = true; });

  const problems = [];
  const items    = [];
  const newCodes = {};
  let codeFixes = 0, systemFixes = 0;

  data.forEach(function(v, i) {
    const row = firstRow + i;
    if (QA280_LAB_FILES.indexOf(cell(v, C.fileId)) === -1) return;
    if (cell(v, C.enrich) !== S15_STATUS_SUGGESTED) return;

    const name = cell(v, C.name);
    let code   = cell(v, C.code);
    let system = cell(v, C.system);
    const panel = cell(v, C.panel);

    const fixCode = QA280_LAB_FIX_CODE[name];
    if (fixCode) {
      if (code !== fixCode[0]) { problems.push("שורה " + row + " (" + name + "): קוד בגליון \"" + code + "\" ולא \"" + fixCode[0] + "\" הצפוי"); return; }
      code = fixCode[1];
      codeFixes++;
    }
    if (QA280_LAB_FIX_SYSTEM[name]) {
      if (system !== QA280_LAB_FIX_SYSTEM[name]) systemFixes++;
      system = QA280_LAB_FIX_SYSTEM[name];
    }
    if (!panel) { problems.push("שורה " + row + " (" + name + "): פאנל ריק"); return; }
    if (!system) { problems.push("שורה " + row + " (" + name + "): מערכת גוף ריקה"); return; }

    const names = QA280_LAB_NEW_CODES[code];
    if (code && !inCatalog[code]) {
      if (!names) { problems.push("שורה " + row + " (" + name + "): קוד חדש " + code + " בלי שם ותיאור ברשימה"); return; }
      newCodes[code] = true;
    }

    const vv = {
      code: code,
      componentName: names ? names[0] : "",
      description:   names ? names[1] : "",
      medicalSystem: system,
      panel:         panel,
      valueNum:      v[C.valueNum - 1],
      unit:          cell(v, C.unit),
      refLow:        v[C.refLow - 1],
      refHigh:       v[C.refHigh - 1]
    };
    if (_s15_labParseNumber(vv.valueNum) === null || _s15_labParseNumber(vv.refLow) === null || _s15_labParseNumber(vv.refHigh) === null) {
      problems.push("שורה " + row + " (" + name + "): ערך מספרי או גבול לא תקין");
      return;
    }
    items.push({ row: row, name: name, v: vv, fixed: !!fixCode || !!QA280_LAB_FIX_SYSTEM[name] });
  });

  if (items.length === 0 && problems.length === 0) { Logger.log(tag + "✅ אין שורות ממתינות — הכול כבר אושר"); return; }
  if (items.length + problems.length > QA280_LAB_MAX_ROWS) {
    problems.push("נמצאו " + (items.length + problems.length) + " שורות ממתינות — יותר מ-" + QA280_LAB_MAX_ROWS + " הצפויות");
  }
  if (problems.length) {
    problems.forEach(function(p) { Logger.log(tag + "❌ " + p); });
    Logger.log(tag + "❌ עצירה — נמצאו " + problems.length + " בעיות. לא אושרה שום שורה.");
    return;
  }

  items.forEach(function(it) {
    if (it.fixed) {
      Logger.log(tag + "תיקון — שורה " + it.row + " (" + it.name + "): קוד " + (it.v.code || "ללא") + " | מערכת " + it.v.medicalSystem);
    }
  });
  Logger.log(tag + "קודים חדשים לקטלוג (" + Object.keys(newCodes).length + "): " + Object.keys(newCodes).join(", "));

  if (dryRun) {
    Logger.log(tag + "🔍 תצוגה מקדימה (לא נכתב דבר) — שורות לאישור " + items.length +
      ", תיקוני קוד " + codeFixes + ", תיקוני מערכת " + systemFixes + ", קודים חדשים לקטלוג " + Object.keys(newCodes).length);
    return;
  }

  let ok = 0, failed = 0, verifyFail = 0, stopped = false;
  for (let i = 0; i < items.length; i++) {
    if (Date.now() - started > 4 * 60 * 1000) { stopped = true; break; }
    const it  = items[i];
    const res = s15_labApprove(it.row, it.v);
    if (!res || !res.success) {
      failed++;
      Logger.log(tag + "⚠️ שורה " + it.row + " (" + it.name + "): " + (res ? res.msg : "אין תשובה"));
      continue;
    }
    ok++;
    const back = sheet.getRange(it.row, C.system, 1, C.enrich - C.system + 1).getDisplayValues()[0];
    if (back[C.code - C.system] !== it.v.code || back[C.panel - C.system] !== it.v.panel ||
        back[C.enrich - C.system] !== S15_STATUS_VERIFIED || !back[0]) {
      verifyFail++;
      Logger.log(tag + "⚠️ אימות נכשל — שורה " + it.row + " (" + it.name + "): " + back.join(" | "));
    }
  }
  Logger.log(tag + (stopped ? "⏸ נעצר אחרי 4 דקות — להריץ שוב את qa280_applyLabApprove להמשך. " : "✅ הוחל — ") +
    "אושרו " + ok + " מתוך " + items.length + ", נכשלו " + failed + ", כשלי אימות " + verifyFail);
}

// ══════════════════════════════════════════════════════════════════
// [Task #293 שלב 5] פיילוט שער 5 — חילוץ לקבוצת "דוח בדיקה"
// (הדמיה / בדיקה תפקודית / פתולוגיה). תוכנית זמנית — קריאה בלבד:
// קריאת Gemini אחת לכל מסמך → פריטים לפי פרקי IPS, רשימות, ציטוט מקור
// לכל פריט, שדות פרשנות (שכבה 3) כפי שנכתבו במסמך, בלי קודים.
// הפלט נכתב ליומן הביצוע בלבד, עם מיפוי לקטגוריית_ניתוב הקיימת והשוואה
// לשורות הקיימות ביומן_אירועים_רפואי (אותו File_ID). לא כותבת לשום גליון.
// שימוש: הרץ מהעורך את task293_pilotExtractTestReportNoUI → יומן ביצוע.
// גרסה 2 (04/12/2026): מדידות — פריט נפרד רק לחריגה/התייחסות + פריט מסכם
// לכל מבנה; שדות טווח_תקין וסימון_חריגה; פרק מדדים_חיוניים; בלי כפילות
// בין פרקים; שכבה 3 בלי הסקה; מספרים ומידות בסדר המקורי.
// גרסה 3 (04/12/2026): פריט לכל אבחנה/נגע; פרטים מתוך פסקת האבחנה כממצאים;
// שדה סיבת_הבדיקה (+ בעיות_עבר כשהיא אבחנה/ממצא קודם); קצב לב בממצאים.
// ══════════════════════════════════════════════════════════════════

// שורות בגליון ניהול_מיילים: 12 = פתולוגיה, 19 = אקו לב, 68 = MRI ערמונית
const QA293_PILOT_ROWS = [12, 19, 68];

// פרק IPS → קטגוריית_ניתוב וסוג_אירוע ביומן הקיים (סוג ריק = שם הבדיקה)
const QA293_CHAPTER_MAP = {
  "תוצאות_אבחון": { routing: "מצב רפואי",          eventType: "" },
  "בעיות":         { routing: "מצב רפואי",          eventType: "" },
  "פעולות":        { routing: "ניתוח/פעולה רפואית", eventType: "" },
  "תוכנית_טיפול":  { routing: "הנחיה",              eventType: "הנחיה רפואית" },
  "בעיות_עבר":     { routing: "מצב רפואי",          eventType: "מחלת רקע" },
  "אביזרים":       { routing: "מצב רפואי",          eventType: "מכשור ושתלים" },
  "תרופות":        { routing: "מרשם תרופה",         eventType: "" },
  "מדדים_חיוניים": { routing: "מצב רפואי",          eventType: "מדדים חיוניים" }
};

const QA293_EMPTY_CHAPTER = "לא נמצא במסמך";

function task293_pilotExtractTestReportNoUI() {
  const tag   = "[QA293-PILOT] ";
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const mail  = ss.getSheetByName("ניהול_מיילים");
  const jrnl  = ss.getSheetByName("יומן_אירועים_רפואי");
  if (!mail || !jrnl) { Logger.log(tag + "❌ גליון ניהול_מיילים או יומן_אירועים_רפואי לא נמצא"); return; }

  // שורות היומן הקיימות — לפי כותרות שורה 4, נתונים משורה 5
  const jHeaders = jrnl.getRange(4, 1, 1, jrnl.getLastColumn()).getValues()[0];
  const jCol = function(name) { return jHeaders.indexOf(name); };
  const jIdx = { date: jCol("Event_Date"), type: jCol("Event_Type"), summary: jCol("Summary"),
                 routing: jCol("Routing_Category"), fileId: jCol("File_ID") };
  if (jIdx.fileId < 0 || jIdx.summary < 0 || jIdx.routing < 0) {
    Logger.log(tag + "❌ עמודות File_ID / Summary / Routing_Category לא נמצאו בשורה 4 של היומן");
    return;
  }
  const jLast = jrnl.getLastRow();
  const jData = jLast >= 5 ? jrnl.getRange(5, 1, jLast - 4, jHeaders.length).getDisplayValues() : [];

  let done = 0, failed = 0;
  QA293_PILOT_ROWS.forEach(function(row, n) {
    if (n > 0) Utilities.sleep(1500);
    const fileId  = (mail.getRange(row, 1).getValue()  || "").toString().trim();
    const title   = (mail.getRange(row, 9).getValue()  || "").toString().trim();
    const issuer  = (mail.getRange(row, 10).getValue() || "").toString().trim();
    const dateRaw = mail.getRange(row, 11).getValue();
    const docDate = dateRaw instanceof Date
      ? Utilities.formatDate(dateRaw, Session.getScriptTimeZone(), "dd/MM/yyyy")
      : (dateRaw || "").toString().trim();

    Logger.log(tag + "══════ שורה " + row + " | " + title + " | " + issuer + " | " + docDate + " | " + fileId);
    if (!fileId) { failed++; Logger.log(tag + "❌ אין File_ID בעמודה A"); return; }

    const part = _s09_fetchOriginalPart(fileId);
    if (!part) { failed++; Logger.log(tag + "❌ המסמך המקורי לא נקרא (פורמט/גודל/גישה) — הפיילוט דורש מסמך מקורי"); return; }

    const result = _qa293_callGemini(part, title, issuer, docDate);
    if (!result.json) { failed++; Logger.log(tag + "❌ Gemini נכשל — " + result.error); return; }
    done++;

    const out = result.json;
    const doc = out.doc || {};
    Logger.log(tag + "פרטי מסמך: תאריך " + (doc["תאריך_הבדיקה"] || "") + " | מנפיק " + (doc["מנפיק"] || "") +
      " | סוג " + (doc["סוג_בדיקה"] || "") + " | שם " + (doc["שם_הבדיקה"] || "") +
      " | סיבה: " + (doc["סיבת_הבדיקה"] || ""));

    // פריטים לפי פרק + מיפוי לקטגוריית_ניתוב
    const chapters = out["פרקים"] || {};
    let newCount = 0;
    Object.keys(QA293_CHAPTER_MAP).forEach(function(ch) {
      const items = chapters[ch];
      const map   = QA293_CHAPTER_MAP[ch];
      if (!Array.isArray(items) || items.length === 0) {
        Logger.log(tag + "— " + ch + ": " + QA293_EMPTY_CHAPTER);
        return;
      }
      Logger.log(tag + "— " + ch + " (" + items.length + ") → " + map.routing);
      items.forEach(function(it, i) {
        newCount++;
        const quote = (it["ציטוט"] || "").toString();
        Logger.log(tag + "   " + (i + 1) + ". [" + (it["תאריך"] || "") + "] " + (it["תיאור"] || "") +
          " | איבר: " + (it["איבר"] || "") +
          ((it["ערך"] || it["יחידה"]) ? " | ערך: " + (it["ערך"] || "") + " " + (it["יחידה"] || "") : "") +
          (it["טווח_תקין"] ? " | טווח: " + it["טווח_תקין"] : "") +
          (it["סימון_חריגה"] ? " | חריגה: " + it["סימון_חריגה"] : "") +
          " | חומרה: " + (it["חומרה"] || "") + " | ודאות: " + (it["ודאות"] || "") +
          " | מצב: " + (it["מצב_אבחנה"] || "") +
          " | סוג_אירוע: " + (map.eventType || doc["שם_הבדיקה"] || "") +
          " | ציטוט: \"" + quote.substring(0, 250) + "\"");
      });
    });

    // השוואה לשורות הקיימות ביומן (אותו File_ID)
    const existing = jData.filter(function(r) { return (r[jIdx.fileId] || "").toString().trim() === fileId; });
    Logger.log(tag + "השוואה: חדש " + newCount + " פריטים | קיים ביומן " + existing.length + " שורות");
    existing.forEach(function(r, i) {
      Logger.log(tag + "   קיים " + (i + 1) + ". [" + r[jIdx.date] + "] " + r[jIdx.type] + " | " +
        r[jIdx.routing] + " | " + (r[jIdx.summary] || "").toString().substring(0, 250));
    });
  });

  Logger.log(tag + "✅ הסתיים — הצליחו " + done + " מתוך " + QA293_PILOT_ROWS.length + ", נכשלו " + failed +
    " | לא נכתב דבר לגליונות");
}

function _qa293_callGemini(originalPart, title, issuer, docDate) {
  try {
    const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
    const url    = "https://generativelanguage.googleapis.com/v1beta/models/" +
                   S09_GEMINI_MODEL + ":generateContent?key=" + apiKey;

    const itemSchema = '{ "תאריך": "", "תיאור": "", "איבר": "", "ערך": "", "יחידה": "", "טווח_תקין": "", ' +
                       '"סימון_חריגה": "", "ציטוט": "", "חומרה": "", "ודאות": "", "מצב_אבחנה": "" }';
    const schemaBlock = `{
  "doc": { "תאריך_הבדיקה": "", "מנפיק": "", "סוג_בדיקה": "", "שם_הבדיקה": "", "סיבת_הבדיקה": "" },
  "פרקים": {
    "תוצאות_אבחון": [ ${itemSchema} ],
    "בעיות": [ ... ],
    "פעולות": [ ... ],
    "תוכנית_טיפול": [ ... ],
    "בעיות_עבר": [ ... ],
    "אביזרים": [ ... ],
    "תרופות": [ ... ],
    "מדדים_חיוניים": [ ... ]
  }
}`;

    const rulesBlock = `כללים:
- המסמך הוא דוח בדיקה: הדמיה (MRI, CT, אולטרסאונד, רנטגן, אקו), בדיקה תפקודית (הולטר, שמיעה, תפקודי ריאות וכדומה) או פתולוגיה.
  סוג_בדיקה חייב להיות אחד מהערכים בדיוק: "הדמיה" | "בדיקה תפקודית" | "פתולוגיה"
- כל פרק הוא רשימה. כל ממצא, אבחנה, פעולה או המלצה נבדלים — פריט נפרד. אל תאחד ממצאים של מבנים שונים לפריט אחד
  (מדידות מספריות — לפי כלל המדידות שלהלן)
- פרק שאין לו מידע במסמך — כתוב בו את המחרוזת "לא נמצא במסמך" במקום רשימה. לעולם אל תמציא פריט כדי למלא פרק
- תוצאות_אבחון: הממצאים שהבדיקה מתארת, לפי מבנה/איבר (כולל ממצא תקין שנכתב במפורש, למשל "תפקוד חדר שמאל תקין")
- מדידות (מספרים עם יחידות): אל תיצור פריט לכל מדידה. לכל מבנה או איבר שנבדק (למשל חדר שמאל, עלייה שמאלית,
  מסתמים, אבי העורקים, אונה) — פריט מסכם אחד שמתאר את הממצא שלו כפי שנכתב. מדידה מקבלת פריט נפרד משלה רק אם:
  (1) הערך מחוץ לטווח התקין שמופיע לידה במסמך, או (2) המסמך מסמן אותה כחריגה (H, L, *, "מוגבר", "מוגדל" וכדומה),
  או (3) הרופא התייחס אליה במילים בממצאים או בסיכום. כל שאר המדידות — לא נחלצות
- טווח_תקין: הטווח שמופיע במסמך ליד הערך, בדיוק כפי שנכתב (למשל "96 g-200 g"). אם אין — השאר ריק
- סימון_חריגה: "גבוה" אם הערך מעל הטווח, "נמוך" אם מתחתיו, או הסימון שנכתב במסמך. אם הערך בטווח או אין טווח — השאר ריק
- מדדים_חיוניים: גובה, משקל, BMI, BSA, דופק, לחץ דם, חום, סטורציה — פריט לכל מדד, עם ערך ויחידה. מדד חיוני אינו נכנס לתוצאות_אבחון
- קצב לב (למשל "Sinus bradycardia", "פרפור פרוזדורים") ותוצאות ניטור קצב — פריט ב"תוצאות_אבחון", לא ב"מדדים_חיוניים"
  (מספר הדופק עצמו — ב"מדדים_חיוניים")
- בעיות: האבחנה, המסקנה או הסיכום של הבדיקה (למשל "אבחנה סופית", "סיכום", "התרשמות", "Diagnosis", "Impression", "Conclusion")
- פריט לכל אבחנה: כל אבחנה, גידול, נגע או ממצא מדורג נפרד — פריט נפרד ב"בעיות", גם כשכולם כתובים באותו משפט
  (למשל שני גידולים שונים באותה אונה = 2 פריטים; "PIRADS 3 ו-PIRADS 4" = 2 פריטים). מותר שכמה פריטים באותו פרק יחלקו את אותו ציטוט
- בלי כפילות בין פרקים: אבחנה שנכנסה ל"בעיות" לא תופיע שוב ב"תוצאות_אבחון". הציטוט של כל פריט הוא הקטע הקצר ביותר
  שמכיל את הפריט עצמו (למשל "Surgical margins are free." ולא כל פסקת האבחנה)
- פרטים בתוך פסקת האבחנה שאינם אבחנה בעצמם (שוליים כירורגיים, התפשטות מחוץ לאיבר, פלישה לכלי דם או לקופסית, בלוטות לימפה,
  גודל) — כל פרט כזה הוא פריט נפרד ב"תוצאות_אבחון", גם כשהוא כתוב בתוך פסקת האבחנה
- סיבת_הבדיקה (בפרטי המסמך): סיבת ההפניה או ההתוויה הקלינית כפי שנכתבה במסמך (למשל תחת "התוויה קלינית", "סיבת ההפניה",
  "אבחנה ופרטים קליניים", "Clinical information"). אם לא נכתבה — השאר ריק. אם הסיבה היא אבחנה או ממצא קודם של המטופל
  (למשל עלית PSA, גידול חשוד) — הוסף אותה גם כפריט ב"בעיות_עבר", עם הציטוט
- פעולות: פעולה שבוצעה במטופל ומתוארת בדוח (למשל ניתוח שממנו נלקחה הדגימה, ביופסיה, הזרקת חומר ניגוד). הבדיקה עצמה אינה פעולה
- תוכנית_טיפול: המלצה או הוראה שנכתבה למטופל הזה (מעקב, בדיקה נוספת, הפניה). הסבר כללי על מה "מומלץ לרוב" אינו המלצה למטופל
- בעיות_עבר: מחלות ואבחנות רקע שמוזכרות במידע הקליני או בהפניה
- אביזרים: מכשיר או שתל בגוף המטופל שמוזכר בדוח
- תרופות: תרופה שהמטופל נוטל ושמוזכרת בדוח
- ציטוט: העתק מדויק של הקטע מהמסמך שממנו נלקח הפריט — מילה במילה, באותה שפה ובאותו כתיב, עד 200 תווים. אל תתרגם, אל תנסח מחדש ואל תקצר באמצע מילה
- תיאור: תיאור קצר של הפריט בעברית, נאמן למסמך. מונחים מקצועיים ומספרים — כפי שנכתבו
- איבר: האיבר או האזור כפי שנכתב במסמך (למשל "אונה שמאלית של בלוטת התריס", "חדר שמאל"). אם לא צוין — השאר ריק
- ערך ויחידה: רק לממצא כמותי (מדידה), בדיוק כפי שנכתבו. אחרת — השאר ריק
- מספרים, מידות וטווחים — העתק בדיוק בסדר שבו הם כתובים במסמך, משמאל לימין, גם כשהם בתוך משפט בעברית.
  לעולם אל תהפוך את הסדר (למשל "4x3.5x2" נשאר "4x3.5x2" ולא "2x3.5x4"; "96 g-200 g" נשאר כך). כלל זה חל גם על הציטוט
- חומרה: רק מילת חומרה שהמסמך אומר במפורש על המחלה/האבחנה עצמה (למשל "קל", "בינוני", "קשה", "דרגה 1"). תיאור של תאים,
  רקמה או מבנה (למשל "moderate nuclear size variability") אינו חומרה — השאר ריק
- ודאות: רק מילה מפורשת כמו "חשד ל", "ייתכן", "סביר", "מאובחן". אם לא נכתבה — השאר ריק
- מצב_אבחנה: רק מילה מפורשת כמו "חדש", "ידוע", "יציב", "החמרה", "שיפור", "בהפוגה". "ללא ממצא" או "תקין" אינם מצב — השאר ריק
- חומרה, ודאות ומצב_אבחנה — לעולם אל תסיק ואל תתרגם מילה אחרת לערך בשדות אלה
- תאריך: תאריך מפורש של הפריט אם צוין במסמך; אחרת תאריך הבדיקה. פורמט DD/MM/YYYY עם קו נטוי בלבד
- חלץ רק מידע על המטופל עצמו. אל תחלץ הסבר כללי או ספרותי, נוסח משפטי קבוע (למשל "קריאת המידע ללא ליווי רופא עלולה..."), חתימות, פרטי מעבדה או פרטי הנהלה
- אל תכלול קודים (ICD, LOINC, SNOMED וכדומה) בשום שדה, אלא אם הם חלק מציטוט
- אל תמציא מידע שאינו במסמך`;

    const prompt = `אתה מומחה לניתוח דוחות בדיקה רפואיים.
קרא את המסמך המצורף וחלץ ממנו פריטים לפי פרקי תקציר המטופל הבינלאומי (IPS).

פרטי המסמך (מהסיווג):
- כותרת: ${title}
- מנפיק: ${issuer}
- תאריך: ${docDate}

תוכן המסמך: מצורף כקובץ המקורי.

החזר JSON בלבד (ללא טקסט נוסף) במבנה הבא. "[ ... ]" = רשימה של פריטים במבנה זהה לפריט הראשון:
${schemaBlock}

${rulesBlock}`;

    const payload = {
      contents: [{ parts: [originalPart, { text: prompt }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 32768, thinkingConfig: { thinkingBudget: 0 },
                          responseMimeType: "application/json" }
    };

    const response = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    const code = response.getResponseCode();
    const body = response.getContentText();
    if (code !== 200) return { json: null, error: "HTTP_" + code + " | " + body.substring(0, 500) };

    const json      = JSON.parse(body);
    const candidate = json.candidates && json.candidates[0];
    if (!candidate) return { json: null, error: "NO_CANDIDATE" };
    if (candidate.finishReason && candidate.finishReason !== "STOP") {
      return { json: null, error: "FINISH_" + candidate.finishReason };
    }
    const text = candidate.content && candidate.content.parts &&
                 candidate.content.parts[0] && candidate.content.parts[0].text;
    if (!text) return { json: null, error: "NO_TEXT_PART" };

    const usage = json.usageMetadata || {};
    Logger.log("[QA293-PILOT] טוקנים: קלט " + (usage.promptTokenCount || "?") +
      " | פלט " + (usage.candidatesTokenCount || "?"));

    let raw = text.replace(/```json/g, "").replace(/```/g, "").trim();
    try {
      return { json: JSON.parse(raw), error: "" };
    } catch (e) {
      // רשת ביטחון: גרשיים של קיצור עברי (ס"מ, מ"מ, ד"ר) שלא סומנו — מירכאה בין שתי
      // אותיות עבריות מסומנת כחלק מהטקסט (\"). מירכאה שכבר מסומנת אינה משתנה.
      let fixes = 0;
      const repaired = raw.replace(/([\u0590-\u05FF])"(?=[\u0590-\u05FF])/g, function(m, ch) { fixes++; return ch + '\\"'; });
      const candidates = [repaired];
      const a = repaired.indexOf("{");
      const b = repaired.lastIndexOf("}");
      if (a !== -1 && b > a) candidates.push(repaired.substring(a, b + 1));
      let lastErr = e;
      for (let i = 0; i < candidates.length; i++) {
        try {
          const parsed = JSON.parse(candidates[i]);
          Logger.log("[QA293-PILOT] ⚠️ הפלט תוקן לפני קריאה — גרשיים שסומנו: " + fixes);
          return { json: parsed, error: "" };
        } catch (e2) { lastErr = e2; }
      }
      // כשל סופי — הודעת השגיאה + 200 תווים סביב מקום השבירה
      const posMatch = String(lastErr.message).match(/position (\d+)/);
      const pos      = posMatch ? Number(posMatch[1]) : 0;
      return { json: null, error: "JSON_PARSE | " + lastErr.message + " | גרשיים שסומנו: " + fixes +
        " | סביב השבירה: " + repaired.substring(Math.max(0, pos - 100), pos + 100) };
    }
  } catch (e) {
    return { json: null, error: "EXCEPTION | " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #296] תוכנית זמנית — הקמת הגליון פרופיל_מטופלים_מטפלים
// בונה גליון חדש לפי ההגדרות ב-COLUMN_MAP.gs (SHEETS_MAP + SHEET_CONFIG), מעצב לפי
// התקן (כמו qa271_createProfileSheet), מעתיק את נתוני המטופל מהגליון הישן פרופיל_מטופל
// לשורה "מטופל / P001", מוסיף שורת נמען לבדיקה (האימייל שלך) ויוצר רשימות נפתחות.
// הגנות: הגליון הישן נקרא בלבד ולא משתנה; אם הגליון החדש כבר קיים ויש בו נתונים — עצירה בלי כתיבה;
// אחרי הכתיבה — קריאה חוזרת והשוואה לכל תא שנכתב.
// בחירה מרובה בעמודות Specialties (H) ו-Body_Systems (I) — ידנית בגליון (אין לה פקודה בקוד).
// הרצה: קודם qa296_previewPeopleSheet (בלי כתיבה), אחר כך qa296_createPeopleSheet.
// אייקונים ותוויות — אחר כך: setupSheetStructure("פרופיל_מטופלים_מטפלים") ב-ViewEngine.gs.
// למחוק בסוף הפיתוח (#238).
// ══════════════════════════════════════════════════════════════════

const QA296_OLD_SHEET = "פרופיל_מטופל";
const QA296_NEW_SHEET = "פרופיל_מטופלים_מטפלים";
const QA296_MAX_ROW   = 200;   // טווח הרשימות הנפתחות: שורות 5-200

// בניית התוכנית — משותף לתצוגה המקדימה ולביצוע. לא כותב.
function _qa296_buildPlan() {
  const ss   = SpreadsheetApp.getActiveSpreadsheet();
  const cols = SHEETS_MAP[QA296_NEW_SHEET];
  const cfg  = SHEET_CONFIG[QA296_NEW_SHEET];
  if (!cols || !cfg) throw new Error("אין הגדרה ב-SHEETS_MAP / SHEET_CONFIG עבור: " + QA296_NEW_SHEET);

  const headers = new Array(cols.length).fill("");
  cols.forEach(function(c) { headers[c.col - 1] = c.name; });
  const colOf = {};
  headers.forEach(function(h, i) { colOf[h] = i; });

  // נתוני המטופל מהגליון הישן (קריאה בלבד) — לפי שמות הכותרות בשורה 4
  const old = ss.getSheetByName(QA296_OLD_SHEET);
  let oldRow = {};
  if (old && old.getLastRow() >= 5) {
    const oh = old.getRange(4, 1, 1, old.getLastColumn()).getValues()[0];
    const ov = old.getRange(5, 1, 1, old.getLastColumn()).getValues()[0];
    oh.forEach(function(h, i) { if (h) oldRow[h] = ov[i]; });
  }

  const today = new Date();
  const patient = new Array(headers.length).fill("");
  patient[colOf.Person_Type]  = "מטופל";
  patient[colOf.Person_ID]    = "P001";
  patient[colOf.Sex]          = oldRow.Patient_Sex || "";
  patient[colOf.Birth_Year]   = oldRow.Birth_Year || "";
  patient[colOf.Active]       = "כן";
  patient[colOf.Data_Source]  = oldRow.Data_Source || "";
  patient[colOf.Updated_Date] = oldRow.Updated_Date || "";
  patient[colOf.Notes]        = "הועבר מהגליון פרופיל_מטופל (Task #296)";

  const tester = new Array(headers.length).fill("");
  tester[colOf.Person_Type]  = "מטפל";
  tester[colOf.Person_ID]    = "P002";
  tester[colOf.Full_Name]    = "נמען בדיקה";
  // האימייל של בעל הגליון — דרך הרשאת הדרייב הקיימת (Session.getActiveUser דורש הרשאה שאין בפרויקט)
  tester[colOf.Email]        = DriveApp.getFileById(ss.getId()).getOwner().getEmail();
  tester[colOf.Specialties]  = "אורולוגיה";
  tester[colOf.Body_Systems] = "מערכת השתן";
  tester[colOf.Institution]  = "בדיקה פנימית";
  tester[colOf.Active]       = "כן";
  tester[colOf.Data_Source]  = "הדגמה";
  tester[colOf.Updated_Date] = today;
  tester[colOf.Notes]        = "שורת בדיקה לשליחה לעצמי — למחוק אחרי הבדיקה (Task #296)";

  // 15 מערכות הגוף — קודים בני 5 תווים SYS00-SYS14 בבלוק האיברים (עמודות A-B) במיפוי_קודים
  const codeSheet = ss.getSheetByName("מיפוי_קודים");
  const systems = [];
  if (codeSheet && codeSheet.getLastRow() >= 5) {
    codeSheet.getRange(5, 1, codeSheet.getLastRow() - 4, 2).getValues().forEach(function(r) {
      const code = (r[0] || "").toString().trim();
      if (/^SYS\d\d$/.test(code) && r[1]) systems.push(r[1].toString().trim());
    });
  }

  return { ss: ss, cfg: cfg, headers: headers, colOf: colOf, rows: [patient, tester],
           oldFound: !!old, oldRow: oldRow, systems: systems, codeSheet: codeSheet };
}

function qa296_previewPeopleSheet() {
  const tag = "[QA296-PREVIEW] ";
  try {
    const p = _qa296_buildPlan();
    const existing = p.ss.getSheetByName(QA296_NEW_SHEET);
    Logger.log(tag + "גליון חדש: " + QA296_NEW_SHEET + (existing ? " — ⚠️ כבר קיים (שורות: " + existing.getLastRow() + ")" : " — לא קיים, ייווצר"));
    Logger.log(tag + "גליון ישן: " + QA296_OLD_SHEET + (p.oldFound ? " — נמצא (קריאה בלבד)" : " — ⚠️ לא נמצא"));
    Logger.log(tag + "נתונים מהגליון הישן: " + JSON.stringify(p.oldRow));
    Logger.log(tag + "כותרות (" + p.headers.length + "): " + p.headers.join(" | "));
    p.rows.forEach(function(r, i) {
      Logger.log(tag + "שורה " + (5 + i) + ": " + p.headers.map(function(h, k) {
        return r[k] === "" ? null : h + "=" + (r[k] instanceof Date ? Utilities.formatDate(r[k], "Asia/Jerusalem", "dd/MM/yyyy") : r[k]);
      }).filter(function(x) { return x; }).join(" | "));
    });
    Logger.log(tag + "רשימות נפתחות: A סוג רשומה | D מין | H התמחויות (מיפוי_קודים K5:K24) | I מערכות גוף (" +
      p.systems.length + "): " + p.systems.join(", ") + " | L סוג קשר | M פעיל");
    Logger.log(tag + "✅ תצוגה מקדימה בלבד — לא נכתב דבר");
  } catch (e) {
    Logger.log(tag + "❌ " + e.message);
  }
}

function qa296_createPeopleSheet() {
  const tag = "[QA296] ";
  try {
    const p   = _qa296_buildPlan();
    const ss  = p.ss;
    const cfg = p.cfg;
    const n   = p.headers.length;

    let sheet = ss.getSheetByName(QA296_NEW_SHEET);
    if (sheet && sheet.getLastRow() >= cfg.FIRST_DATA_ROW) {
      Logger.log(tag + "⛔ הגליון " + QA296_NEW_SHEET + " כבר קיים ויש בו נתונים — לא נכתב דבר");
      return;
    }
    if (!sheet) {
      sheet = ss.insertSheet(QA296_NEW_SHEET);
      Logger.log(tag + "✅ הגליון נוצר: " + QA296_NEW_SHEET);
    }

    // כותרות ועיצוב לפי התקן
    sheet.getRange(cfg.HEADER_ROW, 1, 1, n).setValues([p.headers])
      .setBackground("#1A3A5C").setFontColor("#FFFFFF").setFontWeight("bold");
    sheet.getRange(1, 1, 3, n).setBackground("#FFFFFF").setFontWeight("normal");
    sheet.setRowHeight(1, 15);
    sheet.setRowHeight(2, 40);
    sheet.setRowHeight(3, 15);
    sheet.setRowHeight(4, 26);
    sheet.setFrozenRows(cfg.FROZEN_ROWS);
    sheet.setFrozenColumns(cfg.FROZEN_COLS);
    sheet.setColumnWidths(1, n, 130);
    sheet.setColumnWidth(p.colOf.Specialties + 1, 200);
    sheet.setColumnWidth(p.colOf.Body_Systems + 1, 200);
    sheet.setColumnWidth(p.colOf.Notes + 1, 260);

    // תבניות: נייד כטקסט, שנת לידה כמספר, תאריך עדכון
    const dataRows = QA296_MAX_ROW - cfg.FIRST_DATA_ROW + 1;
    sheet.getRange(cfg.FIRST_DATA_ROW, p.colOf.Mobile + 1, dataRows, 1).setNumberFormat("@");
    sheet.getRange(cfg.FIRST_DATA_ROW, p.colOf.Birth_Year + 1, dataRows, 1).setNumberFormat("0");
    sheet.getRange(cfg.FIRST_DATA_ROW, p.colOf.Updated_Date + 1, dataRows, 1).setNumberFormat("dd/mm/yyyy");

    // נתונים: מטופל + נמען בדיקה
    sheet.getRange(cfg.FIRST_DATA_ROW, 1, p.rows.length, n).setValues(p.rows);

    // רשימות נפתחות
    function listRule(values, strict) {
      return SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(!strict).build();
    }
    function setRule(colIdx, rule) {
      sheet.getRange(cfg.FIRST_DATA_ROW, colIdx + 1, dataRows, 1).setDataValidation(rule);
    }
    setRule(p.colOf.Person_Type,  listRule(["מטופל", "מטפל", "בן משפחה"], true));
    setRule(p.colOf.Sex,          listRule(["M", "F"], true));
    setRule(p.colOf.Relationship, listRule(["הורה", "בן זוג", "ילד", "אפוטרופוס", "אחר"], true));
    setRule(p.colOf.Active,       listRule(["כן", "לא"], true));
    if (p.codeSheet) {
      setRule(p.colOf.Specialties, SpreadsheetApp.newDataValidation()
        .requireValueInRange(p.codeSheet.getRange("K5:K24"), true).setAllowInvalid(true).build());
    }
    if (p.systems.length) setRule(p.colOf.Body_Systems, listRule(p.systems, false));

    // קריאה חוזרת והשוואה
    SpreadsheetApp.flush();
    const back  = sheet.getRange(cfg.FIRST_DATA_ROW, 1, p.rows.length, n).getValues();
    const hBack = sheet.getRange(cfg.HEADER_ROW, 1, 1, n).getValues()[0];
    let fails = 0;
    hBack.forEach(function(v, k) { if (v !== p.headers[k]) { fails++; Logger.log(tag + "❌ כותרת " + (k + 1) + ": " + v); } });
    p.rows.forEach(function(r, i) {
      r.forEach(function(v, k) {
        const got = back[i][k];
        const same = (v instanceof Date || got instanceof Date)
          ? (v === "" ? got === "" : (got instanceof Date && v instanceof Date && got.toDateString() === v.toDateString()))
          : String(got) === String(v);
        if (!same) { fails++; Logger.log(tag + "❌ שורה " + (cfg.FIRST_DATA_ROW + i) + " עמודה " + p.headers[k] + ": צפוי '" + v + "' בפועל '" + got + "'"); }
      });
    });
    Logger.log(tag + (fails ? "⚠️ כשלי אימות: " + fails : "✅ אומת: " + n + " כותרות ו-" + p.rows.length + " שורות — זהים"));
    Logger.log(tag + "מערכות גוף ברשימה: " + p.systems.length + " | הגליון הישן לא שונה");
    Logger.log(tag + "הבא: setupSheetStructure(\"" + QA296_NEW_SHEET + "\") להצבת האייקונים, ובחירה מרובה ידנית בעמודות H ו-I");
  } catch (e) {
    Logger.log(tag + "❌ שגיאה: " + e.message);
  }
}

// [Task #296] הצבת האייקונים והתוויות בגליון החדש — עטיפה להרצה מהעורך (setupSheetStructure מקבלת שם גליון).
// אינה כותבת נתונים — שורות 1-3 בלבד (אייקונים, תוויות, הקפאה). למחוק בסוף הפיתוח (#238).
function qa296_setupPeopleSheetIcons() {
  setupSheetStructure(QA296_NEW_SHEET);
}

// [Task #296] תיקון הרשימות הנפתחות בעמודות Specialties (H) ו-Body_Systems (I) — אחרי שעריכה ידנית
// השאירה בהן פריט אחד בלבד. גוגל אינה מאפשרת להפעיל "בחירה מרובה" מקוד (אין לכך פקודה) —
// לכן התוכנית מעתיקה את הכלל הקיים (copy) ומחליפה רק את רשימת הערכים, בניסיון לשמור על
// הבחירה המרובה שהופעלה ידנית. ערך שאינו ברשימה — מותר עם אזהרה (הזנה בפסיק תמיד אפשרית).
// לא נוגעת בנתונים ובשום עמודה אחרת. למחוק בסוף הפיתוח (#238).
function qa296_repairDropdowns() {
  const tag = "[QA296-DV] ";
  try {
    const p     = _qa296_buildPlan();
    const sheet = p.ss.getSheetByName(QA296_NEW_SHEET);
    if (!sheet) { Logger.log(tag + "❌ הגליון לא נמצא: " + QA296_NEW_SHEET); return; }
    const first = p.cfg.FIRST_DATA_ROW;
    const rows  = QA296_MAX_ROW - first + 1;

    const specialties = p.codeSheet.getRange("K5:K24").getValues()
      .map(function(r) { return (r[0] || "").toString().trim(); })
      .filter(function(v) { return v; });

    [
      { name: "Specialties",  values: specialties },
      { name: "Body_Systems", values: p.systems }
    ].forEach(function(t) {
      const range    = sheet.getRange(first, p.colOf[t.name] + 1, rows, 1);
      const existing = range.getDataValidation();
      const builder  = existing ? existing.copy() : SpreadsheetApp.newDataValidation();
      range.setDataValidation(builder.requireValueInList(t.values, true).setAllowInvalid(true).build());
      Logger.log(tag + "✅ " + t.name + " (" + range.getA1Notation() + "): " + t.values.length + " ערכים" +
        (existing ? " — הכלל הקיים הועתק" : " — כלל חדש"));
    });

    // אימות: הכלל בתא הראשון ובתא האחרון של כל עמודה
    SpreadsheetApp.flush();
    ["Specialties", "Body_Systems"].forEach(function(name) {
      const col = p.colOf[name] + 1;
      [first, QA296_MAX_ROW].forEach(function(r) {
        const dv = sheet.getRange(r, col).getDataValidation();
        const n  = dv ? dv.getCriteriaValues()[0].length : 0;
        Logger.log(tag + name + " שורה " + r + ": " + (dv ? n + " ערכים" : "❌ אין כלל"));
      });
    });
    Logger.log(tag + "בדוק בגליון: פתיחת רשימה בתא H6 — אם מופיעות תיבות סימון, הבחירה המרובה נשמרה");
  } catch (e) {
    Logger.log(tag + "❌ שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #280 סעיף 1] אימות כל השורות הממתינות ביומן_אירועים_רפואי — תוכנית זמנית
// החלטת עמוס (05/12/2026): להעביר את השורות הממתינות בשרשרת בלי אימות ידני (POC להדגמה).
// כותבת רק Validation_Status="מאומת" (עמודה H) — לא נוגעת בשום עמודה אחרת ובשום גליון אחר.
// שורה זכאית: File_ID מלא, Validation_Status ריק, Extraction_Status ריק, Duplicate_Flag ריק
// (6 השורות שסומנו "כפול מאושר" לא מאומתות — S13 לא בודק את עמודה J ולכן היה מחלץ אותן שוב).
// הגנות: (1) כותרות H/I/J/L נבדקות מול שורה 4 לפני הכול; (2) רק File_ID מרשימת 8 המסמכים
// ובמספר השורות הצפוי לכל מסמך — אחרת עצירה בלי כתיבה; (3) לפני כל כתיבה — קריאה חוזרת
// של השורה (File_ID ו-H/I/J עדיין כפי שנקראו); (4) אחרי הכתיבה — קריאה חוזרת והשוואה.
// תצוגה מקדימה מדווחת גם שורות בלי סוג אירוע / מערכת / קטגוריית ניתוב (לידיעה — לא חוסם).
// הרצה: קודם qa280_previewApproveRest (בלי כתיבה), אחר כך qa280_applyApproveRest.
// אחרי זה: S13 מסמך אחר מסמך (לא באצווה). למחוק בסוף הפיתוח (#238).
// ══════════════════════════════════════════════════════════════════

const QA280R_COL_DUP = 10;  // J — Duplicate_Flag
const QA280R_EXPECTED = {
  "1LeNsHG0t2loW1RlUWqhWM_FabMnFZRLH":            49,
  "1XMQhMJBWKwbHwaKi6dAMRn4clPmVtsrk":            34,
  "13P6tDELAwS_hlN4uRThDGH-WSkcd_0u0":            15,
  "1zmENlK1V3UAXWSulyf_kDPJDQR1JzlvC":            11,
  "1q-JobYClu1pB20PQ4Easq7_HDjwel5Do":             8,
  "1YGSFX5sdxZAtYgZDIg0D-J1strLuAMgI":             6,
  "1qzj-TwBRMHOKe24FF-uibdsQV23RUKxs":             5,
  "1Pse2KbijOkB7vuplRFbb0a4EGqFGa-PqQCJnWQkyNHw":  2
};

function qa280_previewApproveRest() { _qa280_runApproveRest(true);  }
function qa280_applyApproveRest()   { _qa280_runApproveRest(false); }

function _qa280_runApproveRest(dryRun) {
  const tag = "[QA280-REST] ";
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(QA280_SHEET);
    if (!sheet) { Logger.log(tag + "❌ הגליון " + QA280_SHEET + " לא נמצא"); return; }
    const cfg = SHEET_CONFIG[QA280_SHEET];

    // (1) כותרות
    const head = sheet.getRange(cfg.HEADER_ROW, 1, 1, 12).getValues()[0];
    const expectHead = {};
    expectHead[QA280_COL_VALID]   = "Validation_Status";
    expectHead[QA280_COL_EXTRACT] = "Extraction_Status";
    expectHead[QA280R_COL_DUP]    = "Duplicate_Flag";
    expectHead[QA280_COL_FILE_ID] = "File_ID";
    const badHead = Object.keys(expectHead).filter(function(c) { return String(head[c - 1]).trim() !== expectHead[c]; });
    if (badHead.length) {
      Logger.log(tag + "❌ עצירה — כותרת לא צפויה בעמודה " + badHead.join(", ") + " (שורה " + cfg.HEADER_ROW + ")");
      return;
    }

    const lastRow = sheet.getLastRow();
    const data = sheet.getRange(cfg.FIRST_DATA_ROW, 1, lastRow - cfg.FIRST_DATA_ROW + 1, 12).getValues();
    const s = function(v) { return (v === null || v === undefined) ? "" : String(v).trim(); };

    // (2) איתור השורות הזכאיות
    const rows = [], byFile = {}, warn = [], foreign = [];
    data.forEach(function(v, i) {
      const row = cfg.FIRST_DATA_ROW + i;
      const fileId = s(v[QA280_COL_FILE_ID - 1]);
      if (!fileId) return;
      if (s(v[QA280_COL_VALID - 1]) || s(v[QA280_COL_EXTRACT - 1]) || s(v[QA280R_COL_DUP - 1])) return;
      if (!QA280R_EXPECTED.hasOwnProperty(fileId)) { foreign.push("שורה " + row + " — File_ID " + fileId); return; }
      rows.push({ row: row, fileId: fileId });
      byFile[fileId] = (byFile[fileId] || 0) + 1;
      const miss = [];
      if (!s(v[QA280_COL_TYPE - 1]))   miss.push("סוג אירוע");
      if (!s(v[QA280_COL_SYSTEM - 1])) miss.push("מערכת");
      if (!s(v[5]))                    miss.push("קטגוריית ניתוב");
      if (miss.length) warn.push("שורה " + row + " — חסר: " + miss.join(", "));
    });

    const countErr = [];
    Object.keys(QA280R_EXPECTED).forEach(function(f) {
      if ((byFile[f] || 0) !== QA280R_EXPECTED[f]) {
        countErr.push(f.substring(0, 8) + "…: נמצאו " + (byFile[f] || 0) + ", צפוי " + QA280R_EXPECTED[f]);
      }
    });

    Logger.log(tag + (dryRun ? "תצוגה מקדימה (בלי כתיבה)" : "ביצוע") + " — שורות זכאיות: " + rows.length + " | מסמכים: " + Object.keys(byFile).length);
    Object.keys(QA280R_EXPECTED).forEach(function(f) {
      Logger.log(tag + "  " + f.substring(0, 8) + "… — " + (byFile[f] || 0) + " שורות");
    });
    if (warn.length) Logger.log(tag + "⚠ שורות עם שדה חסר (לידיעה, לא חוסם): " + warn.length + "\n" + warn.join("\n"));
    if (foreign.length) Logger.log(tag + "⚠ שורות ממתינות ממסמך שלא ברשימה (לא ייכתבו): " + foreign.length + "\n" + foreign.join("\n"));
    if (countErr.length) {
      Logger.log(tag + "❌ עצירה — מספר השורות לא תואם את הצפוי, לא נכתב דבר:\n" + countErr.join("\n"));
      return;
    }
    if (dryRun) { Logger.log(tag + "✅ התצוגה המקדימה תקינה — אפשר להריץ qa280_applyApproveRest"); return; }

    // (3) כתיבה — עם קריאה חוזרת של כל שורה רגע לפני
    let written = 0;
    const skipped = [];
    rows.forEach(function(x) {
      const now = sheet.getRange(x.row, 1, 1, 12).getValues()[0];
      if (s(now[QA280_COL_FILE_ID - 1]) !== x.fileId || s(now[QA280_COL_VALID - 1]) ||
          s(now[QA280_COL_EXTRACT - 1]) || s(now[QA280R_COL_DUP - 1])) {
        skipped.push("שורה " + x.row + " — השתנתה מאז הסריקה");
        return;
      }
      sheet.getRange(x.row, QA280_COL_VALID).setValue("מאומת");
      written++;
    });
    SpreadsheetApp.flush();

    // (4) אימות אחרי הכתיבה
    const after = sheet.getRange(cfg.FIRST_DATA_ROW, 1, lastRow - cfg.FIRST_DATA_ROW + 1, 12).getValues();
    const failed = rows.filter(function(x) {
      return s(after[x.row - cfg.FIRST_DATA_ROW][QA280_COL_VALID - 1]) !== "מאומת" &&
             skipped.every(function(t) { return t.indexOf("שורה " + x.row + " ") !== 0; });
    });
    Logger.log(tag + "✅ נכתב \"מאומת\": " + written + " | דולגו: " + skipped.length + " | כשלים באימות: " + failed.length +
      (skipped.length ? "\n" + skipped.join("\n") : "") +
      (failed.length ? "\n" + failed.map(function(x) { return "שורה " + x.row; }).join("\n") : ""));
  } catch (e) {
    Logger.log(tag + "❌ שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #280] אבחון כשל S13 — תוכנית זמנית, קריאה בלבד (לא כותבת לשום גליון)
// בונה את אותה בקשה ש-S13 שולח למסמך אחד (אותה קבוצת שורות, קטלוג ודוגמאות),
// שולחת ל-Gemini ורושמת ביומן את מבנה התשובה: המפתחות, מספר התוצאות ו-1,500 התווים הראשונים.
// הרצה: qa280_diagS13 (מסמך 1qzj-TwB, 5 שורות). למחוק בסוף הפיתוח (#238).
// ══════════════════════════════════════════════════════════════════

const QA280D_FILE_ID = "1qzj-TwBRMHOKe24FF-uibdsQV23RUKxs";

function qa280_diagS13() {
  const tag = "[QA280-DIAG] ";
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(S13_SOURCE_SHEET);
    const group = _s13_getEligibleGroups(sheet).filter(function(g) { return g.fileId === QA280D_FILE_ID; })[0];
    if (!group) { Logger.log(tag + "❌ לא נמצאה קבוצת שורות זכאיות למסמך " + QA280D_FILE_ID); return; }
    Logger.log(tag + "שורות בקבוצה: " + group.rows.map(function(r) { return r.row + " (" + r.routingCategory + ")"; }).join(", "));

    const catalog = _s13_loadCatalog();
    if (catalog) catalog.examples = _s13_loadVerifiedExamples(ss, group.fileId);
    Logger.log(tag + "קטלוג נטען: " + (catalog ? "כן" : "לא") +
      " | דוגמאות: " + (catalog && catalog.examples ? (catalog.examples.length !== undefined ? catalog.examples.length : "אובייקט") : "אין"));

    const prompt = _s13_buildPrompt(group, null, catalog);
    Logger.log(tag + "אורך הבקשה: " + prompt.length + " תווים");

    const response = _s13_callGemini(prompt);
    Logger.log(tag + "סיבת כשל (אם יש): " + (_s13_lastFailReason || "אין"));
    if (response === null || response === undefined) { Logger.log(tag + "התשובה: null"); return; }

    const text = JSON.stringify(response);
    Logger.log(tag + "סוג התשובה: " + (Array.isArray(response) ? "מערך באורך " + response.length : typeof response) +
      " | מפתחות: " + (Array.isArray(response) ? "—" : Object.keys(response).join(", ")) +
      " | results: " + (response.results ? (Array.isArray(response.results) ? response.results.length + " פריטים" : typeof response.results) : "חסר"));
    Logger.log(tag + "1,500 התווים הראשונים: " + text.substring(0, 1500));
  } catch (e) {
    Logger.log(tag + "❌ שגיאה: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #299 שלב א] תוכנית זמנית — 4 כותרות חדשות (R-U) וולידציה לעמודה G (Mobile)
// בגליון פרופיל_מטופלים_מטפלים. למחיקה אחרי האימות.
// qa299_previewPeopleSetup — בודק ומדווח ביומן מה ייכתב, בלי לכתוב.
// qa299_applyPeopleSetup   — כותב, קורא שוב ומדווח "נכתב ואומת".
// שמות הכותרות נלקחים מ-SHEETS_MAP (עמודות 18-21) ולא מוקלדים כאן; העיצוב מועתק מכותרת Q.
// ══════════════════════════════════════════════════════════════════
const QA299_SHEET          = "פרופיל_מטופלים_מטפלים";
const QA299_NEW_COLS       = [18, 19, 20, 21];
const QA299_MOBILE_FORMULA = '=OR(G5="",REGEXMATCH(TO_TEXT(G5),"^05\\d-?\\d{7}$"),REGEXMATCH(TO_TEXT(G5),"^\\+9725\\d{8}$"))';
const QA299_MOBILE_HELP    = "נייד ישראלי: 05X1234567 או 05X-1234567, או בינלאומי: +9725XXXXXXXX. תא ריק — מותר.";

function qa299_previewPeopleSetup() { _qa299_peopleSetup(true); }
function qa299_applyPeopleSetup()   { _qa299_peopleSetup(false); }

function _qa299_peopleSetup(previewOnly) {
  const tag = "[QA299] " + (previewOnly ? "תצוגה מקדימה" : "ביצוע") + " — ";
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(QA299_SHEET);
    if (!sheet) { Logger.log(tag + "❌ הגליון לא נמצא: " + QA299_SHEET); return; }
    const cfg       = SHEET_CONFIG[QA299_SHEET];
    const headerRow = cfg.HEADER_ROW;
    const firstRow  = cfg.FIRST_DATA_ROW;
    const lastRow   = sheet.getMaxRows();
    const defs      = SHEETS_MAP[QA299_SHEET] || [];

    // שמות הכותרות מ-SHEETS_MAP
    const names = QA299_NEW_COLS.map(function(c) {
      const d = defs.filter(function(x) { return x.col === c; })[0];
      return d ? d.name : "";
    });
    if (names.indexOf("") !== -1) { Logger.log(tag + "❌ חסרה הגדרה ב-SHEETS_MAP לעמודות 18-21 — עצירה"); return; }
    const mobileDef = defs.filter(function(x) { return x.col === 7; })[0];
    if (!mobileDef || mobileDef.name !== "Mobile") { Logger.log(tag + "❌ עמודה 7 ב-SHEETS_MAP אינה Mobile — עצירה"); return; }
    const gHead = sheet.getRange(headerRow, 7).getValue();
    if (gHead !== "Mobile") { Logger.log(tag + "❌ בתא G" + headerRow + " כתוב '" + gHead + "' ולא Mobile — עצירה"); return; }

    // 1. כותרות R-U — רק אם התאים ריקים או כבר זהים
    const firstNew = QA299_NEW_COLS[0];
    const cur = sheet.getRange(headerRow, firstNew, 1, names.length).getValues()[0];
    let conflict = false;
    cur.forEach(function(v, i) {
      if (v !== "" && v !== names[i]) {
        conflict = true;
        Logger.log(tag + "❌ " + sheet.getRange(headerRow, firstNew + i).getA1Notation() + " כבר מכיל '" + v + "'");
      }
    });
    if (conflict) { Logger.log(tag + "עצירה — לא נכתב דבר"); return; }
    Logger.log(tag + "כותרות: " + names.map(function(n, i) {
      return sheet.getRange(headerRow, firstNew + i).getA1Notation() + "=" + n; }).join(" | ") +
      " · עיצוב מכותרת Q" + headerRow + " · שורות " + firstRow + "-" + lastRow + " בעיצוב טקסט");

    // 2. ערכים קיימים בעמודה G — בדיקה מול אותם כללים
    const re1 = /^05\d-?\d{7}$/, re2 = /^\+9725\d{8}$/;
    const gVals = sheet.getRange(firstRow, 7, lastRow - firstRow + 1, 1).getDisplayValues();
    const bad = [];
    gVals.forEach(function(r, i) {
      const v = String(r[0]).trim();
      if (v && !re1.test(v) && !re2.test(v)) bad.push("G" + (firstRow + i) + "='" + v + "'");
    });
    Logger.log(tag + "עמודה G: " + (bad.length ? bad.length + " ערכים לא תקינים — " + bad.join(", ") : "אין ערכים לא תקינים"));
    Logger.log(tag + "ולידציה: G" + firstRow + ":G" + lastRow + " — " + QA299_MOBILE_FORMULA);
    if (previewOnly) { Logger.log(tag + "✅ סוף התצוגה המקדימה — לא נכתב דבר"); return; }
    if (bad.length) { Logger.log(tag + "⛔ יש ערכים לא תקינים בעמודה G — לתקן ידנית לפני הביצוע. לא נכתב דבר"); return; }

    // 3. כתיבה
    const headRange = sheet.getRange(headerRow, firstNew, 1, names.length);
    sheet.getRange(headerRow, 17).copyTo(headRange, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    headRange.setValues([names]);
    sheet.getRange(firstRow, firstNew, lastRow - firstRow + 1, names.length).setNumberFormat("@");
    sheet.setColumnWidths(firstNew, 3, 220);
    sheet.setColumnWidth(firstNew + 3, 130);
    const rule = SpreadsheetApp.newDataValidation()
      .requireFormulaSatisfied(QA299_MOBILE_FORMULA)
      .setAllowInvalid(false)
      .setHelpText(QA299_MOBILE_HELP)
      .build();
    sheet.getRange(firstRow, 7, lastRow - firstRow + 1, 1).setDataValidation(rule);
    SpreadsheetApp.flush();

    // 4. קריאה חוזרת
    const back   = sheet.getRange(headerRow, firstNew, 1, names.length).getValues()[0];
    const headOk = back.every(function(v, i) { return v === names[i]; });
    const fmtOk  = sheet.getRange(firstRow, firstNew, 1, names.length).getNumberFormats()[0]
                     .every(function(f) { return f === "@"; });
    const dv     = sheet.getRange(firstRow, 7).getDataValidation();
    const dvLast = sheet.getRange(lastRow, 7).getDataValidation();
    const dvFormula = dv ? String(dv.getCriteriaValues()[0]) : "";
    const dvOk = !!dv && !!dvLast &&
                 dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CUSTOM_FORMULA &&
                 dvFormula.replace(/\s/g, "") === QA299_MOBILE_FORMULA.replace(/\s/g, "") && !dv.getAllowInvalid();
    Logger.log(tag + "קריאה חוזרת — כותרות: " + (headOk ? "✅" : "❌ " + back.join(" | ")) +
      " | עיצוב טקסט: " + (fmtOk ? "✅" : "❌") +
      " | ולידציה: " + (dvOk ? "✅" : "❌ נקרא: " + dvFormula));
    Logger.log(tag + (headOk && fmtOk && dvOk ? "✅ נכתב ואומת" : "❌ נמצא הבדל — לבדוק"));
  } catch (e) {
    Logger.log(tag + "❌ שגיאה: " + e.message);
  }
}
