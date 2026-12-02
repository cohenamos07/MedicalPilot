/**
 * MedicalPilot — Main.gs
 * @version 10.2 | @updated 30/11/2026 20:40 | @service MAIN
 * @git https://raw.githubusercontent.com/cohenamos07/MedicalPilot/main/src/infrastructure/Main.gs
 * @impacts נקודת כניסה ראשית של המערכת — מפעיל onOpen ובונה תפריטים.
 *          קורא ל: buildLabMenu (Menu_LAB) ו-buildProdMenu (Menu_PROD).
 *          נטען אוטומטית בכל פתיחת הגיליון.
 *          [v10.2] Task #201 — קורא רק ל-buildLabMenu: תפריט הייצור בוטל (Menu_PROD_DL מנוטרל).
 * שינוי: [v10.2] Task #201 — onOpen בונה רק את תפריט המעבדה; נמחקו 10 פונקציות: כפולות מתות
 *                  (runEmailIngestion, checkPermissions, msgBlocked — הפעילות ב-Mod_Ingestion /
 *                  System_HealthCheck) ופונקציות התפריט הישן v96.9.1. אומת: diff מדויק, node --check.
 *         [v10.1] הוספת @impacts וכותרת מלאה לפי סטנדרט
 *         [v10.0] גרסה קודמת
 */
function onOpen() {
  try {
    if (typeof buildLabMenu === 'function') { buildLabMenu(); }
  } catch (e) { Logger.log("Error loading LAB menu: " + e.message); }
}