/**
 * MedicalPilot — DevSyncInspector.gs
 * @version 3.9 | @updated 30/12/2026 19:52 | @service DEV_SYNC
 * @git https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/DevSyncInspector.gs
 * @description מנוע סנכרון ודיווח בין עורך GAS לגיטהאב — 15 עמודות + אזור מרחבי, לכמה פרויקטי Apps Script
 *          (DEV_SYNC_PROJECTS: הפרויקט הראשי ← src/infrastructure, פרויקט הצפייה ← src/viewer).
 * @impacts אחריות: נתוני דוח בלבד (שורות 5+) + כותרות N+ בשורה 4 + אזור @impacts ופונקציות בשורות 55-57
 *          (DEV_SYNC_IMPACTS_HEADER_ROW / DEV_SYNC_IMPACTS_CONTENT_ROW / DEV_SYNC_FUNCTIONS_ROW — מקום עד 50
 *          קבצים בשורות 5-54) + גיבוי קוד מקור מלא החל משורה 70 (במצב CLIP), מפוצל ל-N תאים עוקבים לפי
 *          DEV_SYNC_BACKUP_ROW_START/DEV_SYNC_BACKUP_CELL_MAX_CHARS — לא מוגבל ל-50,000 תווים של תא בודד.
 *          הפרויקט של כל שורה נגזר מתיקיית הגיט בעמודה M (devSync_scriptIdByPath); פרויקט נוסף = שורה
 *          נוספת ב-DEV_SYNC_PROJECTS. שם קובץ זהה ביותר מפרויקט אחד — מוצג פעם אחת ומדווח בהתראת הסריקה.
 *          קובץ שעוד לא בגיט — נתיב בתיקיית הפרויקט שלו, עם סיומת .html לקובץ HTML. INDEX.md — סעיף לכל תיקייה.
 *          קובץ שקיים בגיט ולא בעורך — סטטוס "🗑 נמחק מהעורך": "סנכרן מהעורך > לגיט" מוחק אותו מהגיט (קובץ אחד,
 *          אחרי אישור ובדיקה חוזרת מול העורך החי), ו"סנכרן מהגיט > לעורך" חסום עבורו.
 *          הדוח מוריד מהגיט רק קבצים שטביעת האצבע שלהם (sha) שונה מהקובץ בעורך; הורדה שנכשלה פעמיים —
 *          סטטוס "⚠ לא נקרא מהגיט", ושני כיווני הסנכרון חסומים עבורה. הפעלה כפולה של הדוח נחסמת (LockService).
 *          כשל בקריאת העורך או הגיט — הדוח נעצר לפני ניקוי הגליון, ושום קובץ לא נמחק.
 *         ViewEngine אחראי לשורות 1-3, עמודות A-O בשורה 4, רוחב עמודות והקפאות.
 *          תלויות: GITHUB_PAT ב-Script Properties, Apps Script API (קריאה מכל פרויקט ברשימה), GitHub Contents API,
 *          EditorToGitHub.gs (syncEditorFileToGitHub), GitToEditor.gs (syncFileFromGitToEditor).
 * @callers Menu_LAB.gs (devSync_RunScanButton), ViewEngine.gs (איקון סנכרון)
 * @functions devSync_RunScanButton, devSync_runScan, devSync_gitBlobSha,
 *            devSync_fetchGitFiles, devSync_gitContentRequest, devSync_decodeGitContent, devSync_countLines, devSync_extractFunctions,
 *            devSync_NavigateToImpacts, devSync_SyncToGit, devSync_SyncToEditor, devSync_DeleteFromGit,
 *            devSync_findInEditors, devSync_deleteGitFile, devSync_scriptIdByPath,
 *            devSync_ApplyConditionalFormatting, devSync_buildSpatialArea,
 *            devSync_calcStatus, devSync_calcNotes, devSync_generateAndPushIndex,
 *            devSync_purgeJsDelivr, devSync_pushRawToGitHub, devSync_getEditorFilesMap,
 *            devSync_getGitFilesMap, devSync_fetchGitFileContent, devSync_extractVersionLine,
 *           devSync_extractImpactsText, devSync_parseVersionParts, devSync_extractDate,
 *             devSync_OpenSheet, onSelectionChange, devSync_BackupCodeToRow70Dynamic
 * @changes [v3.9] Task #238 — דוח מהיר (הורדת קבצים שהשתנו בלבד), סטטוס "לא נקרא" ומניעת הפעלה כפולה
 */
// ════════════════════════════════════════════════════════════════════
// קבועי מערכת
// ════════════════════════════════════════════════════════════════════

const DEV_SYNC_SHEET_NAME          = "מסנכרן_קבצים";
const DEV_SYNC_GIT_FOLDER          = "src/infrastructure";
const DEV_SYNC_SCRIPT_ID           = "1mTd19xr7KOg71KyL33YoGZawMS1Cfh_xtvMJnbcZjyJQJIyvyuYKDqgf";
const DEV_SYNC_EXCLUDED            = ["TestLab", "עותק של TestLab.gs"];
const DEV_SYNC_GITHUB_API_BASE     = "https://api.github.com/repos/cohenamos07/MedicalPilot/contents/";
const DEV_SYNC_GITHUB_WEB_BASE     = "https://github.com/cohenamos07/MedicalPilot/blob/main/";
// [Task #302] רשימת הפרויקטים לסריקה ולסנכרון — מזהה פרויקט + תיקיית גיט.
// הראשי ראשון (ברירת מחדל); פרויקט נוסף = שורה נוספת ברשימה.
const DEV_SYNC_PROJECTS            = [
  { scriptId: DEV_SYNC_SCRIPT_ID,                                          gitFolder: DEV_SYNC_GIT_FOLDER, label: "ראשי"  },
  { scriptId: "1s9FO38P2glZVghx1d3NcD6x_YK1wGOBqZGoxcvUUhDVisax9O8HtCi7V", gitFolder: "src/viewer",        label: "צפייה" }
];

// צבעים
const DEV_SYNC_COLOR_HEADER        = "#1a3a5c";
const DEV_SYNC_COLOR_HEADER_TXT    = "#FFFFFF";
const DEV_SYNC_COLOR_GREEN         = "#B7E1CD";
const DEV_SYNC_COLOR_YELLOW        = "#FCE8B2";
const DEV_SYNC_COLOR_RED           = "#F4CCCC";
const DEV_SYNC_COLOR_GRAY          = "#D9D9D9";

// [Task #238] סטטוסים של קובץ שנמחק מהעורך
const DEV_SYNC_STATUS_DELETED      = "🗑 נמחק מהעורך";
const DEV_SYNC_STATUS_GIT_DELETED  = "נמחק מהגיט";
const DEV_SYNC_STATUS_UNREAD       = "⚠ לא נקרא מהגיט";
const DEV_SYNC_COLOR_ORANGE        = "#F9CB9C";
const DEV_SYNC_RETRY_BUDGET_MS     = 120000;   // אחרי שתי דקות של הורדות — בלי ניסיון חוזר, כדי לא להגיע למגבלת 6 הדקות

