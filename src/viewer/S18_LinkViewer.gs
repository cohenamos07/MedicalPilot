/**
 * @file        S18_LinkViewer.gs
 * @version 1.1.0 | @updated 13/12/2026 21:45 | @service S18
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/viewer/S18_LinkViewer.gs
 * @description קישור חי לאינפוגרפיקה לנמענים (Task #297) — צד השרת של פרויקט הצפייה
 *              MedicalPilot_Viewer, פרויקט נפרד המוצמד לגליון MedicalPilot_Infographic_View
 *              (לא לגליון הראשי). הנמען פותח קישור עם המזהה שלו (?p=P005) ← לוחץ "שלח קוד" ←
 *              קוד חד-פעמי בן 6 ספרות נשלח לאימייל שלו מלשונית הנמענים ← מקליד את הקוד ←
 *              מקבל את קובץ האינפוגרפיקה המוכן מלשונית התוכן (לפי תחום הפתיחה שלו, אחרת ALL).
 *              קוד חדש בכל פתיחה, תקף 10 דקות, עד 5 ניסיונות הקלדה לקוד, עד 5 קודים למזהה בשעה.
 *              מזהה לא קיים / לא פעיל — אותה הודעה כמו למזהה תקין, ולא נשלח דבר (לא חושף מי ברשימה).
 *              הודעת השליחה כוללת משפט הכוונה: אם המייל לא הגיע תוך 2 דקות — לבדוק בספאם או לפנות לשולח.
 *              [Task #299] במייל הקוד — כפתור "כניסה לאינפוגרפיקה" (?p=…&t=אסימון): שקול להקלדת הקוד,
 *              אותו תוקף, חד-פעמי, הקוד והכפתור מבטלים זה את זה. קישור אישי לעמוס (?o=מפתח) — בלי קוד,
 *              תצוגה מלאה (ALL); המפתח נבדק מול SHA-256 בלשונית הגדרות (Owner_Key_Hash, נכתב ע"י S17
 *              בשלב ג) — המפתח עצמו לא נשמר בעותק; מפתח שגוי נחסם אחרי 5 ניסיונות בשעה.
 *              אבטחה: חמש פונקציות פתוחות לדף (doGet, s18_sendCode, s18_verifyCode, s18_verifyToken,
 *              s18_ownerOpen) ופונקציית אבחון אחת להרצה ידנית (s18_diagIsolation, לא מחזירה נתונים);
 *              כל פונקציות העזר פרטיות (קו תחתון בסוף השם) — לא ניתנות להפעלה מהדפדפן.
 *              קובץ ההגדרות appsscript.json (אין בו מקום להערות): הרשאות spreadsheets.currentonly
 *              (הגליון המוצמד בלבד) + script.send_mail (שליחה בלבד, בלי קריאת דואר); קישור:
 *              executeAs USER_DEPLOYING, access ANYONE_ANONYMOUS.
 * @impacts     קריאה: הגליון המוצמד בלבד — לשוניות נמענים (Person_ID, Full_Name, Email,
 *              Open_Specialty, Active — כותרות בשורה 1) ותוכן (Content_Key, Part_No, Built_At,
 *              Chunk — כותרות בשורה 1, קובץ מפוצל לתאים), והגדרות (Key | Value — Owner_Key_Hash).
 *              כתיבה: לשונית יומן_כניסות (שורה לכל אירוע; הקישור האישי — מזהה OWNER).
 *              שליחת מייל לנמען (MailApp). מטמון קודים, אסימונים ומונים: CacheService
 *              (מטמון הסקריפט). הלשוניות נכתבות ע"י הפרויקט הראשי (תוכנית זמנית ב-QA_Tests.gs
 *              בשלב הניסיון; בהמשך — סנכרון ב-S17_InfographicApp.gs).
 *              S18_VIEW_URL — כתובת הפריסה (זהה ל-S17_VIEW_URL); עדכון קוד = עדכון הפריסה הקיימת לגרסה חדשה.
 * @callers     קישור חי (doGet) | S18_ViewerLogin.html (google.script.run: s18_sendCode,
 *              s18_verifyCode, s18_verifyToken, s18_ownerOpen) | הרצה ידנית מהעורך (s18_diagIsolation)
 * @functions   doGet | s18_sendCode | s18_verifyCode | s18_diagIsolation | s18_sheet_ |
 *              s18_cleanPid_ | s18_findRecipient_ | s18_loadContent_ | s18_newCode_ |
 *              s18_rateOk_ | s18_sendMail_ | s18_log_ | s18_maskEmail_ |
 *              s18_verifyToken | s18_ownerOpen | s18_cleanToken_ | s18_cleanKey_ | s18_deliver_ |
 *              s18_getSetting_ | s18_sha256Hex_ | s18_newToken_
 * @changes     [v1.1.0] Task #299 — כפתור כניסה במייל הקוד (אסימון) וקישור אישי במפתח (SHA-256)
 */

