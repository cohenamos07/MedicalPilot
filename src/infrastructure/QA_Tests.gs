/**
 * @file        QA_Tests.gs
 * @version     2.10.0 | @updated 02/01/2027 21:40 | @service QA
 * @description קובץ לתוכניות זמניות בלבד — הרצה ידנית מהעורך, ומחיקה אחרי שהמשימה אומתה.
 *              qa197_createSheets — יוצרת את הגליונות יומן_אירועים_ביטוחי ו-כיסויי_פוליסה לפי COLUMN_MAP.gs:
 *              כותרות, עיצוב כמו ביומן_אירועים_רפואי, תבניות עמודה, רשימות בחירה, אייקונים וקיבוע.
 *              qa197_writeHarelHealth — מרחיבה את כיסויי_פוליסה ל-27 עמודות וכותבת אליו את סעיפי פוליסת הבריאות
 *              הקבוצתית של הראל (מהדורת ינואר 2016, ניהול_מיילים 122), שנקראו מה-PDF המקורי.
 *              qa197_prepareRetest — מעדכנת את רשימת הבחירה של Claim_Status ביומן הביטוחי, ומוחקת ממנו את שורות
 *              המסמכים 116 ו-120, כדי לחלץ אותם שוב עם S19 v1.1.0.
 *              qa197_cleanFinancial — מוחקת פרטי כרטיס אשראי וחשבון בנק מקובצי הטקסט (X), מתעודות הזהות (Z)
 *              ומהגליון בדיקות_צנרת. המסמכים המקוריים לא משתנים.
 *              qa197_cleanLeftovers — אותו ניקוי לעותקי טקסט ישנים שאינם מקושרים לגליון; מעבירה לאשפה 2 קובצי עזר.
 *              הקוד החד-פעמי הישן (משימות #177–#296) נמחק 13/12/2026 — שמור בהיסטוריית הגיט.
 * @impacts     יומן_אירועים_ביטוחי, כיסויי_פוליסה — יצירה. גליון שכבר יש בו נתונים (משורה 5) — לא נוגעים בו.
 *              יומן_אירועים_רפואי — קריאת עיצוב בלבד. שאר הגליונות — לא נוגעים.
 * @callers     הרצה ידנית מהעורך בלבד
 * @functions   qa197_createSheets | qa197_createOne_ | qa197_writeHarelHealth | qa197_prepareRetest | qa197_cleanFinancial |
 *              qa197_cleanLeftovers
 *              (+ QA197_FORMATS, QA197_WIDTHS, QA197_LISTS,
 *              QA197_HAREL, QA197_HAREL_ROWS)
 * @changes     [v2.10.0] Task #197 — ניקוי פרטי תשלום גם מעותקי טקסט ישנים שאינם מקושרים לגליון
 */

// ══════════════════════════════════════════════════════════════════
// [#197] תוכנית זמנית: יצירת שני הגליונות הביטוחיים. בטוחה להרצה חוזרת — גליון שיש בו נתונים מדולג.
// ══════════════════════════════════════════════════════════════════
// מספרי תביעה, קבלה, פוליסה וקודים נשמרים כטקסט — כדי שגוגל לא ימחק אפסים מובילים ולא יהפוך אותם לתאריך
const QA197_FORMATS = {
  "dd/mm/yyyy": ["Event_Date", "Deadline", "Service_Date", "Valid_From", "Valid_To"],
  "#,##0.00":   ["Amount_Submitted", "Amount_Approved", "Max_Amount"],
  "0%":         ["Reimbursement_Pct"],
  "@":          ["Claim_Number", "Decision_Code", "Service_Code", "Receipt_Number", "Policy_Number", "Coverage_Code",
                 "Medical_Event_Ref", "File_ID", "Service_Codes", "Chapter", "Clause", "Edition"]
};
const QA197_WIDTHS = {
  Summary: 260, Decision_Reason: 220, Action_Required: 200, Conditions: 260, Source_Citation: 260, Coverage_Name: 220,
  Policy_Name: 180, Issuer: 150, S_Row: 60, Service_Type: 140, Max_Unit: 150, Deductible: 160, Offset_Rule: 200
};
// רשימות בחירה לפי הערכים שב-COLUMN_MAP.gs — ערך אחר מותר (סימון אזהרה בלבד)
const QA197_LISTS = ["Event_Type", "Insurance_Branch", "Claim_Status", "Preapproval", "Service_Type", "Benefit_Kind",
                     "Claim_Order", "Payer_Type"];

function qa197_createSheets() {
  ["יומן_אירועים_ביטוחי", "כיסויי_פוליסה"].forEach(function (name) {
    qa197_createOne_(name);
  });
  Logger.log("[qa197] ✅ הסתיים");
}

