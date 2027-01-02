/**
 * @file        S07_Classify.gs
 * @version 2.18.0 | @updated 02/01/2027 21:40 | @service S07
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S07_Classify.gs
 * @description שערים מ2 (זהות) + מ3 (סיווג תוכן) לשורות "הומר ל-TXT" חדשות (I ו-Z ריקים) — פירוט למטה.
 *              מסלול ישן (executeS07Classification) — קוד מת עד סוף הפיתוח: סיווג בעזרת Gemini,
 *              קורא טקסט מ-TXT_URL (X) או Raw_Text (Z), מחלץ כותרת, מנפיק, תאריך,
 *              קטגוריה ומורכבות, ובודק כפולים — 5 קריטריונים, סף 3/5 (מסמך התאום נרשם בעמודה AA). דוגמאות
 *              למידה מגליון דוגמאות_למידה. שדה ש-Gemini החזיר כ"לא ידוע" נחשב ריק. תאריך — נורמליזציה דרך
 *              _medDate_normalizeDate (COLUMN_MAP.gs). שורה שכבר סווגה — לא מסווגת שוב (_guardAlreadyClassified_S07).
 *              המורכבות הסופית מסונכרנת גם לשורת "מורכבות:" בתוך קובץ ה-TXT (_s07_syncComplexityToTxt; כשל —
 *              ללוג בלבד). מופעל מהאייקון בלבד — שורה או אצווה עד מגבלת הזמן.
 *              השערים — קריאת זהות קצרה ל-Gemini (_s07_identityCall: קובץ
 *              מקורי ל-PDF/תמונה, טקסט מתאם לשאר) + בדיקות קוד 2.1-2.7, 3.1-3.3 (_s07_gateCheck). מנפיק = מוסד
 *              בעדיפות (רופא בשדה doctor; מנפיק פרטי במסמך רפואי = ספק); מסמך אישי בלי מנפיק = "עמוס".
 *              תקין ← "עבר סיווג", לא רפואי ← "סווג — לא רפואי", ספק ← "ממתין ל-Claude" עם הסיבה.
 * @impacts     ניהול_מיילים — כתיבה: I(9)=Doc_Title | J(10)=Doc_Issuer | K(11)=Doc_Date | L(12)=Doc_Category |
 *              M(13)=Pipeline_Status | N(14)=Extraction_Status | Q(17)=Complexity | R(18)=Duplicate_Flag |
 *              S(19)=Error_Code | T(20)=Error_Detail | AA(27)=Duplicate_Target_FileID;
 *              Z(26)=תעודת הזהות (JSON, כולל gate); קריאה: X(24)=TXT_URL.
 *              Drive — כתיבה לתוך תוכן קובץ ה-TXT (שורת המורכבות בלבד).
 *              תלויות: GEMINI_API_KEY, COLUMN_MAP.gs (SHEETS_MAP, _medDate_normalizeDate), מנהל_משאבים
 *              (getAvailableExtractor), דוגמאות_למידה (גליון).
 *              קריאה: דוגמאות_למידה (A, B, C, E, G); תלויות: S09_ExtractMedical.gs
 *              (_s09_fetchOriginalPart, _s09n_normalizeDate, _s09n_writeIdentity, S09_GEMINI_MODEL).
 * @callers     runS07Icon (ViewEngine.gs, אייקון "S07 זהות וסיווג" בעמודה N בניהול_מיילים) ←
 *              run_S07_ActiveRow (שורה) או _processS07Batch (אצווה). classifyDocument — גשר לתפריט (מנוטרל).
 *              _s07_adapterBody — גם S09
 * @functions   classifyDocument | run_S07_ActiveRow | executeS07Classification
 *              _processS07Batch | _getS07ColumnMap | _getColDefByName
 *              _safeWrite | _safeClear | _callAiWithFullPrompt_S07
 *              _validateAiResult_S07 | _isFilled_S07 | _countFilledFields_S07
 *              _isAiUnknownSentinel_S07
 *              _fetchTextFromUrl_S07 | _getLearningExamples_S07
 *              _calculateDuplicates_S07 | _extractTxtHeader_S07
 *              _guardAlreadyClassified_S07 | _s07_syncComplexityToTxt
 *              S07_ValidateWritePermissions
 *              S07_GATE (קבוע) | S07_OWNER_ISSUER (קבוע) | _s07_identityPrompt | _s07_identityExamples
 *              _s07_identityCall | _s07_norm | _s07_issuerKnown | _s07_gateCheck
 *              S07_RUN (קבוע) | _s07_isGateRow | _s07_knownIssuers | _s07_adapterBody | _s07_gatePlan
 *              _s07_gateRow | _s07_gateBatch | _s07_gateActiveRow | _s07_dropFinancial
 * @changes     [v2.18.0] Task #197 — פרטי כרטיס אשראי וחשבון בנק לא נשמרים בתעודת הזהות
 */
// ══════════════════════════════════════════════════════════════════
// גשר לתפריט
// ══════════════════════════════════════════════════════════════════

function classifyDocument() {
  // [Task #293 — שלב ד] מופנה לשערים מ2-מ3: בחירת עמודה M = אצווה; אחרת — השורה הפעילה
  const sheet       = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ניהול_מיילים");
  const activeRange = sheet.getActiveRange();
  const activeRow   = sheet.getActiveCell().getRow();
  const activeCol   = sheet.getActiveCell().getColumn();

  if (activeCol === 13 && activeRange.getNumColumns() < sheet.getMaxColumns()) {
    _s07_gateBatch();
    return;
  }
  _s07_gateActiveRow(sheet, activeRow);
}

// ══════════════════════════════════════════════════════════════════
// [v2.7.0] Task 107 — הגנה מפני re-extraction בהרצה בודדת
// אם L (Doc_Title, אינדיקטור סיווג) כבר מלא — מציג דיאלוג אישור לפני
// הרצה חוזרת, כדי למנוע דריסה בטעות של סיווג קיים (ובעקיפין, גם
// R+עמודה 27 [v2.12.1, Task 146] אם יימצא כפול מחדש — ראה גם Task 120
// ב-executeS07Classification).
// ══════════════════════════════════════════════════════════════════
function _guardAlreadyClassified_S07(sheet, row) {
  const docTitle = sheet.getRange(row, 9).getValue();   // I = Doc_Title
  const pipeline = sheet.getRange(row, 13).getValue();  // M = Pipeline_Status

  if (!docTitle && pipeline !== "עבר סיווג") return true; // עדיין לא סווג — אפשר להמשיך

  const ui       = SpreadsheetApp.getUi();
  const response = ui.alert(
    "⚠️ שורה " + row + " כבר סווגה",
    "השורה כבר עברה סיווג (Doc_Title/Pipeline_Status מלאים).\n" +
 "הרצה חוזרת תדרוס I/J/K/L/N/Q, ואם יימצא כפול חדש — גם R+עמודה 27.\n\n" +
    "להריץ בכל זאת?",
    ui.ButtonSet.YES_NO
  );
  return response === ui.Button.YES;
}
// ══════════════════════════════════════════════════════════════════
// עיבוד אצווה
// ══════════════════════════════════════════════════════════════════

function _processS07Batch(sheet, batchSize) {
  // [Task #293 — שלב ד] מופנה לאצוות שערים מ2-מ3 (_s07_gateBatch). הפרמטרים נשמרים בשביל הקוראים הקיימים
  // (האייקון ב-ViewEngine); הסיווג הישן (executeS07Classification) — קוד מת עד סוף הפיתוח.
  _s07_gateBatch();
}

// ══════════════════════════════════════════════════════════════════
// הרצה ישירה
// ══════════════════════════════════════════════════════════════════

function run_S07_ActiveRow() {
  // [Task #293 — שלב ד] מופנה לשערים מ2-מ3 על השורה הפעילה
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ניהול_מיילים");
  _s07_gateActiveRow(sheet, sheet.getActiveCell().getRow());
}

// ══════════════════════════════════════════════════════════════════
// מיפוי עמודות + כתיבה בטוחה
// ══════════════════════════════════════════════════════════════════

function _getS07ColumnMap() {
  const cols = SHEETS_MAP["ניהול_מיילים"];
  const map  = {};
  cols.forEach(function(c) { if (c.name) map[c.name] = c.col; });
  return map;
}

function _getColDefByName(sheetName, colName) {
  return SHEETS_MAP[sheetName].find(function(c) { return c.name === colName; }) || null;
}

