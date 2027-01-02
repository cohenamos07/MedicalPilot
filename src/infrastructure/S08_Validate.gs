/**
 * MedicalPilot — S08_Validate.gs
 * @file        S08_Validate.gs
 * @version 1.3.0 | @updated 02/01/2027 20:45 | @service S08
 * @git https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S08_Validate.gs
 * @description שער מ4 (כפולים) לשורות "עבר סיווג", וחלון האימות: תור Claude (אישור / תיקון ערכים), למידה ומחיקה
 *              מבוקרת. שורה תקינה ← "מאושר" (כניסה ל-S09); כפול / גרסה ← "ממתין ל-Claude".
 *              תלויות: S08_Sidebar.html, COLUMN_MAP.gs (SHEET_CONFIG), Drive API.
 *              COLUMN_MAP._medDate_normalizeDate (Task #178, v1.0.33).
 *              שער מ4 — כפולים לפי תוכן (_s08_contentDupGate, מופעל מ-_s08_gateRow): שורה או אצווה.
 *              וטו תאריך / מזהה שונה; מזהה נפוץ (כמו ת"ז) לא נחשב;
 *              השוואת טקסטי מתאם הקלט (S06) לפי מספרים, מילים ורצף שורות → "כפול" או "גרסה".
 *              מסמך שיש לו אירועים ביומן הרפואי או הביטוחי — לא נמחק (_s08_eventCounts), גם במחיקה המרוכזת.
 * @callers     runS08ViewIcon (ViewEngine.gs, אייקון "S08 כפולים ותור Claude" בעמודה O בניהול_מיילים) | S08_Sidebar.html
 *              _s08_gateIdentity, _s08_eventCounts — גם S09
 * @functions   showMainSidebar, _s08_getRowData, s08_loadRowData,
 *              s08_loadRowByNumber, s08_highlightActiveRow,
 *              s08_findDuplicateInSheet, s08_findLearningDuplicate,
 *              s08_fetchTxtContent, s08_getDuplicateRowData,
 *              _s08_fetchTxtWordCount, s08_cancelDuplicateFlag,
 *              s08_approve, s08_updateAndLearn, s08_learnOnly,
 *              _s08_saveToLearning, s08_delete,
 *              _s08_trashDriveFile, _s08_getDuplicateRowNumber,
 *              s08_deleteApproved, s08_fixReferencesAfterDelete,
 *              s08_previewApprovedForDeletion, s08_cancelLogoEmptyFlag,
 *              s08_cancelCorruptedTextFlag, s08_confirmLogoEmptyFlag,
 *              s08_resetCorruptedTextForReconvert,
 *              S08_DUP (קבוע), _s08_identCommon, _s08_identInText, _s08_tokenSets, _s08_jaccard, _s08_contentDupGate,
 *              S08_RUN (קבוע), _s08_gateIdentity, _s08_isGateRow, _s08_identCommonInSheet, _s08_rowDate, _s08_rowIdentifier,
 *              _s08_compareText, _s08_sameDateRows, _s08_dupPlan, _s08_dupCheck, _s08_gateRow, _s08_gateBatch,
 *              _s08_gateActiveRow, _s08_isNewPathRow, _s08_formatDateForDisplay,
 *              S08_QUEUE (קבוע), _s08_isQueueRow, _s08_validDate, _s08_queuePlan, s08_resolveQueue, _s08_eventCounts
 * @changes     [v1.3.0] Task #197 — הגנת המחיקה כוללת את היומן הביטוחי; שעת האישור לפי שעון ישראל
 */

// ══════════════════════════════════════════════════════════════════
// נקודת כניסה — פתיחת חלון אימות
// ══════════════════════════════════════════════════════════════════

function showMainSidebar() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ניהול_מיילים");

  if (!sheet) {
    SpreadsheetApp.getUi().alert("שגיאה: גליון 'ניהול_מיילים' לא נמצא.");
    return;
  }

  const row = sheet.getActiveCell().getRow();

  if (row < 2) {
    SpreadsheetApp.getUi().alert("⚠️ נא לעמוד על שורת נתונים (לא על הכותרת).");
    return;
  }

  // [Task #293 — שלב ד] שורה חדשה במצב "עבר סיווג" — עוד לא עברה את שער הכפולים (מ4): מריצים אותו במקום החלון
  if (row >= SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW &&
      _s08_isGateRow(sheet.getRange(row, 1, 1, 27).getValues()[0])) {
    _s08_gateActiveRow(sheet, row);
    return;
  }

  // [#293] שורה מהמסלול החדש (ראו _s08_isNewPathRow) — נפתחת בלי תנאי ה-TXT והסטטוס
  // של המסלול הישן. בחלון מותרים בה רק מחיקה וביטול חשד כפילות (החסימה בצד השרת).
  const isNewPath = _s08_isNewPathRow(sheet, row);

  const txtUrl = sheet.getRange(row, 24).getValue();
  if (!isNewPath && (!txtUrl || txtUrl.toString().trim() === "")) {
    SpreadsheetApp.getUi().alert(
      "⛔ לא נמצא קובץ טקסט לשורה זו (עמודה X ריקה).\n" +
      "יש להריץ קודם את שירות S06 — המרה ל-TXT."
    );
    return;
  }
  // [v1.0.11] Task 74 — בדיקת תנאי כניסה: Pipeline_Status חייב להיות "עבר סיווג"
  // [v1.0.14] Task 106 — הורחב לקבל גם "חולץ מלא": ערך שבפועל שייך לעמודה N
  // (Extraction_Status, לפי COLUMN_MAP.gs) אך נמצא בשורות ישנות גם ב-M —
  // תנאי הכניסה חסם אותן שגוי למרות שהן מוכנות לאימות ידני בפועל.
  const pipelineStatus = sheet.getRange(row, 13).getValue() || "";
  const isReadyForS08  = (pipelineStatus === "עבר סיווג" ||
                          pipelineStatus === "חולץ מלא" ||
                          pipelineStatus === "מאושר");
  if (!isNewPath && !isReadyForS08) {
    SpreadsheetApp.getUi().alert(
      "⛔ שורה זו אינה מוכנה לאימות ידני.\n" +
      "סטטוס נדרש: עבר סיווג / חולץ מלא / מאושר | סטטוס נוכחי: " + (pipelineStatus || "ריק") + "\n" +
      "יש להריץ קודם את שירות S07 — סיווג מסמכים."
    );
    return;
  }

  const rowData = _s08_getRowData(sheet, row);

  PropertiesService.getScriptProperties().setProperty(
    "S08_CURRENT_ROW_DATA",
    JSON.stringify({ row: row, data: rowData })
  );

  s08_highlightActiveRow(row);

  // [v1.0.6-ד] Dialog מוגדל ל-1100×750
  const html = HtmlService
    .createTemplateFromFile("S08_Sidebar")
    .evaluate()
    .setWidth(1100)
    .setHeight(750)
    .setTitle("S08 — אימות ידני");

  // [v1.0.22] Task 147 — כותרת קבועה, ללא מספר שורה (ראו @changes בכותרת הקובץ)
  SpreadsheetApp.getUi().showModalDialog(html, "🔍 אימות ידני — S08");
}

// ══════════════════════════════════════════════════════════════════
// [#293] זיהוי שורה מהמסלול החדש — עברה את שערים מ2-מ3 (gate בתעודת הזהות, Z), או
// שחולצה לפני חיבור השערים (X ריק ו-Z מלא — שורות 90-108), או שממתינה בתור Claude (גם לפני שיש לה Z).
// שורות ישנות שקיבלו תעודת זהות (origin "S06_TXT") — יש להן X ואין gate, ולכן אינן נתפסות.
// ══════════════════════════════════════════════════════════════════

function _s08_isNewPathRow(sheet, row) {
  const txtUrl   = (sheet.getRange(row, 24).getValue() || "").toString().trim();
  const identity = (sheet.getRange(row, 26).getValue() || "").toString().trim();
  return _s08_isQueueRow(sheet, row) || _s08_gateIdentity(identity) !== null || (!txtUrl && identity !== "");
}
// ══════════════════════════════════════════════════════════════════
// שליפת נתוני שורה
// ══════════════════════════════════════════════════════════════════

function _s08_getRowData(sheet, row) {
  const fileId    = (sheet.getRange(row, 1).getValue()  || "").toString().trim();
  const sourceUrl = (sheet.getRange(row, 23).getValue() || "").toString().trim() ||
                    (fileId ? "https://drive.google.com/file/d/" + fileId + "/view" : "");
  // [Task #293 רכיב 3] "חשוד כלוגו" אינו חשד כפילות — מוצג בכרטיס תור Claude ולא בהשוואת מסמכים
  const flagR  = (sheet.getRange(row, 18).getValue() || "").toString().trim();
  const isLogo = flagR.indexOf(S08_QUEUE.LOGO_FLAG) === 0 && flagR.indexOf("חשוד כלוגו/ריק") !== 0;

  return {
    row:            row,
    fileId:         fileId,
    docTitle:       sheet.getRange(row, 9).getValue()  || "",
    docIssuer:      sheet.getRange(row, 10).getValue() || "",
    docDate:        _s08_formatDateForDisplay(sheet.getRange(row, 11).getValue()),
    docCategory:    sheet.getRange(row, 12).getValue() || "",
    pipelineStatus: sheet.getRange(row, 13).getValue() || "",
    fileSize:       sheet.getRange(row, 16).getValue() || "",
    complexity:     sheet.getRange(row, 17).getValue() || "",
    duplicateFlag:  isLogo ? "" : flagR,
    // [Task #293 רכיב 3] נתוני תור Claude — לכרטיס הסיבה בחלון
    isQueue:        _s08_isQueueRow(sheet, row),
    queueCode:      isLogo ? "LOGO_DOUBT" : (sheet.getRange(row, 19).getValue() || "").toString().trim(),
    queueDetail:    (sheet.getRange(row, 20).getValue() || "").toString().trim(),
    // [v1.0.26] Task 155(ב) — qaStatus (U, 21) היה חסר לגמרי; ה-Sidebar
    // לא ידע שקיים חשד E25/E31 על השורה. נדרש להצגת qa-warning-card.
    qaStatus:       sheet.getRange(row, 21).getValue() || "",
    sourceUrl:      sourceUrl,
    txtUrl:         sheet.getRange(row, 24).getValue() || ""
  };
}

// ══════════════════════════════════════════════════════════════════
// קריאה מה-HTML — טעינת נתוני השורה הנוכחית
// ══════════════════════════════════════════════════════════════════