// מבנה שורות ועמודות
const DEV_SYNC_HEADER_ROW          = 4;
const DEV_SYNC_DATA_START_ROW      = 5;
// [Task #302] הוזז מ-45/46/47 — רשימת הקבצים הגיעה לשורה 45; מקום עד 50 קבצים (שורות 5-54)
const DEV_SYNC_IMPACTS_HEADER_ROW  = 55;
const DEV_SYNC_IMPACTS_CONTENT_ROW = 56;
const DEV_SYNC_FUNCTIONS_ROW       = 57;
const DEV_SYNC_SPATIAL_COL_START   = 16;
const DEV_SYNC_SPATIAL_COL_WIDTH   = 250;
const DEV_SYNC_CONTENT_ROW_HEIGHT  = 300;
const DEV_SYNC_FUNCTIONS_ROW_HEIGHT = 200;
const DEV_SYNC_PREVIEW_MAX_CHARS   = 80;
// [הרחבה, Task #199] גיבוי קוד מקור בשורה 70 ואילך — מגבלת תא בודד
// ב-Google Sheets (~50,000 תווים בפועל); DEV_SYNC_BACKUP_CELL_MAX_CHARS
// כולל מרווח ביטחון מתחתיה.
const DEV_SYNC_BACKUP_ROW_START       = 70;
const DEV_SYNC_BACKUP_CELL_MAX_CHARS  = 49000;

// ════════════════════════════════════════════════════════════════════
// SCAN — אחראי על שורות 5+ ו-N+ בשורה 4 בלבד
// ════════════════════════════════════════════════════════════════════

function devSync_RunScanButton() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DEV_SYNC_SHEET_NAME);
  if (!sheet) { SpreadsheetApp.getUi().alert("גיליון לא נמצא."); return; }

  // [Task #238] מניעת שני דוחות במקביל. הנעילה משתחררת לפני חלון הסיכום, וגם לבד אם ההרצה נעצרה
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(500)) {
    SpreadsheetApp.getUi().alert("⏳ דוח כבר רץ. יש להמתין לחלון הסיכום שלו.");
    return;
  }
  let message = "";
  try {
    message = devSync_runScan(sheet);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  SpreadsheetApp.getUi().alert(message);
}

// גוף הדוח — מחזיר את נוסח חלון הסיכום
function devSync_runScan(sheet) {
  // [Task #302] סריקת כל הפרויקטים ב-DEV_SYNC_PROJECTS — כל קובץ עורך זוכר את תיקיית הגיט
  // של הפרויקט שלו; שם קובץ שמופיע ביותר מפרויקט אחד — נרשם פעם אחת ומדווח בהתראה
  const editorMap  = {};
  const gitMap     = {};
  const duplicates = [];
  const failed     = [];   // [Task #238] קריאות שנכשלו — הדוח נעצר לפני שינוי כלשהו בגליון
  DEV_SYNC_PROJECTS.forEach(function(project) {
    const projEditorMap = devSync_getEditorFilesMap(project.scriptId);
    const projGitMap    = devSync_getGitFilesMap(project.gitFolder, projEditorMap);
    if (!projEditorMap || Object.keys(projEditorMap).length === 0) failed.push("עורך — פרויקט " + project.label);
    if (!projGitMap) failed.push("גיט — " + project.gitFolder);
    if (!projEditorMap || !projGitMap) return;
    Object.keys(projEditorMap).forEach(function(name) {
      if (editorMap[name]) { if (duplicates.indexOf(name) === -1) duplicates.push(name); return; }
      projEditorMap[name].gitFolder = project.gitFolder;
      editorMap[name] = projEditorMap[name];
    });
    Object.keys(projGitMap).forEach(function(name) {
      if (gitMap[name]) { if (duplicates.indexOf(name) === -1) duplicates.push(name); return; }
      gitMap[name] = projGitMap[name];
    });
  });

  // [Task #238] בלי העצירה הזו, כשל בקריאת העורך היה מציג את כל הקבצים כ"נמחק מהעורך"
  if (failed.length > 0) {
    return "❌ הדוח נעצר — הקריאה נכשלה:\n" + failed.join("\n") +
      "\n\nהגליון לא שונה. יש לנסות שוב, ואם זה חוזר — לבדוק הרשאות (אייקון S02).";
  }

  // מחיקת שורות 5+ בלבד
  const lastRow = sheet.getLastRow();
  if (lastRow >= DEV_SYNC_DATA_START_ROW) {
    sheet.getRange(
      DEV_SYNC_DATA_START_ROW, 1,
      lastRow - DEV_SYNC_DATA_START_ROW + 1,
      sheet.getLastColumn()
    ).clearContent().clearFormat();
  }

  // מחיקת כותרות N+ בשורה 4
  const lastCol = sheet.getLastColumn();
  if (lastCol >= DEV_SYNC_SPATIAL_COL_START) {
    sheet.getRange(DEV_SYNC_HEADER_ROW, DEV_SYNC_SPATIAL_COL_START, 1,
      lastCol - DEV_SYNC_SPATIAL_COL_START + 1
    ).clearContent().clearFormat();
  }

  const allNames = Array.from(new Set([
    ...Object.keys(editorMap),
    ...Object.keys(gitMap)
  ])).sort();

  // וידוא מספיק עמודות
  const neededCols  = DEV_SYNC_SPATIAL_COL_START + allNames.length + 10;
  const currentCols = sheet.getMaxColumns();
  if (currentCols < neededCols) {
    sheet.insertColumnsAfter(currentCols, neededCols - currentCols);
    SpreadsheetApp.flush();
  }

  // בניית שורות נתונים
  const rows   = [];
  const unread = [];
  allNames.forEach(function(name) {
    if (DEV_SYNC_EXCLUDED.indexOf(name) !== -1) return;

    const editorInfo        = editorMap[name] || null;
    const gitInfo           = gitMap[name]    || null;
    const versionLineEditor = editorInfo ? editorInfo.versionLine : "";
    const versionLineGit    = gitInfo    ? gitInfo.versionLine    : "";
    const partsEditor       = devSync_parseVersionParts(versionLineEditor);
    const partsGit          = devSync_parseVersionParts(versionLineGit);
    const editorLines       = editorInfo ? devSync_countLines(editorInfo.source) : "";
    // [Task #238] קובץ שלא נקרא מהגיט — בלי מספר שורות (ולא 0); קובץ זהה לפי טביעת אצבע — "תואם"
    const gitUnread         = !!(gitInfo && gitInfo.unread);
    const gitLines          = (gitInfo && !gitUnread) ? devSync_countLines(gitInfo.source) : "";
    let   status            = devSync_calcStatus(!!editorInfo, !!gitInfo, versionLineEditor, versionLineGit);
    if (editorInfo && gitUnread)                  status = DEV_SYNC_STATUS_UNREAD;
    if (editorInfo && gitInfo && gitInfo.sameSha) status = "תואם";
    if (gitUnread) unread.push(name);
    const notes             = devSync_calcNotes(!!editorInfo, !!gitInfo);
    // [Task #302] קובץ שעוד לא בגיט — תיקיית הפרויקט שלו, וסיומת .html לקובץ HTML
    const gitPath           = gitInfo ? gitInfo.path :
      ((editorInfo && editorInfo.gitFolder ? editorInfo.gitFolder : DEV_SYNC_GIT_FOLDER) + "/" +
       name + (editorInfo && editorInfo.isHtml ? ".html" : ".gs"));

    rows.push([
      name,                                                    // A — File_Name
      "[ צפה בטקסט 👁️ ]",                                     // B — View_Summary
      "'" + partsEditor.updated,                               // C — Updated_Editor
      "'" + partsGit.updated,                                  // D — Updated_Git
      editorLines,                                             // E — Editor_Lines
      gitLines,                                                // F — Git_Lines
      partsEditor.version,                                     // G — Version_Editor
      partsGit.version,                                        // H — Version_Git
      partsEditor.service,                                     // I — Service_Editor
      partsGit.service,                                        // J — Service_Git
      status,                                                  // K — Sync_Status
      notes,                                                   // L — System_Notes
      gitPath,                                                 // M — System_Path
      "'" + DEV_SYNC_GITHUB_API_BASE + gitPath,               // N — Git_Raw_Link
      "'" + DEV_SYNC_GITHUB_WEB_BASE + gitPath                // O — Git_Web_Link
    ]);
  });

  if (rows.length > 0) {
    sheet.getRange(DEV_SYNC_DATA_START_ROW, 3,  rows.length, 1).setNumberFormat("@");
    sheet.getRange(DEV_SYNC_DATA_START_ROW, 4,  rows.length, 1).setNumberFormat("@");
    sheet.getRange(DEV_SYNC_DATA_START_ROW, 14, rows.length, 1).setNumberFormat("@");
    sheet.getRange(DEV_SYNC_DATA_START_ROW, 15, rows.length, 1).setNumberFormat("@");
    sheet.getRange(DEV_SYNC_DATA_START_ROW, 1, rows.length, 15).setValues(rows);
  }

  devSync_ApplyConditionalFormatting(sheet, rows.length);

  const colMapping = devSync_buildSpatialArea(sheet, allNames, editorMap, gitMap);
  PropertiesService.getScriptProperties().setProperty(
    'DEV_SYNC_COL_MAP', JSON.stringify(colMapping)
  );

  const indexOk = devSync_generateAndPushIndex(gitMap);
  const purgeOk = indexOk ? devSync_purgeJsDelivr() : false;

  return (
    "סנכרון הושלם — " + rows.length + " קבצים.\n" +
    (indexOk && purgeOk ? "✅ INDEX.md + jsDelivr" :
     indexOk            ? "✅ INDEX.md | ⚠️ jsDelivr" :
                          "❌ INDEX.md נכשל") +
    (duplicates.length > 0
      ? "\n⚠️ שם קובץ קיים ביותר מפרויקט אחד (מוצג פעם אחת בלבד): " + duplicates.join(", ")
      : "") +
    (unread.length > 0
      ? "\n⚠️ לא נקראו מהגיט (להריץ דוח שוב מאוחר יותר): " + unread.join(", ")
      : "")
  );
}

