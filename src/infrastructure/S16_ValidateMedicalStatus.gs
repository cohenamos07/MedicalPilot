/**
 * MedicalPilot — S16_ValidateMedicalStatus.gs
 * @version     2.8.0 | @updated 29/11/2026 18:27 | @service S16
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S16_ValidateMedicalStatus.gs
 * @description שער אימות אנושי לכל קודי הסיווג בגליון יומן_מצב_רפואי (21
 *              עמודות, task214a): קוד מערכת גוף (Medical_System) — select
 *              סגור מ-S13_BODY_SYSTEMS, ללא שינוי. קוד אירוע/התמחות/חומרה/
 *              אבחנה — קטלוג פתוח משותף (מנוע גנרי אחד, S16_CODE_FIELDS),
 *              כל אחד קורא/כותב לבלוק העמודות שלו במיפוי_קודים (task215a):
 *              אירועים E-I, התמחות J-N, חומרה O-S, אבחנה T-X. וודאות אבחנה
 *              (Diagnosis_Certainty) — select סגור פשוט מבלוק וודאות Y-AC,
 *              בלי הוספת קוד חדש. שכתוב מלא, מחליף את הגרסה הישנה (v1.0.0)
 *              שהתבססה על מבנה 15 העמודות שהוסר (task214a, 10/09/2026) —
 *              קבועי S16_COL_* הישנים (ET_CODE/Event_Type_Normalized)
 *              כבר לא קיימים בגליון. ארכיטקטורה סוכמה עם עמוס ב-15/09/2026.
 *              [v2.1.0] קוד איבר (Organ_Code, עמודה 22) — select סגור של
 *              תת-קודי איבר מבלוק A-D במיפוי_קודים (למשל SYS12A ערמונית),
 *              מסונן בחלון לפי המערכת שנבחרה; ריק = ללא איבר.
 *              [v2.2.0] הצעה אוטומטית לכל השדות לפי מילות מפתח מהקטלוג
 *              (Raw_Value) בטקסט הגולמי של השורה, ועדכון המלצה מהחלון.
 *              [v2.3.0] וודאות אבחנה — "+ קוד חדש" מהחלון (בלוק Y-AC), ושם
 *              המערכת (עמודה 10) מתעדכן באישור לפי הקוד שנבחר.
 *              [v2.4.0] מצב וצד איבר אחרי ניתוח (עמודות 23-24) — שני select
 *              סגורים מבלוקי מצב_איבר AD-AH וצד_איבר AI-AM, מוצגים רק בשורת
 *              ניתוח (קוד אירוע A6B / סוג אירוע "ניתוח") או כשכבר שמור ערך.
 *              [v2.5.0] רגישות/אלרגיה (עמודות 25-26) — חומר גורם (select סגור
 *              מבלוק התרופות BA-BF, קוד ATC) ותגובה (טקסט חופשי), מוצגים רק בשורת
 *              רגישות (קוד אירוע A7 / סוג אירוע "רגישות"/"אלרגי") או כשכבר שמור ערך.
 *              [v2.6.0] איברי ייחוס (משניים, עמודה 30) — תגיות בחלון: הוספה מרשימה
 *              מקובצת לפי מערכת (בלי האיבר הראשי), הסרה, וכפתור "הצע" שקורא ל-Gemini
 *              (רק בלחיצה, קודים מבלוק A-D בלבד). Organ_Code(22) = איבר המטרה. וגם
 *              השלמת ממצא (עמודות 27-29: מונח, גודל, גורם) — שדות טקסט (Task #240).
 *              [v2.7.0] היסטוריה ורקע (עמודות 31-32) — סטטוס הפריט (select סגור:
 *              פעיל/חלף/כרוני/נשלל) וקרבה (select סגור), מוצגים בשורת משפחת אירוע A9
 *              (הקרבה רק ב-A9A) או כשכבר שמור ערך; באישור נקבעים לפי קוד האירוע שאושר.
 *              [v2.8.0] מצב קליני לכל אבחנה — אותו אזור (עמודה 31) מוצג גם בשורת משפחת
 *              אירוע A8 (אבחנה, מחלת רקע) בכותרת "מצב קליני" ובלי שדה קרבה; ערכים:
 *              פעיל/כרוני/בהפוגה/חלף/נשלל (נוסף "בהפוגה" — S13_ITEM_STATUSES).
 * @impacts     יומן_מצב_רפואי: קורא שורה בודדת (21 עמודות), כותב
 *              Medical_System(18), Event_Code(11)+Event_Description(12),
 *              Specialty_Name(9)+Specialty_Code(19),
 *              Severity_Name(13)+Severity_Code(20),
 *              Diagnosis_Name(14)+Diagnosis_Code(21),
 *              Diagnosis_Certainty(15), Record_Status(7) — ברמת השורה
 *              הפעילה בלבד. Event_Type(2)/Doc_Issuer(6) נקראים בלבד —
 *              לעולם לא נכתבים (טקסט גולמי מ-S13/Gemini).
 *              [v2.1.0] קורא עד עמודה 22 (או פחות אם אינה קיימת בגליון)
 *              וכותב Organ_Code(22) באישור — רק אם העמודה קיימת.
 *              [v2.2.0] כותב Recommendations(5) באישור — רק אם נשלח ערך
 *              (לא null) והוא שונה מהקיים בתא.
 *              מיפוי_קודים: קורא (4 בלוקים פתוחים: E-I/J-N/O-S/T-X, בלוק
 *              Y-AC לקריאה בלבד, [v2.1.0] בלוק A-D לקריאה בלבד), כותב/מעדכן שורות קוד בבלוקים הפתוחים דרך
 *              s16_saveCatalogCode (כפתור נפרד לכל שדה, ללא קשר לאישור
 *              השורה).
 *              [v2.3.0] כותב Medical_System_Name(10) באישור (שם מ-S13_BODY_
 *              SYSTEMS לפי הקוד שנבחר). מיפוי_קודים: s16_saveCatalogCode
 *              כותב גם לבלוק הוודאות Y-AC (key="certainty", ללא Raw_Value).
 *              נקרא גם ע"י S13_ExtractMedical.gs (_s16_readCatalogBlock,
 *              S16_CODE_FIELDS, S16_CERTAINTY/ORGAN_MAP_FIRST_COL — v1.4.0).
 *              תלויות: S16_Sidebar.html, COLUMN_MAP.gs (SHEET_CONFIG),
 *              ViewEngine.gs (MEDICAL_STATUS_SHEET_NAME, CODE_MAP_SHEET_NAME),
 *              S13_ExtractMedical.gs (S13_BODY_SYSTEMS).
 *              [v2.4.0] קורא עד עמודה 24 וכותב Organ_State_Code(23) +
 *              Organ_Side_Code(24) באישור — רק אם נשלחו מהחלון (השדות הוצגו) ורק
 *              אם העמודות קיימות. מיפוי_קודים: בלוקים AD-AH/AI-AM לקריאה בלבד.
 *              [v2.5.0] קורא עד עמודה 26 וכותב Allergen_Code(25) + Reaction(26)
 *              באישור — רק אם נשלחו מהחלון (השדות הוצגו), רק אם העמודות קיימות,
 *              ורק קוד חומר שקיים בבלוק התרופות. מיפוי_קודים: בלוק BA-BF לקריאה בלבד.
 *              [v2.6.0] קורא עד עמודה 30 וכותב Finding_Term(27) + Finding_Size(28) +
 *              Finding_Cause(29) ו-Secondary_Organs(30) באישור — רק אם נשלחו מהחלון
 *              (השדות הוצגו) ורק אם העמודות קיימות; איבר משני — רק קוד מבלוק A-D,
 *              בלי האיבר הראשי ובלי כפילות, מופרדים בפסיק. s16_suggestSecondaryOrgans
 *              קורא את השורה ואת בלוק A-D ולא כותב דבר. תלות חדשה: S15_EnrichCatalog.gs
 *              (_s15_callGemini והגדרות S15_GEMINI_*).
 *              [v2.7.0] קורא עד עמודה 32 וכותב Item_Status(31) + Family_Relation(32)
 *              באישור — רק ערך מהרשימות הסגורות (S13_ITEM_STATUSES / S13_FAMILY_RELATIONS,
 *              S13_ExtractMedical.gs). קוד אירוע שאושר ואינו A9 → שתי העמודות מתרוקנות
 *              (גם אם האזור לא נשלח, ורק אם העמודות קיימות); A9 שאינו A9A → הקרבה מתרוקנת.
 *              [v2.8.0] Item_Status(31) נשמר באישור גם כשקוד האירוע שאושר הוא A8; קוד שאינו
 *              A9 ואינו A8 → מתרוקן כמקודם. Family_Relation(32) — רק ב-A9A, ללא שינוי.
 * @callers     ViewEngine.gs (אייקון "[ S16 אימות ]", MEDICAL_STATUS_ICON_MAP —
 *              script: "showS16Sidebar")
 * @functions   showS16Sidebar | _s16_buildPayload | _s16_buildFieldPayload |
 *              _s16_readCatalogBlock | _s16_formatDate | s16_loadRowData |
 *              s16_loadRowByNumber | s16_approve | s16_saveCatalogCode |
 *              _s16_saveCatalogCode | _s16_getCurrentPayload |
 *              _s16_keywordMatches | _s16_findKeywordSuggestion |
 *              _s16_buildOrganStatePayload | _s16_buildAllergyPayload
 *              [v2.6.0] s16_suggestSecondaryOrgans
 *              [v2.7.0] _s16_buildHistoryPayload
 * @changes     [v2.8.0] Task #282 — מצב קליני לכל אבחנה (IPS Problem List). קבוע חדש
 *              S16_DIAGNOSIS_EVENT_CODE_PREFIX="A8". _s16_buildHistoryPayload — האזור מוצג גם
 *              בשורת A8 ומחזיר isDiagnosis (true רק כשאין קרבה) לכותרת "מצב קליני" בחלון.
 *              s16_approve — keepsStatus: הסטטוס נשמר כשקוד האירוע שאושר מתחיל ב-A9 או ב-A8;
 *              אחרת שתי העמודות מתרוקנות; הקרבה רק ב-A9A כמקודם. אומת מול הקוד החי (diff
 *              מדויק, node --check) ובבדיקה בפועל 29/11/2026: יומן_מצב_רפואי שורות 5 (בהפוגה),
 *              10 (כרוני) ו-27 (חלף) — נשמרו בעמודה AE, הקרבה ריקה, שורות A9 (59-68) ללא שינוי.
 * @changes     [v2.7.0] Task #271 ב1 — היסטוריה ורקע בחלון האימות. קבועים: S16_COL_ITEM_STATUS=31,
 *              S16_COL_FAMILY_RELATION=32, S16_HISTORY_EVENT_CODE_PREFIX="A9", S16_FAMILY_EVENT_CODE="A9A".
 *              _s16_buildHistoryPayload (חדשה) — האזור מוצג בשורת A9 או כשיש ערך, שדה הקרבה רק ב-A9A
 *              או כשיש בו ערך, הרשימות מ-S13. _s16_buildPayload — קריאה עד עמודה 32 ושדה history.
 *              s16_approve — פרמטר 13 history: ערך שאינו ריק חייב להיות מהרשימה הסגורה; תיקון באג
 *              (28/11): הסטטוס והקרבה נקבעים לפי קוד האירוע שאושר בפועל — קוד שאינו A9 מרוקן את
 *              שתי העמודות גם כשהאזור לא נשלח (writeHistory הפך ל-let), A9 שאינו A9A מרוקן את הקרבה
 *              (לפני כן אחרי החלפת קוד מ-A9 לקוד אחר נשאר הסטטוס הישן). אומת מול הקוד החי (diff
 *              מדויק, node --check) ובבדיקה בפועל: יומן_מצב_רפואי 59-64 (חלק היסטוריה ורקע, קרבה
 *              63 → דוד); 67 ו-72 (A6B) — AE67/AE72 התרוקנו באישור חוזר; 66 (A9D) — "חלף" נשמר.
 * @changes     [v2.6.0] Task #269 (שלב 5) + Task #240 — איברי ייחוס ושדות ממצא בחלון
 *              האימות. קבועים: S16_COL_FINDING_TERM/SIZE/CAUSE=27-29,
 *              S16_COL_SECONDARY_ORGANS=30, S16_SECONDARY_MAX_SUGGEST=4. _s16_buildPayload —
 *              קריאה עד עמודה 30, payload.secondaryOrgans (מערך קודים) ו-payload.finding
 *              ({term,size,cause}); רשימת הבחירה נבנית בחלון מ-organOptions + bodySystemOptions
 *              (בלי שכפול ב-payload — מגבלת גודל ב-Script Properties). s16_approve — פרמטרים
 *              11-12 (secondaryOrgans, finding); null = לא הוצג — לא נכתב (תאימות לאחור);
 *              בדיקת קודים מול בלוק A-D לפני כל כתיבה. s16_suggestSecondaryOrgans (חדשה) —
 *              פרומפט עם טקסט השורה ורשימת קודי A-D, דרך _s15_callGemini; מסננת קודים
 *              שאינם בקטלוג, את האיבר הראשי וכפילויות, עד 4. אומת מול הקוד החי (diff מדויק
 *              לכל בלוק, node --check), בהדמיית שרת (הצעה/אישור/דחיית קוד שגוי/אישור בלי
 *              הפרמטרים החדשים) ובבדיקה בפועל: שורה 9 — הוצע SYS06C, נשמר SYS07A ב-AD9 וגודל
 *              ב-AB9 (נוקו אחר כך — הגליון זהה למצב שלפני הבדיקה); שורה 35 — "לא נמצאו".
 * @changes     [v2.5.1] Task #229 — כותרת חלון האימות (showModalDialog ב-showS16Sidebar)
 *              לא כוללת עוד את מספר השורה: נקבעה פעם אחת בפתיחת החלון ולא התעדכנה
 *              במעבר בחיצים. המספר הנכון מוצג בשורה הסגולה שבתוך החלון (rowMeta).
 *              אותו תיקון בארבעת חלונות S15 (S15_EnrichCatalog.gs v1.8.0). אומת מול
 *              הקוד החי (diff מדויק, node --check) ובבדיקה פונקציונלית בגליון.
 * @changes     [v2.5.0] Task #262 — רגישות/אלרגיה בשורות קוד אירוע A7. קבועים
 *              חדשים: S16_COL_ALLERGEN=25, S16_COL_REACTION=26, S16_ALLERGEN_MAP_
 *              FIRST_COL=53 (בלוק התרופות BA), S16_ALLERGEN_SUGGEST_COLS (אבחנה
 *              וחומרה), S16_ALLERGY_EVENT_CODE_PREFIX="A7", S16_ALLERGY_EVENT_TYPE_
 *              KEYWORDS. פונקציה חדשה _s16_buildAllergyPayload — אפשרויות חומר
 *              מהקטלוג והצעה לפי שם החומר הפעיל/השם המסחרי בטקסט, באותה תבנית של
 *              _s16_buildOrganStatePayload. _s16_buildPayload — רוחב קריאה 26
 *              ושדה allergy בנתונים. s16_approve — פרמטרים 9-10 (allergenCode,
 *              reaction), נכתבים רק אם נשלחו, עם בדיקת עמודות וקוד חומר מול
 *              הקטלוג. אומת מול הקוד החי (diff מדויק לכל בלוק, node --check)
 *              ובבדיקת שטח: שורות 13 (ניתוח) ו-5 (מחלת רקע) ללא שינוי; שורה 28
 *              (רגישות לסימבסטטין) — אזור הרגישות הוצג עם C10AA01 ו"כאבי שרירים",
 *              ואושרה עם A7C.
 * @changes     [v2.4.0] Task #224 (שלב 3) — מצב וצד איבר אחרי ניתוח. קבועים
 *              חדשים: S16_COL_ORGAN_STATE=23, S16_COL_ORGAN_SIDE=24, בלוקים
 *              S16_ORGAN_STATE/SIDE_MAP_FIRST_COL=30/35, עמודות טקסט להצעה
 *              (Event_Type/Primary_Diagnosis/Severity_Status) וזיהוי ניתוח
 *              (A6B / "ניתוח"). _s16_buildOrganStatePayload (חדשה): show רק
 *              בשורת ניתוח או כשיש ערך שמור; הצעת מצב לפי מילת המפתח הארוכה
 *              מ-Raw_Value; הצעת צד רק כשנמצאו מילות מפתח של קוד צד אחד —
 *              יותר מאחד → sideConflict (אזהרה בחלון, בלי הצעה).
 *              _s16_buildPayload: רוחב קריאה עד 24 + שדה organState.
 *              s16_approve: פרמטרים 7-8 organStateCode/organSideCode —
 *              undefined/null = לא נכתבים (תאימות לאחור). אומת מול הקוד החי
 *              (diff מדויק לכל בלוק, node --check), בסימולציה של 5 מקרים
 *              (כולל סתירת צד כמו שורה 244), ובבדיקת שטח: שורה 8 — החלון ללא
 *              שינוי; שורה 12 (ניתוח מסמך 52, חולץ מאירוע 244) — השדות הוצגו
 *              ובאישור נכתבו OST1/LAT2, Record_Status=מאומת, שורות 5-11 ללא
 *              שינוי. ממצא: S13 כתב ב-Primary_Diagnosis את הממצא ולא את הניתוח
 *              — לכן לא הוצע מצב/צד; יטופל ב-S13 (שלב 4).
 * @changes     [v2.3.0] Task #220 שלב ב — נוסף S16_COL_MEDICAL_SYSTEM_NAME=10;
 *              s16_approve כותב לעמודה 10 את שם המערכת (S13_BODY_SYSTEMS)
 *              לפי הקוד שנבחר — במקום הטקסט החופשי מ-S09 (למשל "אורולוגיה"
 *              בשורה 7). s16_saveCatalogCode — fieldKey="certainty" ממופה
 *              לבלוק הוודאות (S16_CERTAINTY_MAP_FIRST_COL, Y-AC) — מאפשר
 *              "+ קוד חדש" לוודאות מהחלון; Raw_Value נשמר ריק (אין עמודה
 *              גולמית בשורה). הרכיבים S16_CODE_FIELDS/_s16_readCatalogBlock
 *              משמשים גם את S13 v1.4.0 (קודי קטלוג מ-Gemini). אומת מול
 *              הקוד החי (diff מדויק, node --check) ובבדיקת שטח: שורות 9
 *              (מאירועים 130 — נמחקה, ו-137) — עמודה 10 נכונה באישור;
 *              CRT9 ניסיוני נכתב ל-Y9:Z9 ונמחק.
 * @changes     [v2.2.0] Task #220 שלב א' — הצעת סיווג אוטומטית לפי מילות
 *              מפתח. חדש: _s16_keywordMatches (מילה שלמה, עד 2 אותיות שימוש
 *              ו/ה/ב/כ/ל/מ/ש לפניה — "ערמונית" ב"הערמונית", "קל" לא ב"קליני")
 *              ו-_s16_findKeywordSuggestion (מילת המפתח הארוכה גוברת; תיקו —
 *              הראשון בקטלוג). S16_CODE_FIELDS קיבל suggestCols: התמחות ←
 *              Doc_Issuer+Event_Type, חומרה ← Severity_Status+Primary_Diagnosis,
 *              אבחנה ← Primary_Diagnosis+Event_Type; קוד אירוע — ללא שינוי
 *              (התאמה מלאה ל-Event_Type). הסיבה: Raw_Value בבלוקים אלה הוא
 *              רשימת מילות מפתח, וההתאמה המלאה הישנה לעולם לא מצאה. נוספו
 *              S16_CERTAINTY_SUGGEST_COLS / S16_ORGAN_SUGGEST_COLS ובנתוני
 *              החלון certaintySuggestion + organSuggestion (כולל systemCode
 *              של האיבר — רמז אם שייך למערכת אחרת). _s16_readCatalogBlock
 *              מחזיר גם desc (עמודה שלישית בבלוק; בבלוק איברים A-D זו עמודת
 *              Raw_Value — שם האיבר + מילים נוספות משמשים להצעה). הצעה נשלחת
 *              רק אם שונה מהקוד השמור. s16_approve קיבל פרמטר שישי
 *              recommendation (null = לא שונה). אומת מול הקוד החי (diff
 *              מדויק, node --check), בסימולציה עם נתוני הגליון, ובבדיקת שטח
 *              מלאה S10→S13→S16→כרטיס על 2 שורות חדשות (7: MRI ערמונית,
 *              8: פתולוגיה תריס) — הצעת איבר, בחירה מראש, היעדר הצעה שגויה
 *              בממצא שלילי, כתיבת המלצה; שורות 5-6 והקטלוג ללא שינוי.
 * @changes     [v2.1.0] Task #219 — קוד איבר: נוספו S16_COL_ORGAN_CODE=22 ו-
 *              S16_ORGAN_MAP_FIRST_COL=1. _s16_buildPayload קורא עד עמודה 22
 *              (Math.min מול getMaxColumns — לא נשבר בגליון בלי העמודה)
 *              ומחזיר currentOrganCode + organOptions (קוד, שם, systemCode —
 *              קוד מערכת מ-S13_BODY_SYSTEMS שהאיבר מתחיל בו; קוד שמור שלא
 *              בקטלוג נשמר כאפשרות). s16_approve קיבל פרמטר חמישי organCode:
 *              נדחה אם אינו שייך למערכת שנבחרה, או אם חסרה עמודה 22 ונבחר
 *              איבר; נכתב לעמודה 22 (ריק = ללא איבר). קריאה ישנה עם 4
 *              פרמטרים כותבת איבר ריק. אומת מול הקוד החי (diff מדויק,
 *              node --check) ובבדיקת שטח: שורה 6 → V6 = SYS12A. הוחזרה
 *              השורה הריקה אחרי S16_PROP_KEY שנמחקה בהדבקת הבלוק הראשון.
 * @changes     [v2.0.0] Task #214 — שכתוב מלא: מנגנון גנרי אחד (S16_CODE_
 *              FIELDS, 4 רשומות: eventCode/specialty/severity/diagnosis)
 *              במקום לוגיקה כפולה לכל שדה — _s16_readCatalogBlock ו-
 *              _s16_saveCatalogCode משותפות לכל הארבעה, קוראות/כותבות
 *              לבלוק העמודות המתאים במיפוי_קודים לפי קונפיג (לא A-D שטוח
 *              כמו הגרסה הקודמת של Event_Code בקובץ זה). Medical_System
 *              נשאר ללא שינוי (S13_BODY_SYSTEMS, בחירה סגורה). נוסף אימות
 *              Diagnosis_Certainty — select סגור פשוט מבלוק וודאות Y-AC
 *              (4 ערכים, בלי הוספת קוד — לא היה קיים בגרסה הקודמת בכלל).
 *              s16_approve קיבל חתימה חדשה (systemCode, certaintyCode,
 *              fieldValues) הכותבת את כל העמודות הרלוונטיות בבת אחת.
 *              הוסרו קבועי S16_COL_ET_CODE/EVENT_TYPE_NORM (עמודות לא
 *              קיימות יותר בגליון מאז המיגרציה ל-21 עמודות, task214a).
 *              Sidebar עודכן במקביל לפריסת שתי-עמודות (כמו S10): שמאל —
 *              Event_Date/Doc_Issuer + תצוגת מסמך מקור; ימין — כל שדות
 *              האימות. אומת מול הקוד החי (diff מדויק, node --check).
 */