function qa197_createOne_(name) {
  const ss   = SpreadsheetApp.getActiveSpreadsheet();
  const cols = SHEETS_MAP[name];
  const cfg  = SHEET_CONFIG[name];
  if (!cols || !cfg) throw new Error("אין הגדרה ב-COLUMN_MAP לגליון " + name + " — להחליף קודם את COLUMN_MAP.gs");
  if (!SHEET_ICON_PLACEMENT[name]) throw new Error("אין אייקונים לגליון " + name + " — להחליף קודם את ViewEngine.gs");
  const model = ss.getSheetByName("יומן_אירועים_רפואי");
  if (!model) throw new Error("גליון יומן_אירועים_רפואי לא נמצא");

  let sheet = ss.getSheetByName(name);
  if (sheet && sheet.getLastRow() >= cfg.FIRST_DATA_ROW) {
    Logger.log("[qa197] ⏭ " + name + " — יש בו נתונים, לא נגעתי");
    return;
  }
  if (!sheet) {
    const after = ss.getSheetByName("יומן_אירועים_ביטוחי") || model;
    sheet = ss.insertSheet(name, after.getIndex()); // מיד אחרי היומן הרפואי; הכיסויים — אחרי היומן הביטוחי
  }

  const n    = cols.length;
  const maxC = sheet.getMaxColumns();
  if (maxC < n) sheet.insertColumnsAfter(maxC, n - maxC);
  if (maxC > n) sheet.deleteColumns(n + 1, maxC - n);
  sheet.setRightToLeft(model.isRightToLeft());

  // עיצוב שורות 1, 2 ו-4 כמו ביומן הרפואי; שורה 3 — רקע אחיד, והתוויות נכתבות עם האייקונים
  [1, 2, cfg.HEADER_ROW].forEach(function (r) {
    model.getRange(r, 1).copyTo(sheet.getRange(r, 1, 1, n), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  });
  sheet.getRange(3, 1, 1, n).setBackground(SHEET_ICON_PLACEMENT[name].row3Base);
  sheet.getRange(cfg.HEADER_ROW, 1, 1, n).setValues([cols.map(function (c) { return c.name; })]);

  const first = cfg.FIRST_DATA_ROW;
  const rows  = sheet.getMaxRows() - first + 1;
  sheet.getRange(first, 1, rows, n).clearDataValidations().setNumberFormat("General"); // שאריות ממבנה קודם
  sheet.getRange(first, 1, rows, n).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP).setVerticalAlignment("middle");
  cols.forEach(function (c) {
    const range = sheet.getRange(first, c.col, rows, 1);
    Object.keys(QA197_FORMATS).forEach(function (f) {
      if (QA197_FORMATS[f].indexOf(c.name) !== -1) range.setNumberFormat(f);
    });
    if (QA197_LISTS.indexOf(c.name) !== -1) {
      range.setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(c.values.split("|"), true).setAllowInvalid(true).build());
    }
    sheet.setColumnWidth(c.col, QA197_WIDTHS[c.name] || 120);
  });
  SpreadsheetApp.flush();

  setupSheetStructure(name); // אייקונים, תוויות וקיבוע — ViewEngine.gs
  Logger.log("[qa197] ✅ " + name + " — " + n + " עמודות");
}

