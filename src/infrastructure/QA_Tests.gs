/**
 * @file        QA_Tests.gs
 * @version     2.5.0 | @updated 29/12/2026 21:30 | @service QA
 * @description קובץ לתוכניות זמניות בלבד — הרצה ידנית מהעורך, ומחיקה אחרי שהמשימה אומתה.
 *              qa238_list — רשימת 34 השאריות בתיקיית הקליטה ובדיקתן, בלי שום שינוי.
 *              qa238_trash — אותן בדיקות, והעברה לאשפת הדרייב (ניתן לשחזור 30 יום).
 *              הקוד החד-פעמי הישן (משימות #177–#296) נמחק 13/12/2026 — שמור בהיסטוריית הגיט.
 * @impacts     דרייב, תיקיית Docs — qa238_trash מעבירה לאשפה רק קבצים מהרשימה הקבועה QA238_FILES.
 *              כל הגליונות — קריאה בלבד.
 * @callers     הרצה ידנית מהעורך בלבד
 * @functions   qa238_list | qa238_trash | qa238_run_ | qa238_check_ | qa238_norm_ (+ QA238_FILES)
 * @changes     [v2.5.0] Task #238 — העברת שאריות תיקיית הקליטה לאשפה; נמחקה qa293Z (בוצעה)
 */

// ══════════════════════════════════════════════════════════════════
// [#238] תוכנית זמנית: שאריות בתיקיית הקליטה. כל קובץ מזוהה לפי מזהה מדויק, ולפני כל פעולה נבדק שוב:
// שם וגודל כמו ברשימה, נמצא בתיקיית Docs, ואף תא בגליונות לא מפנה אליו. קובץ שלא עבר בדיקה — מדולג.
// [מזהה, שם, גודל בבתים (0 = מסמך גוגל, בלי בדיקת גודל)]
// ══════════════════════════════════════════════════════════════════
const QA238_FOLDER_ID   = "1ZT-C06MdkuVGSZrpAQdp7kzXD68d2VqN";
const QA238_SKIP_SHEETS = ["ניהול_משימות", "מסנכרן_קבצים"]; // טקסט תיעוד וגיבוי קוד — לא הפניות של נתונים
const QA238_FILES = [
  // תוצרי המרה ישנים — עותקי OCR_ / Temp_ של מסמכים שבגליון, ומסמכי ניסיון (17)
  ["1WFSBPElGBUa--A181y1wPwGhxvPL80hV","OCR_Asakim_298260_20260302_110710_0.pdf",108044],
  ["13ZV-vAk8MAEPgo1Jb6mdnGaiqbA29ZrT","OCR_Asakim_298261_20260302_110737_0.pdf",107983],
  ["1C9UdWCnXgQ4l8z6Ib8RoayqnAnDi3l9P","OCR_MedicalReferralPDF הפניה לאנדיקנולוג 01-04-2025.pdf",264520],
  ["1xoj-QxDIOQaMEPvInBMj-JKol8xDYmYk","OCR_OCR_TEMP_1S7sMxZ1LHrI4VRcK0cRMFcNSGzzdSsWZ",124071],
  ["1lZTFAdcyz6iHrsH4ITc0WX1svJVIOGtP","OCR_OCR_TEMP_1hXmYMAKTsV7SRKTs2xJxvrSWvux1u5hq",94098],
  ["11X8If9eiNN9UvcLXi05k_Rb8wNvvbpRL92GZGHof9RE","OCR_OCR_temp_test_ocr",0],
  ["1Xo_fzi6okqTvXzngGEBwnBwQ5u1_zYlb-c6MkyyBe2c","OCR_OCR_temp_test_ocr",0],
  ["1nC0Mg0OX794lYwn7kGvGat_MG0uZV0_D4Vw46E2trH8","OCR_OCR_temp_test_ocr",0],
  ["1RBakS46mPgOSTPynX1SgKDNM62eDSD9a","OCR_SC268002298.pdf",162986],
  ["1_8wFIyES16VUbxVWPrvElnUj7w0o5lkv","OCR_בדיקות דם שלי מ 31-10-2017 בדיקה 7.pdf",35208],
  ["1lY-l6Rvfo36vSRCvwDU4cdP-N24CwYypmKRXHZ_HW_g","OCR_סיכום בדיקות רפואיות שנתיות סורוקה 22-09-2024",0],
  ["1DOCMd9LpPInwHm6C3yVb72uVBrNcWzsi","OCR_סיכום רופא תעסוקתי 3.2.2026.pdf",94098],
  ["116Hhf54NT27L0657ULZ2MqtSnN47ql_h","OCR_תוצאות בדיקת ערמונית מחודש דצמבר 2022 - MRI.pdf",91111],
  ["1_CtOA5dfUkl0m-voTaZCd3XErtiwWtfJ","OCR_תוצאת בדיקת דימות 19-01-25 22-29(1).pdf",362015],
  ["1oDA13IwC7k71aRmb9DZNDlkISYjDSJnS","Temp_Lab_OCR",107983],
  ["1X0_JWKPhkHhnaZkqwfiPBTunzMyiu0txp6PuNGXLMb8","Temp_MP",0],
  ["1s1bwNGu9ioyVqcInxI3xomVQ96KiJF5Vc9vjPekJw8c","temp_test_ocr",0],
  // עותקים כפולים — למסמך שבגליון אותו שם ואותו גודל (16)
  ["1M-DrPaj7rCBK8owaQ7HrPyn--jV-VTlv","6e7f8myTests בדיקת שתן כללית מספר.pdf",34928],
  ["1ZfDkZ-GkiOCAx-GvPHGQfqQabKI8GjEu","CamScanner 25.03.2026 07.53.pdf",1982080],
  ["17vuzq_TvCdAyG3mqUtrP6R84Tx38Q6DM","CamScanner 25.03.2026 07.53.pdf",1982080],
  ["1UtjwhTu2Q4FcsPtxtQecbyIM_cV2v2iQ","MedicalReferralPDF - המלצה לנטורפאט 01-04-2025.pdf",264516],
  ["1iiqVk1l6F4xeb43NyaQ1JwPQUfDSoO2r","MedicalReferralPDF הפניה לאנדיקנולוג 01-04-2025.pdf",264520],
  ["1ZgWBmSC-UsOED_YSQJgiZUVcaN_tklRD","אישור ניהול חשבון.pdf",155330],
  ["1hNu5wfHGKYhcE9w5lKS3WnNszEoY_Pln","אישור ניהול חשבון.pdf",155330],
  ["1JlvCY92cR36pDF-SOr6Ldi_XwrWBFfqD","הפניה למרפאת ריאות סורוקה לבדיקות - ספירומטריה מתאריך 24-07-2023 עמוד 2.pdf",31258],
  ["1mF1ackJj-LrkMw7b_l1CAycp3bno-pJO","סיכום אחרון-אורתופד אונקולוגי 150326.pdf",1548634],
  ["1A_gB-QLNxauDAECZ1JB3IMoNKwzODPFX","סיכום אחרון-אורתופד אונקולוגי 150326.pdf",1548634],
  ["1TCK5UYT0qJegxl8NxoWbSj7gaXAn7mjB","סיכום מידע רפואי 240326.pdf",986495],
  ["1tZE8y_2_45eKQgk55wxe9X-lOqRarrTx","סיכום מידע רפואי 240326.pdf",986495],
  ["13Jj3s7Ms4QklyQldE3tWJyxB1UykR3mb","סיכום שחרור ניתוח 161125.pdf",1364620],
  ["1lRAttjwq7nylGfqCz8Q93D-Noj1VT6WN","סיכום שחרור ניתוח 161125.pdf",1364620],
  ["1xEJzs21scwS3pEDdzo_qz2U72TtLsL6s","סיכום שחרור ניתוח 200525.pdf",857558],
  ["1VUqqHCmE1_3puUMsOwg8g3T6dJW734A3","סיכום שחרור ניתוח 200525.pdf",857558],
  // קובץ דוגמה מהאינטרנט (1)
  ["1XnSHUm2_iwTn_hoBi-W1t5_i7rj4uI3P","file-sample_150kB.pdf",142786]
];