// ══════════════════════════════════════════════════════════════════
// קבועים
// ══════════════════════════════════════════════════════════════════

const S16_PROP_KEY = "S16_CURRENT_PAYLOAD";

// אינדקסי עמודות יומן_מצב_רפואי (ראה COLUMN_MAP.gs, מבנה 22 עמודות —
// [Task #219] נוספה Organ_Code בעמודה 22)
const S16_COL_EVENT_DATE          = 1;
const S16_COL_EVENT_TYPE          = 2;  // גולמי (S13/Gemini) — לעולם לא נכתב מ-S16
const S16_COL_PRIMARY_DIAGNOSIS   = 3;
const S16_COL_SEVERITY_STATUS     = 4;
const S16_COL_RECOMMENDATIONS     = 5;
const S16_COL_DOC_ISSUER          = 6;  // גולמי — לעולם לא נכתב מ-S16
const S16_COL_RECORD_STATUS       = 7;
const S16_COL_SPECIALTY_NAME      = 9;
const S16_COL_MEDICAL_SYSTEM_NAME = 10; // [Task #220 שלב ב] שם המערכת — נכתב באישור לפי הקוד שנבחר
const S16_COL_EVENT_CODE          = 11;
const S16_COL_EVENT_DESCRIPTION   = 12;
const S16_COL_SEVERITY_NAME       = 13;
const S16_COL_DIAGNOSIS_NAME      = 14;
const S16_COL_DIAGNOSIS_CERTAINTY = 15;
const S16_COL_SOURCE_URL          = 16;
const S16_COL_FILE_ID             = 17;
const S16_COL_MEDICAL_SYSTEM      = 18;
const S16_COL_SPECIALTY_CODE      = 19;
const S16_COL_SEVERITY_CODE       = 20;
const S16_COL_DIAGNOSIS_CODE      = 21;
const S16_COL_ORGAN_CODE          = 22; // [Task #219] קוד איבר (למשל SYS12A) — ריק = ללא איבר

