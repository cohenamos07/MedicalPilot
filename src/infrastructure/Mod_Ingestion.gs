/**
 * @file        Mod_Ingestion.gs
 * @version     97.11.0 | @updated 28/12/2026 21:05 | @service S03
 * @git         https://api.github.com/repos/cohenamos07/MedicalPilot/contents/src/infrastructure/Mod_Ingestion.gs
 * @description סריקת Gmail וקליטת קבצים מצורפים לגליון ניהול_מיילים.
 *              מסנן קבצי .gif וקבצים קטנים (עד 2500 בייט).
 *              שומר קובץ ל-Drive וכותב שורה לגליון. נקלטות כל ההודעות שלא נקראו בשרשור (וגם האחרונה, אם עוד
 *              לא נקלטה). הודעה מסומנת כנקראה רק אחרי שכל הקבצים שלה נשמרו ונרשמו; אחרת — ניסיון חוזר בסריקה הבאה.
 *              ליבה בלי חלונות (_s03_ingest) — מתאימה גם להרצה מתוזמנת; runEmailIngestion מוסיפה הודעת סיום.
 *              מופעל מאייקון Gmail בעמודה D — אינו אוטומטי.
 * @impacts     ניהול_מיילים:
 *              A=File_ID | B=Capture_Date | C=Source | D=Msg_ID | E=Subject
 *              F=From | G=Msg_Date | H=File_Name | W(23)=Source_URL
 *              B ו-G — שעון ישראל, dd/MM/yyyy HH:mm:ss. קורא גם D ו-H (מניעת קליטה כפולה בניסיון חוזר).
 *              קורא: Gmail API (label:Medical_To_Process, is:unread)
 *              כותב: Drive (GMAIL_INBOX_FOLDER_ID) + גליון ניהול_מיילים; סימון הודעה כנקראה
 * @callers     runGmailIcon (ViewEngine עמודה D) | Menu_LAB | Menu_PROD
 * @functions   runMedicalProcess | runEmailIngestion | _s03_ingest | _s03_ingestMessage
 *              _s03_existingAttachments | _s03_stamp
 *              Gmail_getExistingIds | Gmail_fetchThreads
 *              Gmail_isValidAttachment | Gmail_saveFileToDrive
 *              Gmail_writeRowToSheet
 * @changes     [v97.11.0] Task #293 — מניעת אובדן מסמכים, ליבה בלי חלונות, שעון ישראל
 */

const GMAIL_INBOX_FOLDER_ID = "1HSzOwL7YIzC8FvgGtuxCKYzfKk0RsHO5";

const S03_RUN = {
  SHEET:     "ניהול_מיילים",
  LABEL:     "Medical_To_Process",
  TIME_ZONE: "Asia/Jerusalem",
  MAX_MS:    240000   // עצירה לפני מגבלת הזמן של גוגל; הודעות שלא טופלו נשארות "לא נקראו"
};

// נקודת כניסה ישנה — מופנית לליבה. מחזירה את מספר הקבצים שנקלטו
function runMedicalProcess() {
  return _s03_ingest().added;
}

function _s03_stamp(date) {
  return Utilities.formatDate(date, S03_RUN.TIME_ZONE, "dd/MM/yyyy HH:mm:ss");
}

// קבצים שכבר נרשמו בגליון: { "מזהה הודעה|שם קובץ": כמות } ו-{ מזהה הודעה: true }
function _s03_existingAttachments(sheet) {
  const out = { files: {}, messages: {} };
  const firstRow = SHEET_CONFIG[S03_RUN.SHEET].FIRST_DATA_ROW;
  const lastRow  = sheet.getLastRow();
  if (lastRow < firstRow) return out;
  sheet.getRange(firstRow, 4, lastRow - firstRow + 1, 5).getDisplayValues().forEach(function (r) { // D-H
    const msgId = r[0].trim();
    if (!msgId) return;
    const key = msgId + "|" + r[4].trim();
    out.files[key]      = (out.files[key] || 0) + 1;
    out.messages[msgId] = true;
  });
  return out;
}

// הודעה אחת: שמירה ורישום של כל הקבצים התקינים. מחזיר true רק אם כולם נשמרו ונרשמו
function _s03_ingestMessage(sheet, msg, known, out) {
  const msgId = msg.getId().substring(0, 10);
  let allSaved = true;
  msg.getAttachments().forEach(function (att) {
    let valid;
    try {
      valid = Gmail_isValidAttachment(att);
    } catch (e) { // קובץ שלא ניתן לבדוק הוא כישלון, לא קובץ מסונן
      allSaved = false;
      out.failed.push("קובץ לא קריא בהודעה " + msgId);
      Logger.log("[S03] ⚠️ " + msgId + " — " + e.message);
      return;
    }
    if (!valid) { out.filtered++; return; }
    const key = msgId + "|" + att.getName().trim();
    if (known.files[key] > 0) { known.files[key]--; return; } // נרשם בסריקה קודמת שנעצרה באמצע

    const saved = Gmail_saveFileToDrive(att);
    const written = !!saved && Gmail_writeRowToSheet(sheet, {
      fileId: saved.fileId, date: _s03_stamp(new Date()), source: "Gmail",
      msgId: msgId, subject: msg.getSubject(), from: msg.getFrom(),
      msgDate: _s03_stamp(msg.getDate()), fileName: att.getName(), fileUrl: saved.fileUrl
    });
    if (written) { out.added++; return; }
    allSaved = false;
    out.failed.push(att.getName());
    if (saved) { // נשמר בדרייב אבל לא נרשם — ייקלט מחדש בסריקה הבאה
      try { saved.file.setTrashed(true); } catch (e) { Logger.log("[S03] ⚠️ קובץ שלא נרשם נשאר בדרייב: " + saved.fileId); }
    }
  });
  return allSaved;
}

