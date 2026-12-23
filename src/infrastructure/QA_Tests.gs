/**
 * @file        QA_Tests.gs
 * @version     2.3.0 | @updated 23/12/2026 21:40 | @service QA
 * @description קובץ לתוכניות זמניות בלבד — הרצה ידנית מהעורך, ומחיקה אחרי שהמשימה אומתה.
 *              כל תוכנית: תצוגה מקדימה (בלי כתיבה) ← ביצוע ← קריאה חוזרת ודיווח "נכתב ואומת" ביומן.
 *              הקוד החד-פעמי הישן (משימות #177–#296) נמחק 13/12/2026 — שמור בהיסטוריית הגיט.
 * @impacts     qa293Y_run בלבד: יומן_אירועים_רפואי (עדכון A, C, E, F, H, I ב-30 שורות, והוספת 7 שורות מהגיבוי בסוף),
 *              בדיקות_צנרת (גיבוי). qa293Y_preview — קריאה בלבד.
 * @callers     הרצה ידנית מהעורך בלבד
 * @functions   qa293_ss_ | qa293Y_plan_ | qa293Y_preview | qa293Y_run
 * @changes     [v2.3.0] Task #293 — החלטות תור Claude ליומן והשלמת מסמך 97 מהגיבוי; נמחקה qa293X (בוצעה)
 */

// ══════════════════════════════════════════════════════════════════
// [#293] עזר משותף לתוכניות הבדיקה (התוכניות של שערים מ1-מ4, שלבי הניסוי והבדיקות היבשות qa293M-qa293U הסתיימו
// ונמחקו 22/12/2026; התוצאות — בלשונית בדיקות_צנרת ובמסמך T293_gates_plan)
// ══════════════════════════════════════════════════════════════════
const QA293_SS_ID = "1uYnt-wleYpuk1ZrX7fTn2HDZ12PNWBEFRDGqHQN_U4I";
const QA293_SRC   = "ניהול_מיילים";
const QA293_TAB   = "בדיקות_צנרת";
const QA293_MAX_MS = 270000;

function qa293_ss_() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(QA293_SS_ID);
}

