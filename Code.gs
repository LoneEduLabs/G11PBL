/* =====================================================================
   PBL STUDENT DASHBOARD: Google Apps Script backend
   ---------------------------------------------------------------------
   1. Put every project's data in its own tab (sheet). The TAB NAME is the
      project name shown to students. Row 1 = column headers.
      The data table runs from column A to the first empty header; KPI areas to the right are ignored.
      Colour up to 5 cells red (any red / light red fill) for students to correct.
      If a tab has no red cells, the app blanks 5 cells for students to fill in.
   2. Extensions > Apps Script > paste this file > Save.
   3. Run setup() once (accept permissions). It creates the "Students" tab.
   4. Deploy > New deployment > Web app
        Execute as: Me    |    Who has access: Anyone
      Copy the /exec URL into data.js -> SCRIPT_URL.
   Only student details and project progress are stored. No logs, no screenshots.
   ===================================================================== */

const STUDENT_SHEET = 'Students';
const SKIP_SHEETS = ['Students', 'Rubric', 'README', 'Config', 'Instructions'];
const MAX_ROWS = 200, MAX_COLS = 26, MAX_RED = 5;
const HEAD = ['Updated', 'Grade', 'Section', 'SID', 'Name', 'Phase', 'Project', 'ProjectType',
              'Weeks', 'Gantt', 'Flowchart', 'DataEdits', 'Charts', 'Progress'];

function setup() { studentSheet_(); }

function doGet(e) {
  const p = (e && e.parameter) || {};
  let out;
  try {
    if (p.action === 'projects') out = { ok: true, projects: projects_() };
    else if (p.action === 'sheet') out = Object.assign({ ok: true }, sheet_(p.name));
    else if (p.action === 'student') out = Object.assign({ ok: true }, student_(p.grade, p.sid));
    else out = { ok: true, msg: 'PBL Student Dashboard API is running.' };
  } catch (err) { out = { ok: false, error: String(err && err.message || err) }; }
  return json_(out);
}

function doPost(e) {
  let out;
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    if (body.action === 'save') out = save_(body.record || {});
    else out = { ok: false, error: 'Unknown action' };
  } catch (err) { out = { ok: false, error: String(err && err.message || err) }; }
  return json_(out);
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- project list = visible tab names ---------- */
function projects_() {
  return SpreadsheetApp.getActive().getSheets()
    .filter(sh => !sh.isSheetHidden() && SKIP_SHEETS.indexOf(sh.getName()) < 0)
    .map(sh => sh.getName());
}

/* ---------- one project's data, as it is, plus red cells ---------- */
function sheet_(name) {
  if (!name || SKIP_SHEETS.indexOf(name) >= 0) throw new Error('Invalid sheet name');
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Sheet not found: ' + name);
  const lastR = sh.getLastRow(), lastC = Math.min(sh.getLastColumn(), MAX_COLS);
  if (lastR < 1 || lastC < 1) return { headers: [], rows: [], red: [] };
  /* the data table = column A up to the first empty header (KPI / summary areas on the right are ignored) */
  const head = sh.getRange(1, 1, 1, lastC).getDisplayValues()[0];
  let lc = head.findIndex(h => String(h).trim() === ''); if (lc < 0) lc = lastC;
  if (lc < 1) return { headers: [], rows: [], red: [] };
  /* rows = row 2 down to the first empty cell in column A */
  const colA = sh.getRange(1, 1, Math.min(lastR, MAX_ROWS + 1), 1).getDisplayValues();
  let lr = colA.length; for (let i = 1; i < colA.length; i++) if (String(colA[i][0]).trim() === '') { lr = i; break; }
  const rg = sh.getRange(1, 1, lr, lc);
  const v = rg.getDisplayValues(), bg = rg.getBackgrounds();
  const headers = v[0];
  const rows = v.slice(1);
  const red = [];
  for (let r = 0; r < rows.length && red.length < MAX_RED; r++)
    for (let c = 0; c < lc && red.length < MAX_RED; c++)
      if (isRed_(bg[r + 1][c])) red.push([r, c]);
  return { headers: headers, rows: rows, red: red };
}