// ══════════════════════════════════════════════════════════════════
// הגדרות
// ══════════════════════════════════════════════════════════════════
const S18_SHEET_RECIPIENTS = "נמענים";
const S18_SHEET_CONTENT    = "תוכן";
const S18_SHEET_LOG        = "יומן_כניסות";
const S18_CONTENT_DEFAULT  = "ALL";            // תוכן ברירת מחדל — נמען בלי תחום פתיחה
const S18_PID_PATTERN      = /^P\d{3,5}$/;     // מזהה נמען: P ואחריה 3-5 ספרות
const S18_CODE_TTL_SEC     = 600;              // תוקף קוד — 10 דקות
const S18_CODE_MAX_TRIES   = 5;                // ניסיונות הקלדה לקוד אחד
const S18_SENDS_PER_HOUR   = 5;                // קודים למזהה בשעה
const S18_MAIN_SHEET_ID    = "1uYnt-wleYpuk1ZrX7fTn2HDZ12PNWBEFRDGqHQN_U4I";  // לאבחון בלבד — אמור להיחסם
const S18_GENERIC_SENT     = "אם הקישור תקף — נשלח קוד בן 6 ספרות לכתובת האימייל של מקבל הקישור. " +
                             "הקוד תקף 10 דקות. " +
                             "אם המייל לא הגיע תוך 2 דקות — יש לבדוק בתיקיית הספאם או לפנות לשולח הקישור.";
// [Task #299] כפתור כניסה במייל הקוד (אסימון) וקישור אישי של עמוס (מפתח)
const S18_TOKEN_PATTERN    = /^[a-f0-9]{32}$/;          // אסימון הכפתור: 32 תווים הקסדצימליים
const S18_KEY_PATTERN      = /^[A-Za-z0-9]{32,64}$/;    // מפתח הקישור האישי
const S18_SHEET_SETTINGS   = "הגדרות";                  // Key | Value — נכתבת ע"י S17 (שלב ג)
const S18_OWNER_HASH_KEY   = "Owner_Key_Hash";          // SHA-256 של המפתח — המפתח עצמו לא נשמר כאן
const S18_OWNER_LOG_ID     = "OWNER";                   // מזהה ביומן הכניסות לקישור האישי
const S18_OWNER_FAILS_HOUR = 5;                         // ניסיונות כושלים לקישור האישי בשעה
const S18_VIEW_URL         = "https://script.google.com/macros/s/AKfycbzsaAt2SaVm1NAx-IhwIt-1jcJZGMoHtHSeh2X0JAFCYv11kRT7LwNNwOf1D8zKka_UUQ/exec";  // כתובת הפריסה — זהה ל-S17_VIEW_URL

// ══════════════════════════════════════════════════════════════════
// פונקציות פתוחות לדף
// ══════════════════════════════════════════════════════════════════