// בלוק וודאות אבחנה במיפוי_קודים (Y-AC, עמודה 25) — בחירה סגורה פשוטה,
// 4 ערכים קבועים (CRT0-CRT3), בלי מנגנון הוספת-קוד-חדש.
const S16_CERTAINTY_MAP_FIRST_COL = 25;

// [Task #219] בלוק מערכות/איברים במיפוי_קודים (A-D, עמודה 1) — בחירה סגורה
// של תת-קוד איבר (קוד ארוך מקוד מערכת שמתחיל בו, למשל SYS12A תחת SYS12).
const S16_ORGAN_MAP_FIRST_COL     = 1;

// [Task #214] מנוע גנרי — קטלוג פתוח משותף ל-4 סוגי קוד. כל רשומה מצביעה
// לבלוק העמודות שלה במיפוי_קודים (5 עמודות רצופות: Code|Normalized_Value|
// Description|Raw_Value|Icon_Link) ולעמודות הקריאה/כתיבה ביומן_מצב_רפואי.
// journalRawCol — עמודת הטקסט המשמש לחיפוש/הצעה מהקטלוג (לא נכתב מעולם,
// חוץ מ-specialty/severity/diagnosis שם הוא זהה ל-journalNameCol בכוונה —
// עמודות אלו כבר מיועדות לערך מהקטלוג, לא לטקסט גולמי מ-Gemini).
// [Task #220] suggestCols — עמודות הטקסט ביומן שבהן מחפשים את מילות המפתח
// של הקטלוג (Raw_Value = רשימה מופרדת בפסיקים) להצעה אוטומטית. ריק = רק
// התאמה מלאה ל-journalRawCol (קוד אירוע — Raw_Value שם הוא משפט שלם).
const S16_CODE_FIELDS = [
  { key: "eventCode", label: "קוד אירוע", mapFirstCol: 5,  journalRawCol: S16_COL_EVENT_TYPE,    journalCodeCol: S16_COL_EVENT_CODE,     journalNameCol: S16_COL_EVENT_DESCRIPTION, suggestCols: [] },
  { key: "specialty", label: "התמחות",   mapFirstCol: 10, journalRawCol: S16_COL_SPECIALTY_NAME, journalCodeCol: S16_COL_SPECIALTY_CODE, journalNameCol: S16_COL_SPECIALTY_NAME,    suggestCols: [S16_COL_DOC_ISSUER, S16_COL_EVENT_TYPE] },
  { key: "severity",  label: "חומרה",     mapFirstCol: 15, journalRawCol: S16_COL_SEVERITY_NAME,  journalCodeCol: S16_COL_SEVERITY_CODE,  journalNameCol: S16_COL_SEVERITY_NAME,     suggestCols: [S16_COL_SEVERITY_STATUS, S16_COL_PRIMARY_DIAGNOSIS] },
  { key: "diagnosis", label: "אבחנה",     mapFirstCol: 20, journalRawCol: S16_COL_DIAGNOSIS_NAME, journalCodeCol: S16_COL_DIAGNOSIS_CODE, journalNameCol: S16_COL_DIAGNOSIS_NAME,    suggestCols: [S16_COL_PRIMARY_DIAGNOSIS, S16_COL_EVENT_TYPE] }
];

// [Task #220] מקורות טקסט להצעת ודאות ואיבר (שדות סגורים, לא ב-S16_CODE_FIELDS)
const S16_CERTAINTY_SUGGEST_COLS = [S16_COL_SEVERITY_STATUS, S16_COL_PRIMARY_DIAGNOSIS];
const S16_ORGAN_SUGGEST_COLS     = [S16_COL_EVENT_TYPE, S16_COL_PRIMARY_DIAGNOSIS];