// ════════════════════════════════════════════════════════════════════
// ספירת שורות קוד
// ════════════════════════════════════════════════════════════════════

function devSync_countLines(source) {
  if (!source) return 0;
  return source.split(/\r?\n/).length;
}

// ════════════════════════════════════════════════════════════════════
// חילוץ רשימת פונקציות חשופות — ללא פונקציות פנימיות (_prefix)
// ════════════════════════════════════════════════════════════════════

function devSync_extractFunctions(source, isHtml) {
  if (!source || isHtml) return "(HTML — אין פונקציות GAS)";
  const regex   = /^function\s+([a-zA-Z0-9_]+)\s*\(/gm;
  const results = [];
  let match;
  while ((match = regex.exec(source)) !== null) {
    const name = match[1];
    if (!name.startsWith("_")) results.push(name);
  }
  if (results.length === 0) return "(לא נמצאו פונקציות חשופות)";
  return results.join("\n");
}

// ════════════════════════════════════════════════════════════════════
// ניווט לתא @impacts — מוקצה לאיקון
// ════════════════════════════════════════════════════════════════════

function devSync_NavigateToImpacts() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DEV_SYNC_SHEET_NAME);
  if (!sheet) return;

  const row = sheet.getActiveCell().getRow();
  if (row < DEV_SYNC_DATA_START_ROW || row >= DEV_SYNC_IMPACTS_HEADER_ROW) {
    SpreadsheetApp.getUi().alert("יש לבחור שורת קובץ תחילה.");
    return;
  }

  const fileName = sheet.getRange(row, 1).getValue();
  if (!fileName) { SpreadsheetApp.getUi().alert("לא נמצא שם קובץ."); return; }

  const props       = PropertiesService.getScriptProperties();
  const mappingJson = props.getProperty('DEV_SYNC_COL_MAP');
  if (!mappingJson) { SpreadsheetApp.getUi().alert("הרץ דוח תחילה."); return; }

  const targetCol = JSON.parse(mappingJson)[String(fileName)];
  if (!targetCol) { SpreadsheetApp.getUi().alert("לא נמצאה עמודה עבור: " + fileName); return; }

  sheet.setActiveRange(sheet.getRange(DEV_SYNC_IMPACTS_CONTENT_ROW, targetCol));
}

// ════════════════════════════════════════════════════════════════════
// סנכרון עורך > גיט
// ════════════════════════════════════════════════════════════════════

function devSync_SyncToGit() {
  const ui    = SpreadsheetApp.getUi();
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DEV_SYNC_SHEET_NAME);
  if (!sheet) return;

  const row = sheet.getActiveCell().getRow();
  if (row < DEV_SYNC_DATA_START_ROW || row >= DEV_SYNC_IMPACTS_HEADER_ROW) {
    ui.alert("יש לבחור שורת קובץ תחילה."); return;
  }

  const values   = sheet.getRange(row, 1, 1, 15).getValues()[0];
  const fileName = values[0];
  const status   = values[10];
  const gitPath  = values[12];

  if (!fileName || !gitPath) { ui.alert("נתונים חסרים."); return; }
  if (status === "תואם")     { ui.alert("'" + fileName + "' כבר תואם."); return; }
  // [Task #238] קובץ שנמחק מהעורך — הגיט מתיישר לפי העורך: מחיקה באישור
  if (status === DEV_SYNC_STATUS_GIT_DELETED) { ui.alert("'" + fileName + "' כבר נמחק מהגיט."); return; }
  if (status === DEV_SYNC_STATUS_UNREAD)      { ui.alert("הגרסה של '" + fileName + "' בגיט לא נקראה. יש להריץ דוח שוב לפני סנכרון."); return; }
  if (status === DEV_SYNC_STATUS_DELETED)     { devSync_DeleteFromGit(sheet, row, String(fileName), String(gitPath)); return; }

  // [Task #302] הפרויקט של השורה נגזר מתיקיית הגיט בעמודה M (System_Path)
  const scriptId = devSync_scriptIdByPath(gitPath);
  syncEditorFileToGitHub(fileName, gitPath, scriptId);
  Utilities.sleep(1500);
  sheet.getRange(row, 11).setValue("תואם").setBackground(DEV_SYNC_COLOR_GREEN);
  sheet.getRange(row, 12).setValue("");

  // [v3.4] Task 95 — גיבוי קוד מקור מלא לשורה 70 (מצב CLIP), עכשיו מחובר בפועל
  devSync_BackupCodeToRow70Dynamic(sheet, fileName, scriptId);
}