// הגשת דף הכניסה. המזהה, האסימון והמפתח עוברים לדף רק אם הם בתבנית תקינה — בלי בדיקה אם קיימים.
// [Task #299] הדף מבקש את התוכן בעצמו (google.script.run) — סורק דואר שפותח את הקישור לא "מנצל" אותו.
function doGet(e) {
  const params = (e && e.parameter) || {};
  const template = HtmlService.createTemplateFromFile("S18_ViewerLogin");
  template.pid = s18_cleanPid_(params.p);
  template.token = template.pid ? s18_cleanToken_(params.t) : "";
  template.ownerKey = s18_cleanKey_(params.o);
  return template.evaluate()
    .setTitle("MedicalPilot — אינפוגרפיקה")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

// שליחת קוד חד-פעמי. אותה תשובה למזהה תקין, לא קיים או לא פעיל.
// [Task #299] עם הקוד נשמר אסימון לכפתור הכניסה במייל — שניהם חד-פעמיים ובאותו תוקף.
function s18_sendCode(pidRaw) {
  const pid = s18_cleanPid_(pidRaw);
  if (!pid) return { ok: false, msg: "הקישור אינו תקין." };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, msg: "המערכת עסוקה — נסה שוב בעוד רגע." };
  try {
    if (!s18_rateOk_(pid)) {
      s18_log_(pid, "חסימת קצב", "יותר מ-" + S18_SENDS_PER_HOUR + " בקשות קוד בשעה");
      return { ok: false, msg: "נשלחו יותר מדי קודים. אפשר לנסות שוב בעוד שעה." };
    }
    const rec = s18_findRecipient_(pid);
    if (!rec) {
      s18_log_(pid, "בקשת קוד — לא נשלח", "מזהה לא קיים, לא פעיל או בלי אימייל");
      return { ok: true, msg: S18_GENERIC_SENT };
    }
    const code = s18_newCode_();
    const token = s18_newToken_();
    CacheService.getScriptCache().put("S18_OTP_" + pid,
      JSON.stringify({ code: code, token: token, exp: Date.now() + S18_CODE_TTL_SEC * 1000, tries: 0 }),
      S18_CODE_TTL_SEC);
    s18_sendMail_(rec, code, token);
    s18_log_(pid, "קוד נשלח", s18_maskEmail_(rec.email));
    return { ok: true, msg: S18_GENERIC_SENT };
  } catch (err) {
    Logger.log("[S18] שגיאה ב-s18_sendCode: " + err.toString());
    return { ok: false, msg: "אירעה שגיאה בשליחת הקוד. נסה שוב מאוחר יותר." };
  } finally {
    lock.releaseLock();
  }
}

// אימות הקוד והחזרת קובץ האינפוגרפיקה. קוד שאומת נמחק מיד (חד-פעמי) — וגם האסימון שלו.
function s18_verifyCode(pidRaw, codeRaw) {
  const t0 = Date.now();
  const pid = s18_cleanPid_(pidRaw);
  const code = String(codeRaw || "").replace(/\D/g, "");
  if (!pid) return { ok: false, msg: "הקישור אינו תקין." };
  if (code.length !== 6) return { ok: false, msg: "יש להקליד קוד בן 6 ספרות." };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, msg: "המערכת עסוקה — נסה שוב בעוד רגע." };
  try {
    const cache = CacheService.getScriptCache();
    const key = "S18_OTP_" + pid;
    const raw = cache.get(key);
    if (!raw) {
      s18_log_(pid, "אימות נכשל", "אין קוד בתוקף");
      return { ok: false, msg: "הקוד אינו בתוקף. יש לבקש קוד חדש." };
    }
    const otp = JSON.parse(raw);
    if (Date.now() > otp.exp) {
      cache.remove(key);
      s18_log_(pid, "אימות נכשל", "קוד שפג תוקפו");
      return { ok: false, msg: "הקוד אינו בתוקף. יש לבקש קוד חדש." };
    }
    if (otp.code !== code) {
      otp.tries++;
      if (otp.tries >= S18_CODE_MAX_TRIES) {
        cache.remove(key);
        s18_log_(pid, "אימות נכשל", "קוד שגוי — הקוד בוטל אחרי " + S18_CODE_MAX_TRIES + " ניסיונות");
        return { ok: false, msg: "יותר מדי ניסיונות. יש לבקש קוד חדש." };
      }
      const left = Math.max(1, Math.ceil((otp.exp - Date.now()) / 1000));
      cache.put(key, JSON.stringify(otp), left);
      s18_log_(pid, "אימות נכשל", "קוד שגוי (ניסיון " + otp.tries + ")");
      return { ok: false, msg: "הקוד שגוי. נותרו " + (S18_CODE_MAX_TRIES - otp.tries) + " ניסיונות." };
    }
    cache.remove(key);
    return s18_deliver_(pid, "כניסה", t0);
  } catch (err) {
    Logger.log("[S18] שגיאה ב-s18_verifyCode: " + err.toString());
    return { ok: false, msg: "אירעה שגיאה בטעינת התוכן. נסה שוב מאוחר יותר." };
  } finally {
    lock.releaseLock();
  }
}