// [Task #224] מצב וצד איבר אחרי ניתוח — עמודות 23-24 ביומן_מצב_רפואי
// (מבנה 24 עמודות), ובלוקים סגורים במיפוי_קודים: מצב_איבר AD-AH (עמודה 30)
// וצד_איבר AI-AM (עמודה 35). השדות מוצגים בחלון רק בשורת ניתוח (קוד אירוע
// שמתחיל ב-A6B או סוג אירוע שמכיל "ניתוח"), או כשכבר שמור בשורה ערך.
const S16_COL_ORGAN_STATE              = 23;
const S16_COL_ORGAN_SIDE               = 24;
const S16_ORGAN_STATE_MAP_FIRST_COL    = 30;
const S16_ORGAN_SIDE_MAP_FIRST_COL     = 35;
const S16_ORGAN_STATE_SUGGEST_COLS     = [S16_COL_EVENT_TYPE, S16_COL_PRIMARY_DIAGNOSIS, S16_COL_SEVERITY_STATUS];
const S16_SURGERY_EVENT_CODE_PREFIX    = "A6B";
const S16_SURGERY_EVENT_TYPE_KEYWORD   = "ניתוח";

// [Task #262] רגישויות ואלרגיות — עמודות 25-26 ביומן_מצב_רפואי (מבנה 26
// עמודות): החומר הגורם (קוד ATC, select סגור מבלוק התרופות BA-BF במיפוי_קודים,
// עמודה 53) והתגובה (טקסט חופשי). השדות מוצגים בחלון רק בשורת רגישות (קוד
// אירוע שמתחיל ב-A7, או סוג אירוע שמכיל "רגישות"/"אלרגי"), או כשכבר שמור ערך.
const S16_COL_ALLERGEN                 = 25;
const S16_COL_REACTION                 = 26;
const S16_ALLERGEN_MAP_FIRST_COL       = 53;
const S16_ALLERGEN_SUGGEST_COLS        = [S16_COL_PRIMARY_DIAGNOSIS, S16_COL_SEVERITY_STATUS];
const S16_ALLERGY_EVENT_CODE_PREFIX    = "A7";
const S16_ALLERGY_EVENT_TYPE_KEYWORDS  = ["רגישות", "אלרגי"];

// [Task #240] השלמת ממצא — עמודות 27-29 ביומן_מצב_רפואי (מבנה 30 עמודות):
// מונח בינלאומי קצר, גודל וגורם (post-op או חומר פעיל). שדות טקסט בחלון.
const S16_COL_FINDING_TERM             = 27;
const S16_COL_FINDING_SIZE             = 28;
const S16_COL_FINDING_CAUSE            = 29;

// [Task #269] איברי ייחוס (משניים) — עמודה 30 ביומן_מצב_רפואי: קודי איבר
// מבלוק A-D מופרדים בפסיק. Organ_Code (עמודה 22) = איבר המטרה (ראשי).
// בחירה בתגיות בחלון; כפתור "הצע" קורא ל-Gemini (רק בלחיצה).
const S16_COL_SECONDARY_ORGANS         = 30;
const S16_SECONDARY_MAX_SUGGEST        = 4;

// [Task #271 ב1] היסטוריה ורקע — עמודות 31-32 ביומן_מצב_רפואי (מבנה 32 עמודות):
// סטטוס הפריט (פעיל/חלף/כרוני/נשלל) וקרבה. האזור בחלון — בשורת משפחת אירוע A9.
const S16_COL_ITEM_STATUS              = 31;
const S16_COL_FAMILY_RELATION          = 32;
const S16_HISTORY_EVENT_CODE_PREFIX    = "A9";
const S16_FAMILY_EVENT_CODE            = "A9A";
// [Task #282] מצב קליני של אבחנה — אותה עמודת סטטוס (31) גם בשורת משפחת אירוע A8
// (אבחנה, מחלת רקע); באזור בחלון — כותרת "מצב קליני" ובלי שדה קרבה.
const S16_DIAGNOSIS_EVENT_CODE_PREFIX  = "A8";
// ══════════════════════════════════════════════════════════════════
// נקודת כניסה — פתיחת חלון אימות
// ══════════════════════════════════════════════════════════════════

function showS16Sidebar() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  const ui    = SpreadsheetApp.getUi();

  if (sheet.getName() !== MEDICAL_STATUS_SHEET_NAME) {
    ui.alert("⛔ גליון לא נתמך", "יש להפעיל את האייקון מתוך גליון '" + MEDICAL_STATUS_SHEET_NAME + "'.", ui.ButtonSet.OK);
    return;
  }

  const row = sheet.getActiveCell().getRow();
  const firstDataRow = SHEET_CONFIG[MEDICAL_STATUS_SHEET_NAME].FIRST_DATA_ROW;
  if (row < firstDataRow) {
    ui.alert("⚠️ נא לעמוד על שורת נתונים (לא על הכותרת).");
    return;
  }

  const payload = _s16_buildPayload(ss, sheet, row);
  if (!payload) {
    ui.alert("❌ לא ניתן לטעון נתוני שורה " + row);
    return;
  }

  PropertiesService.getScriptProperties().setProperty(S16_PROP_KEY, JSON.stringify(payload));

  const html = HtmlService
    .createTemplateFromFile("S16_Sidebar")
    .evaluate()
    .setWidth(1100)
    .setHeight(750)
    .setTitle("S16 — אימות מצב רפואי");

  ui.showModalDialog(html, "🩺 S16 — " + MEDICAL_STATUS_SHEET_NAME);
}

// ══════════════════════════════════════════════════════════════════
// [Task #214] קריאה גנרית של בלוק קטלוג במיפוי_קודים (5 עמודות רצופות) —
// משמשת גם ל-4 השדות הפתוחים (S16_CODE_FIELDS) וגם לבלוק וודאות הסגור.
// מחזירה את רשימת האפשרויות הקיימות + מספר השורה האחרונה עם תוכן בתוך
// הבלוק הזה בלבד (לא getLastRow() הכללי — בלוקים אחרים עלולים להיות
// ארוכים/קצרים יותר, ראה התיקון המקביל ב-S10_Validate.gs, Task #214).
// ══════════════════════════════════════════════════════════════════

function _s16_readCatalogBlock(mapFirstCol) {
  const ss        = SpreadsheetApp.getActiveSpreadsheet();
  const codeSheet = ss.getSheetByName(CODE_MAP_SHEET_NAME);
  const firstDataRow = (SHEET_CONFIG[CODE_MAP_SHEET_NAME] && SHEET_CONFIG[CODE_MAP_SHEET_NAME].FIRST_DATA_ROW) || 5;
  const result = { sheet: codeSheet, firstDataRow: firstDataRow, options: [], lastBlockRow: firstDataRow - 1 };
  if (!codeSheet) return result;

  const lastRow = codeSheet.getLastRow();
  if (lastRow < firstDataRow) return result;

  const data = codeSheet.getRange(firstDataRow, mapFirstCol, lastRow - firstDataRow + 1, 5).getValues();
  data.forEach(function(rowVals, i) {
    const rowNum = firstDataRow + i;
    const code   = (rowVals[0] || "").toString().trim(); // Code
    const name   = (rowVals[1] || "").toString().trim(); // Normalized_Value
    const raw    = (rowVals[3] || "").toString().trim(); // Raw_Value
    const desc   = (rowVals[2] || "").toString().trim(); // Description (בבלוק איברים A-D: Raw_Value)
    const hasAny = code || name || raw || desc || (rowVals[4] || "");
    if (hasAny) result.lastBlockRow = rowNum;
    if (code) result.options.push({ code: code, name: name, raw: raw, desc: desc, row: rowNum });
  });
  return result;
}

// ══════════════════════════════════════════════════════════════════
// [Task #220] הצעה לפי מילות מפתח — חיפוש מילה שלמה בטקסט השורה.
// מותרות עד 2 אותיות שימוש לפני המילה (ו/ה/ב/כ/ל/מ/ש — "ערמונית" נמצאת
// ב"הערמונית"), ואחריה חייב לבוא סוף מילה ("קל" לא נמצאת ב"קליני").
// מילת המפתח הארוכה ביותר גוברת; תיקו — הקוד הראשון בקטלוג.
// keywordsOf(option) מחזירה מחרוזת מילות מפתח מופרדות בפסיקים.
// ══════════════════════════════════════════════════════════════════

function _s16_keywordMatches(keyword, text) {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("(^|[^\u0590-\u05FFA-Za-z0-9])[והבכלמש]{0,2}" + escaped + "(?=$|[^\u0590-\u05FFA-Za-z0-9])", "i");
  return re.test(text);
}

function _s16_findKeywordSuggestion(options, keywordsOf, texts) {
  let best = null;
  const cleanTexts = texts.map(function(t) { return (t || "").toString(); }).filter(function(t) { return t.trim(); });
  if (cleanTexts.length === 0) return null;
  options.forEach(function(o) {
    keywordsOf(o).split(",").map(function(k) { return k.trim(); }).filter(Boolean).forEach(function(k) {
      if (best && k.length <= best.keyword.length) return;
      const found = cleanTexts.some(function(t) { return _s16_keywordMatches(k, t); });
      if (found) best = { code: o.code, name: o.name, keyword: k };
    });
  });
  return best;
}

// ══════════════════════════════════════════════════════════════════
// בניית Payload לשדה קטלוג פתוח בודד — אפשרויות + הצעה לפי טקסט גולמי
// ══════════════════════════════════════════════════════════════════