// ════════════════════════════════════════════════════════════════════
// סנכרון גיט > עורך
// ════════════════════════════════════════════════════════════════════

function devSync_SyncToEditor() {
  const ui    = SpreadsheetApp.getUi();
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DEV_SYNC_SHEET_NAME);
  if (!sheet) return;

  const row = sheet.getActiveCell().getRow();
  if (row < DEV_SYNC_DATA_START_ROW || row >= DEV_SYNC_IMPACTS_HEADER_ROW) {
    ui.alert("יש לבחור שורת קובץ תחילה."); return;
  }

  const values   = sheet.getRange(row, 1, 1, 15).getValues()[0];
  const fileName = values[0];
  const status   = values[10];
  const gitPath  = values[12];

  if (!fileName || !gitPath) { ui.alert("נתונים חסרים."); return; }
  if (status === "תואם")     { ui.alert("'" + fileName + "' כבר תואם."); return; }
  if (status === DEV_SYNC_STATUS_UNREAD) { ui.alert("הגרסה של '" + fileName + "' בגיט לא נקראה. יש להריץ דוח שוב לפני סנכרון."); return; }
  // [Task #238] קובץ שנמחק מהעורך לא מוחזר אליו
  if (status === DEV_SYNC_STATUS_DELETED || status === DEV_SYNC_STATUS_GIT_DELETED) {
    ui.alert("'" + fileName + "' נמחק מהעורך, ולכן לא יוחזר אליו מכאן.\n\n" +
             "למחיקה גם מהגיט: האייקון \"סנכרן מהעורך > לגיט\" (תא K2).");
    return;
  }

  // [Task #302] הפרויקט של השורה נגזר מתיקיית הגיט בעמודה M (System_Path)
  syncFileFromGitToEditor(gitPath, fileName, devSync_scriptIdByPath(gitPath));
  Utilities.sleep(1500);
  sheet.getRange(row, 11).setValue("תואם").setBackground(DEV_SYNC_COLOR_GREEN);
  sheet.getRange(row, 12).setValue("");
}

// ════════════════════════════════════════════════════════════════════
// [Task #238] מחיקה מהגיט של קובץ שנמחק מהעורך — קובץ אחד בכל לחיצה
// ════════════════════════════════════════════════════════════════════

function devSync_DeleteFromGit(sheet, row, fileName, gitPath) {
  const ui = SpreadsheetApp.getUi();

  // הנתיב חייב להיות קובץ קוד בתיקיית פרויקט מוכרת, באותו שם כמו בעמודה A
  const validPath = DEV_SYNC_PROJECTS.some(function(p) {
    return gitPath === p.gitFolder + "/" + fileName + ".gs" || gitPath === p.gitFolder + "/" + fileName + ".html";
  });
  if (!validPath) { ui.alert("❌ הנתיב לא תואם לשם הקובץ — לא נמחק דבר:\n" + gitPath); return; }

  const answer = ui.alert(
    "מחיקת קובץ מהגיט",
    "הקובץ [" + fileName + "] לא קיים בעורך.\nלמחוק אותו גם מהגיט?\n\n" + gitPath +
    "\n\nהקובץ יישאר בהיסטוריה של גיטהאב.",
    ui.ButtonSet.YES_NO
  );
  if (answer !== ui.Button.YES) return;

  // בדיקה חוזרת מול העורך החי, רגע לפני המחיקה — הדוח בגליון יכול להיות ישן
  const found = devSync_findInEditors(fileName);
  if (found === null) { ui.alert("❌ לא ניתן לקרוא את העורך — לא נמחק דבר. יש לנסות שוב."); return; }
  if (found) {
    ui.alert("⚠️ הקובץ [" + fileName + "] קיים בעורך (פרויקט " + found + ") — לא נמחק דבר.\nיש להריץ דוח מחדש.");
    return;
  }

  const result = devSync_deleteGitFile(fileName, gitPath);
  if (!result.ok) { ui.alert("❌ המחיקה נכשלה — [" + fileName + "] נשאר בגיט.\n" + result.error); return; }

  sheet.getRange(row, 11).setValue(DEV_SYNC_STATUS_GIT_DELETED).setBackground(DEV_SYNC_COLOR_GRAY);
  sheet.getRange(row, 12).setValue("השורה תיעלם בדוח הבא");
  ui.alert("✅ הקובץ [" + fileName + "] נמחק מהגיט.");
}

// מחזיר את תווית הפרויקט שבו הקובץ קיים, "" אם לא קיים באף פרויקט, או null אם קריאה כלשהי נכשלה
function devSync_findInEditors(fileName) {
  let found = "";
  for (let i = 0; i < DEV_SYNC_PROJECTS.length; i++) {
    const map = devSync_getEditorFilesMap(DEV_SYNC_PROJECTS[i].scriptId);
    if (!map || Object.keys(map).length === 0) return null;
    if (map[fileName] && !found) found = DEV_SYNC_PROJECTS[i].label;
  }
  return found;
}

function devSync_deleteGitFile(fileName, gitPath) {
  try {
    const token = PropertiesService.getScriptProperties().getProperty('GITHUB_PAT');
    if (!token) return { ok: false, error: "GITHUB_PAT חסר." };
    const url     = DEV_SYNC_GITHUB_API_BASE + gitPath;
    const headers = { "Authorization": "token " + token, "Accept": "application/vnd.github.v3+json" };

    const getRes = UrlFetchApp.fetch(url + "?ref=main", { method: "get", headers: headers, muteHttpExceptions: true });
    if (getRes.getResponseCode() === 404) return { ok: true, error: "" };   // כבר לא קיים בגיט
    if (getRes.getResponseCode() !== 200) return { ok: false, error: "קריאה מגיטהאב: קוד " + getRes.getResponseCode() };

    const delRes = UrlFetchApp.fetch(url, {
      method: "delete", headers: headers,
      contentType: "application/json",
      payload: JSON.stringify({
        message: "Delete [" + fileName + "] — removed from Editor",
        sha:     JSON.parse(getRes.getContentText()).sha,
        branch:  "main"
      }),
      muteHttpExceptions: true
    });
    if (delRes.getResponseCode() === 200) return { ok: true, error: "" };
    Logger.log("[DevSyncInspector] devSync_deleteGitFile: " + delRes.getContentText());
    return { ok: false, error: "מחיקה בגיטהאב: קוד " + delRes.getResponseCode() };
  } catch (e) {
    Logger.log("[DevSyncInspector] devSync_deleteGitFile: " + e.toString());
    return { ok: false, error: e.message };
  }
}

