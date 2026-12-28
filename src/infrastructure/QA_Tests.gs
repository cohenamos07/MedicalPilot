/**
 * @file        QA_Tests.gs
 * @version     2.4.0 | @updated 28/12/2026 21:36 | @service QA
 * @description קובץ לתוכניות זמניות בלבד — הרצה ידנית מהעורך, ומחיקה אחרי שהמשימה אומתה.
 *              qa293Z_dryRun — הרצה יבשה של החילוץ (S09 + שערי היומן) על קובצי בדיקת הקליטה: Word ותמונה.
 *              הקוד החד-פעמי הישן (משימות #177–#296) נמחק 13/12/2026 — שמור בהיסטוריית הגיט.
 * @impacts     בדיקות_צנרת בלבד — שורות תוצאה בסוף הלשונית. ניהול_מיילים ויומן_אירועים_רפואי — קריאה בלבד.
 * @callers     הרצה ידנית מהעורך בלבד
 * @functions   qa293_ss_ | qa293Z_dryRun
 * @changes     [v2.4.0] Task #293 — הרצה יבשה לקובצי Word ותמונה; נמחקה qa293Y (בוצעה)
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
// [#293] תוכנית זמנית: הרצה יבשה של החילוץ על שני קובצי בדיקת הקליטה (28/12/2026) — מה S09 היה כותב ליומן.
// התוצאה נכתבת ללשונית בדיקות_צנרת בלבד (שורת סיכום לכל קובץ + שורה לכל אירוע). שום שורה לא נכתבת ליומן ולא
// לניהול_מיילים, ומספר השורות ביומן נבדק לפני ואחרי.
// ══════════════════════════════════════════════════════════════════
const QA293Z_TAG   = "הרצה יבשה 293Z";
const QA293Z_FILES = ["1SK3e6NVcMzVBqUsPiWMPey7xzjc5dQP1", "1jp_M-4NxlQesFmcCPbMmHUZULu_S9zFN"]; // תמונה, Word

function qa293Z_dryRun() {
  const ss      = qa293_ss_();
  const src     = ss.getSheetByName(QA293_SRC);
  const journal = ss.getSheetByName("יומן_אירועים_רפואי");
  const tab     = ss.getSheetByName(QA293_TAB);
  const before  = journal.getLastRow();
  const stamp   = Utilities.formatDate(new Date(), "Asia/Jerusalem", "dd/MM/yyyy HH:mm");
  const data    = src.getRange(1, 1, src.getLastRow(), 27).getValues();
  const catalog = _s10_jgateCatalog(ss);
  const out     = [];

  QA293Z_FILES.forEach(function (fileId) {
    const i = data.findIndex(function (r) { return r[0] === fileId; });
    if (i < 0) { out.push([QA293Z_TAG, "", fileId, stamp, "❌ הקובץ לא נמצא בניהול_מיילים"]); return; }
    try {
      const identity = _s08_gateIdentity(data[i][25]);
      if (!identity) throw new Error("אין תעודת זהות בעמודה Z");
      const j = _s09n_buildJournal(ss, fileId, identity, (data[i][23] || "").toString().trim(), catalog);
      out.push([QA293Z_TAG, i + 1, fileId, stamp, JSON.stringify({ rows: j.rows.length, doubt: j.doubt, missing: j.missing, error: j.error, usage: j.usage })]);
      j.rows.forEach(function (r) { out.push([QA293Z_TAG, i + 1, fileId, stamp, JSON.stringify(r)]); });
    } catch (e) {
      out.push([QA293Z_TAG, i + 1, fileId, stamp, "❌ " + e.message]);
    }
  });

  const first = tab.getLastRow() + 2;
  const need  = first + out.length - 1 - tab.getMaxRows();
  if (need > 0) tab.insertRowsAfter(tab.getMaxRows(), need);
  tab.getRange(first, 1, out.length, 5).setValues(out);
  SpreadsheetApp.flush();
  Logger.log("[QA293Z] נכתב ל-" + QA293_TAB + " שורות " + first + "-" + (first + out.length - 1) + " | היומן: " +
             (journal.getLastRow() === before ? "✅ לא השתנה (" + before + " שורות)" : "❌ השתנה מ-" + before + " ל-" + journal.getLastRow()));
}