function _safeWrite(sheet, row, colName, value) {
  const colDef = _getColDefByName(sheet.getName(), colName);
  if (!colDef) throw new Error("S07_SAFEWRITE_NO_COL_DEF: " + colName);
  if (colDef.writers.indexOf("S07") === -1)
    throw new Error("S07_SAFEWRITE_FORBIDDEN: " + colName);
  sheet.getRange(row, colDef.col).setValue(value);
}

function _safeClear(sheet, row, colName) {
  _safeWrite(sheet, row, colName, "");
}
// ══════════════════════════════════════════════════════════════════
// פונקציית ליבה
// ══════════════════════════════════════════════════════════════════
function executeS07Classification(row) {
  const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  if (row < firstRow) {
    Logger.log("[S07] דולג — שורה " + row + " מוגנת (1-" + (firstRow - 1) + ").");
    return false;
  }

  const ss      = SpreadsheetApp.getActiveSpreadsheet();
  const sheet   = ss.getSheetByName("ניהול_מיילים") || ss.getActiveSheet();
  const COL     = _getS07ColumnMap();
  const lastCol = sheet.getLastColumn();
  const data    = sheet.getRange(row, 1, 1, lastCol).getValues()[0];

  _safeClear(sheet, row, "Error_Code");
  _safeClear(sheet, row, "Error_Detail");
  _safeClear(sheet, row, "Pipeline_Status");
  _safeClear(sheet, row, "Extraction_Status");

  try {
    const txtUrl  = data[COL["TXT_URL"] - 1];
    const rawText = data[COL["Raw_Text"] - 1];

    if (!txtUrl && !rawText)
      throw new Error("NO_TEXT_SOURCE: אין TXT_URL ואין Raw_Text");

    let fullText = txtUrl ? _fetchTextFromUrl_S07(txtUrl) : String(rawText);

    if (!fullText || fullText.trim() === "")
      throw new Error("NO_TEXT_FOUND: הטקסט שהתקבל ריק");

    // [v2.8.0] Task 120 (השלמה) — בדיקת כניסה *לפני* הקריאה היקרה ל-
    // _calculateDuplicates_S07 (עד 500 שורות + קריאות Drive). אם R של
    // השורה הנוכחית כבר במצב סופי — מדלגים על החישוב כולו, לא רק על הכתיבה.
    const fileIdForNote   = (data[0] || "").toString().trim(); // File_ID של שורה Y הנוכחית
    const currentRFlagPre = (data[17] || "").toString().trim(); // R = col 18
    const isAlreadySettled =
      currentRFlagPre.indexOf("כפול מאושר")   === 0 ||
      currentRFlagPre.indexOf("מאושר למחיקה") === 0;

    if (isAlreadySettled) {
      Logger.log("[S07] Task 120 — דילוג מלא על _calculateDuplicates_S07 בשורה " + row +
                  ": R כבר במצב סופי ('" + currentRFlagPre + "') — אין חישוב מחדש.");
    } else {
      const dupResult = _calculateDuplicates_S07(row, sheet, fullText);
      if (dupResult) {
        // [v2.9.0] Task 131 — הוסר "— שורה X" מהטקסט. "ניקוד" נשאר בינתיים.
        const dupFlag = "כפול מאושר | ניקוד " + dupResult.score + "/5";
        _safeWrite(sheet, row, "Duplicate_Flag", dupFlag);
        // [v2.9.0] Task 131 — עמודה 27 (AA) במקום Note על R.
        // עמודה 27 של שורה Y = File_ID של שורת המטרה X
        const dupTargetFileId = (sheet.getRange(dupResult.sheetRow, 1).getValue() || "").toString().trim();
        if (dupTargetFileId) { sheet.getRange(row, 27).setValue(dupTargetFileId); }

        // [v2.8.0] הגנת שורת ה"תאום" — הורחבה לבדוק גם "כפול מאושר" (לא
        // רק "מאושר למחיקה" כמו ב-v2.7.0), לעקביות עם הבדיקה הראשית למעלה.
        try {
          const mirrorRFlag = (sheet.getRange(dupResult.sheetRow, 18).getValue() || "").toString().trim();
          const isMirrorSettled =
            mirrorRFlag.indexOf("כפול מאושר")   === 0 ||
            mirrorRFlag.indexOf("מאושר למחיקה") === 0;

          if (isMirrorSettled) {
            Logger.log("[S07] Task 120 — דילוג על עדכון R+עמודה27 בשורה " + dupResult.sheetRow +
                        ": R כבר במצב סופי ('" + mirrorRFlag + "') — לא נדרס.");
          } else {
            // [v2.9.0] Task 131 — הוסר "— שורה X" מהטקסט. "ניקוד" נשאר בינתיים.
            const mirrorFlag = "כפול מאושר | ניקוד " + dupResult.score + "/5";
            _safeWrite(sheet, dupResult.sheetRow, "Duplicate_Flag", mirrorFlag);
            // [v2.9.0] Task 131 — עמודה 27 (AA) במקום Note על R.
            // עמודה 27 של שורה X = File_ID של שורה Y (fileIdForNote)
            if (fileIdForNote) { sheet.getRange(dupResult.sheetRow, 27).setValue(fileIdForNote); }
          }
        } catch (mirrorErr) {
          Logger.log("[S07] סימטריה — לא הצליח לכתוב לשורה " + dupResult.sheetRow + ": " + mirrorErr.message);
        }
      }
    }

    const extractor = getAvailableExtractor("SIMPLE");
    if (!extractor) throw new Error("NO_FREE_EXTRACTOR: Flash מוצה — נסה מחר");
    console.log("[S07] מחלץ: " + extractor.id);

    const examples = _getLearningExamples_S07(ss, fullText);

    // [v2.10.0] תיקון שורש (חקירת אמינות עמודה Q, בקשת עמוס) — שליפת
    // הכותרת הקיימת בקובץ ה-TXT (כולל complexity שS06 כתב במקור) *לפני*
    // קריאת ה-AI, לשימוש כ-fallback וכעוגן השוואה לסנכרון בהמשך.
    const header = _extractTxtHeader_S07(fullText);

    const aiResult = _callAiWithFullPrompt_S07(
      fullText.substring(0, 15000), extractor, examples
    );

    if (!aiResult || Object.keys(aiResult).length === 0)
      throw new Error("AI_EMPTY_RESPONSE: AI החזיר תשובה ריקה");

    _validateAiResult_S07(aiResult);

    // [Task 176] בדיקת תוכן-ריק אמיתי: אם כותרת, מנפיק ותאריך כולם
    // ערכי-סנטינל (AI לא זיהה כלום בהם) — זהו כשל חילוץ במקור (למשל
    // OCR שנכשל על סריקה פגומה), לא סיווג חלקי-לגיטימי. עוצר כאן
    // במקום להמשיך ולכתוב Extraction_Status='חולץ מלא'/'חולץ חלקי'
    // שגוי + Pipeline_Status='עבר סיווג' על מסמך שבפועל ריק.
    if (_isAiUnknownSentinel_S07(aiResult.title) &&
        _isAiUnknownSentinel_S07(aiResult.issuer) &&
        _isAiUnknownSentinel_S07(aiResult.date)) {
      throw new Error("AI_NO_MEANINGFUL_CONTENT: AI לא זיהה תוכן משמעותי (כותרת/מנפיק/תאריך כולם 'לא זוהה') — כנראה כשל חילוץ במקור, לא כשל AI");
    }
    const filled = _countFilledFields_S07(aiResult);
    if (filled < 2)
      throw new Error("AI_RESULT_TOO_WEAK: רק " + filled + " שדות — לא מספיק");

    // [v2.10.0] תיקון שורש — ברירת מחדל משופרת: קודם תשובת ה-AI, אחרת
    // מה שS06 כבר קבע (מהכותרת), ורק אם גם זה חסר — "בינוני" כמוצא אחרון
    // (במקום נפילה עיוורת ל"בינוני" בלי קשר לתוכן המסמך, כמו קודם).
    const finalComplexity = aiResult.complexity || header.complexity || "בינוני";

    _safeWrite(sheet, row, "Doc_Title",         aiResult.title      || "");
    _safeWrite(sheet, row, "Doc_Issuer",         aiResult.issuer     || "");
    _safeWrite(sheet, row, "Doc_Date",           _medDate_normalizeDate(aiResult.date) || "");
    _safeWrite(sheet, row, "Doc_Category",       aiResult.category   || "");
    _safeWrite(sheet, row, "Complexity",         finalComplexity);

    // [v2.10.0] תיקון שורש — אם הערך הסופי שונה מהערך שכבר כתוב בכותרת
    // קובץ ה-TXT (קביעת S06 המקורית) — מסנכרנים את הקובץ עצמו, כדי
    // שהוא ועמודה Q יישארו תואמים תמיד. אם header.complexity חסר (קובץ
    // ישן/פורמט לא מזוהה) — אין עוגן להשוואה, מדלגים על הסנכרון בשקט.
    if (txtUrl && header.complexity && header.complexity !== finalComplexity) {
      _s07_syncComplexityToTxt(txtUrl, finalComplexity);
    }

    const extractionStatus = filled === 4 ? "חולץ מלא" : "חולץ חלקי";
    _safeWrite(sheet, row, "Extraction_Status", extractionStatus);
    _safeWrite(sheet, row, "Pipeline_Status",   "עבר סיווג");

    updateExtractorUsage(extractor.id);

    console.log("[S07] הצלחה שורה " + row + " | " + extractionStatus);
    sheet.getRange(row, COL["Doc_Title"]).activate();
    return true;

  } catch (e) {
    try {
      _safeWrite(sheet, row, "Error_Code",   "S07_ERR");
      _safeWrite(sheet, row, "Error_Detail",  e.message);
      sheet.getRange(row, COL["Error_Code"]).activate();
    } catch (inner) {
      console.error("[S07] שגיאה נוספת: " + inner.message);
    }
    console.error("[S07] שגיאה שורה " + row + ": " + e.message);
    return false;
  }
}
// ══════════════════════════════════════════════════════════════════
// סנכרון מורכבות לקובץ TXT — תיקון שורש (חקירת אמינות עמודה Q)
// ══════════════════════════════════════════════════════════════════