function _s16_buildFieldPayload(fieldCfg, rowValues) {
  const rawText     = (rowValues[fieldCfg.journalRawCol - 1]  || "").toString().trim();
  const currentCode = (rowValues[fieldCfg.journalCodeCol - 1] || "").toString().trim();
  const currentName = (rowValues[fieldCfg.journalNameCol - 1] || "").toString().trim();
  const block        = _s16_readCatalogBlock(fieldCfg.mapFirstCol);

  let suggestion = null;
  if (rawText) {
    const match = block.options.filter(function(o) { return o.raw && o.raw === rawText; })[0];
    if (match && match.code !== currentCode) {
      suggestion = { code: match.code, name: match.name };
    }
  }

  // [Task #220] אין התאמה מלאה — חיפוש מילות מפתח (Raw_Value) בעמודות
  // suggestCols של השורה. מוצעת רק אם שונה מהקוד השמור.
  if (!suggestion && fieldCfg.suggestCols && fieldCfg.suggestCols.length > 0) {
    const texts = fieldCfg.suggestCols.map(function(col) { return rowValues[col - 1]; });
    const kwMatch = _s16_findKeywordSuggestion(block.options, function(o) { return o.raw; }, texts);
    if (kwMatch && kwMatch.code !== currentCode) suggestion = kwMatch;
  }

  const options = block.options.map(function(o) { return { code: o.code, name: o.name }; });

  // [Task #214, QA] אם לשורה כבר יש קוד קיים שלא נמצא ברשימת האפשרויות
  // מהקטלוג (למשל נכתב ידנית לפני שהמנגנון הזה נבנה, או נמחק בינתיים
  // מהקטלוג) — מוסיפים אותו כאופציה נוספת, כדי שלא יילך לאיבוד: בלי
  // התוספת הזו ה-select היה חוזר ל"— בחר —" וכתיבה על "אשר" בלי לגעת
  // בשדה הזה הייתה כותבת קוד ריק במקום להשאיר את הקיים.
  if (currentCode && !options.some(function(o) { return o.code === currentCode; })) {
    options.push({ code: currentCode, name: currentName || "(לא נמצא בקטלוג)" });
  }

  return {
    key:         fieldCfg.key,
    label:       fieldCfg.label,
    rawText:     rawText,
    currentCode: currentCode,
    currentName: currentName,
    options:     options,
    suggestion:  suggestion
  };
}

// ══════════════════════════════════════════════════════════════════
// [Task #224] Payload למצב וצד איבר — מוצג רק בשורת ניתוח או כשיש ערך שמור.
// הצעת מצב: מילת המפתח הארוכה ביותר מבלוק מצב_איבר (Raw_Value) בטקסט השורה.
// הצעת צד: רק כשנמצאו מילות מפתח של קוד צד אחד בלבד. נמצאו של יותר מקוד אחד
// (למשל "שמאל" וגם "הימנית") — אין הצעה, ומוחזרת סתירה לאזהרה בחלון.
// ══════════════════════════════════════════════════════════════════

function _s16_buildOrganStatePayload(rowValues) {
  const eventCode    = (rowValues[S16_COL_EVENT_CODE - 1]  || "").toString().trim();
  const eventType    = (rowValues[S16_COL_EVENT_TYPE - 1]  || "").toString();
  const currentState = (rowValues[S16_COL_ORGAN_STATE - 1] || "").toString().trim();
  const currentSide  = (rowValues[S16_COL_ORGAN_SIDE - 1]  || "").toString().trim();

  const isSurgery = eventCode.indexOf(S16_SURGERY_EVENT_CODE_PREFIX) === 0 ||
                    eventType.indexOf(S16_SURGERY_EVENT_TYPE_KEYWORD) !== -1;
  if (!isSurgery && !currentState && !currentSide) return { show: false };

  const stateBlock = _s16_readCatalogBlock(S16_ORGAN_STATE_MAP_FIRST_COL);
  const sideBlock  = _s16_readCatalogBlock(S16_ORGAN_SIDE_MAP_FIRST_COL);

  function toOptions(block, currentCode) {
    const opts = block.options.map(function(o) { return { code: o.code, name: o.name }; });
    if (currentCode && !opts.some(function(o) { return o.code === currentCode; })) {
      opts.push({ code: currentCode, name: "(לא נמצא בקטלוג)" });
    }
    return opts;
  }

  const texts = S16_ORGAN_STATE_SUGGEST_COLS.map(function(col) { return rowValues[col - 1]; });

  let stateSuggestion = null;
  let sideSuggestion  = null;
  let sideConflict    = null;

  if (isSurgery) {
    stateSuggestion = _s16_findKeywordSuggestion(stateBlock.options, function(o) { return o.raw; }, texts);
    if (stateSuggestion && stateSuggestion.code === currentState) stateSuggestion = null;

    // כל קודי הצד שלפחות מילת מפתח אחת שלהם נמצאת בטקסט
    const cleanTexts = texts.map(function(t) { return (t || "").toString(); }).filter(function(t) { return t.trim(); });
    const sideMatches = sideBlock.options.filter(function(o) {
      return (o.raw || "").split(",").map(function(k) { return k.trim(); }).filter(Boolean).some(function(k) {
        return cleanTexts.some(function(t) { return _s16_keywordMatches(k, t); });
      });
    });
    if (sideMatches.length === 1) {
      if (sideMatches[0].code !== currentSide) sideSuggestion = { code: sideMatches[0].code, name: sideMatches[0].name };
    } else if (sideMatches.length > 1) {
      sideConflict = sideMatches.map(function(o) { return o.name; });
    }
  }

  return {
    show:            true,
    isSurgery:       isSurgery,
    currentState:    currentState,
    currentSide:     currentSide,
    stateOptions:    toOptions(stateBlock, currentState),
    sideOptions:     toOptions(sideBlock, currentSide),
    stateSuggestion: stateSuggestion,
    sideSuggestion:  sideSuggestion,
    sideConflict:    sideConflict
  };
}

// ══════════════════════════════════════════════════════════════════
// [Task #262] שדות רגישות — חומר גורם (select סגור מבלוק התרופות) ותגובה.
// מוצגים רק בשורת רגישות (קוד A7 או סוג אירוע עם "רגישות"/"אלרגי"), או
// כשכבר שמור בשורה ערך. הצעת חומר — לפי שם החומר הפעיל (Normalized_Value)
// והשם המסחרי (Raw_Value) מהקטלוג, בטקסט האבחנה והחומרה.
// ══════════════════════════════════════════════════════════════════

function _s16_buildAllergyPayload(rowValues) {
  const eventCode       = (rowValues[S16_COL_EVENT_CODE - 1] || "").toString().trim();
  const eventType       = (rowValues[S16_COL_EVENT_TYPE - 1] || "").toString();
  const currentAllergen = (rowValues[S16_COL_ALLERGEN - 1]   || "").toString().trim();
  const currentReaction = (rowValues[S16_COL_REACTION - 1]   || "").toString().trim();

  const isAllergy = eventCode.indexOf(S16_ALLERGY_EVENT_CODE_PREFIX) === 0 ||
                    S16_ALLERGY_EVENT_TYPE_KEYWORDS.some(function(k) { return eventType.indexOf(k) !== -1; });
  if (!isAllergy && !currentAllergen && !currentReaction) return { show: false };

  const allergenBlock   = _s16_readCatalogBlock(S16_ALLERGEN_MAP_FIRST_COL);
  const allergenOptions = allergenBlock.options.map(function(o) { return { code: o.code, name: o.name }; });
  if (currentAllergen && !allergenOptions.some(function(o) { return o.code === currentAllergen; })) {
    allergenOptions.push({ code: currentAllergen, name: "(לא נמצא בקטלוג)" });
  }

  let allergenSuggestion = null;
  if (isAllergy) {
    allergenSuggestion = _s16_findKeywordSuggestion(allergenBlock.options, function(o) {
      return [o.name, o.raw].join(",");
    }, S16_ALLERGEN_SUGGEST_COLS.map(function(col) { return rowValues[col - 1]; }));
    if (allergenSuggestion && allergenSuggestion.code === currentAllergen) allergenSuggestion = null;
  }

  return {
    show:               true,
    isAllergy:          isAllergy,
    currentAllergen:    currentAllergen,
    currentReaction:    currentReaction,
    allergenOptions:    allergenOptions,
    allergenSuggestion: allergenSuggestion
  };
}

// ══════════════════════════════════════════════════════════════════
// [Task #271 ב1] היסטוריה ורקע — סטטוס הפריט (עמודה 31) וקרבה (עמודה 32).
// האזור מוצג בחלון רק בשורת משפחת אירוע A9, או כשכבר יש ערך באחת העמודות;
// שדה הקרבה — רק בשורת A9A (היסטוריה משפחתית) או כשכבר יש בו ערך.
// הרשימות הסגורות — S13_ITEM_STATUSES / S13_FAMILY_RELATIONS (S13_ExtractMedical.gs).
// [Task #282] האזור מוצג גם בשורת אבחנה A8 (isDiagnosis — כותרת "מצב קליני" בחלון).
// ══════════════════════════════════════════════════════════════════

function _s16_buildHistoryPayload(rowValues, cellText) {
  const eventCode  = (rowValues[S16_COL_EVENT_CODE - 1] || "").toString().trim();
  const itemStatus = cellText(S16_COL_ITEM_STATUS);
  const relation   = cellText(S16_COL_FAMILY_RELATION);
  const isHistory  = eventCode.indexOf(S16_HISTORY_EVENT_CODE_PREFIX) === 0;
  const isDiagnosis = eventCode.indexOf(S16_DIAGNOSIS_EVENT_CODE_PREFIX) === 0;
  if (!isHistory && !isDiagnosis && !itemStatus && !relation) return { show: false };
  return {
    show:            true,
    isDiagnosis:     isDiagnosis && !relation,
    isFamily:        eventCode === S16_FAMILY_EVENT_CODE || !!relation,
    itemStatus:      itemStatus,
    relation:        relation,
    statusOptions:   (typeof S13_ITEM_STATUSES    !== "undefined") ? S13_ITEM_STATUSES    : [],
    relationOptions: (typeof S13_FAMILY_RELATIONS !== "undefined") ? S13_FAMILY_RELATIONS : []
  };
}

