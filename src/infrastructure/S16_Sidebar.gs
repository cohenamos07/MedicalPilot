<!--
  MedicalPilot — S16_Sidebar.html
  @version     2.14.1 | @updated 12/12/2026 20:36 | @service S16
  @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S16_Sidebar.html
  @description חלון אימות (Dialog) משותף ל-S16 ול-S15, בחמישה מצבים (payload.mode). פריסת שתי עמודות:
               ימין — שדות האימות; שמאל — Event_Date / Doc_Issuer / מטא-דאטה ותצוגת מסמך המקור.
               מצב רפואי (ברירת מחדל, S16) — שורה ביומן_מצב_רפואי: קוד מערכת גוף (select סגור), איבר
                 (תת-קודי המערכת הנבחרת), קודי אירוע / התמחות / חומרה / אבחנה / ודאות (קטלוג פתוח: select
                 בקיבוץ היררכי + "+ קוד חדש" לכל שדה); מצב וצד איבר (בשורת ניתוח או כשיש ערך); אזור
                 "⚠️ רגישות / אלרגיה" (קוד A7: חומר גורם מקטלוג ATC ותגובה); איברי ייחוס (תגיות, הוספה,
                 הסרה, "🤖 הצע"); ממצא (מונח, גודל, גורם); "היסטוריה ורקע" (A9: סטטוס וקרבה) / "מצב קליני"
                 (A8: סטטוס בלבד); המלצה לעריכה. הצעות אוטומטיות מסומנות בכתום ("יש לאמת"), קודים מ-Gemini
                 בתגית "🤖 Gemini — לאמת".
               מצב תרופות (medication, S15) — קוד ATC ונתוני קטלוג (נעולים כשהקוד מאומת), מינון, תדירות,
                 סוג טיפול (חובה) וסיבה.
               מצב הנחיות (instruction, S15) — סוג (רשימה סגורה), אופי, קוד יעד, מערכת, סטטוס ותאריך יעד.
               מצב מעבדה (lab, S15) — קוד LOINC ונתוני קטלוג, פאנל (חובה), ערך מספרי, יחידה וגבולות טווח;
                 התראה (לא חוסמת) כשהקוד משויך לבדיקה אחרת.
               מצב גנטיקה (gen, S15) — קוד תכונה מהקודים המוכרים, פאנל PNL-G (חובה), מקטע גן כשיש נתונים;
                 אחרי אישור — מעבר אוטומטי לשורה הבאה.
               שדות השמות בקטלוג (שמות במסמכים / מסחריים) — תצוגה בלבד.
  @impacts     אין לוגיקה בצד הלקוח מעבר לתצוגה — כל הכתיבה בצד השרת.
               מצב רפואי: s16_loadRowData, s16_loadRowByNumber, s16_saveCatalogCode (הוסף-קוד, 5 שדות), s16_suggestSecondaryOrgans
               (הצעה בלבד), s16_approve(row, …) — 13 פרמטרים: קודי הסיווג, איבר, המלצה, מצב וצד איבר, חומר
               גורם ותגובה, איברים משניים, ממצא {term,size,cause}, history {itemStatus,relation}; פרמטר שערכו
               null (אזור שלא הוצג) לא נכתב בצד השרת.
               מצבי S15: s15_loadRowByNumber / s15_approve (תרופות), s15_instrLoadRowByNumber / s15_instrApprove
               (הנחיות), s15_labLoadRowByNumber / s15_labApprove (מעבדה), s15_genLoadRowByNumber / s15_genApprove
               (גנטיקה). שמות הקטלוג נשלחים אך השרת מתעלם מהם.
               תלויות: S16_ValidateMedicalStatus.gs, S15_EnrichCatalog.gs.
  @callers     S16_ValidateMedicalStatus.gs (showS16Sidebar) | S15_EnrichCatalog.gs (s15_showValidation —
               מצבי תרופות, הנחיות, מעבדה וגנטיקה)
  @functions   initUI, render, renderCodeFieldHtml, esc, prevRow, nextRow, doApprove, doSaveCatalogCode,
               handleResult, handleError, fillOrganOptions, suggestionHintHtml, toggleNewCode, geminiHintHtml,
               organStateHtml, renderMedication, doApproveMedication, renderInstruction, updateInstrKindHint,
               doApproveInstruction, allergyHtml, renderLab, renderLabLeftCol, updateLabCodeHint, doApproveLab,
               renderGen, onGenCodeChange, updateGenCodeHint, doApproveGen, clearStatusMsg,
               secondaryOrgansHtml, renderSecondaryChips, addSecondaryOrgan, removeSecondaryOrgan,
               doSuggestSecondary, organNameOf, findingHtml, historyHtml
  @changes     [v2.14.1] Task #292 — ניקוי כותרת