/**
 * [v2.10.0] מעדכנת את שורת "מורכבות:" בתוך תוכן קובץ ה-TXT ב-Drive,
 * כדי שהיא תישאר תואמת לערך הסופי שנכתב לעמודה Q. נקראת רק כשיש
 * אי-התאמה בין מה שכבר כתוב בקובץ (קביעת S06 המקורית) לבין הערך
 * הסופי שנקבע ב-executeS07Classification. כשל כאן (קובץ לא נגיש/
 * נמחק וכו') נרשם ללוג בלבד — לא מפיל את הסיווג עצמו, כי הכתיבה
 * לעמודה Q (מקור האמת התפעולי) כבר הצליחה בשלב קודם.
 */
function _s07_syncComplexityToTxt(txtUrl, newComplexity) {
  try {
    var id = null;
    if (txtUrl.includes("id="))      id = txtUrl.split("id=")[1].split("&")[0];
    else if (txtUrl.includes("/d/")) id = txtUrl.split("/d/")[1].split("/")[0];
    if (!id) throw new Error("לא נמצא File ID ב-URL");

    var file    = DriveApp.getFileById(id);
    var content = file.getBlob().getDataAsString();

    if (!content || content.trim() === "")
      throw new Error("קובץ TXT קיים אך ריק — לא ניתן לסנכרן");

    var updated = content.replace(/(מורכבות:\s*)(\S+)/, "$1" + newComplexity);

    if (updated === content) {
      Logger.log("[S07] סנכרון TXT — לא נמצאה שורת 'מורכבות:' בקובץ (" + id + "), לא בוצע שינוי.");
      return;
    }

    file.setContent(updated);
    Logger.log("[S07] סנכרון TXT הצליח — עודכן ל-'" + newComplexity + "' בקובץ " + id);

  } catch (e) {
    Logger.log("[S07] ⚠️ סנכרון TXT נכשל (" + txtUrl + "): " + e.message + " — עמודה Q כבר עודכנה, רק הקובץ לא.");
  }
}
function _extractTxtHeader_S07(txtContent) {
  if (!txtContent) return {};
  const result = {};
  const lines  = txtContent.split(/\r?\n/).slice(0, 6);
  lines.forEach(function(line) {
    const titleMatch = line.match(/^כותרת:\s*(.+?)\s{2,}/);
    if (titleMatch) result.title = titleMatch[1].trim();

    const issuerMatch = line.match(/^מנפיק:\s*(.+?)\s{2,}/);
    if (issuerMatch) result.issuer = issuerMatch[1].trim();

    const dateMatch = line.match(/^תאריך_מסמך:\s*(\S+)/);
    if (dateMatch) result.date = dateMatch[1].trim();

    const sizeMatch = line.match(/גודל_מקור:\s*(\S+\s*\S*)/);
    if (sizeMatch) result.size = sizeMatch[1].trim();

    const wordsMatch = line.match(/מספר_מילים:\s*(\d+)/);
    if (wordsMatch) result.words = parseInt(wordsMatch[1], 10);

    // [v2.10.0] תיקון שורש (חקירת אמינות עמודה Q) — שליפת הערך שS06 כתב
    // במקור לתוך כותרת קובץ ה-TXT, לשימוש כ-fallback וכעוגן השוואה
    // ב-executeS07Classification (במקום ברירת מחדל עיוורת ל"בינוני").
    const complexityMatch = line.match(/מורכבות:\s*(\S+)/);
    if (complexityMatch) result.complexity = complexityMatch[1].trim();
  });
  return result;
}

function _calculateDuplicates_S07(currentRow, sheet, currentTxtContent) {
  const MAX_ROWS = 500;
  const lastRow  = Math.min(sheet.getLastRow(), MAX_ROWS);
  if (lastRow < 2) return null;

  // [v2.12.0] Task 155(א) (בקשת עמוס) — אם השורה הנוכחית סומנה ידנית
  // כ"נבדק ידנית — לא רלוונטי (כפול)" (V, עמודה 22) — לא בודקים כפילות
  // בכלל. מונע לולאת-דגל-חוזר אחרי s08_cancelDuplicateFlag.
  const currentDismiss = String(sheet.getRange(currentRow, 22).getValue() || "").trim();
  if (currentDismiss.indexOf("(כפול)") !== -1) return null;

  const currentMeta = _extractTxtHeader_S07(currentTxtContent);
  if (!currentMeta.title && !currentMeta.issuer && !currentMeta.date) return null;

  // [v2.13.0] Task 152 — סינון "לא זוהה": אם כל 3 שדות = "לא זוהה" או ריק
  const isCurrentUndetected = (
    (currentMeta.title === "לא זוהה" || !currentMeta.title) &&
    (currentMeta.issuer === "לא זוהה" || !currentMeta.issuer) &&
    (currentMeta.date === "לא" || currentMeta.date === "לא זוהה" || !currentMeta.date)
  );
  if (isCurrentUndetected) return null;

  // ── שלב 1: קריאה אחת של עמודות I, J, K, X לזיכרון ──────────────
  const rangeData = sheet.getRange(2, 9, lastRow - 1, 16).getValues();
  // col 9=I(0), 10=J(1), 11=K(2) ... 24=X(15)

  const candidates = [];

  // ── שלב 2: סינון ראשוני לפי נתוני גליון בלבד ────────────────────
  for (var i = 0; i < rangeData.length; i++) {
    const sheetRow = i + 2;
    if (sheetRow === currentRow) continue;

    const rowTitle   = String(rangeData[i][0]  || "").trim(); // I
    const rowIssuer  = String(rangeData[i][1]  || "").trim(); // J
    const rowDate    = String(rangeData[i][2]  || "").trim(); // K
    const rowDismiss = String(rangeData[i][13] || "").trim(); // V(22)
    const rowTxtUrl  = String(rangeData[i][15] || "").trim(); // X(24)

    if (!rowTxtUrl) continue;
    // [v2.12.0] Task 155(א) — מדלג על מועמד שסומן ידנית "לא רלוונטי (כפול)"
    if (rowDismiss.indexOf("(כפול)") !== -1) continue;

    let quickScore = 0;

    if (currentMeta.title && rowTitle) {
      const a = currentMeta.title.toLowerCase();
      const b = rowTitle.toLowerCase();
      if (a.includes(b) || b.includes(a)) quickScore++;
    }
    if (currentMeta.issuer && rowIssuer &&
        currentMeta.issuer.toLowerCase() === rowIssuer.toLowerCase()) {
      quickScore++;
    }
    if (currentMeta.date && rowDate &&
        currentMeta.date === rowDate) {
      quickScore++;
    }

    if (quickScore >= 2) {
      candidates.push({ sheetRow: sheetRow, txtUrl: rowTxtUrl, quickScore: quickScore });
    }
  }

  if (candidates.length === 0) return null;

  // ── שלב 3: קריאת Drive רק לשורות מועמדות ────────────────────────
  for (var c = 0; c < candidates.length; c++) {
    const cand = candidates[c];

    let otherContent = "";
    try {
      otherContent = _fetchTextFromUrl_S07(cand.txtUrl);
    } catch (e) {
      continue;
    }

    const otherMeta = _extractTxtHeader_S07(otherContent);
    if (!otherMeta.title && !otherMeta.issuer) continue;

    // [v2.13.0] Task 152 — סינון "לא זוהה": דלג אם גם המועמד הזה לא מזוהה
    const isOtherUndetected = (
      (otherMeta.title === "לא זוהה" || !otherMeta.title) &&
      (otherMeta.issuer === "לא זוהה" || !otherMeta.issuer) &&
      (otherMeta.date === "לא" || otherMeta.date === "לא זוהה" || !otherMeta.date)
    );
    if (isOtherUndetected) continue;

    let score = 0;

    if (currentMeta.title && otherMeta.title) {
      const a = currentMeta.title.toLowerCase();
      const b = otherMeta.title.toLowerCase();
      if (a.includes(b) || b.includes(a)) score++;
    }
    if (currentMeta.issuer && otherMeta.issuer &&
        currentMeta.issuer.toLowerCase() === otherMeta.issuer.toLowerCase()) {
      score++;
    }
    if (currentMeta.date && otherMeta.date &&
        currentMeta.date === otherMeta.date) {
      score++;
    }
    if (currentMeta.size && otherMeta.size &&
        currentMeta.size === otherMeta.size) {
      score++;
    }
    if (currentMeta.words && otherMeta.words) {
      const diff = Math.abs(currentMeta.words - otherMeta.words);
      const pct  = diff / Math.max(currentMeta.words, otherMeta.words);
      if (pct <= 0.10) score++;
    }

    if (score >= 3) {
      Logger.log("[S07] כפול זוהה: שורה " + currentRow + " ↔ שורה " + cand.sheetRow +
                 " | quickScore: " + cand.quickScore + "/3 | finalScore: " + score + "/5");
      return { sheetRow: cand.sheetRow, score: score };
    }
  }

  return null;
}