// ══════════════════════════════════════════════════════════════════
// [#197] סעיפי הכיסוי בפוליסת הבריאות הקבוצתית של הראל. כל שורה:
// [15 שדות] פרק, סעיף, שם, סוג שירות, אחוז, תגמול, תקרה, יחידה, השתתפות עצמית, אישור מראש, סדר תביעה, אכשרה, תנאים,
// קיזוז (IND = שיפוי, סעיף 5.6 | COMP = פיצוי), ציטוט
// ══════════════════════════════════════════════════════════════════
const QA197_HAREL = {
  fileId: "19gaHmsYkhdpnHqbf6J4pTSxo0SUuO4tT", prefix: "HB",
  insurer: "הראל חברה לביטוח בע\"מ", payerType: "קבוצתי", branch: "בריאות",
  policyName: "ביטוח בריאות מורחב לעובדי מפעלי ים המלח", policyNumber: "509195733", // המספר ממכתב ההחלטה, ניהול_מיילים 119
  edition: "ינואר 2016", from: "01/11/2013", to: "31/10/2028",
  chapters: {"כללי":0,"א":1,"ב":2,"ג":3,"ד":4,"ה":5,"ו":6},
  offsets: { IND: "סעיף 5.6: להודיע על מבטחים אחרים; סך ההחזרים עד ההוצאה בפועל", COMP: "פיצוי — ללא קיזוז" }
};
const QA197_HAREL_ROWS = [
  ["כללי","7.1","הודעה על מקרה ביטוח","כללי","","","","","","לא צוין","לא צוין","","להודיע לחברה תוך 90 יום ממועד האירוע ולמסור את המסמכים","","על המבוטח להודיע על כך לחברה תוך 90 יום ממועד האירוע"],
  ["כללי","10","התיישנות","כללי","","","","","","לא צוין","לא צוין","","לפי הפוליסה 7 שנים. במכתב הראל מ-04/02/2026 כתוב 3 או 5 שנים, לפי מועד חידוש הפוליסה — לברר מול הסוכן","","תקופת ההתיישנות של תביעה לתשלום תגמולי ביטוח על-פי פוליסה זאת היא שבע שנים"],
  ["א","2.1.1","השתלה בתיאום עם החברה","השתלה",1,"שיפוי","","","","כן","מהשקל הראשון","","בארץ או בחו\"ל, בכפוף לחוק השתלת איברים; כולל טיסה, מגורים ואשפוז לפי סעיף 3","IND","שיפוי מלא עבור מקרה ביטוח של השתלת איבר"],
  ["א","2.1.2","השתלה שלא בתיאום עם החברה","השתלה","","שיפוי",1000000,"דולר, למקרה","","כן","מהשקל הראשון","","נדרשת הודעה מראש לחברה","IND","שיפוי בסך של עד 1 מליון דולר עבור מקרה ביטוח של השתלת איבר"],
  ["א","2.2","ניתוח או טיפול מיוחד בחו\"ל","ניתוח","","שיפוי",250000,"דולר, למקרה","","כן","מהשקל הראשון","3 חודשים","או 200% מהמחיר בארץ, הגבוה מביניהם. טיפול שלא ניתן בישראל או שסיכוייו בחו\"ל גבוהים משמעותית, לפי רופא מומחה; לא קוסמטי ולא ניסיוני","IND","250,000 דולר ארה\"ב או 200% מהסכום שהיה משולם בארץ בגין ניתוח דומה, הגבוה מבין שניהם"],
  ["א","2.3","גמלת החלמה אחרי השתלה","השתלה","","פיצוי",7000,"לחודש, 24 חודשים","","לא","מהשקל הראשון","","לא בהשתלת קרנית ומח עצם","COMP","24 גמלאות בסך 7,000 ש\"ח לחודש לאחר ביצוע כל השתלה"],
  ["ב","4.1","ניתוח פרטי: בית חולים ומנתח בהסכם","ניתוח",1,"שיפוי","","","","כן","מהשקל הראשון","","אם נמנע מהמבוטח להודיע מראש — החברה תשלם אחרי בירור (3.2). כולל גם צנתור, אנדוסקופיה ופעולה פולשנית לאבחון (1.2)","IND","תשלם החברה למבצעי הניתוח את מלוא עלות הניתוח"],
  ["ב","4.2","ניתוח פרטי: בית חולים או מנתח שלא בהסכם","ניתוח","","שיפוי","","","","כן","מהשקל הראשון","","עד התקרה לפרופסור / מנהל מחלקה לפי תעריף שר\"פ הדסה","IND","זכאי לקבל החזר מהחברה עד התקרה המשולמת לפרופסור/מנהל מחלקה עפ\"י תעריף שר\"פ הדסה"],
  ["ב","4.3","שתי חוות דעת לפני ניתוח","התייעצות",1,"שיפוי","","2 חוות דעת","","כן","מהשקל הראשון","","לפני ביצוע ניתוח שמכוסה בפרק ב","IND","2 חוות דעת שניה בכיסוי מלא לפני ביצוע הניתוח"],
  ["ב","4.4","אביזרים מושתלים בניתוח","ניתוח",1,"שיפוי",50000,"לניתוח","","כן","מהשקל הראשון","","לזכאי לניתוח לפי פרק ב; המבוטח משלם ומקבל החזר","IND","יהיה זכאי להחזר מלא אך לא יותר מ 50,000 ש\"ח"],
  ["ב","4.5","ניתוח בחו\"ל","ניתוח","","שיפוי","","","","כן","מהשקל הראשון","","מלוא העלות דרך ספקי ההסכם, או עד 200% מההחזר בסעיף 4.2","IND","ישפה המבטח את מלוא עלות הניתוח בחו\"ל באמצעות ספקי השרות שבהסכם"],
  ["ב","4.5.1","הטסה רפואית לניתוח בחו\"ל","הסעה","","שיפוי",34120,"למקרה","","כן","מהשקל הראשון","","לחו\"ל לצורך הניתוח או חזרה לארץ אחריו","IND","תכסה החברה את הוצאות ההטסה הרפואית עד 34,120 ש\"ח"],
  ["ב","4.5.2","שהיית מלווה באשפוז בחו\"ל","החלמה וסיעוד","","שיפוי",409,"ליום, עד 30 יום","","כן","מהשקל הראשון","","כשהאשפוז אחרי הניתוח עולה על 10 ימים; מלווה אחד","IND","לא יעלה על 409 ש\"ח ליום, לתקופה מרבית של 30 יום"],
  ["ב","4.6","פיצוי על ניתוח שמומן ציבורית: ימי אשפוז","אשפוז","","פיצוי",750,"ליום אשפוז, עד 15 ימים","","לא","אחרי השב״ן","","הניתוח מומן במלואו על ידי הקופה, השב\"ן או מסגרת ציבורית, והחברה לא שילמה דבר על אותו מקרה","COMP","יהיה זכאי לפיצוי בסכום של 750 ש\"ח לכל יום אשפוז ועד למקסימום של 15 ימים"],
  ["ב","4.6 (אשפוז יום)","פיצוי על ניתוח אמבולטורי שמומן ציבורית","ניתוח","","פיצוי",500,"לניתוח","","לא","אחרי השב״ן","","אשפוז יום, פחות מ-24 שעות; לא כולל הסרת נגעים בעור. אותם תנאים כמו 4.6","COMP","בניתוח אמבולטורי באישפוז יום... יהיה הפיצוי בסך של 500 ש\"ח"],
  ["ג","3.1","תרופות שאינן בסל הבריאות","תרופה","","שיפוי",1000000,"ל-5 שנות ביטוח","300 ש\"ח לחודש, לתרופה","לא","מהשקל הראשון","","כולל תרופה שבסל אבל לא להתוויה, ותרופה מחוץ להתוויה שמומלצת בהנחיות מוכרות (2.1). מרשם מרופא מומחה או בית חולים, אחת ל-3 חודשים. אחרי מיצוי התקרה — עוד 500,000 ש\"ח","IND","1,000,000 ש\"ח אחת ל- 5 שנות ביטוח. לאחר מיצוי סכום זה, יחול סכום ביטוח נוסף בסך 500,000"],
  ["ג","3.3","טיפול נלווה למתן תרופה","תרופה","","שיפוי","","","","לא","מהשקל הראשון","","עלות הזרקה או עירוי של תרופה שמכוסה בפרק ג","IND","עלות טיפול רפואי נילווה הכרוך במתן התרופה לרבות הזרקה ומתן עירוי"],
  ["ד","4.2","ביקורופא: ביקור רופא וייעוץ טלפוני","ביקור רופא","","שירות","","","40 ש\"ח לביקור בית, 20 ש\"ח במוקד, 10 ש\"ח לתרופה","לא","לא צוין","","דרך מוקד ביקורופא *6101","","דמי השתתפות עצמית בסך של 20 ש\"ח בגין כל ביקור במרפאה ו-40 ש\"ח בגין ביקור בית"],
  ["ה","5","טיפול חליפי לניתוח","ניתוח",0.9,"שיפוי",150000,"למקרה","10%","כן","מהשקל הראשון","","בארץ או בחו\"ל; המלצת רופא מומחה, זכאות לניתוח לפי הפוליסה, אישור ותיאום מראש בכתב; לא רפואה אלטרנטיבית","IND","סכום השיפוי המירבי לטיפול חליפי יהיה 150,000 ש\"ח, לאחר השתתפות עצמית של 10%"],
  ["ו","1","התייעצות עם רופא מומחה בארץ","התייעצות",0.8,"שיפוי",750,"להתייעצות","20%","לא","מהשקל הראשון","","ללא הגבלת מספר. כיסוי מלא בעת גילוי מחלה קשה. לא הרופא המבצע את הטיפול; פרקטיקה פרטית או שר\"פ. במכתב הראל מ-04/02/2026 התקרה 912.56 ש\"ח","IND","80% מההוצאה בפועל עבור התייעצות ועד 750 ש\"ח, ללא הגבלה למספר התייעצויות. כיסוי מלא בעת גילוי מחלה קשה"],
  ["ו","2","חוות דעת שנייה בחו\"ל","התייעצות",0.75,"שיפוי",3412,"פעם אחת למקרה","או 171 ש\"ח במרכזים בהסדר","כן","מהשקל הראשון","","הפניה של רופא מומחה בישראל ואישור המנהל הרפואי של החברה","IND","החזר 75% מההוצאה הישירה בפועל... עד לסכום מרבי בסך 3,412 ש\"ח"],
  ["ו","3","אחות פרטית אחרי ניתוח","החלמה וסיעוד",0.75,"שיפוי",450,"ליום, עד 8 ימים","25%","לא","מהשקל הראשון","","בזמן האשפוז שאחרי הניתוח","IND","עד 75% מההוצאות בפועל... לא יותר מסך 450 ש\"ח לכל יום"],
  ["ו","4","הבראה אחרי ניתוח","החלמה וסיעוד",0.75,"שיפוי",300,"ליום, עד 8 ימים","25%","לא","מהשקל הראשון","","אשפוז של 7 ימים לפחות אחרי הניתוח, והוראה רפואית למוסד החלמה","IND","75% מההוצאות ועד 300 ש\"ח ליום, עד 8 ימים"],
  ["ו","5","מוסד החלמה אחרי אירוע לב","החלמה וסיעוד",0.75,"שיפוי",350,"ליום, עד 14 ימים","25%","לא","מהשקל הראשון","","השתלת לב, ניתוח לב או אוטם; מיד אחרי השחרור","IND","לא יותר מסך 350 ש\"ח לכל יום שהייה, עד 14 ימים"],
  ["ו","6","התעמלות שיקומית אחרי אירוע לב","פיזיותרפיה ושיקום",0.5,"שיפוי",120,"לחודש, עד 12 חודשים","50%","לא","מהשקל הראשון","","הזכאות מסתיימת 9 חודשים אחרי אירוע הלב","IND","50% מההוצאה בפועל עד לסכום מרבי בסך 120 ש\"ח לחודש"],
  ["ו","7","מנוי למשדר קרדיולוגי","אחר",0.75,"שיפוי",135,"לחודש, עד 18 חודשים","25%","לא","מהשקל הראשון","","אחרי אוטם, צורך בניתוח לב, או הפרעות קצב חדריות מסכנות חיים","IND","75% מההוצאה בפועל עבור דמי מנוי... 135 ש\"ח לחודש"],
  ["ו","8","הפריה חוץ גופית לילד שלישי ומעלה","הריון ופוריות",0.75,"שיפוי",8800,"לילד, עד 2 ילדים","25%","לא","מהשקל הראשון","3 חודשים","שני בני הזוג מבוטחים; הפניית מומחה","IND","עד לסכום מרבי בסך 8,800 ש\"ח לכל ילד עד 2 ילדים"],
  ["ו","9","שיקום דיבור למבוגר","פיזיותרפיה ושיקום",0.8,"שיפוי",120,"לטיפול, עד 12 בשנה","20%","לא","אחרי סל הבריאות","","מעל גיל 18, אחרי אירוע מוחי, ניתוח או מחלה; מעבר לטיפולים שבחוק הבריאות","IND","120 ש\"ח לכל טיפול, עד 12 טיפולים בשנה קלנדרית"],
  ["ו","10","פיזיותרפיה אחרי ניתוח","פיזיותרפיה ושיקום","","שיפוי",220,"לביקור, עד 6 ביקורים","","לא","מהשקל הראשון","","באשפוז שאחרי הניתוח — כיסוי מלא; אחרי האשפוז — לפי התקרה","IND","לאחר האשפוז - 220 ש\"ח לביקור ועד 6 ביקורים"],
  ["ו","11","אמבולנס לצורך ניתוח","הסעה","","שיפוי","","","","לא","מהשקל הראשון","","לפי תעריף מגן דוד אדום","IND","תעריף מגן דוד אדום"],
  ["ו","12","פיצוי על אשפוז ארוך שלא לצורך ניתוח","אשפוז","","פיצוי",1250,"לאשפוז","","לא","מהשקל הראשון","","אשפוז של יותר מ-14 ימים; אחרי השחרור","COMP","פיצוי בגובה 1,250 ש\"ח לאחר שחרורו מבית החולים"],
  ["ו","13","בדיקות הדמיה, ובדיקות מעבדה לגידולים ממאירים","הדמיה ומעבדה",0.75,"שיפוי",3300,"לא צוין","25%","כן","מהשקל הראשון","","כגון רנטגן, CT ו-MRI; באישור מוקדם של הרופא ובתיאום עם החברה","IND","75% מההוצאה הממשית עד 3,300 ש\"ח"],
  ["ו","14","טיפולים אונקולוגיים","טיפול אונקולוגי",0.8,"שיפוי",33000,"לכל תקופת הביטוח","20% לחודש","לא","מהשקל הראשון","","","IND","עד 33,000 ש\"ח למבוטח לכל תקופת הביטוח"],
  ["ו","15","עזרה ראשונה לכאבי שיניים","שיניים",1,"שירות","","","","לא","מהשקל הראשון","","אצל רופאי הסכם","IND","כיסוי מלא אצל רופאי הסכם"],
  ["ו","16","עקירה כירורגית","שיניים","","שיפוי",275,"לא צוין","","לא","מהשקל הראשון","","כיסוי מלא במסגרת ביטוח השיניים, או עד התקרה","IND","כיסוי מלא במסגרת ביטוח השיניים או 275 ש\"ח"],
  ["ו","17","ניתוחי חניכיים","שיניים","","שיפוי",275,"לא צוין","","לא","מהשקל הראשון","","כיסוי מלא במסגרת ביטוח השיניים, או עד התקרה","IND","כיסוי מלא במסגרת ביטוח השיניים או 275 ש\"ח"],
  ["ו","18","טיפולים קוסמטיים","אחר","","שירות","","","","לא","לא צוין","","הנחה של עד 30% במכוני הסדר, לא החזר","","עד 30% הנחה"],
  ["ו","19","בדיקות לנשים בהריון","הריון ופוריות",0.75,"שיפוי",2500,"להריון","25%","לא","מהשקל הראשון","270 יום","קבלות מקוריות והפניית מומחה","IND","סך ההחזר בגין כל הבדיקות להריון אחד לא יעלה על 2,500 ש\"ח"],
  ["ו","20","פיצוי פטירה בעקבות ניתוח","כללי","","פיצוי",75000,"למקרה","","לא","מהשקל הראשון","","מעל גיל 18, עד 7 ימים אחרי הניתוח; ליורשים","COMP","יורשי המבוטח יהיו זכאים לפיצוי בגובה של 75,000 ש\"ח"],
  ["ו","21","אי כושר לעבודה כתוצאה מניתוח","אי כושר","","פיצוי",4000,"לחודש, 24 חודשים","","לא","מהשקל הראשון","המתנה 2 חודשים","גיל 21 עד 65, היה כשיר לעבודה לפני הניתוח; אי הכושר נגרם מהניתוח עצמו ולא מהמחלה","COMP","פיצוי של 4,000 ש\"ח לחודש למשך 24 חודשים"],
  ["ו","22","הדבקה במחלה מעירוי דם","כללי","","פיצוי",185000,"למקרה","","לא","מהשקל הראשון","","איידס או הפטיטיס B מעירוי דם בניתוח","COMP","פיצוי כספי בגובה של 185,000 ש\"ח"]
];