// [Task #299] כניסה בכפתור מהמייל — שקולה להקלדת הקוד: אותו תוקף, חד-פעמית, מבטלת גם את הקוד.
function s18_verifyToken(pidRaw, tokenRaw) {
  const t0 = Date.now();
  const pid = s18_cleanPid_(pidRaw);
  const token = s18_cleanToken_(tokenRaw);
  const expired = "כפתור הכניסה אינו בתוקף (עברו 10 דקות או שכבר נעשה בו שימוש). יש לבקש קוד חדש.";
  if (!pid || !token) return { ok: false, msg: "הקישור אינו תקין." };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, msg: "המערכת עסוקה — נסה שוב בעוד רגע." };
  try {
    const cache = CacheService.getScriptCache();
    const key = "S18_OTP_" + pid;
    const raw = cache.get(key);
    if (!raw) {
      s18_log_(pid, "כפתור — נכשל", "אין קוד בתוקף");
      return { ok: false, msg: expired };
    }
    const otp = JSON.parse(raw);
    if (Date.now() > otp.exp) {
      cache.remove(key);
      s18_log_(pid, "כפתור — נכשל", "פג תוקף");
      return { ok: false, msg: expired };
    }
    if (!otp.token || otp.token !== token) {
      s18_log_(pid, "כפתור — נכשל", "אסימון לא תואם (נשלח קוד חדש מאז, או קישור שגוי)");
      return { ok: false, msg: expired };
    }
    cache.remove(key);
    return s18_deliver_(pid, "כניסה — כפתור מהמייל", t0);
  } catch (err) {
    Logger.log("[S18] שגיאה ב-s18_verifyToken: " + err.toString());
    return { ok: false, msg: "אירעה שגיאה בטעינת התוכן. נסה שוב מאוחר יותר." };
  } finally {
    lock.releaseLock();
  }
}

// [Task #299] הקישור האישי של עמוס (?o=מפתח) — בלי קוד, התצוגה המלאה (ALL).
// המפתח נבדק מול SHA-256 שנשמר בלשונית ההגדרות (נכתב ע"י S17); המפתח עצמו לא נשמר בעותק.
function s18_ownerOpen(keyRaw) {
  const t0 = Date.now();
  const keyVal = s18_cleanKey_(keyRaw);
  const denied = "הקישור האישי אינו תקין או שהוחלף. יש להשתמש בקישור העדכני מהגליון.";
  if (!keyVal) return { ok: false, msg: denied };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, msg: "המערכת עסוקה — נסה שוב בעוד רגע." };
  try {
    const cache = CacheService.getScriptCache();
    const failKey = "S18_OWNER_FAILS";
    const now = Date.now();
    // ניסיונות כושלים בשעה האחרונה — חוסמים רק מפתח שגוי; המפתח הנכון נכנס תמיד
    const fails = JSON.parse(cache.get(failKey) || "[]").filter(function(t) { return now - t < 3600000; });
    const stored = s18_getSetting_(S18_OWNER_HASH_KEY);
    if (!stored) {
      s18_log_(S18_OWNER_LOG_ID, "קישור אישי — נכשל", "אין " + S18_OWNER_HASH_KEY + " בלשונית " + S18_SHEET_SETTINGS);
      return { ok: false, msg: "הקישור האישי עדיין לא הוגדר." };
    }
    if (s18_sha256Hex_(keyVal) !== stored.toLowerCase()) {
      if (fails.length >= S18_OWNER_FAILS_HOUR) {
        s18_log_(S18_OWNER_LOG_ID, "חסימת קצב", "יותר מ-" + S18_OWNER_FAILS_HOUR + " ניסיונות כושלים בשעה");
        return { ok: false, msg: "יותר מדי ניסיונות. אפשר לנסות שוב בעוד שעה." };
      }
      fails.push(now);
      cache.put(failKey, JSON.stringify(fails), 3600);
      s18_log_(S18_OWNER_LOG_ID, "קישור אישי — נכשל", "מפתח שגוי (ניסיון " + fails.length + " בשעה)");
      return { ok: false, msg: denied };
    }
    const content = s18_loadContent_("");
    if (!content.html) {
      s18_log_(S18_OWNER_LOG_ID, "כניסה — אין תוכן", "מפתח: " + content.key);
      return { ok: false, msg: "התוכן אינו זמין כרגע. נסה שוב מאוחר יותר." };
    }
    const serverMs = Date.now() - t0;
    s18_log_(S18_OWNER_LOG_ID, "כניסה — קישור אישי", "מפתח: " + content.key + " | " +
      Math.round(content.html.length / 1024) + " KB | זמן שרת: " + serverMs + " ms");
    return { ok: true, html: content.html, builtAt: content.builtAt, serverMs: serverMs };
  } catch (err) {
    Logger.log("[S18] שגיאה ב-s18_ownerOpen: " + err.toString());
    return { ok: false, msg: "אירעה שגיאה בטעינת התוכן. נסה שוב מאוחר יותר." };
  } finally {
    lock.releaseLock();
  }
}