// ══════════════════════════════════════════════════════════════════
// דוגמאות למידה
// ══════════════════════════════════════════════════════════════════

function _getLearningExamples_S07(ss, fullText) {
  try {
    const exSheet = ss.getSheetByName("דוגמאות_למידה");
    if (!exSheet) return "";

    // [v2.11.0] Task 156(1) — תיקון באג שורש: FIRST_DATA_ROW (5) במקום
    // "2" קשיח. לאחר מיגרציית Task 154 (הזזת נתונים 1→4), שורה 2 היא
    // שורת הקפאה/כותרת — לא נתונים אמיתיים.
    const firstDataRow = SHEET_CONFIG["דוגמאות_למידה"].FIRST_DATA_ROW;
    const lastRow = exSheet.getLastRow();
    if (lastRow < firstDataRow) return "";

    // עמודות לפי SHEETS_MAP["דוגמאות_למידה"]: 1=Subject, 2=Issuer,
    // 3=Classification.
    const numRows = lastRow - firstDataRow + 1;
    const allRows = exSheet.getRange(firstDataRow, 1, numRows, 3).getValues();

    // [v2.11.0] Task 156(2) — סריקת התאמת מנפיק בטקסט הגולמי של המסמך
    // החדש (חיפוש טקסט רגיל, לא AI, לא קריאת Gemini נוספת). מנפיק לא
    // ריק שמופיע כתת-מחרוזת ב-fullText — מטרה: מנפיק חוזר (למשל
    // "אסותא") ילמד את המודל לזהות תבנית.
    var matchedRows = [];
    if (fullText) {
      var haystack = fullText.toLowerCase();
      matchedRows = allRows.filter(function(r) {
        var issuer = (r[1] || "").toString().trim();
        return issuer && haystack.indexOf(issuer.toLowerCase()) !== -1;
      });
    }

    // [v2.11.0] Task 156 — הגבלה ל-5 דוגמאות מקסימום לאותו מנפיק (בקשת
    // עמוס, מונע פרומפט ענק כשלמנפיק יש הרבה שורות דוגמה). אין התאמה
    // → נפילה לברירת מחדל (3 השורות הראשונות, כפי שהיה לפני Task 156).
    const dataToUse = matchedRows.length > 0
      ? matchedRows.slice(0, 5)
      : allRows.slice(0, 3);

    let out = "\n--- דוגמאות לסיווג נכון ---\n";
    dataToUse.forEach(function(r) {
      if (r[0]) out += "טקסט: " + r[0] + " | מנפיק: " + (r[1] || "") + " | קטגוריה: " + (r[2] || "") + "\n";
    });
    return out;
  } catch (e) { return ""; }
}

// ══════════════════════════════════════════════════════════════════
// קריאה ל-AI
// ══════════════════════════════════════════════════════════════════

function _callAiWithFullPrompt_S07(text, extractor, examples) {
  const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
  if (!apiKey) throw new Error("GEMINI_API_KEY חסר ב-Script Properties");

  const fullPrompt =
    "אתה עוזר אדמיניסטרטיבי רפואי מומחה בישראל.\n" +
    "החזר JSON בלבד ללא טקסט נוסף:\n" +
    "{ \"title\": \"\", \"issuer\": \"\", \"date\": \"\", \"category\": \"\", \"complexity\": \"\" }\n" +
    "ערכי category חוקיים: רפואי / חשבונאי / משפטי / ביטוחי / אחר\n" +
    "חשוב: category חייב להיות בדיוק אחד מהערכים הנ\"ל — ללא מילת 'מסמך' לפניו.\n" + // [v2.6.0] Task 73
    "ערכי complexity חוקיים: פשוט / בינוני / מורכב\n" +
    // [v2.10.0] תיקון שורש (חקירת אמינות עמודה Q, בקשת עמוס) — רובריקה
    // אוניברסלית (לא תלוית קטגוריה — רפואי/חשבונאי/משפטי/ביטוחי/אחר כולם
    // נשפטים לפי אותם ארבעה קריטריונים מבניים). קודם לכן לא היה שום
    // קריטריון כלל, רק שלוש האפשרויות בשמן.
    "דרג את מורכבות התוכן (לא מורכבות טכנית/סריקה) לפי:\n" +
    "- מספר נושאים/ישויות נפרדים במסמך\n" +
    "- צפיפות מונחים מקצועיים\n" +
    "- כמות נתונים/ערכים לחילוץ\n" +
    "- מידת התלות בהקשר חיצוני להבנה מלאה\n" +
    "פשוט: נושא אחד, מעט מונחים, מעט נתונים, לא דורש הקשר חיצוני\n" +
    "בינוני: 2-3 נושאים קשורים, מונחים מפוזרים, נתונים בינוניים\n" +
    "מורכב: 4+ נושאים או מבנה רב-שכבתי, מונחים צפופים, הרבה נתונים, דורש הקשר חיצוני\n" +
    "חובה למלא לפחות title ו-category.\n" +
    examples +
    "\nהטקסט:\n" + text;

  const url = extractor.url + "?key=" + apiKey;

  const response = UrlFetchApp.fetch(url, {
    method:             "post",
    contentType:        "application/json",
    // [v2.10.0] תיקון שורש (בקשת עמוס) — נוסף temperature:0.1, כמו שכבר
    // קיים במסלולי S06 PDF/תמונה — צמצום אקראיות בשיפוט מורכבות סובייקטיבי.
    payload:            JSON.stringify({
      contents:         [{ parts: [{ text: fullPrompt }] }],
      generationConfig: { temperature: 0.1 }
    }),
    muteHttpExceptions: true
  });

  const code = response.getResponseCode();
  if (code === 429) throw new Error("429: חריגת קצב RPM — המתן ונסה שוב");
  if (code === 503) throw new Error("503: שרת עמוס — נסה שוב");
  if (code !== 200) throw new Error("AI_API_FAIL_" + code + ": " + response.getContentText().substring(0, 150));

  let json;
  try { json = JSON.parse(response.getContentText()); }
  catch (e) { throw new Error("AI_RESPONSE_NOT_JSON"); }

  const rawText = (json.candidates &&
                   json.candidates[0] &&
                   json.candidates[0].content &&
                   json.candidates[0].content.parts &&
                   json.candidates[0].content.parts[0] &&
                   json.candidates[0].content.parts[0].text) || "";

  if (!rawText || rawText.trim() === "")
    throw new Error("AI_EMPTY_CONTENT: AI החזיר תוכן ריק");

  try {
    const cleaned = rawText.replace(/```json|```/g, "").trim();
    const parsed  = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== "object")
      throw new Error("AI_INVALID_STRUCTURE");
    return parsed;
  } catch (e) { throw new Error("AI_JSON_PARSE_FAIL: " + e.message); }
}