// ליבת הקליטה — בלי הודעות מסך (מתאימה גם להרצה מתוזמנת). זורקת שגיאה אם הגליון או Gmail לא זמינים
function _s03_ingest() {
  const t0    = Date.now();
  const out   = { added: 0, messages: 0, filtered: 0, failed: [], stopped: false };
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(S03_RUN.SHEET);
  if (!sheet) throw new Error("גליון " + S03_RUN.SHEET + " לא נמצא");

  const threads = Gmail_fetchThreads(S03_RUN.LABEL);
  const known   = _s03_existingAttachments(sheet);

  for (let t = 0; t < threads.length && !out.stopped; t++) {
    const messages = threads[t].getMessages();
    for (let k = 0; k < messages.length; k++) {
      const msg    = messages[k];
      const unread = msg.isUnread();
      // הודעה שכבר נקראה — רק האחרונה בשרשור, ורק אם עוד לא נקלטה
      if (!unread && (k !== messages.length - 1 || known.messages[msg.getId().substring(0, 10)])) continue;
      if (Date.now() - t0 > S03_RUN.MAX_MS) { out.stopped = true; break; }

      const allSaved = _s03_ingestMessage(sheet, msg, known, out);
      SpreadsheetApp.flush();
      out.messages++;
      if (allSaved && unread) msg.markRead();
      if (!allSaved && !unread) msg.markUnread(); // אחרת הסריקה הבאה לא תגיע אליה
    }
  }
  Logger.log("[S03] קליטה — " + JSON.stringify(out) + " | " + Math.round((Date.now() - t0) / 1000) + " שניות");
  return out;
}

function Gmail_getExistingIds(sheet) {
  try {
    const values = sheet.getRange("A:A").getValues().flat();
    return values.filter(id => id !== "" && id !== null);
  } catch (e) {
    Logger.log("Error in Gmail_getExistingIds: " + e.message);
    return [];
  }
}

function Gmail_fetchThreads(labelName) {
  try {
    const threads = GmailApp.search('label:' + labelName + ' is:unread');
    Logger.log("Gmail_fetchThreads: נמצאו " + threads.length + " שרשורים");
    return threads;
  } catch (e) {
    Logger.log("Error in Gmail_fetchThreads: " + e.message);
    throw e; // רשימה ריקה הייתה נראית כאילו אין מיילים חדשים
  }
}

function Gmail_isValidAttachment(att) {
  const name = att.getName().toLowerCase();
  if (name.endsWith('.gif') || att.getContentType() === 'image/gif') return false;
  return att.getSize() > 2500;
}

function Gmail_saveFileToDrive(att) {
  try {
    const folder = DriveApp.getFolderById(GMAIL_INBOX_FOLDER_ID);
    const file = folder.createFile(att);
    Logger.log("Gmail_saveFileToDrive: קובץ נשמר - " + file.getId());
    return { fileId: file.getId(), fileUrl: file.getUrl(), file: file };
  } catch (e) {
    Logger.log("Error in Gmail_saveFileToDrive: " + e.message);
    return null;
  }
}

function Gmail_writeRowToSheet(sheet, rowData) {
  try {
    sheet.appendRow([
      rowData.fileId, rowData.date, rowData.source,
      rowData.msgId, rowData.subject, rowData.from,
      rowData.msgDate, rowData.fileName,
      "", "", "", "", "", "", "", "", "", "", "", "", "", "",
      rowData.fileUrl
    ]);
    return true;
  } catch (e) {
    Logger.log("Error in Gmail_writeRowToSheet: " + e.message);
    return false;
  }
}

// הפעלה מהאייקון — הליבה + הודעת סיום
function runEmailIngestion() {
  let msg, count = 0;
  try {
    const res = _s03_ingest();
    count = res.added;
    msg = "סריקה הושלמה: נקלטו " + res.added + " קבצים חדשים (מ-" + res.messages + " הודעות)" +
      (res.filtered ? "\nסוננו (GIF או קובץ קטן): " + res.filtered : "") +
      (res.failed.length ? "\n⚠️ לא נשמרו, ההודעה נשארה \"לא נקראה\": " + res.failed.join(", ") : "") +
      (res.stopped ? "\n⏸ נעצר בגלל מגבלת זמן — להריץ שוב" : "");
  } catch (e) {
    Logger.log("Error in runEmailIngestion: " + e.message);
    msg = "שגיאה: " + e.message;
  }
  SpreadsheetApp.getUi().alert(msg);
  return count;
}