function qa197_writeHarelHealth() {
  const name = "כיסויי_פוליסה";
  const ss   = SpreadsheetApp.getActiveSpreadsheet();
  const H    = QA197_HAREL;
  const cols = SHEETS_MAP[name];
  const first = SHEET_CONFIG[name].FIRST_DATA_ROW;

  const mail = ss.getSheetByName("ניהול_מיילים");
  const ids  = mail.getRange(SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW, 1, mail.getLastRow(), 1).getValues();
  if (!ids.some(function (r) { return String(r[0]).trim() === H.fileId; })) throw new Error("מסמך הפוליסה לא נמצא בניהול_מיילים");

  const old = ss.getSheetByName(name);
  if (!old) throw new Error("גליון " + name + " לא נמצא — להריץ קודם qa197_createSheets");
  const have = old.getLastRow() - first + 1;
  if (have > 0) { // הרצה חוזרת: נכתב מחדש רק אם כל השורות בגליון הן של הפוליסה הזו
    const fileCol = cols.findIndex(function (c) { return c.name === "File_ID"; }) + 1;
    const others  = old.getRange(first, fileCol, have, 1).getValues()
      .filter(function (r) { return String(r[0]).trim() !== H.fileId; }).length;
    if (others > 0 || have !== QA197_HAREL_ROWS.length) {
      Logger.log("[qa197] ⏭ " + name + " — יש בו נתונים אחרים, לא נכתב דבר"); return;
    }
  } else {
    qa197_createOne_(name); // הגליון ריק — מבנה 27 העמודות
  }
  const sheet = ss.getSheetByName(name);

  const tz  = ss.getSpreadsheetTimeZone(); // אזור הזמן של הגליון שונה מזה של הסקריפט
  const day = function (s) { return Utilities.parseDate(s, tz, "dd/MM/yyyy"); };
  const seen = {};
  const out = QA197_HAREL_ROWS.map(function (r) {
    const code = H.prefix + "-" + H.chapters[r[0]] + "-" + r[1].replace(" (אשפוז יום)", "D");
    if (H.chapters[r[0]] === undefined || seen[code]) throw new Error("פרק לא מוכר או קוד כפול: " + code);
    seen[code] = true;
    const v = {
      Coverage_Code: code, Coverage_Name: r[2], Service_Type: r[3], Reimbursement_Pct: r[4], Benefit_Kind: r[5],
      Max_Amount: r[6], Max_Unit: r[7], Deductible: r[8], Preapproval: r[9], Claim_Order: r[10], Waiting_Period: r[11],
      Conditions: r[12], Offset_Rule: H.offsets[r[13]] || "", Service_Codes: "", Insurer: H.insurer, Payer_Type: H.payerType,
      Policy_Name: H.policyName, Policy_Number: H.policyNumber, Insurance_Branch: H.branch, Chapter: r[0], Clause: r[1],
      Edition: H.edition, Valid_From: day(H.from),
      Valid_To: day(H.to), Validation_Status: "מאומת", File_ID: H.fileId, Source_Citation: r[14]
    };
    return cols.map(function (c) {
      if (v[c.name] === undefined) throw new Error("חסר ערך לעמודה " + c.name);
      return v[c.name];
    });
  });
  sheet.getRange(first, 1, out.length, cols.length).setValues(out);
  SpreadsheetApp.flush();
  Logger.log("[qa197] ✅ נכתבו " + out.length + " כיסויים ל-" + name);
}

