/**
 * MedicalPilot — System_HealthCheck.gs
 * @version v98.0 | @updated 30/11/2026 21:27 | @service S01
 * @git https://raw.githubusercontent.com/cohenamos07/MedicalPilot/main/src/infrastructure/System_HealthCheck.gs
 * @impacts בדיקות בוקר וסטטוס מערכת — מציג דוח תקינות כולל.
 *          כולל: checkSystemMorning, checkPermissions.
 *          בודק זמינות Gmail, Drive, GitHub API ומחלצי Gemini.
 *          נקרא מהתפריט בלבד — אינו חלק מזרימת עיבוד אוטומטי.
 *          [v98.0] Task #241 — S01 "בדיקת תקינות מערכת" בחלון אחד (S01_SystemDialog.html):
 *          showSystemHealthDialog | checkSystemHealth | recheckSystemHealthItem | _s01_runCheck | _s01_checks.
 *          9 בדיקות: רשת, GitHub זמינות/טוקן, AI חיבור/מפתח, Script Properties, נתוני הגליון,
 *          סריקת Drive אחרונה, טריגרים. קריאה בלבד — לא כותב לגליון ולא ל-Properties.
 *          תלויות: checkExternalNetwork / checkGitHubConnectivity (NetworkDiagnostics.gs),
 *          checkGitHubAccess (Auth_Check.gs), VIEW_SHEET_NAME / SHEET_CONFIG.
 *          נקרא מאייקון S01 (runSystemCheckIcon ב-ViewEngine.gs) ומתפריט המעבדה (checkSystemMorning).
 *          קוד מת עד סוף הפיתוח: checkPermissions, _getMorningStats.
 * שינוי: [v98.0] Task #241 — checkSystemMorning פותחת חלון אחד במקום שלוש הודעות ברצף; נוסף בלוק S01
 *                  (2 קבועים + 5 פונקציות). _checkAiConnectivity/_checkAiAuthorization — העותק היחיד
 *                  בפרויקט (הכפולים נמחקו מ-NetworkDiagnostics.gs). אומת: diff מדויק, node --check,
 *                  בדיקה חיה — 9/9 תקין, מ-ניהול_מיילים ומ-מיפוי_קודים.
 *         [v97.10] הוספת @impacts, @git וכותרת מלאה לפי סטנדרט
 *         [v97.9] גרסה קודמת
 */

function checkSystemMorning() {
  // [Task #241] S01 — חלון אחד (S01_SystemDialog.html) במקום שלוש הודעות ברצף.
  // runSystemHealthCheck / checkPermissions / _getMorningStats לא נקראות יותר — קוד מת עד סוף הפיתוח.
  showSystemHealthDialog();
}

function checkPermissions() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    let sheetAccess = false;
    let rowCount    = 0;
    try {
      const sheet = ss.getSheetByName("ניהול_מיילים");
      if (sheet) {
        sheetAccess = true;
        rowCount    = Math.max(sheet.getLastRow() - 1, 0);
      }
    } catch (e) {}

    let propsAccess = false;
    try {
      PropertiesService.getScriptProperties().getKeys();
      propsAccess = true;
    } catch (e) {}

    let driveAccess = false;
    try { DriveApp.getRootFolder(); driveAccess = true; } catch (e) {}

    let gmailAccess = false;
    try { GmailApp.getInboxThreads(0, 1); gmailAccess = true; } catch (e) {}

    const aiConnStatus = _checkAiConnectivity();
    const aiAuthStatus = _checkAiAuthorization();

    const message =
      "גישה לגיליון ניהול_מיילים: " + (sheetAccess ? "תקין ✓" : "נכשל ✗") + "\n" +
      "שורות בגיליון: "              + rowCount                              + "\n" +
      "גישה ל-Script Properties: "   + (propsAccess ? "תקין ✓" : "נכשל ✗") + "\n" +
      "גישה ל-Drive: "               + (driveAccess ? "תקין ✓" : "נכשל ✗") + "\n" +
      "גישה ל-Gmail: "               + (gmailAccess ? "תקין ✓" : "נכשל ✗") + "\n" +
      "──────────────\n"                                                            +
      "חיבור שירות AI: "             + aiConnStatus                          + "\n" +
      "הרשאת שירות AI: "             + aiAuthStatus;

    SpreadsheetApp.getUi().alert(
      "בדיקת הרשאות — v97.9",
      message,
      SpreadsheetApp.getUi().ButtonSet.OK
    );

  } catch (e) {
    Logger.log("שגיאה ב-checkPermissions: " + e.message);
    SpreadsheetApp.getUi().alert("שגיאה בבדיקת הרשאות: " + e.message);
  }
}