function isRed_(hex) {
  if (!hex || hex.length < 7 || hex.toLowerCase() === '#ffffff') return false;
  const r = parseInt(hex.substr(1, 2), 16), g = parseInt(hex.substr(3, 2), 16), b = parseInt(hex.substr(5, 2), 16);
  return r >= 180 && r - g >= 40 && r - b >= 40 && g < 220 && Math.abs(g - b) <= 40;
}

/* ---------- students ---------- */
function studentSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(STUDENT_SHEET);
  if (!sh) sh = ss.insertSheet(STUDENT_SHEET);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#0B1530').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

function findRow_(sh, grade, sid) {
  const n = sh.getLastRow();
  if (n < 2) return -1;
  const v = sh.getRange(2, 1, n - 1, 4).getDisplayValues();
  const g = String(grade).trim().toLowerCase(), s = String(sid).trim().toLowerCase();
  for (let i = 0; i < v.length; i++)
    if (String(v[i][1]).trim().toLowerCase() === g && String(v[i][3]).trim().toLowerCase() === s) return i + 2;
  return -1;
}

function student_(grade, sid) {
  if (!grade || !sid) throw new Error('Grade and SID are required');
  const sh = studentSheet_(), row = findRow_(sh, grade, sid);
  if (row < 0) return { found: false };
  const v = sh.getRange(row, 1, 1, HEAD.length).getDisplayValues()[0];
  const j = (t, d) => { try { return t ? JSON.parse(t) : d; } catch (_) { return d; } };
  const flow = j(v[10], {}), prog = j(v[13], {});
  return { found: true, record: {
    grade: v[1], section: v[2], sid: v[3], name: v[4], phase: v[5], project: v[6], ptype: v[7],
    weeks: String(v[8] || '').split(',').map(x => parseInt(x, 10)).filter(x => x > 0),
    gantt: j(v[9], {}), flow: flow.placed || 0, flowProject: flow.project || v[6],
    edits: j(v[11], {}), charts: j(v[12], []), done: prog.done || {}, rubricOk: !!prog.rubricOk,
    completedAt: prog.completedAt || ''
  } };
}

function safe_(x, max) {
  let s = String(x == null ? '' : x).slice(0, max || 200);
  if (/^[=+\-@]/.test(s)) s = "'" + s;   // stop formula injection
  return s;
}

function save_(rec) {
  if (!rec.grade || !rec.sid) return { ok: false, error: 'Grade and SID are required' };
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = studentSheet_();
    const row = [
      new Date(), safe_(rec.grade, 30), safe_(rec.section, 30), safe_(rec.sid, 30), safe_(rec.name, 80),
      safe_(rec.phase, 40), safe_(rec.project, 120), safe_(rec.ptype, 30),
      (rec.weeks || []).map(Number).filter(x => x > 0).join(', '),
      JSON.stringify(rec.gantt || {}).slice(0, 45000),
      JSON.stringify({ project: rec.flowProject || rec.project || '', placed: Number(rec.flow) || 0 }),
      JSON.stringify(rec.edits || {}).slice(0, 45000),
      JSON.stringify(rec.charts || []),
      JSON.stringify({ done: rec.done || {}, rubricOk: !!rec.rubricOk, completedAt: rec.completedAt || '' })
    ];
    const r = findRow_(sh, rec.grade, rec.sid);
    const target = r > 0 ? r : sh.getLastRow() + 1;
    const rg = sh.getRange(target, 1, 1, HEAD.length);
    rg.setNumberFormat('@'); sh.getRange(target, 1).setNumberFormat('dd mmm yyyy hh:mm');
    rg.setValues([row]);
    return { ok: true, row: target };
  } finally { lock.releaseLock(); }
}