// ══════════════════════════════════════════════════════════════════
// [#197] הכנה לחילוץ חוזר: רשימת הבחירה של Claim_Status, ומחיקת השורות של שני מסמכים מהיומן הביטוחי בלבד.
// ניהול_מיילים לא משתנה; S19 מאפשר חילוץ חוזר למסמך שאין לו שורות ביומן.
// ══════════════════════════════════════════════════════════════════
const QA197_RETEST_FILES = {
  "1wrzTJIhns3ObYPY2FN8K_5uDZN0zrK2y": "116 — קבלת אסותא על האקו",
  "1SgUQbt3YQunQ1cAxppjUSIIb3hi503lR": "120 — טופס התביעה למגדל"
};

function qa197_prepareRetest() {
  const name  = "יומן_אירועים_ביטוחי";
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  const first = SHEET_CONFIG[name].FIRST_DATA_ROW;
  const def   = SHEETS_MAP[name].filter(function (c) { return c.name === "Claim_Status"; })[0];
  sheet.getRange(first, def.col, sheet.getMaxRows() - first + 1, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(def.values.split("|"), true).setAllowInvalid(true).build());
  Logger.log("[qa197] ✅ רשימת הבחירה של מצב התביעה עודכנה: " + def.values.split("|").join(", "));

  const idCol = SHEETS_MAP[name].filter(function (c) { return c.name === "File_ID"; })[0].col;
  for (let row = sheet.getLastRow(); row >= first; row--) {
    const label = QA197_RETEST_FILES[String(sheet.getRange(row, idCol).getValue()).trim()];
    if (!label) continue;
    sheet.deleteRow(row);
    Logger.log("[qa197] נמחקה מהיומן הביטוחי שורה " + row + " (מסמך " + label + ")");
  }
  SpreadsheetApp.flush();
  Logger.log("[qa197] ✅ הסתיים — אפשר לחלץ שוב");
}