// שלב 1 — רשימה בלבד, בלי שום שינוי
function qa238_list() {
  qa238_run_(false);
}

// שלב 2 — העברה לאשפה (אחרי שהרשימה נבדקה)
function qa238_trash() {
  qa238_run_(true);
}

function qa238_run_(doTrash) {
  const ids = {};
  QA238_FILES.forEach(function (f) { ids[f[0]] = true; });
  if (QA238_FILES.length !== 34 || Object.keys(ids).length !== 34) throw new Error("הרשימה לא תקינה — לא בוצע דבר");

  // כל הטקסט בגליונות הנתונים — ערכים ונוסחאות (כולל קישורים בנוסחה)
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const texts = [];
  ss.getSheets().forEach(function (sh) {
    if (QA238_SKIP_SHEETS.indexOf(sh.getName()) !== -1 || sh.getLastRow() === 0) return;
    const range = sh.getDataRange();
    texts.push({ sheet: sh.getName(), text: JSON.stringify(range.getValues()) + JSON.stringify(range.getFormulas()) });
  });

  const out = { ok: 0, trashed: 0, already: 0, skipped: 0 };
  QA238_FILES.forEach(function (f, i) {
    const label = (i + 1) + ". " + f[1] + " | " + f[0];
    try {
      const file = DriveApp.getFileById(f[0]);
      if (file.isTrashed()) { out.already++; Logger.log("כבר באשפה — " + label); return; }
      const problem = qa238_check_(file, f, texts);
      if (problem) { out.skipped++; Logger.log("⚠️ מדולג (" + problem + ") — " + label); return; }
      out.ok++;
      if (doTrash) { file.setTrashed(true); out.trashed++; }
      Logger.log((doTrash ? "🗑 הועבר לאשפה — " : "✓ מתאים למחיקה — ") + label);
    } catch (e) {
      out.skipped++;
      Logger.log("⚠️ שגיאה (" + e.message + ") — " + label);
    }
  });

  Logger.log((doTrash ? "סיכום מחיקה" : "סיכום רשימה — לא נמחק דבר") + ": עברו בדיקה " + out.ok + " | הועברו לאשפה " +
             out.trashed + " | כבר באשפה " + out.already + " | דולגו " + out.skipped + " | סך הכול " + QA238_FILES.length);
}

// מחזירה את סיבת הדילוג, או ריק אם הקובץ מתאים למחיקה
function qa238_check_(file, f, texts) {
  if (qa238_norm_(file.getName()) !== qa238_norm_(f[1])) return "השם שונה: " + file.getName();
  if (f[2] > 0 && file.getSize() !== f[2]) return "הגודל שונה: " + file.getSize();

  let inFolder = false;
  const parents = file.getParents();
  while (parents.hasNext()) { if (parents.next().getId() === QA238_FOLDER_ID) inFolder = true; }
  if (!inFolder) return "לא בתיקיית הקליטה";

  const hit = texts.filter(function (t) { return t.text.indexOf(f[0]) !== -1; });
  return hit.length ? "יש הפניה בגליון " + hit[0].sheet : "";
}

// השוואת שמות בלי הבדלי רווחים ותווי כיווניות
function qa238_norm_(name) {
  return String(name).replace(/[\u200e\u200f\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
}