function s08_loadRowData() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty("S08_CURRENT_ROW_DATA");
    if (!raw) return null;
    const parsed  = JSON.parse(raw);
    const ss      = SpreadsheetApp.getActiveSpreadsheet();
    const sheet   = ss.getSheetByName("ניהול_מיילים");
    const lastRow = sheet ? sheet.getLastRow() : 9999;
    const noTxt   = !parsed.data.txtUrl;
    return {
      row:     parsed.row,
      data:    parsed.data,
      lastRow: lastRow,
      noTxt:   noTxt
    };
  } catch (e) {
    Logger.log("s08_loadRowData: " + e.message);
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// ניווט דינמי — טעינת שורה לפי מספר
// ══════════════════════════════════════════════════════════════════

function s08_loadRowByNumber(rowNum, skipDirection, includeDuplicates, queueOnly) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (!sheet) return { error: true, msg: "גליון 'ניהול_מיילים' לא נמצא" };

    const lastRow = sheet.getLastRow();

    if (rowNum < 2 || rowNum > lastRow) {
      return { error: true, msg: "שורה " + rowNum + " מחוץ לטווח (2–" + lastRow + ")" };
    }

    let targetRow = rowNum;

    // [Task #293 רכיב 3] queueOnly (תיבת "רק תור Claude") — הבא/הקודם עוצרים רק בשורות "ממתין ל-Claude"
    const queueNav = queueOnly === true && (skipDirection === 1 || skipDirection === -1);
    if (queueNav) {
      const statuses = sheet.getRange(1, 13, lastRow, 1).getValues();
      while (targetRow >= 2 && targetRow <= lastRow &&
             (statuses[targetRow - 1][0] || "").toString().trim() !== S08_RUN.STATUS_DOUBT) {
        targetRow += skipDirection;
      }
      if (targetRow < 2 || targetRow > lastRow) {
        return { error: true, msg: "אין עוד שורות \"" + S08_RUN.STATUS_DOUBT + "\" בכיוון זה" };
      }
    }

    // [v1.0.13] Task 111 — בניווט Prev/Next (skipDirection=1 או -1 בלבד)
    // מדלגים על שורות שR שלהן מתחיל ב"כפול מאושר" (זיהוי S07 מבוסס תוכן) —
    // אין טעם באימות ידני לזוג כפול. קפיצה ידנית (jumpToRow, ללא skipDirection)
    // תמיד טוענת את השורה המבוקשת במדויק, בלי דילוג.
    // [Task 166] includeDuplicates=true (checkbox "כלול כפולים" בסיידבר)
    // מבטל את הדילוג האוטומטי — כל שורה נטענת, כולל "כפול מאושר".
    // ברירת מחדל (undefined/false) שומרת על ההתנהגות המקורית (Task 111).
    if (!queueNav && (skipDirection === 1 || skipDirection === -1) && !includeDuplicates) {
      while (targetRow >= 2 && targetRow <= lastRow) {
        const rText = (sheet.getRange(targetRow, 18).getValue() || "").toString().trim();
        if (rText.indexOf("כפול מאושר") !== 0) break;
        targetRow += skipDirection;
      }
      if (targetRow < 2 || targetRow > lastRow) {
        return { error: true, msg: "אין עוד שורות זמינות לאימות בכיוון זה (כל השורות הנותרות מסומנות ככפול מאושר)" };
      }
    }

    const rowData = _s08_getRowData(sheet, targetRow);
    const noTxt   = !rowData.txtUrl;

    PropertiesService.getScriptProperties().setProperty(
      "S08_CURRENT_ROW_DATA",
      JSON.stringify({ row: targetRow, data: rowData })
    );

    s08_highlightActiveRow(targetRow);

    return {
      row:     targetRow,
      data:    rowData,
      lastRow: lastRow,
      noTxt:   noTxt
    };
  } catch (e) {
    Logger.log("s08_loadRowByNumber: " + e.message);
    return { error: true, msg: e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// סימון שורה פעילה בגליון — עמודה A
// ══════════════════════════════════════════════════════════════════

function s08_highlightActiveRow(row) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (!sheet) return;

    const lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      sheet.getRange(2, 1, lastRow - 1, 1).setBackground(null);
    }

    // [v1.0.14] Task 105 — setActiveRange נכשל (שגיאה גנרית/ריקה בצד
    // הלקוח) כשהשורה מוסתרת ע"י מסנן (filter) פעיל בגליון — מגבלה ידועה
    // של Sheets API. בודקים מראש ומדלגים על ההדגשה החזותית אם השורה
    // מוסתרת — אין אובדן מידע: המשתמש לא רואה אותה בגליון ממילא, וה-
    // Sidebar עצמו ממשיך להציג את הנתונים כרגיל (row/data כבר הוחזרו).
    if (sheet.isRowHiddenByFilter(row)) {
      Logger.log("[S08] s08_highlightActiveRow — שורה " + row + " מוסתרת ע\"י מסנן, מדלג על setActiveRange.");
      return;
    }

    sheet.getRange(row, 1).setBackground("#bbdefb");
    sheet.setActiveRange(sheet.getRange(row, 1));
  } catch (e) {
    Logger.log("s08_highlightActiveRow: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// [v1.0.9] חיפוש שורה כפולה ישירות בגיליון ניהול_מיילים
// ══════════════════════════════════════════════════════════════════

function s08_findDuplicateInSheet(issuer, category, currentRow) {
  try {
    if (!issuer || !category) return null;
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (!sheet) return null;
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return null;
    const issuerVals   = sheet.getRange(2, 10, lastRow - 1, 1).getValues();
    const categoryVals = sheet.getRange(2, 12, lastRow - 1, 1).getValues();
    for (let i = 0; i < issuerVals.length; i++) {
      const rowNum = i + 2;
      if (rowNum === currentRow) continue;
      if (
        issuerVals[i][0].toString().trim()   === issuer.trim()   &&
        categoryVals[i][0].toString().trim() === category.trim()
      ) {
        return { dupRow: rowNum };
      }
    }
    return null;
  } catch (e) {
    Logger.log("s08_findDuplicateInSheet: " + e.message);
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// [v1.0.9] חיפוש כפול אוטומטי בגיליון דוגמאות_למידה לפי מנפיק+קטגוריה
// ══════════════════════════════════════════════════════════════════

function s08_findLearningDuplicate(issuer, category) {
  try {
    const ss         = SpreadsheetApp.getActiveSpreadsheet();
    const learnSheet = ss.getSheetByName("דוגמאות_למידה");
    if (!learnSheet) return null;

    // [Task 154] תיקון באג שורש: FIRST_DATA_ROW (5) במקום "2" קשיח.
    // לאחר מיגרציית Task 154 (הזזת נתונים 1→4 ב-COLUMN_MAP.gs), שורה 2
    // היא שורת הקפאה — לא נתונים. זהה לתיקון ב-_getLearningExamples_S07
    // (S07_Classify.gs, Task 156).
    const firstDataRow = SHEET_CONFIG["דוגמאות_למידה"].FIRST_DATA_ROW;
    const lastRow = learnSheet.getLastRow();
    if (lastRow < firstDataRow) return null;

    const numRows  = lastRow - firstDataRow + 1;
    const existing = learnSheet.getRange(firstDataRow, 1, numRows, 3).getValues();
    for (let i = 0; i < existing.length; i++) {
      if (
        existing[i][1] && existing[i][2] &&
        existing[i][1].toString().trim() === (issuer   || "").trim() &&
        existing[i][2].toString().trim() === (category || "").trim()
      ) {
        return {
          dupRow:          i + firstDataRow,
          matchedIssuer:   existing[i][1].toString().trim(),
          matchedCategory: existing[i][2].toString().trim()
        };
      }
    }
    return null;
  } catch (e) {
    Logger.log("s08_findLearningDuplicate: " + e.message);
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// [v1.0.6-א] שליפת תוכן קובץ TXT דרך GAS — עוקף הרשאת iframe
// ══════════════════════════════════════════════════════════════════

function s08_fetchTxtContent(txtUrl) {
  try {
    if (!txtUrl) return { success: false, msg: "אין כתובת TXT" };

    // שליפת File ID מהכתובת
    let fileId = null;
    const m1 = txtUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (m1) fileId = m1[1];
    const m2 = txtUrl.match(/id=([a-zA-Z0-9_-]+)/);
    if (m2) fileId = m2[1];

    if (!fileId) {
      // ניסיון לקרוא ישירות כ-URL
      const resp = UrlFetchApp.fetch(txtUrl, { muteHttpExceptions: true });
      if (resp.getResponseCode() === 200) {
        return { success: true, content: resp.getContentText("UTF-8") };
      }
      return { success: false, msg: "לא ניתן לשלוף את הקובץ" };
    }

    // קריאה דרך Drive API
    const file    = DriveApp.getFileById(fileId);
    const content = file.getBlob().getDataAsString("UTF-8");
    return { success: true, content: content };

  } catch (e) {
    Logger.log("s08_fetchTxtContent: " + e.message);
    return { success: false, msg: "שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [v1.0.15] Task — שליפת מספר מילים מתוך כותרת קובץ TXT (לחיזוק חשד כפילות)
// אותה שיטת שליפה כמו _qa_fetchTxtWordCount_E25 ב-S11_QArun.gs, לעקביות
// ══════════════════════════════════════════════════════════════════
function _s08_fetchTxtWordCount(txtUrl) {
  try {
    if (!txtUrl) return null;
    let fileId = null;
    const m1 = txtUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (m1) fileId = m1[1];
    const m2 = txtUrl.match(/id=([a-zA-Z0-9_-]+)/);
    if (m2) fileId = m2[1];
    if (!fileId) return null;

    const content = DriveApp.getFileById(fileId).getBlob().getDataAsString("UTF-8");
    const match   = content.match(/מספר_מילים:\s*(\d+)/);
    return match ? parseInt(match[1], 10) : null;
  } catch (e) {
    Logger.log("_s08_fetchTxtWordCount: " + e.message);
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════
// שליפת נתוני שורת כפול להשוואה
// ══════════════════════════════════════════════════════════════════

function s08_getDuplicateRowData(duplicateFlag, currentRow) {
  try {
    if (!duplicateFlag || !currentRow) return null;
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");

    // [v1.0.21] Task 133 — קריאת File_ID מעמודה 27 (Duplicate_Target_FileID)
    // במקום Note על תא R
    const fileId = (sheet.getRange(currentRow, 27).getValue() || "").toString().trim();
    if (!fileId) return null;

    // חיפוש File_ID בעמודה A לקבלת מספר שורה עדכני
    const colA   = sheet.getRange(5, 1, sheet.getLastRow() - 4, 1).getValues();
    const idx    = colA.findIndex(function(r) { return r[0] === fileId; });
    if (idx === -1) return null;
    const actualRow = idx + 5;  // offset: FIRST_DATA_ROW=5 → index 0

    // [v1.0.15] מספר מילים — משורת ה"תאום" וגם משורה הנוכחית, להשוואה ישירה
    const dupTxtUrl     = sheet.getRange(actualRow, 24).getValue()  || "";
    const currentTxtUrl = sheet.getRange(currentRow, 24).getValue() || "";
    const wordCount        = _s08_fetchTxtWordCount(dupTxtUrl);
    const currentWordCount = _s08_fetchTxtWordCount(currentTxtUrl);

    // [v1.0.16] Task 124 — sourceUrl של שורת התאום, לתצוגת שני מסמכי מקור
    // (Task 125). אותה לוגיקת fallback בדיוק כמו ב-_s08_getRowData.
    const dupFileId    = (sheet.getRange(actualRow, 1).getValue() || "").toString().trim();
    const dupSourceUrl = (sheet.getRange(actualRow, 23).getValue() || "").toString().trim() ||
                         (dupFileId ? "https://drive.google.com/file/d/" + dupFileId + "/view" : "");

    return {
      row:               actualRow,
      title:             sheet.getRange(actualRow, 9).getValue()  || "—",
      issuer:            sheet.getRange(actualRow, 10).getValue() || "—",
      fileSize:          sheet.getRange(actualRow, 16).getValue() || "—",
      wordCount:         wordCount !== null ? wordCount : "—",
      currentWordCount:  currentWordCount !== null ? currentWordCount : "—",
      sourceUrl:         dupSourceUrl,
      txtUrl:            dupTxtUrl
    };
  } catch (e) {
    Logger.log("s08_getDuplicateRowData: " + e.message);
    return null;
  }
}
// ══════════════════════════════════════════════════════════════════
// [v1.0.16] Task 124 — ביטול חשד כפילות (סימטרי, בלי מחיקת נתונים)
// ══════════════════════════════════════════════════════════════════

function s08_cancelDuplicateFlag(currentRow, dupRow) {
  try {
    if (!currentRow || !dupRow) {
      return { success: false, msg: "❌ חסרים מספרי שורה" };
    }
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");

    // [v1.0.21] Task 133 — ניקוי R (Duplicate_Flag) + עמודה 27 — בשתי השורות,
    // סימטרית במלואה (במקום R+Note)
    sheet.getRange(currentRow, 18).clearContent();
    sheet.getRange(currentRow, 27).setValue("");
    sheet.getRange(dupRow, 18).clearContent();
    sheet.getRange(dupRow, 27).setValue("");

    // [v1.0.25] Task 155(א) (בקשת עמוס) — כתיבת V (22, QA_Dismiss_Note)
    // בשתי השורות: מונעת לולאת-דגל-חוזר. לפני התיקון, R הריק שנוצר כאן
    // הוא בדיוק התנאי לכניסה של E32 (S11_QArun.gs) ושל
    // _calculateDuplicates_S07 (S07_Classify.gs) — כך שאותה כפילות
    // שנדחתה כרגע הייתה יכולה להיות מזוהה שוב בסריקה/סיווג הבאים.
    const dismissText = "נבדק ידנית — לא רלוונטי (כפול)";
    sheet.getRange(currentRow, 22).setValue(dismissText);
    sheet.getRange(dupRow, 22).setValue(dismissText);

    // [#293] שורה חדשה שסומנה "ממתין ל-Claude" בגלל חשד כפילות — לא נכתבו לה שורות ליומן.
    // עברה את השערים (gate ב-Z) → M="מאושר" (תנאי הכניסה של S09) וניקוי S, T;
    // שורה מהמסלול החדש בלי gate → M ריק, כדי שתעבור את השערים מההתחלה (S05).
    let resetMsg = "";
    if (_s08_isNewPathRow(sheet, currentRow) &&
        (sheet.getRange(currentRow, 13).getValue() || "").toString().trim() === "ממתין ל-Claude") {
      const passedGates = _s08_gateIdentity(sheet.getRange(currentRow, 26).getValue()) !== null;
      sheet.getRange(currentRow, 13).setValue(passedGates ? S08_RUN.STATUS_OK : "");
      sheet.getRange(currentRow, 19).setValue("");
      sheet.getRange(currentRow, 20).setValue("");
      resetMsg = passedGates
        ? " | שורה " + currentRow + " אושרה לחילוץ (S09)"
        : " | שורה " + currentRow + " הוחזרה לתחילת הצנרת — יש להריץ עליה את S05";
    }

    Logger.log("[S08] Task 124/155 — בוטל חשד כפילות בין שורה " + currentRow + " לשורה " + dupRow + " (R+עמודה27 נוקו, V סומנה בשתיהן)." + resetMsg);
    return { success: true, msg: "✅ חשד הכפילות בוטל — R נוקה, V סומנה 'לא רלוונטי' בשתי השורות (" + currentRow + " ו-" + dupRow + ")" + resetMsg };
  } catch (e) {
    Logger.log("[S08] שגיאה ב-s08_cancelDuplicateFlag: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [v1.0.26] Task 155(ב) — ביטול חשד לוגו/ריק (E25) וטקסט פגום (E31)
// אותו עיקרון בדיוק כמו s08_cancelDuplicateFlag (Task 155(א)) —
// כתיבת V (22, QA_Dismiss_Note) מונעת לולאת-דגל-חוזר.
// ══════════════════════════════════════════════════════════════════

function s08_cancelLogoEmptyFlag(row) {
  try {
    if (!row) return { success: false, msg: "❌ חסר מספר שורה" };
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");

    // מנקה את דגל E25 מ-U (מסלול א', שורה חדשה) אם קיים
    const currentU = (sheet.getRange(row, 21).getValue() || "").toString();
    if (currentU.indexOf("E25") !== -1) {
      sheet.getRange(row, 21).clearContent();
    }
    // מנקה את הדגל הישן מ-R (מסלול ב', "חשוד כלוגו/ריק") אם קיים
    const currentR = (sheet.getRange(row, 18).getValue() || "").toString().trim();
    if (currentR === "חשוד כלוגו/ריק") {
      sheet.getRange(row, 18).clearContent();
    }

    // כתיבת V — מונעת מ-E25 לזהות מחדש את אותה שורה בסריקה הבאה
    sheet.getRange(row, 22).setValue("נבדק ידנית — לא רלוונטי (לוגו/ריק)");

    Logger.log("[S08] Task 155(ב) — בוטל חשד לוגו/ריק בשורה " + row + " (U/R נוקו, V סומנה).");
    return { success: true, msg: "✅ חשד לוגו/ריק בוטל בשורה " + row };
  } catch (e) {
    Logger.log("[S08] שגיאה ב-s08_cancelLogoEmptyFlag: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

function s08_cancelCorruptedTextFlag(row) {
  try {
    if (!row) return { success: false, msg: "❌ חסר מספר שורה" };
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");

    // מנקה את דגל E31 מ-U אם קיים (E31 נכתב רק ל-U, אין מסלול R)
    const currentU = (sheet.getRange(row, 21).getValue() || "").toString();
    if (currentU.indexOf("E31") !== -1) {
      sheet.getRange(row, 21).clearContent();
    }

    // כתיבת V — מונעת מ-E31 לזהות מחדש את אותה שורה בסריקה הבאה
    sheet.getRange(row, 22).setValue("נבדק ידנית — לא רלוונטי (טקסט פגום)");

    Logger.log("[S08] Task 155(ב) — בוטל חשד טקסט פגום בשורה " + row + " (U נוקה, V סומנה).");
    return { success: true, msg: "✅ חשד טקסט פגום בוטל בשורה " + row };
  } catch (e) {
    Logger.log("[S08] שגיאה ב-s08_cancelCorruptedTextFlag: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}
// ══════════════════════════════════════════════════════════════════
// [v1.0.29] Tasks 168+169 — "עזרה ראשונה" מ-S08 לחשדות E31/E25, כמקביל
// הפוך לשתי הפונקציות שמעליהן: שם במקום לבטל את החשד — מתקנים בפועל.
// s08_resetCorruptedTextForReconvert (E31): מוחקת את קובץ ה-TXT הפגום
// מ-Drive (משתמשת ב-_s08_trashDriveFile הקיימת, Task 114), מנקה TXT_URL
// ו-Error_Code/Detail, ומחזירה Pipeline_Status ל-"ממתין להמרה ל-TXT" —
// כל תנאי הכניסה של S06._processBatch (תנאים 2/3/4) מתקיימים, כך שהשורה
// תיכנס אוטומטית לתור ההמרה הבא. אינה קוראת ל-S06 ישירות — S06 עדיין
// היחיד שמריץ המרה בפועל, לפי אותה שיטת עבודה קיימת (batch/ידני).
// s08_confirmLogoEmptyFlag (E25): כותבת ישירות ל-R "מאושר למחיקה", כדי
// שהשורה תיכנס לתור s08_deleteApproved הקיים — לא מוחקת בעצמה.
// ══════════════════════════════════════════════════════════════════

function s08_confirmLogoEmptyFlag(row) {
  try {
    if (!row) return { success: false, msg: "❌ חסר מספר שורה" };
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");

    // מנקה את דגל E25 מ-U אם קיים — R לוקח מעתה עדיפות סמנטית
    const currentU = (sheet.getRange(row, 21).getValue() || "").toString();
    if (currentU.indexOf("E25") !== -1) {
      sheet.getRange(row, 21).clearContent();
    }

    // כתיבת R — מסמנת את השורה לתור המחיקה המרוכזת (s08_deleteApproved)
    sheet.getRange(row, 18).setValue("מאושר למחיקה — לוגו/ריק (אושר ידנית)");

    Logger.log("[S08] Task 169 — אושר חשד לוגו/ריק בשורה " + row + " (R סומנה למחיקה, U נוקה).");
    return { success: true, msg: "✅ שורה " + row + " סומנה למחיקה (לוגו/ריק)" };
  } catch (e) {
    Logger.log("[S08] שגיאה ב-s08_confirmLogoEmptyFlag: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

function s08_resetCorruptedTextForReconvert(row) {
  try {
    if (!row) return { success: false, msg: "❌ חסר מספר שורה" };
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");

    // מוחקת את קובץ ה-TXT הפגום מ-Drive (פונקציית עזר קיימת, Task 114)
    const txtUrl   = sheet.getRange(row, 24).getValue();
    const txtTrash = _s08_trashDriveFile(txtUrl);
    if (!txtTrash.success) {
      return { success: false, msg: "❌ מחיקת קובץ TXT מ-Drive נכשלה: " + txtTrash.msg };
    }

    // מנקה TXT_URL — תנאי 2 ב-S06._processBatch (חייב להיות ריק לעיבוד מחדש)
    sheet.getRange(row, 24).clearContent();

    // מחזירה Pipeline_Status לממתין — כדי שתנאי 3 ב-S06._processBatch לא ידלג
    sheet.getRange(row, 13).setValue("ממתין להמרה ל-TXT");

    // מנקה Error_Code/Error_Detail — תנאי 4 ב-S06._processBatch, מונע דילוג
    sheet.getRange(row, 19).clearContent();
    sheet.getRange(row, 20).clearContent();

    // [Task 176] מנקה גם Doc_Title/Doc_Issuer/Doc_Date/Doc_Category/
    // Extraction_Status/Complexity — כל הפלט של S07. שדות אלו עלולים
    // להישאר עם ערכים ישנים/כוזבים (למשל 'לא זוהה'/'חולץ מלא' משריד
    // סיווג קודם שנכשל) עד שS07 ירוץ שוב על ה-TXT החדש (S07 ידני
    // בלבד — לא רץ אוטומטית אחרי S06). בלי הניקוי, השורה נשארת
    // במצב לא-עקבי בין האיפוס לסיווג-מחדש: הטופס ב-S08 מציג נתונים
    // ישנים כאילו הם עדכניים, ו-E27 עלולה לדווח שווא בינתיים.
    sheet.getRange(row, 9).clearContent();  // Doc_Title
    sheet.getRange(row, 10).clearContent(); // Doc_Issuer
    sheet.getRange(row, 11).clearContent(); // Doc_Date
    sheet.getRange(row, 12).clearContent(); // Doc_Category
    sheet.getRange(row, 14).clearContent(); // Extraction_Status
    sheet.getRange(row, 17).clearContent(); // Complexity
    // מנקה את דגל E31 מ-U — כבר לא רלוונטי, S11 יבדוק מחדש אחרי ההמרה
    const currentU = (sheet.getRange(row, 21).getValue() || "").toString();
    if (currentU.indexOf("E31") !== -1) {
      sheet.getRange(row, 21).clearContent();
    }

    Logger.log("[S08] Task 168 — שורה " + row + ": TXT נמחק מ-Drive, Pipeline_Status אופס להמרה מחדש.");
    return { success: true, msg: "✅ TXT נמחק, שורה " + row + " הוחזרה לתור המרת S06" };
  } catch (e) {
    Logger.log("[S08] שגיאה ב-s08_resetCorruptedTextForReconvert: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור 1 — אישור
// ══════════════════════════════════════════════════════════════════

// [#293] הודעת חסימה לשורה מהמסלול החדש — אישור / עדכון / למידה כאן כותבים M="מאושר",
// שמחזיר את השורה לחילוץ הישן (שורות כפולות ביומן), ולמידה לגליון שהמסלול החדש לא קורא.
const S08_NEWPATH_BLOCK_MSG = "⛔ שורה מהצנרת החדשה — הפעולה לא זמינה כאן. בשורה \"ממתין ל-Claude\": \"אישור\" או \"עדכון + למידה\"; " +
                              "שורה שכבר עברה את השערים אינה דורשת אישור. אימות אירועים — בחלון של יומן_אירועים_רפואי.";

function s08_approve(row) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (!sheet || row < 2 || row > sheet.getLastRow()) {
      return { success: false, msg: "❌ שורת האימות אינה זמינה" };
    }
    if (_s08_isNewPathRow(sheet, row)) return { success: false, msg: S08_NEWPATH_BLOCK_MSG };
    sheet.getRange(row, 13).setValue("מאושר");
    sheet.getRange(row, 21).setValue("✅ אושר ידנית");
    Logger.log("[S08] אישור שורה " + row);
    return { success: true, msg: "✅ השורה אושרה בהצלחה" };
  } catch (e) {
    Logger.log("[S08] שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור 2 — עדכון ולמידה
// ══════════════════════════════════════════════════════════════════

function s08_updateAndLearn(row, title, issuer, date, category, note) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (_s08_isNewPathRow(sheet, row)) return { success: false, msg: S08_NEWPATH_BLOCK_MSG };
    sheet.getRange(row, 9).setValue(title     || "");
    sheet.getRange(row, 10).setValue(issuer   || "");
    sheet.getRange(row, 11).setValue(_medDate_normalizeDate(date) || "");
    sheet.getRange(row, 12).setValue(category || "");
    sheet.getRange(row, 13).setValue("מאושר");
    sheet.getRange(row, 21).setValue("נשלח ללמידה");
    const learnResult = _s08_saveToLearning(sheet, row, title, issuer, category, date, note);
    if (!learnResult.success) return learnResult;
    Logger.log("[S08] עדכון ולמידה שורה " + row);
    return {
      success:     true,
      isDuplicate: learnResult.isDuplicate,
      msg:         learnResult.isDuplicate ? learnResult.msg : "💾 עדכון בוצע ונשלח לגיליון הלמידה"
    };
  } catch (e) {
    Logger.log("[S08] שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור 3 — למידה יזומה
// ══════════════════════════════════════════════════════════════════

function s08_learnOnly(row, title, issuer, date, category, note) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (_s08_isNewPathRow(sheet, row)) return { success: false, msg: S08_NEWPATH_BLOCK_MSG };
    const existingLearning = s08_findLearningDuplicate(issuer, category);
    if (existingLearning) {
      return {
        success: false,
        isDuplicate: true,
        msg: '⚠️ קיימת כבר דוגמת למידה תואמת בשורה ' + existingLearning.dupRow
      };
    }
    sheet.getRange(row, 21).setValue("נשלח ללמידה");
    const learnResult = _s08_saveToLearning(sheet, row, title, issuer, category, date, note);
    if (!learnResult.success) return learnResult;
    Logger.log("[S08] למידה יזומה שורה " + row);
    return {
      success:     true,
      isDuplicate: learnResult.isDuplicate,
      msg:         learnResult.isDuplicate ? learnResult.msg : "🧠 דוגמת למידה נוצרה בהצלחה"
    };
  } catch (e) {
    Logger.log("[S08] שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// שמירה לגיליון דוגמאות_למידה — כולל בדיקת כפילות
// ══════════════════════════════════════════════════════════════════

function _s08_saveToLearning(sheet, row, title, issuer, category, date, note) {
  try {
    const ss         = SpreadsheetApp.getActiveSpreadsheet();
    const learnSheet = ss.getSheetByName("דוגמאות_למידה");
    if (!learnSheet) return { success: false, msg: "❌ גליון 'דוגמאות_למידה' לא נמצא" };

    // [Task 154] תיקון באג שורש: FIRST_DATA_ROW (5) במקום "2" קשיח —
    // זהה לתיקון ב-s08_findLearningDuplicate למעלה.
    const firstDataRow = SHEET_CONFIG["דוגמאות_למידה"].FIRST_DATA_ROW;
    const lastRow = learnSheet.getLastRow();
    if (lastRow >= firstDataRow) {
      const numRows  = lastRow - firstDataRow + 1;
      const existing = learnSheet.getRange(firstDataRow, 1, numRows, 3).getValues();
      for (let i = 0; i < existing.length; i++) {
        if (
          existing[i][1] && existing[i][2] &&
          existing[i][1].toString().trim() === (issuer   || "").trim() &&
          existing[i][2].toString().trim() === (category || "").trim()
        ) {
          const dupLearnRow     = i + firstDataRow;
          const matchedIssuer   = existing[i][1].toString().trim();
          const matchedCategory = existing[i][2].toString().trim();
          return {
            success:         true,
            isDuplicate:     true,
            dupRow:          dupLearnRow,
            matchedIssuer:   matchedIssuer,
            matchedCategory: matchedCategory,
            msg:             '⚠️ כפל חשוד — שורה ' + dupLearnRow + ' | מנפיק: "' + matchedIssuer + '" | קטגוריה: "' + matchedCategory + '"'
          };
        }
      }
    }

    const fileId     = sheet.getRange(row, 1).getValue()  || "";
    const complexity = sheet.getRange(row, 17).getValue() || "";
    const txtUrl     = sheet.getRange(row, 24).getValue() || "";

    learnSheet.appendRow([
      title      || "",
      issuer     || "",
      category   || "",
      txtUrl     || "",
      fileId     || "",
      complexity || "",
      date       || "",
      note       || ""
    ]);

    return { success: true, isDuplicate: false, msg: "✅ נשמר בגיליון הלמידה" };
  } catch (e) {
    Logger.log("[S08] שגיאת למידה: " + e.message);
    return { success: false, msg: "❌ שגיאה בשמירת למידה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור 4 — מחיקה
// ══════════════════════════════════════════════════════════════════

function s08_delete(row, deleteWhich) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");

    const targetRow = (deleteWhich === "original") ?
      _s08_getDuplicateRowNumber(sheet, row) : row;

    if (!targetRow || targetRow < 2) {
      return { success: false, msg: "❌ לא ניתן לאתר את השורה למחיקה" };
    }

    // [#293] שורה מהמסלול החדש — W ריק; הקישור נבנה מ-File_ID (A), כמו ב-_s08_getRowData.
    // בלי זה המחיקה דילגה על קובץ המקור, והוא נשאר בתיקיית הקליטה (S04 יקלוט אותו שוב).
    const targetFileId = (sheet.getRange(targetRow, 1).getValue() || "").toString().trim();
    const sourceUrl = (sheet.getRange(targetRow, 23).getValue() || "").toString().trim() ||
                      (targetFileId ? "https://drive.google.com/file/d/" + targetFileId + "/view" : "");
    const txtUrl    = sheet.getRange(targetRow, 24).getValue();

    // [Task #306] שורה שיש לה אירועים ביומן לא נמחקת — האירועים היו נשארים בלי מסמך מקור
    const eventCount = targetFileId ? (_s08_eventCounts(ss)[targetFileId] || 0) : 0;
    if (eventCount > 0) {
      return {
        success: false,
        msg: "⛔ שורה " + targetRow + " לא נמחקה — יש לה " + eventCount + " שורות ביומן האירועים. " +
             "בזוג כפול יש למחוק את השורה שאין לה אירועים."
      };
    }

    const sourceTrash = _s08_trashDriveFile(sourceUrl);
    const txtTrash    = _s08_trashDriveFile(txtUrl);
    if (!sourceTrash.success || !txtTrash.success) {
      return {
        success: false,
        msg: "❌ המחיקה בוטלה: " + [sourceTrash.msg, txtTrash.msg].filter(Boolean).join("; ")
      };
    }

    // [v1.0.18] Task 123 — סיבת השורש האמיתית (זוהתה ע"י עמוס): פילטר
    // בסיסי (Range.createFilter, נוצר ב-switchView ב-ViewEngine.gs) קשור
    // לטווח שורות קבוע שנקבע פעם אחת בפתיחת המבט. מחיקת שורה בתוך הטווח
    // הזה בזמן שהפילטר עדיין פעיל היא תקלה מתועדת של Google Sheets —
    // הטווח הפנימי של הפילטר לא מתעדכן, ומשאיר את הגליון במצב לא עקבי
    // שגורם לקריאות getRange מוזרות/לא צפויות בהמשך (Task 123 — "לא נמצאו
    // נתוני שורה" אחרי מחיקה+ניווט). אותו דפוס הגנה בדיוק כמו ב-switchView
    // וב-_doExpand (ViewEngine.gs) — הסרת הפילטר לפני שינוי מבני בגליון.
    const existingFilter = sheet.getFilter();
    if (existingFilter) {
      existingFilter.remove();
      SpreadsheetApp.flush();
    }

    sheet.deleteRow(targetRow);

    // [v1.0.12] Task 109 — תיקון רפרנסים מיידי אחרי מחיקה אמיתית
    s08_fixReferencesAfterDelete();

    // [v1.0.17] Task 123 — מבטיח שהמחיקה + תיקון הרפרנסים נכתבים במלואם
    // ל-Sheet לפני שהתשובה חוזרת ללקוח (שעלול לירות קריאה נוספת תוך כ-900ms)
    SpreadsheetApp.flush();

    // [v1.0.24] Task 127 סעיף (3) — תיקון שורש לניווט שגוי אחרי מחיקת
    // שורת תאום: כש-deleteWhich="original" נמחקה targetRow (שורת התאום),
    // לא row (השורה שהמשתמש עמד עליה) — יש לחזור ל-row, לא ל-targetRow.
    // אם targetRow הייתה מעל row, כל המספור מתחתיה זז מעלה ב-1.
    let returnRow;
    if (deleteWhich === "original") {
      returnRow = (targetRow < row) ? row - 1 : row;
    } else {
      returnRow = targetRow;
    }
    returnRow = Math.max(
      SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW,
      Math.min(returnRow, sheet.getLastRow())
    );

    Logger.log("[S08] מחיקת שורה " + targetRow);
    return {
      success: true,
      nextRow: returnRow,
      msg: "🗑️ השורה והקבצים נמחקו בהצלחה"
    };
  } catch (e) {
    Logger.log("[S08] שגיאת מחיקה: " + e.message);
    return { success: false, msg: "❌ שגיאה במחיקה: " + e.message };
  }
}
function _s08_trashDriveFile(url) {
  try {
    if (!url) return { success: true, msg: "" };
    let id = null;
    if (url.includes("/d/"))  id = url.split("/d/")[1].split("/")[0];
    if (url.includes("id=")) id = url.split("id=")[1].split("&")[0];
    if (!id) return { success: false, msg: "כתובת קובץ לא תקינה" };
    DriveApp.getFileById(id).setTrashed(true);
    return { success: true, msg: "" };
  } catch (e) {
    Logger.log("[S08] לא ניתן למחוק קובץ: " + e.message);
    return { success: false, msg: e.message };
  }
}

function _s08_getDuplicateRowNumber(sheet, currentRow) {
  // [v1.0.21] Task 133 — קריאת File_ID מעמודה 27 → חיפוש בעמודה A
  const fileId = (sheet.getRange(currentRow, 27).getValue() || "").toString().trim();
  if (!fileId) return null;
  const colA   = sheet.getRange(5, 1, sheet.getLastRow() - 4, 1).getValues();
  const idx    = colA.findIndex(function(r) { return r[0] === fileId; });
  return idx === -1 ? null : idx + 5;
}

// ══════════════════════════════════════════════════════════════════
// [v1.0.20] Task 118-נגזרת — תצוגה מקדימה בלבד (ללא כתיבה/מחיקה)
// נקראת מה-Sidebar לפני אישור, כדי להציג לעמוס בדיוק אילו שורות יימחקו
// לפני שהוא מאשר סופית. אותה לוגיקת סריקה בדיוק כמו תחילת
// s08_deleteApproved — קריאה בלבד, ללא שום פעולת כתיבה.
// ══════════════════════════════════════════════════════════════════

function s08_previewApprovedForDeletion() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (!sheet) return { success: false, msg: "❌ גליון 'ניהול_מיילים' לא נמצא", rows: [] };

    const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
    const lastRow  = sheet.getLastRow();
    if (lastRow < firstRow) return { success: true, msg: "אין נתונים בגליון", rows: [] };

    const numRows = lastRow - firstRow + 1;
    const rValues = sheet.getRange(firstRow, 18, numRows, 1).getValues();
    const aValues = sheet.getRange(firstRow, 1, numRows, 1).getValues();
    const eventCounts = _s08_eventCounts(ss); // [Task #306]

    const rows = [];
    let blocked = 0;
    for (let i = 0; i < numRows; i++) {
      const rText = (rValues[i][0] || "").toString().trim();
      if (rText.indexOf("מאושר למחיקה") === 0) {
        const n = eventCounts[(aValues[i][0] || "").toString().trim()] || 0;
        if (n > 0) blocked++;
        rows.push({ row: firstRow + i, reason: rText + (n > 0 ? " | ⛔ לא תימחק: " + n + " שורות ביומן" : "") });
      }
    }

    return { success: true, msg: rows.length + " שורות מסומנות למחיקה" + (blocked ? " (" + blocked + " לא יימחקו — יש להן אירועים ביומן)" : ""), rows: rows };
  } catch (e) {
    Logger.log("[S08] שגיאת s08_previewApprovedForDeletion: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message, rows: [] };
  }
}

// ══════════════════════════════════════════════════════════════════
// [v1.0.12] Task 114 — מחיקה מרוכזת של שורות "מאושר למחיקה"
// נקודת המחיקה המרכזית היחידה יחד עם s08_delete — S11 עצמו לא מוחק בשום מקרה.
// [v1.0.20] מחוברת כעת לראשונה לממשק — כפתור "🗑️ מחק מאושרות" ב-Sidebar,
// מאחורי מודל אישור מפורש (S08_Sidebar.html: confirmDeleteApproved).
// הלוגיקה הפנימית של הפונקציה עצמה לא השתנתה כלל.
// ══════════════════════════════════════════════════════════════════

function s08_deleteApproved() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (!sheet) return { success: false, msg: "❌ גליון 'ניהול_מיילים' לא נמצא" };

    const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
    const lastRow  = sheet.getLastRow();
    if (lastRow < firstRow) return { success: true, msg: "אין נתונים בגליון", deleted: 0 };

    const numRows = lastRow - firstRow + 1;
    const rValues = sheet.getRange(firstRow, 18, numRows, 1).getValues();

    const rowsToDelete = [];
    for (let i = 0; i < numRows; i++) {
      const rText = (rValues[i][0] || "").toString().trim();
      if (rText.indexOf("מאושר למחיקה") === 0) {
        rowsToDelete.push(firstRow + i);
      }
    }

    if (rowsToDelete.length === 0) {
      return { success: true, msg: "✅ לא נמצאו שורות מאושרות למחיקה", deleted: 0 };
    }

    // מיון יורד — מחיקה מלמטה למעלה כדי לא לשבש מספרי שורה באמצע הריצה
    rowsToDelete.sort(function(a, b) { return b - a; });

    // [v1.0.18] Task 123 — אותה הגנה בדיוק כמו ב-s08_delete: הסרת פילטר
    // פעיל לפני מחיקות שורה מרובות (ראו הסבר מלא ב-s08_delete למעלה).
    const existingFilterBulk = sheet.getFilter();
    if (existingFilterBulk) {
      existingFilterBulk.remove();
      SpreadsheetApp.flush();
    }

    const eventCounts = _s08_eventCounts(ss); // [Task #306] שורה עם אירועים ביומן לא נמחקת
    let deletedCount = 0;
    let failedRows = [];
    let blockedRows = [];
    rowsToDelete.forEach(function(row) {
      try {
        const fileId = (sheet.getRange(row, 1).getValue() || "").toString().trim();
        if (fileId && eventCounts[fileId]) {
          Logger.log("[S08] s08_deleteApproved — דולגה שורה " + row + ": " + eventCounts[fileId] + " שורות ביומן האירועים");
          blockedRows.push(row);
          return;
        }
        // [Task #306] W ריק בשורות חדשות — הקישור נבנה מ-File_ID (A), כמו ב-s08_delete; אחרת המקור נשאר בתיקיית הקליטה
        const sourceUrl = (sheet.getRange(row, 23).getValue() || "").toString().trim() ||
                          (fileId ? "https://drive.google.com/file/d/" + fileId + "/view" : "");
        const txtUrl    = sheet.getRange(row, 24).getValue();
        const sourceTrash = _s08_trashDriveFile(sourceUrl);
        const txtTrash    = _s08_trashDriveFile(txtUrl);
        if (!sourceTrash.success || !txtTrash.success) {
          Logger.log("[S08] s08_deleteApproved — דולגה שורה " + row + " בגלל כשל Drive");
          failedRows.push(row);
          return;
        }
        sheet.deleteRow(row);
        deletedCount++;
        Logger.log("[S08] s08_deleteApproved — נמחקה שורה " + row);
      } catch (rowErr) {
        Logger.log("[S08] s08_deleteApproved — שגיאה בשורה " + row + ": " + rowErr.message);
      }
    });

    // [Task 109] תיקון רפרנסים מיידי אחרי כל מחיקה אמיתית
    s08_fixReferencesAfterDelete();
    SpreadsheetApp.flush();

    const blockedMsg = blockedRows.length ? " | ⛔ לא נמחקו (יש אירועים ביומן): שורות " + blockedRows.join(", ") : "";
    return {
      success: failedRows.length === 0 && blockedRows.length === 0,
      msg: (failedRows.length === 0
        ? "🗑️ נמחקו " + deletedCount + " שורות מאושרות"
        : "⚠️ נמחקו " + deletedCount + " שורות. שורות שלא נמחקו בגלל כשל Drive: " + failedRows.join(", ")) + blockedMsg,
      deleted: deletedCount,
      failed: failedRows,
      blocked: blockedRows,
      nextRow: Math.min(firstRow, sheet.getLastRow())
    };
  } catch (e) {
    Logger.log("[S08] שגיאת s08_deleteApproved: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [v1.0.12] Task 109 — תיקון רפרנסים מיידי אחרי מחיקה אמיתית
// לוגיקה מקבילה ל-E21 ב-S11_QArun.gs, מקומית לקובץ זה בלבד.
// ══════════════════════════════════════════════════════════════════

function s08_fixReferencesAfterDelete() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (!sheet) return;

    const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
    const lastRow  = sheet.getLastRow();
    if (lastRow < firstRow) return;

    const numRows      = lastRow - firstRow + 1;
    const colAVals     = sheet.getRange(firstRow, 1, numRows, 1).getValues();
    const rVals        = sheet.getRange(firstRow, 18, numRows, 1).getValues();
    const col27Vals    = sheet.getRange(firstRow, 27, numRows, 1).getValues();
    const captureVals  = sheet.getRange(firstRow, 2, numRows, 1).getValues(); // B=2 — Capture_Date

    // מפת File_ID → שורה נוכחית, לפי המצב האמיתי אחרי המחיקה
    const fileIdRowMap = {};
    colAVals.forEach(function(r, i) {
      const fid = (r[0] || "").toString().trim();
      if (fid) fileIdRowMap[fid] = firstRow + i;
    });

    // [Task 198] קיום גם בטאב הארכיון נחשב "לא יתום" — שורה שעברה ארכוב
    // (moveTo, לא מחיקה) עדיין קיימת, רק במקום אחר. בלי זה, שורות ששורת
    // התאום שלהן אורכבה יסומנו בטעות כ"יתומות" ויאבדו את הרפרנס. הטאב
    // עצמו עשוי לא להיות קיים עדיין (טרם נוצר בגליון) — התנאי מטפל בכך.
    const archiveSheet = ss.getSheetByName("ניהול_מיילים_ארכיון");
    if (archiveSheet) {
      const archFirstRow = SHEET_CONFIG["ניהול_מיילים_ארכיון"].FIRST_DATA_ROW;
      const archLastRow  = archiveSheet.getLastRow();
      if (archLastRow >= archFirstRow) {
        const archNumRows  = archLastRow - archFirstRow + 1;
        const archColAVals = archiveSheet.getRange(archFirstRow, 1, archNumRows, 1).getValues();
        archColAVals.forEach(function(r) {
          const fid = (r[0] || "").toString().trim();
          if (fid && !fileIdRowMap[fid]) fileIdRowMap[fid] = "ARCHIVE";
        });
      }
    }

    // [Task 165] קיבוץ שורות-יתומות לפי היעד המשותף שנמחק — שורות
    // ששיתפו אותו col27 (שהצביע על עוגן שנמחק פיזית) הן עדיין קבוצת
    // כפילות אחת, וזקוקות לעוגן חדש, לא רק לניקוי. יעד עם שורד יחיד =
    // באמת אין עוד כפילות לשמר, מנוקה כמו קודם.
    const orphansByDeadTarget = {};
    for (let i = 0; i < numRows; i++) {
      const row     = firstRow + i;
      const fileId  = (colAVals[i][0]  || "").toString().trim();
      const rText   = (rVals[i][0]     || "").toString().trim();
      const col27Id = (col27Vals[i][0] || "").toString().trim();
      if (!fileId || !rText || !col27Id) continue;
      const newDup = S08_QUEUE.DUP_FLAG_RE.test(rText) && _s08_isQueueRow(sheet, row); // חשד משער מ4
      if (fileIdRowMap[col27Id]) {
        // היעד עדיין קיים — לא יתום. [Task #306] בחשד משער מ4 — עדכון מספר השורה בטקסט, אם זזה
        const target = fileIdRowMap[col27Id];
        const fresh  = rText.replace(/\d+$/, String(target));
        if (newDup && typeof target === "number" && fresh !== rText) sheet.getRange(row, 18).setValue(fresh);
        continue;
      }
      if (newDup) {
        // [Task #306] השורה השנייה בזוג נמחקה — החשד מתבטל, והשורה חוזרת לשער הכפולים מול שאר השורות
        sheet.getRange(row, 18).clearContent();
        sheet.getRange(row, 27).setValue("");
        sheet.getRange(row, 19).setValue("");
        sheet.getRange(row, 20).setValue("");
        sheet.getRange(row, 13).setValue(S08_RUN.STATUS_IN);
        Logger.log("[S08] s08_fixReferencesAfterDelete — שורה " + row + ": השורה השנייה בזוג נמחקה → \"" + S08_RUN.STATUS_IN + "\"");
        continue;
      }

      if (!orphansByDeadTarget[col27Id]) orphansByDeadTarget[col27Id] = [];
      orphansByDeadTarget[col27Id].push({ row: row, fileId: fileId, captureRaw: captureVals[i][0] });
    }

    let fixedCount = 0, promotedCount = 0;

    Object.keys(orphansByDeadTarget).forEach(function(deadTargetId) {
      const orphans = orphansByDeadTarget[deadTargetId];

      if (orphans.length === 1) {
        // יתום אמיתי — אין שורדים נוספים שהצביעו על אותו יעד. ניקוי כרגיל.
        const o = orphans[0];
        sheet.getRange(o.row, 18).clearContent();
        sheet.getRange(o.row, 27).setValue("");
        fixedCount++;
        Logger.log("[S08] s08_fixReferencesAfterDelete — שורה " + o.row + ": File_ID (" + deadTargetId + ") נמחק, ללא שורדים נוספים — R+עמודה27 נוקו");
        return;
      }

      // 2+ שורדים ששיתפו אותו יעד מת — קבוצת כפילות עדיין קיימת,
      // דורשת עוגן חדש: Capture_Date מוקדם ביותר, טיברייק File_ID
      // מינימלי (אותה גישה A שאושרה 07/08/2026).
      let anchor = null;
      orphans.forEach(function(o) {
        const captureDate = o.captureRaw ? new Date(o.captureRaw) : null;
        const captureTime = (captureDate && !isNaN(captureDate.getTime())) ? captureDate.getTime() : Infinity;
        if (!anchor || captureTime < anchor.captureTime ||
            (captureTime === anchor.captureTime && o.fileId < anchor.fileId)) {
          anchor = { row: o.row, fileId: o.fileId, captureTime: captureTime };
        }
      });

      orphans.forEach(function(o) {
        if (o.fileId === anchor.fileId) {
          // קידום לעוגן — הופך לרשומה קנונית, ללא סימון כפילות עצמי
          sheet.getRange(o.row, 18).clearContent();
          sheet.getRange(o.row, 27).setValue("");
        } else {
          // שורד רגיל — R נשאר, רק col27 מתעדכן להצביע על העוגן החדש
          sheet.getRange(o.row, 27).setValue(anchor.fileId);
        }
      });

      promotedCount++;
      fixedCount += orphans.length;
      Logger.log("[S08] s08_fixReferencesAfterDelete — קבוצה מול יעד מת (" + deadTargetId + "): קודם עוגן חדש בשורה " + anchor.row + " (" + anchor.fileId + "), " + (orphans.length - 1) + " שורדים עודכנו להצביע אליו");
    });

    Logger.log("[S08] s08_fixReferencesAfterDelete — נוקו/עודכנו " + fixedCount + " רפרנסים (" + promotedCount + " קידומי עוגן)");
  } catch (e) {
    Logger.log("[S08] שגיאת s08_fixReferencesAfterDelete: " + e.message);
  }
}
function _s08_formatDateForDisplay(value) {
  if (!value) return "";
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "dd/MM/yyyy");
  }
  const text = value.toString().trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? iso[3] + "/" + iso[2] + "/" + iso[1] : text;
}

// ══════════════════════════════════════════════════════════════════
// [Task #293] שער מ4 — כפולים לפי תוכן (פונקציה טהורה: לא כותבת לגליון, לא מחוברת לזרימה — שלב ד).
// כפול מדויק (טביעה זהה) נתפס כבר בשער מ1 (S05). כאן — אותו מסמך בקובץ אחר (צילום / הורדה / מייל):
// וטו: אותו תאריך זהות (מ2) — בלי תאריך בשני הצדדים: סף מחמיר; מזהה שונה בשני הצדדים (4 ספרות+), כשאף
// מזהה לא מופיע בטקסט של המסמך השני = לא כפול (Gemini עשוי לבחור מזהה אחר מכל קובץ של אותו מסמך — 7/49).
// מזהה נפוץ (מופיע ב-IDENT_COMMON מסמכים אחרים ומעלה — למשל ת"ז המטופל, 38/39) לא נחשב מזהה בכלל.
// מועמד: אותו מזהה + דמיון מינימלי במספרים או ברצף השורות (≥ IDENT_MIN_SIM),
// או דמיון בקבוצות המספרים / המילים של טקסט מתאם הקלט (S06).
// סיווג המועמד לפי רצף השורות (רצפים של 3 שורות עוקבות) — כי טבלה עם אותם שמות ושעות בשיבוץ אחר
// נותנת 100% בקבוצת המילים (טבלאות התורנות, 20/12/2026):
//   רצף זהה (≥ SEQ_DUP) או אותו מזהה → "כפול"; רצף שונה → "גרסה" (גרסה אחרת של אותו מסמך — לא נמחקת).
// טקסט משובש (textOk === false) לא משמש להשוואה — רק המזהה.
// cand / others: { row, date, identifier, text, textOk } — sets מחושב פעם אחת ונשמר על האובייקט.
// ══════════════════════════════════════════════════════════════════
const S08_DUP = {
  NUM_JACCARD:      0.8,
  WORD_JACCARD:     0.9,
  NODATE_JACCARD:   0.95,
  SEQ_DUP:          0.9,
  NODATE_SEQ_DUP:   0.95,
  SEQ_LINES:        3,
  MIN_NUMS:         5,
  MIN_WORDS:        20,
  MIN_IDENT_DIGITS: 4,
  IDENT_MIN_SIM:    0.5,
  IDENT_COMMON:     3
};

// מזהה "נפוץ" — מופיע בטקסט של IDENT_COMMON מסמכים אחרים או יותר (למשל ת"ז המטופל) — אינו מזהה של מסמך,
// ולא משמש לא כראיה לכפול ולא כוטו. מחושב פעם אחת לכל אובייקט.
function _s08_identCommon(o, all) {
  if (o.identCommon !== undefined) return o.identCommon;
  const id = String(o.identifier || "").replace(/\s+/g, "");
  let n = 0;
  if (id) (all || []).forEach(function (x) { if (x.row !== o.row && _s08_identInText(id, x.text)) n++; });
  o.identCommon = n >= S08_DUP.IDENT_COMMON;
  return o.identCommon;
}

// המזהה מופיע בטקסט — כרצף זהה (בלי רווחים), או ספרותיו כרצף בספרות הטקסט (4 ספרות ומעלה)
function _s08_identInText(ident, text) {
  const id = String(ident || "").replace(/\s+/g, "");
  if (!id) return false;
  const flat = String(text || "").replace(/\s+/g, "");
  if (flat.indexOf(id) !== -1) return true;
  const dig = id.replace(/\D/g, "");
  return dig.length >= S08_DUP.MIN_IDENT_DIGITS && flat.replace(/\D/g, "").indexOf(dig) !== -1;
}

function _s08_tokenSets(o) {
  if (o.sets) return o.sets;
  const text  = String(o.text || "");
  const nums  = {};
  const words = {};
  const seq   = {};
  (text.match(/\d+(?:[.,]\d+)*/g) || []).forEach(function (n) { nums[n] = true; });
  text.toLowerCase().split(/[\s|,;:()"'״׳.\-–\/]+/).forEach(function (w) { if (w.length >= 2) words[w] = true; });
  const lines = text.toLowerCase().split("\n").map(function (l) { return l.replace(/\s+/g, " ").trim(); })
                    .filter(function (l) { return l !== ""; });
  const k = Math.min(S08_DUP.SEQ_LINES, lines.length);
  for (let i = 0; k > 0 && i + k <= lines.length; i++) seq[lines.slice(i, i + k).join(" ¦ ")] = true;
  o.sets = { nums: nums, words: words, seq: seq,
             nN: Object.keys(nums).length, nW: Object.keys(words).length, nS: Object.keys(seq).length };
  return o.sets;
}

function _s08_jaccard(a, b) {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (!ka.length && !kb.length) return 0;
  let inter = 0;
  ka.forEach(function (k) { if (b[k]) inter++; });
  return inter / (ka.length + kb.length - inter);
}

function _s08_contentDupGate(cand, others) {
  const res = { dupOf: "", kind: "", score: 0, reason: "" };
  const cs = _s08_tokenSets(cand);
  const cIdent = _s08_identCommon(cand, others) ? "" : String(cand.identifier || "").replace(/\s+/g, "");
  (others || []).forEach(function (o) {
    if (o.row === cand.row) return;
    const sameDate   = !!cand.date && cand.date === o.date;
    const bothNoDate = !cand.date && !o.date;
    if (!sameDate && !bothNoDate) return; // וטו — תאריך שונה = לא כפול
    const os = _s08_tokenSets(o);
    const oIdent = _s08_identCommon(o, others) ? "" : String(o.identifier || "").replace(/\s+/g, "");
    const cDig = cIdent.replace(/\D/g, "");
    const oDig = oIdent.replace(/\D/g, "");
    const garbled = cand.textOk === false || o.textOk === false;
    if (cDig.length >= S08_DUP.MIN_IDENT_DIGITS && oDig.length >= S08_DUP.MIN_IDENT_DIGITS && cIdent !== oIdent &&
        (garbled || (!_s08_identInText(cIdent, o.text) && !_s08_identInText(oIdent, cand.text)))) return; // וטו — מזהה שונה
    const sameIdent = !!cIdent && cIdent === oIdent && cDig.length >= S08_DUP.MIN_IDENT_DIGITS;
    let score = 0, kind = "", reason = "";
    if (sameIdent && garbled) {
      score = 1; kind = "כפול"; reason = "אותו מזהה (" + cIdent + "), טקסט משובש — בלי השוואת טקסט";
    } else if (garbled) {
      return; // טקסט משובש — אין השוואת טקסט
    } else {
      const nj = cs.nN >= S08_DUP.MIN_NUMS && os.nN >= S08_DUP.MIN_NUMS ? _s08_jaccard(cs.nums, os.nums) : 0;
      const wj = cs.nW >= S08_DUP.MIN_WORDS && os.nW >= S08_DUP.MIN_WORDS ? _s08_jaccard(cs.words, os.words) : 0;
      const nj0 = _s08_jaccard(cs.nums, os.nums);
      const sj0 = _s08_jaccard(cs.seq, os.seq);
      // אותו מזהה — רק עם דמיון תוכן (מספרים או רצף שורות; לא מילים — נוסח קבוע של מוסד דומה בכל מסמך)
      if (sameIdent && Math.max(nj0, sj0) >= S08_DUP.IDENT_MIN_SIM) {
        const wj0 = _s08_jaccard(cs.words, os.words);
        kind  = "כפול";
        score = Math.max(nj0, wj0, sj0);
        reason = "אותו מזהה (" + cIdent + ") — מספרים " + Math.round(nj0 * 100) + "%, מילים " + Math.round(wj0 * 100) + "%, רצף שורות " + Math.round(sj0 * 100) + "%";
      }
      const nT = bothNoDate ? S08_DUP.NODATE_JACCARD : S08_DUP.NUM_JACCARD;
      const wT = bothNoDate ? S08_DUP.NODATE_JACCARD : S08_DUP.WORD_JACCARD;
      if (!kind && (nj >= nT || wj >= wT)) {
        const sj = _s08_jaccard(cs.seq, os.seq);
        const sT = bothNoDate ? S08_DUP.NODATE_SEQ_DUP : S08_DUP.SEQ_DUP;
        kind  = sj >= sT ? "כפול" : "גרסה";
        score = kind === "כפול" ? Math.max(nj, wj, sj) : sj;
        reason = "מספרים " + Math.round(nj * 100) + "%, מילים " + Math.round(wj * 100) + "%, רצף שורות " + Math.round(sj * 100) + "%";
      }
    }
    if (!kind) return;
    // כפול גובר על גרסה; בתוך אותו סוג — הציון הגבוה
    const better = !res.kind || (kind === "כפול" && res.kind === "גרסה") || (kind === res.kind && score > res.score);
    if (better) {
      res.kind   = kind;
      res.score  = Math.round(score * 100) / 100;
      res.dupOf  = o.row;
      res.reason = "[" + kind + "] " + (sameDate ? "אותו תאריך (" + cand.date + ")" : "בלי תאריך בשני המסמכים") + " — " + reason;
    }
  });
  return res;
}

// ══════════════════════════════════════════════════════════════════
// [Task #293 — שלב ד] שער מ4 בייצור — מריץ לשורות "עבר סיווג" שעברו את שערים מ2-מ3 (יש gate בתעודת הזהות, Z).
// שורות ישנות (תעודת זהות בלי gate) — לא נכללות. וטו תאריך קודם: רק שורות מאותו תאריך (K) נקראות להשוואה.
// טקסט להשוואה: קובץ מתאם הקלט (X); בשורה ישנה (רשימת מילים) או בלי X — המרה חינמית זמנית, בלי שמירה.
// → M לפי מודל הסטטוסים:
//   אין כפול → "מאושר" | כפול → "ממתין ל-Claude", R "חשוד ככפול — שורה N" |
//   גרסה → "ממתין ל-Claude", R "גרסה של שורה N" | אין טקסט תקין להשוואה → "ממתין ל-Claude", S "S08_NOTEXT".
// לא מוחק דבר. AA = File_ID של השורה השנייה (המוסכמה של חלון S08).
// ══════════════════════════════════════════════════════════════════
const S08_RUN = {
  STATUS_IN:     "עבר סיווג",
  STATUS_OK:     "מאושר",
  STATUS_DOUBT:  "ממתין ל-Claude",
  SKIP_STATUSES: ["לוגו — נמחק", "כפול מדויק"],
  DISMISS_TEXT:  "נבדק ידנית — לא רלוונטי (כפול)",
  MAX_MS:        240000
};

// תעודת הזהות (Z) של שורה שעברה את שערים מ2-מ3 — או null (Z ריק / לא תקין / שורה ישנה בלי gate)
function _s08_gateIdentity(raw) {
  const s = (raw || "").toString().trim();
  if (!s) return null;
  try {
    const id = JSON.parse(s);
    return id && id.gate ? id : null;
  } catch (e) {
    return null;
  }
}

// שורה שהשער מטפל בה (r — ערכי A-AA של השורה)
function _s08_isGateRow(r) {
  return (r[0] || "").toString().trim() !== "" &&
         (r[12] || "").toString().trim() === S08_RUN.STATUS_IN &&
         _s08_gateIdentity(r[25]) !== null;
}

function _s08_rowDate(v, tz) {
  return v instanceof Date ? Utilities.formatDate(v, tz, "dd/MM/yyyy") : _s09n_normalizeDate(v);
}

// שדה identifier מתעודת הזהות — גם בשורות ישנות
function _s08_rowIdentifier(raw) {
  try { return String(JSON.parse(raw).identifier || "").trim(); } catch (e) { return ""; }
}

// מזהה נפוץ (למשל ת"ז המטופל) — ערך זהה ב-Z של IDENT_COMMON שורות אחרות ומעלה. נספר על כל הגליון, בלי לקרוא קבצים:
// _s08_identCommon סופר רק את הטקסטים שנקראו, וכאן נקראים רק אלה של אותו תאריך.
function _s08_identCommonInSheet(ident, data, self) {
  const dig = String(ident || "").replace(/\D/g, "");
  if (dig.length < S08_DUP.MIN_IDENT_DIGITS) return false;
  let n = 0;
  data.forEach(function (r, i) {
    if (i === self) return;
    let id = null;
    try { id = JSON.parse(r[25]); } catch (e) { return; }
    const vals = (Array.isArray(id.key_values) ? id.key_values : []).concat([id.identifier || ""]);
    if (vals.some(function (v) { return String(v).replace(/\D/g, "") === dig; })) n++;
  });
  return n >= S08_DUP.IDENT_COMMON;
}

// טקסט להשוואה — { text, textOk, source }. cache לפי File_ID (לכל ההרצה)
function _s08_compareText(r, cache) {
  const fileId = (r[0] || "").toString().trim();
  if (cache[fileId]) return cache[fileId];
  const out = { text: "", textOk: false, source: "" };
  const url = (r[23] || "").toString().trim();
  if (url) {
    try {
      const content = _fetchTextFromUrl_S07(url);
      const m = content.match(/\nטקסט מלא \([^)]*\):\n/);
      if (m) { out.text = content.substring(m.index + m[0].length); out.source = "קובץ מתאם"; }
    } catch (e) {
      Logger.log("[S08] ⚠️ קובץ הטקסט של " + fileId + " לא נקרא: " + e.message);
    }
  }
  if (!out.text.trim()) {
    const conv = _s06_freeConvert(fileId);
    out.text   = conv.error ? "" : conv.text;
    out.source = conv.error ? "המרה נכשלה: " + conv.error.substring(0, 80) : "המרה זמנית";
  }
  out.textOk = !!out.text.trim() && _s06_textQuality(out.text).ratio <= S06_ADAPTER.GARBLE_RATIO;
  cache[fileId] = out;
  return out;
}

// אינדקסים של שורות להשוואה: אותו תאריך, בלי לוגו / כפול מדויק, בלי זוג שהחשד בו בוטל ידנית,
// ובלי שורה שכבר סומנה מול השורה הזו. שורה מאוחרת שעוד ממתינה לשער — תשווה את עצמה אחר כך.
function _s08_sameDateRows(data, i, tz) {
  const date = _s08_rowDate(data[i][10], tz);
  if (!date) return [];
  const fileId    = (data[i][0] || "").toString().trim();
  const dismissed = (data[i][21] || "").toString().indexOf(S08_RUN.DISMISS_TEXT) !== -1;
  const out = [];
  data.forEach(function (r, j) {
    if (j === i || !(r[0] || "").toString().trim()) return;
    if (S08_RUN.SKIP_STATUSES.indexOf((r[12] || "").toString().trim()) !== -1) return;
    if (_s08_rowDate(r[10], tz) !== date) return;
    if (dismissed && (r[21] || "").toString().indexOf(S08_RUN.DISMISS_TEXT) !== -1) return;
    if (fileId && (r[26] || "").toString().trim() === fileId) return;
    if (j > i && _s08_isGateRow(r)) return;
    out.push(j);
  });
  return out;
}

// תוכנית כתיבה — פונקציה טהורה. undefined = לא לגעת בעמודה.
// dup מ-_s08_contentDupGate; dupFileId — File_ID של השורה שנמצאה; unread — מספרי שורות שאין להן טקסט תקין להשוואה
function _s08_dupPlan(date, dup, dupFileId, unread) {
  if (!date) {
    return { m: S08_RUN.STATUS_DOUBT, r: undefined, aa: undefined, s: "S08_NODATE", t: "אין תאריך מסמך (K) — לא ניתן לבדוק כפולים" };
  }
  if (dup.kind) {
    const isDup = dup.kind === "כפול";
    return {
      m:  S08_RUN.STATUS_DOUBT,
      r:  (isDup ? "חשוד ככפול — שורה " : "גרסה של שורה ") + dup.dupOf,
      aa: dupFileId,
      s:  isDup ? "S08_DUP" : "S08_VERSION",
      t:  dup.reason
    };
  }
  if (unread.length > 0) {
    return { m: S08_RUN.STATUS_DOUBT, r: undefined, aa: undefined, s: "S08_NOTEXT",
             t: "אותו תאריך (" + date + "), אין טקסט תקין להשוואה — שורות " + unread.join(", ") };
  }
  return { m: S08_RUN.STATUS_OK, r: undefined, aa: undefined, s: "", t: undefined };
}

// בדיקת שורה אחת — קורא בלבד, לא כותב. מחזיר { plan, same, dup }
function _s08_dupCheck(data, i, firstRow, tz, cache) {
  const toItem = function (j) {
    const txt   = _s08_compareText(data[j], cache);
    const ident = _s08_rowIdentifier(data[j][25]);
    return { row: j + firstRow, date: _s08_rowDate(data[j][10], tz), identifier: ident,
             text: txt.text, textOk: txt.textOk, identCommon: _s08_identCommonInSheet(ident, data, j) };
  };
  const date = _s08_rowDate(data[i][10], tz);
  const same = _s08_sameDateRows(data, i, tz);
  let dup = { dupOf: "", kind: "", score: 0, reason: "" };
  let unread = [];
  if (same.length > 0) {
    const cand   = toItem(i);
    const others = same.map(toItem);
    dup    = _s08_contentDupGate(cand, others);
    unread = [cand].concat(others).filter(function (o) { return !o.textOk; }).map(function (o) { return o.row; });
  }
  const dupFileId = dup.dupOf === "" ? "" : (data[dup.dupOf - firstRow][0] || "").toString().trim();
  return { plan: _s08_dupPlan(date, dup, dupFileId, unread), dup: dup,
           same: same.map(function (j) { return j + firstRow; }) };
}

// שורה אחת: בדיקה → כתיבה. מעדכן גם את data, כדי שהשורות הבאות באצווה יראו את התוצאה
function _s08_gateRow(sheet, data, i, firstRow, tz, cache) {
  const row  = i + firstRow;
  const res  = _s08_dupCheck(data, i, firstRow, tz, cache);
  const plan = res.plan;
  if (plan.r !== undefined)  { sheet.getRange(row, 18).setValue(plan.r);  data[i][17] = plan.r; }
  if (plan.aa !== undefined) { sheet.getRange(row, 27).setValue(plan.aa); data[i][26] = plan.aa; }
  if (plan.t !== undefined)  sheet.getRange(row, 20).setValue(plan.t);
  sheet.getRange(row, 19).setValue(plan.s);
  sheet.getRange(row, 13).setValue(plan.m);
  data[i][12] = plan.m;
  Logger.log("[S08] שער מ4 | שורה " + row + " | " + plan.m + (plan.r ? " | " + plan.r : "") +
             " | הושוותה מול: " + (res.same.join(", ") || "אין שורות באותו תאריך") + (plan.t ? " | " + plan.t : ""));
  return res;
}

function _s08_gateBatch() {
  const t0 = Date.now();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ניהול_מיילים");
  if (!sheet) return;
  const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  if (lastRow < firstRow) return;

  const data = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, 27).getValues();
  const idx = [];
  data.forEach(function (r, i) { if (_s08_isGateRow(r)) idx.push(i); });
  if (idx.length === 0) {
    ss.toast("אין שורות חדשות במצב \"" + S08_RUN.STATUS_IN + "\"", "S08 — שער כפולים", 5);
    return;
  }

  const tz = ss.getSpreadsheetTimeZone();
  const cache = {};
  const counts = {};
  let done = 0, stoppedAt = 0;
  for (let k = 0; k < idx.length; k++) {
    if (Date.now() - t0 > S08_RUN.MAX_MS) { stoppedAt = idx[k] + firstRow; break; }
    const res = _s08_gateRow(sheet, data, idx[k], firstRow, tz, cache);
    counts[res.plan.m] = (counts[res.plan.m] || 0) + 1;
    done++;
    SpreadsheetApp.flush();
  }
  const summary = Object.keys(counts).map(function (m) { return m + ": " + counts[m]; }).join(" | ");
  Logger.log("[S08] שער מ4 — עובדו " + done + " מתוך " + idx.length + " | " + summary +
             (stoppedAt ? " | ⏸ נעצר לפני שורה " + stoppedAt + " — להריץ שוב" : ""));
  ss.toast("עובדו " + done + " מתוך " + idx.length + (summary ? " | " + summary : "") +
           (stoppedAt ? " | נעצר — להריץ שוב" : ""), "S08 — שער כפולים", 8);
}

// שורה פעילה — נקרא מ-showMainSidebar רק אחרי שנבדק שהשורה שייכת לשער
function _s08_gateActiveRow(sheet, row) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const data = sheet.getRange(firstRow, 1, sheet.getLastRow() - firstRow + 1, 27).getValues();
  const res = _s08_gateRow(sheet, data, row - firstRow, firstRow, ss.getSpreadsheetTimeZone(), {});
  sheet.getRange(row, 13).activate();
  ss.toast("שורה " + row + ": " + res.plan.m + (res.plan.r ? " | " + res.plan.r : ""), "S08 — שער כפולים", 8);
}

// ══════════════════════════════════════════════════════════════════
// [Task #293 רכיב 3 + #306] תור "ממתין ל-Claude" — הכרעה בחלון S08 לכל שורה בספק מהשערים מ1-מ4.
// עמוס + Claude בודקים את המסמך, מתקנים את השדות בחלון ומאשרים (או מוחקים / מבטלים חשד כפילות).
// השורה ממשיכה לשלב הבא בצנרת:
//   רפואי → "עבר סיווג" (שער הכפולים ירוץ עליה) | לא רפואי → "סווג — לא רפואי" |
//   שער הכפולים כבר רץ ולא היה טקסט להשוואה (S08_NOTEXT), או חילוץ בלי אירועים (EMPTY) → "מאושר" |
//   חשוד כלוגו שאושר כמסמך → המרה מיידית במתאם הקלט (S06), כדי ש-S05 לא יסמן אותו שוב.
// ══════════════════════════════════════════════════════════════════
const S08_QUEUE = {
  STATUS_NONMED: "סווג — לא רפואי",
  TOPICS:        ["רפואי", "חשבונאי", "ביטוחי", "משפטי", "אחר"],
  RETRY_CODES:   ["S08_NOTEXT", "EMPTY"],
  DUP_CODES:     ["S08_DUP", "S08_VERSION"],
  DUP_FLAG_RE:   /^(חשוד ככפול — שורה |גרסה של שורה )\d+$/,
  LOGO_FLAG:     "חשוד כלוגו"
};

function _s08_isQueueRow(sheet, row) {
  return (sheet.getRange(row, 13).getValue() || "").toString().trim() === S08_RUN.STATUS_DOUBT;
}

// תאריך תקין בפורמט DD/MM/YYYY (קיים בלוח השנה, משנת 1950, לא עתידי) — או "" אם לא תקין
function _s08_validDate(value) {
  const s = _s09n_normalizeDate(value);
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return "";
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) return "";
  if (Number(m[3]) < S07_GATE.MIN_YEAR || d.getTime() > Date.now()) return "";
  return s;
}

// הכרעה — פונקציה טהורה. cur: { code (S), flag (R), date (K) }, f: { title, issuer, date, topic }
// מחזיר { error } | { convert: true } | { m, date }
function _s08_queuePlan(cur, f) {
  if (S08_QUEUE.DUP_FLAG_RE.test(cur.flag)) {
    return { error: "⚠️ השורה חשודה ככפול או כגרסה — יש לבטל את החשד או למחוק. האישור לא בוצע." };
  }
  if (cur.flag.indexOf(S08_QUEUE.LOGO_FLAG) === 0) return { convert: true };
  if (cur.code === "UNREADABLE") {
    return { error: "⛔ הקובץ לא קריא — אין מה לאשר. אפשר למחוק את השורה, ולקלוט את המסמך מחדש." };
  }
  if (!f.title)  return { error: "⚠️ חסרה כותרת מסמך — האישור לא בוצע." };
  if (!f.issuer) return { error: "⚠️ חסר מנפיק — האישור לא בוצע." };
  if (S08_QUEUE.TOPICS.indexOf(f.topic) === -1) return { error: "⚠️ יש לבחור קטגוריה — האישור לא בוצע." };
  const date = _s08_validDate(f.date);
  if (f.date && !date) return { error: "⚠️ תאריך לא תקין (נדרש DD/MM/YYYY, לא עתידי) — האישור לא בוצע." };
  if (f.topic !== "רפואי") return { m: S08_QUEUE.STATUS_NONMED, date: date };
  if (!date) return { error: "⚠️ במסמך רפואי חובה תאריך — האישור לא בוצע." };
  // אותו תאריך שכבר נבדק בשער הכפולים → "מאושר"; תאריך שתוקן → בדיקת כפולים מחדש
  const retry = S08_QUEUE.RETRY_CODES.indexOf(cur.code) !== -1 && date === cur.date;
  return { m: retry ? S08_RUN.STATUS_OK : S08_RUN.STATUS_IN, date: date };
}

// נקראת מהחלון — "אישור" (learn=false) או "עדכון + למידה" (learn=true) בשורה "ממתין ל-Claude"
function s08_resolveQueue(row, title, issuer, date, category, note, learn) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("ניהול_מיילים");
    if (!sheet || row < SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW || row > sheet.getLastRow()) {
      return { success: false, msg: "❌ השורה אינה זמינה" };
    }
    if (!_s08_isQueueRow(sheet, row)) {
      return { success: false, msg: "⚠️ שורה " + row + " כבר לא במצב \"" + S08_RUN.STATUS_DOUBT + "\" — יש לטעון אותה מחדש." };
    }
    const str = function (v) { return (v === undefined || v === null ? "" : v).toString().trim(); };
    const cur = {
      code: str(sheet.getRange(row, 19).getValue()),
      flag: str(sheet.getRange(row, 18).getValue()),
      date: _s08_rowDate(sheet.getRange(row, 11).getValue(), ss.getSpreadsheetTimeZone())
    };
    const f    = { title: str(title), issuer: str(issuer), date: str(date), topic: str(category) };
    const plan = _s08_queuePlan(cur, f);
    if (plan.error) return { success: false, msg: plan.error };

    if (plan.convert) {
      sheet.getRange(row, 18).clearContent();
      sheet.getRange(row, 20).setValue("");
      const r = _s06_adapterRow(sheet, row, _s06_txtFolder());
      Logger.log("[S08] תור Claude — שורה " + row + ": אושרה כמסמך (לא לוגו), הומרה → " + r.plan.m);
      return { success: true, msg: "✅ שורה " + row + " אושרה כמסמך והומרה לטקסט — סטטוס: " + r.plan.m };
    }

    // תעודת הזהות: הערכים שאושרו, ושאר השדות (סוג, רופא, מזהה, ערכים, gate) כמו שהיו
    let old = {};
    try { old = JSON.parse(str(sheet.getRange(row, 26).getValue()) || "{}") || {}; } catch (e) { old = {}; }
    const identity = Object.assign({ family: "", issuer_kind: "", doctor: "", identifier: "", key_values: [] }, old, {
      topic: f.topic, title: f.title, issuer: f.issuer, date: plan.date
    });
    identity.gate = Object.assign({ reasons: [] }, old.gate || {}, {
      verdict:    "אושר ידנית",
      doubtCode:  cur.code,
      approvedAt: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm")
    });
    _s09n_writeIdentity(sheet, row, identity);
    sheet.getRange(row, 19).setValue("");
    sheet.getRange(row, 20).setValue("");
    sheet.getRange(row, 21).setValue(learn ? "נשלח ללמידה" : "✅ אושר ידנית");
    sheet.getRange(row, 13).setValue(plan.m);

    let learnMsg = "";
    if (learn) {
      const lr = _s08_saveToLearning(sheet, row, f.title, f.issuer, f.topic, plan.date, str(note));
      learnMsg = !lr.success ? " | " + lr.msg
               : lr.isDuplicate ? " | דוגמת למידה דומה כבר קיימת (שורה " + lr.dupRow + ") — לא נוספה"
               : " | נוספה דוגמת למידה";
    }
    Logger.log("[S08] תור Claude — שורה " + row + " אושרה → " + plan.m + " | ספק: " + (cur.code || "—") + learnMsg);
    return { success: true, msg: "✅ שורה " + row + " → \"" + plan.m + "\"" + learnMsg };
  } catch (e) {
    Logger.log("[S08] שגיאה ב-s08_resolveQueue: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// [Task #306] מספר שורות ביומן_אירועים_רפואי לכל File_ID (עמודה L) — שורה עם אירועים לא נמחקת
// [Task #197] נספרות גם השורות ב-יומן_אירועים_ביטוחי
function _s08_eventCounts(ss) {
  const counts = {};
  const events = ss.getSheetByName("יומן_אירועים_רפואי");
  if (!events) throw new Error("גליון יומן_אירועים_רפואי לא נמצא — לא ניתן לבדוק אירועים לפני מחיקה");
  const first = SHEET_CONFIG["יומן_אירועים_רפואי"].FIRST_DATA_ROW;
  const last  = events.getLastRow();
  if (last < first) return counts;
  events.getRange(first, 12, last - first + 1, 1).getValues().forEach(function (r) {
    const id = (r[0] || "").toString().trim();
    if (id) counts[id] = (counts[id] || 0) + 1;
  });
  const insurance = ss.getSheetByName("יומן_אירועים_ביטוחי");
  const insFirst  = SHEET_CONFIG["יומן_אירועים_ביטוחי"].FIRST_DATA_ROW;
  if (insurance && insurance.getLastRow() >= insFirst) {
    insurance.getRange(insFirst, _sheetColByName("יומן_אירועים_ביטוחי", "File_ID"), insurance.getLastRow() - insFirst + 1, 1)
      .getValues().forEach(function (r) {
        const id = (r[0] || "").toString().trim();
        if (id) counts[id] = (counts[id] || 0) + 1;
      });
  }
  return counts;
}