// ════════════════════════════════════════════════════════════════════
// [Task #302] זיהוי פרויקט לפי נתיב בגיט — לפי DEV_SYNC_PROJECTS
// ════════════════════════════════════════════════════════════════════

function devSync_scriptIdByPath(gitPath) {
  const path = String(gitPath || "");
  for (let i = 0; i < DEV_SYNC_PROJECTS.length; i++) {
    if (path.indexOf(DEV_SYNC_PROJECTS[i].gitFolder + "/") === 0) return DEV_SYNC_PROJECTS[i].scriptId;
  }
  return DEV_SYNC_SCRIPT_ID;
}

// ════════════════════════════════════════════════════════════════════
// שמירת שורה נבחרת — Simple Trigger
// ════════════════════════════════════════════════════════════════════

function onSelectionChange(e) {
  try {
    const range = e.range;
    const sheet = range.getSheet();
    if (sheet.getName() !== DEV_SYNC_SHEET_NAME) return;
    const col = range.getColumn();
    const row = range.getRow();
    if (row >= DEV_SYNC_DATA_START_ROW && row < DEV_SYNC_IMPACTS_HEADER_ROW && col !== 2) {
      PropertiesService.getScriptProperties().setProperty('DEV_SYNC_LAST_ROW', String(row));
    }
  } catch (err) {
    Logger.log("[DevSyncInspector] onSelectionChange: " + err.toString());
  }
}

// ════════════════════════════════════════════════════════════════════
// עיצוב מותנה — עמודה K בלבד
// ════════════════════════════════════════════════════════════════════