// ══════════════════════════════════════════════════════════════════
// [#197] ניקוי פרטי תשלום מהנתונים הקיימים. דורש S06_ConvertTXT.gs גרסה 1.10.0. בטוחה להרצה חוזרת.
// ביומן הביצוע נרשמים רק מספרי שורות וכמויות — לעולם לא הערכים עצמם.
// ══════════════════════════════════════════════════════════════════
function qa197_cleanFinancial() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ניהול_מיילים");
  const first = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const data  = sheet.getRange(first, 1, sheet.getLastRow() - first + 1, 26).getValues();
  const t0    = Date.now();

  // סיבוב 1 — קריאת קובצי הטקסט ואיתור הפרטים
  const known = {};
  const docs  = [];
  let unread  = 0;
  data.forEach(function (r, i) {
    const url = String(r[23] || "").trim();
    const id  = (url.match(/\/d\/([\w-]+)/) || url.match(/id=([\w-]+)/) || [])[1];
    const d   = { row: first + i, file: null, text: "", found: [], money: ["חשבונאי", "ביטוחי"].indexOf(String(r[11]).trim()) !== -1, z: String(r[25] || "") };
    if (id) {
      try {
        d.file  = DriveApp.getFileById(id);
        d.text  = d.file.getBlob().getDataAsString("UTF-8");
        d.found = _s06_maskFinancial(d.text).found;
        d.found.forEach(function (v) { known[v] = true; });
      } catch (e) { d.file = null; unread++; Logger.log("[qa197] שורה " + d.row + " — קובץ הטקסט לא נקרא: " + e.message); }
    }
    docs.push(d);
  });
  const all = Object.keys(known);

  // סיבוב 2 — כתיבה. במסמך כספי מוסתרים גם פרטים שנמצאו במסמכים כספיים אחרים (אותו כרטיס, אותו חשבון)
  let files = 0, cards = 0;
  docs.forEach(function (d) {
    const hide = d.money ? all : d.found;
    if (!hide.length) return;
    if (d.file) {
      const clean = _s06_maskTokens(d.text, hide);
      if (clean !== d.text) { d.file.setContent(clean); files++; Logger.log("[qa197] שורה " + d.row + " — קובץ הטקסט נוקה"); }
    }
    let identity = null;
    try { identity = JSON.parse(d.z); } catch (e) { identity = null; }
    if (!identity || !Array.isArray(identity.key_values)) return;
    const before = identity.key_values.length;
    identity.key_values = identity.key_values.filter(function (v) { return _s06_maskTokens(String(v), hide) === String(v); });
    let changed = before - identity.key_values.length;
    if (identity.identifier && _s06_maskTokens(identity.identifier, hide) !== identity.identifier) { identity.identifier = ""; changed++; }
    if (changed) {
      sheet.getRange(d.row, 26).setValue(JSON.stringify(identity));
      cards++;
      Logger.log("[qa197] שורה " + d.row + " — נמחקו " + changed + " ערכים מתעודת הזהות");
    }
  });

  // גליון הבדיקות: רשימות מספרים (עמודה 15) שנשמרו במדידות ההמרה
  const test = ss.getSheetByName("בדיקות_צנרת");
  let cells = 0;
  if (test) {
    const range  = test.getRange(1, 15, test.getLastRow(), 1);
    range.getValues().forEach(function (r, i) {
      if (typeof r[0] !== "string" || !r[0]) return;
      const clean = _s06_maskTokens(r[0], all);
      if (clean !== r[0]) { test.getRange(i + 1, 15).setValue(clean); cells++; }
    });
  }
  SpreadsheetApp.flush();
  Logger.log("[qa197] ✅ הסתיים — קובצי טקסט: " + files + " | תעודות זהות: " + cards + " | תאים בבדיקות_צנרת: " + cells +
    " | לא נקראו: " + unread + " | " + Math.round((Date.now() - t0) / 1000) + " שניות");
}