function _getMorningStats() {
  const ss         = SpreadsheetApp.getActiveSpreadsheet();
  const timeZone   = "GMT+3";
  const dateFormat = "dd/MM/yyyy HH:mm";
  const nowFormatted = Utilities.formatDate(new Date(), timeZone, dateFormat);

  const sheet = ss.getSheetByName("ניהול_מיילים");
  let emailCount = 0;
  if (sheet) {
    const lastRow = sheet.getLastRow();
    emailCount = lastRow > 0 ? lastRow - 1 : 0;
  }

  const driveSyncProp = PropertiesService.getScriptProperties().getProperty("DRIVE_SYNC_LAST_RUN");
  let driveSyncStatus = "טרם בוצעה";
  if (driveSyncProp) {
    try {
      const driveDate = new Date(driveSyncProp);
      driveSyncStatus = Utilities.formatDate(driveDate, timeZone, dateFormat);
    } catch (e) {
      driveSyncStatus = driveSyncProp;
    }
  }

  return "גרסה: v97.9\n" +
         "זמן נוכחי: "           + nowFormatted    + "\n" +
         "שורות בניהול מיילים: " + emailCount      + "\n" +
         "סריקת Drive אחרונה: "  + driveSyncStatus;
}

function _checkAiConnectivity() {
  try {
    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models?key=PING_TEST_ONLY";
    const response = UrlFetchApp.fetch(endpoint, {
      method: "get",
      muteHttpExceptions: true,
      followRedirects: true
    });
    const code = response.getResponseCode();
    if (code === 200 || code === 400 || code === 401 || code === 403) {
      return "תקין ✓";
    }
    return "נכשל ✗ (קוד: " + code + ")";
  } catch (e) {
    return "נכשל ✗ (" + e.message + ")";
  }
}