-->
<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<base target="_top">
<title>S16 — אימות מצב רפואי</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    direction: rtl;
    font-size: 14px;
    background: #fff;
    height: 100vh;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .dialog-header {
    background: #7E57C2;
    color: #fff;
    padding: 8px 14px;
    flex-shrink: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .header-title { font-size: 13px; font-weight: 700; }
  .header-meta  { font-size: 11px; opacity: 0.85; }

  .status-badge {
    background: rgba(255,255,255,0.18);
    border: 1px solid rgba(255,255,255,0.35);
    border-radius: 4px;
    padding: 2px 8px;
    font-size: 11px;
  }

  /* ════ גוף — שתי עמודות, כמו S10_Sidebar ════ */
  .dialog-body {
    display: grid;
    grid-template-columns: 1fr 1fr;
    flex: 1; overflow: hidden; min-height: 0;
  }

  .col {
    padding: 6px 10px;
    overflow-y: auto;
    display: flex; flex-direction: column;
    gap: 6px; min-height: 0;
  }

  .col-right { border-left: 1px solid #e0e0e0; }

  .section {
    border: 1px solid #e0e0e0;
    border-radius: 6px;
    padding: 6px 10px;
    flex-shrink: 0;
  }

  .section-title {
    font-size: 12px;
    font-weight: 700;
    color: #7E57C2;
    margin-bottom: 4px;
  }

  /* [Task #220] כותרת שדה + קישור "+ קוד חדש" באותה שורה */
  .section-head { display: flex; justify-content: space-between; align-items: baseline; }
  .link-new {
    background: none; border: none; color: #1976d2;
    font-size: 11px; cursor: pointer; padding: 0;
  }

  .field-row { display: flex; gap: 10px; margin-bottom: 3px; }

  .field-label {
    font-size: 11px;
    color: #666;
    min-width: 80px;
    flex-shrink: 0;
    padding-top: 2px;
  }

  .field-value {
    font-size: 13px;
    color: #222;
    white-space: pre-wrap;
    word-break: break-word;
  }

  label.edit-label {
    display: block;
    font-size: 11px;
    color: #666;
    margin-bottom: 4px;
  }

  select, input[type="text"] {
    width: 100%;
    padding: 4px 8px;
    border: 1px solid #ccc;
    border-radius: 4px;
    font-size: 13px;
    font-family: inherit;
  }

  .hint { font-size: 11px; color: #888; margin-top: 4px; }

  .new-code-box {
    display: none;
    gap: 6px;
    margin-top: 6px;
    align-items: flex-end;
  }
  .new-code-box.open { display: flex; }

  .new-code-box input { flex: 1; min-width: 0; }

  .btn-add {
    background: #1976d2; color: #fff;
    border: none; border-radius: 5px;
    padding: 6px 10px; font-size: 12px; font-weight: 600;
    cursor: pointer; white-space: nowrap; flex-shrink: 0;
  }

  .source-link {
    display: inline-block;
    margin-top: 6px;
    font-size: 12px;
    color: #7E57C2;
    text-decoration: none;
  }

  .file-preview {
    flex: 1; min-height: 260px;
    border: 1px solid #d1c4e9;
    border-radius: 4px;
    background: #f5f5f5;
    width: 100%;
  }

  .btn-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    padding: 10px 14px;
    border-top: 1px solid #e0e0e0;
    flex-shrink: 0;
    align-items: center;
  }

  button {
    padding: 8px 16px;
    border: none;
    border-radius: 5px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
  }

  .btn-approve { background: #43A047; color: #fff; }
  .btn-nav     { background: #eceff1; color: #333; }
  .btn-row .spacer { flex: 1; }

  #statusMsg {
    font-size: 12px;
    padding: 0 14px 8px 14px;
    min-height: 16px;
  }

  #statusMsg.ok    { color: #2e7d32; }
  #statusMsg.error { color: #c62828; }
</style>
</head>
<body>

  <div class="dialog-header">
    <div>
      <div class="header-title">🩺 S16 — אימות מצב רפואי</div>
      <div class="header-meta" id="rowMeta">טוען…</div>
    </div>
    <div class="status-badge" id="statusBadge">—</div>
  </div>

  <div class="dialog-body">
    <div class="col col-right" id="rightCol">טוען נתוני שורה…</div>
    <div class="col col-left" id="leftCol"></div>
  </div>

  <div id="statusMsg"></div>

  <div class="btn-row">
    <button class="btn-nav" onclick="prevRow()">◀ הקודם</button>
    <button class="btn-nav" onclick="nextRow()">הבא ▶</button>
    <div class="spacer"></div>
    <button class="btn-approve" onclick="doApprove()">✅ אשר</button>
  </div>

<script>
  let currentPayload = null;

  function initUI() {
    google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s16_loadRowData();
  }

  function esc(s) {
    return (s || '').toString()
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

    // ════ בניית HTML לשדה קטלוג פתוח בודד (eventCode/specialty/severity/diagnosis) ════
  // [Task #216] קיבוץ היררכי: קוד שקיים קוד ארוך ממנו שמתחיל בו (למשל A0 מול
  // A0A) הוא כותרת קטגוריה — מוצג ככותרת קבוצה שאי אפשר לבחור בה, והקודים
  // שמתחילים בו מוצגים תחתיה. קוד בלי קבוצה (למשל A5, וכל הבלוקים השטוחים —
  // התמחות/חומרה/אבחנה) מוצג כאפשרות רגילה. אם בשורה כבר שמור קוד של כותרת —
  // הוא מוצג גם כאפשרות רגילה, כדי שלא יימחק בשקט באישור.
  function renderCodeFieldHtml(field) {
    const allCodes = field.options.map(function(o) { return o.code; });

    const isCategory = {};
    allCodes.forEach(function(code) {
      isCategory[code] = allCodes.some(function(other) {
        return other.length > code.length && other.indexOf(code) === 0;
      });
    });

    const parentOf = {};
    allCodes.forEach(function(code) {
      let parent = '';
      allCodes.forEach(function(cand) {
        if (isCategory[cand] && cand !== code && code.indexOf(cand) === 0 && cand.length > parent.length) {
          parent = cand;
        }
      });
      if (parent) parentOf[code] = parent;
    });

    // [Task #220] בחירה מראש של ההצעה רק כשאין קוד שמור בשורה
    const preselect    = !field.currentCode && !!field.suggestion;
    const selectedCode = field.currentCode || (preselect ? field.suggestion.code : '');

    function optionHtml(opt) {
      const sel = (opt.code === selectedCode) ? ' selected' : '';
      return '<option value="' + esc(opt.code) + '" data-name="' + esc(opt.name) + '"' + sel + '>' +
        esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
    }

    let optionsHtml = '<option value="">— בחר —</option>';
    field.options.forEach(function(opt) {
      if (parentOf[opt.code]) return;
      if (isCategory[opt.code]) {
        if (opt.code === selectedCode) optionsHtml += optionHtml(opt);
        let groupHtml = '';
        field.options.forEach(function(child) {
          if (parentOf[child.code] === opt.code) groupHtml += optionHtml(child);
        });
        optionsHtml += '<optgroup label="' + esc(opt.code) + ' — ' + esc(opt.name) + '">' + groupHtml + '</optgroup>';
        return;
      }
      optionsHtml += optionHtml(opt);
    });

    const hintHtml = suggestionHintHtml(field.suggestion, preselect);

    return (
      '<div class="section" data-field-key="' + field.key + '">' +
        '<div class="section-head">' +
          // [Task #220 שלב ב] קוד שנכתב ע"י S13 בשורה "חדש" — תגית כתומה בשורת הכותרת (בלי גובה נוסף)
          '<div class="section-title">' + esc(field.label) + geminiHintHtml(!!field.currentCode) + '</div>' +
          '<button type="button" class="link-new" onclick="toggleNewCode(\'' + field.key + '\')">+ קוד חדש</button>' +
        '</div>' +
        '<select id="sel_' + field.key + '">' + optionsHtml + '</select>' +
        hintHtml +
        '<div class="new-code-box" id="newBox_' + field.key + '">' +
          '<div><label class="edit-label">קוד חדש</label><input type="text" id="newCode_' + field.key + '"></div>' +
          '<div><label class="edit-label">שם מנורמל</label><input type="text" id="newName_' + field.key + '"></div>' +
          '<button type="button" class="btn-add" onclick="doSaveCatalogCode(\'' + field.key + '\')">+ הוסף</button>' +
        '</div>' +
      '</div>'
    );
  }

  // ════ [Task #220] פתיחה/סגירה של שורת "קוד חדש" בשדה קטלוג ════
  function toggleNewCode(key) {
    document.getElementById('newBox_' + key).classList.toggle('open');
  }

  // ════ [Task #220] רמז הצעה: מסומנת מראש (כתום) או הצעה לשדה עם קוד קיים ════
  function suggestionHintHtml(sugg, preselected, extraText) {
    if (!sugg) return '';
    const byKeyword = sugg.keyword ? ' (לפי "' + esc(sugg.keyword) + '")' : '';
    if (preselected) {
      return '<div class="hint" style="color:#e65100; font-weight:bold;">🤖 הוצע אוטומטית — יש לאמת' + byKeyword + '</div>';
    }
    return '<div class="hint">הצעה מהקטלוג: ' + esc(sugg.code) + (sugg.name ? ' — ' + esc(sugg.name) : '') +
      byKeyword + (extraText ? ' — ' + esc(extraText) : '') + '</div>';
  }

  // ════ [Task #220 שלב ב] תגית לקוד שהוצע ע"י Gemini (S13) — רק בשורה בסטטוס "חדש" ════
  // מוצגת באותה שורה עם כותרת השדה (span) — לא מוסיפה גובה לחלון
  function geminiHintHtml(hasCode) {
    if (!hasCode || !currentPayload || currentPayload.recordStatus !== 'חדש') return '';
    return '<span style="color:#e65100; font-weight:bold; font-size:11px; margin-right:8px;">🤖 Gemini — לאמת</span>';
  }

    // ════ [Task #224] מצב וצד איבר — רק בשורת ניתוח או כשכבר שמור ערך ════
  // שני select סגורים זה לצד זה (שורה אחת — בלי גלילה נוספת). הצעה נבחרת
  // מראש רק כשהשדה ריק. סתירת צד בטקסט — בלי הצעה, אזהרה אדומה.
    function organStateHtml(os) {
    if (!os || !os.show) return '';
    function selectHtml(id, options, current, sugg) {
      const pre      = !current && !!sugg;
      const selected = current || (pre ? sugg.code : '');
      let h = '<select id="' + id + '"><option value="">— לא צוין —</option>';
      (options || []).forEach(function(opt) {
        const sel = (opt.code === selected) ? ' selected' : '';
        h += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
      });
      return { html: h + '</select>', pre: pre };
    }
    const st = selectHtml('organStateSelect', os.stateOptions, os.currentState, os.stateSuggestion);
    const sd = selectHtml('organSideSelect',  os.sideOptions,  os.currentSide,  os.sideSuggestion);
    const sideNote = os.sideConflict
      ? '<div class="hint" style="color:#c62828; font-weight:bold;">⚠️ בטקסט מופיעים גם ' + esc(os.sideConflict.join(' וגם ')) + ' — יש לבדוק במסמך המקור</div>'
      : suggestionHintHtml(os.sideSuggestion, sd.pre);
    return '<div style="display:flex; gap:8px;">' +
        '<div style="flex:1; min-width:0;"><label class="edit-label">מצב האיבר</label>' + st.html +
          suggestionHintHtml(os.stateSuggestion, st.pre) + '</div>' +
        '<div style="flex:1; min-width:0;"><label class="edit-label">צד</label>' + sd.html + sideNote + '</div>' +
      '</div>';
  }

  // ════ [Task #262] רגישות / אלרגיה — רק בשורת רגישות (A7) או כשכבר שמור ערך ════
  // select סגור של חומר גורם מבלוק התרופות (קוד ATC) ותיבת טקסט לתגובה.
  // הצעת חומר נבחרת מראש רק כשהשדה ריק. חומר שאינו בקטלוג — להשאיר ריק
  // (שמו נשאר באבחנה העיקרית) או להוסיף קודם שורה לבלוק התרופות במיפוי_קודים.
  function allergyHtml(al) {
    if (!al || !al.show) return '';
    const pre      = !al.currentAllergen && !!al.allergenSuggestion;
    const selected = al.currentAllergen || (pre ? al.allergenSuggestion.code : '');
    let opts = '<option value="">— לא בקטלוג / לא צוין —</option>';
    (al.allergenOptions || []).forEach(function(opt) {
      const sel = (opt.code === selected) ? ' selected' : '';
      opts += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
    });
    return '<div class="section">' +
        '<div class="section-title">⚠️ רגישות / אלרגיה' + geminiHintHtml(!!al.currentAllergen || !!al.currentReaction) + '</div>' +
        '<label class="edit-label">חומר גורם (קטלוג התרופות)</label>' +
        '<select id="allergenSelect">' + opts + '</select>' +
        suggestionHintHtml(al.allergenSuggestion, pre) +
        '<label class="edit-label">תגובה</label>' +
        '<input type="text" id="reactionInput" value="' + esc(al.currentReaction) + '">' +
      '</div>';
  }

  // ════ [Task #269] איברי ייחוס (משניים) — תגיות + הוספה מרשימה + כפתור "הצע" ════
  // secondaryState — [{code, suggested, reason}]. באישור נשלחות כל התגיות שבחלון
  // (גם תגית מוצעת שלא הוסרה). תגית מוצעת — כתומה מקווקוות עם 🤖, רגילה — כחולה.
  let secondaryState = [];

  function organNameOf(code) {
    const p = currentPayload || {};
    const o = (p.organOptions || []).filter(function(x) { return x.code === code; })[0];
    if (o) return o.name;
    const s = (p.bodySystemOptions || []).filter(function(x) { return x.code === code; })[0];
    return s ? s.nameHe : '(לא נמצא בקטלוג)';
  }

  function secondaryOrgansHtml() {
    return '<div class="section">' +
        '<div class="section-head">' +
          '<div class="section-title">איברי ייחוס (משניים)</div>' +
          '<button type="button" class="link-new" id="btnSuggestSecondary" onclick="doSuggestSecondary()">🤖 הצע</button>' +
        '</div>' +
        '<div id="secondaryChips" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:6px;"></div>' +
        '<div style="display:flex; gap:6px;">' +
          '<select id="secondaryAddSelect" style="flex:1; min-width:0;"></select>' +
          '<button type="button" class="btn-add" onclick="addSecondaryOrgan()">+ הוסף</button>' +
        '</div>' +
      '</div>';
  }

  function renderSecondaryChips() {
    const primary = document.getElementById('organSelect').value || '';
    let chips = '';
    secondaryState.forEach(function(item, i) {
      const style = item.suggested
        ? 'border:1px dashed #e65100; background:#fff3e0; color:#e65100;'
        : 'border:1px solid #1565c0; background:#e3f2fd; color:#0d47a1;';
      chips += '<span title="' + esc(item.reason) + '" style="' + style +
          ' border-radius:12px; padding:2px 8px; font-size:12px; display:inline-flex; align-items:center; gap:4px;">' +
        (item.suggested ? '🤖 ' : '') + esc(item.code) + ' — ' + esc(organNameOf(item.code)) +
        '<button type="button" onclick="removeSecondaryOrgan(' + i + ')"' +
          ' style="border:none; background:none; cursor:pointer; font-size:13px; color:inherit; padding:0 2px;">✕</button>' +
        '</span>';
    });
    document.getElementById('secondaryChips').innerHTML = chips || '<span class="hint">אין איברי ייחוס</span>';

    // רשימת ההוספה — מקובצת לפי מערכת: קוד המערכת עצמו ואחריו האיברים שלה,
    // בלי האיבר הראשי ובלי מה שכבר נבחר
    const taken = secondaryState.map(function(x) { return x.code; }).concat([primary]);
    let html = '<option value="">— בחר איבר או מערכת —</option>';
    (currentPayload.bodySystemOptions || []).forEach(function(sys) {
      let group = '';
      if (taken.indexOf(sys.code) === -1) {
        group += '<option value="' + esc(sys.code) + '">' + esc(sys.code) + ' — ' + esc(sys.nameHe) + ' (כל המערכת)</option>';
      }
      (currentPayload.organOptions || []).forEach(function(o) {
        if (o.systemCode !== sys.code || taken.indexOf(o.code) !== -1) return;
        group += '<option value="' + esc(o.code) + '">' + esc(o.code) + ' — ' + esc(o.name) + '</option>';
      });
      if (group) html += '<optgroup label="' + esc(sys.code + ' — ' + sys.nameHe) + '">' + group + '</optgroup>';
    });
    document.getElementById('secondaryAddSelect').innerHTML = html;
  }

  function addSecondaryOrgan() {
    const code = document.getElementById('secondaryAddSelect').value;
    if (!code) return;
    secondaryState.push({ code: code, suggested: false, reason: '' });
    renderSecondaryChips();
  }

  function removeSecondaryOrgan(i) {
    secondaryState.splice(i, 1);
    renderSecondaryChips();
  }

  function doSuggestSecondary() {
    if (!currentPayload) return;
    const btn = document.getElementById('btnSuggestSecondary');
    btn.disabled = true;
    btn.textContent = '⏳ מחפש...';
    google.script.run
      .withSuccessHandler(function(res) {
        btn.disabled = false;
        btn.textContent = '🤖 הצע';
        if (!res || !res.success) { handleError(res || { msg: '❌ ההצעה נכשלה' }); return; }
        const primary = document.getElementById('organSelect').value;
        (res.suggestions || []).forEach(function(s) {
          if (s.code === primary) return;
          if (secondaryState.some(function(x) { return x.code === s.code; })) return;
          secondaryState.push({ code: s.code, suggested: true, reason: s.reason });
        });
        renderSecondaryChips();
        const el = document.getElementById('statusMsg');
        el.className = 'ok';
        el.textContent = res.msg;
      })
      .withFailureHandler(function(err) {
        btn.disabled = false;
        btn.textContent = '🤖 הצע';
        handleError(err);
      })
      .s16_suggestSecondaryOrgans(currentPayload.row, document.getElementById('organSelect').value);
  }

  // ════ [Task #240] ממצא — מונח בינלאומי קצר, גודל וגורם (עמודות 27-29) ════
  // שדות טקסט; נשמרים באישור. תגית Gemini — כשיש ערך בשורה בסטטוס "חדש".
  function findingHtml(fd) {
    fd = fd || {};
    return '<div class="section">' +
        '<div class="section-title">ממצא' + geminiHintHtml(!!(fd.term || fd.size || fd.cause)) + '</div>' +
        '<div style="display:flex; gap:8px;">' +
          '<div style="flex:2; min-width:0;"><label class="edit-label">מונח (בינלאומי, קצר)</label>' +
            '<input type="text" id="findingTermInput" value="' + esc(fd.term) + '"></div>' +
          '<div style="flex:1; min-width:0;"><label class="edit-label">גודל</label>' +
            '<input type="text" id="findingSizeInput" value="' + esc(fd.size) + '"></div>' +
          '<div style="flex:1; min-width:0;"><label class="edit-label">גורם</label>' +
            '<input type="text" id="findingCauseInput" value="' + esc(fd.cause) + '"></div>' +
        '</div>' +
      '</div>' +
      historyHtml(currentPayload && currentPayload.history); // [Task #271 ב1] אזור היסטוריה ורקע — מיד אחרי אזור הממצא
  }

  // ════ [Task #271 ב1] היסטוריה ורקע — סטטוס הפריט (עמודה 31) וקרבה (עמודה 32) ════
  // מוצג רק בשורת משפחת אירוע A9 או כשכבר שמור ערך (h.show); שדה הקרבה — רק בהיסטוריה משפחתית.
  function historyHtml(h) {
    if (!h || !h.show) return '';
    function selectHtml(id, options, current) {
      let s = '<select id="' + id + '"><option value="">— לא צוין —</option>';
      (options || []).forEach(function(v) {
        s += '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>';
      });
      return s + '</select>';
    }
    // [Task #282] בשורת אבחנה A8 — כותרת "מצב קליני" (אותו שדה סטטוס, בלי קרבה)
    return '<div class="section">' +
        '<div class="section-title">' + (h.isDiagnosis ? 'מצב קליני' : 'היסטוריה ורקע') +
          geminiHintHtml(!!(h.itemStatus || h.relation)) + '</div>' +
        '<div style="display:flex; gap:8px;">' +
          '<div style="flex:1; min-width:0;"><label class="edit-label">סטטוס</label>' +
            selectHtml('itemStatusSelect', h.statusOptions, h.itemStatus) + '</div>' +
          (h.isFamily
            ? '<div style="flex:1; min-width:0;"><label class="edit-label">קרבה</label>' +
                selectHtml('familyRelationSelect', h.relationOptions, h.relation) + '</div>'
            : '') +
        '</div>' +
      '</div>';
  }

  function render(payload) {
    if (!payload || payload.error) {
      handleError(payload || { msg: "שגיאה בטעינה" });
      return;
    }
    currentPayload = payload;
    // [Task #256 שלב 4] מצב תרופות — payload מ-S15 (s15_showValidation / s15_loadRowByNumber)
    if (payload.mode === 'medication') { renderMedication(payload); return; }
    // [Task #261 שלב 4] מצב הנחיות — payload מ-S15 (s15_showValidation / s15_instrLoadRowByNumber)
    if (payload.mode === 'instruction') { renderInstruction(payload); return; }

    // [Task #263 שלב 5] מצב מעבדה — payload מ-S15 (s15_showValidation / s15_labLoadRowByNumber)
    if (payload.mode === 'lab') { renderLab(payload); return; }
    // [Task #264 שלב 4] מצב גנטיקה — payload מ-S15 (s15_showValidation / s15_genLoadRowByNumber)
    if (payload.mode === 'gen') { renderGen(payload); return; }

    document.getElementById('rowMeta').textContent =
      'שורה ' + payload.row + ' מתוך ' + payload.lastRow;
    document.getElementById('statusBadge').textContent = payload.recordStatus || '—';

    // ═══ עמודה ימנית — שדות אימות ═══
    let sysOptionsHtml = '';
    payload.bodySystemOptions.forEach(function(opt) {
      const sel = (opt.code === payload.currentSysCode) ? ' selected' : '';
      sysOptionsHtml += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.nameHe) + '</option>';
    });

    // [Task #220] ודאות — בחירה מראש של ההצעה רק כשהשדה ריק
    const certPreselect = !payload.currentCertainty && !!payload.certaintySuggestion;
    const certSelected  = payload.currentCertainty || (certPreselect ? payload.certaintySuggestion.code : '');
    let certOptionsHtml = '<option value="">— בחר —</option>';
    payload.certaintyOptions.forEach(function(opt) {
      const sel = (opt.code === certSelected) ? ' selected' : '';
      certOptionsHtml += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
    });

    let codeFieldsHtml = '';
    ['eventCode', 'specialty', 'severity', 'diagnosis'].forEach(function(key) {
      codeFieldsHtml += renderCodeFieldHtml(payload.fields[key]);
    });

    document.getElementById('rightCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">תוכן האירוע (תצוגה בלבד)</div>' +
        '<div class="field-row"><div class="field-label">אבחנה עיקרית</div><div class="field-value">' + esc(payload.primaryDiagnosis) + '</div></div>' +
        '<div class="field-row"><div class="field-label">חומרה</div><div class="field-value">' + esc(payload.severityStatus) + '</div></div>' +
      '</div>' +
      '<div class="section">' +
        '<div class="section-title">קוד מערכת גוף' + geminiHintHtml(!!payload.currentSysCode) + '</div>' +
        '<select id="sysCodeSelect">' + sysOptionsHtml + '</select>' +
        '<label class="edit-label">איבר (אופציונלי)<span id="organGemini"></span></label>' +
        '<select id="organSelect"></select>' +
        '<div id="organHint"></div>' +
        organStateHtml(payload.organState) + // [Task #224]
      '</div>' +
      secondaryOrgansHtml() +          // [Task #269]
      findingHtml(payload.finding) +   // [Task #240]
      allergyHtml(payload.allergy) + // [Task #262]
      codeFieldsHtml +
      // [Task #220 שלב ב] וודאות — "+ קוד חדש" בשורת הכותרת, שורת ההזנה מקופלת (כמו שדות הקטלוג)
      '<div class="section" data-field-key="certainty">' +
        '<div class="section-head">' +
          '<div class="section-title">וודאות אבחנה' + geminiHintHtml(!!payload.currentCertainty) + '</div>' +
          '<button type="button" class="link-new" onclick="toggleNewCode(\'certainty\')">+ קוד חדש</button>' +
        '</div>' +
        '<select id="certaintySelect">' + certOptionsHtml + '</select>' +
        suggestionHintHtml(payload.certaintySuggestion, certPreselect) +
        '<div class="new-code-box" id="newBox_certainty">' +
          '<div><label class="edit-label">קוד חדש</label><input type="text" id="newCode_certainty"></div>' +
          '<div><label class="edit-label">שם מנורמל</label><input type="text" id="newName_certainty"></div>' +
          '<button type="button" class="btn-add" onclick="doSaveCatalogCode(\'certainty\')">+ הוסף</button>' +
        '</div>' +
      '</div>';

    // [Task #219] רשימת האיברים מסוננת לפי המערכת שנבחרה, ומתעדכנת בכל
    // שינוי מערכת (איבר שלא שייך למערכת החדשה מתאפס ל"ללא איבר").
    // [Task #220] הצעת איבר נבחרת מראש רק כשאין איבר שמור והיא שייכת למערכת
    const organSugg = payload.organSuggestion;
    fillOrganOptions(payload.currentSysCode, payload.currentOrganCode ||
      (organSugg && organSugg.systemCode === payload.currentSysCode ? organSugg.code : ''));
    document.getElementById('sysCodeSelect').onchange = function() {
      const keep = document.getElementById('organSelect').value;
      fillOrganOptions(this.value, keep ||
        (organSugg && !payload.currentOrganCode && organSugg.systemCode === this.value ? organSugg.code : ''));
      renderSecondaryChips(); // [Task #269] האיבר הראשי מוחרג מרשימת ההוספה
    };

    // [Task #269] איברי ייחוס — מצב התחלתי מהשורה (עמודה 30), ורענון רשימת ההוספה בשינוי האיבר הראשי
    secondaryState = (payload.secondaryOrgans || []).map(function(code) {
      return { code: code, suggested: false, reason: '' };
    });
    document.getElementById('organSelect').onchange = renderSecondaryChips;
    renderSecondaryChips();

    // ═══ עמודה שמאלית — Event_Date/Doc_Issuer + תצוגת מסמך מקור ═══
    const previewUrl = payload.sourceUrl ? payload.sourceUrl.replace('/view', '/preview') : '';
    const sourceLink = payload.sourceUrl
      ? '<a class="source-link" href="' + payload.sourceUrl + '" target="_blank">פתח בלשונית חדשה ↗</a>'
      : '';

    document.getElementById('leftCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">מטא-דאטה</div>' +
        '<div class="field-row"><div class="field-label">תאריך</div><div class="field-value">' + esc(payload.eventDate) + '</div></div>' +
        '<div class="field-row"><div class="field-label">מוסד / רופא</div><div class="field-value">' + esc(payload.docIssuer) + '</div></div>' +
      '</div>' +
      // [Task #220] המלצה — בעמודה השמאלית, מעל תצוגת המסמך (נשמרת ב"אשר" רק אם שונתה)
      '<div class="section">' +
        '<div class="section-title">המלצה <span style="font-weight:normal; color:#888; font-size:11px;">— נשמרת באישור רק אם שונתה</span></div>' +
        '<textarea id="recoInput" rows="3" style="width:100%; padding:4px 8px; border:1px solid #ccc; border-radius:4px; font-size:13px; font-family:inherit; resize:vertical;">' +
          esc(payload.recommendations) + '</textarea>' +
      '</div>' +
      '<div class="section" style="flex:1; display:flex; flex-direction:column; min-height:0;">' +
        '<div class="section-title">📄 מסמך מקור</div>' +
        (previewUrl
          ? '<iframe class="file-preview" src="' + previewUrl + '" frameborder="0" allowfullscreen></iframe>'
          : '<div class="hint">אין מסמך מקור לשורה זו</div>') +
        sourceLink +
      '</div>';
  }

  // ════ [Task #219] מילוי רשימת האיברים של המערכת הנבחרת ════
  function fillOrganOptions(systemCode, selectedCode) {
    let html = '<option value="">— ללא איבר —</option>';
    (currentPayload.organOptions || []).forEach(function(opt) {
      if (opt.systemCode !== systemCode) return;
      const sel = (opt.code === selectedCode) ? ' selected' : '';
      html += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
    });
    document.getElementById('organSelect').innerHTML = html;

    // [Task #220] רמז הצעת איבר — מסומן מראש / הצעה / שייך למערכת אחרת
    const sugg = currentPayload.organSuggestion;
    // [Task #220 שלב ב] איבר שנכתב ע"י S13 — תגית כתומה בתווית האיבר, כל עוד הוא האיבר הנבחר
    const savedOrgan = currentPayload.currentOrganCode;
    document.getElementById('organGemini').innerHTML =
      (savedOrgan && selectedCode === savedOrgan && savedOrgan.indexOf(systemCode) === 0) ? geminiHintHtml(true) : '';
    let hint = '';
    if (sugg) {
      if (sugg.systemCode !== systemCode) {
        hint += suggestionHintHtml(sugg, false, 'שייך למערכת ' + sugg.systemCode + ', יש לבחור אותה קודם');
      } else {
        hint += suggestionHintHtml(sugg, !currentPayload.currentOrganCode && selectedCode === sugg.code);
      }
    }
    document.getElementById('organHint').innerHTML = hint;
  }

  function prevRow() {
    if (!currentPayload) return;
    clearStatusMsg(); // [Task #258] הודעת השורה הקודמת לא נשארת במעבר ידני
    const target = currentPayload.row - 1;
    if (target < currentPayload.firstDataRow) return;
    // [Task #256 שלב 4] מצב תרופות — טעינה דרך S15
    if (currentPayload.mode === 'medication') {
      google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_loadRowByNumber(target);
      return;
    }
    // [Task #261 שלב 4] מצב הנחיות — טעינה דרך S15
    if (currentPayload.mode === 'instruction') {
      google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_instrLoadRowByNumber(target);
      return;
    }
    // [Task #263 שלב 5] מצב מעבדה — טעינה דרך S15
    if (currentPayload.mode === 'lab') {
      google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_labLoadRowByNumber(target);
      return;
    }
    // [Task #264 שלב 4] מצב גנטיקה — טעינה דרך S15
    if (currentPayload.mode === 'gen') {
      google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_genLoadRowByNumber(target);
      return;
    }
    google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s16_loadRowByNumber(target);
  }

  function nextRow() {
    if (!currentPayload) return;
    clearStatusMsg(); // [Task #258] הודעת השורה הקודמת לא נשארת במעבר ידני
    const target = currentPayload.row + 1;
    if (target > currentPayload.lastRow) return;
    // [Task #256 שלב 4] מצב תרופות — טעינה דרך S15
    if (currentPayload.mode === 'medication') {
      google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_loadRowByNumber(target);
      return;
    }
    // [Task #261 שלב 4] מצב הנחיות — טעינה דרך S15
    if (currentPayload.mode === 'instruction') {
      google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_instrLoadRowByNumber(target);
      return;
    }
    // [Task #263 שלב 5] מצב מעבדה — טעינה דרך S15
    if (currentPayload.mode === 'lab') {
      google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_labLoadRowByNumber(target);
      return;
    }
    // [Task #264 שלב 4] מצב גנטיקה — טעינה דרך S15
    if (currentPayload.mode === 'gen') {
      google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_genLoadRowByNumber(target);
      return;
    }
    google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s16_loadRowByNumber(target);
  }

  // [Task #258] ניקוי הודעת הסטטוס — במעבר ידני בין שורות בלבד (אחרי אישור עם מעבר אוטומטי ההודעה נשארת)
  function clearStatusMsg() {
    const el = document.getElementById('statusMsg');
    el.className = '';
    el.textContent = '';
  }

  function doApprove() {
    if (!currentPayload) return;
    // [Task #256 שלב 4] מצב תרופות — אישור דרך S15
    if (currentPayload.mode === 'medication') { doApproveMedication(); return; }
    // [Task #261 שלב 4] מצב הנחיות — אישור דרך S15
    if (currentPayload.mode === 'instruction') { doApproveInstruction(); return; }
    // [Task #263 שלב 5] מצב מעבדה — אישור דרך S15
    if (currentPayload.mode === 'lab') { doApproveLab(); return; }
    // [Task #264 שלב 4] מצב גנטיקה — אישור דרך S15
    if (currentPayload.mode === 'gen') { doApproveGen(); return; }
    const sysCode   = document.getElementById('sysCodeSelect').value;
    const certCode  = document.getElementById('certaintySelect').value;
    const organCode = document.getElementById('organSelect').value;
    // [Task #220] המלצה נשלחת רק אם שונתה בחלון (אחרת null — לא נכתבת)
    const recoValue = document.getElementById('recoInput').value;
    const recoToSend = (recoValue.trim() !== (currentPayload.recommendations || '').trim()) ? recoValue : null;
    // [Task #224] מצב וצד איבר — נשלחים רק אם השדות הוצגו בחלון (אחרת null — לא נכתבים)
    const stateSel   = document.getElementById('organStateSelect');
    const sideSel    = document.getElementById('organSideSelect');
    const organState = stateSel ? stateSel.value : null;
    const organSide  = sideSel  ? sideSel.value  : null;
    // [Task #262] חומר גורם ותגובה — נשלחים רק אם השדות הוצגו בחלון (אחרת null — לא נכתבים)
    const allergenSel = document.getElementById('allergenSelect');
    const reactionInp = document.getElementById('reactionInput');
    const allergen    = allergenSel ? allergenSel.value : null;
    const reaction    = reactionInp ? reactionInp.value : null;
    // [Task #269] איברים משניים — נשלחים רק אם האזור הוצג בחלון (אחרת null — לא נכתבים)
    const secondaryOrgans = document.getElementById('secondaryChips')
      ? secondaryState.map(function(x) { return x.code; }) : null;
    // [Task #240] ממצא — נשלח רק אם השדות הוצגו בחלון (אחרת null — לא נכתב)
    const termInp = document.getElementById('findingTermInput');
    const finding = termInp ? {
      term:  termInp.value,
      size:  document.getElementById('findingSizeInput').value,
      cause: document.getElementById('findingCauseInput').value
    } : null;
    // [Task #271 ב1] היסטוריה ורקע — נשלחים רק אם האזור הוצג בחלון (אחרת null — לא נכתבים)
    const itemStatusSel = document.getElementById('itemStatusSelect');
    const relationSel   = document.getElementById('familyRelationSelect');
    const history = itemStatusSel ? {
      itemStatus: itemStatusSel.value,
      relation:   relationSel ? relationSel.value : ''
    } : null;

    const fieldValues = {};
    ['eventCode', 'specialty', 'severity', 'diagnosis'].forEach(function(key) {
      const sel  = document.getElementById('sel_' + key);
      const opt  = sel.options[sel.selectedIndex];
      fieldValues[key] = {
        code: sel.value || '',
        name: (opt && opt.getAttribute('data-name')) || ''
      };
    });

    google.script.run.withSuccessHandler(handleResult).withFailureHandler(handleError)
      .s16_approve(currentPayload.row, sysCode, certCode, fieldValues, organCode, recoToSend, organState, organSide, allergen, reaction, secondaryOrgans, finding, history);
  }

  function doSaveCatalogCode(key) {
    if (!currentPayload) return;
    // [Task #220 שלב ב] וודאות אינה ב-fields — תווית קבועה וללא טקסט גולמי (לא נשמרות מילות מפתח)
    const field   = currentPayload.fields[key] || { label: 'וודאות אבחנה', rawText: '' };
    const newCode = document.getElementById('newCode_' + key).value.trim();
    const newName = document.getElementById('newName_' + key).value.trim();
    if (!newCode) {
      handleError({ msg: "❌ חסר קוד חדש עבור " + field.label });
      return;
    }
    google.script.run.withSuccessHandler(handleResult).withFailureHandler(handleError)
      .s16_saveCatalogCode(key, field.rawText, newCode, newName);
  }

  function handleResult(result) {
    const el = document.getElementById('statusMsg');
    if (result && result.success) {
      el.className = 'ok';
      el.textContent = result.msg || '✅ בוצע';
      if (currentPayload) {
        // [Task #256 שלב 4] מצב תרופות — טעינה מחדש דרך S15
        if (currentPayload.mode === 'medication') {
          google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_loadRowByNumber(currentPayload.row);
        } else if (currentPayload.mode === 'instruction') {
          // [Task #261 שלב 4] מצב הנחיות — טעינה מחדש דרך S15
          google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_instrLoadRowByNumber(currentPayload.row);
        } else if (currentPayload.mode === 'lab') {
          // [Task #263 שלב 5] מצב מעבדה — טעינה מחדש דרך S15
          google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_labLoadRowByNumber(currentPayload.row);
        } else if (currentPayload.mode === 'gen') {
          // [Task #264 שלב 4] מצב גנטיקה — מעבר אוטומטי לשורה הבאה (בשורה האחרונה — טעינה מחדש)
          const nextGen = (currentPayload.row < currentPayload.lastRow) ? currentPayload.row + 1 : currentPayload.row;
          google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s15_genLoadRowByNumber(nextGen);
        } else {
          google.script.run.withSuccessHandler(render).withFailureHandler(handleError).s16_loadRowByNumber(currentPayload.row);
        }
      }
    } else {
      el.className = 'error';
      el.textContent = (result && result.msg) || '❌ שגיאה';
    }
  }
  // ════ [Task #256 שלב 4] מצב תרופות — תצוגת שורה מגליון תרופות_קבועות ════
  // ימין: נתוני המסמך (תצוגה), קוד ATC + נתוני קטלוג, מינון ותדירות, סוג
  // טיפול, סיבה. שמאל: מטא-דאטה ותצוגת מסמך מקור. קוד מאומת בקטלוג — שדות
  // הקטלוג נעולים (בצד השרת נתוני הקטלוג גוברים בכל מקרה).
  function renderMedication(p) {
    document.querySelector('.header-title').textContent = '💊 S15 — אימות תרופות';
    document.getElementById('rowMeta').textContent =
      'שורה ' + p.row + ' מתוך ' + p.lastRow + ' — ' + p.drugName;
    document.getElementById('statusBadge').textContent = p.enrichStatus || '—';

    const verified = p.catalogSource === 'verified';
    const lock     = verified ? ' disabled' : '';
    let sourceHint;
    if (verified) {
      sourceHint = '<div class="hint" style="color:#2e7d32; font-weight:bold;">✅ קוד מאומת בקטלוג — נתוני הקטלוג נעולים</div>';
    } else if (p.catalogSource === 'suggested') {
      sourceHint = '<div class="hint" style="color:#e65100; font-weight:bold;">🤖 הצעת Gemini — יש לאמת קוד ונתוני קטלוג</div>';
    } else {
      sourceHint = '<div class="hint">אין הצעה בקטלוג — ניתן להזין קוד ידנית או להשאיר ריק</div>';
    }

    let sysOptionsHtml = '<option value="">— ללא —</option>';
    (p.bodySystemOptions || []).forEach(function(opt) {
      const sel = (opt.code === p.catalog.system) ? ' selected' : '';
      sysOptionsHtml += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.nameHe) + '</option>';
    });

    // סוג טיפול — הצעה נבחרת מראש רק כשהשדה ריק
    const typePre      = !p.treatmentType && !!p.treatmentTypeSuggestion;
    const typeSelected = p.treatmentType || (typePre ? p.treatmentTypeSuggestion : '');
    let typeOptionsHtml = '<option value="">— בחר —</option>';
    (p.treatmentTypes || []).forEach(function(t) {
      const sel = (t === typeSelected) ? ' selected' : '';
      typeOptionsHtml += '<option value="' + esc(t) + '"' + sel + '>' + esc(t) + '</option>';
    });
    let typeHint = '';
    if (typePre) {
      typeHint = '<div class="hint" style="color:#e65100; font-weight:bold;">🤖 הוצע אוטומטית — יש לאמת</div>';
    } else if (p.treatmentTypeSuggestion && p.treatmentTypeSuggestion !== p.treatmentType) {
      typeHint = '<div class="hint">הצעה לפי תאריך הסיום והתדירות: ' + esc(p.treatmentTypeSuggestion) + '</div>';
    }

    function inputHtml(id, label, value, extra) {
      return '<div style="flex:1; min-width:0;"><label class="edit-label">' + label + '</label>' +
        '<input type="text" id="' + id + '" value="' + esc(value) + '"' + (extra || '') + '></div>';
    }

    const dates = (p.startDate ? 'מ-' + p.startDate : '') + (p.endDate ? ' עד ' + p.endDate : '');

    document.getElementById('rightCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">התרופה במסמך (תצוגה בלבד)</div>' +
        '<div class="field-row"><div class="field-label">שם התרופה</div><div class="field-value">' + esc(p.drugName) + '</div></div>' +
        '<div class="field-row"><div class="field-label">מינון</div><div class="field-value">' + esc(p.dosageText) + '</div></div>' +
        '<div class="field-row"><div class="field-label">תדירות</div><div class="field-value">' + esc(p.frequencyText) + '</div></div>' +
        '<div class="field-row"><div class="field-label">תאריכים</div><div class="field-value">' + esc(dates) + '</div></div>' +
      '</div>' +
      '<div class="section">' +
        '<div class="section-title">קוד ATC וקטלוג</div>' +
        '<div style="display:flex; gap:8px;">' +
          inputHtml('medCode', 'קוד ATC (7 תווים)', p.code, ' maxlength="7" style="text-transform:uppercase;"') +
          inputHtml('medActive', 'חומר פעיל', p.catalog.name, lock) +
        '</div>' +
        sourceHint +
        '<div style="display:flex; gap:8px; margin-top:4px;">' +
          inputHtml('medGroup', 'קבוצה טיפולית', p.catalog.desc, lock) +
          '<div style="flex:1; min-width:0;"><label class="edit-label">מערכת גוף</label>' +
            '<select id="medSystem"' + lock + '>' + sysOptionsHtml + '</select></div>' +
        '</div>' +
        // [Task #266] תצוגה בלבד — השרת קובע את השמות: קוד מאומת — שמות הקטלוג; קוד חדש — שם התרופה בשורה
        '<div style="margin-top:4px;">' + inputHtml('medTradeNames', 'שמות מסחריים (תצוגה — בקוד חדש נשמר שם התרופה בלבד)', verified ? p.catalog.raw : p.drugName, ' disabled') + '</div>' +
      '</div>' +
      '<div class="section">' +
        '<div class="section-title">מינון ותדירות</div>' +
        '<div style="display:flex; gap:8px;">' +
          inputHtml('medDoseAmount', 'כמות', p.doseAmount) +
          inputHtml('medDoseUnit', 'יחידה', p.doseUnit) +
          inputHtml('medTimesPerDay', 'פעמים ביום', p.timesPerDay) +
          inputHtml('medDaysPerWeek', 'ימים בשבוע', p.daysPerWeek) +
        '</div>' +
      '</div>' +
      '<div class="section">' +
        '<div style="display:flex; gap:8px;">' +
          '<div style="flex:1; min-width:0;"><label class="edit-label">סוג טיפול (חובה)</label>' +
            '<select id="medTreatmentType">' + typeOptionsHtml + '</select>' + typeHint + '</div>' +
          inputHtml('medReason', 'סיבת הטיפול', p.reason) +
        '</div>' +
      '</div>';

    const previewUrl = p.sourceUrl ? p.sourceUrl.replace('/view', '/preview') : '';
    const sourceLink = p.sourceUrl
      ? '<a class="source-link" href="' + p.sourceUrl + '" target="_blank">פתח בלשונית חדשה ↗</a>'
      : '';

    document.getElementById('leftCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">מטא-דאטה</div>' +
        '<div class="field-row"><div class="field-label">מוסד / רופא</div><div class="field-value">' + esc(p.docIssuer) + '</div></div>' +
        '<div class="field-row"><div class="field-label">תאריך התחלה</div><div class="field-value">' + esc(p.startDate) + '</div></div>' +
        '<div class="field-row"><div class="field-label">תאריך סיום</div><div class="field-value">' + esc(p.endDate || '—') + '</div></div>' +
      '</div>' +
      '<div class="section" style="flex:1; display:flex; flex-direction:column; min-height:0;">' +
        '<div class="section-title">📄 מסמך מקור</div>' +
        (previewUrl
          ? '<iframe class="file-preview" src="' + previewUrl + '" frameborder="0" allowfullscreen></iframe>'
          : '<div class="hint">אין מסמך מקור לשורה זו</div>') +
        sourceLink +
      '</div>';
  }

  // ════ [Task #256 שלב 4] אישור שורת תרופה — s15_approve (S15_EnrichCatalog.gs) ════
  function doApproveMedication() {
    function val(id) { return document.getElementById(id).value.trim(); }
    const v = {
      code:             val('medCode').toUpperCase(),
      activeIngredient: val('medActive'),
      therapeuticGroup: val('medGroup'),
      medicalSystem:    document.getElementById('medSystem').value,
      tradeNames:       val('medTradeNames'),
      doseAmount:       val('medDoseAmount'),
      doseUnit:         val('medDoseUnit'),
      timesPerDay:      val('medTimesPerDay'),
      daysPerWeek:      val('medDaysPerWeek'),
      reason:           val('medReason'),
      treatmentType:    document.getElementById('medTreatmentType').value
    };
    if (!v.treatmentType) {
      handleError({ msg: "❌ יש לבחור סוג טיפול (כרוני / זמני / לפי הצורך)" });
      return;
    }
    google.script.run.withSuccessHandler(handleResult).withFailureHandler(handleError)
      .s15_approve(currentPayload.row, v);
  }

    // ════ [Task #261 שלב 4] מצב הנחיות — תצוגת שורה מגליון הנחיות_רפואיות_ומשימות ════
  // ימין: ההנחיה במסמך (תצוגה), סוג (רשימה סגורה), אופי, קוד יעד, מערכת גוף,
  // סטטוס ותאריך יעד. שמאל: מטא-דאטה ותצוגת מסמך מקור. אין "+ קוד חדש".
  function renderInstruction(p) {
    document.querySelector('.header-title').textContent = '📋 S15 — אימות הנחיות';
    document.getElementById('rowMeta').textContent =
      'שורה ' + p.row + ' מתוך ' + p.lastRow + ' — ' + p.text;
    document.getElementById('statusBadge').textContent = p.enrichStatus || '—';

    const suggested  = p.enrichStatus === 'הוצע';
    const suggHint   = suggested
      ? '<div class="hint" style="color:#e65100; font-weight:bold;">🤖 הוצע בהעשרה — יש לאמת</div>'
      : '';

    let typeOptionsHtml = '<option value="">— בחר —</option>';
    (p.typeOptions || []).forEach(function(opt) {
      const sel = (opt.code === p.code) ? ' selected' : '';
      typeOptionsHtml += '<option value="' + esc(opt.code) + '" data-kind="' + esc(opt.defaultKind) + '"' + sel + '>' +
        esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
    });

    let kindOptionsHtml = '<option value="">— בחר —</option>';
    (p.kinds || []).forEach(function(k) {
      const sel = (k === p.kind) ? ' selected' : '';
      kindOptionsHtml += '<option value="' + esc(k) + '"' + sel + '>' + esc(k) + '</option>';
    });

    let targetOptionsHtml = '<option value="">— ללא יעד —</option>';
    (p.targetGroups || []).forEach(function(g) {
      targetOptionsHtml += '<optgroup label="' + esc(g.label) + '">';
      g.options.forEach(function(opt) {
        const sel = (opt.code === p.target) ? ' selected' : '';
        targetOptionsHtml += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
      });
      targetOptionsHtml += '</optgroup>';
    });

    let sysOptionsHtml = '<option value="">— ללא —</option>';
    (p.bodySystemOptions || []).forEach(function(opt) {
      const sel = (opt.code === p.medicalSystem) ? ' selected' : '';
      sysOptionsHtml += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.nameHe) + '</option>';
    });

    let statusOptionsHtml = '<option value="">— בחר —</option>';
    (p.statuses || []).forEach(function(s) {
      const sel = (s === p.status) ? ' selected' : '';
      statusOptionsHtml += '<option value="' + esc(s) + '"' + sel + '>' + esc(s) + '</option>';
    });

    function selectBox(id, label, optionsHtml, extra) {
      return '<div style="flex:1; min-width:0;"><label class="edit-label">' + label + '</label>' +
        '<select id="' + id + '"' + (extra || '') + '>' + optionsHtml + '</select></div>';
    }

    document.getElementById('rightCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">ההנחיה במסמך (תצוגה בלבד)</div>' +
        '<div class="field-row"><div class="field-label">תיאור</div><div class="field-value">' + esc(p.text) + '</div></div>' +
        '<div class="field-row"><div class="field-label">סוג מהחילוץ</div><div class="field-value">' + esc(p.rawType) + '</div></div>' +
        '<div class="field-row"><div class="field-label">תאריך ההנחיה</div><div class="field-value">' + esc(p.instructionDate) + '</div></div>' +
      '</div>' +
      '<div class="section">' +
        '<div class="section-title">סיווג ההנחיה</div>' +
        '<div style="display:flex; gap:8px;">' +
          selectBox('instrCode', 'סוג ההנחיה (רשימה סגורה)', typeOptionsHtml, ' onchange="updateInstrKindHint()"') +
          selectBox('instrKind', 'אופי', kindOptionsHtml, ' onchange="updateInstrKindHint()"') +
        '</div>' +
        '<div id="instrKindHint"></div>' +
        suggHint +
        '<div style="display:flex; gap:8px; margin-top:4px;">' +
          selectBox('instrTarget', 'קוד יעד (אופציונלי)', targetOptionsHtml) +
          selectBox('instrSystem', 'מערכת גוף', sysOptionsHtml) +
        '</div>' +
      '</div>' +
      '<div class="section">' +
        '<div class="section-title">מחזור חיים</div>' +
        '<div style="display:flex; gap:8px;">' +
          selectBox('instrStatus', 'סטטוס (חובה)', statusOptionsHtml) +
          '<div style="flex:1; min-width:0;"><label class="edit-label">תאריך יעד (DD/MM/YYYY או ריק)</label>' +
            '<input type="text" id="instrDue" value="' + esc(p.dueDate) + '" placeholder="DD/MM/YYYY"></div>' +
        '</div>' +
      '</div>';

    updateInstrKindHint();

    const previewUrl = p.sourceUrl ? p.sourceUrl.replace('/view', '/preview') : '';
    const sourceLink = p.sourceUrl
      ? '<a class="source-link" href="' + p.sourceUrl + '" target="_blank">פתח בלשונית חדשה ↗</a>'
      : '';

    document.getElementById('leftCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">מטא-דאטה</div>' +
        '<div class="field-row"><div class="field-label">מוסד / רופא</div><div class="field-value">' + esc(p.docIssuer) + '</div></div>' +
        '<div class="field-row"><div class="field-label">תאריך ההנחיה</div><div class="field-value">' + esc(p.instructionDate) + '</div></div>' +
        '<div class="field-row"><div class="field-label">תאריך יעד</div><div class="field-value">' + esc(p.dueDate || '—') + '</div></div>' +
      '</div>' +
      '<div class="section" style="flex:1; display:flex; flex-direction:column; min-height:0;">' +
        '<div class="section-title">📄 מסמך מקור</div>' +
        (previewUrl
          ? '<iframe class="file-preview" src="' + previewUrl + '" frameborder="0" allowfullscreen></iframe>'
          : '<div class="hint">אין מסמך מקור לשורה זו</div>') +
        sourceLink +
      '</div>';
  }

  // ════ [Task #261 שלב 4] רמז ברירת המחדל של האופי לפי הסוג שנבחר ════
  function updateInstrKindHint() {
    const codeSel = document.getElementById('instrCode');
    const kindSel = document.getElementById('instrKind');
    const hintEl  = document.getElementById('instrKindHint');
    if (!codeSel || !kindSel || !hintEl) return;
    const opt = codeSel.options[codeSel.selectedIndex];
    const def = (opt && opt.getAttribute('data-kind')) || '';
    if (!def) { hintEl.innerHTML = ''; return; }
    hintEl.innerHTML = (kindSel.value && kindSel.value !== def)
      ? '<div class="hint">ברירת המחדל לסוג זה: ' + esc(def) + '</div>'
      : '';
  }

  // ════ [Task #261 שלב 4] אישור שורת הנחיה — s15_instrApprove (S15_EnrichCatalog.gs) ════
  function doApproveInstruction() {
    const v = {
      code:          document.getElementById('instrCode').value,
      kind:          document.getElementById('instrKind').value,
      target:        document.getElementById('instrTarget').value,
      medicalSystem: document.getElementById('instrSystem').value,
      status:        document.getElementById('instrStatus').value,
      dueDate:       document.getElementById('instrDue').value.trim()
    };
    if (!v.code)   { handleError({ msg: "❌ יש לבחור סוג הנחיה" }); return; }
    if (!v.kind)   { handleError({ msg: "❌ יש לבחור אופי (מתמשכת / משימה)" }); return; }
    if (!v.status) { handleError({ msg: "❌ יש לבחור סטטוס (פתוח / בוצע / בוטל)" }); return; }
    google.script.run.withSuccessHandler(handleResult).withFailureHandler(handleError)
      .s15_instrApprove(currentPayload.row, v);
  }

  // ════ [Task #263 שלב 5] מצב מעבדה — תצוגת שורה מגליון בדיקות_דם ════
  // ימין: הבדיקה במסמך (תצוגה), קוד LOINC ונתוני קטלוג, מערכת גוף, פאנל
  // (רשימה סגורה), ערך מספרי, יחידה וטווח (O-R, ניתנים לעריכה). שמאל:
  // מטא-דאטה ותצוגת מסמך מקור. קוד מאומת — שדות הקטלוג נעולים.
  function renderLab(p) {
    document.querySelector('.header-title').textContent = '🧪 S15 — אימות מעבדה ומדדים';
    document.getElementById('rowMeta').textContent =
      'שורה ' + p.row + ' מתוך ' + p.lastRow + ' — ' + p.testName;
    document.getElementById('statusBadge').textContent = p.enrichStatus || '—';

    const verified = p.catalogSource === 'verified';
    const lock     = verified ? ' disabled' : '';
    let sourceHint;
    if (verified) {
      sourceHint = '<div class="hint" style="color:#2e7d32; font-weight:bold;">✅ קוד מאומת בקטלוג — נתוני הקטלוג נעולים</div>';
    } else if (p.catalogSource === 'suggested') {
      sourceHint = '<div class="hint" style="color:#e65100; font-weight:bold;">🤖 הצעת Gemini — יש לאמת קוד ונתוני קטלוג</div>';
    } else {
      sourceHint = '<div class="hint">אין הצעה בקטלוג — ניתן להזין קוד ידנית או להשאיר ריק</div>';
    }

    let sysOptionsHtml = '<option value="">— ללא —</option>';
    (p.bodySystemOptions || []).forEach(function(opt) {
      const sel = (opt.code === p.catalog.system) ? ' selected' : '';
      sysOptionsHtml += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.nameHe) + '</option>';
    });

    let panelOptionsHtml = '<option value="">— בחר —</option>';
    (p.panelOptions || []).forEach(function(opt) {
      const sel = (opt.code === p.panel) ? ' selected' : '';
      panelOptionsHtml += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
    });

    function inputHtml(id, label, value, extra) {
      return '<div style="flex:1; min-width:0;"><label class="edit-label">' + label + '</label>' +
        '<input type="text" id="' + id + '" value="' + esc(value) + '"' + (extra || '') + '></div>';
    }
    function rowHtml(label, value) {
      return '<div class="field-row"><div class="field-label">' + label + '</div><div class="field-value">' + esc(value) + '</div></div>';
    }

    document.getElementById('rightCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">הבדיקה במסמך (תצוגה בלבד)</div>' +
        rowHtml('שם הבדיקה', p.testName) + rowHtml('קבוצה', p.category) +
        rowHtml('ערך', p.valueText) + rowHtml('טווח נורמה', p.normalRange) +
        rowHtml('סטטוס', p.labStatus) + rowHtml('סוג דגימה', p.specimen) +
      '</div>' +
      '<div class="section">' +
        '<div class="section-title">קוד LOINC וקטלוג</div>' +
        '<div style="display:flex; gap:8px;">' +
          inputHtml('labCode', 'קוד LOINC (למשל 718-7)', p.code, ' oninput="updateLabCodeHint()"') +
          inputHtml('labComponent', 'שם המאפיין (אנגלית)', p.catalog.name, lock) +
        '</div>' +
        sourceHint + '<div id="labCodeHint"></div>' +
        '<div style="display:flex; gap:8px; margin-top:4px;">' +
          inputHtml('labDesc', 'תיאור (עברית)', p.catalog.desc, lock) +
          '<div style="flex:1; min-width:0;"><label class="edit-label">מערכת גוף</label>' +
            '<select id="labSystem"' + lock + '>' + sysOptionsHtml + '</select></div>' +
        '</div>' +
        // [Task #266] תצוגה בלבד — השרת קובע את השמות: קוד מאומת — שמות הקטלוג; קוד חדש — שם הבדיקה בשורה
        '<div style="margin-top:4px;">' + inputHtml('labRawNames', 'שמות במסמכים (תצוגה — בקוד חדש נשמר שם הבדיקה בלבד)', verified ? p.catalog.raw : p.testName, ' disabled') + '</div>' +
        '<div style="margin-top:4px;"><label class="edit-label">פאנל (חובה, רשימה סגורה)</label>' +
          '<select id="labPanel">' + panelOptionsHtml + '</select></div>' +
      '</div>' +
      '<div class="section">' +
        '<div class="section-title">ערך, יחידה וטווח</div>' +
        '<div style="display:flex; gap:8px;">' +
          inputHtml('labValueNum', 'ערך מספרי', p.valueNum) +
          inputHtml('labUnit', 'יחידה', p.unit) +
          inputHtml('labRefLow', 'גבול תחתון', p.refLow) +
          inputHtml('labRefHigh', 'גבול עליון', p.refHigh) +
        '</div>' +
      '</div>';

    updateLabCodeHint();
    renderLabLeftCol(p);
  }

    // ════ [Task #263 שלב 5] מצב מעבדה — עמודה שמאלית: מטא-דאטה ומסמך מקור ════
  function renderLabLeftCol(p) {
    const previewUrl = p.sourceUrl ? p.sourceUrl.replace('/view', '/preview') : '';
    const sourceLink = p.sourceUrl
      ? '<a class="source-link" href="' + p.sourceUrl + '" target="_blank">פתח בלשונית חדשה ↗</a>'
      : '';

    document.getElementById('leftCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">מטא-דאטה</div>' +
        '<div class="field-row"><div class="field-label">מוסד / רופא</div><div class="field-value">' + esc(p.docIssuer) + '</div></div>' +
        '<div class="field-row"><div class="field-label">תאריך הבדיקה</div><div class="field-value">' + esc(p.testDate) + '</div></div>' +
        '<div class="field-row"><div class="field-label">הערת רופא</div><div class="field-value">' + esc(p.doctorNote || '—') + '</div></div>' +
      '</div>' +
      '<div class="section" style="flex:1; display:flex; flex-direction:column; min-height:0;">' +
        '<div class="section-title">📄 מסמך מקור</div>' +
        (previewUrl
          ? '<iframe class="file-preview" src="' + previewUrl + '" frameborder="0" allowfullscreen></iframe>'
          : '<div class="hint">אין מסמך מקור לשורה זו</div>') +
        sourceLink +
      '</div>';
  }

  // ════ [Task #263 שלב 5] התראת קוד כפול (לא חוסמת) — לפי knownCodes מהשרת ════
  function updateLabCodeHint() {
    const el = document.getElementById('labCodeHint');
    if (!el || !currentPayload) return;
    const code = document.getElementById('labCode').value.trim().toUpperCase();
    function norm(t) { return String(t || '').toUpperCase().replace(/[^A-Z0-9\u0590-\u05FF]/g, ''); }
    if (!code) { el.innerHTML = '<div class="hint">ללא קוד — הקטלוג לא ישתנה באישור</div>'; return; }
    const known = (currentPayload.knownCodes || {})[code];
    if (!known) { el.innerHTML = '<div class="hint">קוד חדש — ייווסף לקטלוג באישור</div>'; return; }
    const me     = norm(currentPayload.testName);
    const others = (known.raw || []).filter(function(n) { return norm(n) !== me; });
    const label  = (known.source === 'verified' ? 'מאומת' : 'מוצע') + (known.name ? ': ' + known.name : '');
    el.innerHTML = others.length
      ? '<div class="hint" style="color:#c62828; font-weight:bold;">⚠️ הקוד כבר משויך ל: ' + esc(others.join(', ')) +
        ' (' + esc(label) + ') — יש לוודא; האישור מותר</div>'
      : '<div class="hint">קוד ' + esc(label) + '</div>';
  }

  // ════ [Task #263 שלב 5] אישור שורת מעבדה — s15_labApprove (S15_EnrichCatalog.gs) ════
  function doApproveLab() {
    function val(id) { return document.getElementById(id).value.trim(); }
    const v = {
      code:          val('labCode').toUpperCase(),
      componentName: val('labComponent'),
      description:   val('labDesc'),
      rawNames:      val('labRawNames'),
      medicalSystem: document.getElementById('labSystem').value,
      panel:         document.getElementById('labPanel').value,
      valueNum:      val('labValueNum'),
      unit:          val('labUnit'),
      refLow:        val('labRefLow'),
      refHigh:       val('labRefHigh')
    };
    if (!v.panel) { handleError({ msg: "❌ יש לבחור פאנל מהרשימה" }); return; }
    google.script.run.withSuccessHandler(handleResult).withFailureHandler(handleError)
      .s15_labApprove(currentPayload.row, v);
  }

  // ════ [Task #264 שלב 4] מצב גנטיקה — תצוגת שורה מגליון בדיקות_גנטיות ════
  // ימין: התכונה במסמך (תצוגה בלבד, כולל הנטייה), קוד תכונה (בחירה מהקודים
  // המוכרים בלבד) ונתוני קטלוג, פאנל (רשימה סגורה, PNL-G), ומקטע גן — רק
  // כשיש בשורה גן/וריאנט/גנוטיפ/סיווג. שמאל: renderLabLeftCol (ללא שינוי).
  // קוד מאומת — שדות הקטלוג נעולים. שמות המסמכים לא נשלחים מהחלון (#266).
  function renderGen(p) {
    document.querySelector('.header-title').textContent = '🧬 S15 — אימות גנטיקה';
    document.getElementById('rowMeta').textContent =
      'שורה ' + p.row + ' מתוך ' + p.lastRow + ' — ' + p.traitName;
    document.getElementById('statusBadge').textContent = p.enrichStatus || '—';

    const known = p.knownCodes || {};
    const codes = Object.keys(known).sort();
    let codeOptionsHtml = (p.code && known[p.code]) ? '' : '<option value="">— בחר —</option>';
    codes.forEach(function(code) {
      const k   = known[code];
      const sel = (code === p.code) ? ' selected' : '';
      // [Task #229] הסימון לפני הקוד — כדי שלא ייחתך בשם ארוך
      codeOptionsHtml += '<option value="' + esc(code) + '"' + sel + '>' +
        (k.source === 'verified' ? '✅ ' : '🤖 ') + esc(code) + ' — ' + esc(k.name) + '</option>';
    });

    let sysOptionsHtml = '<option value="">— ללא —</option>';
    (p.bodySystemOptions || []).forEach(function(opt) {
      sysOptionsHtml += '<option value="' + esc(opt.code) + '">' + esc(opt.code) + ' — ' + esc(opt.nameHe) + '</option>';
    });

    let panelOptionsHtml = '<option value="">— בחר —</option>';
    (p.panelOptions || []).forEach(function(opt) {
      const sel = (opt.code === p.panel) ? ' selected' : '';
      panelOptionsHtml += '<option value="' + esc(opt.code) + '"' + sel + '>' + esc(opt.code) + ' — ' + esc(opt.name) + '</option>';
    });

    function inputHtml(id, label, value, extra) {
      return '<div style="flex:1; min-width:0;"><label class="edit-label">' + label + '</label>' +
        '<input type="text" id="' + id + '" value="' + esc(value) + '"' + (extra || '') + '></div>';
    }
    function rowHtml(label, value) {
      return '<div class="field-row"><div class="field-label">' + label + '</div><div class="field-value">' + esc(value) + '</div></div>';
    }

    const hasGene = !!(p.geneSymbol || p.geneVariant || p.variantId || p.genotype || p.acmg);
    let geneHtml = '';
    if (hasGene) {
      const geneLock = (p.geneSource === 'verified') ? ' disabled' : '';
      let geneHint;
      if (p.geneSource === 'verified') {
        geneHint = '<div class="hint" style="color:#2e7d32; font-weight:bold;">✅ גן מאומת בקטלוג — נתוני הגן נעולים</div>';
      } else if (p.geneSource === 'suggested') {
        geneHint = '<div class="hint" style="color:#e65100; font-weight:bold;">🤖 הצעת Gemini — הגן ייווסף לקטלוג באישור</div>';
      } else {
        geneHint = '<div class="hint">גן תקין שאינו בקטלוג ייווסף לקטלוג באישור; ריק — ללא גן</div>';
      }
      geneHtml =
        '<div class="section">' +
          '<div class="section-title">גן</div>' +
          '<div style="display:flex; gap:8px;">' +
            inputHtml('genGeneSymbol', 'סמל הגן (למשל MTHFR)', p.geneSymbol) +
            inputHtml('genGeneName', 'שם הגן', p.gene.name, geneLock) +
          '</div>' +
          '<div style="margin-top:4px;">' + inputHtml('genGeneDesc', 'תיאור הגן (עברית)', p.gene.desc, geneLock) + '</div>' +
          geneHint +
          rowHtml('גן או וריאנט במסמך', p.geneVariant) + rowHtml('וריאנט', p.variantId) +
          rowHtml('גנוטיפ', p.genotype) + rowHtml('סיווג ACMG', p.acmg) +
        '</div>';
    }

    document.getElementById('rightCol').innerHTML =
      '<div class="section">' +
        '<div class="section-title">התכונה במסמך (תצוגה בלבד)</div>' +
        rowHtml('שם התכונה', p.traitName) + rowHtml('כותרת הקטע', p.panelName) +
        rowHtml('משמעות', p.significance) + rowHtml('נטייה', p.tendency) +
        rowHtml('המלצה', p.recommendation) +
      '</div>' +
      '<div class="section">' +
        '<div class="section-title">קוד תכונה וקטלוג</div>' +
        '<div style="display:flex; gap:8px;">' +
          '<div style="flex:1; min-width:0;"><label class="edit-label">קוד תכונה (חובה, מהרשימה)</label>' +
            '<select id="genCode" onchange="onGenCodeChange()">' + codeOptionsHtml + '</select></div>' +
          inputHtml('genTraitName', 'שם אחיד (עברית)', '') +
        '</div>' +
        '<div id="genSourceHint"></div><div id="genCodeHint"></div>' +
        '<div style="display:flex; gap:8px; margin-top:4px;">' +
          inputHtml('genDesc', 'תיאור (עברית)', '') +
          '<div style="flex:1; min-width:0;"><label class="edit-label">מערכת גוף</label>' +
            '<select id="genSystem">' + sysOptionsHtml + '</select></div>' +
        '</div>' +
        '<div style="margin-top:4px;"><label class="edit-label">פאנל (חובה, רשימה סגורה)</label>' +
          '<select id="genPanel">' + panelOptionsHtml + '</select></div>' +
      '</div>' +
      geneHtml;

    onGenCodeChange();
    renderLabLeftCol(p);
  }

  // ════ [Task #264 שלב 4] החלפת קוד תכונה — שם, תיאור ומערכת מנתוני הקוד ════
  // קוד מאומת — השדות נעולים; קוד ממתין — ניתנים לעריכה. קוד הנוכחי של
  // השורה — המערכת שבשורה גוברת על הצעת הקוד (כפי שנכתבה בהעשרה).
  function onGenCodeChange() {
    if (!currentPayload) return;
    const p      = currentPayload;
    const code   = document.getElementById('genCode').value;
    const k      = (p.knownCodes || {})[code];
    const isOwn  = (code === p.code);
    const locked = !!(k && k.source === 'verified');

    const nameEl = document.getElementById('genTraitName');
    const descEl = document.getElementById('genDesc');
    const sysEl  = document.getElementById('genSystem');
    nameEl.value = k ? k.name : '';
    descEl.value = k ? k.desc : '';
    sysEl.value  = (isOwn && !locked) ? (p.catalog.system || '') : ((k && k.system) || '');
    nameEl.disabled = locked;
    descEl.disabled = locked;
    sysEl.disabled  = locked;

    let hint;
    if (!code) {
      hint = '<div class="hint" style="color:#c62828;">יש לבחור קוד תכונה מהרשימה</div>';
    } else if (locked) {
      hint = '<div class="hint" style="color:#2e7d32; font-weight:bold;">✅ קוד מאומת בקטלוג — נתוני הקטלוג נעולים</div>';
    } else {
      hint = '<div class="hint" style="color:#e65100; font-weight:bold;">🤖 הצעת Gemini — הקוד ייווסף לקטלוג באישור</div>';
    }
    document.getElementById('genSourceHint').innerHTML = hint;
    updateGenCodeHint();
  }

  // ════ [Task #264 שלב 4] התראת קוד כפול (לא חוסמת) — שמות אחרים על אותו קוד ════
  function updateGenCodeHint() {
    const el = document.getElementById('genCodeHint');
    if (!el || !currentPayload) return;
    const code = document.getElementById('genCode').value;
    const k    = (currentPayload.knownCodes || {})[code];
    if (!k) { el.innerHTML = ''; return; }
    function norm(t) { return String(t || '').toUpperCase().replace(/[^A-Z0-9\u0590-\u05FF]/g, ''); }
    const me     = norm(currentPayload.traitName);
    const others = (k.raw || []).filter(function(n) { return norm(n) !== me; });
    el.innerHTML = others.length
      ? '<div class="hint" style="color:#c62828; font-weight:bold;">⚠️ הקוד כבר משויך ל: ' + esc(others.join(', ')) +
        ' — יש לוודא שזו אותה תכונה; האישור מותר</div>'
      : '';
  }

  // ════ [Task #264 שלב 4] אישור שורת גנטיקה — s15_genApprove (S15_EnrichCatalog.gs) ════
  // geneSymbol: null כשמקטע הגן לא הוצג — השרת לא נוגע בעמודת הגן
  function doApproveGen() {
    function val(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; }
    const geneEl = document.getElementById('genGeneSymbol');
    const v = {
      code:            document.getElementById('genCode').value,
      traitName:       val('genTraitName'),
      description:     val('genDesc'),
      medicalSystem:   document.getElementById('genSystem').value,
      panel:           document.getElementById('genPanel').value,
      geneSymbol:      geneEl ? geneEl.value.trim() : null,
      geneName:        val('genGeneName'),
      geneDescription: val('genGeneDesc')
    };
    if (!v.code)  { handleError({ msg: "❌ יש לבחור קוד תכונה מהרשימה" }); return; }
    if (!v.panel) { handleError({ msg: "❌ יש לבחור פאנל מהרשימה" }); return; }
    google.script.run.withSuccessHandler(handleResult).withFailureHandler(handleError)
      .s15_genApprove(currentPayload.row, v);
  }
  function handleError(err) {
    const el = document.getElementById('statusMsg');
    el.className = 'error';
    el.textContent = (err && err.msg) ? err.msg : '❌ שגיאה לא צפויה';
  }

  initUI();
</script>
</body>
</html>