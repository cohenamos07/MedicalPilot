<!DOCTYPE html>
<!--
  MedicalPilot — App_Infographic.html
  @version     1.12.0 | @updated 13/12/2026 20:20 | @service S17
  @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/App_Infographic.html
  @description דף התצוגה של יישום האינפוגרפיקה לרופא (Task #260). מקבל את כל הנתונים מ-S17 כ-JSON ובונה
               את התצוגה מהקודים בלבד — לא מוצג טקסט חופשי מהגליון. שבע לשוניות:
               אירוע — מסמך אחד במסך: אייקון, קיצור בינלאומי לפי קוד האירוע, תאריך, קישור למקור ותווית
                 follow-up; ממצאים ממוספרים לצד דמות גוף גבר עם סמנים לפי איבר וצד; פס "מערכתי"; צבע לפי
                 חומרה, מעוין = s/p, שקוף = חלף; אזור "היסטוריה ורקע" (A9); ניווט בין מסמכים.
               היסטוריה — כל הרשומות על הדמות מקובצות לפי מיקום, סינון לפי מערכת גוף או התמחות, ציר זמן
                 ופס מחלות רקע; שכבת "מעבדה חריגה" עם קו לאיבר ייחוס; אזור "מה היה".
               בדיקות — מסמכי דימות, תפקוד, אנדוסקופיה ופתולוגיה לפי קבוצה וסוג.
               מעבדה — אריח לכל פאנל, קו מגמה על רקע הטווח התקין, סימון H/L, גרף מפורט, דמות גוף נפתחת.
                 השם הקצר והטווח למדדים מגיעים מ-S17 (בלוק טווחי_ייחוס במיפוי_קודים).
               מצב נוכחי — רק מה שפעיל עכשיו, במסך אחד: פס התראות, בעיות, תרופות, הנחיות, מצב ברגע זה;
                 אזורי "לא תועד" לפי תקן IPS.
               גנטיקה — אריח לכל פאנל, שורה לכל תכונה, פס נטייה ו-ACMG.
               מדריך — 7 חלקים, מתג עברית / English.
               פס פרופיל מטופל (מין וגיל) בכל הלשוניות; ✓ = אומת מול המסמך. קובץ לנמען — פתיחה בהיסטוריה
               לפי ההתמחות, בלי קישורי מקור, פס "חדש כאן? ← מדריך". מסך צר מ-600 פיקסלים — התאמה לטלפון
               (CSS בלבד). טקסט שאינו מונח מקצועי — בעברית; מונחים וקיצורים מקצועיים — באנגלית.
               פס עליון: "→ חזרה" (מחסנית צילומי מצב — צעד אחד אחורה) ו"📅 טווח" (חלון זמן להיסטוריה, מעבדה
               ובדיקות: שנה / 3 / 5 / הכול, מעלית שנים עם צפיפות, ידיות, שדות חודש ושנה). רשומה בלי תאריך — בכל
               טווח, בסימון סגול. קו מגמה לפי ציר זמן אמיתי; תג "ישן" לתוצאה אחרונה מעל 12 חודשים.
  @impacts     תצוגה בלבד — אינו כותב לשום גליון. מקבל dataJson מ-s17_renderPage (S17_InfographicApp.gs):
               records (כולל secondary, itemStatus, relation), docs, icons, hostMode (web/dialog), requested
               (found/lab/gen/missing), requestedKey, specialties, specialtyFilter, lab (tests עם organ,
               secondary, linkFrom, fullName), now (כולל docCount), gen, profile, openSpecialty, recipientMode,
               builtAt. כולל את App_BodyModels.html דרך s17_include. מוצג גם דרך הקישור החי (S18_LinkViewer).
  @callers     S17_InfographicApp.gs (s17_renderPage, template.evaluate)
  @functions   eventAbbr | dotDate | esc | iconImg | iconBox | sideChip | chipsFor | labelFor | itemRow |
               positionsFor | bodySvg | render | buildSelect | go | sevColor | sevRank | layoutPoint | pctPos |
               legendHtml | renderEvent | matchesFilter | filteredIndexes | filterButtonsHtml | buildGroups |
               groupMarkHtml | recListHtml | timelineHtml | renderHistory | openRecord | setMode | panelAbbr |
               lastPoint | isAbnormal | fmtNum | trendSvg | hasFile | renderLab | todayTs | medZone | doseText |
               medRowHtml | insRowHtml | renderNow | genPanelName | genHasFile | tendBarHtml | genRowHtml |
               renderGen | testDocs | renderTests | renderProfile | organPoint | organLabel | labMatchesFilter |
               labLayerTests | labGroups | labMarkHtml | linkOverlaySvg | secondaryHtml | labRefs | labSelHtml |
               isHxRec | IPS_HX_DOMAINS | hxItemHtml | hxTileHtml | RESOLVED_STATUS | isResolved | statusChip |
               PROB_ZONES | probRowHtml | probHtml | vmark | insIconHtml | notDocText | btileHtml | isActiveHx |
               isPastHx | bindTileToggles | histSummaryHtml | vitalsTileHtml | procTileHtml | probGroups |
               bodyMark | GUIDE | renderGuide | hideGuideBar |
               navSnap | navKey | navTrack | navBack | hasVal | rangeActive | isUndated | inRange | undatedChip |
               labTestsView | rangeYears | fmtMonth | rangeLabel | updateRangeBtn | rangeLastMonth | rangeDraftValid |
               rangeSet | rangeQuick | rangeApply | rangeSetYear | rangeOpen | rangeClose | rangeIsOpen |
               rangeYearsHtml | rangeOptsHtml | rangeSyncFields | rangeRedrawYears | rangeDrawPop | rangeExempt |
               isOldPoint | oldChip
  @changes     [v1.12.0] Task #295 — ניווט אחורה, חלון זמן, קו מגמה לפי זמן, "ישן" ו"ללא תאריך", מדריך
-->
<html dir="rtl" lang="he">
<head>
<base target="_top">
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #f4f6f8; color: #1f2a30;
         font-family: "Segoe UI", Arial, "Noto Sans Hebrew", sans-serif; font-size: 15px; }
  .app { max-width: 1240px; margin: 0 auto; padding: 8px 14px; }

  /* ── ניווט ── */
  .nav { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
  .nav button { border: 1px solid #c9d3d8; background: #fff; border-radius: 8px; padding: 7px 14px;
                font-size: 15px; cursor: pointer; }
  .nav button:disabled { opacity: .4; cursor: default; }
  .nav select { flex: 1; min-width: 150px; padding: 7px 8px; border: 1px solid #c9d3d8;
                border-radius: 8px; font-size: 14px; background: #fff; }
  .nav .count { color: #5b6b73; font-size: 13px; min-width: 52px; text-align: center; }
  .nav .exit { background: #1f2a30; color: #fff; border-color: #1f2a30; margin-inline-start: auto; }
  .nav #btnBack { margin-inline-end: 24px; }   /* [Task #295] מרווח קבוע מכפתור היציאה — גם כשרשימת המסמכים תופסת את הרוחב */
  /* [Task #295 שלב 2] חלון זמן — כפתור, חלון, מעלית שנים; "ללא תאריך" בסגול */
  .nav #btnRange.on { background: #e3f0fb; border-color: #1565c0; color: #0d47a1; font-weight: 700; }
  .rpop { position: absolute; z-index: 50; width: 350px; background: #fff; border: 1px solid #c9d3d8; border-radius: 10px;
          box-shadow: 0 6px 24px rgba(0,0,0,.18); padding: 10px 12px; font-size: 14px; direction: rtl; }
  .rpop .rhead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .rpop .x { cursor: pointer; color: #5b6b73; padding: 0 4px; }
  .rpop button { border: 1px solid #c9d3d8; background: #fff; border-radius: 8px; padding: 5px 10px; font-size: 14px; cursor: pointer; }
  .rpop button:disabled { opacity: .4; cursor: default; }
  .rpop .rquick { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
  .rpop .rhint, .rpop .rnote { color: #78909c; font-size: 12px; margin: 4px 0; }
  .rpop .ryears { max-height: 45vh; overflow-y: auto; border: 1px solid #e3e9ec; border-radius: 8px; user-select: none; }
  .rpop .ryr { display: grid; grid-template-columns: 46px 1fr 30px 92px; align-items: center; gap: 6px;
               padding: 3px 6px; cursor: pointer; border-bottom: 1px solid #f1f4f5; }
  .rpop .ryr.in { background: #e3f0fb; }
  .rpop .ryr .yl { font-weight: 700; color: #36464e; }
  .rpop .ryr .yb { height: 8px; background: #eef2f4; border-radius: 4px; overflow: hidden; direction: ltr; }
  .rpop .ryr .yb i { display: block; height: 100%; background: #90a4ae; }
  .rpop .ryr .yn { color: #78909c; font-size: 12px; text-align: center; }
  .rpop .ryr .yh { display: flex; gap: 4px; justify-content: flex-end; }
  .rpop .rh { background: #1565c0; color: #fff; border-radius: 6px; padding: 1px 6px; font-size: 12px; cursor: grab; touch-action: none; }
  .rpop .rfields { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; margin-top: 8px; }
  .rpop .rfields select { padding: 3px 4px; border: 1px solid #c9d3d8; border-radius: 6px; font-size: 14px; }
  .rpop .rwarn { color: #d32f2f; font-size: 13px; margin-top: 4px; }
  .rpop .ract { display: flex; gap: 8px; margin-top: 8px; }
  .rpop #rApply { background: #1565c0; color: #fff; border-color: #1565c0; }
  .chip.undated { background: #f3e5f5; border-color: #7b1fa2; color: #6a1b9a; font-size: 12px; }
  .gmark.undated .ic { outline: 2px dashed #7b1fa2; outline-offset: 2px; }
  .notice { background: #fff9db; border: 1px solid #f2c400; border-radius: 8px; padding: 6px 12px;
            margin-bottom: 8px; font-size: 14px; color: #5b4a00; }

  /* ── כרטיס ── */
  .card { background: #fff; border-radius: 14px; box-shadow: 0 1px 4px rgba(0,0,0,.08); padding: 12px 18px; }
  .head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 6px; }
  .head .evicon { width: 40px; height: 40px; object-fit: contain; }
  .head .title { font-size: 21px; font-weight: 700; }
  .head .spacer { flex: 1; }
  .chip { display: inline-flex; align-items: center; gap: 4px; border: 1px solid #c9d3d8;
          border-radius: 6px; padding: 1px 7px; font-size: 13px; color: #36464e; background: #fff;
          white-space: nowrap; direction: ltr; }
  .chip.side { background: #1565c0; color: #fff; border-color: #1565c0; font-weight: 700; }
  .followup { display: inline-flex; align-items: center; gap: 8px; border: 1px solid #c9d3d8;
              border-radius: 8px; padding: 6px 12px; color: #36464e; }
  .followup img { width: 28px; height: 28px; }
  .srclink { font-size: 13px; color: #00828e; text-decoration: none; }

  .main { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; align-items: start; }
  @media (max-width: 900px) { .main { grid-template-columns: 1fr; } .main .list { max-height: none; } }

  /* ── רשימת ממצאים ── */
  .list { display: flex; flex-direction: column; max-height: calc(100vh - 250px); overflow-y: auto; }
  .item { display: flex; align-items: center; gap: 10px; padding: 8px 2px; border-bottom: 1px solid #eef1f3;
          direction: ltr; }
  .num { flex: 0 0 24px; height: 24px; border-radius: 50%; background: #1f2a30; color: #fff;
         font-size: 12px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
  .label { font-weight: 700; font-size: 16px; }
  .label.muted { font-weight: 400; color: #8a979d; font-size: 14px; direction: rtl; }
  .chips { display: inline-flex; gap: 5px; flex-wrap: wrap; margin-left: 6px; }
  .txt { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }

  /* ── מסגרת אייקון לפי חומרה ── */
  .ic { flex: 0 0 48px; width: 48px; height: 48px; border: 4px solid #9aa6ab; border-radius: 6px;
        background: #f1f3f4; display: flex; align-items: center; justify-content: center; position: relative; }
  .ic img { width: 36px; height: 36px; object-fit: contain; }
  .ic .code { font-size: 10px; font-weight: 700; color: #36464e; }
  .ic.sev-normal   { border-color: #2e9d4a; background: #e9f6ec; border-radius: 50%; }
  .ic.sev-mild     { border-color: #f2c500; background: #fff8d6; }
  .ic.sev-moderate { border-color: #ea6a00; background: #ffe6d1; }
  .ic.sev-severe   { border-color: #d32f2f; background: #fde4e4; }
  .ic.sev-unknown  { border-color: #9aa6ab; background: #f1f3f4; }
  /* [Task #260 סבב 2] פריט שאומת מול המסמך המקורי — ✓ ירוק קטן בפינת האייקון; פריט שלא אומת — בלי סימן */
  .ic .vbadge { position: absolute; bottom: -6px; left: -6px; width: 15px; height: 15px; border-radius: 50%;
                background: #2e9d4a; color: #fff; border: 2px solid #fff; font-size: 9px; font-weight: 700;
                line-height: 11px; text-align: center; }
  .ic.sp { border-radius: 4px; transform: rotate(45deg) scale(.82); }
  .ic.sp img, .ic.sp .code { transform: rotate(-45deg); }
  .ic.removed img { opacity: .45; }

  /* ── דמות הגוף ── */
  .bodywrap { position: relative; }
  /* גובה הדמות מותאם לגובה החלון — כל המסך נכנס בלי גלילה */
  .bodybox { position: relative; height: calc(100vh - 250px); min-height: 380px;
             aspect-ratio: 650 / 930; max-width: 100%; margin: 0 auto; }
  .bodybox svg { display: block; width: 100%; height: 100%; }
  .bodybox svg path { fill: #e9edf2; stroke: #c3ccd6; stroke-width: 2; }
  .sidelbl { position: absolute; top: 4px; font-size: 22px; font-weight: 700; color: #5b6b73; }
  /* גודל הסמן יחסי לרוחב הדמות (8.4% = 55 יחידות דמות) — לא מתנגש בגובה חלון קטן */
  .marker { position: absolute; transform: translate(-50%, -50%); width: 8.4%; }
  .marker .ic { flex: none; width: 100%; height: auto; aspect-ratio: 1 / 1; border-width: 2px; }
  .marker .ic img { width: 72%; height: 72%; }
  .marker .ic .code { font-size: 8px; }
  .marker .num { position: absolute; top: -8px; right: -8px; width: 17px; height: 17px; font-size: 10px; }

  .systemic { border: 2px dashed #9aa6ab; border-radius: 10px; padding: 8px 12px; margin-top: 10px; direction: ltr; }
  .systemic .ttl { font-size: 13px; color: #5b6b73; font-weight: 700; margin-bottom: 4px; }
  .systemic .item { border-bottom: none; }

  /* ── מקרא ── */
  .legend { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; border-top: 1px solid #eef1f3;
            margin-top: 6px; padding-top: 6px; direction: ltr; font-size: 14px; color: #36464e; }
  .legend .sw { display: inline-block; width: 16px; height: 16px; border: 3px solid; border-radius: 3px;
                vertical-align: middle; margin-right: 5px; }
  .legend .sw.circle { border-radius: 50%; }
  .legend .sw.diamond { transform: rotate(45deg) scale(.8); border-color: #9aa6ab; }

  /* ── [שלב 2] לשוניות אירוע / היסטוריה ── */
  .tabs { display: inline-flex; border: 1px solid #c9d3d8; border-radius: 8px; overflow: hidden; }
  .tabs button { border: none !important; border-radius: 0 !important; background: #fff; }
  .tabs button.active { background: #00828e; color: #fff; font-weight: 700; }
  /* [Task #295 שלב 3] שורת המסמכים (לשונית אירוע) — שורה שנייה ברוחב מלא, כדי שכל הכפתורים יישארו בשורה הראשונה */
  .docnav { display: flex; align-items: center; gap: 8px; order: 10; flex-basis: 100%; }
  .chip.old { background: #eceff1; border-color: #90a4ae; color: #546e7a; font-size: 11px; padding: 0 5px; }
  .docnav.hidden { display: none; }
  .backlink { font-size: 13px; color: #00828e; cursor: pointer; text-decoration: underline; }

  /* ── [Task #271] פס פרופיל מטופל — מין וגיל ── */
  .profile { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #1565c0;
             border-radius: 8px; padding: 4px 10px; background: #fff; color: #1565c0;
             font-weight: 700; direction: ltr; cursor: default; }
  .profile .sex  { font-size: 20px; line-height: 1; }
  .profile .age  { font-size: 17px; }
  .profile .warn { color: #ea6a00; font-size: 16px; }
  .profile .demo { font-size: 11px; font-weight: 400; color: #8a979d; border: 1px dashed #8a979d;
                   border-radius: 4px; padding: 0 4px; direction: rtl; }
  .profile.isdemo { border-style: dashed; }
  .profile.nodata { border-color: #b0bec5; color: #90a4ae; background: #eceff1; }

  /* ── [שלב 2] היסטוריה: סינון, סמנים מקובצים, רשימה, ציר זמן ── */
  .ftype { display: flex; gap: 14px; font-size: 14px; margin-bottom: 6px; }
  .fbtns { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .fbtn { border: 1px solid #c9d3d8; border-radius: 14px; padding: 3px 10px; font-size: 13px; cursor: pointer;
          background: #fff; }
  .fbtn.active { background: #00828e; color: #fff; border-color: #00828e; }
  .hbody { height: calc(100vh - 330px); min-height: 330px; }
  .hlist { max-height: calc(100vh - 330px); }
  .gmark { cursor: pointer; }
  .gmark.sel .ic { box-shadow: 0 0 0 3px #1f2a30; }
  .gmark .cnt { position: absolute; top: -8px; right: -8px; min-width: 17px; height: 17px; border-radius: 9px;
                background: #1f2a30; color: #fff; font-size: 10px; font-weight: 700; display: flex;
                align-items: center; justify-content: center; padding: 0 3px; }
  .gmark .warn { position: absolute; bottom: -7px; left: -7px; width: 15px; height: 15px; border-radius: 50%;
                 background: #ea6a00; color: #fff; font-size: 11px; font-weight: 700; display: flex;
                 align-items: center; justify-content: center; }
  .srow { display: flex; flex-wrap: wrap; gap: 14px; padding: 6px 4px; }
  .srow .gmark { position: relative; transform: none; width: 44px; }
  .srow .gmark .ic { width: 44px; height: 44px; border-width: 3px; }
  .srow .gmark .ic img { width: 30px; height: 30px; }
  /* [Task #269] סמן מעבדה חריגה, קישור מטרה ↔ ייחוס, מתג השכבה */
  .lab { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px;
         border-radius: 50%; color: #fff; font-size: 12px; font-weight: 700; border: 2px solid #fff;
         box-shadow: 0 0 0 1px #90a4ae; flex: none; }
  .lmark { cursor: pointer; display: flex; justify-content: center; }
  .marker.lmark .lab { width: 62%; height: auto; aspect-ratio: 1 / 1; font-size: 11px; }
  .lmark.dim .lab { opacity: .5; }
  .lmark.sel .lab { box-shadow: 0 0 0 3px #1f2a30; }
  .srow .lmark { position: relative; transform: none; width: 44px; }
  .srow .lmark .lab { width: 30px; height: 30px; }
  .bodybox svg.linksvg { position: absolute; top: 0; left: 0; pointer-events: none; }
  .linksvg line { stroke: #1565c0; stroke-width: 3; stroke-dasharray: 10 7; }
  .linksvg circle { fill: none; stroke: #1565c0; stroke-width: 3; }
  .labtoggle { display: block; font-size: 13px; margin: 2px 0 6px; cursor: pointer; }
  .refs { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 13px; margin-top: 6px; direction: ltr; }
  .refs .ttl { font-weight: 700; color: #5b6b73; }
  .refs .ref { border: 1px dashed #1565c0; color: #1565c0; border-radius: 10px; padding: 1px 8px; }
  .refs .ref.nopos { border-color: #9aa6ab; color: #5b6b73; }
  .legend .lab { width: 18px; height: 18px; font-size: 10px; margin-right: 5px; vertical-align: middle; }
  .legend .lnk { display: inline-block; width: 26px; border-top: 3px dashed #1565c0; vertical-align: middle; margin-right: 5px; }
  .recs { border-top: 1px solid #eef1f3; margin-top: 8px; padding-top: 6px; }
  .recs .ttl { font-size: 13px; color: #5b6b73; font-weight: 700; margin-bottom: 4px; }
  .rec { display: flex; align-items: center; gap: 8px; padding: 5px 4px; cursor: pointer; direction: ltr;
         border-radius: 6px; font-size: 14px; }
  .rec:hover { background: #f1f5f6; }
  .rec .dot { width: 11px; height: 11px; border-radius: 50%; flex: none; }
  .rec .ri { width: 22px; height: 22px; flex: none; display: flex; align-items: center; justify-content: center; }
  .rec .ri img { width: 22px; height: 22px; object-fit: contain; }
  .rec .d { color: #5b6b73; min-width: 78px; }
  .rec .a { font-weight: 700; min-width: 54px; }
  /* [Task #282] אבחנה שחלפה — סמן, אייקון ושורה שקופים למחצה */
  .ic.resolved { opacity: .4; }
  .item.resolved, .rec.resolved { opacity: .5; }
  .timeline { border-top: 1px solid #eef1f3; margin-top: 6px; padding-top: 4px; }
  .timeline svg { display: block; width: 100%; height: auto; }
  .timeline circle, .timeline .lane { cursor: pointer; }
  .empty { color: #8a979d; font-size: 14px; padding: 20px 0; text-align: center; }

  /* ── [שלב 3] מעבדה: כרטיס לפאנל, שורה לבדיקה עם קו מגמה ── */
  .labbar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; }
  .labbar label { font-size: 14px; margin-right: 10px; }
  /* [3ב] שורת אריחי פאנלים — תמונת מצב של כל הפאנלים במבט אחד */
  .tiles { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; direction: ltr; }
  .tile { display: flex; align-items: center; gap: 6px; border: 1px solid #c9d3d8; border-radius: 10px;
          padding: 5px 10px; cursor: pointer; background: #fff; font-size: 14px; }
  .tile img { width: 22px; height: 22px; object-fit: contain; }
  .tile b { font-size: 14px; }
  .tile .n { color: #78909c; font-size: 12px; }
  .tile .abn { background: #d32f2f; color: #fff; border-radius: 9px; padding: 0 6px; font-size: 12px; font-weight: 700; }
  .tile.active { border-color: #00828e; box-shadow: 0 0 0 2px #00828e; }
  .tile.hl { background: #fff8d6; }
  /* [3ב] בדיקות הפאנל הפתוח — עמודות לכל רוחב המסך, בלי שטח מת */
  .tgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); column-gap: 18px;
           align-content: start; max-height: calc(100vh - 290px); overflow-y: auto; direction: ltr; }
  .trow.hl { background: #fff8d6; }
  .tdetail { grid-column: 1 / -1; }
  .trow { display: grid; grid-template-columns: 128px 100px 1fr 24px; align-items: center; gap: 6px;
          padding: 1px 2px; border-top: 1px solid #f0f3f4; cursor: pointer; font-size: 14px; }
  .trow:hover { background: #f6f9fa; }
  .trow .tn { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; position: relative; }
  .trow .tv { white-space: nowrap; }
  .trow .tv small { color: #78909c; }
  .trow .tf { font-weight: 700; text-align: center; border-radius: 4px; color: #fff; font-size: 12px; }
  .tf.H, .tf.A { background: #d32f2f; } .tf.L { background: #1565c0; }
  .trow svg { display: block; width: 100px; height: 26px; }
  .tdetail { border-top: 1px dashed #c9d3d8; border-bottom: 1px dashed #c9d3d8; padding: 6px 2px; }
  .tdetail svg { display: block; width: 100%; height: auto; }
  .tdetail a { color: #00828e; font-size: 12px; }
  /* [Task #250] לשונית מעבדה: פאנלים מימין + דמות גוף משמאל (נפתחת/נסגרת), סמני חריגים לפי איבר */
  .labmain { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 34%); gap: 18px; align-items: start; }
  @media (max-width: 900px) { .labmain { grid-template-columns: 1fr; } }
  .labmain .tgrid { grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); max-height: calc(100vh - 330px); }
  .lbody { height: calc(100vh - 360px); min-height: 330px; }
  .labmain .systemic { margin-top: 6px; }
  .orgchip { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #1f2a30; border-radius: 12px;
             padding: 2px 10px; font-size: 13px; cursor: pointer; background: #1f2a30; color: #fff; direction: ltr; }
  .labbar .refs { margin-top: 0; }
  /* [Task #260 סבב 2] אומת מול המסמך המקורי — ✓ ירוק (במקום נקודה אפורה על מה שלא אומת) */
  .vchk { display: inline-block; color: #2e9d4a; font-weight: 700; font-size: 13px; margin: 0 4px;
          vertical-align: middle; line-height: 1; }

  /* ── [שלב 4] עכשיו: רצועת אלרגיות, לוח תרופות, הנחיות פתוחות ── */
  /* [Task #260 סבב 1] מצב נוכחי במסך אחד, בלי גלילת דף: פס אלרגיות + ארבע עמודות בגובה המסך
     (בעיות | תרופות | הנחיות | רקע ומצב), גלילה פנימית בכל חלון. הגדלה חלקית: העמודה המוגדלת = חצי רוחב */
  .nowwrap { height: calc(100vh - 118px); min-height: 460px; display: flex; flex-direction: column; direction: rtl; }
  .nowwrap .allergy { flex: 0 0 auto; margin-bottom: 8px; }
  .nowwrap > .legend { flex: 0 0 auto; margin-top: 6px; padding-top: 6px; }
  .now4 { flex: 1 1 auto; min-height: 0; display: grid; gap: 10px;
          grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .now4.exp-prob { grid-template-columns: minmax(0, 3fr) repeat(3, minmax(0, 1fr)); }
  .now4.exp-meds { grid-template-columns: minmax(0, 1fr) minmax(0, 3fr) repeat(2, minmax(0, 1fr)); }
  .now4.exp-ins  { grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(0, 3fr) minmax(0, 1fr); }
  .ncol { display: flex; flex-direction: column; min-height: 0; border: 1px solid #dfe5e8; border-radius: 10px;
          overflow: hidden; }
  .ncol.bgcol { border: none; border-radius: 0; gap: 6px; }
  .ct { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; padding: 6px 8px; background: #f7f9fa;
        border-bottom: 1px solid #eef1f3; font-weight: 700; font-size: 14px; color: #36464e; cursor: pointer;
        user-select: none; }
  .ct .n { color: #78909c; font-weight: 400; font-size: 12px; }
  .ct .ex { margin-right: auto; color: #90a4ae; font-weight: 400; font-size: 14px; }
  .cb { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 6px 8px; container-type: inline-size; }
  .cb.ltr { direction: ltr; }
  .cb .zone { margin-bottom: 8px; }
  .cb .probwrap { margin-bottom: 0; }
  /* אריח סגור = שורת כותרת אחת; אריח פתוח מקבל גובה (כמה אריחים פתוחים מתחלקים בגובה העמודה) */
  .btile { display: flex; flex-direction: column; min-height: 0; flex: 0 0 auto; border: 1px solid #dfe5e8;
           border-radius: 10px; overflow: hidden; font-size: 13px; color: #36464e; }
  .btile .ct { font-size: 13px; padding: 4px 8px; border-bottom: none; }
  .btile .cb { padding: 2px 8px 4px; }
  .btile .hr { padding: 2px 0; border-top: 1px solid #f0f3f4; }
  .btile.open { flex: 1 1 auto; min-height: 58px; }
  .btile.open .ct { border-bottom: 1px solid #eef1f3; }
  .btile.nd { background: #f1f3f4; border: 1px dashed #c9d3d8; color: #5b6b73; }
  .btile.nd .ct { background: transparent; cursor: default; font-weight: 400; }
  .btile.nd .ct b { font-weight: 700; }
  .btile.neg { background: #e8f5e9; border-color: #a5d6a7; }
  .btile.neg .ct { background: transparent; }
  /* תרופות והנחיות בעמודה צרה — השורה נשברת לשתיים במקום להיחתך */
  .now4 .med { grid-template-columns: 22px minmax(0, 1fr) auto; }
  .now4 .med .since { grid-column: 2 / 4; }
  .now4 .med .sub { grid-column: 2 / 4; }
  .now4 .ins { grid-template-columns: 22px minmax(0, 1fr) auto; }
  .now4 .ins > span:nth-child(1) { grid-row: 1 / 3; }
  .now4 .ins > span:nth-child(3) { grid-column: 2 / 4; grid-row: 2; }
  .now4 .ins > span:nth-child(4) { grid-column: 3; grid-row: 1; }
  /* חלון צר (במסך קטן או כשעמודה אחרת מוגדלת) — השורה עוברת לפריסה גמישה ונשברת במקום להיחתך */
  @container (max-width: 330px) {
    .now4 .cb .med, .now4 .cb .ins { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; }
  }
  @container (max-width: 250px) {
    .now4 .cb .prob { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; }
    .now4 .cb .vit { display: flex; flex-wrap: wrap; align-items: center; gap: 0 6px; }
    .now4 .cb .vit .vn { white-space: normal; flex: 1 1 100%; }
  }
  .vit { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 6px; align-items: center;
         padding: 2px 0; border-top: 1px solid #f0f3f4; direction: ltr; }
  .vit .vn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vit .vv { font-weight: 700; white-space: nowrap; }
  .vit .vv.ab { color: #d32f2f; }
  .vit .vv small { font-weight: 400; color: #78909c; }
  .vit .vd { color: #78909c; font-size: 12px; white-space: nowrap; }
  .vit.docrow { cursor: pointer; }
  .vit.docrow:hover { background: #f1f5f6; }
  /* [Task #260 סבב 5] אזור "מה היה" בלשונית היסטוריה — אריחים זה מתחת לזה */
  .hsum { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; direction: rtl; }
  .hsum > .ttl { font-weight: 700; font-size: 14px; color: #36464e; }
  .hsum .btile .cb { max-height: 260px; }
  .allergy { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; background: #fde4e4;
             border: 2px solid #d32f2f; border-radius: 10px; padding: 6px 10px; margin-bottom: 10px; font-size: 14px; }
  .allergy .ttl { font-weight: 700; color: #b71c1c; }
  .allergy .al { background: #fff; border: 1px solid #d32f2f; border-radius: 12px; padding: 2px 10px; }
  .allergy.none { background: #f1f3f4; border-color: #c9d3d8; color: #5b6b73; }
  .nowgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 12px; align-items: start; }
  .nowcol { display: flex; flex-direction: column; gap: 12px; }
  .zone { border: 1px solid #dfe5e8; border-radius: 10px; padding: 6px 8px; }
  .zone .zt { font-weight: 700; font-size: 14px; color: #36464e; margin-bottom: 4px; display: flex; gap: 6px; align-items: center; }
  .zone .zt .n { color: #78909c; font-weight: 400; font-size: 12px; }
  /* [Task #283] אזורי "לא תועד" — אפור אחיד, מסגרת מקווקוות */
  .zone.notdoc { background: #f1f3f4; border: 1px dashed #c9d3d8; }
  .zone.notdoc .nd { color: #5b6b73; font-size: 13px; }
  /* [Task #271 ב1] אריחי היסטוריה ורקע (IPS) — תועד: לבן | נשלל: ירוק בהיר | לא תועד: אפור מקווקו */
  .hxgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; margin-top: 12px;
            align-items: start; direction: rtl; }
  .hxtile { border: 1px solid #dfe5e8; border-radius: 10px; padding: 6px 8px; font-size: 13px; color: #36464e; text-align: right; }
  .hxtile .zt { font-weight: 700; font-size: 14px; margin-bottom: 4px; display: flex; gap: 6px; align-items: center; }
  .hxtile .zt .n { color: #78909c; font-weight: 400; font-size: 12px; }
  .hxtile .hr { padding: 2px 0; border-top: 1px solid #f0f3f4; }
  .hxtile.neg { background: #e8f5e9; border-color: #a5d6a7; }
  .hxtile.nd { background: #f1f3f4; border: 1px dashed #c9d3d8; color: #5b6b73; }
  /* [Task #282] רשימת בעיות רפואיות — אזורים לפי מצב קליני, מימין לשמאל */
  .probwrap { direction: rtl; margin-bottom: 10px; }
  .probttl { font-weight: 700; font-size: 14px; color: #36464e; margin-bottom: 6px; }
  .probgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; align-items: start; }
  .zone.folded { background: #f7f9fa; }
  .prob { display: grid; grid-template-columns: 24px 1fr auto auto auto; gap: 6px; align-items: center; padding: 3px 2px;
          border-top: 1px solid #f0f3f4; font-size: 13px; }
  .prob img { width: 20px; height: 20px; object-fit: contain; }
  .prob .pc { color: #78909c; font-size: 11px; }
  .prob .pd { color: #78909c; font-size: 12px; white-space: nowrap; }
  .med { display: grid; grid-template-columns: 26px 1fr auto auto; gap: 8px; align-items: center; padding: 3px 2px;
         border-top: 1px solid #f0f3f4; font-size: 14px; }
  .med img { width: 22px; height: 22px; object-fit: contain; }
  .med .inn { font-weight: 600; }
  .med .atc { color: #78909c; font-size: 12px; margin-left: 4px; }
  .med .dose { white-space: nowrap; color: #36464e; }
  .med .since { font-size: 12px; color: #78909c; white-space: nowrap; }
  .med .sub { grid-column: 2 / 5; font-size: 12px; color: #78909c; }
  .med.ended { opacity: .5; }
  .prog { display: inline-block; width: 70px; height: 6px; background: #e3e8ea; border-radius: 3px;
          vertical-align: middle; margin: 0 4px; overflow: hidden; }
  .prog i { display: block; height: 100%; background: #00828e; }
  .ins { display: grid; grid-template-columns: 26px 92px 1fr auto; gap: 6px; align-items: center; padding: 4px 2px;
         border-top: 1px solid #f0f3f4; font-size: 14px; }
  .ins img { width: 22px; height: 22px; object-fit: contain; }
  .ins .k { font-weight: 700; }
  /* [Task #252] אייקון סוג ההנחיה + תג מערכת קטן בפינה */
  .insic { position: relative; display: inline-block; width: 22px; height: 22px; }
  .insic > img { width: 22px; height: 22px; object-fit: contain; }
  .insic .systag { position: absolute; right: -7px; bottom: -6px; width: 14px; height: 14px; background: #fff;
                   border: 1px solid #dfe5e8; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
  .insic .systag img { width: 10px; height: 10px; object-fit: contain; }
  .ins .due { white-space: nowrap; color: #36464e; }
  .due.over { color: #fff; background: #d32f2f; border-radius: 4px; padding: 0 5px; font-weight: 700; }
  .due.soon { color: #fff; background: #ea6a00; border-radius: 4px; padding: 0 5px; font-weight: 700; }
  .ins.done { opacity: .5; }
  .ins.done .k { text-decoration: line-through; }
  .kchip { font-size: 11px; border: 1px solid #c9d3d8; border-radius: 8px; padding: 0 5px; color: #5b6b73; }

  /* ── [שלב 4] גנטיקה: אריח לפאנל, שורה לתכונה עם פס נטייה ── */
  .ggrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(580px, 1fr)); column-gap: 18px;
           align-content: start; max-height: calc(100vh - 290px); overflow-y: auto; direction: ltr; }
  .grow { display: grid; grid-template-columns: 24px 64px 150px 1fr 118px 36px 74px; gap: 6px; align-items: center;
          padding: 3px 2px; border-top: 1px solid #f0f3f4; font-size: 14px; }
  .grow.hl { background: #fff8d6; }
  .grow img { width: 20px; height: 20px; object-fit: contain; }
  .grow .gc { font-weight: 700; font-size: 13px; }
  .grow .gg { display: flex; flex-wrap: wrap; gap: 3px; }
  .grow .gn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; }
  .grow .gd { font-size: 12px; white-space: nowrap; }
  .grow .gd a { color: #00828e; }
  .tbar { display: flex; align-items: center; gap: 2px; }
  .tbar i { display: inline-block; width: 14px; height: 9px; border-radius: 2px; background: #e3e8ea; }
  .tbar b { font-size: 11px; margin-left: 4px; min-width: 48px; }
  .acmg { font-size: 11px; font-weight: 700; border: 1px solid #9aa6ab; border-radius: 4px; text-align: center; }
  .acmg.P, .acmg.LP { background: #d32f2f; color: #fff; border-color: #d32f2f; }
  .acmg.VUS { background: #fff8d6; border-color: #f2c500; }

  /* ── [שלב 4] בדיקות: שורת אריחים לכל קבוצה, רשימת בדיקות ── */
  .tgroup { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 6px; }
  .tile .sev { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .stlist { max-height: calc(100vh - 330px); overflow-y: auto; border-top: 1px solid #eef1f3; margin-top: 4px; }
  .strow { display: grid; grid-template-columns: 14px 92px 90px 80px 1fr; gap: 8px; align-items: center;
           padding: 6px 4px; border-bottom: 1px solid #f0f3f4; cursor: pointer; font-size: 14px; direction: ltr; }
  .strow:hover { background: #f1f5f6; }
  .strow .dot { width: 11px; height: 11px; border-radius: 50%; }
  .strow .d { color: #5b6b73; }
  .strow .a { font-weight: 700; }
  .strow .c { color: #5b6b73; font-size: 13px; direction: rtl; text-align: left; }
  .strow .ics { display: flex; flex-wrap: wrap; gap: 4px; }
  .strow .ics img { width: 22px; height: 22px; object-fit: contain; }

  .footer { color: #8a979d; font-size: 12px; margin-top: 4px; text-align: center; }
  .error { background: #fde4e4; color: #7f0000; padding: 16px; border-radius: 10px; }

  /* ── [Task #260] לשונית מדריך + פס "חדש כאן?" (קובץ לנמען) ── */
  .guide { max-width: 920px; margin: 0 auto; font-size: 15px; line-height: 1.6; color: #1f2a30; }
  .guide .gtop { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
  .guide .gtitle { font-size: 21px; font-weight: 700; }
  .guide .glang { display: inline-flex; border: 1px solid #c9d3d8; border-radius: 8px; overflow: hidden; }
  .guide .glang button { border: none; background: #fff; padding: 5px 14px; font-size: 14px; cursor: pointer; }
  .guide .glang button.active { background: #00828e; color: #fff; font-weight: 700; }
  .guide .gsec { border-top: 1px solid #eef1f3; padding: 8px 0; }
  .guide h3 { margin: 4px 0; font-size: 17px; color: #00828e; }
  .guide ul { margin: 4px 0; padding-inline-start: 22px; }
  .guide li { margin: 2px 0; }
  .guide p { margin: 4px 0; }
  .guidebar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: #e6f4f5;
              border: 1px solid #00828e; border-radius: 8px; padding: 6px 12px; margin-bottom: 8px; font-size: 14px; }
  .guidebar button { border: 1px solid #00828e; background: #00828e; color: #fff; border-radius: 8px;
                     padding: 4px 12px; font-size: 14px; font-weight: 700; cursor: pointer; }
  .guidebar button.x { background: #fff; color: #00828e; font-weight: 400; margin-inline-start: auto; }
  /* ── [Task #297] התאמה לטלפון — חל רק במסך צר מ-600 פיקסלים; במחשב ובטאבלט אין שינוי.
     הגדלה של 20% (zoom) לקריאות — הפריסה מתאימה את עצמה לרוחב המסך ── */
  @media (max-width: 600px) {
    body { overflow-x: hidden; }
    .app { padding: 6px 8px; zoom: 1.2; }
    .tabs { display: flex; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .tabs button { flex: 0 0 auto; padding: 7px 10px; white-space: nowrap; }
    .nav select { min-width: 0; }
    .main, .labmain { grid-template-columns: minmax(0, 1fr); }
    .nowwrap { height: auto; min-height: 0; }
    .now4, .now4.exp-prob, .now4.exp-meds, .now4.exp-ins { grid-template-columns: minmax(0, 1fr); }
    .ncol { max-height: 70vh; }
    .tgrid, .labmain .tgrid { grid-template-columns: minmax(0, 1fr); max-height: none; }
    .trow { grid-template-columns: minmax(60px, 1fr) 56px auto 18px; }
    .trow svg { width: 56px; }
    .ggrid { grid-template-columns: minmax(0, 1fr); max-height: none; }
    .grow { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
    .grow .gn { flex: 1 1 55%; min-width: 0; white-space: normal; }
    .stlist { max-height: none; }
    .strow { grid-template-columns: 12px 78px 50px minmax(0, 1fr); }
    .strow .ics { grid-column: 2 / -1; }
    .bodybox, .hbody, .lbody { height: 62vh; min-height: 300px; }
    .marker .num, .gmark .cnt { top: -5px; right: -5px; width: 13px; min-width: 13px; height: 13px;
                                font-size: 8px; line-height: 13px; }
    .gmark .warn { width: 11px; height: 11px; bottom: -5px; left: -5px; }
  }

</style>
</head>
<body>
<div class="app">
  <div class="nav">
    <span class="profile" id="profile" dir="ltr"></span>
    <span class="tabs">
      <button id="tabEvent" type="button">אירוע</button>
      <button id="tabHistory" type="button">היסטוריה</button>
      <button id="tabTests" type="button">בדיקות</button>
      <button id="tabLab" type="button">מעבדה</button>
      <button id="tabNow" type="button">מצב נוכחי</button>
      <button id="tabGen" type="button">גנטיקה</button>
      <button id="tabGuide" type="button">מדריך</button>
    </span>
    <span class="docnav" id="docNav">
      <button id="btnPrev" type="button">› הקודם</button>
      <select id="docSelect"></select>
      <span class="count" id="docCount" dir="ltr"></span>
      <button id="btnNext" type="button">הבא ‹</button>
    </span>
    <button id="btnRange" type="button" title="חלון זמן — היסטוריה, מעבדה ובדיקות">📅 טווח: הכול</button>   <!-- [Task #295 שלב 2] -->
    <button id="btnBack" type="button" disabled title="חזרה למסך הקודם">→ חזרה</button>   <!-- [Task #295] -->
    <button id="btnExit" type="button" class="exit" style="display:none">✕ סגור וחזרה לגליון</button>
  </div>
  <div class="notice" id="notice" style="display:none"></div>
  <div class="guidebar" id="guideBar" style="display:none"><span>חדש כאן? הסבר על המסך, הסימנים ואמינות הנתונים</span><button id="guideBarOpen" type="button">מדריך ←</button><button id="guideBarClose" type="button" class="x" title="סגירה">✕</button></div>
  <div class="card" id="card"></div>
  <div class="footer" id="footer"></div>
</div>

<?!= s17_include('App_BodyModels'); ?>

<script>
var DATA = <?!= dataJson ?>;

// [1ב] ארבעה צבעי חומרה כמו ב-v5; קריטי (SEV3) מוצג כ-severe
var SEV_CLASS = { SEV5: "sev-normal", SEV0: "sev-mild", SEV1: "sev-moderate",
                  SEV2: "sev-severe", SEV3: "sev-severe", SEV4: "sev-unknown" };

// [1ב] קיצור בינלאומי לכותרת המסמך — לפי קוד האירוע בלבד (לא טקסט מהגליון)
var EVENT_ABBR = {
  A0: "IMAGING", A0A: "MRI", A0B: "CT", A0C: "US", A0D: "X-RAY", A0E: "PET-CT", A0F: "NM", A0G: "MMG", A0H: "DEXA",
  A1: "LAB", A2: "TEST", A2A: "ECG", A2B: "ECHO", A2C: "HOLTER", A2D: "STRESS", A2E: "PFT", A2F: "EEG", A2G: "EMG",
  A2H: "PSG", A2I: "UDS", A2J: "AUDIO", A3: "ENDO", A3A: "COLONO", A3B: "GASTRO", A3C: "CYSTO", A3D: "BRONCHO",
  A3E: "CATH", A4: "PATH", A4A: "BIOPSY", A4B: "HISTO", A4C: "CYTO", A5: "EXAM", A6: "ADMISSION", A6A: "DISCHARGE",
  A6B: "SURGERY", A7: "ALLERGY", A7A: "ALLERGY", A7B: "INTOLERANCE", A7C: "ADR", A8: "DX", A8A: "DX", A8B: "HX",
  A9: "HX", A9A: "FHX", A9B: "SHX", A9C: "IMM", A9D: "DEVICE"
};
function eventAbbr(code) {
  if (!code) return "—";
  return EVENT_ABBR[code] || EVENT_ABBR[code.substring(0, 2)] || code;
}
// [Task #271 ב1] שורת היסטוריה ורקע (משפחת אירוע A9) — לא על דמות הגוף ולא בציר הזמן;
// מוצגת באריחי IPS בלשונית מצב נוכחי, ובמצב אירוע ברשימה בלבד
function isHxRec(r) { return /^A9/.test((r && r.eventCode) || ""); }
// [Task #282] מצב קליני של אבחנה (Item_Status) — תגית סטטוס ליד האבחנה; אבחנה שחלפה מוצגת שקופה
// (סמן, אייקון ושורה). בשורות A9 הסטטוס מוצג באזור "היסטוריה ורקע" ובאריחים — לא כאן.
var RESOLVED_STATUS = "חלף";
function isResolved(r) { return !!r && !isHxRec(r) && r.itemStatus === RESOLVED_STATUS; }
function statusChip(r) { return (r && r.itemStatus && !isHxRec(r)) ? '<span class="chip">' + esc(r.itemStatus) + '</span>' : ""; }
// תאריך DD/MM/YYYY → DD.MM.YYYY
function dotDate(d) { return d ? d.replace(/\//g, ".") : "—"; }
// [Task #260 סבב 2] סימן אימות: ✓ ירוק לפריט שאומת מול המסמך המקורי; פריט שלא אומת — בלי סימן
function vmark(ok) { return ok ? '<span class="vchk" title="אומת מול המסמך המקורי">✓</span>' : ''; }
var MARKER_MIN_DIST = 54;   // מרחק מינימלי בין סמנים (יחידות הדמות)
var BODY_MIDLINE_X  = 364;  // קו האמצע של הדמות
// הזזות לניסיון בהתנגשות (s = כלפי חוץ, לצד של האיבר): צד, מטה, אלכסון, מעלה, רחוק יותר.
// סמן של איבר צדדי לעולם לא עובר את קו האמצע לצד השני.
var MARKER_OFFSETS  = [[0,0],[1,0],[0,1],[1,1],[0,-1],[1,-1],[-1,0],[-1,1],[-1,-1],
                       [2,0],[0,2],[2,1],[-2,0],[2,-1],[0,-2]];
var MARKER_STEP     = 56;

// סדר המסמכים בתצוגה: מהחדש לישן — "הבא" עובר למסמך המוקדם יותר
if (DATA.docs && DATA.docs.length) {
  DATA.docs.reverse();
  DATA.startDoc = DATA.docs.length - 1 - (DATA.startDoc || 0);
}
var docIndex = DATA.startDoc || 0;

// חיתוך תצוגת הדמות: מהראש עד מתחת לברכיים (y 90-1020) — הדמות גדולה יותר בגובה החלון
var BODY_VIEW = { x: 40, y: 90, w: 650, h: 930 };

// [שלב 2] מצב התצוגה — אירוע (מסמך אחד) או היסטוריה (כל הרשומות על הדמות)
var state = { mode: "event", filterType: "system", filterValue: "ALL", selectedGroup: null,
              showBackground: false, cameFrom: "", testsSel: "",
              labPanel: "", labAbnormalOnly: false, labOpen: null, labHighlight: "",
              labBody: true, labOrgan: "",
              nowExp: "", nowOpen: { VIT: true },
              genPanel: "", genElevatedOnly: false, genHighlight: "",
              rangeFrom: null, rangeTo: null };   // [Task #295 שלב 2] חלון זמן — null = בלי גבול
var BACKGROUND_CERTAINTY = "CRT4";   // מחלת רקע — פס נפרד בציר הזמן
var SEV_COLOR = { SEV5: "#2e9d4a", SEV0: "#f2c500", SEV1: "#ea6a00", SEV2: "#d32f2f",
                  SEV3: "#d32f2f", SEV4: "#9aa6ab" };
var SEV_RANK  = { SEV5: 0, SEV4: 1, SEV0: 2, SEV1: 3, SEV2: 4, SEV3: 5 };
function sevColor(code) { return SEV_COLOR[code] || "#9aa6ab"; }
function sevRank(code) { return SEV_RANK.hasOwnProperty(code) ? SEV_RANK[code] : 1; }

// מיקום סמן בלי התנגשות — משותף לאירוע ולהיסטוריה. מחזיר [x, y] ומוסיף ל-used.
function layoutPoint(pt, used) {
  var x = pt[0], y = pt[1];
  var outward = pt[0] < BODY_MIDLINE_X ? -1 : 1;
  for (var k = 0; k < MARKER_OFFSETS.length; k++) {
    var cx = pt[0] + MARKER_OFFSETS[k][0] * MARKER_STEP * outward;
    var cy = pt[1] + MARKER_OFFSETS[k][1] * MARKER_STEP;
    if (pt[0] !== BODY_MIDLINE_X && (cx - BODY_MIDLINE_X) * (pt[0] - BODY_MIDLINE_X) <= 0) continue;
    var clash = used.some(function(u) {
      return Math.abs(u[0] - cx) < MARKER_MIN_DIST && Math.abs(u[1] - cy) < MARKER_MIN_DIST; });
    if (!clash) { x = cx; y = cy; break; }
  }
  used.push([x, y]);
  return [x, y];
}
function pctPos(xy) {
  return "left:" + ((xy[0] - BODY_VIEW.x) / BODY_VIEW.w * 100).toFixed(2) + "%;top:" +
         ((xy[1] - BODY_VIEW.y) / BODY_VIEW.h * 100).toFixed(2) + "%";
}

function esc(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function iconImg(key) {
  var uri = key ? DATA.icons[key] : "";
  return uri ? '<img src="' + uri + '" alt="">' : "";
}

// אייקון ממצא: איבר → מערכת → אירוע; אם אין — קוד האיבר כטקסט
function iconBox(rec, extraClass) {
  var cls = "ic " + (SEV_CLASS[rec.severity.code] || "sev-unknown");
  var isSp = rec.stateCode === "OST1" || rec.stateCode === "OST2";
  if (isSp) cls += " sp";
  if (rec.stateCode === "OST2") cls += " removed";
  if (isResolved(rec)) cls += " resolved";   // [Task #282]
  if (extraClass) cls += " " + extraClass;
  var inner = iconImg(rec.markerIconKey) || iconImg(rec.eventIconKey)
    || '<span class="code">' + esc(rec.organ.code || rec.systemCode || "?") + '</span>';
  if (rec.verified && extraClass !== "onbody") inner += '<span class="vbadge" title="אומת מול המסמך המקורי">✓</span>';
  var tip = (rec.organ.name || rec.system || "") + (rec.severity.name ? " · " + rec.severity.name : "") +
    ((rec.itemStatus && !isHxRec(rec)) ? " · " + rec.itemStatus : "");   // [Task #282] סטטוס בחלונית הריחוף
  return '<div class="' + cls + '" title="' + esc(tip) + '">' + inner + '</div>';
}

function sideChip(code) {
  if (code === "LAT1") return '<span class="chip side">R</span>';
  if (code === "LAT2") return '<span class="chip side">L</span>';
  if (code === "LAT3") return '<span class="chip side">R+L</span>';
  return "";
}

function chipsFor(rec) {
  var out = sideChip(rec.sideCode);
  if (rec.findingSize) out += '<span class="chip">' + esc(rec.findingSize) + '</span>';
  var cause = (rec.findingCause || "").trim();
  if (cause) {
    out += /^post-?op$/i.test(cause)
      ? '<span class="chip">&#9998; post-op</span>'
      : '<span class="chip">&#8592; ' + esc(cause) + '</span>';
  }
  if (rec.stateCode === "OST2") out += '<span class="chip">&#10005; הוסר</span>';
  if (rec.stateCode === "OST1") out += '<span class="chip">&#9680; חלקי</span>';
  out += statusChip(rec);   // [Task #282] מצב קליני
  return out;
}

// [1ב] קודים בלבד — המונח הבינלאומי (Finding_Term). בלי נפילה לטקסט חופשי.
function labelFor(rec) {
  return rec.findingTerm ? '<span class="label">' + esc(rec.findingTerm) + '</span>' : "";
}

function itemRow(rec, n) {
  return '<div class="item' + (isResolved(rec) ? " resolved" : "") + '"><span class="num">' + n + '</span>' + iconBox(rec) +
         '<div class="txt">' + labelFor(rec) + '<span class="chips">' + chipsFor(rec) + '</span></div></div>';
}

// מיקומי הסמן לרשומה: רשימת נקודות (שתיים לדו-צדדי), או ריקה = מערכתי
function positionsFor(rec) {
  var pos = S17_ORGAN_POS[rec.organ.code] || S17_ORGAN_POS[rec.systemCode];
  if (!pos) return [];
  var side = rec.sideCode;
  if (side === "LAT1") return [pos.r || pos.c].filter(Boolean);
  if (side === "LAT2") return [pos.l || pos.c].filter(Boolean);
  if (side === "LAT3") return (pos.r && pos.l) ? [pos.r, pos.l] : [pos.c].filter(Boolean);
  return [pos.c].filter(Boolean);
}

function bodySvg() {
  var vb = BODY_VIEW;
  var paths = S17_BODY_MALE_FRONT.paths.map(function(d) { return '<path d="' + d + '"/>'; }).join("");
  return '<svg viewBox="' + vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h + '" xmlns="http://www.w3.org/2000/svg">' +
         paths + '</svg>';
}

// [שלב 2] מקרא משותף לשני המצבים
function legendHtml(withHistory) {
  return '<div class="legend">' +
    '<span><span class="sw circle" style="border-color:#2e9d4a"></span>תקין</span>' +
    '<span><span class="sw" style="border-color:#f2c500"></span>קל</span>' +
    '<span><span class="sw" style="border-color:#ea6a00"></span>בינוני</span>' +
    '<span><span class="sw" style="border-color:#d32f2f"></span>חמור</span>' +
    '<span><span class="sw diamond"></span>s/p</span>' +
    '<span>&#10005; הוסר</span><span>&#9998; post-op</span>' +
    // [Task #282] סמן שקוף = אבחנה שחלפה
    '<span><span class="sw" style="border-color:#9aa6ab;opacity:.4"></span>שקוף = חלף</span>' +
    (withHistory ? '<span><b>N</b> = מספר רשומות</span>' : '') +
    // [Task #269] שכבת מעבדה וקישור מטרה ↔ ייחוס
    (withHistory ? '<span><span class="lab" style="background:#d32f2f">H</span>מעבדה חריגה</span>' +
                   '<span><span class="lnk"></span>ייחוס</span>' : '') +
    '</div>';
}

function render() {
  var card = document.getElementById("card");
  if (DATA.error) { card.innerHTML = '<div class="error">' + esc(DATA.error) + '</div>'; return; }
  if (!DATA.docs || !DATA.docs.length) { card.innerHTML = '<div class="error">אין רשומות להצגה.</div>'; return; }
  document.getElementById("tabEvent").className   = state.mode === "event" ? "active" : "";
  document.getElementById("tabHistory").className = state.mode === "history" ? "active" : "";
  document.getElementById("tabLab").className     = state.mode === "lab" ? "active" : "";
  document.getElementById("tabTests").className   = state.mode === "tests" ? "active" : "";
  document.getElementById("tabNow").className     = state.mode === "now" ? "active" : "";
  document.getElementById("tabGen").className     = state.mode === "gen" ? "active" : "";
  document.getElementById("tabGuide").className   = state.mode === "guide" ? "active" : "";   // [Task #260]
  document.getElementById("docNav").className = "docnav" + (state.mode === "event" ? "" : " hidden");
  // ההודעה — רק במצב אירוע, וכשהמסמך של השורה לא נמצא ביומן המצב וגם לא במעבדה
  document.getElementById("notice").style.display =
    (DATA.requested === "missing" && state.mode === "event") ? "" : "none";
  if (state.mode === "guide") renderGuide(card);   // [Task #260]
  else if (state.mode === "history") renderHistory(card);
  else if (state.mode === "lab") renderLab(card);
  else if (state.mode === "now") renderNow(card);
  else if (state.mode === "gen") renderGen(card);
  else if (state.mode === "tests") renderTests(card);
  else renderEvent(card);
  navTrack();   // [Task #295] רישום צעד לניווט אחורה — אחרי הציור, כדי לכלול ברירות מחדל של הלשונית
}

function renderEvent(card) {
  var doc  = DATA.docs[docIndex];
  var recs = doc.recordIdx.map(function(i) { return DATA.records[i]; });
  var head = DATA.records[doc.headIdx];

  // ── כותרת ──
  var reco = recs.filter(function(r) { return r.recommendation; });
  // [1ב] follow-up — אייקון בלבד; תוכן ההמלצה יוצג כקודים (משימה 280)
  var followHtml = reco.length
    ? '<span class="followup">' + iconImg("RECO") + 'המלצת המשך</span>'
    : '<span class="followup">' + iconImg("RECO") + 'אין המלצת המשך</span>';
  var html = '<div class="head">' + iconImg(head.eventIconKey).replace('<img', '<img class="evicon"') +
    '<span class="title" dir="ltr">' + esc(eventAbbr(head.eventCode)) + ' · ' + esc(dotDate(doc.date)) + '</span>' +
    (doc.sourceUrl ? '<a class="srclink" href="' + esc(doc.sourceUrl) + '" target="_blank">מסמך מקור</a>' : '') +
    (state.cameFrom ? '<span class="backlink" id="backLink">→ חזרה ' +
      (state.cameFrom === "tests" ? "לבדיקות" : "להיסטוריה") + '</span>' : '') +
    '<span class="spacer"></span>' + followHtml + '</div>';

  // ── חלוקה: על הגוף / מערכתי; [Task #271 ב1] היסטוריה ורקע (A9) — ברשימה בלבד, בלי סמן ומספר ──
  var placed = [], systemic = [], hx = [];
  recs.forEach(function(r) {
    if (isHxRec(r)) { hx.push(r); return; }
    var pts = positionsFor(r);
    if (pts.length) placed.push({ rec: r, pts: pts }); else systemic.push(r);
  });
  // מספור: קודם הממצאים על הגוף (מלמעלה למטה), אחר כך המערכתיים
  placed.sort(function(a, b) { return a.pts[0][1] - b.pts[0][1]; });

  var listHtml = "", markersHtml = "", sysHtml = "";
  var used = [];
  var n = 0;
  placed.forEach(function(p) {
    n++;
    listHtml += itemRow(p.rec, n);
    p.pts.forEach(function(pt) {
      markersHtml += '<div class="marker" style="' + pctPos(layoutPoint(pt, used)) + '">' +
        iconBox(p.rec, "onbody") + '<span class="num">' + n + '</span></div>';
    });
  });
  systemic.forEach(function(r) {
    n++;
    sysHtml += itemRow(r, n);
  });
  // [Task #271 ב1] היסטוריה ורקע — קיצור, קרבה, מונח וסטטוס הפריט
  var hxHtml = hx.map(function(r) {
    return '<div class="item">' + iconBox(r) + '<div class="txt"><span class="chip">' + esc(eventAbbr(r.eventCode)) + '</span>' +
      (r.relation ? '<b>' + esc(r.relation) + '</b> ' : '') + labelFor(r) +
      (r.itemStatus ? '<span class="chips"><span class="chip">' + esc(r.itemStatus) + '</span></span>' : '') + '</div></div>';
  }).join("");

  // הפס המערכתי — מתחת לרשימה (ולא מתחת לדמות), כדי שהדמות תיכנס בגובה החלון
  html += '<div class="main"><div class="list">' + listHtml +
      (sysHtml ? '<div class="systemic"><div class="ttl">מערכתי</div>' + sysHtml + '</div>' : '') +
      (hxHtml ? '<div class="systemic"><div class="ttl">היסטוריה ורקע</div>' + hxHtml + '</div>' : '') +
    '</div>' +
    '<div class="bodywrap"><div class="bodybox">' + bodySvg() +
      '<span class="sidelbl" style="left:4%">R</span><span class="sidelbl" style="right:4%">L</span>' +
      markersHtml + '</div>' +
    '</div></div>';

  html += legendHtml(false);

  card.innerHTML = html;
  var back = document.getElementById("backLink");
  if (back) back.onclick = function() { setMode(state.cameFrom); };

  document.getElementById("docCount").textContent = (docIndex + 1) + " / " + DATA.docs.length;
  document.getElementById("btnPrev").disabled = docIndex <= 0;
  document.getElementById("btnNext").disabled = docIndex >= DATA.docs.length - 1;
  document.getElementById("docSelect").value = String(docIndex);
}

// ══════════════════════════════════════════════════════════════════
// [שלב 2] מצב היסטוריה — כל הרשומות על הדמות, סינון, ציר זמן
// ══════════════════════════════════════════════════════════════════

function matchesFilter(r) {
  if (state.filterValue === "ALL") return true;
  if (state.filterType === "system") return r.systemCode === state.filterValue;
  var rule = (DATA.specialtyFilter || {})[state.filterValue];
  if (!rule) return false;
  if (rule.all) return true;
  return (rule.systems || []).indexOf(r.systemCode) !== -1 ||
         (rule.dx || []).indexOf(r.diagnosis.code) !== -1;
}

// [Task #295 שלב 2] לא מסונן לפי חלון הזמן לעולם: אלרגיה/תגובה (A7*) ואיבר שהוסר או הוסר חלקית (OST1/OST2)
function rangeExempt(r) {
  return /^A7/.test(r.eventCode || "") || r.stateCode === "OST1" || r.stateCode === "OST2";
}

function filteredIndexes() {
  var out = [];
  // [Task #271 ב1] שורות היסטוריה ורקע (A9) — לא על הדמות, לא בציר הזמן ולא בפס הרקע
  DATA.records.forEach(function(r, i) {
    if (!isHxRec(r) && matchesFilter(r) && (rangeExempt(r) || inRange(r.eventTs))) out.push(i);
  });
  return out;
}

// כפתורי הסינון — רק ערכים שיש להם לפחות רשומה אחת
function filterButtonsHtml() {
  var btns = [{ code: "ALL", name: "הכל" }];
  if (state.filterType === "system") {
    var seen = {};
    DATA.records.forEach(function(r) { if (r.systemCode && !isHxRec(r)) seen[r.systemCode] = true; });
    Object.keys(seen).sort().forEach(function(code) {
      btns.push({ code: code, name: (DATA.systemNames || {})[code] || code });
    });
  } else {
    (DATA.specialties || []).forEach(function(sp) {
      var rule = (DATA.specialtyFilter || {})[sp.code];
      if (!rule || rule.all) return;
      var saved = state.filterValue;
      state.filterValue = sp.code;
      var has = DATA.records.some(function(r) { return !isHxRec(r) && matchesFilter(r); });
      state.filterValue = saved;
      if (has) btns.push({ code: sp.code, name: sp.name });
    });
  }
  return '<div class="ftype">' +
      '<label><input type="radio" name="ftype" value="system"' + (state.filterType === "system" ? " checked" : "") + '> מערכות גוף</label>' +
      '<label><input type="radio" name="ftype" value="specialty"' + (state.filterType === "specialty" ? " checked" : "") + '> התמחות</label>' +
    '</div><div class="fbtns">' + btns.map(function(b) {
      return '<span class="fbtn' + (b.code === state.filterValue ? " active" : "") + '" data-code="' + esc(b.code) + '">' + esc(b.name) + '</span>';
    }).join("") + '</div>';
}

// קיבוץ לפי מיקום על הדמות (ממצא דו-צדדי — בשתי הקבוצות); בלי מיקום — לפי מערכת
function buildGroups(indexes) {
  var groups = {}, order = [];
  function add(key, pt, i) {
    if (!groups[key]) { groups[key] = { key: key, pt: pt, items: [] }; order.push(key); }
    if (groups[key].items.indexOf(i) === -1) groups[key].items.push(i);
  }
  indexes.forEach(function(i) {
    var r = DATA.records[i];
    var pts = positionsFor(r);
    if (pts.length) pts.forEach(function(pt) { add("P:" + pt[0] + "," + pt[1], pt, i); });
    else add("S:" + (r.systemCode || "?"), null, i);
  });
  return order.map(function(k) { return groups[k]; });
}

// סמן קבוצה: אייקון הרשומה החמורה ביותר ומספר רשומות ([Task #260 סבב 2] בלי "!" ובלי החשכה לפריט שלא אומת)
function groupMarkHtml(g, style) {
  var worst = null;
  g.items.forEach(function(i) {
    var r = DATA.records[i];
    // [Task #282] אבחנה שחלפה נבחרת לסמן רק אם כל הקבוצה חלפה — אז הסמן שקוף
    var rRes = isResolved(r), wRes = isResolved(worst);
    if (!worst || (wRes && !rRes) || (rRes === wRes && sevRank(r.severity.code) > sevRank(worst.severity.code))) worst = r;
  });
  // [Task #295 שלב 2] בקבוצה יש רשומה בלי תאריך — מסגרת סגולה מקווקוות
  var undated = g.items.some(function(i) { return isUndated(DATA.records[i].eventTs); });
  return '<div class="marker gmark' + (state.selectedGroup === g.key ? " sel" : "") + (undated ? " undated" : "") +
    '" data-key="' + esc(g.key) + '"' + (style ? ' style="' + style + '"' : '') + '>' +
    iconBox(worst, "onbody") +
    (g.items.length > 1 ? '<span class="cnt">' + g.items.length + '</span>' : '') + '</div>';
}

// רשימת רשומות — קודים בלבד: תאריך · קיצור הבדיקה · מונח (או קוד האיבר)
function recListHtml(title, indexes) {
  if (!indexes || !indexes.length) return "";
  var sorted = indexes.slice().sort(function(a, b) {
    return (DATA.records[b].eventTs || 0) - (DATA.records[a].eventTs || 0);
  });
  return '<div class="recs"><div class="ttl">' + esc(title) + '</div>' + sorted.map(function(i) {
    var r = DATA.records[i];
    return '<div class="rec' + (isResolved(r) ? " resolved" : "") + '" data-i="' + i + '">' +
      '<span class="dot" style="background:' + sevColor(r.severity.code) + '"></span>' +
      '<span class="ri">' + (iconImg(r.organ.code) || iconImg(r.systemCode)) + '</span>' +
      '<span class="d">' + (isUndated(r.eventTs) ? undatedChip() : esc(dotDate(r.eventDate))) + '</span>' +
      '<span class="a">' + esc(eventAbbr(r.eventCode)) + '</span>' +
      '<span>' + esc(r.findingTerm || r.organ.code || r.systemCode || "") + '</span>' +
      sideChip(r.sideCode) + statusChip(r) + vmark(r.verified) + '</div>';
  }).join("") + '</div>';
}

// ציר זמן משמאל לימין (דקדוק 2.2) עם חץ ו-t; מחלות רקע (CRT4) בפס נפרד
function timelineHtml(indexes) {
  var events = indexes.filter(function(i) {
    var r = DATA.records[i];
    // [Task #295 שלב 2] על הציר — רק אירועים בחלון הזמן (גם אלרגיה ואיבר שהוסר, שמוצגים על הדמות בכל טווח)
    return r.eventTs && r.certainty.code !== BACKGROUND_CERTAINTY && inRange(r.eventTs);
  });
  var background = indexes.filter(function(i) { return DATA.records[i].certainty.code === BACKGROUND_CERTAINTY; });
  // [Task #295 שלב 2] רשומות בלי תאריך — אין להן מקום על הציר; מספרן מוצג בקצה הציר
  var undatedN = indexes.filter(function(i) {
    var r = DATA.records[i];
    return isUndated(r.eventTs) && r.certainty.code !== BACKGROUND_CERTAINTY;
  }).length;
  var undatedTxt = undatedN ? '<text x="30" y="16" font-size="13" fill="#7b1fa2" direction="rtl" text-anchor="end">ללא תאריך (' + undatedN + ')</text>' : '';
  if (!events.length && !background.length) {
    return '<div class="timeline"><div class="empty">אין אירועים מתוארכים' + (undatedN ? ' · ללא תאריך (' + undatedN + ')' : '') + '</div></div>';
  }
  var W = 1000, X0 = 30, X1 = 940;
  var ts = events.map(function(i) { return DATA.records[i].eventTs; });
  var minY = new Date(ts.length ? Math.min.apply(null, ts) : Date.now()).getFullYear();
  var maxY = new Date(ts.length ? Math.max.apply(null, ts) : Date.now()).getFullYear() + 1;
  var t0 = new Date(minY, 0, 1).getTime(), t1 = new Date(maxY, 0, 1).getTime();
  function xOf(t) { return X0 + (t - t0) / (t1 - t0) * (X1 - X0); }
  var step = Math.max(1, Math.ceil((maxY - minY) / 14));
  var svg = '<svg viewBox="0 0 ' + W + ' 96" xmlns="http://www.w3.org/2000/svg">' +
    '<line x1="' + X0 + '" y1="40" x2="' + (X1 + 30) + '" y2="40" stroke="#90a4ae" stroke-width="2"/>' +
    '<path d="M' + (X1 + 30) + ' 34 L' + (X1 + 42) + ' 40 L' + (X1 + 30) + ' 46 Z" fill="#90a4ae"/>' +
    '<text x="' + (X1 + 50) + '" y="45" font-size="16" fill="#5b6b73" font-style="italic">t</text>' + undatedTxt;
  for (var y = minY; y <= maxY; y += step) {
    var x = xOf(new Date(y, 0, 1).getTime());
    svg += '<line x1="' + x + '" y1="34" x2="' + x + '" y2="46" stroke="#90a4ae"/>' +
           '<text x="' + x + '" y="62" font-size="13" fill="#78909c" text-anchor="middle">' + y + '</text>';
  }
  var stack = {};
  events.forEach(function(i) {
    var r = DATA.records[i];
    var lvl = stack[r.eventDate] || 0;
    stack[r.eventDate] = lvl + 1;
    svg += '<circle data-i="' + i + '" cx="' + xOf(r.eventTs).toFixed(1) + '" cy="' + (40 - lvl * 11) +
      '" r="7" fill="' + sevColor(r.severity.code) + '" stroke="#fff" stroke-width="1.5"><title>' + esc(dotDate(r.eventDate) + " · " + eventAbbr(r.eventCode) +
      (r.findingTerm ? " · " + r.findingTerm : "")) + '</title></circle>';
  });
  if (background.length) {
    svg += '<g class="lane" id="bgLane"><rect x="' + X0 + '" y="72" width="' + (X1 - X0) + '" height="20" rx="10" fill="#cfd8dc"/>' +
      '<text x="' + ((X0 + X1) / 2) + '" y="87" font-size="13" fill="#37474f" text-anchor="middle">HX (' + background.length + ')</text></g>';
  }
  return '<div class="timeline">' + svg + '</svg></div>';
}

// ── [Task #269] שכבת מעבדה חריגה על הדמות + קישור מטרה ↔ ייחוס ──
// סמן מעבדה: בדיקה שהתוצאה האחרונה שלה חריגה (H/L/A), במיקום איבר המטרה (שיוך מהשרת:
// קוד הבדיקה ← פאנל ← מערכת). בלי מיקום — בפס "מערכתי". בחירת סמן (רשומות או מעבדה) —
// קו מקווקו לכל איבר ייחוס ועיגול חלול עליו; ייחוס בלי מיקום — ברשימה בלבד.
// בדיקות עם אותו איבר מטרה — סמן אחד עם מונה (כמו קבוצות הרשומות), כדי שלא ייערמו.
// הפונקציות משותפות — ישמשו גם לתצוגת גוף בלשונית מעבדה (#250).
function organPoint(code) {
  var p = S17_ORGAN_POS[code] || S17_ORGAN_POS[(code || "").substring(0, 5)];
  return p ? (p.c || p.r || p.l || null) : null;
}
function organLabel(code) {
  var name = (DATA.organNames || {})[code] || (DATA.systemNames || {})[(code || "").substring(0, 5)] || "";
  return code + (name ? " " + name : "");
}
function labMatchesFilter(t) {
  if (state.filterValue === "ALL") return true;
  var sys = (t.organ || t.system || "").substring(0, 5);
  if (state.filterType === "system") return sys === state.filterValue;
  var rule = (DATA.specialtyFilter || {})[state.filterValue];
  if (!rule) return false;
  if (rule.all) return true;
  return (rule.systems || []).indexOf(sys) !== -1;
}
function labLayerTests() {
  return labTestsView().filter(function(t) {   // [Task #295 שלב 2] בחלון הזמן
    return t.points.length && isAbnormal(lastPoint(t)) && labMatchesFilter(t);
  });
}
function labGroups(tests) {
  var byOrgan = {}, out = [];
  tests.forEach(function(t) {
    var k = "L:" + (t.organ || t.system || "?");
    if (!byOrgan[k]) { byOrgan[k] = { key: k, organ: t.organ || t.system || "", pt: organPoint(t.organ), tests: [] }; out.push(byOrgan[k]); }
    byOrgan[k].tests.push(t);
  });
  return out;
}
function labMarkHtml(g, style) {
  var flags = g.tests.map(function(t) { return lastPoint(t).flag; });
  var flag = flags.indexOf("H") !== -1 ? "H" : flags.indexOf("A") !== -1 ? "A" : flags[0];
  return '<div class="marker gmark lmark' + (state.selectedGroup === g.key ? " sel" : "") +
    '" data-key="' + esc(g.key) + '"' + (style ? ' style="' + style + '"' : '') +
    ' title="' + esc(g.tests.map(function(t) { var p = lastPoint(t);
      return t.name + " · " + fmtNum(p.v) + " " + (t.unit || ""); }).join("\n")) + '">' +
    '<span class="lab" style="background:' + (FLAG_COLOR[flag] || "#9aa6ab") + '">' + esc(flag) + '</span>' +
    (g.tests.length > 1 ? '<span class="cnt">' + g.tests.length + '</span>' : '') + '</div>';
}
function linkOverlaySvg(from, codes) {
  var vb = BODY_VIEW, out = "";
  codes.forEach(function(code) {
    var to = organPoint(code);
    if (!to || !from) return;
    out += '<line x1="' + from[0] + '" y1="' + from[1] + '" x2="' + to[0] + '" y2="' + to[1] + '"/>' +
           '<circle cx="' + to[0] + '" cy="' + to[1] + '" r="16"><title>' + esc(organLabel(code)) + '</title></circle>';
  });
  return out ? '<svg class="linksvg" viewBox="' + vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h +
               '" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' + out + '</svg>' : "";
}
function secondaryHtml(codes) {
  if (!codes.length) return "";
  return '<div class="refs"><span class="ttl">ייחוס</span>' + codes.map(function(code) {
    return '<span class="ref' + (organPoint(code) ? "" : " nopos") + '">' + esc(organLabel(code)) + '</span>';
  }).join("") + '</div>';
}
function labRefs(g) {
  var refs = [];
  g.tests.forEach(function(t) {
    (t.secondary || []).forEach(function(c) { if (refs.indexOf(c) === -1) refs.push(c); }); });
  return refs;
}
function labSelHtml(g) {
  return '<div class="recs"><div class="ttl">מעבדה · ' + g.tests.length + '</div>' +
    '<div class="refs"><span class="ttl">מטרה</span><span class="ref">' + esc(organLabel(g.organ)) + '</span></div>' +
    secondaryHtml(labRefs(g)) +
    g.tests.map(function(t) {
      var p = lastPoint(t);
      return '<div class="rec labrec" data-key="' + esc(t.key) + '" title="פתח בלשונית מעבדה">' +
        '<span class="lab" style="background:' + (FLAG_COLOR[p.flag] || "#9aa6ab") + '">' + esc(p.flag) + '</span>' +
        '<span class="d">' + esc(dotDate(p.date)) + '</span>' +
        '<span><b>' + esc(t.name) + '</b> ' + esc(fmtNum(p.v)) + ' ' + esc(t.unit || "") +
        ' <small>' + esc(PANEL_ABBR[t.panel] || t.panel || "") + '</small></span>' +
        vmark(p.verified) +
        ((t.secondary || []).length ? '<small>→ ' + esc(t.secondary.join(", ")) + '</small>' : '') + '</div>';
    }).join("") + '<div class="refs"><span class="ttl">לחיצה על בדיקה — פתיחה בלשונית מעבדה</span></div></div>';
}

function renderHistory(card) {
  var indexes = filteredIndexes();
  var groups  = buildGroups(indexes);
  var placed  = groups.filter(function(g) { return g.pt; }).sort(function(a, b) { return a.pt[1] - b.pt[1]; });
  var sys     = groups.filter(function(g) { return !g.pt; });

  // [Task #269] שכבת מעבדה חריגה — כבויה כברירת מחדל
  var allLab  = labLayerTests();
  var labs    = state.labLayer ? labGroups(allLab) : [];
  var labPlaced = labs.filter(function(g) { return g.pt; });
  var labSys    = labs.filter(function(g) { return !g.pt; });

  var used = [], marks = "", shown = {};
  placed.forEach(function(g) {
    var xy = layoutPoint(g.pt, used); shown[g.key] = xy; marks += groupMarkHtml(g, pctPos(xy)); });
  labPlaced.forEach(function(g) {
    var xy = layoutPoint(g.pt, used); shown[g.key] = xy; marks += labMarkHtml(g, pctPos(xy)); });

  var sel = groups.filter(function(g) { return g.key === state.selectedGroup; })[0];
  var selLab = labs.filter(function(g) { return g.key === state.selectedGroup; })[0];
  var listPart = "", refs = [];
  if (sel) {
    var first = DATA.records[sel.items[0]];
    sel.items.forEach(function(i) {
      (DATA.records[i].secondary || []).forEach(function(c) { if (refs.indexOf(c) === -1) refs.push(c); }); });
    listPart = recListHtml((sel.pt ? (first.organ.code || first.systemCode) : (first.systemCode || "")) +
                           " · " + sel.items.length, sel.items) + secondaryHtml(refs);
  } else if (selLab) {
    refs = labRefs(selLab);
    listPart = labSelHtml(selLab);
  } else if (state.showBackground) {
    listPart = recListHtml("HX", indexes.filter(function(i) {
      return DATA.records[i].certainty.code === BACKGROUND_CERTAINTY; }));
  }
  var links = (sel || selLab) ? linkOverlaySvg(shown[state.selectedGroup] || null, refs) : "";

  // [Task #260 סבב 5] שמירת מיקום הגלילה של העמודה (פתיחת אריח באזור "מה היה" בונה את הלשונית מחדש)
  var oldList = card.querySelector(".hlist");
  var keepTop = oldList ? oldList.scrollTop : 0;
  card.innerHTML =
    '<div class="main"><div class="list hlist">' + filterButtonsHtml() +
      '<label class="labtoggle"><input type="checkbox" id="labLayer"' + (state.labLayer ? " checked" : "") +
        '> מעבדה חריגה (' + allLab.length + ')</label>' +
      (indexes.length ? '' : '<div class="empty">אין רשומות בסינון זה</div>') +
      ((sys.length || labSys.length) ? '<div class="systemic"><div class="ttl">מערכתי</div><div class="srow">' +
        sys.map(function(g) { return groupMarkHtml(g, ""); }).join("") +
        labSys.map(function(g) { return labMarkHtml(g, ""); }).join("") + '</div></div>' : '') +
      listPart + histSummaryHtml() +
    '</div>' +
    '<div class="bodywrap"><div class="bodybox hbody">' + bodySvg() + links +
      '<span class="sidelbl" style="left:4%">R</span><span class="sidelbl" style="right:4%">L</span>' +
      marks + '</div></div></div>' +
    timelineHtml(indexes) + legendHtml(true);

  var newList = card.querySelector(".hlist");
  if (newList && keepTop) newList.scrollTop = keepTop;
  bindTileToggles(card);
  // אירועים
  Array.prototype.forEach.call(card.querySelectorAll('input[name="ftype"]'), function(el) {
    el.onchange = function() {
      state.filterType = el.value; state.filterValue = "ALL";
      state.selectedGroup = null; state.showBackground = false; render();
    };
  });
  Array.prototype.forEach.call(card.querySelectorAll(".fbtn"), function(el) {
    el.onclick = function() {
      state.filterValue = el.getAttribute("data-code");
      state.selectedGroup = null; state.showBackground = false; render();
    };
  });
  Array.prototype.forEach.call(card.querySelectorAll(".gmark"), function(el) {
    el.onclick = function() {
      var key = el.getAttribute("data-key");
      state.selectedGroup = state.selectedGroup === key ? null : key;
      state.showBackground = false; render();
    };
  });
  Array.prototype.forEach.call(card.querySelectorAll(".rec, .timeline circle"), function(el) {
    if (el.classList.contains("labrec")) return;
    el.onclick = function() { openRecord(Number(el.getAttribute("data-i"))); };
  });
  var lane = card.querySelector("#bgLane");
  if (lane) lane.onclick = function() {
    state.selectedGroup = null; state.showBackground = !state.showBackground; render();
  };
  // [Task #269] מתג השכבה ומעבר מבדיקה מסומנת ללשונית מעבדה
  var lb = card.querySelector("#labLayer");
  if (lb) lb.onchange = function() {
    state.labLayer = lb.checked;
    if (!lb.checked && /^L:/.test(state.selectedGroup || "")) state.selectedGroup = null;
    render();
  };
  Array.prototype.forEach.call(card.querySelectorAll(".labrec"), function(el) {
    el.onclick = function() {
      var t = selLab.tests.filter(function(x) { return x.key === el.getAttribute("data-key"); })[0];
      if (!t) return;
      state.labPanel = t.panel || ""; state.labAbnormalOnly = false; state.labOpen = t.key;
      setMode("lab");
    };
  });
}

// ══════════════════════════════════════════════════════════════════
// [שלב 3] לשונית מעבדה — כרטיס לכל פאנל, שורה לכל בדיקה: שם בינלאומי, קו מגמה
// על רקע הטווח התקין, ערך אחרון + יחידה, סימון H/L/A. לחיצה — גרף מפורט.
// ══════════════════════════════════════════════════════════════════

// קיצור בינלאומי לפאנל — לפי קוד הפאנל בלבד
var PANEL_ABBR = {
  "PNL-L00": "OTHER", "PNL-L01": "CBC", "PNL-L02": "CHEM", "PNL-L03": "RENAL", "PNL-L04": "LFT",
  "PNL-L05": "LIPIDS", "PNL-L06": "GLYCEMIC", "PNL-L07": "THYROID", "PNL-L08": "IRON", "PNL-L09": "COAG",
  "PNL-L10": "INFLAM", "PNL-L11": "TUMOR MARKERS", "PNL-L12": "URINE", "PNL-L13": "STOOL",
  "PNL-L14": "SEROLOGY", "PNL-L15": "VITAMINS", "PNL-L16": "VITALS"
};
var PANEL_ORDER = ["PNL-L16", "PNL-L01", "PNL-L02", "PNL-L03", "PNL-L04", "PNL-L06", "PNL-L05", "PNL-L07",
                   "PNL-L08", "PNL-L09", "PNL-L10", "PNL-L15", "PNL-L11", "PNL-L14", "PNL-L12", "PNL-L13", "PNL-L00"];
var FLAG_COLOR = { H: "#d32f2f", A: "#d32f2f", L: "#1565c0", N: "#2e9d4a" };

function panelAbbr(code) { return PANEL_ABBR[code] || code || "OTHER"; }
function lastPoint(t) { return t.points[t.points.length - 1]; }
function isAbnormal(p) { return p && (p.flag === "H" || p.flag === "L" || p.flag === "A"); }
function fmtNum(v) { return (v === null || v === undefined) ? "" : String(Math.round(v * 100) / 100); }

// [Task #295 שלב 3] "ישן" — התוצאה האחרונה נמדדה לפני יותר מ-12 חודשים (לפי היום, לא לפי הטווח)
function isOldPoint(p) {
  if (!p || isUndated(p.ts)) return false;
  var d = new Date();
  return p.ts < new Date(d.getFullYear() - 1, d.getMonth(), d.getDate()).getTime();
}
function oldChip(p) {
  return '<span class="chip old" title="התוצאה האחרונה: ' + esc(dotDate(p.date)) + ' — לפני יותר מ-12 חודשים">ישן</span>';
}

// קו מגמה: [Task #295 שלב 3] מיקום אופקי לפי התאריך (ציר זמן אמיתי). נקודה בלי תאריך — בקצה, עיגול סגול,
// בלי חיבור לקו. רקע ירוק בגובה הטווח התקין האחרון. בגרף המפורט — תוויות תאריך וערך צפופות מדי מדלגות
// (העדיפות לנקודות החדשות).
function trendSvg(t, W, H, withAxis, hlFile) {
  var pts = t.points.filter(function(p) { return p.v !== null; });
  if (!pts.length) return '<svg viewBox="0 0 ' + W + ' ' + H + '"></svg>';
  var dated = pts.filter(function(p) { return !isUndated(p.ts); });
  var undated = pts.filter(function(p) { return isUndated(p.ts); });
  var last = lastPoint(t);
  var vals = pts.map(function(p) { return p.v; });
  if (last.low !== null) vals.push(last.low);
  if (last.high !== null) vals.push(last.high);
  var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
  if (mx === mn) { mx += 1; mn -= 1; }
  var pad = withAxis ? 44 : 6, top = withAxis ? 26 : 4, bot = withAxis ? 22 : 4;
  function yOf(v) { return top + (mx - v) / (mx - mn) * (H - top - bot); }
  var tss = dated.map(function(p) { return p.ts; });
  var tMin = tss.length ? Math.min.apply(null, tss) : 0, tMax = tss.length ? Math.max.apply(null, tss) : 0;
  var gap = withAxis ? 70 : 8;                              // מרווח לנקודות בלי תאריך בקצה הימני
  var xEnd = undated.length ? W - pad - gap * undated.length : W - pad;
  function xOfPt(p) {
    var u = undated.indexOf(p);
    if (u !== -1) return W - pad - gap * (undated.length - 1 - u);
    return tMax === tMin ? (dated.length && !undated.length ? W / 2 : pad) : pad + (p.ts - tMin) / (tMax - tMin) * (xEnd - pad);
  }
  var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
  if (last.low !== null || last.high !== null) {
    var y1 = yOf(last.high !== null ? last.high : mx), y2 = yOf(last.low !== null ? last.low : mn);
    svg += '<rect x="0" y="' + y1.toFixed(1) + '" width="' + W + '" height="' + Math.max(1, y2 - y1).toFixed(1) +
           '" fill="#e9f6ec"/>';
  }
  if (dated.length > 1) {
    svg += '<polyline fill="none" stroke="#90a4ae" stroke-width="1.5" points="' +
           dated.map(function(p) { return xOfPt(p).toFixed(1) + "," + yOf(p.v).toFixed(1); }).join(" ") + '"/>';
  }
  // תוויות (בגרף המפורט): מהחדשה לישנה — תווית שצפופה מדי לתווית שכבר הוצבה מדלגת
  var showDate = {}, showVal = {};
  if (withAxis) {
    var keptD = [], keptV = [];
    var order = undated.map(function(p) { return pts.indexOf(p); });   // קודם נקודות בלי תאריך, אחר כך מהחדשה לישנה
    for (var j = pts.length - 1; j >= 0; j--) if (order.indexOf(j) === -1) order.push(j);
    order.forEach(function(k) {
      var x = xOfPt(pts[k]), y = yOf(pts[k].v);
      if (keptD.every(function(d) { return Math.abs(d - x) >= 64; })) { showDate[k] = true; keptD.push(x); }
      if (keptV.every(function(v) { return Math.abs(v[0] - x) >= 30 || Math.abs(v[1] - y) >= 14; })) { showVal[k] = true; keptV.push([x, y]); }
    });
  }
  pts.forEach(function(p, k) {
    var hl = hlFile && p.file === hlFile;
    var nd = isUndated(p.ts);
    var x = xOfPt(p).toFixed(1);
    svg += '<circle cx="' + x + '" cy="' + yOf(p.v).toFixed(1) + '" r="' + (withAxis ? 5 : 3.2) +
      '" fill="' + (FLAG_COLOR[p.flag] || "#9aa6ab") + '"' +
      (hl ? ' stroke="#1f2a30" stroke-width="2"' : nd ? ' stroke="#7b1fa2" stroke-width="2" stroke-dasharray="2 1.5"' : '') + '><title>' +
      esc((nd ? "ללא תאריך" : dotDate(p.date)) + " · " + fmtNum(p.v) + " " + (t.unit || "")) + '</title></circle>';
    if (withAxis) {
      if (showVal[k]) {
        svg += '<text x="' + x + '" y="' + (yOf(p.v) - 9).toFixed(1) + '" font-size="11" text-anchor="middle" fill="#36464e">' +
               esc(fmtNum(p.v)) + '</text>';
      }
      if (showDate[k]) {
        svg += '<text x="' + x + '" y="' + (H - 6) + '" font-size="11" text-anchor="middle" fill="' + (nd ? "#7b1fa2" : "#78909c") + '">' +
               esc(nd ? "ללא תאריך" : dotDate(p.date)) + '</text>';
      }
    }
  });
  return svg + '</svg>';
}

// [3ב] בדיקה ששייכת למסמך המודגש (השורה שסומנה בגליון)
function hasFile(t, file) {
  return !!file && t.points.some(function(p) { return p.file === file; });
}

// [3ב] שורת אריחים (פאנל לכל אריח: קיצור, אייקון מערכת, מספר בדיקות, חריגים) +
// בדיקות הפאנל הפתוח. "חריגים בלבד" — בכל הפאנלים יחד.
// [Task #250] דמות גוף משמאל (מתג "דמות גוף", פתוח כברירת מחדל): כל הבדיקות שהתוצאה האחרונה שלהן
// חריגה, מקובצות לפי איבר המטרה (labGroups, משותף עם לשונית היסטוריה); בלי מיקום — פס "מערכתי".
// פאנל פתוח — סמני הפאנל מלאים והשאר מעומעמים; "חריגים בלבד" — כולם מלאים. לחיצה על סמן בוחרת איבר:
// הרשימה מצטמצמת לבדיקות האיבר, קו מקווקו לאיברי הייחוס; בדיקה אחת — הגרף המפורט נפתח מיד.
// סינון המערכות/התמחויות של לשונית היסטוריה לא חל כאן.
function renderLab(card) {
  var lab = { tests: labTestsView() };   // [Task #295 שלב 2] הבדיקות בחלון הזמן (בלי טווח — הכול)
  if (!lab.tests.length && rangeActive()) { card.innerHTML = '<div class="empty">אין בדיקות מעבדה בטווח הנבחר</div>'; return; }
  var present = {};
  lab.tests.forEach(function(t) { present[t.panel] = true; });
  var panels = PANEL_ORDER.filter(function(c) { return present[c]; });
  Object.keys(present).forEach(function(c) { if (panels.indexOf(c) === -1) panels.push(c); });

  function panelTests(pc) { return lab.tests.filter(function(t) { return t.panel === pc; }); }
  function abnCount(pc) { return panelTests(pc).filter(function(t) { return isAbnormal(lastPoint(t)); }).length; }

  if (state.labPanel && panels.indexOf(state.labPanel) === -1) state.labPanel = "";   // [Task #295] פאנל שלא נשאר בטווח
  // פאנל פתיחה: זה שמכיל את המסמך המודגש, אחרת זה עם הכי הרבה חריגים
  if (!state.labPanel) {
    var hlPanel = panels.filter(function(pc) {
      return panelTests(pc).some(function(t) { return hasFile(t, state.labHighlight); }); })[0];
    var best = panels.slice().sort(function(a, b) { return abnCount(b) - abnCount(a); })[0];
    state.labPanel = hlPanel || best || "";
  }

  // [Task #250] קבוצות האיברים של כל הבדיקות החריגות (בלי סינון לשונית היסטוריה)
  var abnTests = lab.tests.filter(function(t) { return t.points.length && isAbnormal(lastPoint(t)); });
  var groups = labGroups(abnTests);
  var selOrg = groups.filter(function(g) { return g.key === state.labOrgan; })[0];
  // בחירת איבר ישנה — מתבטלת אם האיבר כבר לא קיים, או אם נפתחה בדיקה שאינה שלו (מעבר מלשונית היסטוריה)
  if (!selOrg || (state.labOpen && !selOrg.tests.some(function(t) { return t.key === state.labOpen; }))) {
    state.labOrgan = ""; selOrg = null;
  }

  var html = '<div class="labbar"><label><input type="checkbox" id="labAbn"' +
    (state.labAbnormalOnly ? " checked" : "") + '> חריגים בלבד (בתוצאה האחרונה, בכל הפאנלים)</label>' +
    '<span class="tile bodybtn" id="labBody" title="פתיחה/סגירה של דמות הגוף">🧍 ' +
      (state.labBody ? "הסתר דמות" : "הצג דמות") + '</span>' +
    (selOrg ? '<span class="orgchip" id="labOrgClear" title="ביטול בחירת האיבר">איבר: ' +
      esc(organLabel(selOrg.organ)) + ' ✕</span>' + secondaryHtml(labRefs(selOrg)) : '') + '</div>';

  html += '<div class="tiles">' + panels.map(function(pc) {
    var pt = panelTests(pc), abn = abnCount(pc);
    var sysIcon = pt.map(function(t) { return t.system; }).filter(function(k) { return DATA.icons[k]; })[0];
    var hl = pt.some(function(t) { return hasFile(t, state.labHighlight); });
    return '<span class="tile' + (!state.labAbnormalOnly && !selOrg && state.labPanel === pc ? " active" : "") +
      (hl ? " hl" : "") + '" data-panel="' + esc(pc) + '">' + iconImg(sysIcon) + '<b>' + esc(panelAbbr(pc)) + '</b>' +
      '<span class="n">' + pt.length + '</span>' + (abn ? '<span class="abn">' + abn + '</span>' : '') + '</span>';
  }).join("") + '</div>';

  var tests = selOrg ? selOrg.tests
    : state.labAbnormalOnly ? abnTests
    : panelTests(state.labPanel);

  var listHtml = "";
  if (!tests.length) {
    listHtml = '<div class="empty">אין בדיקות בסינון זה</div>';
  } else {
    listHtml = '<div class="tgrid">';
    tests.forEach(function(t) {
      var lp = lastPoint(t);
      var valText = lp.v !== null ? fmtNum(lp.v) : (lp.value || "");
      var hl = hasFile(t, state.labHighlight);
      listHtml += '<div class="trow' + (hl ? " hl" : "") + '" data-key="' + esc(t.key) + '">' +
        '<span class="tn" title="' + esc((t.loinc ? "LOINC " + t.loinc : "") + " · " + panelAbbr(t.panel) +
          (t.specimen ? " · " + t.specimen : "")) + '">' +
          esc(t.name) + vmark(lp.verified) + '</span>' +
        trendSvg(t, 100, 26, false, state.labHighlight) +
        '<span class="tv">' + esc(valText) + ' <small>' + esc(t.unit || "") + '</small>' +
          (isOldPoint(lp) ? ' ' + oldChip(lp) : '') +   // [Task #295 שלב 3] ישן
          (lp.low !== null || lp.high !== null ? ' <small>(' + esc(fmtNum(lp.low)) + '–' + esc(fmtNum(lp.high)) + ')</small>' : '') + '</span>' +
        '<span class="tf ' + esc(lp.flag) + '">' + (isAbnormal(lp) ? esc(lp.flag) : "") + '</span></div>';
      if (state.labOpen === t.key) {
        listHtml += '<div class="tdetail">' + trendSvg(t, 900, 150, true, state.labHighlight) +
          t.points.filter(function(p) { return p.url; }).map(function(p) {
            return '<a href="' + esc(p.url) + '" target="_blank">' + esc(dotDate(p.date)) + '</a>';
          }).join(" · ") + '</div>';
      }
    });
    listHtml += '</div>';
  }

  // [Task #250] דמות הגוף עם הסמנים
  function bodyMark(g, style) {
    var flags = g.tests.map(function(t) { return lastPoint(t).flag; });
    var flag = flags.indexOf("H") !== -1 ? "H" : flags.indexOf("A") !== -1 ? "A" : flags[0];
    var dim = !selOrg && !state.labAbnormalOnly && !g.tests.some(function(t) { return t.panel === state.labPanel; });
    return '<div class="marker gmark lmark lbmark' + (dim ? " dim" : "") + (selOrg && selOrg.key === g.key ? " sel" : "") +
      '" data-org="' + esc(g.key) + '"' + (style ? ' style="' + style + '"' : '') +
      ' title="' + esc(organLabel(g.organ) + "\n" + g.tests.map(function(t) { var p = lastPoint(t);
        return t.name + " · " + fmtNum(p.v) + " " + (t.unit || ""); }).join("\n")) + '">' +
      '<span class="lab" style="background:' + (FLAG_COLOR[flag] || "#9aa6ab") + '">' + esc(flag) + '</span>' +
      (g.tests.length > 1 ? '<span class="cnt">' + g.tests.length + '</span>' : '') + '</div>';
  }
  var bodyHtml = "";
  if (state.labBody) {
    var used = [], marks = "", shown = {};
    groups.filter(function(g) { return g.pt; }).sort(function(a, b) { return a.pt[1] - b.pt[1]; })
      .forEach(function(g) { var xy = layoutPoint(g.pt, used); shown[g.key] = xy; marks += bodyMark(g, pctPos(xy)); });
    var noPos = groups.filter(function(g) { return !g.pt; });
    var links = selOrg ? linkOverlaySvg(shown[selOrg.key] || null, labRefs(selOrg)) : "";
    bodyHtml = '<div class="bodywrap"><div class="bodybox lbody">' + bodySvg() + links +
      '<span class="sidelbl" style="left:4%">R</span><span class="sidelbl" style="right:4%">L</span>' +
      marks + '</div>' +
      (noPos.length ? '<div class="systemic"><div class="ttl">מערכתי</div><div class="srow">' +
        noPos.map(function(g) { return bodyMark(g, ""); }).join("") + '</div></div>' : '') + '</div>';
  }
  html += state.labBody ? '<div class="labmain"><div>' + listHtml + '</div>' + bodyHtml + '</div>' : listHtml;

  html += '<div class="legend"><span><span class="tf H" style="padding:0 5px">H</span> גבוה</span>' +
    '<span><span class="tf L" style="padding:0 5px">L</span> נמוך</span>' +
    '<span><span style="display:inline-block;width:22px;height:10px;background:#e9f6ec;vertical-align:middle"></span> טווח תקין</span>' +
    '<span><span class="vchk">✓</span> אומת מול המסמך</span>' +
    (state.labBody ? '<span><span class="lnk"></span> איבר ייחוס (בבחירת סמן)</span>' : '') +
    (state.labHighlight ? '<span><span style="display:inline-block;width:22px;height:10px;background:#fff8d6;vertical-align:middle"></span> המסמך שנבחר</span>' : '') +
    '</div>';
  card.innerHTML = html;

  var abnBox = card.querySelector("#labAbn");
  if (abnBox) abnBox.onchange = function() {
    state.labAbnormalOnly = abnBox.checked; state.labOpen = null; state.labOrgan = ""; render();
  };
  var bodyBox = card.querySelector("#labBody");
  if (bodyBox) bodyBox.onclick = function() { state.labBody = !state.labBody; state.labOrgan = ""; render(); };
  var orgClear = card.querySelector("#labOrgClear");
  if (orgClear) orgClear.onclick = function() { state.labOrgan = ""; state.labOpen = null; render(); };
  Array.prototype.forEach.call(card.querySelectorAll("[data-panel]"), function(el) {
    el.onclick = function() {
      state.labPanel = el.getAttribute("data-panel"); state.labAbnormalOnly = false; state.labOpen = null;
      state.labOrgan = ""; render();
    };
  });
  Array.prototype.forEach.call(card.querySelectorAll(".lbmark"), function(el) {
    el.onclick = function() {
      var key = el.getAttribute("data-org");
      var g = groups.filter(function(x) { return x.key === key; })[0];
      if (!g || state.labOrgan === key) { state.labOrgan = ""; state.labOpen = null; }
      else { state.labOrgan = key; state.labOpen = g.tests.length === 1 ? g.tests[0].key : null; }
      render();
    };
  });
  Array.prototype.forEach.call(card.querySelectorAll(".trow"), function(el) {
    el.onclick = function() {
      var k = el.getAttribute("data-key");
      state.labOpen = state.labOpen === k ? null : k;
      render();
    };
  });
}

// ── [שלב 4] לשונית "מצב נוכחי" — קודים בלבד; כותרות ותוויות בעברית ──
var INS_ABBR = { INS00: "הערה", INS01: "מעקב", INS02: "הפניה", INS03: "בדיקה", INS04: "פעולה",
                 INS05: "תרופה", INS06: "תזונה", INS07: "אורח חיים", INS08: "הגבלה", INS09: "מנהלי" };
var KIND_ABBR = { "משימה": "משימה", "מתמשכת": "מתמשכת" };
var ZONE_LABEL = { CHRONIC: "כרוניות", TEMP: "זמניות", PRN: "לפי הצורך (PRN)", UNCLASSIFIED: "לא מסווגות",
                   ENDED: "הסתיימו" };
var TYPE_ZONE = { "כרוני": "CHRONIC", "לפי הצורך": "PRN" };
var ZONE_ORDER = ["CHRONIC", "TEMP", "PRN", "UNCLASSIFIED", "ENDED"];
var DAY_MS = 86400000;

function todayTs() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }

// אזור התרופה: הסתיימה (תאריך סיום עבר) / כרונית / לפי הצורך / זמנית (יש תאריך סיום) / לא מסווג
function medZone(m, today) {
  if (m.endTs && m.endTs < today) return "ENDED";
  if (TYPE_ZONE[m.type]) return TYPE_ZONE[m.type];
  if (m.endTs) return "TEMP";
  return "UNCLASSIFIED";
}

function doseText(m) {
  var parts = [];
  if (m.dose) parts.push(m.dose + (m.unit ? " " + m.unit.toLowerCase() : ""));
  if (m.perDay) parts.push("×" + m.perDay + " ביום");
  if (m.perWeek) parts.push(m.perWeek + " בשבוע");
  return parts.join(" · ");
}

function medRowHtml(m, today) {
  // טיפול עם תאריך סיום — פס התקדמות בשורה נוספת; אחרת "מאז" בעמודה צרה באותה שורה
  var sub = "", since = "";
  if (m.startTs && m.endTs && m.endTs > m.startTs) {
    var pct = Math.max(0, Math.min(100, (today - m.startTs) / (m.endTs - m.startTs) * 100));
    sub = dotDate(m.start) + '<span class="prog"><i style="width:' + pct.toFixed(0) + '%"></i></span>' + dotDate(m.end);
  } else if (m.start) {
    since = "מאז " + dotDate(m.start);
  }
  return '<div class="med' + (medZone(m, today) === "ENDED" ? " ended" : "") + '">' +
    '<span>' + iconImg(m.system) + '</span>' +
    '<span><span class="inn">' + esc(m.inn) + '</span>' + (m.atc ? '<span class="atc">' + esc(m.atc) + '</span>' : '') +
      vmark(m.verified) + '</span>' +
    '<span class="dose">' + esc(doseText(m)) + '</span>' +
    '<span class="since">' + esc(since) + '</span>' +
    (sub ? '<span class="sub">' + sub + '</span>' : '') + '</div>';
}

// [Task #252] אייקון ההנחיה: הראשי = סוג ההנחיה (INS00-INS09); אייקון המערכת כתג קטן בפינה — רק כשהמערכת
// ספציפית (לא SYS00). אין אייקון לסוג (למשל INS04) — אייקון המערכת כמו קודם.
function insIconHtml(x) {
  var main = iconImg(x.code);
  if (!main) return iconImg(x.system);
  var tag = (x.system && x.system !== "SYS00") ? iconImg(x.system) : "";
  return '<span class="insic">' + main + (tag ? '<span class="systag">' + tag + '</span>' : '') + '</span>';
}

function insRowHtml(x, today) {
  var dueCls = "", dueTxt = x.due ? dotDate(x.due) : "—";
  if (x.open && x.dueTs) {
    if (x.dueTs < today) dueCls = " over";
    else if (x.dueTs - today <= 30 * DAY_MS) dueCls = " soon";
  }
  return '<div class="ins' + (x.open ? "" : " done") + '">' +
    '<span>' + insIconHtml(x) + '</span>' +
    '<span class="k">' + esc(INS_ABBR[x.code] || x.code || "לא מקודד") + '</span>' +
    '<span>' + (KIND_ABBR[x.kind] ? '<span class="kchip">' + KIND_ABBR[x.kind] + '</span> ' : '') +
      esc(x.target || "") + ' <small style="color:#78909c">' + esc(dotDate(x.date)) + '</small>' +
      vmark(x.verified) + '</span>' +
    '<span class="due' + dueCls + '">' + (x.kind === "מתמשכת" && !x.due ? "∞" : esc(dueTxt)) + '</span></div>';
}

// [Task #271 ב1] תחומי התקציר הבינלאומי (IPS) של היסטוריה ורקע — אריח לכל תחום, לפי קוד האירוע
// (משפחת A9) ביומן_מצב_רפואי. שלושה מצבים: תועד (יש שורה שלא נשללה) | נשלל (כל השורות "נשלל") |
// לא תועד (אין שורות). היסטוריה משפחתית — שורה לכל קרוב, המונחים מופרדים בפסיק, בלי כפילויות.
var IPS_HX_DOMAINS = [{ code: "A9C", name: "חיסונים" }, { code: "A9D", name: "מכשור רפואי ושתלים" },
  { code: "A9B", name: "היסטוריה חברתית", hint: "עישון, אלכוהול" }, { code: "A9A", name: "היסטוריה משפחתית" }];
var HX_NEGATED = "נשלל";
var HX_REL_ORDER = ["אב", "אם", "אח", "אחות", "בן", "בת", "סב", "סבתא", "דוד", "דודה", "בן דוד", "בת דודה", "אחר"];

// פריט באריח: המונח הבינלאומי (או שם האבחנה מהקטלוג), סטטוס בסוגריים, ✓ אם אומת מול המסמך
function hxItemHtml(r) {
  return '<bdi>' + esc(r.findingTerm || r.diagnosis.name || "—") + '</bdi>' +
    (r.itemStatus ? ' (' + esc(r.itemStatus) + ')' : '') + vmark(r.verified);
}

function hxTileHtml(d, docs, keep) {
  // [Task #260 סבב 5] d.id — מזהה האריח (ברירת מחדל: קוד האירוע); keep — סינון שורות (פעיל / חלף)
  var id = d.id || d.code;
  var rows = DATA.records.filter(function(r) { return r.eventCode === d.code && (!keep || keep(r)); });
  // [Task #260 סבב 1] אריח בעמודת "רקע ומצב" — כותרת + תוכן עם גלילה פנימית (btileHtml)
  if (!rows.length) return btileHtml(id, d.name, notDocText(docs), "", "nd", d.hint);
  var negated = rows.every(function(r) { return r.itemStatus === HX_NEGATED; });
  var body = "";
  if (d.code === "A9A") {
    var byRel = {}, rels = [];
    rows.forEach(function(r) {
      var rel = r.relation || "לא צוין";
      if (!byRel[rel]) { byRel[rel] = { seen: {}, items: [] }; rels.push(rel); }
      var item = hxItemHtml(r);
      if (!byRel[rel].seen[item]) { byRel[rel].seen[item] = true; byRel[rel].items.push(item); }
    });
    rels.sort(function(a, b) {
      var ia = HX_REL_ORDER.indexOf(a), ib = HX_REL_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    body = rels.map(function(rel) {
      // המונחים באנגלית — משמאל לימין, כדי שהפסיקים והנקודות יופיעו במקומם
      return '<div class="hr"><b>' + esc(rel) + ':</b> <bdi dir="ltr">' + byRel[rel].items.join(", ") + '</bdi></div>';
    }).join("");
  } else {
    var seen = {};
    rows.forEach(function(r) {
      var item = hxItemHtml(r);
      if (!seen[item]) { seen[item] = true; body += '<div class="hr">' + item + '</div>'; }
    });
  }
  return btileHtml(id, d.name, negated ? HX_NEGATED : rows.length, body, negated ? "neg" : "", d.hint);
}

// ── [Task #260 סבב 1] עמודת "רקע ומצב" — אריחים זה מתחת לזה, לפי דרגת החשיבות בתקן IPS ──
// אריח סגור — שורת כותרת אחת (שם + מספר פריטים, או "לא תועד"). לחיצה על הכותרת פותחת או סוגרת;
// כמה אריחים פתוחים מתחלקים בגובה העמודה, כל אחד עם גלילה פנימית. ברירת מחדל: מדדים חיוניים פתוח.
function notDocText(docs) { return 'לא תועד' + (docs ? ' · נבדקו ' + docs + ' מסמכים' : ''); }

function btileHtml(id, name, n, body, cls, hint) {
  var open = !!body && !!(state.nowOpen && state.nowOpen[id]);
  var c = "btile" + (cls ? " " + cls : "") + (open ? " open" : "");
  return '<div class="' + c + '"' + (hint ? ' title="' + esc(hint) + '"' : '') + '>' +
    '<div class="ct"' + (body ? ' data-tile="' + esc(id) + '"' : '') + '>' +
      (body ? esc(name) : '<b>' + esc(name) + '</b>') +
      ((n !== "" && n !== null && n !== undefined) ? ' <span class="n">' + esc(String(n)) + '</span>' : '') +
      (body ? '<span class="ex">' + (open ? '▾' : '◂') + '</span>' : '') + '</div>' +
    (open ? '<div class="cb">' + body + '</div>' : '') + '</div>';
}

// [Task #260 סבב 5] פעיל מול היה: מצב נוכחי מציג רק את מה שפעיל עכשיו; כל מה שהיה — באזור "מה היה"
// בלשונית היסטוריה (אריחים שנפתחים ונסגרים, כמו בעמודת "מצב ברגע זה").
var NOW_MED_ZONES = ["CHRONIC", "TEMP", "PRN"];
function isActiveHx(r) { return r.itemStatus !== RESOLVED_STATUS && r.itemStatus !== HX_NEGATED; }
function isPastHx(r) { return r.itemStatus === RESOLVED_STATUS; }

// פתיחה וסגירה של אריח (data-tile) — משותף למצב נוכחי ולהיסטוריה
function bindTileToggles(card) {
  Array.prototype.forEach.call(card.querySelectorAll(".ct[data-tile]"), function(el) {
    el.onclick = function() {
      var id = el.getAttribute("data-tile");
      state.nowOpen = state.nowOpen || {};
      state.nowOpen[id] = !state.nowOpen[id];
      render();
    };
  });
  // מסמך באריח "אשפוזים וביקורים" — פתיחה במצב אירוע
  Array.prototype.forEach.call(card.querySelectorAll(".docrow[data-doc]"), function(el) {
    el.onclick = function() { docIndex = Number(el.getAttribute("data-doc")); setMode("event"); };
  });
}

// אזור "מה היה" בלשונית היסטוריה — סדר לפי פרקי התקן: ניתוחים | אשפוזים וביקורים | בעיות שחלפו |
// בעיות בלי סטטוס | תרופות שהסתיימו | תרופות בלי סוג טיפול | הנחיות שבוצעו | חיסונים | מכשור שהוסר |
// היסטוריה משפחתית. כל האריחים סגורים כברירת מחדל.
function histSummaryHtml() {
  var now = DATA.now || { meds: [], instructions: [] };
  var docs = now.docCount || 0, today = todayTs();
  function ltr(html) { return '<div style="direction:ltr">' + html + '</div>'; }
  function tile(id, name, list, rowFn, wrapLtr) {
    if (!list.length) return btileHtml(id, name, notDocText(docs), "", "nd");
    var body = list.map(rowFn).join("");
    return btileHtml(id, name, list.length, wrapLtr ? ltr(body) : body, "");
  }
  // ניתוחים ופעולות — שורות A6B, בלי כפילויות (מונח + איבר + תאריך), מהחדש לישן
  var seen = {};
  var procs = DATA.records.filter(function(r) { return r.eventCode === "A6B"; }).filter(function(r) {
    var k = (r.findingTerm || r.diagnosis.name || r.organ.name || "") + "|" + (r.organ.code || "") + "|" + (r.eventDate || "");
    if (seen[k]) return false; seen[k] = true; return true;
  }).sort(function(a, b) { return (b.eventTs || 0) - (a.eventTs || 0); });
  function procRow(r) {
    var term = r.findingTerm || r.diagnosis.name || r.organ.name || "—";
    return '<div class="vit"><span class="vn" title="' + esc(term) + '">' + esc(term) + '</span>' +
      '<span>' + sideChip(r.sideCode) + '</span>' +
      '<span class="vd">' + esc(dotDate(r.eventDate)) + vmark(r.verified) + '</span></div>';
  }
  // אשפוזים וביקורים — המסמכים (תאריך · מוסד · סוג); לחיצה פותחת במצב אירוע
  var docList = (DATA.docs || []).map(function(d, i) { return { d: d, i: i }; })
    .sort(function(a, b) { return (b.d.ts || 0) - (a.d.ts || 0); });
  function docRow(x) {
    var h = DATA.records[x.d.headIdx] || {};
    return '<div class="vit docrow" data-doc="' + x.i + '" title="פתח במצב אירוע">' +
      '<span class="vn" title="' + esc(x.d.issuer || "") + '">' + esc(x.d.issuer || "—") + '</span>' +
      '<span class="chip">' + esc(eventAbbr(h.eventCode)) + '</span>' +
      '<span class="vd">' + esc(dotDate(x.d.date)) + '</span></div>';
  }
  var bySt = probGroups();
  var medsEnded = now.meds.filter(function(m) { return medZone(m, today) === "ENDED"; });
  var medsUnknown = now.meds.filter(function(m) { return medZone(m, today) === "UNCLASSIFIED"; });
  var insDone = now.instructions.filter(function(x) { return !x.open; });
  return '<div class="hsum"><div class="ttl">מה היה</div>' +
    tile("H_PROC", "ניתוחים ופעולות", procs, procRow) +
    tile("H_DOCS", "אשפוזים וביקורים", docList, docRow) +
    tile("H_RES", "בעיות שחלפו או נשללו", bySt.RES, probRowHtml) +
    tile("H_NONE", "בעיות — סטטוס לא ידוע", bySt.NONE, probRowHtml) +
    tile("H_MEND", "תרופות שהסתיימו", medsEnded, function(m) { return medRowHtml(m, today); }, true) +
    tile("H_MUNK", "תרופות — סוג טיפול לא ידוע", medsUnknown, function(m) { return medRowHtml(m, today); }, true) +
    tile("H_INS", "הנחיות שבוצעו", insDone, function(x) { return insRowHtml(x, today); }, true) +
    hxTileHtml({ id: "H_A9C", code: "A9C", name: "חיסונים" }, docs) +
    hxTileHtml({ id: "H_A9D", code: "A9D", name: "מכשור ושתלים שהוסרו" }, docs, isPastHx) +
    hxTileHtml({ id: "H_A9A", code: "A9A", name: "היסטוריה משפחתית" }, docs) + '</div>';
}

// מדדים חיוניים — הערך האחרון של כל מדד מפאנל המדדים בלשונית המעבדה (PNL-L16)
var VITALS_PANEL = "PNL-L16";
function vitalsTileHtml(docs) {
  var tests = ((DATA.lab && DATA.lab.tests) || []).filter(function(t) {
    return t.panel === VITALS_PANEL && t.points.length;
  });
  if (!tests.length) return btileHtml("VIT", "מדדים חיוניים", notDocText(docs), "", "nd");
  var body = tests.map(function(t) {
    var p = lastPoint(t);
    var val = (p.v !== null && p.v !== undefined) ? fmtNum(p.v) : (p.value || "—");
    var ab = p.flag === "H" || p.flag === "L" || p.flag === "A";
    return '<div class="vit"><span class="vn" title="' + esc(t.fullName || t.name) + '">' + esc(t.name) + '</span>' +
      '<span class="vv' + (ab ? " ab" : "") + '">' + esc(val) + (ab ? " " + esc(p.flag) : "") +
        (t.unit ? ' <small>' + esc(t.unit) + '</small>' : '') + '</span>' +
      '<span class="vd">' + (isOldPoint(p) ? oldChip(p) + ' ' : '') + esc(dotDate(p.date)) + vmark(p.verified) + '</span></div>';   // [Task #295 שלב 3] ישן
  }).join("");
  return btileHtml("VIT", "מדדים חיוניים", tests.length, body, "");
}

// ניתוחים ופעולות — שורות קוד אירוע A6B ביומן_מצב_רפואי, מהחדש לישן, בלי כפילויות (מונח + איבר + תאריך)
function procTileHtml(docs) {
  var seen = {};
  var rows = DATA.records.filter(function(r) { return r.eventCode === "A6B"; }).filter(function(r) {
    var k = (r.findingTerm || r.diagnosis.name || r.organ.name || "") + "|" + (r.organ.code || "") + "|" + (r.eventDate || "");
    if (seen[k]) return false; seen[k] = true; return true;
  });
  if (!rows.length) return btileHtml("PROC", "ניתוחים ופעולות", notDocText(docs), "", "nd");
  rows.sort(function(a, b) { return (b.eventTs || 0) - (a.eventTs || 0); });
  var body = rows.map(function(r) {
    var term = r.findingTerm || r.diagnosis.name || r.organ.name || "—";
    return '<div class="vit"><span class="vn" title="' + esc(term) + '">' + esc(term) + '</span>' +
      '<span>' + sideChip(r.sideCode) + '</span>' +
      '<span class="vd">' + esc(dotDate(r.eventDate)) + vmark(r.verified) + '</span></div>';
  }).join("");
  return btileHtml("PROC", "ניתוחים ופעולות", rows.length, body, "");
}

// [Task #282] רשימת בעיות רפואיות (תקן IPS — Problem List) בלשונית מצב נוכחי: שורות אבחנה (משפחת
// אירוע A8) לפי המצב הקליני — פעילות | כרוניות | בהפוגה; חלפו/נשללו ולא סווגו — מקופלים ("הצג").
// אותה אבחנה ממסמכים שונים (אותו מונח ואותו איבר) — שורה אחת: התאריך האחרון, מספר האזכורים, והסטטוס
// מהשורה האחרונה שיש בה סטטוס. ✓ — כל השורות של הבעיה אומתו מול המסמך.
var PROB_ZONES = [{ st: "פעיל", name: "פעילות" }, { st: "כרוני", name: "כרוניות" }, { st: "בהפוגה", name: "בהפוגה" }];

function probRowHtml(g) {
  var r = g.rec;
  return '<div class="prob"><span class="pi">' + (iconImg(r.organ.code) || iconImg(r.systemCode)) + '</span>' +
    '<bdi class="pt">' + esc(r.findingTerm || r.diagnosis.name || "—") + '</bdi>' +
    (g.count > 1 ? '<span class="pc">×' + g.count + '</span>' : '') +
    '<span class="pd">' + esc(dotDate(r.eventDate)) + '</span>' + vmark(g.verified) + '</div>';
}

// [Task #260 סבב 5] קיבוץ האבחנות (A8) לפי מונח ואיבר, ומיון לפי המצב הקליני האחרון — משותף למצב נוכחי
// (פעילות | כרוניות | בהפוגה) ולהיסטוריה (חלפו או נשללו | סטטוס לא ידוע)
function probGroups() {
  var groups = {}, order = [];
  DATA.records.forEach(function(r) {
    if (!/^A8/.test(r.eventCode || "")) return;
    var k = (r.findingTerm || r.diagnosis.name || r.primaryDx || "").toLowerCase().trim() + "|" + (r.organ.code || r.systemCode || "");
    var g = groups[k];
    if (!g) { g = groups[k] = { rec: r, count: 0, status: "", statusTs: -Infinity, verified: true }; order.push(k); }
    g.count++;
    if ((r.eventTs || 0) > (g.rec.eventTs || 0)) g.rec = r;
    if (r.itemStatus && (r.eventTs || 0) >= g.statusTs) { g.status = r.itemStatus; g.statusTs = r.eventTs || 0; }
    if (!r.verified) g.verified = false;
  });
  var bySt = { "פעיל": [], "כרוני": [], "בהפוגה": [], RES: [], NONE: [] };
  order.forEach(function(k) {
    var g = groups[k], s = g.status;
    (bySt[s] || (s === "חלף" || s === "נשלל" ? bySt.RES : bySt.NONE)).push(g);
  });
  Object.keys(bySt).forEach(function(s) {
    bySt[s].sort(function(a, b) { return (b.rec.eventTs || 0) - (a.rec.eventTs || 0); });
  });
  return bySt;
}

// מצב נוכחי — רק בעיות פעילות, כרוניות ובהפוגה. חלפו/נשללו ובלי סטטוס — בלשונית היסטוריה
function probHtml(notDoc) {
  var bySt = probGroups();
  var html = PROB_ZONES.map(function(z) {
    var list = bySt[z.st];
    if (!list.length) return "";
    return '<div class="zone"><div class="zt">' + esc(z.name) + ' <span class="n">' + list.length + '</span></div>' +
      list.map(probRowHtml).join("") + '</div>';
  }).join("");
  return '<div class="probwrap"><div class="probstack">' +
    (html || '<div class="zone notdoc"><div class="nd">' + notDoc + '</div></div>') + '</div></div>';
}

function renderNow(card) {
  var now = DATA.now || { meds: [], instructions: [], atcNames: {} };
  var today = todayTs();
  // [Task #283] "לא תועד" — הבחנה בין "אין" לבין "לא תועד במסמכים", עם מספר המסמכים שנבדקו
  var docs = now.docCount || 0;
  var notDoc = 'לא תועדו' + (docs ? ' · נבדקו ' + docs + ' מסמכים' : '');

  // רצועת אלרגיות — מרשומות יומן המצב עם קוד אירוע A7*, החומר לפי קוד ATC
  var seen = {};
  var allergies = DATA.records.filter(function(r) { return /^A7/.test(r.eventCode || ""); }).filter(function(r) {
    var k = (r.eventCode || "") + "|" + (r.allergenCode || r.organ.code || "");
    if (seen[k]) return false; seen[k] = true; return true;
  });
  var html = '<div class="nowwrap">';
  // [Task #285] פס התראות קריטיות (תקן IPS — Alerts), בתוך פס האלרגיות: נגזר בתצוגה מנתונים קיימים —
  // אלרגיה/תגובה (A7*) | נוגד קרישה או טסיות (תרופה פעילה, ATC B01A) | איבר שהוסר (מצב איבר OST2) |
  // מכשור או שתל פעיל (A9D שלא חלף) | מחלה פעילה חמורה (אבחנה A8 "פעיל" בחומרה חמור/קריטי). בלי כפילויות.
  var alerts = allergies.map(function(r) {
    var inn = r.allergenCode ? (now.atcNames[r.allergenCode] || "") : "";
    return '<span class="al"><b>' + esc(eventAbbr(r.eventCode)) + '</b> · ' +
      esc(inn || r.allergenCode || "—") + (r.allergenCode && inn ? ' <small>' + esc(r.allergenCode) + '</small>' : '') +
      vmark(r.verified) + '</span>';
  });
  now.meds.forEach(function(m) {
    if (!/^B01A/.test(m.atc || "") || medZone(m, today) === "ENDED") return;
    alerts.push('<span class="al"><b>נוגד קרישה</b> · ' + esc(m.inn) + ' <small>' + esc(m.atc) + '</small>' +
      vmark(m.verified) + '</span>');
  });
  var seenAl = {};
  DATA.records.forEach(function(r) {
    var k = "", chip = "";
    if (r.stateCode === "OST2" && !isHxRec(r)) {
      k = "OST2|" + (r.organ.code || "") + "|" + (r.sideCode || "");
      chip = '<b>הוסר</b> · ' + esc(r.organ.name || r.organ.code || "—") + ' ' + sideChip(r.sideCode);
    } else if (r.eventCode === "A9D" && r.itemStatus !== RESOLVED_STATUS && r.itemStatus !== HX_NEGATED) {
      k = "A9D|" + (r.findingTerm || r.organ.code || "");
      chip = '<b>שתל</b> · <bdi>' + esc(r.findingTerm || r.organ.name || "—") + '</bdi>';
    } else if (/^A8/.test(r.eventCode || "") && r.itemStatus === "פעיל" &&
               (r.severity.code === "SEV2" || r.severity.code === "SEV3")) {
      k = "A8|" + (r.findingTerm || r.diagnosis.name || "").toLowerCase();
      chip = '<b>פעיל חמור</b> · <bdi>' + esc(r.findingTerm || r.diagnosis.name || "—") + '</bdi>';
    }
    if (!k) return;
    if (seenAl[k]) { if (r.verified) seenAl[k].verified = true; return; }
    seenAl[k] = { chip: chip, verified: r.verified };
    alerts.push(seenAl[k]);
  });
  alerts = alerts.map(function(a) {
    return typeof a === "string" ? a : '<span class="al">' + a.chip + vmark(a.verified) + '</span>';
  });
  html += '<div class="allergy' + (alerts.length ? "" : " none") + '"><span class="ttl">⚠ התראות</span>' +
    (alerts.length ? alerts.join("") : '<span>' + notDoc + '</span>') + '</div>';

  // [Task #260 סבב 1] ארבע עמודות בגובה המסך, מימין לשמאל: בעיות | תרופות | הנחיות | רקע ומצב.
  // גלילה פנימית בכל עמודה; לחיצה על כותרת עמודה — הגדלה חלקית (חצי רוחב), לחיצה נוספת — חזרה.
  function colTitle(id, name, extra) {
    var on = state.nowExp === id;
    return '<div class="ct" data-exp="' + id + '">' + name + (extra || '') +
      '<span class="ex">' + (on ? '⤡' : '⤢') + '</span></div>';
  }
  html += '<div class="now4' + (state.nowExp ? ' exp-' + state.nowExp : '') + '">';

  // [Task #282] רשימת בעיות רפואיות לפי המצב הקליני — האזורים זה מתחת לזה
  html += '<div class="ncol">' + colTitle("prob", "בעיות רפואיות") + '<div class="cb">' + probHtml(notDoc) + '</div></div>';

  // [Task #260 סבב 5] תרופות פעילות בלבד — כרוניות, זמניות, לפי הצורך. שהסתיימו ובלי סוג טיפול — בהיסטוריה
  var zones = {};
  now.meds.forEach(function(m) { var z = medZone(m, today); (zones[z] = zones[z] || []).push(m); });
  function zoneHtml(z) {
    var list = zones[z];
    if (!list || !list.length) return "";
    list.sort(function(a, b) { return (a.system || "").localeCompare(b.system || "") || a.inn.localeCompare(b.inn); });
    return '<div class="zone"><div class="zt">' + ZONE_LABEL[z] + ' <span class="n">' + list.length + '</span></div>' +
      list.map(function(m) { return medRowHtml(m, today); }).join("") + '</div>';
  }
  var medsActive = NOW_MED_ZONES.reduce(function(n, z) { return n + ((zones[z] || []).length); }, 0);
  // [Task #283] אין תרופה פעילה — אזור אפור "לא תועדו" (ולא אזור ריק שנקרא כ"אין")
  var medsNone = medsActive ? '' : '<div class="zone notdoc"><div class="nd">' + notDoc + '</div></div>';
  html += '<div class="ncol">' + colTitle("meds", "תרופות פעילות", ' <span class="n">' + medsActive + '</span>') +
    '<div class="cb ltr">' + medsNone + NOW_MED_ZONES.map(zoneHtml).join("") + '</div></div>';

  // הנחיות פתוחות בלבד — לפי תאריך יעד (באיחור ראשונים), ואז ללא יעד. הנחיות שבוצעו — בהיסטוריה
  var ins = now.instructions.filter(function(x) { return x.open; });
  ins.sort(function(a, b) {
    var ad = a.dueTs || Infinity, bd = b.dueTs || Infinity;
    if (ad !== bd) return ad - bd;
    return (b.dateTs || 0) - (a.dateTs || 0);
  });
  html += '<div class="ncol">' + colTitle("ins", "הנחיות פתוחות", ' <span class="n">' + ins.length + '</span>') +
    '<div class="cb ltr">' + (ins.length ? ins.map(function(x) { return insRowHtml(x, today); }).join("") :
      '<div class="empty">' + (now.instructions.length ? 'אין הנחיות פתוחות' : notDoc) + '</div>') + '</div></div>';

  // מצב ברגע זה — אריחים זה מתחת לזה (החלטת עמוס 05/12/2026: במצב נוכחי רק מה שפעיל עכשיו; מה שהיה —
  // בלשונית היסטוריה): מדדים חיוניים (הערך האחרון) | אשפוז פעיל (עוד אין נתון שמזהה אשפוז פעיל — #287) |
  // מכשור ושתלים פעילים | הנחיות מקדימות, מצב תפקודי (עוד אין מקור — #286, #284) | אורח חיים (A9B)
  html += '<div class="ncol bgcol">' + vitalsTileHtml(docs) +
    btileHtml("ADMIT", "אשפוז פעיל", notDocText(docs), "", "nd") +
    hxTileHtml({ code: "A9D", name: "מכשור ושתלים פעילים" }, docs, isActiveHx) +
    btileHtml("ADV", "הנחיות מקדימות", notDocText(docs), "", "nd") +
    btileHtml("FUNC", "מצב תפקודי", notDocText(docs), "", "nd") +
    hxTileHtml({ code: "A9B", name: "אורח חיים", hint: "עישון, אלכוהול" }, docs) + '</div>';
  html += '</div>';

  html += '<div class="legend"><span><span class="due over" style="padding:0 5px">dd.mm</span> באיחור</span>' +
    '<span><span class="due soon" style="padding:0 5px">dd.mm</span> עד 30 יום</span>' +
    '<span>∞ מתמשכת</span><span><span class="vchk">✓</span> אומת מול המסמך</span>' +
    '<span>⤢ לחיצה על כותרת — הגדלה</span></div></div>';
  // [Task #260 סבב 3] הלשונית נבנית מחדש בכל לחיצה — שומרים את מיקום הגלילה של כל חלון ומחזירים
  // אותו אחרי הבנייה, כדי שפתיחת אזור או אריח לא תקפיץ את החלון לראשו
  var keepScroll = {};
  Array.prototype.forEach.call(card.querySelectorAll(".cb"), function(el) {
    var h = el.parentNode.querySelector(".ct");
    var k = h && (h.getAttribute("data-exp") || h.getAttribute("data-tile"));
    if (k) keepScroll[k] = el.scrollTop;
  });
  card.innerHTML = html;
  Array.prototype.forEach.call(card.querySelectorAll(".cb"), function(el) {
    var h = el.parentNode.querySelector(".ct");
    var k = h && (h.getAttribute("data-exp") || h.getAttribute("data-tile"));
    if (k && keepScroll[k]) el.scrollTop = keepScroll[k];
  });

  // [Task #260 סבב 1] הגדלה חלקית של עמודה (data-exp); פתיחה וסגירה של אריח בעמודת רקע ומצב (data-tile)
  Array.prototype.forEach.call(card.querySelectorAll(".ct[data-exp]"), function(el) {
    el.onclick = function() {
      var id = el.getAttribute("data-exp");
      state.nowExp = (state.nowExp === id) ? "" : id;
      render();
    };
  });
  bindTileToggles(card);
}

// ── [שלב 4] לשונית "גנטיקה" — קודים בלבד: קוד תכונה, סמל גן, שם התכונה מהקטלוג ──
var TEND_LABEL = ["אין", "נמוכה", "בינונית", "גבוהה"];
var TEND_COLOR = ["#2e9d4a", "#f2c500", "#ea6a00", "#d32f2f"];

function genPanelName(code) { return ((DATA.lab || {}).panels || {})[code] || code; }
function genHasFile(t, file) { return !!file && (t.files || []).indexOf(file) !== -1; }

// פס נטייה: 4 משבצות, ממולאות עד הדרגה בצבע הדרגה; בלי דרגה — ריק עם "—"
function tendBarHtml(level) {
  var out = '<span class="tbar">';
  for (var k = 0; k < 4; k++) {
    out += '<i' + (level >= 0 && k <= level ? ' style="background:' + TEND_COLOR[level] + '"' : '') + '></i>';
  }
  return out + '<b style="color:' + (level >= 0 ? TEND_COLOR[level] : "#9aa6ab") + '">' +
    (level >= 0 ? TEND_LABEL[level] : "—") + '</b></span>';
}

function genRowHtml(t) {
  var tags = (t.gene ? '<span class="chip"><b>' + esc(t.gene) + '</b></span>' : '') +
    (t.variant ? '<span class="chip">' + esc(t.variant) + '</span>' : '') +
    (t.genotype ? '<span class="chip">' + esc(t.genotype) + '</span>' : '');
  return '<div class="grow' + (genHasFile(t, state.genHighlight) ? " hl" : "") + '">' +
    '<span>' + iconImg(t.system) + '</span>' +
    '<span class="gc">' + esc(t.code || "לא מקודד") +
      vmark(t.verified) + '</span>' +
    '<span class="gg">' + tags + '</span>' +
    '<span class="gn" dir="rtl" title="' + esc(t.name) + '">' + esc(t.name) + '</span>' +
    tendBarHtml(t.level) +
    '<span class="acmg ' + esc(t.acmg) + '"' + (t.acmg ? '' : ' style="border:none"') + '>' + esc(t.acmg) + '</span>' +
    '<span class="gd">' + (t.url ? '<a href="' + esc(t.url) + '" target="_blank">' + esc(dotDate(t.date)) + '</a>'
                                 : esc(dotDate(t.date))) + '</span></div>';
}

// אריח לכל פאנל (שם מהקטלוג, מספר תכונות, מספר בנטייה בינונית/גבוהה) + תכונות הפאנל הפתוח.
// "בינונית וגבוהה בלבד" — מכל הפאנלים יחד.
function renderGen(card) {
  var traits = (DATA.gen || {}).traits || [];
  var panels = [];
  traits.forEach(function(t) { if (panels.indexOf(t.panel) === -1) panels.push(t.panel); });
  panels.sort();
  function panelTraits(pc) { return traits.filter(function(t) { return t.panel === pc; }); }
  function elevated(t) { return t.level >= 2; }

  if (!state.genPanel || panels.indexOf(state.genPanel) === -1) {
    var hlPanel = panels.filter(function(pc) {
      return panelTraits(pc).some(function(t) { return genHasFile(t, state.genHighlight); }); })[0];
    var best = panels.slice().sort(function(a, b) {
      return panelTraits(b).filter(elevated).length - panelTraits(a).filter(elevated).length; })[0];
    state.genPanel = hlPanel || best || "";
  }

  if (!traits.length) { card.innerHTML = '<div class="empty">אין בדיקות גנטיות</div>'; return; }

  var html = '<div class="labbar"><label><input type="checkbox" id="genElev"' +
    (state.genElevatedOnly ? " checked" : "") + '> נטייה בינונית וגבוהה בלבד (בכל הפאנלים)</label></div>';
  html += '<div class="tiles">' + panels.map(function(pc) {
    var pt = panelTraits(pc), elev = pt.filter(elevated).length;
    var sysIcon = pt.map(function(t) { return t.system; }).filter(function(k) { return DATA.icons[k]; })[0];
    var hl = pt.some(function(t) { return genHasFile(t, state.genHighlight); });
    return '<span class="tile' + (!state.genElevatedOnly && state.genPanel === pc ? " active" : "") + (hl ? " hl" : "") +
      '" data-gpanel="' + esc(pc) + '" title="' + esc(pc) + '">' + iconImg(sysIcon) + '<b>' + esc(genPanelName(pc)) + '</b>' +
      '<span class="n">' + pt.length + '</span>' + (elev ? '<span class="abn">' + elev + '</span>' : '') + '</span>';
  }).join("") + '</div>';

  var list = state.genElevatedOnly ? traits.filter(elevated) : panelTraits(state.genPanel);
  list = list.slice().sort(function(a, b) { return (b.level - a.level) || a.code.localeCompare(b.code); });
  html += list.length
    ? '<div class="ggrid">' + list.map(genRowHtml).join("") + '</div>'
    : '<div class="empty">אין תכונות בסינון זה</div>';

  html += '<div class="legend">' + TEND_LABEL.map(function(l, k) { return '<span>' + tendBarHtml(k) + '</span>'; }).join("") +
    '<span><span class="acmg P" style="padding:0 4px">P</span>/<span class="acmg VUS" style="padding:0 4px">VUS</span>/' +
    '<span class="acmg" style="padding:0 4px">B</span> ACMG</span>' +
    '<span><span class="vchk">✓</span> אומת מול המסמך</span>' +
    (state.genHighlight ? '<span><span style="display:inline-block;width:22px;height:10px;background:#fff8d6;vertical-align:middle"></span> המסמך שנבחר</span>' : '') +
    '</div>';
  card.innerHTML = html;

  var elevBox = card.querySelector("#genElev");
  if (elevBox) elevBox.onchange = function() { state.genElevatedOnly = elevBox.checked; render(); };
  Array.prototype.forEach.call(card.querySelectorAll("[data-gpanel]"), function(el) {
    el.onclick = function() { state.genPanel = el.getAttribute("data-gpanel"); state.genElevatedOnly = false; render(); };
  });
}

// ══════════════════════════════════════════════════════════════════
// [שלב 4] לשונית "בדיקות" — כל המסמכים מסוג בדיקה (דימות, תפקוד, אנדוסקופיה,
// פתולוגיה) לפי קוד האירוע של כותרת המסמך. שורת אריחים לכל קבוצה (אריח לכל סוג
// בדיקה: מספר בדיקות וצבע החומרה הגבוהה), רשימת הבדיקות של הבחירה מהחדשה לישנה;
// לחיצה — פתיחת המסמך בלשונית אירוע עם "חזרה לבדיקות". קודים בלבד.
// ══════════════════════════════════════════════════════════════════
var TEST_GROUPS = [{ fam: "A0", name: "דימות" }, { fam: "A2", name: "בדיקות תפקוד" },
                   { fam: "A3", name: "אנדוסקופיה" }, { fam: "A4", name: "פתולוגיה" }];

// מסמכי הבדיקות: [{ di: אינדקס ב-DATA.docs, fam, code, worst, organs, unv }]
function testDocs() {
  var out = [];
  DATA.docs.forEach(function(d, di) {
    var code = DATA.records[d.headIdx].eventCode || "";
    var fam = code.substring(0, 2);
    if (!TEST_GROUPS.some(function(g) { return g.fam === fam; })) return;
    if (!inRange(d.ts)) return;   // [Task #295 שלב 2] חלון זמן; מסמך בלי תאריך — תמיד
    var worst = null, organs = [], unv = false;
    d.recordIdx.forEach(function(i) {
      var r = DATA.records[i];
      if (worst === null || sevRank(r.severity.code) > sevRank(worst)) worst = r.severity.code;
      var k = r.organ.code || r.systemCode;
      if (k && organs.indexOf(k) === -1) organs.push(k);
      if (!r.verified) unv = true;
    });
    out.push({ di: di, fam: fam, code: code, worst: worst, organs: organs, unv: unv });
  });
  return out;
}

function renderTests(card) {
  var all = testDocs();
  if (!all.length) {
    card.innerHTML = '<div class="empty">' + (rangeActive() ? 'אין בדיקות בטווח הנבחר' : 'אין בדיקות') + '</div>';
    return;
  }
  // [Task #295 שלב 2] בחירה שלא נשארה בטווח — חוזרת לברירת המחדל
  if (state.testsSel) {
    var sp = state.testsSel.split(":");
    if (!all.some(function(t) { return t.fam === sp[0] && (!sp[1] || eventAbbr(t.code) === sp[1]); })) state.testsSel = "";
  }
  // בחירת פתיחה: הקבוצה של הבדיקה האחרונה (המסמכים מסודרים מהחדש לישן)
  if (!state.testsSel) state.testsSel = all[0].fam;

  var html = "";
  TEST_GROUPS.forEach(function(g) {
    var inGroup = all.filter(function(t) { return t.fam === g.fam; });
    if (!inGroup.length) return;
    var types = [];
    inGroup.forEach(function(t) { var a = eventAbbr(t.code); if (types.indexOf(a) === -1) types.push(a); });
    html += '<div class="tgroup"><span class="tile' + (state.testsSel === g.fam ? " active" : "") +
      '" data-tsel="' + g.fam + '"><b>' + esc(g.name) + '</b><span class="n">' + inGroup.length + '</span></span>' +
      types.map(function(a) {
        var list = inGroup.filter(function(t) { return eventAbbr(t.code) === a; });
        var worst = list.reduce(function(w, t) { return (w === null || sevRank(t.worst) > sevRank(w)) ? t.worst : w; }, null);
        return '<span class="tile' + (state.testsSel === g.fam + ":" + a ? " active" : "") +
          '" data-tsel="' + esc(g.fam + ":" + a) + '"><span class="sev" style="background:' + sevColor(worst) + '"></span>' +
          '<b>' + esc(a) + '</b><span class="n">' + list.length + '</span></span>';
      }).join("") + '</div>';
  });

  var parts = state.testsSel.split(":");
  var sel = all.filter(function(t) { return t.fam === parts[0] && (!parts[1] || eventAbbr(t.code) === parts[1]); });
  html += '<div class="stlist">' + sel.map(function(t) {
    var d = DATA.docs[t.di];
    return '<div class="strow" data-di="' + t.di + '">' +
      '<span class="dot" style="background:' + sevColor(t.worst) + '"></span>' +
      '<span class="d">' + (isUndated(d.ts) ? undatedChip() : esc(dotDate(d.date))) + '</span>' +
      '<span class="a">' + esc(eventAbbr(t.code)) + '</span>' +
      '<span class="c">' + (d.recordIdx.length === 1 ? "ממצא אחד" : d.recordIdx.length + " ממצאים") + '</span>' +
      '<span class="ics">' + t.organs.map(function(k) { return iconImg(k); }).join("") + vmark(!t.unv) + '</span></div>';
  }).join("") + '</div>';

  html += '<div class="legend">' +
    '<span><span class="sw circle" style="border-color:#2e9d4a"></span>תקין</span>' +
    '<span><span class="sw" style="border-color:#f2c500"></span>קל</span>' +
    '<span><span class="sw" style="border-color:#ea6a00"></span>בינוני</span>' +
    '<span><span class="sw" style="border-color:#d32f2f"></span>חמור</span>' +
    '<span>צבע הנקודה — החומרה הגבוהה בבדיקה</span><span><span class="vchk">✓</span> כל הממצאים אומתו מול המסמך</span></div>';
  card.innerHTML = html;

  Array.prototype.forEach.call(card.querySelectorAll("[data-tsel]"), function(el) {
    el.onclick = function() { state.testsSel = el.getAttribute("data-tsel"); render(); };
  });
  Array.prototype.forEach.call(card.querySelectorAll(".strow"), function(el) {
    el.onclick = function() {
      docIndex = Number(el.getAttribute("data-di"));
      state.cameFrom = "tests";
      setMode("event");
    };
  });
}

// פתיחת המסמך של רשומה במצב אירוע (מהיסטוריה)
function openRecord(i) {
  for (var d = 0; d < DATA.docs.length; d++) {
    if (DATA.docs[d].recordIdx.indexOf(i) !== -1) { docIndex = d; break; }
  }
  state.cameFrom = "history";
  setMode("event");
}

function setMode(mode) {
  state.mode = mode;
  if (mode !== "event") state.cameFrom = "";
  render();
  window.scrollTo(0, 0);
}

// [Task #295] ניווט אחורה — מחסנית צילומי מצב. הצילום נלקח בסוף render(), אחרי ברירות המחדל שהלשוניות קובעות.
// צעד = שינוי באחד משדות NAV_STEP_KEYS או במסמך. שדות NAV_RESTORE_KEYS משוחזרים בחזרה, אבל לא יוצרים צעד.
var NAV_STEP_KEYS = ["mode", "filterType", "filterValue", "selectedGroup", "testsSel",
                     "labPanel", "labAbnormalOnly", "labOrgan", "genPanel", "genElevatedOnly",
                     "rangeFrom", "rangeTo"];
var NAV_RESTORE_KEYS = ["cameFrom", "labOpen"];
var NAV_MAX = 50;
var navStack = [];
var navLast = null;
var navRestoring = false;

function navSnap() {
  var s = { docIndex: docIndex };
  NAV_STEP_KEYS.concat(NAV_RESTORE_KEYS).forEach(function(k) { s[k] = state[k]; });
  return s;
}

function navKey(s) {
  return [String(s.docIndex)].concat(NAV_STEP_KEYS.map(function(k) { return String(s[k]); })).join("|");
}

// נקרא בסוף render() — רושם צעד אם המסך השתנה, ומעדכן את מצב הכפתור
function navTrack() {
  var cur = navSnap();
  if (navRestoring) navRestoring = false;
  else if (navLast && navKey(navLast) !== navKey(cur)) {
    navStack.push(navLast);
    if (navStack.length > NAV_MAX) navStack.shift();
  }
  navLast = cur;
  var b = document.getElementById("btnBack");
  if (b) b.disabled = !navStack.length;
  updateRangeBtn();   // [Task #295 שלב 2] תווית כפתור הטווח
}

function navBack() {
  if (!navStack.length) return;
  var s = navStack.pop();
  docIndex = s.docIndex;
  NAV_STEP_KEYS.concat(NAV_RESTORE_KEYS).forEach(function(k) { state[k] = s[k]; });
  navRestoring = true;
  render();
  window.scrollTo(0, 0);
}

// ══ [Task #295 שלב 2] חלון זמן ══
// הטווח נשמר ב-state.rangeFrom / state.rangeTo (חותמות זמן; null = בלי גבול; שניהם null = "הכול").
// הסינון חל על היסטוריה, מעבדה ובדיקות בלבד. רשומה או נקודה בלי תאריך מוצגת תמיד, עם תג "ללא תאריך".
// בחלון: הגרירה, הלחיצה על שנה והשדות משנים טיוטה בלבד — "החל" מפעיל (צעד אחד בחזרה);
// הכפתורים המהירים מפעילים מיד וסוגרים את החלון.
var RANGE_QUICK  = [{ m: 12, label: "שנה" }, { m: 36, label: "3 שנים" }, { m: 60, label: "5 שנים" }, { m: 0, label: "הכול" }];
var RANGE_MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
var rangeDraft = null;      // טיוטה בזמן שהחלון פתוח: fy/fm — התחלה, ty/tm — סוף (חודש 0-11)
var rangeClickPhase = 0;    // לחיצה על שנה: 0 — הלחיצה הבאה קובעת התחלה, 1 — הלחיצה הבאה קובעת סוף
var rangeDrag = "";         // ידית בגרירה: "from" / "to"
var rangeDragged = false;
var labViewCache = { key: null, tests: null };

function hasVal(v) { return v !== null && v !== undefined; }
function rangeActive() { return hasVal(state.rangeFrom) || hasVal(state.rangeTo); }
function isUndated(ts) { return typeof ts !== "number" || isNaN(ts); }

// בטווח? בלי טווח פעיל, או בלי תאריך — תמיד כן
function inRange(ts) {
  if (!rangeActive() || isUndated(ts)) return true;
  if (hasVal(state.rangeFrom) && ts < state.rangeFrom) return false;
  if (hasVal(state.rangeTo) && ts > state.rangeTo) return false;
  return true;
}

function undatedChip() {
  return '<span class="chip undated" title="אין תאריך תקין במקור — מוצג בכל טווח">ללא תאריך</span>';
}

// בדיקות המעבדה בטווח: עותק של כל בדיקה עם הנקודות שבטווח בלבד; בדיקה בלי נקודות בטווח — לא מוצגת.
// בלי טווח — הנתונים המקוריים. מצב נוכחי (אריח המדדים) ממשיך לקרוא את DATA.lab ישירות.
function labTestsView() {
  var all = (DATA.lab || {}).tests || [];
  if (!rangeActive()) return all;
  var key = state.rangeFrom + "|" + state.rangeTo;
  if (labViewCache.key === key) return labViewCache.tests;
  var out = [];
  all.forEach(function(t) {
    var pts = t.points.filter(function(p) { return inRange(p.ts); });
    if (!pts.length) return;
    var c = {};
    for (var k in t) if (t.hasOwnProperty(k)) c[k] = t[k];
    c.points = pts;
    out.push(c);
  });
  labViewCache = { key: key, tests: out };
  return out;
}

// שנים לבורר (מהחדשה לישנה) עם צפיפות: רשומות (בלי היסטוריה ורקע) + נקודות מעבדה
function rangeYears() {
  var cnt = {}, maxY = new Date().getFullYear(), minY = maxY;
  function add(ts) {
    if (isUndated(ts)) return;
    var y = new Date(ts).getFullYear();
    cnt[y] = (cnt[y] || 0) + 1;
    if (y < minY) minY = y;
  }
  (DATA.records || []).forEach(function(r) { if (!isHxRec(r)) add(r.eventTs); });
  ((DATA.lab || {}).tests || []).forEach(function(t) { t.points.forEach(function(p) { add(p.ts); }); });
  var years = [];
  for (var y = maxY; y >= minY; y--) years.push({ y: y, n: cnt[y] || 0 });
  return years;
}

function fmtMonth(ts) { var d = new Date(ts); return RANGE_MONTHS[d.getMonth()] + "/" + d.getFullYear(); }
function rangeLabel() {
  if (!rangeActive()) return "הכול";
  return (hasVal(state.rangeFrom) ? fmtMonth(state.rangeFrom) : "התחלה") + " – " +
         (hasVal(state.rangeTo) ? fmtMonth(state.rangeTo) : "היום");
}
function updateRangeBtn() {
  var b = document.getElementById("btnRange");
  if (!b) return;
  b.textContent = "📅 טווח: " + rangeLabel();
  b.className = rangeActive() ? "on" : "";
}

function rangeLastMonth(y) { var now = new Date(); return y >= now.getFullYear() ? now.getMonth() : 11; }
function rangeDraftValid() { var d = rangeDraft; return d.fy * 12 + d.fm <= d.ty * 12 + d.tm; }

function rangeSet(fromTs, toTs) {
  state.rangeFrom = fromTs;
  state.rangeTo = toTs;
  rangeClose();
  render();
}
function rangeQuick(months) {
  if (!months) { rangeSet(null, null); return; }
  var now = new Date();
  rangeSet(new Date(now.getFullYear(), now.getMonth() - months + 1, 1).getTime(), null);
}
// החל: התחלה בשנה הראשונה בנתונים בינואר — בלי גבול התחלה; סוף בחודש הנוכחי — "היום"
function rangeApply() {
  var d = rangeDraft, now = new Date();
  if (!d || !rangeDraftValid()) return;
  var fromIsMin = d.fy <= d.minY && d.fm === 0;
  var toIsNow = d.ty > now.getFullYear() || (d.ty === now.getFullYear() && d.tm >= now.getMonth());
  rangeSet(fromIsMin ? null : new Date(d.fy, d.fm, 1).getTime(),
           toIsNow ? null : new Date(d.ty, d.tm + 1, 1).getTime() - 1);
}

function rangeSetYear(which, y) {
  var d = rangeDraft;
  if (which === "from") {
    d.fy = y; d.fm = 0;
    if (d.fy > d.ty) { d.ty = y; d.tm = rangeLastMonth(y); }
  } else {
    d.ty = y; d.tm = rangeLastMonth(y);
    if (d.ty < d.fy) { d.fy = y; d.fm = 0; }
  }
}

function rangeOpen() {
  var years = rangeYears(), now = new Date();
  var minY = years[years.length - 1].y;
  var f = hasVal(state.rangeFrom) ? new Date(state.rangeFrom) : new Date(minY, 0, 1);
  var t = hasVal(state.rangeTo) ? new Date(state.rangeTo) : now;
  rangeDraft = { fy: f.getFullYear(), fm: f.getMonth(), ty: t.getFullYear(), tm: t.getMonth(), minY: minY, years: years };
  rangeClickPhase = 0; rangeDrag = ""; rangeDragged = false;
  var pop = document.getElementById("rangePop");
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "rangePop";
    pop.className = "rpop";
    document.body.appendChild(pop);
  }
  var b = document.getElementById("btnRange").getBoundingClientRect();
  pop.style.top = (b.bottom + window.scrollY + 6) + "px";
  pop.style.left = Math.max(8, Math.min(b.left + window.scrollX, window.innerWidth - 370)) + "px";
  pop.style.display = "";
  rangeDrawPop();
}
function rangeClose() {
  var pop = document.getElementById("rangePop");
  if (pop) pop.style.display = "none";
  rangeDraft = null; rangeDrag = "";
}
function rangeIsOpen() {
  var pop = document.getElementById("rangePop");
  return !!pop && pop.style.display !== "none";
}

// מעלית השנים: שורה לכל שנה (חדשה למעלה) — שנה, פס צפיפות, מספר, ידיות "סוף" / "התחלה"
function rangeYearsHtml() {
  var d = rangeDraft, max = 1;
  d.years.forEach(function(x) { if (x.n > max) max = x.n; });
  return d.years.map(function(x) {
    var inSel = x.y >= d.fy && x.y <= d.ty;
    var h = (x.y === d.ty ? '<span class="rh" data-h="to">סוף</span>' : '') +
            (x.y === d.fy ? '<span class="rh" data-h="from">התחלה</span>' : '');
    return '<div class="ryr' + (inSel ? ' in' : '') + '" data-y="' + x.y + '">' +
      '<span class="yl" dir="ltr">' + x.y + '</span>' +
      '<span class="yb"><i style="width:' + Math.round(x.n / max * 100) + '%"></i></span>' +
      '<span class="yn">' + (x.n || "") + '</span><span class="yh">' + h + '</span></div>';
  }).join("");
}
function rangeOptsHtml(list, sel) {
  return list.map(function(o) {
    return '<option value="' + o.v + '"' + (o.v === sel ? ' selected' : '') + '>' + o.t + '</option>';
  }).join("");
}
function rangeSyncFields() {
  var d = rangeDraft;
  [["rFm", d.fm], ["rFy", d.fy], ["rTm", d.tm], ["rTy", d.ty]].forEach(function(p) {
    var el = document.getElementById(p[0]);
    if (el) el.value = String(p[1]);
  });
}
function rangeRedrawYears() {
  var list = document.getElementById("rYears");
  if (!list) return;
  var top = list.scrollTop;
  list.innerHTML = rangeYearsHtml();
  list.scrollTop = top;
  rangeSyncFields();
}

function rangeDrawPop() {
  var pop = document.getElementById("rangePop"), d = rangeDraft;
  if (!pop || !d) return;
  var months = RANGE_MONTHS.map(function(t, i) { return { v: i, t: t }; });
  var yrs = d.years.map(function(x) { return { v: x.y, t: String(x.y) }; });
  var ok = rangeDraftValid();
  var keepTop = document.getElementById("rYears") ? document.getElementById("rYears").scrollTop : 0;
  pop.innerHTML =
    '<div class="rhead"><b>טווח תצוגה</b><span class="x" id="rClose" title="סגירה">✕</span></div>' +
    '<div class="rquick">' + RANGE_QUICK.map(function(q) {
      return '<button type="button" data-rq="' + q.m + '">' + q.label + '</button>'; }).join("") + '</div>' +
    '<div class="rhint">גרירת הידיות, או לחיצה על שנה: לחיצה ראשונה — התחלה, לחיצה שנייה — סוף</div>' +
    '<div class="ryears" id="rYears">' + rangeYearsHtml() + '</div>' +
    '<div class="rfields"><span>מ-</span>' +
      '<select id="rFm" dir="ltr">' + rangeOptsHtml(months, d.fm) + '</select>' +
      '<select id="rFy" dir="ltr">' + rangeOptsHtml(yrs, d.fy) + '</select>' +
      '<span>עד</span>' +
      '<select id="rTm" dir="ltr">' + rangeOptsHtml(months, d.tm) + '</select>' +
      '<select id="rTy" dir="ltr">' + rangeOptsHtml(yrs, d.ty) + '</select></div>' +
    (ok ? '' : '<div class="rwarn">ההתחלה מאוחרת מהסוף</div>') +
    '<div class="rnote">חל על היסטוריה, מעבדה ובדיקות. אלרגיות, איבר שהוסר, "מה היה", גנטיקה ומצב נוכחי — ' +
      'ללא סינון. רשומה בלי תאריך מוצגת תמיד.</div>' +
    '<div class="ract"><button type="button" id="rApply"' + (ok ? '' : ' disabled') + '>החל</button>' +
      '<button type="button" id="rCancel">ביטול</button></div>';
  var list = document.getElementById("rYears");
  list.scrollTop = keepTop;

  document.getElementById("rClose").onclick = rangeClose;
  document.getElementById("rCancel").onclick = rangeClose;
  document.getElementById("rApply").onclick = rangeApply;
  Array.prototype.forEach.call(pop.querySelectorAll("[data-rq]"), function(el) {
    el.onclick = function() { rangeQuick(Number(el.getAttribute("data-rq"))); };
  });
  [["rFm", "fm"], ["rFy", "fy"], ["rTm", "tm"], ["rTy", "ty"]].forEach(function(p) {
    document.getElementById(p[0]).onchange = function() {
      rangeDraft[p[1]] = Number(this.value);
      rangeClickPhase = 0;
      rangeDrawPop();
    };
  });

  // גרירת ידית: הלכידה על המעלית עצמה (השורות נבנות מחדש בזמן הגרירה)
  list.onpointerdown = function(e) {
    var h = e.target.closest ? e.target.closest(".rh") : null;
    if (!h) return;
    rangeDrag = h.getAttribute("data-h");
    rangeDragged = false;
    try { list.setPointerCapture(e.pointerId); } catch (x) {}
    e.preventDefault();
  };
  list.onpointermove = function(e) {
    if (!rangeDrag) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var row = el && el.closest ? el.closest(".ryr") : null;
    if (!row) return;
    rangeDragged = true;
    rangeSetYear(rangeDrag, Number(row.getAttribute("data-y")));
    rangeRedrawYears();
  };
  list.onpointerup = list.onpointercancel = function() { rangeDrag = ""; };
  // לחיצה על שנה: ראשונה — התחלה (וסוף באותה שנה), שנייה — סוף (או התחלה, אם השנה מוקדמת)
  list.onclick = function(e) {
    if (rangeDragged) { rangeDragged = false; return; }
    if (!e.target.closest || e.target.closest(".rh")) return;
    var row = e.target.closest(".ryr");
    if (!row) return;
    var y = Number(row.getAttribute("data-y")), dd = rangeDraft;
    if (rangeClickPhase === 0) {
      dd.fy = y; dd.fm = 0; dd.ty = y; dd.tm = rangeLastMonth(y);
      rangeClickPhase = 1;
    } else {
      if (y < dd.fy) { dd.fy = y; dd.fm = 0; } else { dd.ty = y; dd.tm = rangeLastMonth(y); }
      rangeClickPhase = 0;
    }
    rangeDrawPop();
  };
}

function buildSelect() {
  var sel = document.getElementById("docSelect");
  sel.innerHTML = (DATA.docs || []).map(function(d, i) {
    var h = DATA.records[d.headIdx];
    return '<option value="' + i + '">' + esc(dotDate(d.date) + " · " + eventAbbr(h.eventCode) +
           " (" + d.recordIdx.length + ")") + '</option>';
  }).join("");
  sel.addEventListener("change", function() { docIndex = Number(sel.value); render(); });
}

function go(delta) {
  var next = docIndex + delta;
  if (next < 0 || next >= DATA.docs.length) return;
  docIndex = next;
  render();
}

document.getElementById("btnPrev").addEventListener("click", function() { go(-1); });
document.getElementById("btnNext").addEventListener("click", function() { go(1); });
document.getElementById("tabEvent").addEventListener("click", function() { setMode("event"); });
document.getElementById("tabHistory").addEventListener("click", function() { setMode("history"); });
document.getElementById("tabLab").addEventListener("click", function() { setMode("lab"); });
document.getElementById("tabNow").addEventListener("click", function() { setMode("now"); });
document.getElementById("tabGen").addEventListener("click", function() { setMode("gen"); });
document.getElementById("tabTests").addEventListener("click", function() { setMode("tests"); });
document.getElementById("tabGuide").addEventListener("click", function() { hideGuideBar(); setMode("guide"); });   // [Task #260]
var btnBack = document.getElementById("btnBack");   // [Task #295]
if (btnBack) btnBack.addEventListener("click", navBack);
var btnRange = document.getElementById("btnRange");   // [Task #295 שלב 2]
if (btnRange) btnRange.addEventListener("click", function() { if (rangeIsOpen()) rangeClose(); else rangeOpen(); });
document.addEventListener("pointerdown", function(e) {
  if (!rangeIsOpen()) return;
  var pop = document.getElementById("rangePop");
  if (pop.contains(e.target) || (btnRange && btnRange.contains(e.target))) return;
  rangeClose();
});
document.addEventListener("keydown", function(e) { if (e.key === "Escape" && rangeIsOpen()) rangeClose(); });
document.addEventListener("keydown", function(e) {
  if (e.target && e.target.tagName === "SELECT") return;
  if (state.mode !== "event") return;
  if (e.key === "ArrowRight") go(-1);
  if (e.key === "ArrowLeft")  go(1);
});

// [Task #260] חלון בתוך הגליון — כפתור יציאה שסוגר את החלון וחוזר לגליון
if (DATA.hostMode === "dialog") {
  var btnExit = document.getElementById("btnExit");
  btnExit.style.display = "";
  btnExit.addEventListener("click", function() { google.script.host.close(); });
}
// המסמך של השורה שנבחרה עוד לא חולץ ליומן_מצב_רפואי — מוצג המסמך האחרון
if (DATA.requested === "missing") {
  document.getElementById("notice").textContent =
    "לשורה שנבחרה עדיין אין רשומות ביומן_מצב_רפואי, בבדיקות_דם או בבדיקות_גנטיות — מוצג המסמך האחרון.";
}
// [3ב] השורה המסומנת היא מסמך מעבדה — פתיחה בלשונית מעבדה, עם הדגשת התוצאות שלו
if (DATA.requested === "lab") {
  state.mode = "lab";
  state.labHighlight = DATA.requestedKey || "";
}
// [שלב 4] השורה המסומנת היא מסמך גנטי — פתיחה בלשונית גנטיקה, עם הדגשת התכונות שלו
if (DATA.requested === "gen") {
  state.mode = "gen";
  state.genHighlight = DATA.requestedKey || "";
}
// [Task #296] קובץ לנמען: פתיחה בלשונית היסטוריה, מסוננת לפי התחום שנבחר בשליחה (הנמען יכול לשנות)
if (DATA.openSpecialty && (DATA.specialtyFilter || {})[DATA.openSpecialty]) {
  state.mode = "history";
  state.filterType = "specialty";
  state.filterValue = DATA.openSpecialty;
}

// [Task #260] לשונית "מדריך" — הסבר קבוע לקורא (גם בפתיחה מהגליון וגם בקובץ לנמען).
// עברית כברירת מחדל, מתג English משנה רק את תוכן הלשונית הזו. שאר המסך — בעברית ובקודים בינלאומיים.
var GUIDE = {
  he: {
    dir: "rtl",
    title: "מדריך לתצוגה",
    sections: [
      { t: "מה זה", b:
        "<p>תיק רפואי מסוכם בשפת אייקונים: כל המידע שנמצא במסמכים הרפואיים של המטופל — אבחנות, ניתוחים, תרופות, " +
        "בדיקות, מעבדה, הנחיות וגנטיקה — מרוכז במסך אחד, על דמות גוף וציר זמן. המסמכים הגיעו מכמה מוסדות, " +
        "והמטרה היא לחסוך קריאה של עשרות מסמכים לפני ביקור.</p>" },
      { t: "אמינות הנתונים", b:
        "<ul><li>המידע חולץ אוטומטית מהמסמכים בעזרת בינה מלאכותית, וקודד לפי קודים בינלאומיים " +
        "(ATC לתרופות, LOINC לבדיקות מעבדה).</li>" +
        "<li>זהו אב-טיפוס: ייתכנו שגיאות חילוץ, השמטות וכפילויות.</li>" +
        "<li><span class=\"vchk\">✓</span> — הפריט נבדק מול המסמך המקורי. פריט בלי ✓ — טרם נבדק.</li>" +
        "<li>\"לא תועד\" — לא נמצא מידע במסמכים שנבדקו. אין זה אומר שהמצב לא קיים.</li>" +
        "<li>אין להסתמך על התצוגה לבדה להחלטה קלינית. מסמכי המקור זמינים לפי בקשה.</li></ul>" },
      { t: "הלשוניות", b:
        "<ul><li><b>אירוע</b> — מסמך מקור אחד בכל פעם: הממצאים שלו על דמות הגוף וברשימה. מעבר בין מסמכים: " +
        "\"הקודם\" / \"הבא\", הרשימה הנפתחת, או החיצים במקלדת. הסדר — מהחדש לישן.</li>" +
        "<li><b>היסטוריה</b> — כל הממצאים מכל המסמכים על דמות אחת, עם ציר זמן. סינון לפי מערכת גוף או לפי התמחות. " +
        "למטה — \"מה היה\": ניתוחים, אשפוזים, בעיות שחלפו, תרופות שהסתיימו, היסטוריה משפחתית.</li>" +
        "<li><b>בדיקות</b> — דימות, בדיקות תפקוד, אנדוסקופיה ופתולוגיה, לפי סוג (MRI, CT, ECG...), עם מספר הבדיקות וצבע החומרה הגבוהה ביותר.</li>" +
        "<li><b>מעבדה</b> — בדיקות דם ושתן לפי פאנל, עם גרף מגמה לכל בדיקה, טווח תקין ו-H/L. סמנים על הדמות " +
        "מראים את האיבר שאליו מתייחסת בדיקה חריגה.</li>" +
        "<li><b>מצב נוכחי</b> — רק מה שבתוקף עכשיו: התראות, בעיות פעילות וכרוניות, תרופות פעילות (מינון ותדירות), " +
        "הנחיות פתוחות לפי תאריך יעד, ומדדים חיוניים.</li>" +
        "<li><b>גנטיקה</b> — תכונות גנטיות לפי פאנל, עם רמת נטייה.</li></ul>" },
      { t: "ניווט וסינון", b:
        "<ul><li>בהיסטוריה: \"מערכות גוף\" או \"התמחות\" ← בחירת תחום. \"מעבדה חריגה\" מוסיף לדמות את בדיקות המעבדה החריגות.</li>" +
        "<li>מספר בפינת סמן — כמה רשומות יש באותו מקום. ממצא בלי איבר מסוים מופיע בתיבה \"מערכתי\".</li>" +
        "<li>ציר הזמן: כל נקודה היא רשומה, בצבע החומרה. הפס האפור (HX) — היסטוריה ורקע בלי תאריך מדויק.</li>" +
        "<li>במעבדה: בחירת פאנל ← רשימת הבדיקות. \"חריגים בלבד\" מציג רק תוצאות חריגות מכל הפאנלים. " +
        "\"הסתר/הצג דמות\" מפנה מקום לגרפים. לחיצה על סמן בדמות מצמצמת את הרשימה לבדיקות של אותו איבר.</li>" +
        "<li>במצב נוכחי: לחיצה על כותרת של חלון — הגדלה. כל חלון גולל בנפרד.</li>" +
        "<li>מעבר הסמן מעל אייקון מציג את שמו המלא.</li>" +
        "<li><b>→ חזרה</b> — צעד אחד אחורה: לשונית, סינון, סמן או איבר שנבחר, פאנל, מסמך או טווח. " +
        "פתיחת גרף, הרחבת אריח והצגה או הסתרה של הדמות — אינן נחשבות צעד.</li>" +
        "<li><b>📅 טווח</b> — חלון זמן להיסטוריה, למעבדה ולבדיקות. כפתורים מהירים: שנה / 3 שנים / 5 שנים / הכול. " +
        "טווח חופשי: ברשימת השנים (ליד כל שנה — כמות הרשומות) גוררים את הידיות \"התחלה\" ו\"סוף\", או לוחצים על " +
        "שנה — לחיצה ראשונה קובעת התחלה, שנייה קובעת סוף; לדיוק — שדות חודש ושנה; \"החל\" מפעיל. " +
        "כשהתצוגה מסוננת, הכפתור כחול ומציג את הטווח. אלרגיות, איבר שהוסר, \"מה היה\", גנטיקה ומצב נוכחי — " +
        "לא מסוננים לעולם.</li></ul>" },
      { t: "מקרא", legend: true, b:
        "<ul><li>צבע המסגרת = חומרה: ירוק תקין, צהוב קל, כתום בינוני, אדום חמור, אפור לא ידוע.</li>" +
        "<li>צורה: עיגול — תקין; ריבוע — ממצא; מעוין (s/p) — מצב אחרי ניתוח או טיפול.</li>" +
        "<li>&#10005; הוסר — איבר שהוסר. &#9998; post-op — ממצא שנגרם מניתוח. אייקון שקוף — בעיה שחלפה.</li>" +
        "<li><b>H</b> גבוה מהטווח התקין, <b>L</b> נמוך. הפס הירוק בגרף — הטווח התקין. קו כחול מקווקו — קישור בין " +
        "בדיקה לאיבר הייחוס שלה.</li>" +
        "<li>תאריך יעד של הנחיה: אדום — באיחור, כתום — בתוך 30 יום, ∞ — הנחיה מתמשכת.</li>" +
        "<li>בראש המסך: מין (♂/♀) וגיל. \"הדגמה\" — ערך לצורכי הדגמה, לא נתון אמיתי.</li>" +
        "<li><span class=\"chip old\">ישן</span> — התוצאה האחרונה נמדדה לפני יותר מ-12 חודשים. בגרף המעבדה " +
        "המרחק בין הנקודות הוא לפי הזמן שעבר ביניהן.</li>" +
        "<li><span class=\"chip undated\">ללא תאריך</span> — אין תאריך תקין במסמך המקור. מוצג בכל טווח; " +
        "על הדמות — מסגרת סגולה מקווקוות, בגרף — עיגול סגול בקצה.</li></ul>" },
      { t: "קיצורים", b:
        "<ul><li><b>MRI · CT · US · X-RAY · PET-CT · MMG · DEXA</b> — בדיקות הדמיה.</li>" +
        "<li><b>ECG · ECHO · HOLTER · PFT · PSG · AUDIO</b> — בדיקות תפקוד.</li>" +
        "<li><b>ENDO · COLONO · GASTRO · CYSTO</b> — בדיקות פולשניות. <b>PATH · BIOPSY</b> — פתולוגיה.</li>" +
        "<li><b>DX</b> אבחנה · <b>HX</b> היסטוריה · <b>FHX</b> היסטוריה משפחתית · <b>SHX</b> אורח חיים · " +
        "<b>IMM</b> חיסונים · <b>ADR</b> תגובה לתרופה.</li>" +
        "<li><b>HT</b> גובה · <b>WT</b> משקל · <b>BMI</b> · <b>SBP/DBP</b> לחץ דם · <b>HR</b> דופק · <b>WC</b> היקף מותניים.</li>" +
        "<li><b>R / L</b> — צד ימין / שמאל של המטופל (כמו בדמות).</li></ul>" },
      { t: "פרטיות", b:
        "<p>הקובץ מכיל מידע רפואי אישי. נא לא להעביר אותו לאחרים, ולמחוק אותו כשאינו נחוץ עוד.</p>" }
    ]
  },
  en: {
    dir: "ltr",
    title: "Viewer guide",
    sections: [
      { t: "What this is", b:
        "<p>A summarized medical record in an icon language: everything found in the patient's medical documents — " +
        "diagnoses, surgeries, medications, tests, labs, instructions and genetics — gathered on one screen, on a body " +
        "figure and a timeline. The documents come from several institutions; the goal is to save reading dozens of " +
        "documents before a visit.</p>" },
      { t: "Data reliability", b:
        "<ul><li>The data was extracted automatically from the documents using AI and coded with international codes " +
        "(ATC for medications, LOINC for lab tests).</li>" +
        "<li>This is a prototype: extraction errors, omissions and duplicates are possible.</li>" +
        "<li><span class=\"vchk\">✓</span> — the item was checked against the source document. No ✓ — not checked yet.</li>" +
        "<li>\"לא תועד\" (not documented) — no information was found in the documents reviewed. It does not mean the " +
        "condition is absent.</li>" +
        "<li>Do not rely on this view alone for a clinical decision. Source documents are available on request.</li></ul>" },
      { t: "Tabs", b:
        "<ul><li><b>אירוע (Event)</b> — one source document at a time: its findings on the body and in a list. " +
        "Move between documents with the \"הקודם\" (previous) and \"הבא\" (next) buttons, the drop-down list, or the arrow keys. " +
        "Order: newest to oldest.</li>" +
        "<li><b>היסטוריה (History)</b> — all findings from all documents on one figure, with a timeline. Filter by body " +
        "system or by specialty. Below — \"מה היה\" (past): surgeries, admissions, resolved problems, stopped " +
        "medications, family history.</li>" +
        "<li><b>בדיקות (Tests)</b> — imaging, functional tests, endoscopy and pathology, by type (MRI, CT, ECG...), with the count and the " +
        "color of the highest severity.</li>" +
        "<li><b>מעבדה (Lab)</b> — blood and urine tests by panel, with a trend graph per test, normal range and H/L. " +
        "Markers on the figure show the organ an abnormal test refers to.</li>" +
        "<li><b>מצב נוכחי (Current)</b> — only what is valid now: alerts, active and chronic problems, active " +
        "medications (dose and frequency), open instructions by due date, and vital signs.</li>" +
        "<li><b>גנטיקה (Genetics)</b> — genetic traits by panel, with tendency level.</li></ul>" },
      { t: "Navigation and filters", b:
        "<ul><li>History: \"מערכות גוף\" (body systems) or \"התמחות\" (specialty) → choose a field. \"מעבדה חריגה\" " +
        "(abnormal lab) adds abnormal lab results to the figure.</li>" +
        "<li>A number on a marker — how many records are at that spot. Findings without a specific organ appear in the " +
        "\"מערכתי\" (systemic) box.</li>" +
        "<li>Timeline: each dot is a record, in its severity color. The gray bar (HX) — history and background without " +
        "an exact date.</li>" +
        "<li>Lab: choose a panel → list of tests. \"חריגים בלבד\" (abnormal only) shows abnormal results from all panels. " +
        "\"הסתר/הצג דמות\" (hide/show figure) makes room for the graphs. Clicking a marker on the figure narrows the " +
        "list to that organ's tests.</li>" +
        "<li>Current: click a window title to enlarge it. Each window scrolls on its own.</li>" +
        "<li>Hovering over an icon shows its full name.</li>" +
        "<li><b>→ חזרה (Back)</b> — one step back: tab, filter, selected marker or organ, panel, document or time " +
        "range. Opening a graph, expanding a tile and showing or hiding the figure are not steps.</li>" +
        "<li><b>📅 טווח (Range)</b> — a time window for History, Lab and Tests. Quick buttons: שנה (1 year) / " +
        "3 שנים (3 years) / 5 שנים (5 years) / הכול (all). Custom range: in the year list (with the number of " +
        "records per year) drag the \"התחלה\" (start) and \"סוף\" (end) handles, or click a year — first click " +
        "sets the start, second click sets the end; month and year fields for precision; \"החל\" (apply) " +
        "applies it. When filtered, the button is blue and shows the range. Allergies, removed organs, " +
        "\"מה היה\" (past), genetics and the current status are never filtered.</li></ul>" },
      { t: "Legend", legend: true, b:
        "<ul><li>Frame color = severity: green normal, yellow mild, orange moderate, red severe, gray unknown.</li>" +
        "<li>Shape: circle — normal; square — finding; diamond (s/p) — status after surgery or treatment.</li>" +
        "<li>&#10005; הוסר — organ removed. &#9998; post-op — finding caused by surgery. Faded icon — resolved problem.</li>" +
        "<li><b>H</b> above the normal range, <b>L</b> below. The green band in a graph — normal range. Dashed blue line — " +
        "link between a test and its reference organ.</li>" +
        "<li>Instruction due date: red — overdue, orange — within 30 days, ∞ — ongoing instruction.</li>" +
        "<li>Top of the screen: sex (♂/♀) and age. \"הדגמה\" (demo) — a value for demonstration, not real data.</li>" +
        "<li><span class=\"chip old\">ישן</span> (old) — the latest result is more than 12 months old. In a lab " +
        "graph, the spacing between points follows the time between them.</li>" +
        "<li><span class=\"chip undated\">ללא תאריך</span> (no date) — no valid date in the source document. " +
        "Shown in every range; on the figure — a dashed purple frame, in a graph — a purple circle at the end.</li></ul>" },
      { t: "Abbreviations", b:
        "<ul><li><b>MRI · CT · US · X-RAY · PET-CT · MMG · DEXA</b> — imaging.</li>" +
        "<li><b>ECG · ECHO · HOLTER · PFT · PSG · AUDIO</b> — functional tests.</li>" +
        "<li><b>ENDO · COLONO · GASTRO · CYSTO</b> — invasive procedures. <b>PATH · BIOPSY</b> — pathology.</li>" +
        "<li><b>DX</b> diagnosis · <b>HX</b> history · <b>FHX</b> family history · <b>SHX</b> social history · " +
        "<b>IMM</b> immunizations · <b>ADR</b> adverse drug reaction.</li>" +
        "<li><b>HT</b> height · <b>WT</b> weight · <b>BMI</b> · <b>SBP/DBP</b> blood pressure · <b>HR</b> heart rate · " +
        "<b>WC</b> waist circumference.</li>" +
        "<li><b>R / L</b> — patient's right / left side (as on the figure).</li></ul>" },
      { t: "Privacy", b:
        "<p>This file contains personal medical information. Please do not forward it, and delete it when no longer needed.</p>" }
    ]
  }
};

function renderGuide(card) {
  var g = GUIDE[state.guideLang] || GUIDE.he;
  var html = '<div class="guide" dir="' + g.dir + '">' +
    '<div class="gtop"><span class="gtitle">' + esc(g.title) + '</span>' +
    '<span class="glang">' +
    '<button type="button" data-glang="he"' + (state.guideLang === "en" ? '' : ' class="active"') + '>עברית</button>' +
    '<button type="button" data-glang="en"' + (state.guideLang === "en" ? ' class="active"' : '') + '>English</button>' +
    '</span></div>';
  g.sections.forEach(function(s, i) {
    html += '<div class="gsec"><h3>' + (i + 1) + '. ' + esc(s.t) + '</h3>' + s.b +
      (s.legend ? legendHtml(true) : '') + '</div>';
  });
  html += '</div>';
  card.innerHTML = html;
  Array.prototype.forEach.call(card.querySelectorAll("[data-glang]"), function(b) {
    b.addEventListener("click", function() { state.guideLang = b.getAttribute("data-glang"); render(); });
  });
}

// [Task #260] פס "חדש כאן? ← מדריך" — בקובץ לנמען בלבד, בכל פתיחה; נסגר ב-✕ או במעבר למדריך
function hideGuideBar() { document.getElementById("guideBar").style.display = "none"; }
if (DATA.recipientMode) {
  document.getElementById("guideBar").style.display = "";
  document.getElementById("guideBarOpen").addEventListener("click", function() { hideGuideBar(); setMode("guide"); });
  document.getElementById("guideBarClose").addEventListener("click", hideGuideBar);
}

// [Task #271] פס פרופיל מטופל — מין (סמל בינלאומי) וגיל, קבוע בכל הלשוניות.
// אין נתון — "?" ורקע אפור ("לא תועד"). אישה — אזהרה: דמות הגוף מוצגת כגבר (דמות אישה נדחתה).
// ערך הדגמה — מסגרת מקווקוות ותג "הדגמה". פירוט מלא בחלונית הריחוף.
function renderProfile() {
  var el = document.getElementById("profile");
  var p = DATA.profile || {};
  var sexSym = p.sex === "M" ? "\u2642" : (p.sex === "F" ? "\u2640" : "?");
  var sexHe  = p.sex === "M" ? "גבר" : (p.sex === "F" ? "אישה" : "מין לא תועד");
  var ageTxt = (p.age !== null && p.age !== undefined) ? String(p.age) : "?";
  var tip = sexHe + " · " + (p.birthYear ? "שנת לידה " + p.birthYear : "שנת לידה לא תועדה");
  var html = '<span class="sex">' + sexSym + '</span><span class="age">' + esc(ageTxt) + '</span>';
  if (p.sex === "F") {
    html += '<span class="warn">&#9888;</span>';
    tip += " · דמות הגוף מוצגת כגבר — דמות אישה טרם נבנתה";
  }
  if (p.demo) {
    html += '<span class="demo">הדגמה</span>';
    tip += " · ערך הדגמה";
  }
  el.innerHTML = html;
  el.title = tip;
  el.className = "profile" + ((!p.sex && ageTxt === "?") ? " nodata" : "") + (p.demo ? " isdemo" : "");
}

// [Task #260 סבב 2] הסבר סימן האימות — בשורת התחתית של כל הלשוניות
document.getElementById("footer").innerHTML = '<span class="vchk">✓</span> אומת מול המסמך המקורי · ' +
  'פריט בלי ✓ — טרם אומת מול המסמך' + (DATA.builtAt ? ' · נטען: ' + esc(DATA.builtAt) : '') +
  (DATA.recipientMode ? ' · מסמכי המקור זמינים לפי בקשה' : '');   // [Task #296] קובץ לנמען — בלי קישורי מקור
renderProfile();
if (!DATA.error) buildSelect();
render();
</script>
</body>
</html>