// ══════════════════════════════════════════════════════════════════
// בניית Payload — נתוני שורה מלאים לממשק
// ══════════════════════════════════════════════════════════════════

function _s16_buildPayload(ss, sheet, row) {
  try {
    const firstDataRow = SHEET_CONFIG[MEDICAL_STATUS_SHEET_NAME].FIRST_DATA_ROW;
    const lastRow       = sheet.getLastRow();
    if (lastRow < firstDataRow) return null;

    // [Task #219] קריאה עד עמודה 22 (Organ_Code). אם העמודה עוד לא קיימת
    // בגליון — קוראים רק את מה שקיים, וקוד האיבר יחזור ריק.
    // [Task #224] הורחב לעמודה 24 (מצב וצד איבר) — אותו עיקרון.
    // [Task #262] הורחב לעמודה 26 (חומר גורם ותגובה) — אותו עיקרון.
    // [Task #269/#240] הורחב לעמודה 30 (ממצא 27-29 + איברים משניים 30) — אותו עיקרון.
    // [Task #271 ב1] הורחב לעמודה 32 (סטטוס פריט 31 + קרבה 32) — אותו עיקרון.
    const readWidth = Math.min(S16_COL_FAMILY_RELATION, sheet.getMaxColumns());
    const cellText  = function(col) { return col <= readWidth ? (rowValues[col - 1] || "").toString().trim() : ""; };
    const rowValues = sheet.getRange(row, 1, 1, readWidth).getValues()[0];

    const fileId   = (rowValues[S16_COL_FILE_ID - 1] || "").toString().trim();
    let sourceUrl   = (rowValues[S16_COL_SOURCE_URL - 1] || "").toString().trim();
    if (!sourceUrl && fileId) sourceUrl = "https://drive.google.com/file/d/" + fileId + "/view";

    // select סגור — מ-S13_BODY_SYSTEMS (S13_ExtractMedical.gs), ללא שינוי
    const currentSysCode    = (rowValues[S16_COL_MEDICAL_SYSTEM - 1] || "").toString().trim();
    const bodySystemOptions = Object.keys(S13_BODY_SYSTEMS).map(function(code) {
      return { code: code, nameHe: S13_BODY_SYSTEMS[code].nameHe };
    });

    // select סגור פשוט — בלוק וודאות Y-AC, בלי הוספת קוד
    const currentCertainty  = (rowValues[S16_COL_DIAGNOSIS_CERTAINTY - 1] || "").toString().trim();
    const certaintyBlock    = _s16_readCatalogBlock(S16_CERTAINTY_MAP_FIRST_COL);
    const certaintyOptions  = certaintyBlock.options.map(function(o) { return { code: o.code, name: o.name }; });

    // [Task #220] הצעת ודאות לפי מילות מפתח (Raw_Value, למשל PIRADS 4 ב-AB5)
    let certaintySuggestion = _s16_findKeywordSuggestion(certaintyBlock.options, function(o) { return o.raw; },
      S16_CERTAINTY_SUGGEST_COLS.map(function(col) { return rowValues[col - 1]; }));
    if (certaintySuggestion && certaintySuggestion.code === currentCertainty) certaintySuggestion = null;

    // [Task #219] select סגור — תת-קודי איבר מבלוק A-D. כל איבר משויך לקוד
    // המערכת שהוא מתחיל בו (S13_BODY_SYSTEMS); הסינון לפי המערכת שנבחרה
    // מתבצע בחלון. קוד איבר שמור שלא נמצא בקטלוג נשמר כאפשרות נוספת.
    const currentOrganCode = (rowValues[S16_COL_ORGAN_CODE - 1] || "").toString().trim();
    const organBlock       = _s16_readCatalogBlock(S16_ORGAN_MAP_FIRST_COL);
    const organOptions     = [];
    organBlock.options.forEach(function(o) {
      const systemCode = Object.keys(S13_BODY_SYSTEMS).filter(function(sys) {
        return o.code.length > sys.length && o.code.indexOf(sys) === 0;
      })[0];
      if (systemCode) organOptions.push({ code: o.code, name: o.name, systemCode: systemCode });
    });
    if (currentOrganCode && !organOptions.some(function(o) { return o.code === currentOrganCode; })) {
      organOptions.push({ code: currentOrganCode, name: "(לא נמצא בקטלוג)", systemCode: currentOrganCode.substring(0, 5) });
    }

    // [Task #220] הצעת איבר לפי שם האיבר (Normalized_Value) ומילים נוספות
    // בעמודת Raw_Value של בלוק A-D (עמודה C). כולל קוד המערכת של האיבר —
    // החלון מציג רמז אם המערכת שונה מהנבחרת (בלי החלפה אוטומטית).
    let organSuggestion = _s16_findKeywordSuggestion(organOptions, function(o) {
      const src = organBlock.options.filter(function(b) { return b.code === o.code; })[0];
      return [o.name, src ? src.desc : ""].join(",");
    }, S16_ORGAN_SUGGEST_COLS.map(function(col) { return rowValues[col - 1]; }));
    if (organSuggestion) {
      if (organSuggestion.code === currentOrganCode) {
        organSuggestion = null;
      } else {
        organSuggestion.systemCode = organOptions.filter(function(o) { return o.code === organSuggestion.code; })[0].systemCode;
      }
    }

    // [Task #269] איברים משניים שמורים (עמודה 30) — קודים מופרדים בפסיק.
    // רשימת הבחירה בחלון נבנית מ-organOptions + bodySystemOptions (בלי שכפול ב-payload).
    const secondaryOrgans = cellText(S16_COL_SECONDARY_ORGANS).split(",")
      .map(function(c) { return c.trim(); }).filter(Boolean);

    // 4 שדות הקטלוג הפתוח — דרך המנוע הגנרי
    const fields = {};
    S16_CODE_FIELDS.forEach(function(cfg) {
      fields[cfg.key] = _s16_buildFieldPayload(cfg, rowValues);
    });

    return {
      row:              row,
      lastRow:          lastRow,
      firstDataRow:     firstDataRow,
      eventDate:        _s16_formatDate(rowValues[S16_COL_EVENT_DATE - 1]),
      docIssuer:        (rowValues[S16_COL_DOC_ISSUER - 1] || "").toString(),
      primaryDiagnosis: (rowValues[S16_COL_PRIMARY_DIAGNOSIS - 1] || "").toString(),
      severityStatus:   (rowValues[S16_COL_SEVERITY_STATUS - 1] || "").toString(),
      recommendations:  (rowValues[S16_COL_RECOMMENDATIONS - 1] || "").toString(),
      recordStatus:     (rowValues[S16_COL_RECORD_STATUS - 1] || "").toString(),
      sourceUrl:        sourceUrl,
      currentSysCode:   currentSysCode || "SYS00",
      bodySystemOptions: bodySystemOptions,
      currentCertainty: currentCertainty,
      certaintyOptions: certaintyOptions,
      certaintySuggestion: certaintySuggestion,
      currentOrganCode: currentOrganCode,
      organOptions:     organOptions,
      organSuggestion:  organSuggestion,
      organState:       _s16_buildOrganStatePayload(rowValues), // [Task #224]
      allergy:          _s16_buildAllergyPayload(rowValues),    // [Task #262]
      secondaryOrgans:  secondaryOrgans,                        // [Task #269]
      finding: {                                                // [Task #240]
        term:  cellText(S16_COL_FINDING_TERM),
        size:  cellText(S16_COL_FINDING_SIZE),
        cause: cellText(S16_COL_FINDING_CAUSE)
      },
      history:          _s16_buildHistoryPayload(rowValues, cellText), // [Task #271 ב1]
      fields:           fields
    };

  } catch (e) {
    Logger.log("[S16] _s16_buildPayload שגיאה: " + e.message);
    return null;
  }
}
function _s16_formatDate(rawValue) {
  if (rawValue instanceof Date) {
    return Utilities.formatDate(rawValue, Session.getScriptTimeZone(), "dd/MM/yyyy");
  }
  return (rawValue || "").toString();
}

// ══════════════════════════════════════════════════════════════════
// טעינת נתוני שורה — נקרא מה-HTML בטעינה
// ══════════════════════════════════════════════════════════════════

function s16_loadRowData() {
  const payload = _s16_getCurrentPayload();
  if (!payload) return { error: true, msg: "❌ לא נמצא payload" };
  return payload;
}

// ══════════════════════════════════════════════════════════════════
// טעינת שורה לפי מספר — ניווט הקודם/הבא בגליון
// ══════════════════════════════════════════════════════════════════