function devSync_ApplyConditionalFormatting(sheet, rowCount) {
  try {
    if (rowCount === 0) return;
    const statusRange = sheet.getRange(DEV_SYNC_DATA_START_ROW, 11, rowCount, 1);

    const filtered = sheet.getConditionalFormatRules().filter(rule =>
      !rule.getRanges().some(r => r.getColumn() === 11)
    );
    sheet.setConditionalFormatRules(filtered);

    const rules = [
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo("תואם")
        .setBackground(DEV_SYNC_COLOR_GREEN).setFontColor("#000000")
        .setRanges([statusRange]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextContains("⬆")
        .setBackground(DEV_SYNC_COLOR_YELLOW).setFontColor("#000000")
        .setRanges([statusRange]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextContains("⬇")
        .setBackground(DEV_SYNC_COLOR_RED).setFontColor("#000000")
        .setRanges([statusRange]).build(),
      // [Task #238] לא נקרא מהגיט | נמחק מהעורך / נמחק מהגיט
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo(DEV_SYNC_STATUS_UNREAD)
        .setBackground(DEV_SYNC_COLOR_ORANGE).setFontColor("#000000")
        .setRanges([statusRange]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextContains("נמחק")
        .setBackground(DEV_SYNC_COLOR_GRAY).setFontColor("#000000")
        .setRanges([statusRange]).build()
    ];

    const updated = sheet.getConditionalFormatRules();
    rules.forEach(function(r) { updated.push(r); });
    sheet.setConditionalFormatRules(updated);

  } catch (e) {
    Logger.log("[DevSyncInspector] devSync_ApplyConditionalFormatting: " + e.toString());
  }
}

// ════════════════════════════════════════════════════════════════════
// בניית אזור מרחבי — כולל שורה 47 (פונקציות)
// ════════════════════════════════════════════════════════════════════

function devSync_buildSpatialArea(sheet, allNames, editorMap, gitMap) {
  const colMapping = {};
  let colIndex = DEV_SYNC_SPATIAL_COL_START;

  allNames.forEach(function(name) {
    if (DEV_SYNC_EXCLUDED.indexOf(name) !== -1) return;

    colMapping[name] = colIndex;

    const gitInfo    = gitMap[name]    || null;
    const editorInfo = editorMap[name] || null;
    const isHtml     = name.toLowerCase().endsWith(".html") ||
                       (editorInfo && editorInfo.isHtml) ||
                       (gitInfo    && gitInfo.isHtml);

    // ── @impacts ──────────────────────────────────────────────────
    let impactsText = "";
    if (gitInfo && gitInfo.impactsText)            impactsText = gitInfo.impactsText;
    else if (editorInfo && editorInfo.impactsText) impactsText = editorInfo.impactsText;

    let preview = "(אין תיאור @impacts)";
    if (impactsText) {
      const firstLine = impactsText.split("\n")[0].trim();
      preview = firstLine.length > DEV_SYNC_PREVIEW_MAX_CHARS
        ? firstLine.substring(0, DEV_SYNC_PREVIEW_MAX_CHARS) + "..."
        : firstLine;
    }

    // ── רשימת פונקציות ───────────────────────────────────────────
    let functionsText = "";
    const sourceForFunctions = (editorInfo && editorInfo.source)
      ? editorInfo.source
      : (gitInfo && gitInfo.source ? gitInfo.source : "");
    functionsText = devSync_extractFunctions(sourceForFunctions, !!isHtml);

    // שורה 4 — כותרת ספרייה
    const r4 = sheet.getRange(DEV_SYNC_HEADER_ROW, colIndex);
    r4.setValue(name);
    r4.setBackground(DEV_SYNC_COLOR_HEADER);
    r4.setFontColor(DEV_SYNC_COLOR_HEADER_TXT);
    r4.setFontWeight("bold");
    r4.setHorizontalAlignment("center");
    r4.setFontSize(9);
    r4.setWrap(false);

    // שורה 5 — תצוגה מקדימה
    const r5 = sheet.getRange(DEV_SYNC_DATA_START_ROW, colIndex);
    r5.setValue(preview);
    r5.setWrap(false);
    r5.setFontSize(9);
    r5.setFontColor("#555555");
    r5.setVerticalAlignment("middle");

    // שורה 45 — כותרת + הוראת חזרה
    const r45 = sheet.getRange(DEV_SYNC_IMPACTS_HEADER_ROW, colIndex);
    r45.setValue(name + "  [ Ctrl+Home לחזרה ]");
    r45.setBackground(DEV_SYNC_COLOR_HEADER);
    r45.setFontColor(DEV_SYNC_COLOR_HEADER_TXT);
    r45.setFontWeight("bold");
    r45.setHorizontalAlignment("center");
    r45.setVerticalAlignment("middle");
    r45.setWrap(false);

    // שורה 46 — תוכן @impacts מלא
    const r46 = sheet.getRange(DEV_SYNC_IMPACTS_CONTENT_ROW, colIndex);
    r46.setValue(impactsText || "(אין תיאור @impacts)");
    r46.setWrap(true);
    r46.setVerticalAlignment("top");
    r46.setFontSize(10);

    // שורה 47 — רשימת פונקציות חשופות ← חדש
    const r47 = sheet.getRange(DEV_SYNC_FUNCTIONS_ROW, colIndex);
    r47.setValue(functionsText);
    r47.setWrap(true);
    r47.setVerticalAlignment("top");
    r47.setFontSize(9);
    r47.setFontColor("#333333");
    r47.setBackground("#f0f4f8");

    colIndex++;
  });

  sheet.setRowHeight(DEV_SYNC_IMPACTS_HEADER_ROW,  40);
  sheet.setRowHeight(DEV_SYNC_IMPACTS_CONTENT_ROW, DEV_SYNC_CONTENT_ROW_HEIGHT);
  sheet.setRowHeight(DEV_SYNC_FUNCTIONS_ROW,        DEV_SYNC_FUNCTIONS_ROW_HEIGHT);

  return colMapping;
}

// ════════════════════════════════════════════════════════════════════
// חישוב סטטוס
// ════════════════════════════════════════════════════════════════════

function devSync_calcStatus(existsEditor, existsGit, versionLineEditor, versionLineGit) {
  if (!existsEditor) return DEV_SYNC_STATUS_DELETED;   // [Task #238]
  if (!existsGit)    return "⬆ סנכרן לגיטהאב";

  if (versionLineEditor && versionLineGit && versionLineEditor === versionLineGit) {
    return "תואם";
  }

  if (!versionLineEditor && !versionLineGit) return "⬆ סנכרן לגיטהאב";

  const dateEditor = devSync_extractDate(versionLineEditor);
  const dateGit    = devSync_extractDate(versionLineGit);

  if (dateEditor && dateGit) {
    if (dateEditor > dateGit) return "⬆ סנכרן לגיטהאב";
    if (dateGit > dateEditor) return "⬇ סנכרן לעורך";
    return "⬆ סנכרן לגיטהאב";
  }
  if (dateEditor && !dateGit)  return "⬆ סנכרן לגיטהאב";
  if (!dateEditor && dateGit)  return "⬇ סנכרן לעורך";
  return "⬆ סנכרן לגיטהאב";
}

function devSync_calcNotes(existsEditor, existsGit) {
  if (!existsEditor && !existsGit) return "חסר בשני הצדדים";
  if (!existsEditor)               return "קיים רק בגיט";
  if (!existsGit)                  return "חסר בגיטהאב";
  return "";
}

// ════════════════════════════════════════════════════════════════════
// INDEX.md
// ════════════════════════════════════════════════════════════════════

function devSync_generateAndPushIndex(gitMap) {
  try {
    const token = PropertiesService.getScriptProperties().getProperty('GITHUB_PAT');
    if (!token) { Logger.log("[DevSyncInspector] GITHUB_PAT חסר."); return false; }

    const dateStr = Utilities.formatDate(new Date(), "Asia/Jerusalem", "dd/MM/yyyy HH:mm");
    const jsdBase = "https://cdn.jsdelivr.net/gh/cohenamos07/MedicalPilot@main/";
    const lines   = [
      "# MedicalPilot — INDEX",
      "תאריך עדכון: " + dateStr
    ];
    // [Task #302] סעיף נפרד לכל תיקיית גיט (פרויקט ראשי / פרויקט צפייה);
    // שם הקובץ נלקח מהנתיב בפועל — כולל סיומת .html לקבצי HTML
    const byFolder = {};
    Object.keys(gitMap).sort().forEach(function(name) {
      const path   = gitMap[name].path;
      const slash  = path.lastIndexOf("/");
      const folder = path.substring(0, slash);
      if (!byFolder[folder]) byFolder[folder] = [];
      byFolder[folder].push("- [" + path.substring(slash + 1) + "](" + jsdBase + path + ")");
    });
    Object.keys(byFolder).sort().forEach(function(folder) {
      lines.push("", "## קבצים " + folder);
      byFolder[folder].forEach(function(line) { lines.push(line); });
    });
    lines.push("", "## קישורי תשתית",
      "- [CONTEXT.md](" + jsdBase + "CONTEXT.md)",
      "- [INDEX.md]("   + jsdBase + "INDEX.md)",
      "- [README.md]("  + jsdBase + "README.md)",
      "", "## פרטי מאגר",
      "- בעלים: cohenamos07", "- מאגר: MedicalPilot", "- ענף: main"
    );

    const ok = devSync_pushRawToGitHub("INDEX.md", lines.join("\n"), token);
    if (ok) Logger.log("[DevSyncInspector] INDEX.md עודכן.");
    return ok;
  } catch (e) {
    Logger.log("[DevSyncInspector] devSync_generateAndPushIndex: " + e.toString());
    return false;
  }
}

// ════════════════════════════════════════════════════════════════════
// ניקוי jsDelivr
// ════════════════════════════════════════════════════════════════════

function devSync_purgeJsDelivr() {
  try {
    const r = UrlFetchApp.fetch(
      "https://purge.jsdelivr.net/gh/cohenamos07/MedicalPilot@main/INDEX.md",
      { method: "get", muteHttpExceptions: true }
    );
    return r.getResponseCode() === 200;
  } catch (e) { return false; }
}

// ════════════════════════════════════════════════════════════════════
// דחיפה לגיטהאב
// ════════════════════════════════════════════════════════════════════

function devSync_pushRawToGitHub(filePath, content, token) {
  try {
    const url     = "https://api.github.com/repos/cohenamos07/MedicalPilot/contents/" + filePath;
    const headers = { "Authorization": "token " + token, "Accept": "application/vnd.github.v3+json" };
    let   sha     = null;
    const getRes  = UrlFetchApp.fetch(url, { method: "get", headers: headers, muteHttpExceptions: true });
    if (getRes.getResponseCode() === 200) sha = JSON.parse(getRes.getContentText()).sha;

    const payload = {
      message: "Auto-update from DevSyncInspector",
      content: Utilities.base64Encode(content, Utilities.Charset.UTF_8),
      branch:  "main"
    };
    if (sha) payload.sha = sha;

    const putRes = UrlFetchApp.fetch(url, {
      method: "put", headers: headers,
      contentType: "application/json",
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const code = putRes.getResponseCode();
    return (code === 200 || code === 201);
  } catch (e) {
    Logger.log("[DevSyncInspector] devSync_pushRawToGitHub: " + e.toString());
    return false;
  }
}

// ════════════════════════════════════════════════════════════════════
// מפת קבצי עורך — כולל HTML
// ════════════════════════════════════════════════════════════════════

function devSync_getEditorFilesMap(scriptId) {
  const map = {};
  // [Task #302] scriptId — פרמטר רשות; ריק = הפרויקט הראשי. כל רשומה שומרת את מזהה הפרויקט שלה
  const targetScriptId = scriptId || DEV_SYNC_SCRIPT_ID;
  try {
    const response = UrlFetchApp.fetch(
      "https://script.googleapis.com/v1/projects/" + targetScriptId + "/content",
      { method: "get", headers: { "Authorization": "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }
    );
    // [Task #238] כשל בקריאה מוחזר כ-null, כדי שלא ייראה כמו עורך ריק
    if (response.getResponseCode() !== 200) {
      Logger.log("devSync_getEditorFilesMap: קוד " + response.getResponseCode());
      return null;
    }
    (JSON.parse(response.getContentText()).files || []).forEach(function(file) {
      const isGs   = file.type === "SERVER_JS" && file.name;
      const isHtml = file.type === "HTML"       && file.name;
      if (!isGs && !isHtml) return;
      if (DEV_SYNC_EXCLUDED.indexOf(file.name) !== -1) return;
      const source = file.source || "";
      map[file.name] = {
        versionLine: devSync_extractVersionLine(source),
        impactsText: devSync_extractImpactsText(source, !!isHtml),
        source:      source,
        isHtml:      !!isHtml,
        scriptId:    targetScriptId
      };
    });
  } catch (e) { Logger.log("devSync_getEditorFilesMap: " + e.toString()); return null; }
  return map;
}

// ════════════════════════════════════════════════════════════════════
// מפת קבצי גיטהאב — כולל HTML
// ════════════════════════════════════════════════════════════════════

// [Task #238] editorMap — פרמטר רשות: קובץ שטביעת האצבע שלו בגיט זהה לקובץ בעורך לא מורד — התוכן נלקח מהעורך
function devSync_getGitFilesMap(gitFolder, editorMap) {
  const map = {};
  // [Task #302] gitFolder — פרמטר רשות; ריק = תיקיית הפרויקט הראשי (src/infrastructure)
  const targetFolder = gitFolder || DEV_SYNC_GIT_FOLDER;
  try {
    const token   = PropertiesService.getScriptProperties().getProperty('GITHUB_PAT');
    if (!token) return null;   // [Task #238] כשל = null; תיקייה שעוד לא קיימת בגיט (404) = ריק
    const headers = { "Authorization": "token " + token, "Accept": "application/vnd.github.v3+json" };
    const listRes = UrlFetchApp.fetch(
      "https://api.github.com/repos/cohenamos07/MedicalPilot/contents/" + targetFolder,
      { method: "get", headers: headers, muteHttpExceptions: true }
    );
    if (listRes.getResponseCode() === 404) return map;
    if (listRes.getResponseCode() !== 200) {
      Logger.log("devSync_getGitFilesMap: קוד " + listRes.getResponseCode());
      return null;
    }

    const toFetch = [];
    JSON.parse(listRes.getContentText()).forEach(function(item) {
      if (item.type !== "file") return;
      const isGs   = item.name.match(/\.gs$/i);
      const isHtml = item.name.match(/\.html$/i);
      if (!isGs && !isHtml) return;
      const nameWithoutExt = item.name.replace(/\.(gs|html)$/i, "");
      if (DEV_SYNC_EXCLUDED.indexOf(nameWithoutExt) !== -1) return;
      const editorInfo = (editorMap && editorMap[nameWithoutExt]) || null;
      const entry = { path: item.path, isHtml: !!isHtml, gitFolder: targetFolder, source: "", unread: false, sameSha: false };
      map[nameWithoutExt] = entry;
      if (editorInfo && item.sha && devSync_gitBlobSha(editorInfo.source) === item.sha) {
        entry.source  = editorInfo.source;
        entry.sameSha = true;
      } else {
        toFetch.push(entry);
      }
    });

    const contents = devSync_fetchGitFiles(toFetch.map(function(e) { return e.path; }), token);
    toFetch.forEach(function(entry, i) {
      if (contents[i] === null) entry.unread = true;
      else entry.source = contents[i];
    });
    Object.keys(map).forEach(function(name) {
      map[name].versionLine = devSync_extractVersionLine(map[name].source);
      map[name].impactsText = devSync_extractImpactsText(map[name].source, map[name].isHtml);
    });
  } catch (e) { Logger.log("devSync_getGitFilesMap: " + e.toString()); return null; }
  return map;
}

// ════════════════════════════════════════════════════════════════════
// שליפת תוכן קובץ מגיטהאב
// ════════════════════════════════════════════════════════════════════

// מחזיר null בכשל (ולא טקסט ריק), כדי שכשל לא ייראה כמו קובץ ריק
function devSync_fetchGitFileContent(filePath, token) {
  try {
    const request = devSync_gitContentRequest(filePath, token);
    const url     = request.url;
    delete request.url;
    return devSync_decodeGitContent(UrlFetchApp.fetch(url, request));
  } catch (e) { Logger.log("devSync_fetchGitFileContent: " + filePath + ": " + e.toString()); }
  return null;
}

function devSync_gitContentRequest(filePath, token) {
  return {
    url: DEV_SYNC_GITHUB_API_BASE + filePath,
    method: "get",
    headers: { "Authorization": "token " + token, "Accept": "application/vnd.github.v3+json" },
    muteHttpExceptions: true
  };
}

function devSync_decodeGitContent(response) {
  if (response.getResponseCode() !== 200) return null;
  return Utilities.newBlob(
    Utilities.base64Decode(JSON.parse(response.getContentText()).content)
  ).getDataAsString();
}

// [Task #238] הורדת כמה קבצים במקביל, וניסיון שני בנפרד לכל קובץ שנכשל. תוצאה לפי סדר הנתיבים; null = לא נקרא
function devSync_fetchGitFiles(paths, token) {
  if (paths.length === 0) return [];
  const startedAt = Date.now();
  let   contents  = paths.map(function() { return null; });
  try {
    const responses = UrlFetchApp.fetchAll(paths.map(function(p) { return devSync_gitContentRequest(p, token); }));
    contents = responses.map(function(response) {
      try { return devSync_decodeGitContent(response); } catch (e) { return null; }
    });
  } catch (e) { Logger.log("devSync_fetchGitFiles: " + e.toString()); }

  return contents.map(function(content, i) {
    if (content !== null || Date.now() - startedAt > DEV_SYNC_RETRY_BUDGET_MS) return content;
    return devSync_fetchGitFileContent(paths[i], token);
  });
}

// טביעת האצבע של גיט לקובץ: SHA-1 על "blob <אורך בבתים>\0" ואחריו התוכן ב-UTF-8
function devSync_gitBlobSha(source) {
  try {
    const body   = Utilities.newBlob(source || "").getBytes();
    const header = Utilities.newBlob("blob " + body.length).getBytes().concat([0]);
    return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, header.concat(body)).map(function(b) {
      return ("0" + ((b + 256) % 256).toString(16)).slice(-2);
    }).join("");
  } catch (e) {
    Logger.log("devSync_gitBlobSha: " + e.toString());
    return "";   // בלי טביעת אצבע — הקובץ יורד כרגיל
  }
}

// ════════════════════════════════════════════════════════════════════
// חילוץ שורת @version
// ════════════════════════════════════════════════════════════════════

function devSync_extractVersionLine(source) {
  if (!source) return "";
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes("@version")) return lines[i].trim();
  }
  return "";
}

// ════════════════════════════════════════════════════════════════════
// חילוץ @impacts — gs וHTML
// ════════════════════════════════════════════════════════════════════

function devSync_extractImpactsText(source, isHtml) {
  if (!source) return "";
  const lines   = source.split(/\r?\n/);
  const result  = [];
  let capturing = false;

  if (isHtml) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes("@impacts")) {
        capturing = true;
        result.push(line.replace(/<!--/, "").replace(/@impacts/, "").trim());
        continue;
      }
      if (capturing) {
        if (line.includes("-->")) { const c = line.replace(/-->/, "").trim(); if (c) result.push(c); break; }
        result.push(line.trim());
      }
    }
  } else {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes("@impacts")) {
        capturing = true;
        result.push(line.replace(/@impacts/, "").replace(/^\s*\*\s*/, "").trim());
        continue;
      }
      if (capturing) {
        const t = line.trim();
        if (t.startsWith("*") && !t.startsWith("*/")) result.push(t.replace(/^\*\s*/, "").trim());
        else break;
      }
    }
  }
  return result.filter(Boolean).join("\n");
}