// ══════════════════════════════════════════════════════════════════
// אבחון — הרצה ידנית מהעורך. מוודא שהפרויקט רואה רק את הגליון המוצמד.
// לא מחזיר נתונים (רק כותב ליומן הביצוע) — בטוח גם אם יופעל מהדפדפן.
// ══════════════════════════════════════════════════════════════════
function s18_diagIsolation() {
  const tag = "[S18-DIAG] ";
  try {
    const own = SpreadsheetApp.getActiveSpreadsheet();
    Logger.log(tag + "✅ הגליון המוצמד נגיש: " + own.getName() + " | לשוניות: " +
      own.getSheets().map(function(s) { return s.getName(); }).join(", "));
  } catch (e) {
    Logger.log(tag + "❌ הגליון המוצמד לא נגיש: " + e.message);
  }
  try {
    SpreadsheetApp.openById(S18_MAIN_SHEET_ID);
    Logger.log(tag + "❌ הגליון הראשי נפתח — ההגבלה לא עובדת! לבדוק את appsscript.json");
  } catch (e) {
    Logger.log(tag + "✅ הגליון הראשי חסום — ההגבלה עובדת (" + e.message + ")");
  }
}

// ══════════════════════════════════════════════════════════════════
// פונקציות עזר פרטיות
// ══════════════════════════════════════════════════════════════════

function s18_sheet_(name) {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
}

// מזהה בתבנית תקינה, אחרת מחרוזת ריקה
function s18_cleanPid_(raw) {
  const pid = String(raw || "").trim().toUpperCase();
  return S18_PID_PATTERN.test(pid) ? pid : "";
}

// [Task #299] אסימון / מפתח בתבנית תקינה, אחרת מחרוזת ריקה
function s18_cleanToken_(raw) {
  const t = String(raw || "").trim().toLowerCase();
  return S18_TOKEN_PATTERN.test(t) ? t : "";
}
function s18_cleanKey_(raw) {
  const k = String(raw || "").trim();
  return S18_KEY_PATTERN.test(k) ? k : "";
}

// [Task #299] החזרת התוכן לנמען שאומת (בקוד או בכפתור) + רישום ביומן
function s18_deliver_(pid, event, t0) {
  const rec = s18_findRecipient_(pid);
  if (!rec) {
    s18_log_(pid, "אימות נכשל", "הנמען בוטל אחרי שליחת הקוד");
    return { ok: false, msg: "הגישה לקישור זה אינה פעילה." };
  }
  const content = s18_loadContent_(rec.spec);
  if (!content.html) {
    s18_log_(pid, "כניסה — אין תוכן", "מפתח: " + content.key);
    return { ok: false, msg: "התוכן אינו זמין כרגע. נסה שוב מאוחר יותר." };
  }
  const serverMs = Date.now() - t0;
  s18_log_(pid, event, "מפתח: " + content.key + " | " + Math.round(content.html.length / 1024) +
    " KB | זמן שרת: " + serverMs + " ms");
  return { ok: true, html: content.html, builtAt: content.builtAt, serverMs: serverMs };
}