function s16_loadRowByNumber(row) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MEDICAL_STATUS_SHEET_NAME);
    if (!sheet) return { error: true, msg: "❌ גליון לא נמצא: " + MEDICAL_STATUS_SHEET_NAME };

    const payload = _s16_buildPayload(ss, sheet, row);
    if (!payload) return { error: true, msg: "❌ לא ניתן לטעון שורה " + row };

    PropertiesService.getScriptProperties().setProperty(S16_PROP_KEY, JSON.stringify(payload));
    return payload;
  } catch (e) {
    Logger.log("[S16] s16_loadRowByNumber שגיאה: " + e.message);
    return { error: true, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור — אישור (כותב את כל קודי הסיווג + Record_Status="מאומת")
// fieldValues: { eventCode:{code,name}, specialty:{code,name},
//                severity:{code,name}, diagnosis:{code,name} }
// [Task #219] organCode — קוד איבר (עמודה 22), ריק = ללא איבר
// [Task #220] recommendation — טקסט המלצה (עמודה 5); null = לא שונה בחלון
// [Task #224] organStateCode / organSideCode — מצב וצד איבר (עמודות 23/24).
//             undefined/null = השדות לא הוצגו בחלון — העמודות לא נכתבות כלל.
// [Task #262] allergenCode / reaction — חומר גורם ותגובה (עמודות 25/26).
//             undefined/null = השדות לא הוצגו בחלון — העמודות לא נכתבות כלל.
// [Task #269] secondaryOrgans — מערך קודי איבר משניים (עמודה 30).
//             undefined/null = השדה לא הוצג בחלון — העמודה לא נכתבת כלל.
// [Task #240] finding — {term, size, cause} (עמודות 27-29).
//             undefined/null = השדות לא הוצגו בחלון — העמודות לא נכתבות כלל.
// ══════════════════════════════════════════════════════════════════

function s16_approve(row, systemCode, certaintyCode, fieldValues, organCode, recommendation, organStateCode, organSideCode, allergenCode, reaction, secondaryOrgans, finding, history) {
  try {
    if (!systemCode || !S13_BODY_SYSTEMS[systemCode]) {
      return { success: false, msg: "⚠️ קוד מערכת לא תקין: " + systemCode };
    }

    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MEDICAL_STATUS_SHEET_NAME);
    if (!sheet) return { success: false, msg: "❌ גליון לא נמצא: " + MEDICAL_STATUS_SHEET_NAME };

    // [Task #219] קוד איבר חייב להשתייך למערכת שנבחרה, והעמודה חייבת להתקיים
    organCode = (organCode || "").toString().trim();
    if (organCode && organCode.indexOf(systemCode) !== 0) {
      return { success: false, msg: "⚠️ האיבר " + organCode + " לא שייך למערכת " + systemCode };
    }
    if (organCode && sheet.getMaxColumns() < S16_COL_ORGAN_CODE) {
      return { success: false, msg: "⚠️ חסרה עמודה Organ_Code (עמודה 22) בגליון " + MEDICAL_STATUS_SHEET_NAME };
    }

    // [Task #224] מצב וצד איבר — נכתבים רק אם נשלחו מהחלון (השדות הוצגו)
    const writeOrganState = (organStateCode !== undefined && organStateCode !== null) ||
                            (organSideCode  !== undefined && organSideCode  !== null);
    organStateCode = (organStateCode || "").toString().trim();
    organSideCode  = (organSideCode  || "").toString().trim();
    if (writeOrganState && (organStateCode || organSideCode) && sheet.getMaxColumns() < S16_COL_ORGAN_SIDE) {
      return { success: false, msg: "⚠️ חסרות עמודות Organ_State_Code/Organ_Side_Code (עמודות 23-24) בגליון " + MEDICAL_STATUS_SHEET_NAME };
    }

    // [Task #262] חומר גורם ותגובה — נכתבים רק אם נשלחו מהחלון (השדות הוצגו).
    // קוד חומר חייב להיות קוד ATC קיים בבלוק התרופות במיפוי_קודים.
    const writeAllergy = (allergenCode !== undefined && allergenCode !== null) ||
                         (reaction     !== undefined && reaction     !== null);
    allergenCode = (allergenCode || "").toString().trim();
    reaction     = (reaction     || "").toString().trim();
    if (writeAllergy && sheet.getMaxColumns() < S16_COL_REACTION) {
      return { success: false, msg: "⚠️ חסרות עמודות Allergen_Code/Reaction (עמודות 25-26) בגליון " + MEDICAL_STATUS_SHEET_NAME };
    }
    if (writeAllergy && allergenCode &&
        !_s16_readCatalogBlock(S16_ALLERGEN_MAP_FIRST_COL).options.some(function(o) { return o.code === allergenCode; })) {
      return { success: false, msg: "⚠️ קוד החומר " + allergenCode + " לא נמצא בבלוק התרופות במיפוי_קודים" };
    }

    // [Task #269] איברים משניים — נכתבים רק אם נשלחו מהחלון. כל קוד חייב להיות
    // בבלוק איברים A-D; האיבר הראשי וכפילויות מוסרים; נשמרים מופרדים בפסיק.
    const writeSecondary = (secondaryOrgans !== undefined && secondaryOrgans !== null);
    let secondaryText = "";
    if (writeSecondary) {
      if (sheet.getMaxColumns() < S16_COL_SECONDARY_ORGANS) {
        return { success: false, msg: "⚠️ חסרה עמודה Secondary_Organs (עמודה 30) בגליון " + MEDICAL_STATUS_SHEET_NAME };
      }
      const organCodes = {};
      _s16_readCatalogBlock(S16_ORGAN_MAP_FIRST_COL).options.forEach(function(o) { organCodes[o.code] = true; });
      const clean = [];
      for (let i = 0; i < secondaryOrgans.length; i++) {
        const code = (secondaryOrgans[i] || "").toString().trim();
        if (!code || code === organCode || clean.indexOf(code) !== -1) continue;
        if (!organCodes[code]) return { success: false, msg: "⚠️ קוד האיבר המשני " + code + " לא נמצא בבלוק האיברים במיפוי_קודים" };
        clean.push(code);
      }
      secondaryText = clean.join(", ");
    }

    // [Task #240] מונח, גודל וגורם הממצא — נכתבים רק אם נשלחו מהחלון
    const writeFinding = (finding !== undefined && finding !== null);
    if (writeFinding && sheet.getMaxColumns() < S16_COL_FINDING_CAUSE) {
      return { success: false, msg: "⚠️ חסרות עמודות Finding_Term/Finding_Size/Finding_Cause (עמודות 27-29) בגליון " + MEDICAL_STATUS_SHEET_NAME };
    }

    // [Task #271 ב1] סטטוס הפריט וקרבה (עמודות 31-32) — נכתבים רק אם נשלחו מהחלון.
    // ערך שאינו ריק חייב להיות מהרשימה הסגורה (S13_ITEM_STATUSES / S13_FAMILY_RELATIONS).
    let writeHistory = (history !== undefined && history !== null);
    let itemStatus = "", relation = "";
    if (writeHistory) {
      if (sheet.getMaxColumns() < S16_COL_FAMILY_RELATION) {
        return { success: false, msg: "⚠️ חסרות עמודות Item_Status/Family_Relation (עמודות 31-32) בגליון " + MEDICAL_STATUS_SHEET_NAME };
      }
      itemStatus = (history.itemStatus || "").toString().trim();
      relation   = (history.relation   || "").toString().trim();
      if (itemStatus && S13_ITEM_STATUSES.indexOf(itemStatus) === -1) {
        return { success: false, msg: "⚠️ סטטוס לא תקין: " + itemStatus };
      }
      if (relation && S13_FAMILY_RELATIONS.indexOf(relation) === -1) {
        return { success: false, msg: "⚠️ קרבה לא תקינה: " + relation };
      }
    }

    // [Task #271 ב1] סטטוס וקרבה נקבעים לפי קוד האירוע שאושר בפועל:
    // קוד שאינו A9 — שתי העמודות מתרוקנות (גם אם האזור לא נשלח מהחלון);
    // קרבה — רק בשורת A9A (היסטוריה משפחתית).
    // [Task #282] הסטטוס נשמר גם בשורת אבחנה A8 (מצב קליני); קוד שאינו A9 ואינו A8 — מתרוקן.
    const approvedEventCode = ((fieldValues && fieldValues.eventCode && fieldValues.eventCode.code) || "").toString().trim();
    const keepsStatus = approvedEventCode.indexOf(S16_HISTORY_EVENT_CODE_PREFIX) === 0 ||
                        approvedEventCode.indexOf(S16_DIAGNOSIS_EVENT_CODE_PREFIX) === 0;
    if (!keepsStatus) {
      if (sheet.getMaxColumns() >= S16_COL_FAMILY_RELATION) writeHistory = true;
      itemStatus = "";
      relation   = "";
    } else if (approvedEventCode !== S16_FAMILY_EVENT_CODE) {
      relation = "";
    }

    sheet.getRange(row, S16_COL_MEDICAL_SYSTEM).setValue(systemCode);
    // [Task #220 שלב ב] שם המערכת (עמודה 10) מתעדכן לפי הקוד שנבחר — במקום הטקסט החופשי מ-S09
    sheet.getRange(row, S16_COL_MEDICAL_SYSTEM_NAME).setValue(S13_BODY_SYSTEMS[systemCode].nameHe);
    sheet.getRange(row, S16_COL_DIAGNOSIS_CERTAINTY).setValue(certaintyCode || "");

    S16_CODE_FIELDS.forEach(function(cfg) {
      const val = (fieldValues && fieldValues[cfg.key]) || {};
      sheet.getRange(row, cfg.journalCodeCol).setValue(val.code || "");
      sheet.getRange(row, cfg.journalNameCol).setValue(val.name || "");
    });

    if (sheet.getMaxColumns() >= S16_COL_ORGAN_CODE) {
      sheet.getRange(row, S16_COL_ORGAN_CODE).setValue(organCode);
    }

    // [Task #224] מצב וצד איבר (עמודות 23-24)
    if (writeOrganState && sheet.getMaxColumns() >= S16_COL_ORGAN_SIDE) {
      sheet.getRange(row, S16_COL_ORGAN_STATE).setValue(organStateCode);
      sheet.getRange(row, S16_COL_ORGAN_SIDE).setValue(organSideCode);
    }

    // [Task #262] חומר גורם ותגובה (עמודות 25-26)
    if (writeAllergy) {
      sheet.getRange(row, S16_COL_ALLERGEN).setValue(allergenCode);
      sheet.getRange(row, S16_COL_REACTION).setValue(reaction);
    }

    // [Task #240] מונח, גודל וגורם הממצא (עמודות 27-29)
    if (writeFinding) {
      sheet.getRange(row, S16_COL_FINDING_TERM).setValue((finding.term  || "").toString().trim());
      sheet.getRange(row, S16_COL_FINDING_SIZE).setValue((finding.size  || "").toString().trim());
      sheet.getRange(row, S16_COL_FINDING_CAUSE).setValue((finding.cause || "").toString().trim());
    }

    // [Task #269] איברים משניים (עמודה 30)
    if (writeSecondary) {
      sheet.getRange(row, S16_COL_SECONDARY_ORGANS).setValue(secondaryText);
    }

    // [Task #271 ב1] סטטוס הפריט וקרבה (עמודות 31-32)
    if (writeHistory) {
      sheet.getRange(row, S16_COL_ITEM_STATUS).setValue(itemStatus);
      sheet.getRange(row, S16_COL_FAMILY_RELATION).setValue(relation);
    }

    // [Task #220] המלצה — נכתבת רק אם נשלחה (לא null) ושונה מהערך בתא
    let recoUpdated = false;
    if (recommendation !== null && recommendation !== undefined) {
      const recoCell = sheet.getRange(row, S16_COL_RECOMMENDATIONS);
      const newReco  = recommendation.toString().trim();
      if (newReco !== (recoCell.getValue() || "").toString().trim()) {
        recoCell.setValue(newReco);
        recoUpdated = true;
      }
    }

    sheet.getRange(row, S16_COL_RECORD_STATUS).setValue("מאומת");

    Logger.log("[S16] אישור שורה " + row + " — SYS:" + systemCode + " | ORGAN:" + organCode +
      (writeOrganState ? " | STATE:" + organStateCode + " | SIDE:" + organSideCode : "") +
      (writeAllergy ? " | ALLERGEN:" + allergenCode + " | REACTION:" + reaction : "") +
      (writeSecondary ? " | SECONDARY:" + secondaryText : "") +
      (writeFinding ? " | FINDING:" + (finding.term || "") + "/" + (finding.size || "") + "/" + (finding.cause || "") : "") +
      (writeHistory ? " | HISTORY:" + itemStatus + "/" + relation : "") +
      " | CERT:" + certaintyCode + (recoUpdated ? " | המלצה עודכנה" : ""));
    return { success: true, msg: "✅ השורה אושרה" };

  } catch (e) {
    Logger.log("[S16] s16_approve שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// [Task #269] כפתור "הצע" — איברי ייחוס (משניים) לשורה, דרך Gemini
// (_s15_callGemini, S15_EnrichCatalog.gs — אותה פונקציה וטיפול שגיאות).
// נקרא רק בלחיצה (לא בכל טעינה). מחזיר הצעה בלבד — לא כותב לגליון.
// primaryOrgan — האיבר הראשי שנבחר כרגע בחלון (עשוי להיות שונה מהשמור).
// הקודים מאומתים מול בלוק איברים A-D; האיבר הראשי וכפילויות מוסרים.
// ══════════════════════════════════════════════════════════════════

function s16_suggestSecondaryOrgans(row, primaryOrgan) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(MEDICAL_STATUS_SHEET_NAME);
    if (!sheet) return { success: false, msg: "❌ גליון לא נמצא: " + MEDICAL_STATUS_SHEET_NAME };

    const readWidth = Math.min(S16_COL_SECONDARY_ORGANS, sheet.getMaxColumns());
    const rowValues = sheet.getRange(row, 1, 1, readWidth).getValues()[0];
    const cell = function(col) { return col <= readWidth ? (rowValues[col - 1] || "").toString().trim() : ""; };

    primaryOrgan = (primaryOrgan || "").toString().trim();
    const organBlock = _s16_readCatalogBlock(S16_ORGAN_MAP_FIRST_COL);
    const nameOf = {};
    organBlock.options.forEach(function(o) { nameOf[o.code] = o.name; });

    const prompt =
      "אתה מסייע לרופא לקטלג שורה אחת ביומן מצב רפואי.\n" +
      "האיבר הראשי (איבר המטרה) של השורה: " + (primaryOrgan ? primaryOrgan + " — " + (nameOf[primaryOrgan] || "") : "לא נבחר") + "\n" +
      "מצא איברי ייחוס (משניים): איברים או מערכות גוף נוספים שהשורה נוגעת בהם ישירות — " +
      "למשל פיזור או מעורבות של איבר נוסף, איבר שנפגע כתופעת לוואי, איבר שהבדיקה מעידה עליו מלבד המטרה, " +
      "או איבר שההמלצה מפנה אליו. אל תכלול את האיבר הראשי. אל תנחש — אם אין איבר כזה בטקסט, החזר רשימה ריקה. " +
      "השתמש רק בקודים מהרשימה למטה, עד " + S16_SECONDARY_MAX_SUGGEST + " קודים.\n\n" +
      "השורה:\n" +
      "סוג אירוע: " + cell(S16_COL_EVENT_TYPE) + "\n" +
      "אבחנה עיקרית: " + cell(S16_COL_PRIMARY_DIAGNOSIS) + "\n" +
      "חומרה: " + cell(S16_COL_SEVERITY_STATUS) + "\n" +
      "המלצה: " + cell(S16_COL_RECOMMENDATIONS) + "\n" +
      "מונח הממצא: " + cell(S16_COL_FINDING_TERM) + "\n" +
      "גורם הממצא: " + cell(S16_COL_FINDING_CAUSE) + "\n\n" +
      "רשימת הקודים (קוד — שם):\n" +
      organBlock.options.map(function(o) { return o.code + " — " + o.name; }).join("\n") + "\n\n" +
      'החזר JSON בלבד, ללא טקסט נוסף, בפורמט: {"organs":[{"code":"","reason":""}]} — reason בעברית, עד 8 מילים.';

    const result = _s15_callGemini(prompt);
    if (!result) return { success: false, msg: "❌ Gemini לא החזיר תשובה תקינה — ראה יומן הביצוע" };

    const seen = {};
    const suggestions = [];
    (result.organs || []).forEach(function(item) {
      const code = ((item && item.code) || "").toString().trim().toUpperCase();
      if (!code || !nameOf.hasOwnProperty(code) || code === primaryOrgan || seen[code]) return;
      if (suggestions.length >= S16_SECONDARY_MAX_SUGGEST) return;
      seen[code] = true;
      suggestions.push({ code: code, name: nameOf[code], reason: ((item && item.reason) || "").toString().trim() });
    });

    Logger.log("[S16] הצעת איברים משניים לשורה " + row + " — " +
      (suggestions.map(function(s) { return s.code; }).join(", ") || "אין"));
    return {
      success:     true,
      suggestions: suggestions,
      msg:         suggestions.length ? "🤖 הוצעו " + suggestions.length + " איברים — לבדוק לפני אישור" : "🤖 לא נמצאו איברי ייחוס בטקסט השורה"
    };

  } catch (e) {
    Logger.log("[S16] s16_suggestSecondaryOrgans שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// כפתור נפרד לכל שדה — עדכון/הוספת קוד למיפוי_קודים, ללא קשר לאישור השורה
// ══════════════════════════════════════════════════════════════════

function s16_saveCatalogCode(fieldKey, rawText, code, name) {
  try {
    // [Task #220 שלב ב] וודאות אבחנה — בלוק Y-AC, אינו חלק מ-S16_CODE_FIELDS (אין לו עמודה גולמית בשורה)
    const fieldCfg = (fieldKey === "certainty")
      ? { key: "certainty", label: "וודאות אבחנה", mapFirstCol: S16_CERTAINTY_MAP_FIRST_COL }
      : S16_CODE_FIELDS.filter(function(c) { return c.key === fieldKey; })[0];
    if (!fieldCfg) return { success: false, msg: "❌ שדה קוד לא מוכר: " + fieldKey };
    if (!code) return { success: false, msg: "❌ חסר קוד לשמירה" };

    return _s16_saveCatalogCode(fieldCfg, rawText, code, name);
  } catch (e) {
    Logger.log("[S16] s16_saveCatalogCode שגיאה: " + e.message);
    return { success: false, msg: "❌ שגיאה: " + e.message };
  }
}

function _s16_saveCatalogCode(fieldCfg, rawText, code, name) {
  try {
    const block = _s16_readCatalogBlock(fieldCfg.mapFirstCol);
    if (!block.sheet) return { success: false, msg: "❌ גליון '" + CODE_MAP_SHEET_NAME + "' לא נמצא" };

    let existingRow = null;
    if (rawText) {
      const match = block.options.filter(function(o) { return o.raw && o.raw === rawText; })[0];
      if (match) existingRow = match.row;
    }

    if (existingRow) {
      block.sheet.getRange(existingRow, fieldCfg.mapFirstCol, 1, 2).setValues([[code, name || ""]]);
      Logger.log("[S16] " + fieldCfg.label + " עודכן במיפוי_קודים — " + code + " | " + rawText);
      return { success: true, updated: true };
    }

    const newRow = block.lastBlockRow + 1;
    block.sheet.getRange(newRow, fieldCfg.mapFirstCol, 1, 5).setValues([[code, name || "", "", rawText || "", ""]]);
    Logger.log("[S16] " + fieldCfg.label + " חדש נוסף למיפוי_קודים — " + code + " | " + rawText);
    return { success: true, updated: false };

  } catch (e) {
    Logger.log("[S16] _s16_saveCatalogCode שגיאה (" + fieldCfg.label + "): " + e.message);
    return { success: false, msg: "❌ שגיאה בשמירת " + fieldCfg.label + ": " + e.message };
  }
}

// ══════════════════════════════════════════════════════════════════
// פונקציית עזר — שליפת payload נוכחי
// ══════════════════════════════════════════════════════════════════

function _s16_getCurrentPayload() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(S16_PROP_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    Logger.log("[S16] _s16_getCurrentPayload שגיאה: " + e.message);
    return null;
  }
}