// ══════════════════════════════════════════════════════════════════
// [#293] תוכנית זמנית: החלטות תור Claude לפני S13 (אושרו ע"י עמוס 23/12/2026 21:30), והשלמת מסמך 97 מהגיבוי.
//   • QA293Y_EDITS — שורת יומן, הסיכום הצפוי בה (E; לא זהה = עוצרים), והעמודות לעדכון. "לא נכתב" ב-I = נשארת ביומן בלבד
//   • QA293Y_RESTORE — סיכומים של שורות מסמך 97 בגיבוי (לשונית בדיקות_צנרת), שנוספות לסוף היומן
// קודם qa293Y_preview (קריאה בלבד), ורק אחריה qa293Y_run: בדיקות ← גיבוי ← כתיבה ← קריאה חוזרת. שום שורה לא נמחקת.
// ══════════════════════════════════════════════════════════════════
const QA293Y_JOURNAL = "יומן_אירועים_רפואי";
const QA293Y_DOC97   = "113-22vhvdB1nQrKcGgZVbQuM197uz48z";
const QA293Y_ROWS    = 632; // השורה האחרונה ביומן בזמן בניית התוכנית
const QA293Y_COLS    = { A: 1, C: 3, E: 5, F: 6, H: 8, I: 9 };
const QA293Y_EDITS = [
  { row: 381, e: "אוזמפיק",
    set: { E: "אוזמפיק (OZEMPIC)", H: "מאומת" } },
  { row: 382, e: "גלוקומין 2X",
    set: { E: "גלוקומין 2X (GLUCOMIN)", H: "מאומת" } },
  { row: 383, e: "פורסיגה אחד",
    set: { E: "פורסיגה אחד (FORXIGA)", H: "מאומת" } },
  { row: 384, e: "בטמיגה אחד",
    set: { E: "בטמיגה אחד (BETMIGA)", H: "מאומת" } },
  { row: 391, e: "AMOXICILLIN-CLAVULANIC AC. 875 875MG - מנה 1, יחידה TAB, פעם 2 D, משך 10, סה\"כ 20 יחידה, בוטל",
    set: { H: "מאומת" } },
  { row: 397, e: "ביקור מעקב במרפאת עור ומין. תלונות על מחלה שלפוחתית (חשד ל-Bullous Pemphigoid / Lichen Planus / Susp Lichen Planus Pemphigoides) על רקע טיפול בקייטרודה (Pembrolizumab), עם כיסויים ממברנוטיים בפה וארוזיות בשוק שמאל. מצב יציב יחסית עם גלדים ושרידי ארוזיות קטנים. מדווח על תופעות לוואי מטיפול בקבוזנטיניב (Cabozantinib) הכוללות מוקדים כואבים בכפות רגליים. עוקץ חרקים/אורטיקריה פפולרית באמה שמאל חלף תחת טיפול מקומי.",
    set: { H: "מאומת" } },
  { row: 407, e: "טיפול ביולוגי בקייטרודה (KEYTRUDA = PEMBROLIZUMAB) החל מ-02/2025 והופסק בנובמבר 2025 עקב תופעות לוואי עוריות",
    set: { H: "מאומת" } },
  { row: 409, e: "התחלת טיפול בקבוזנטיניב (CABOZANTINIB / Cabometyx) 40mg/day — מעכב קינאז מרובה כולל VEGF",
    set: { H: "מאומת" } },
  { row: 425, e: "RCC (Clear Cell Renal Cell Carcinoma) תחת טיפול ב-KEYTRUDA (הופסק לפני כחודש וחצי) וכעת מטופל ב-Cabometyx",
    set: { H: "מאומת" } },
  { row: 464, e: "מדידות עלייה שמאלית (LA): LA anterior-posterior 4.5 cm, LA superior-inferior 5.9 cm, LA volume 2D Biplane 72 ml, LA volume index 33 ml/m²",
    set: { H: "מאומת" } },
  { row: 505, e: "חדר שמאל מעט מורחב (MILDLY DILATED LEFT VENTRICLE), LVEDD 5.5 ס\"מ, תפקוד סיסטולי גלובלי שמור (PRESERVED LV SYSTOLIC FUNCTION), EF מוערך 55%, לחץ מילוי תקין (NORMAL FILLING PRESSURE)",
    set: { H: "מאומת" } },
  { row: 509, e: "בהשוואה לתשובת בדיקה קודמת מתאריך 22/03/2026 - ללא שינוי משמעותי",
    set: { F: "מצב רפואי", H: "מאומת" } },
  { row: 530, e: "PCR להרפסים מהנגעים בפה - שלילי",
    set: { A: "29/10/2026", E: "PCR להרפסים מהנגעים בפה - שלילי (התאריך שכתוב במסמך: 11.2026)", F: "בדיקת דם", H: "מאומת" } },
  { row: 531, e: "סרולוגיה להפטיטיסים וסיפיליס - זיהום עבר של B HEPATITIS",
    set: { A: "29/10/2026", E: "סרולוגיה להפטיטיסים וסיפיליס - זיהום עבר של B HEPATITIS (התאריך שכתוב במסמך: 11.2026)", F: "בדיקת דם", H: "מאומת" } },
  { row: 532, e: "בדיקת א.א.ג: ללא מעורבות לרינקס, רושם למעורבות ושט בתהליכים החשודים בחך הרך",
    set: { F: "מצב רפואי", H: "מאומת" } },
  { row: 538, e: "NYSTATIN",
    set: { E: "NYSTATIN — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 539, e: "VORICONANAZOLE",
    set: { E: "VORICONANAZOLE — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 556, e: "סיבת הפנייה: קרצינומה של הכליה ובלוטת התריס. בוצע מיפוי PET/CT עם FDG. סיכום: הקטנה של מוקדים ריאתיים, שאר הבדיקה ללא שינוי מהותי.",
    set: { F: "מצב רפואי", H: "מאומת" } },
  { row: 563, e: "חומר רדיואקטיבי: Tc-99 Sestamib מינון 12 mCi במאמץ. אמינופילין 120 מ\"ג.",
    set: { H: "מאומת", I: "לא נכתב" } },
  { row: 564, e: "אנליזה ויזואלית וקמותית: Summed Stress Score (SSS) - 6 (8.8%), Summed Stress Score AC - 1 (1.5%), Extent 5%, TPD 5%. נפחי חדר שמאל: ESV 46 ml, EDV 112 ml",
    set: { F: "מצב רפואי", H: "מאומת" } },
  { row: 586, e: "מדידות חדר שמאל: Ao annulus 2.2 ס\"מ, IVS 1.0 ס\"מ, LVPW 1.0 ס\"מ, LVESD 3.4 ס\"מ, FC% 38.2, Relative wall thickness 0.4%",
    set: { H: "מאומת" } },
  { row: 593, e: "DUPLEX' FORXGIA קבוע",
    set: { C: "מערכת הדם וכלי הדם", E: "DUPLEX קבוע", H: "מאומת" } },
  { row: 597, e: "Keytruda 200 mg (Pembrolizumab)",
    set: { E: "Keytruda 200 mg (Pembrolizumab) — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 598, e: "ניסטטין (Nystatin) לפטרייה בפה",
    set: { E: "ניסטטין (Nystatin) לפטרייה בפה — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 599, e: "דיפלוקן (Dipillucan) לפטרייה בכדורים",
    set: { E: "דיפלוקן (Dipillucan) לפטרייה בכדורים — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 600, e: "סינטומיצין (Synthomycin) לטיפול מקומי בפצע בשוק",
    set: { E: "סינטומיצין (Synthomycin) לטיפול מקומי בפצע בשוק — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 602, e: "VORICONAZOLE פעמיים",
    set: { E: "VORICONAZOLE פעמיים — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 603, e: "דקסמתזון (Dexamethasone) 0.04% ללוע",
    set: { E: "דקסמתזון (Dexamethasone) 0.04% ללוע — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 605, e: "שטיפת פרדניזון (Prednisone)",
    set: { E: "שטיפת פרדניזון (Prednisone) — טיפול קודם, הופסק", H: "מאומת" } },
  { row: 606, e: "אוקסיקוד (Oxycodone) - הומלץ, עדיין לא התחיל",
    set: { H: "מאומת", I: "לא נכתב" } }
];
const QA293Y_RESTORE = [
  "TSH: 4.6", "AST: 43", "PSA: 8.6", "אנמיה כרונית (מקבל פעם בשנה החזר ברזל)",
  "ניתוח בריאטרי - טבעת (2004), שרוול (2014)", "Papillary Carcinoma of thyroid", "FORXGIA קבוע"
];

// איסוף ובדיקות — קריאה בלבד. problems לא ריק = אסור לכתוב
function qa293Y_plan_(ss) {
  const journal  = ss.getSheetByName(QA293Y_JOURNAL);
  const problems = [];
  const last     = journal.getLastRow();
  if (last !== QA293Y_ROWS) problems.push("ביומן " + last + " שורות (צפוי " + QA293Y_ROWS + ") — השתנה מאז בניית התוכנית");
  const data = journal.getRange(1, 1, last, 13).getDisplayValues();

  const edits = [];
  QA293Y_EDITS.forEach(function (d) {
    const now = data[d.row - 1];
    if (!now || now[4] !== d.e) { problems.push("שורה " + d.row + ": הסיכום לא כצפוי — " + (now ? now[4].substring(0, 60) : "אין שורה")); return; }
    if (now[8]) { problems.push("שורה " + d.row + ": כבר טופלה ב-S13 (I = " + now[8] + ")"); return; }
    const next = now.slice();
    Object.keys(d.set).forEach(function (c) { next[QA293Y_COLS[c] - 1] = d.set[c]; });
    edits.push({ row: d.row, set: d.set, now: now, next: next });
  });

  // שורות מסמך 97 מהגיבוי
  const tab    = ss.getSheetByName(QA293_TAB);
  const backup = tab.getRange(1, 1, tab.getLastRow(), 5).getValues().filter(function (b) {
    return b[0] === "גיבוי 293X — " + QA293Y_JOURNAL && b[2] === QA293Y_DOC97;
  }).map(function (b) { return JSON.parse(b[4]); });
  const restore = [];
  QA293Y_RESTORE.forEach(function (summary) {
    const found = backup.filter(function (r) { return r[4] === summary; });
    if (found.length !== 1) { problems.push("בגיבוי נמצאו " + found.length + " שורות: " + summary); return; }
    if (data.some(function (r) { return r[11] === QA293Y_DOC97 && r[4] === summary; })) { problems.push("כבר ביומן: " + summary); return; }
    const r = found[0].slice(0, 13);
    while (r.length < 13) r.push("");
    r[6] = ""; r[7] = "מאומת"; r[8] = ""; r[9] = ""; r[10] = "";
    restore.push(r);
  });
  return { journal: journal, tab: tab, data: data, last: last, edits: edits, restore: restore, problems: problems };
}

function qa293Y_log_(p) {
  p.edits.forEach(function (d) {
    Logger.log("[QA293Y] " + d.row + " | " + Object.keys(d.set).map(function (c) { return c + " = " + d.set[c].substring(0, 110); }).join(" | "));
  });
  p.restore.forEach(function (r) { Logger.log("[QA293Y] נוספת מהגיבוי: " + [r[0], r[1], r[5], r[4]].join(" | ")); });
  p.problems.forEach(function (x) { Logger.log("[QA293Y] ❌ " + x); });
  Logger.log("[QA293Y] שורות לעדכון: " + p.edits.length + " (צפוי " + QA293Y_EDITS.length + ") | להוספה: " + p.restore.length +
             " (צפוי " + QA293Y_RESTORE.length + ")");
}

function qa293Y_preview() {
  const p = qa293Y_plan_(qa293_ss_());
  qa293Y_log_(p);
  Logger.log("[QA293Y] תצוגה מקדימה הסתיימה — " + (p.problems.length ? "❌ " + p.problems.length + " בעיות, אין להריץ qa293Y_run" :
             "✅ כל הבדיקות עברו, אפשר להריץ qa293Y_run") + " | בלי כתיבה לאף גליון");
}

function qa293Y_run() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) { Logger.log("[QA293Y] ⏳ שירות אחר רץ כרגע — לא בוצע דבר"); return; }
  try {
    const p = qa293Y_plan_(qa293_ss_());
    qa293Y_log_(p);
    if (p.problems.length) { Logger.log("[QA293Y] ❌ נעצר — לא נכתב דבר"); return; }

    // גיבוי השורות המשתנות
    const stamp  = Utilities.formatDate(new Date(), "Asia/Jerusalem", "dd/MM/yyyy HH:mm");
    const backup = p.edits.map(function (d) { return ["גיבוי 293Y — " + QA293Y_JOURNAL, d.row, d.now[11], stamp, JSON.stringify(d.now)]; });
    const first  = p.tab.getLastRow() + 2;
    const need   = first + backup.length - 1 - p.tab.getMaxRows();
    if (need > 0) p.tab.insertRowsAfter(p.tab.getMaxRows(), need);
    p.tab.getRange(first, 1, backup.length, 5).setValues(backup);
    SpreadsheetApp.flush();
    const saved = p.tab.getRange(first, 5, backup.length, 1).getValues();
    if (!backup.every(function (b, i) { return saved[i][0] === b[4]; })) {
      Logger.log("[QA293Y] ❌ הגיבוי לא נקרא חזרה זהה — נעצר, היומן לא השתנה");
      return;
    }
    Logger.log("[QA293Y] גיבוי נכתב ואומת — " + QA293_TAB + " שורות " + first + "-" + (first + backup.length - 1));

    p.edits.forEach(function (d) {
      Object.keys(d.set).forEach(function (c) { p.journal.getRange(d.row, QA293Y_COLS[c]).setValue(d.set[c]); });
    });
    const more = p.last + p.restore.length - p.journal.getMaxRows();
    if (more > 0) p.journal.insertRowsAfter(p.journal.getMaxRows(), more);
    p.journal.getRange(p.last + 1, 1, p.restore.length, 13).setValues(p.restore);
    SpreadsheetApp.flush();

    // קריאה חוזרת של כל היומן מול הצפוי
    const expected = p.data.map(function (r) { return r.slice(); });
    p.edits.forEach(function (d) { expected[d.row - 1] = d.next; });
    p.restore.forEach(function (r) { expected.push(r); });
    const after = p.journal.getRange(1, 1, p.journal.getLastRow(), 13).getDisplayValues();
    const bad   = [];
    if (after.length !== expected.length) bad.push("מספר שורות: " + after.length + " (צפוי " + expected.length + ")");
    expected.forEach(function (r, i) {
      r.forEach(function (v, c) {
        if (!after[i] || after[i][c] !== v) bad.push("שורה " + (i + 1) + " עמודה " + (c + 1) + ": \"" + (after[i] ? after[i][c] : "") + "\" במקום \"" + v + "\"");
      });
    });
    bad.slice(0, 20).forEach(function (x) { Logger.log("[QA293Y] ❌ " + x); });
    Logger.log("[QA293Y] הסתיים — " + (bad.length ? "❌ " + bad.length + " פערים" : "✅ נכתב ואומת") + " | עודכנו " + p.edits.length +
               " שורות | נוספו " + p.restore.length + " | ביומן " + after.length + " שורות");
  } finally {
    lock.releaseLock();
  }
}