// נמען פעיל עם אימייל תקין לפי מזהה, אחרת null. כותרות בשורה 1.
function s18_findRecipient_(pid) {
  const sheet = s18_sheet_(S18_SHEET_RECIPIENTS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const values = sheet.getDataRange().getValues();
  const h = values[0].map(function(x) { return String(x).trim(); });
  const c = {
    pid: h.indexOf("Person_ID"), name: h.indexOf("Full_Name"), email: h.indexOf("Email"),
    spec: h.indexOf("Open_Specialty"), active: h.indexOf("Active")
  };
  if (c.pid < 0 || c.email < 0 || c.active < 0) {
    Logger.log("[S18] ⚠️ חסרות כותרות בלשונית " + S18_SHEET_RECIPIENTS);
    return null;
  }
  for (let i = 1; i < values.length; i++) {
    const v = values[i];
    if (String(v[c.pid]).trim().toUpperCase() !== pid) continue;
    const email = String(v[c.email] || "").trim();
    if (String(v[c.active]).trim() !== "כן") return null;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
    return {
      pid: pid,
      name: c.name >= 0 ? String(v[c.name] || "").trim() : "",
      email: email,
      spec: c.spec >= 0 ? String(v[c.spec] || "").trim() : ""
    };
  }
  return null;
}

// הרכבת קובץ האינפוגרפיקה מהחלקים בלשונית התוכן — לפי תחום הפתיחה, אחרת ALL
function s18_loadContent_(spec) {
  const empty = { key: spec || S18_CONTENT_DEFAULT, html: "", builtAt: "" };
  const sheet = s18_sheet_(S18_SHEET_CONTENT);
  if (!sheet || sheet.getLastRow() < 2) return empty;
  const values = sheet.getDataRange().getValues();
  const h = values[0].map(function(x) { return String(x).trim(); });
  const cKey = h.indexOf("Content_Key"), cPart = h.indexOf("Part_No"),
        cBuilt = h.indexOf("Built_At"), cChunk = h.indexOf("Chunk");
  if (cKey < 0 || cPart < 0 || cChunk < 0) {
    Logger.log("[S18] ⚠️ חסרות כותרות בלשונית " + S18_SHEET_CONTENT);
    return empty;
  }
  const keys = spec ? [spec, S18_CONTENT_DEFAULT] : [S18_CONTENT_DEFAULT];
  for (let k = 0; k < keys.length; k++) {
    const parts = [];
    let builtAt = "";
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][cKey]).trim() !== keys[k]) continue;
      parts.push({ n: Number(values[i][cPart]) || 0, text: String(values[i][cChunk] || "") });
      if (!builtAt && cBuilt >= 0) builtAt = String(values[i][cBuilt] || "");
    }
    if (parts.length) {
      parts.sort(function(a, b) { return a.n - b.n; });
      return { key: keys[k], html: parts.map(function(p) { return p.text; }).join(""), builtAt: builtAt };
    }
  }
  return empty;
}

// [Task #299] ערך מלשונית ההגדרות (Key | Value, כותרות בשורה 1), אחרת מחרוזת ריקה
function s18_getSetting_(name) {
  const sheet = s18_sheet_(S18_SHEET_SETTINGS);
  if (!sheet || sheet.getLastRow() < 2) return "";
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === name) return String(values[i][1] || "").trim();
  }
  return "";
}

// [Task #299] SHA-256 של מחרוזת, כ-64 תווים הקסדצימליים
function s18_sha256Hex_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function(b) { const v = (b + 256) % 256; return (v < 16 ? "0" : "") + v.toString(16); }).join("");
}