// ════════════════════════════════════════════════════════════════════
// פירוק שורת גרסה
// ════════════════════════════════════════════════════════════════════

function devSync_parseVersionParts(versionLine) {
  if (!versionLine) return { version: "", updated: "", service: "" };
  const parts = versionLine.split("|");
  return {
    version: parts[0] ? parts[0].replace(/@version/i, "").replace(/[*/]/g, "").trim() : "",
    updated: parts[1] ? parts[1].replace(/@updated/i, "").replace(/[*/]/g, "").trim() : "",
    service: parts[2] ? parts[2].replace(/@service/i, "").replace(/[*/]/g, "").trim() : ""
  };
}

// ════════════════════════════════════════════════════════════════════
// חילוץ תאריך להשוואה
// ════════════════════════════════════════════════════════════════════

function devSync_extractDate(versionLine) {
  if (!versionLine) return null;
  try {
    const match = versionLine.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
    if (!match) return null;
    return new Date(
      parseInt(match[3], 10), parseInt(match[2], 10) - 1, parseInt(match[1], 10),
      match[4] ? parseInt(match[4], 10) : 0,
      match[5] ? parseInt(match[5], 10) : 0, 0
    );
  } catch (e) { return null; }
}

// ════════════════════════════════════════════════════════════════════
// פתיחת גיליון
// ════════════════════════════════════════════════════════════════════