function _checkAiAuthorization() {
  try {
    const apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");

    if (!apiKey || apiKey.trim() === "") {
      return "לא מורשה ✗ (מפתח חסר)";
    }

    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models?key=" + apiKey;
    const response = UrlFetchApp.fetch(endpoint, {
      method: "get",
      muteHttpExceptions: true,
      followRedirects: true
    });
    const code = response.getResponseCode();

    if (code === 200) {
      return "מורשה ✓";
    } else if (code === 400) {
      const body = response.getContentText();
      if (body.indexOf("API_KEY_INVALID") !== -1 || body.indexOf("invalid") !== -1) {
        return "לא מורשה ✗ (מפתח לא תקין)";
      }
      return "לא מורשה ✗ (שגיאה 400)";
    } else if (code === 401) {
      return "לא מורשה ✗ (401 — אימות נכשל)";
    } else if (code === 403) {
      return "לא מורשה ✗ (403 — גישה נדחתה)";
    } else if (code === 429) {
      return "מורשה ✓ (429 — מכסה מוצתה, מפתח תקין)";
    } else {
      return "לא מורשה ✗ (קוד: " + code + ")";
    }
  } catch (e) {
    return "לא מורשה ✗ (" + e.message + ")";
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #241] S01 — בדיקת תקינות מערכת: חלון אחד (S01_SystemDialog.html)
// זמינות השירותים והנתונים בלבד — הרשאות Google נבדקות ב-S02 (Auth_Check.gs).
// כל בדיקה מחזירה { ok, detail }; כשל — הוראה (hint) וכפתור "בדוק שוב" בחלון.
// ══════════════════════════════════════════════════════════════════

const S01_SYSTEM_VERSION    = "LA v10.11";   // לעדכן יחד עם גרסת תפריט המעבדה (Menu_LAB.gs)
const S01_REQUIRED_TRIGGERS = ["nightlyConvertBatch", "resetDailyUsage"];

function showSystemHealthDialog() {
  const html = HtmlService.createHtmlOutputFromFile("S01_SystemDialog")
    .setWidth(560)
    .setHeight(600);
  SpreadsheetApp.getUi().showModalDialog(html, "S01 — בדיקת תקינות מערכת");
}

function checkSystemHealth() {
  const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm");
  return {
    info:  "גרסה: " + S01_SYSTEM_VERSION + "  |  זמן: " + now,
    items: _s01_checks().map(_s01_runCheck)
  };
}

// רענון בדיקה בודדת — כפתור "בדוק שוב" בחלון S01
function recheckSystemHealthItem(key) {
  const def = _s01_checks().filter(function(d) { return d.key === key; })[0];
  if (!def) return { key: key, label: key, ok: false, detail: "בדיקה לא מוכרת", hint: "" };
  return _s01_runCheck(def);
}

function _s01_runCheck(def) {
  let res;
  try {
    res = def.test() || {};
  } catch (e) {
    res = { ok: false, detail: "שגיאה: " + e.message };
  }
  const ok = res.ok === true;
  return {
    key:    def.key,
    label:  def.label,
    ok:     ok,
    detail: res.detail || "",
    hint:   ok ? "" : (def.hint || "")
  };
}

function _s01_checks() {
  return [
    { key: "network", label: "רשת חיצונית",
      hint: "אין גישה לאינטרנט מהשרת — נסה שוב בעוד כמה דקות. אם גם בחלון S02 \"רשת חיצונית\" נכשל — אשר הרשאות באייקון S02.",
      test: function() {
        const ok = checkExternalNetwork();
        return { ok: ok, detail: ok ? "google.com זמין" : "google.com לא זמין" };
      } },
    { key: "github", label: "GitHub — זמינות",
      hint: "שרתי GitHub לא זמינים — נסה שוב מאוחר יותר.",
      test: function() {
        const ok = checkGitHubConnectivity();
        return { ok: ok, detail: ok ? "api.github.com זמין" : "api.github.com לא זמין" };
      } },
    { key: "githubToken", label: "GitHub — טוקן",
      hint: "עדכן את GITHUB_PAT ב-Script Properties (הגדרות הפרויקט בעורך).",
      test: function() {
        const ok = checkGitHubAccess();
        return { ok: ok, detail: ok ? "GITHUB_PAT תקין — יש גישה לריפוזיטורי" : "GITHUB_PAT חסר או לא תקין" };
      } },
    { key: "aiConn", label: "שירות AI — חיבור",
      hint: "שרתי Gemini לא זמינים — נסה שוב מאוחר יותר.",
      test: function() {
        const s = _checkAiConnectivity();
        return { ok: s.indexOf("✓") !== -1, detail: s };
      } },
    { key: "aiKey", label: "שירות AI — מפתח",
      hint: "עדכן את GEMINI_API_KEY ב-Script Properties (הגדרות הפרויקט בעורך).",
      test: function() {
        const s = _checkAiAuthorization();
        return { ok: s.indexOf("✓") !== -1, detail: s };
      } },
    { key: "props", label: "Script Properties",
      hint: "לא ניתן לקרוא את Script Properties — בדוק בהגדרות הפרויקט בעורך.",
      test: function() {
        const n = PropertiesService.getScriptProperties().getKeys().length;
        return { ok: true, detail: n + " מפתחות" };
      } },
    { key: "sheetRows", label: "נתוני הגליון",
      hint: "הגליון ניהול_מיילים לא נמצא.",
      test: function() {
        const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VIEW_SHEET_NAME);
        if (!sheet) return { ok: false, detail: "הגליון " + VIEW_SHEET_NAME + " לא נמצא" };
        const first = SHEET_CONFIG[VIEW_SHEET_NAME].FIRST_DATA_ROW;
        const rows  = Math.max(sheet.getLastRow() - first + 1, 0);
        return { ok: true, detail: rows + " שורות ב" + VIEW_SHEET_NAME };
      } },
    { key: "driveSync", label: "סריקת Drive אחרונה",
      hint: "סריקת Drive טרם בוצעה — הפעל את אייקון S04 בגליון ניהול_מיילים.",
      test: function() {
        const v = PropertiesService.getScriptProperties().getProperty("DRIVE_SYNC_LAST_RUN");
        if (!v) return { ok: false, detail: "טרם בוצעה" };
        const dt = new Date(v);
        return {
          ok:     true,
          detail: isNaN(dt.getTime()) ? v : Utilities.formatDate(dt, Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm")
        };
      } },
    { key: "triggers", label: "טריגרים",
      hint: "טריגר חסר — nightlyConvertBatch נוצר ב-createNightlyTrigger (S06_ConvertTXT.gs), resetDailyUsage ב-createDailyResetTrigger (NetworkDiagnostics.gs).",
      test: function() {
        const active  = ScriptApp.getProjectTriggers().map(function(t) { return t.getHandlerFunction(); });
        const missing = S01_REQUIRED_TRIGGERS.filter(function(n) { return active.indexOf(n) === -1; });
        return {
          ok:     missing.length === 0,
          detail: missing.length === 0 ? S01_REQUIRED_TRIGGERS.join(", ") + " — פעילים" : "חסר: " + missing.join(", ")
        };
      } }
  ];
}