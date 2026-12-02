<!--
  MedicalPilot — S01_SystemDialog.html
  @version 1.0.0 | @updated 30/11/2026 21:15 | @service S01
  @git https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/S01_SystemDialog.html
  @description חלון S01 — "בדיקת תקינות מערכת": זמינות השירותים והנתונים (לא הרשאות Google — אלה ב-S02).
               טבלת בדיקות מהשרת (checkSystemHealth): שירות | סטטוס | פירוט. פס סיכום (ירוק — הכול תקין;
               כתום — כמה נכשלו), שורת מידע (גרסה ושעה), ולכל שורה שנכשלה הוראה וכפתור "בדוק שוב".
               אותו עיצוב כמו S02_AccessDialog.html.
  @callers    System_HealthCheck.gs (showSystemHealthDialog — מאייקון S01 דרך checkSystemMorning)
  @functions  loadReport, renderReport, renderSummary, buildRow, buildDetailCell, runRecheck, updateRow, showError
  @changes    [v1.0.0] Task #241 — יצירה ראשונית: מחליף שלוש הודעות ברצף (runSystemHealthCheck,
              checkPermissions, toast) בחלון אחד.
-->
<!DOCTYPE html>
<html dir="rtl">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 13px;
    background: #f5f7fa;
    color: #1a1a2e;
    direction: rtl;
    padding: 14px;
  }

  h2 {
    font-size: 15px;
    color: #1a3a5c;
    margin-bottom: 6px;
  }

  .info {
    font-size: 12px;
    color: #555;
    margin-bottom: 10px;
  }

  .summary {
    border-radius: 6px;
    padding: 8px 12px;
    margin-bottom: 10px;
    font-size: 13px;
    line-height: 1.6;
  }
  .summary.ok   { background: #e8f5e9; border: 1px solid #a5d6a7; color: #1b5e20; }
  .summary.fail { background: #fff3e0; border: 1px solid #ffb74d; color: #7a4100; }

  table {
    width: 100%;
    border-collapse: collapse;
    background: #fff;
    border-radius: 6px;
    overflow: hidden;
    box-shadow: 0 1px 4px rgba(0,0,0,0.08);
  }

  th, td {
    padding: 7px 10px;
    text-align: right;
    border-bottom: 1px solid #eef2f7;
    vertical-align: middle;
  }

  th {
    background: #eef2f7;
    font-size: 12px;
    color: #444;
  }

  .status-ok   { color: #1a8a4a; font-weight: 600; white-space: nowrap; }
  .status-fail { color: #c62828; font-weight: 600; white-space: nowrap; }

  .detail {
    font-size: 12px;
    color: #333;
    display: block;
  }

  .hint {
    font-size: 11px;
    color: #777;
    display: block;
    margin: 3px 0 4px;
  }

  button.recheck-btn {
    padding: 3px 10px;
    border-radius: 5px;
    border: 1px solid #1a3a5c;
    background: #fff;
    color: #1a3a5c;
    cursor: pointer;
    font-size: 12px;
  }

  button.recheck-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .loading {
    padding: 20px;
    text-align: center;
    color: #777;
  }
</style>
</head>
<body>

  <h2>S01 — בדיקת תקינות מערכת</h2>

  <div id="info" class="info"></div>
  <div id="summary" class="summary" style="display:none;"></div>
  <div id="loadingMsg" class="loading">טוען בדיקות...</div>
  <table id="healthTable" style="display:none;">
    <thead>
      <tr>
        <th>שירות</th>
        <th>סטטוס</th>
        <th>פירוט</th>
      </tr>
    </thead>
    <tbody id="healthTbody"></tbody>
  </table>

<script>
  // [Task #241] זמינות שירותים ונתונים בלבד — הרשאות Google נבדקות בחלון S02.
  var currentItems = {};
  var itemOrder    = [];

  function loadReport() {
    google.script.run
      .withSuccessHandler(renderReport)
      .withFailureHandler(showError)
      .checkSystemHealth();
  }

  function renderReport(report) {
    document.getElementById('info').textContent = report.info || '';
    currentItems = {};
    itemOrder    = [];
    var tbody = document.getElementById('healthTbody');
    tbody.innerHTML = '';
    (report.items || []).forEach(function(item) {
      currentItems[item.key] = item;
      itemOrder.push(item.key);
      tbody.appendChild(buildRow(item));
    });
    document.getElementById('loadingMsg').style.display = 'none';
    document.getElementById('healthTable').style.display = '';
    renderSummary();
  }

  function renderSummary() {
    var failed = itemOrder.filter(function(k) { return !currentItems[k].ok; });
    var box = document.getElementById('summary');
    if (failed.length === 0) {
      box.className = 'summary ok';
      box.textContent = '✅ כל ' + itemOrder.length + ' הבדיקות תקינות.';
    } else {
      box.className = 'summary fail';
      box.textContent = '⚠️ ' + failed.length + ' מתוך ' + itemOrder.length +
        ' בדיקות נכשלו. ההוראה מופיעה בכל שורה שנכשלה.';
    }
    box.style.display = '';
  }

  function buildRow(item) {
    var tr = document.createElement('tr');
    tr.id = 'row-' + item.key;

    var tdLabel = document.createElement('td');
    tdLabel.textContent = item.label;
    tr.appendChild(tdLabel);

    var tdStatus = document.createElement('td');
    var span = document.createElement('span');
    span.className = item.ok ? 'status-ok' : 'status-fail';
    span.textContent = item.ok ? 'תקין ✓' : 'נכשל ✗';
    tdStatus.appendChild(span);
    tr.appendChild(tdStatus);

    var tdDetail = document.createElement('td');
    tdDetail.appendChild(buildDetailCell(item));
    tr.appendChild(tdDetail);

    return tr;
  }

  function buildDetailCell(item) {
    var wrap = document.createElement('div');

    var detail = document.createElement('span');
    detail.className = 'detail';
    detail.textContent = item.detail || '—';
    wrap.appendChild(detail);

    if (item.ok) return wrap;

    if (item.hint) {
      var hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = item.hint;
      wrap.appendChild(hint);
    }

    var recheckBtn = document.createElement('button');
    recheckBtn.className = 'recheck-btn';
    recheckBtn.textContent = 'בדוק שוב';
    recheckBtn.onclick = function() { runRecheck(item.key, recheckBtn); };
    wrap.appendChild(recheckBtn);

    return wrap;
  }

  function runRecheck(key, btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'בודק...';
    google.script.run
      .withSuccessHandler(updateRow)
      .withFailureHandler(function(err) { btnEl.disabled = false; btnEl.textContent = 'בדוק שוב'; showError(err); })
      .recheckSystemHealthItem(key);
  }

  function updateRow(updated) {
    currentItems[updated.key] = updated;
    var oldRow = document.getElementById('row-' + updated.key);
    if (oldRow) oldRow.parentNode.replaceChild(buildRow(updated), oldRow);
    renderSummary();
  }

  function showError(err) {
    document.getElementById('loadingMsg').textContent =
      'שגיאה: ' + (err && err.message ? err.message : err);
  }

  loadReport();
</script>

</body>
</html>