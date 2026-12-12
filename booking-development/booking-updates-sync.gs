const SITE_SYNC_URL = 'https://www.thetissuetheory.com/booking-updates-sync';
const SHEET_ID = '11W16FFjw6XjZRmSwaIuF__0sGCHtjPg0QI-2v9iw7gc';
const OWNER_EMAIL = 'thetissuetheory@gmail.com';
const TAB_NAME = 'Booking updates';

function syncBookingUpdates() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const token = props.getProperty('BOOKING_UPDATES_SYNC_KEY');
    if (!token) throw new Error('Set BOOKING_UPDATES_SYNC_KEY in Script Properties.');
    if (Session.getEffectiveUser().getEmail().toLowerCase() !== OWNER_EMAIL) {
      throw new Error('Authorize this script as the business Google account.');
    }
    const file = DriveApp.getFileById(SHEET_ID);
    if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) {
      throw new Error('Set spreadsheet access to Restricted before syncing.');
    }
    const tab = SpreadsheetApp.openById(SHEET_ID).getSheetByName(TAB_NAME);
    if (!tab) throw new Error('Booking updates tab is missing.');
    tab.getRange(1, 1, 1, 3).setValues([['Email address', 'Signed up at (Eastern)', 'Notification sent at']]);
    const last = tab.getLastRow();
    const existing = last > 1 ? tab.getRange(2, 1, last - 1, 3).getValues() : [];
    const rows = new Map(existing.map((row, i) => [String(row[0]).toLowerCase(), {number:i + 2, sent:row[2]}]));
    let cursor = Number(props.getProperty('BOOKING_UPDATES_CURSOR') || '0');
    const response = UrlFetchApp.fetch(SITE_SYNC_URL + '?after=' + cursor, {
      headers: {Authorization:'Bearer ' + token}, followRedirects:false, muteHttpExceptions:true,
    });
    if (response.getResponseCode() !== 200) throw new Error('Could not read booking signups from the website.');
    const signups = JSON.parse(response.getContentText()).signups;
    if (!Array.isArray(signups)) throw new Error('Unexpected signup data.');
    for (const signup of signups) {
      if (!Number.isSafeInteger(signup.id) || signup.id <= cursor ||
          typeof signup.email !== 'string' || !Number.isSafeInteger(signup.subscribed_at)) {
        throw new Error('Unexpected signup record.');
      }
      const email = signup.email.toLowerCase();
      if (!email.endsWith('@example.com')) {
        let row = rows.get(email);
        if (!row) {
          const when = Utilities.formatDate(new Date(signup.subscribed_at), 'America/New_York', 'yyyy-MM-dd HH:mm:ss z');
          row = {number:tab.getLastRow() + 1, sent:''};
          // Quote both fields to prevent Sheets from interpreting signup text as a formula.
          tab.getRange(row.number, 1, 1, 2).setValues([["'" + email, "'" + when]]);
          SpreadsheetApp.flush();
          rows.set(email, row);
        }
        if (!row.sent) {
          if (MailApp.getRemainingDailyQuota() < 1) break;
          MailApp.sendEmail(OWNER_EMAIL, 'New booking update signup', email + ' signed up to hear when The Tissue Theory appointments open.');
          const sent = Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd HH:mm:ss z');
          tab.getRange(row.number, 3).setValue(sent);
          SpreadsheetApp.flush();
        }
      }
      cursor = signup.id;
      props.setProperty('BOOKING_UPDATES_CURSOR', String(cursor));
    }
  } finally {
    lock.releaseLock();
  }
}