// ══════════════════════════════════════════════════════════════════
// ולידציה
// ══════════════════════════════════════════════════════════════════

function _isFilled_S07(v) {
  return v !== null && v !== undefined && String(v).trim() !== "";
}

// [Task 176] מזהה ערכי-סנטינל של "AI לא הצליח לזהות" — שונים מ"ריק"
// טכנית (מחרוזת לא-ריקה: 'לא זוהה' באורך 4 תווים עובר את _isFilled_S07
// בלי בעיה), אך מהותית אין כאן תוכן אמיתי שחולץ. בלי הבדיקה הזו,
// _countFilledFields_S07 סופר 'לא זוהה' כ"שדה מלא" — מה שגורם למסמך
// עם 0 מילים (למשל כשל OCR) "לעבור סיווג בהצלחה" עם ערכים כוזבים.
function _isAiUnknownSentinel_S07(v) {
  if (!_isFilled_S07(v)) return true;
  var t = String(v).trim();
  return t === "לא זוהה" || t === "לא";
}
function _countFilledFields_S07(ai) {
  return [ai.title, ai.issuer, ai.date, ai.category].filter(_isFilled_S07).length;
}

function _validateAiResult_S07(ai) {
  if (!ai || typeof ai !== "object")
    throw new Error("VALIDATION_FAIL_STRUCTURE");

  if (!_isFilled_S07(ai.title) || ai.title.trim().length < 3)
    throw new Error("VALIDATION_FAIL_TITLE: כותרת חסרה או קצרה");

  if (!_isFilled_S07(ai.category))
    throw new Error("VALIDATION_FAIL_CATEGORY: קטגוריה חסרה");

  // [v2.6.0] Task 73 — נרמול category: הסרת "מסמך " מקדים אם קיים
  if (ai.category) { ai.category = ai.category.trim().replace(/^מסמך\s+/, ""); }

  const allowed = ["רפואי", "חשבונאי", "משפטי", "ביטוחי", "אחר"];
  if (allowed.indexOf(ai.category.trim()) === -1)
    throw new Error("VALIDATION_FAIL_CATEGORY: לא חוקית — " + ai.category);

  if (_isFilled_S07(ai.issuer) && ai.issuer.trim().length < 3)
    throw new Error("VALIDATION_FAIL_ISSUER: מנפיק קצר מדי");

  if (_isFilled_S07(ai.date) && ai.date.trim().length < 4)
    throw new Error("VALIDATION_FAIL_DATE: תאריך קצר מדי");
}
// ══════════════════════════════════════════════════════════════════
// קריאת טקסט מ-TXT_URL
// ══════════════════════════════════════════════════════════════════

