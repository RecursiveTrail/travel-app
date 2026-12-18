// UNUSED: setup/reference only. The app makes no runtime calls to Apps Script; it saves through the
// Google Form (`formResponse`) and reads the public Sheet CSV. See docs/ops-sheet.md and setup-form.gs.
//
// TrailTots Places API (v1, retired): standalone Apps Script web app for "TrailTots Places Log".
// Deploy: Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone.
// The app POSTs JSON as text/plain (no CORS preflight) and GETs the list as JSON.

var SPREADSHEET_ID = '1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI';
var SHEET_NAME = 'places';
var HEADERS = [
  'Timestamp', 'Place name', 'Google Maps link', 'Category', 'Visit status',
  'Kid-friendly', 'Rating', 'Notes', 'Trip day', 'Submitted by'
];
var KEYS = [
  'timestamp', 'placeName', 'mapsLink', 'category', 'visitStatus',
  'kidFriendly', 'rating', 'notes', 'tripDay', 'submittedBy'
];
var MAX_LEN = 2000;

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheet_() {
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Missing tab: ' + SHEET_NAME);
  return sh;
}

function doGet() {
  try {
    var values = sheet_().getDataRange().getDisplayValues();
    var rows = [];
    for (var i = 1; i < values.length; i++) {
      var r = values[i];
      if (!r[1]) continue;
      var row = {};
      for (var k = 0; k < KEYS.length; k++) row[KEYS[k]] = r[k] || '';
      rows.push(row);
    }
    rows.reverse();
    return json_({ ok: true, rows: rows });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (data.website_url) return json_({ ok: true });
    var name = String(data.placeName || '').trim();
    var link = String(data.mapsLink || '').trim();
    if (!name) return json_({ ok: false, error: 'Place name is required' });
    if (!/^https?:\/\//i.test(link)) return json_({ ok: false, error: 'Maps link must start with http' });
    var row = [new Date().toISOString()];
    for (var k = 1; k < KEYS.length; k++) {
      row.push(String(data[KEYS[k]] || '').slice(0, MAX_LEN));
    }
    sheet_().appendRow(row);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