// קוד בן 6 ספרות ממקור אקראי של גוגל (מזהה ייחודי) — לא Math.random
function s18_newCode_() {
  const hex = Utilities.getUuid().replace(/-/g, "").substring(0, 12);
  return String(parseInt(hex, 16) % 1000000).padStart(6, "0");
}

// [Task #299] אסימון לכפתור הכניסה — 32 תווים הקסדצימליים ממקור אקראי של גוגל
function s18_newToken_() {
  return Utilities.getUuid().replace(/-/g, "").toLowerCase();
}

// מונה בקשות קוד למזהה בשעה האחרונה — גם למזהה לא קיים (אותה התנהגות לכולם)
function s18_rateOk_(pid) {
  const cache = CacheService.getScriptCache();
  const key = "S18_RATE_" + pid;
  const now = Date.now();
  const list = JSON.parse(cache.get(key) || "[]").filter(function(t) { return now - t < 3600000; });
  if (list.length >= S18_SENDS_PER_HOUR) return false;
  list.push(now);
  cache.put(key, JSON.stringify(list), 3600);
  return true;
}

// מייל הקוד — HTML מימין לשמאל + טקסט פשוט לגיבוי
// [Task #299] + כפתור "כניסה לאינפוגרפיקה" (קישור עם אסימון, תקף כמו הקוד ולכניסה אחת)
function s18_sendMail_(rec, code, token) {
  const link = S18_VIEW_URL + "?p=" + encodeURIComponent(rec.pid) + "&t=" + token;
  const hello = "שלום" + (rec.name ? " " + rec.name : "") + ",";
  const lines = [
    hello,
    "",
    "כניסה לצפייה באינפוגרפיקה של MedicalPilot — בלחיצה על הקישור:",
    link,
    "",
    "או בהקלדת הקוד:",
    code,
    "",
    "הקישור והקוד תקפים 10 דקות ולכניסה אחת בלבד. מומלץ לפתוח במחשב או בטאבלט.",
    "אם לא ביקשת קוד — אפשר להתעלם מהמייל הזה."
  ];
  const html = '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,sans-serif;font-size:15px;line-height:1.6">' +
    hello + "<br><br>כניסה לצפייה באינפוגרפיקה של MedicalPilot:<br>" +
    '<a href="' + link + '" style="display:inline-block;margin:12px 0;padding:12px 22px;background:#1a73c8;color:#ffffff;' +
    'text-decoration:none;border-radius:8px;font-size:17px;font-weight:bold">כניסה לאינפוגרפיקה</a><br>' +
    "או בהקלדת הקוד בדף הכניסה:" +
    '<div style="font-size:28px;font-weight:bold;letter-spacing:6px;margin:10px 0" dir="ltr">' + code + "</div>" +
    "הכפתור והקוד תקפים 10 דקות ולכניסה אחת בלבד. מומלץ לפתוח במחשב או בטאבלט.<br>" +
    "אם לא ביקשת קוד — אפשר להתעלם מהמייל הזה.</div>";
  MailApp.sendEmail({
    to: rec.email,
    subject: "MedicalPilot — קוד כניסה " + code,
    body: lines.map(function(l) { return (l && l !== link) ? "\u200F" + l : l; }).join("\n"),   // הקישור — בלי סימן כיוון
    htmlBody: html,
    name: "MedicalPilot"
  });
}

// רישום אירוע ליומן הכניסות — כשל ברישום לא עוצר את הכניסה
function s18_log_(pid, event, details) {
  try {
    const sheet = s18_sheet_(S18_SHEET_LOG);
    if (!sheet) return;
    sheet.appendRow([Utilities.formatDate(new Date(), "Asia/Jerusalem", "dd/MM/yyyy HH:mm:ss"),
      pid, event, details || ""]);
  } catch (e) {
    Logger.log("[S18] ⚠️ רישום ליומן נכשל: " + e.message);
  }
}

// הסתרת חלק מהאימייל ביומן (am***@gmail.com)
function s18_maskEmail_(email) {
  const at = email.indexOf("@");
  if (at < 1) return "***";
  return email.substring(0, Math.min(2, at)) + "***" + email.substring(at);
}