function _fetchTextFromUrl_S07(url) {
  try {
    var id = null;
    if (url.includes("id="))      id = url.split("id=")[1].split("&")[0];
    else if (url.includes("/d/")) id = url.split("/d/")[1].split("/")[0];
    if (!id) throw new Error("לא נמצא File ID ב-URL");

    const text = DriveApp.getFileById(id).getBlob().getDataAsString();

    if (!text || text.trim() === "")
      throw new Error("קובץ TXT קיים אך ריק");

    return text;

  } catch (e) {
    throw new Error("FETCH_TEXT_FAIL: " + e.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// בדיקת הרשאות כתיבה (כלי פיתוח)
// ══════════════════════════════════════════════════════════════════

function S07_ValidateWritePermissions() {
  const ui        = SpreadsheetApp.getUi();
  const sheetName = "ניהול_מיילים";
  const cols      = SHEETS_MAP[sheetName];
  const allowed   = cols
    .filter(function(c) { return c.writers.indexOf("S07") !== -1; })
    .map(function(c) { return c.name; });

  const actual = [
    "Doc_Title", "Doc_Issuer", "Doc_Date", "Doc_Category",
    "Pipeline_Status", "Extraction_Status", "Complexity",
    "Duplicate_Flag", "Error_Code", "Error_Detail"
  ];

  const forbidden = actual.filter(function(a) { return allowed.indexOf(a) === -1; });

  var report  = "בדיקת הרשאות כתיבה — S07\n";
  report     += "══════════════════════════════\n\n";
  report     += "✔ מותר לכתוב:\n" + allowed.join(", ") + "\n\n";
  report     += "📝 הקוד כותב בפועל:\n" + actual.join(", ") + "\n\n";

  if (forbidden.length) {
    report += "❌ אסור לכתוב:\n" + forbidden.join(", ");
    ui.alert("❌ הרשאות לא תקינות", report, ui.ButtonSet.OK);
  } else {
    report += "✅ תקין — אין חריגות.";
    ui.alert("✔ הרשאות תקינות", report, ui.ButtonSet.OK);
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #293] שערים מ2 (זהות) + מ3 (סיווג תוכן) — קריאת זהות קצרה ל-Gemini + בדיקות קוד.
// _s07_identityCall — קריאה אחת: PDF/תמונה עד 15MB → הקובץ המקורי (_s09_fetchOriginalPart);
//                     כל השאר → טקסט מתאם הקלט (S06). מחזירה תעודת זהות בלבד, בלי אירועים.
// _s07_gateCheck    — בדיקות קוד (פונקציה טהורה): מ2 — תאריך תקין וקיים בטקסט, מזהה וערכים בטקסט,
//                     כותרת ומנפיק, מנפיק מוכר; מ3 — נושא מהרשימה, נושא לא רפואי עם סימנים רפואיים,
//                     התאמת נושא לסוג המסמך, מנפיק פרטי במסמך רפואי. כל כשל = "ספק" → תור Claude.
// מנפיק (החלטת עמוס 20/12/2026): בעדיפות המוסד; שם הרופא בשדה doctor; בלי מוסד — issuer_kind "פרטי" → ספק.
// _s07_identityExamples — דוגמאות למידה מגליון דוגמאות_למידה, בלי דוגמאות של הקובץ הנבדק עצמו.
// לא כותבות לגליון ולא מחוברות לזרימה הקיימת של S07 — חיבור לייצור בשלב ד.
// ══════════════════════════════════════════════════════════════════
const S07_GATE = {
  TOPICS:          ["רפואי", "ביטוחי", "חשבונאי", "משפטי", "אחר"],
  MAX_KEY_VALUES:  20,
  VALUE_RATIO:     0.8,
  MIN_VALUES:      3,
  MIN_YEAR:        1950,
  THINKING_BUDGET: 1024,
  MAX_TEXT_CHARS:  30000,
  MAX_EXAMPLES:    8,
  MED_MARKERS:     ["ד\"ר", "ד״ר", "רופא", "מרפא", "בית חולים", "אבחנ", "בדיק", "תרופ", "ביופסי", "ניתוח",
                    "סיכום ביקור", "הפני", "מעבדה", "דימות", "פענוח", "טיפול", "מטופל", "Diagnosis", "mg"],
  MED_MARKERS_MIN: 3,
  MED_FAMILY_RE:   /בדיקת (דם|מעבדה|שמיעה|דימות|שתן)|בדיקה (רפואית|פתולוגית|גנטית)|ביקור|שחרור|הפני|פענוח|פתולוג|מרשם|חיסונ|דימות|אקו|MRI|CT|מעבדה|הולטר|ביופסי|צילום חזה|חוות דעת רפואית/,
  ISSUER_KINDS:    ["מוסד", "פרטי"],
  NONMED_FAMILY_RE: /קבלה|חשבונית|חשבון|דוח שנתי|דו"ח שנתי|פוליסה|תביעה|תורנות|אישור ניהול/,
  ISSUER_STOP:     ["מרכז", "רפואי", "אוניברסיטאי", "שירותי", "שרותי", "רפואה", "בע\"מ", "בעמ", "סניף", "היחידה", "מרפאה", "מרפאת"]
};

function _s07_identityPrompt(examplesBlock) {
  return `אתה מזהה מסמכים. קרא את המסמך המצורף והחזר JSON בלבד (ללא טקסט נוסף) במבנה:
{"topic":"","family":"","title":"","issuer":"","issuer_kind":"","doctor":"","date":"","identifier":"","key_values":[""]}
כללים:
- topic — אחד בדיוק מ: ${S07_GATE.TOPICS.map(function (t) { return '"' + t + '"'; }).join(" | ")}. מסמך שעוסק בבריאות המטופל (בדיקה, סיכום, הפניה, מרשם, חוות דעת) = "רפואי". קבלה, חשבונית, תביעת ביטוח, אישור חשבון — לא "רפואי"
- family — סוג המסמך בכמה מילים (למשל "דוח בדיקת דימות", "בדיקת מעבדה", "סיכום ביקור", "סיכום שחרור", "הפניה", "חוות דעת", "דוח פתולוגיה", "קבלה", "חשבונית")
- title — הכותרת האמיתית של המסמך, כפי שכתובה בו
- issuer — המוסד שהפיק את המסמך (בית חולים, קופת חולים, מכון, מעבדה, חברה). אם יש מוסד — תמיד המוסד, לא שם הרופא ולא שם המחלקה. רק אם אין שום מוסד (רופא או מרפאה פרטיים) — שם המרפאה או הרופא
- issuer_kind — "מוסד" אם issuer הוא מוסד; "פרטי" אם אין מוסד ו-issuer הוא רופא או מרפאה פרטיים
- doctor — שם הרופא החתום או המטפל, אם כתוב. אם אין — ריק
- date — תאריך ביצוע הבדיקה / הניתוח / הביקור, או תאריך המסמך אם אינו רפואי, בפורמט DD/MM/YYYY. לא תאריך הדפסה או הורדה. אם אין תאריך — ריק. לעולם אל תנחש תאריך
- identifier — מספר מזהה של המסמך עצמו שכתוב בו (מספר דוח, הזמנה, דגימה, פתולוגיה, קבלה, תביעה). לא מספר תעודת זהות של המטופל, לא מספר טלפון ולא מספר חבר. אם אין — ריק
- key_values — עד ${S07_GATE.MAX_KEY_VALUES} ערכים מספריים מתוכן המסמך, כל אחד בדיוק כפי שנכתב (ללא יחידה): תוצאות, מדידות, סכומים. לא טווחי נורמה / ערכי ייחוס, לא מספר טלפון, תעודת זהות או מיקוד. לעולם לא פרטי כרטיס אשראי (גם לא 4 ספרות אחרונות, תוקף או שובר) ולא מספר בנק, סניף או חשבון. אם אין — מערך ריק
- אל תמציא מידע שאינו במסמך${examplesBlock || ""}`;
}

// דוגמאות למידה לזהות — עמודות לפי SHEETS_MAP["דוגמאות_למידה"]: A Subject, B Issuer, C Classification,
// E Original_File_ID, G Doc_Date. דוגמה של הקובץ הנבדק עצמו לא נכללת. עדיפות למנפיק שמופיע בטקסט.
function _s07_identityExamples(ss, excludeFileId, text) {
  try {
    const sh = ss.getSheetByName("דוגמאות_למידה");
    if (!sh) return "";
    const first = SHEET_CONFIG["דוגמאות_למידה"].FIRST_DATA_ROW;
    const last  = sh.getLastRow();
    if (last < first) return "";
    const rows = sh.getRange(first, 1, last - first + 1, 7).getValues().filter(function (r) {
      return String(r[0] || "").trim() && String(r[4] || "").trim() !== String(excludeFileId || "").trim();
    });
    const hay = String(text || "").toLowerCase();
    const matched = rows.filter(function (r) {
      const iss = String(r[1] || "").trim().toLowerCase();
      return iss && hay && hay.indexOf(iss) !== -1;
    });
    const use = (matched.length ? matched : rows).slice(0, S07_GATE.MAX_EXAMPLES);
    if (!use.length) return "";
    return "\nדוגמאות לזהות שאושרה ידנית (כותרת | מנפיק | נושא | תאריך):\n" + use.map(function (r) {
      const d = r[6] instanceof Date ? Utilities.formatDate(r[6], Session.getScriptTimeZone(), "dd/MM/yyyy") : String(r[6] || "");
      return "- " + String(r[0]).trim() + " | " + String(r[1] || "").trim() + " | " + String(r[2] || "").trim() + " | " + d.trim();
    }).join("\n");
  } catch (e) {
    Logger.log("[S07 מ2] ⚠️ דוגמאות למידה לא נקראו: " + e.message);
    return "";
  }
}

function _s07_identityCall(fileId, adapterText, examplesBlock) {
  const res = { identity: null, source: "", seconds: 0, tokensIn: 0, tokensOut: 0, tokensThink: 0, error: "" };
  const t0 = Date.now();
  try {
    const original = _s09_fetchOriginalPart(fileId);
    let parts;
    if (original) {
      res.source = "קובץ מקורי";
      parts = [original, { text: _s07_identityPrompt(examplesBlock) }];
    } else {
      const txt = String(adapterText || "").substring(0, S07_GATE.MAX_TEXT_CHARS);
      if (!txt.trim()) throw new Error("NO_INPUT: אין קובץ מקורי נתמך ואין טקסט מתאם");
      res.source = "טקסט מתאם";
      parts = [{ text: _s07_identityPrompt(examplesBlock) + "\n\nטקסט המסמך:\n" + txt }];
    }
    const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + S09_GEMINI_MODEL + ":generateContent?key=" + apiKey;
    const payload = {
      contents: [{ parts: parts }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 4096,
                          thinkingConfig: { thinkingBudget: S07_GATE.THINKING_BUDGET } }
    };
    const resp = UrlFetchApp.fetch(url, { method: "post", contentType: "application/json",
                                          payload: JSON.stringify(payload), muteHttpExceptions: true });
    if (resp.getResponseCode() !== 200) throw new Error("HTTP_" + resp.getResponseCode() + ": " + resp.getContentText().substring(0, 200));
    const json = JSON.parse(resp.getContentText());
    const u = json.usageMetadata || {};
    res.tokensIn = u.promptTokenCount || 0;
    res.tokensOut = u.candidatesTokenCount || 0;
    res.tokensThink = u.thoughtsTokenCount || 0;
    const cand = json.candidates && json.candidates[0];
    if (!cand) throw new Error("NO_CANDIDATE");
    const tp = ((cand.content && cand.content.parts) || []).filter(function (p) { return p.text && !p.thought; }).pop();
    if (!tp) throw new Error("NO_TEXT_PART (" + (cand.finishReason || "") + ")");
    const raw = tp.text.replace(/```json/g, "").replace(/```/g, "").trim();
    let obj;
    try { obj = JSON.parse(raw); }
    catch (e1) {
      // רשת ביטחון — גרשיים עבריים לא מסומנים ופסיק מיותר (כמו ב-S09)
      obj = JSON.parse(raw.replace(/([\u0590-\u05FF])"([\u0590-\u05FF])/g, "$1\u05F4$2").replace(/,(\s*[}\]])/g, "$1"));
    }
    const str = function (v) { return v === undefined || v === null ? "" : String(v).trim(); };
    res.identity = {
      topic:      str(obj.topic),
      family:     str(obj.family),
      title:      str(obj.title),
      issuer:     str(obj.issuer),
      issuer_kind: S07_GATE.ISSUER_KINDS.indexOf(str(obj.issuer_kind)) !== -1 ? str(obj.issuer_kind) : "מוסד",
      doctor:     str(obj.doctor),
      date:       _s09n_normalizeDate(str(obj.date)),
      identifier: str(obj.identifier),
      key_values: (Array.isArray(obj.key_values) ? obj.key_values : []).map(str)
                    .filter(function (v) { return v !== ""; }).slice(0, S07_GATE.MAX_KEY_VALUES)
    };
  } catch (e) {
    res.error = e.message;
  }
  res.seconds = Math.round((Date.now() - t0) / 100) / 10;
  return res;
}

// נרמול לשם השוואה — בלי גרשיים, סימני פיסוק ורווחים כפולים
function _s07_norm(s) {
  return String(s || "").replace(/["'״׳`.,()\-–|\/]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

// מנפיק מוכר — אותו שם, או שם אחד מכיל את השני, או מילה משמעותית משותפת (4 אותיות ומעלה, לא ממילות הרשימה הכללית)
function _s07_issuerKnown(issuer, knownIssuers) {
  const a = _s07_norm(issuer);
  if (!a) return false;
  const words = a.split(" ").filter(function (w) { return w.length >= 4 && S07_GATE.ISSUER_STOP.indexOf(w) === -1; });
  return (knownIssuers || []).some(function (k) {
    const b = _s07_norm(k);
    if (!b) return false;
    if (a === b || a.indexOf(b) !== -1 || b.indexOf(a) !== -1) return true;
    return words.some(function (w) { return (" " + b + " ").indexOf(" " + w + " ") !== -1; });
  });
}

// מסמך אישי (נושא לא רפואי) בלי מנפיק — המנפיק הוא בעל המערכת (כמו בדוגמאות הלמידה). החלטת עמוס 20/12/2026.
const S07_OWNER_ISSUER = "עמוס";

// הערה: מסמך לא רפואי בלי מנפיק — השער משלים identity.issuer = S07_OWNER_ISSUER (השינוי היחיד בתעודה),
// ומסמך לא רפואי בלי תאריך אינו ספק. במסמך רפואי — מנפיק ריק / תאריך חסר נשארים ספק.
function _s07_gateCheck(identity, text, textOk, knownIssuers) {
  const out = { verdict: "תקין", reasons: [] };
  const doubt = function (r) { out.verdict = "ספק"; out.reasons.push(r); };
  const id = identity || {};
  const personal = S07_GATE.TOPICS.indexOf(id.topic) !== -1 && id.topic !== "רפואי";
  if (personal && !id.issuer) {
    id.issuer = S07_OWNER_ISSUER;
    out.reasons.push("הערה: מנפיק הושלם — מסמך אישי (" + S07_OWNER_ISSUER + ")");
  }
  const body = textOk ? String(text || "") : "";
  const flat = body.replace(/\s+/g, "");
  const nums = {};
  (body.match(/\d+(?:[.,]\d+)*/g) || []).forEach(function (n) { nums[n] = true; });

  // מ2 — זהות
  if (!id.title)  doubt("2.5 כותרת ריקה");
  if (!id.issuer) doubt("2.5 מנפיק ריק");
  else if (id.issuer !== S07_OWNER_ISSUER && !_s07_issuerKnown(id.issuer, knownIssuers)) doubt("2.6 מנפיק חדש: " + id.issuer);
  if (id.topic === "רפואי" && id.issuer_kind === "פרטי") doubt("2.7 מסמך רפואי ממנפיק פרטי (בלי מוסד): " + (id.issuer || id.doctor));

  const m = String(id.date || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!id.date) {
    if (personal) out.reasons.push("הערה: מסמך אישי בלי תאריך");
    else doubt("2.1 אין תאריך");
  } else if (!m) {
    doubt("2.1 תאריך לא בפורמט DD/MM/YYYY: " + id.date);
  } else {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    const valid = d.getFullYear() === Number(m[3]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[1]);
    if (!valid) doubt("2.1 תאריך לא קיים בלוח: " + id.date);
    else if (Number(m[3]) < S07_GATE.MIN_YEAR) doubt("2.1 תאריך לפני " + S07_GATE.MIN_YEAR + ": " + id.date);
    else if (d.getTime() > Date.now()) doubt("2.1 תאריך עתידי: " + id.date);
    else if (textOk) {
      const dd = m[1], mm = m[2], yyyy = m[3], yy = yyyy.substring(2);
      const d1 = String(Number(dd)), m1 = String(Number(mm));
      const forms = [dd + "/" + mm + "/" + yyyy, dd + "." + mm + "." + yyyy, dd + "-" + mm + "-" + yyyy,
                     d1 + "/" + m1 + "/" + yyyy, d1 + "." + m1 + "." + yyyy, d1 + "-" + m1 + "-" + yyyy,
                     dd + "/" + mm + "/" + yy, dd + "." + mm + "." + yy, dd + "-" + mm + "-" + yy,
                     yyyy + "-" + mm + "-" + dd, dd + mm + yyyy, dd + mm + yy];
      if (!forms.some(function (f) { return flat.indexOf(f) !== -1; })) doubt("2.2 התאריך לא נמצא בטקסט: " + id.date);
    }
  }

  if (!textOk) {
    doubt("2.2-2.4 אין טקסט תקין לאימות (ריק / משובש)");
  } else {
    const ident = String(id.identifier || "").replace(/\s+/g, "");
    if (ident && flat.indexOf(ident) === -1) {
      const digits = ident.replace(/\D/g, "");
      if (digits.length < 4 || flat.replace(/\D/g, "").indexOf(digits) === -1) {
        doubt("2.3 המזהה לא נמצא בטקסט: " + id.identifier);
      }
    }
    const vals = (id.key_values || []).filter(function (v) { return /\d/.test(v); });
    if (vals.length >= S07_GATE.MIN_VALUES) {
      const found = vals.filter(function (v) {
        const t = (v.match(/\d+(?:[.,]\d+)*/g) || []);
        return t.length && t.every(function (n) { return nums[n]; });
      }).length;
      if (found / vals.length < S07_GATE.VALUE_RATIO) doubt("2.4 רק " + found + " מתוך " + vals.length + " ערכים נמצאו בטקסט");
    }
  }

  // מ3 — סיווג תוכן
  if (S07_GATE.TOPICS.indexOf(id.topic) === -1) doubt("3.1 נושא מחוץ לרשימה: " + (id.topic || "ריק"));
  if (id.topic && id.topic !== "רפואי" && textOk) {
    const hits = S07_GATE.MED_MARKERS.filter(function (w) { return body.indexOf(w) !== -1; });
    if (hits.length >= S07_GATE.MED_MARKERS_MIN) doubt("3.2 נושא " + id.topic + " אבל סימנים רפואיים בטקסט: " + hits.join(", "));
  }
  const fam = String(id.family || "");
  if (id.topic === "רפואי" && S07_GATE.NONMED_FAMILY_RE.test(fam) && !S07_GATE.MED_FAMILY_RE.test(fam)) {
    doubt("3.3 נושא רפואי אבל סוג המסמך: " + fam);
  }
  if (id.topic && id.topic !== "רפואי" && S07_GATE.MED_FAMILY_RE.test(fam) && !S07_GATE.NONMED_FAMILY_RE.test(fam)) {
    doubt("3.3 נושא " + id.topic + " אבל סוג המסמך רפואי: " + fam);
  }
  return out;
}

// ══════════════════════════════════════════════════════════════════
// [Task #293 — שלב ד] שערים מ2 (זהות) + מ3 (סיווג תוכן) בייצור — מריץ לשורות "הומר ל-TXT" שעדיין לא סווגו
// (I ו-Z ריקים — שורות ישנות שסווגו במסלול הישן לא נוגעים בהן; טיפול בהן — בפאזות).
// קריאת זהות (_s07_identityCall) + בדיקות קוד (_s07_gateCheck) → I-L + תעודת זהות ב-Z (התבנית של S09)
// → M לפי מודל הסטטוסים: רפואי תקין → "עבר סיווג" | לא רפואי תקין → "סווג — לא רפואי" | ספק → "ממתין ל-Claude".
// שגיאה זמנית (429/503) — השורה נשארת "הומר ל-TXT" לניסיון חוזר. נקודות הכניסה classifyDocument,
// _processS07Batch ו-run_S07_ActiveRow מופנות לכאן; הסיווג הישן (executeS07Classification) — קוד מת.
// ══════════════════════════════════════════════════════════════════
const S07_RUN = {
  STATUS_IN: "הומר ל-TXT",
  MAX_MS:    270000
};

// שורה שהשער מטפל בה: סטטוס "הומר ל-TXT", בלי כותרת (I) ובלי תעודת זהות (Z)
function _s07_isGateRow(r) {
  return (r[0] || "").toString().trim() !== "" &&
         (r[12] || "").toString().trim() === S07_RUN.STATUS_IN &&
         (r[8] || "").toString().trim() === "" &&
         (r[25] || "").toString().trim() === "";
}

// מנפיקים מוכרים: J של שאר השורות (בלי שורות בספק ובלי "לא זוהה") + עמודה B בדוגמאות_למידה (בלי הקובץ עצמו)
function _s07_knownIssuers(ss, data, selfIndex) {
  const selfId = (data[selfIndex][0] || "").toString().trim();
  const out = [];
  data.forEach(function (r, i) {
    if (i === selfIndex) return;
    const j = (r[9] || "").toString().trim();
    const m = (r[12] || "").toString().trim();
    if (j && j !== "לא זוהה" && m !== "ממתין ל-Claude") out.push(j);
  });
  const learn = ss.getSheetByName("דוגמאות_למידה");
  if (learn && learn.getLastRow() >= SHEET_CONFIG["דוגמאות_למידה"].FIRST_DATA_ROW) {
    const lf = SHEET_CONFIG["דוגמאות_למידה"].FIRST_DATA_ROW;
    learn.getRange(lf, 1, learn.getLastRow() - lf + 1, 5).getValues().forEach(function (r) {
      const j = (r[1] || "").toString().trim();
      if (j && (r[4] || "").toString().trim() !== selfId) out.push(j);
    });
  }
  return out;
}

// טקסט המתאם מקובץ ה-TXT (X) — בלי 4 שורות הכותרת; קובץ בלי הסימון — כל התוכן
function _s07_adapterBody(url) {
  if (!url) return "";
  const content = _fetchTextFromUrl_S07(url);
  const m = content.match(/\nטקסט מלא \([^)]*\):\n/);
  return m ? content.substring(m.index + m[0].length) : content;
}

// תוכנית כתיבה — פונקציה טהורה. call מ-_s07_identityCall, gate מ-_s07_gateCheck (או null אם הקריאה נכשלה)
function _s07_gatePlan(call, gate) {
  const plan = { m: "", s: "", t: "", identity: null, retry: false };
  if (!call.identity) {
    plan.retry = /HTTP_429|HTTP_503/.test(call.error || "");
    plan.m = plan.retry ? S07_RUN.STATUS_IN : "ממתין ל-Claude";
    plan.s = "S07_ERR";
    plan.t = "קריאת הזהות נכשלה: " + String(call.error || "").substring(0, 150);
    return plan;
  }
  plan.identity = call.identity;
  plan.t = gate.reasons.join(" | ");
  if (gate.verdict === "ספק") {
    plan.m = "ממתין ל-Claude";
    plan.s = "S07_GATE";
  } else {
    plan.m = call.identity.topic === "רפואי" ? "עבר סיווג" : "סווג — לא רפואי";
  }
  return plan;
}

// [Task #197] הזהות נקראת מהמסמך המקורי, שבו פרטי התשלום גלויים. במסמך שהוסתר בו משהו (S06_MASK בטקסט) —
// נשמרים רק ערכים שמופיעים בטקסט המוסתר. בכל מסמך — ערך שהוא עצמו IBAN או מספר כרטיס מוסתר נמחק.
function _s07_dropFinancial(identity, body) {
  const masked = String(body || "").indexOf(S06_MASK) !== -1;
  const keep = function (v) {
    if (/[xX*•]{4,}\s?-?\d{4}|IL\d{2}[ -]?(?:\d[ -]?){16,23}\d/i.test(v)) return false;
    return !masked || !/\d/.test(v) || String(body).indexOf(v) !== -1;
  };
  identity.key_values = (identity.key_values || []).filter(keep);
  if (identity.identifier && !keep(identity.identifier)) identity.identifier = "";
}

// שורה אחת: קריאת זהות + שער → כתיבה. data — כל שורות הגליון (A-Z), i — אינדקס השורה בתוכן
function _s07_gateRow(ss, sheet, data, i, firstRow) {
  const row    = i + firstRow;
  const fileId = (data[i][0] || "").toString().trim();
  let body = "";
  try { body = _s07_adapterBody((data[i][23] || "").toString().trim()); }
  catch (e) { Logger.log("[S07] ⚠️ שורה " + row + " — טקסט המתאם לא נקרא: " + e.message); }
  const textOk = !!body.trim() && _s06_textQuality(body).ratio <= S06_ADAPTER.GARBLE_RATIO;

  const call = _s07_identityCall(fileId, body, _s07_identityExamples(ss, fileId, body));
  if (call.identity) _s07_dropFinancial(call.identity, body); // [Task #197] לפני הבדיקות והכתיבה
  const gate = call.identity ? _s07_gateCheck(call.identity, body, textOk, _s07_knownIssuers(ss, data, i)) : null;
  const plan = _s07_gatePlan(call, gate);

  if (plan.identity) {
    plan.identity.gate = { verdict: gate.verdict, reasons: gate.reasons, source: call.source,
                           tokensIn: call.tokensIn, tokensOut: call.tokensOut, tokensThink: call.tokensThink, seconds: call.seconds };
    _s09n_writeIdentity(sheet, row, plan.identity);
  }
  sheet.getRange(row, 13).setValue(plan.m);
  sheet.getRange(row, 19).setValue(plan.s);
  sheet.getRange(row, 20).setValue(plan.t);
  return { plan: plan, call: call };
}

function _s07_gateBatch() {
  const t0 = Date.now();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ניהול_מיילים");
  if (!sheet) return;
  const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  if (lastRow < firstRow) return;

  const data = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, 26).getValues();
  const idx = [];
  data.forEach(function (r, i) { if (_s07_isGateRow(r)) idx.push(i); });
  if (idx.length === 0) {
    ss.toast("אין שורות לסיווג (\"" + S07_RUN.STATUS_IN + "\" בלי כותרת ובלי תעודת זהות)", "S07 — שערים מ2-מ3", 5);
    return;
  }

  const counts = {};
  let done = 0, stoppedAt = 0;
  for (let k = 0; k < idx.length; k++) {
    if (Date.now() - t0 > S07_RUN.MAX_MS) { stoppedAt = idx[k] + firstRow; break; }
    const r = _s07_gateRow(ss, sheet, data, idx[k], firstRow);
    counts[r.plan.m] = (counts[r.plan.m] || 0) + 1;
    Logger.log("[S07] שורה " + (idx[k] + firstRow) + " | " + r.plan.m + " | " + r.call.source + " | " + r.call.seconds + " שניות" +
               (r.plan.t ? " | " + r.plan.t : ""));
    done++;
    SpreadsheetApp.flush();
    if (r.plan.retry) { stoppedAt = idx[k] + firstRow; break; }  // 429/503 — עוצרים, ניסיון חוזר בהרצה הבאה
  }
  const summary = Object.keys(counts).map(function (m) { return m + ": " + counts[m]; }).join(" | ");
  Logger.log("[S07] שערים מ2-מ3 — עובדו " + done + " מתוך " + idx.length + " | " + summary +
             (stoppedAt ? " | ⏸ נעצר בשורה " + stoppedAt + " — להריץ שוב" : ""));
  ss.toast("עובדו " + done + " מתוך " + idx.length + (summary ? " | " + summary : "") +
           (stoppedAt ? " | נעצר — להריץ שוב" : ""), "S07 — שערים מ2-מ3", 8);
}

function _s07_gateActiveRow(sheet, row) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const firstRow = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  if (row < firstRow) {
    SpreadsheetApp.getUi().alert("⚠️ שורה מוגנת (1-" + (firstRow - 1) + ") — לא ניתן לסווג.");
    return;
  }
  const data = sheet.getRange(firstRow, 1, sheet.getLastRow() - firstRow + 1, 26).getValues();
  const i = row - firstRow;
  if (!_s07_isGateRow(data[i])) {
    SpreadsheetApp.getUi().alert("S07 — שערים מ2-מ3",
      "שורה " + row + ": S07 מסווג רק שורה במצב \"" + S07_RUN.STATUS_IN + "\" שעדיין אין לה כותרת (I) ותעודת זהות (Z).\n" +
      "סטטוס M נוכחי: \"" + ((data[i][12] || "").toString().trim() || "ריק") + "\".",
      SpreadsheetApp.getUi().ButtonSet.OK);
    return;
  }
  const r = _s07_gateRow(ss, sheet, data, i, firstRow);
  sheet.getRange(row, 13).activate();
  ss.toast("שורה " + row + ": " + r.plan.m + (r.plan.t ? " | " + r.plan.t.substring(0, 120) : ""), "S07 — שערים מ2-מ3", 8);
}