// ══════════════════════════════════════════════════════════════
// [#197] השלמת הניקוי: עותקי טקסט ישנים שאינם מקושרים לגליון. דורש S06_ConvertTXT.gs גרסה 1.10.1. בטוחה להרצה חוזרת.
// ══════════════════════════════════════════════════════════════
function qa197_cleanLeftovers() {
  const t0     = Date.now();
  const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ניהול_מיילים");
  const first  = SHEET_CONFIG["ניהול_מיילים"].FIRST_DATA_ROW;
  const linked = {};
  sheet.getRange(first, 24, sheet.getLastRow() - first + 1, 1).getValues().forEach(function (r) { // X — כבר נוקו
    const id = (String(r[0]).match(/\/d\/([\w-]+)/) || [])[1];
    if (id) linked[id] = true;
  });

  let read = 0, cleaned = 0, failed = 0, stopped = false;
  ["1LQu20i6AWBUzvf8q4z6r6FyqpV4MiRLS",   // QA293_מתאם_קלט — עותקי המדידה
   "1PZCuklzHUJOWs_oNR1qWGLfbWPtqCLXK"].forEach(function (folderId) { // תיקיית קובצי הטקסט
    const files = DriveApp.getFolderById(folderId).getFilesByType("text/plain");
    while (!stopped && files.hasNext()) {
      const file = files.next();
      if (linked[file.getId()]) continue;
      if (Date.now() - t0 > 300000) { stopped = true; break; }
      try {
        read++;
        const text  = file.getBlob().getDataAsString("UTF-8");
        const clean = _s06_maskFinancial(text).text;
        if (clean !== text) { file.setContent(clean); cleaned++; Logger.log("[qa197] נוקה: " + file.getName()); }
      } catch (e) { failed++; Logger.log("[qa197] לא טופל: " + file.getName() + " — " + e.message); }
    }
  });

  // שני קובצי עזר ממרץ 2026 — עותקים של קבלת תרומה. המקור נשאר בתיקיית הקליטה
  let trashed = 0;
  ["1fcSAJCnpze8u5Z92z1Kh7KMydvyopMpZ", "1MMM_7MU6yO0Kd0iLsauy1pZZ6GhvAwlv"].forEach(function (id) {
    try {
      const file = DriveApp.getFileById(id);
      if (!file.isTrashed()) { file.setTrashed(true); trashed++; }
    } catch (e) { failed++; Logger.log("[qa197] קובץ עזר לא טופל — " + e.message); }
  });

  Logger.log("[qa197] " + (stopped ? "⏳ נעצר לפני הסוף" : "✅ הסתיים") + " — נבדקו: " + read + " | נוקו: " + cleaned +
    " | הועברו לאשפה: " + trashed + " | לא טופלו: " + failed + " | " + Math.round((Date.now() - t0) / 1000) + " שניות");
}