function devSync_OpenSheet() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DEV_SYNC_SHEET_NAME);
  if (sheet) ss.setActiveSheet(sheet);
}
function devSync_BackupCodeToRow70Dynamic(sheet, fileName, scriptId) {
  try {
    if (!sheet || !fileName || fileName === "") return;

    // 1. איתור דינמי של העמודה המתאימה לפי כותרות שורה 4
    var startColumnIndex = sheet.getRange("P4").getColumnIndex();
    var lastColumn = sheet.getLastColumn();
    var targetColumnIndex = -1;

    // סריקת שורה 4 החל מעמודה P לחפש התאמה לשם הקובץ
    for (var col = startColumnIndex; col <= lastColumn; col++) {
      var headerValue = sheet.getRange(4, col).getValue();
      if (headerValue === fileName || headerValue === fileName.replace(".gs", "").replace(".html", "")) {
        targetColumnIndex = col;
        break;
      }
    }

    // אם לא נמצאה התאמה מדויקת, נחפש בשורה 5 (שם הספרייה הכללי) כגיבוי
    if (targetColumnIndex === -1) {
      for (var col = startColumnIndex; col <= lastColumn; col++) {
        var libValue = sheet.getRange(5, col).getValue();
        if (libValue && (fileName.indexOf(libValue) !== -1 || libValue.indexOf(fileName) !== -1)) {
          targetColumnIndex = col;
          break;
        }
      }
    }

    // 2. במידה ונמצאה עמודה מתאימה - שליפת הקוד וכתיבתו לשורה 70 ואילך
    if (targetColumnIndex !== -1) {
      // [v3.4] Task 95 — ScriptApp.getResource אינה קיימת ב-Apps Script API
      // (הייתה נכשלת בשקט תמיד). משתמשים ב-devSync_getEditorFilesMap
      // הקיימת — כבר קוראת קוד מלא מהעורך דרך Apps Script REST API,
      // כבר נבדקת ועובדת (נקראת גם ממקומות אחרים בקובץ זה).
      // [Task #302] scriptId — הפרויקט של השורה; ריק = הפרויקט הראשי
      var filesMap  = devSync_getEditorFilesMap(scriptId) || {};
      var fileEntry = filesMap[fileName];

      if (fileEntry && fileEntry.source) {
        var fileContent = fileEntry.source;

        // [הרחבה, Task #199] מגבלת תא בודד ב-Google Sheets (~50,000 תווים) —
        // פיצול כללי ל-N חלקים (לא רק 2 קשיח), נכתבים לשורות עוקבות באותה
        // עמודה, החל מ-DEV_SYNC_BACKUP_ROW_START. פותר גם קבצים גדולים
        // עתידיים, לא רק את שני הקבצים הידועים כיום שחורגים (COLUMN_MAP.gs,
        // S11_QArun.gs).
        var chunks = [];
        for (var i = 0; i < fileContent.length; i += DEV_SYNC_BACKUP_CELL_MAX_CHARS) {
          chunks.push(fileContent.substring(i, i + DEV_SYNC_BACKUP_CELL_MAX_CHARS));
        }
        if (chunks.length === 0) chunks.push("");

        for (var c = 0; c < chunks.length; c++) {
          var chunkCell = sheet.getRange(DEV_SYNC_BACKUP_ROW_START + c, targetColumnIndex);
          chunkCell.setValue(chunks[c]);
          // [תיקון, Task #199] setWrapStrategy מבודד ב-try/catch משלו —
          // נמצא בבדיקה חיה שיכול להיכשל (Cannot read properties of
          // undefined (reading 'CLIP')) ולעצור את כל הלולאה באמצע, ולגרום
          // לחלקים הבאים לא להיכתב כלל. עכשיו כשל בעיצוב לא עוצר את כתיבת
          // התוכן של שאר החלקים.
          try {
            chunkCell.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP); // [Task #305]
          } catch (wrapErr) {
            Logger.log("משימה 199: setWrapStrategy נכשל בחלק " + c + " עבור " + fileName + ": " + wrapErr.message);
          }
        }

        // ניקוי שאריות מהרצה קודמת (אם הקובץ התכווץ ופחות חלקים נדרשים כעת) —
        // עד 10 שורות ביטחון מעבר לחלק האחרון בשימוש בפועל כיום
        var staleRowsToCheck = 10;
        for (var s = 0; s < staleRowsToCheck; s++) {
          var staleRow  = DEV_SYNC_BACKUP_ROW_START + chunks.length + s;
          var staleCell = sheet.getRange(staleRow, targetColumnIndex);
          if (staleCell.getValue() === "") break;
          staleCell.setValue("");
        }

        Logger.log("משימה 95/199: קוד מקור מלא עבור " + fileName + " נכתב ב-" +
                    chunks.length + " חלק/ים, עמודה " + targetColumnIndex +
                    ", החל משורה " + DEV_SYNC_BACKUP_ROW_START + ".");
      } else {
        Logger.log("משימה 95: לא נמצא תוכן קוד עבור " + fileName + " ב-devSync_getEditorFilesMap.");
      }
    } else {
      Logger.log("משימה 95: לא נמצאה עמודה מתאימה בשורה 4 או 5 עבור הקובץ " + fileName);
    }

  } catch (err) {
    Logger.log("שגיאה במשימה 95 בגיבוי דינמי עבור " + fileName + ": " + err.message);
  }
}