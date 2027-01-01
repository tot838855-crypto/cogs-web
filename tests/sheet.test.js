const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../sheet.js');
const ID = 'TEST_sheet_id_0123456789_abcdefghijk', WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// ชีตจำลอง: ยอดขาย = วันที่ × 1000, Waste = วันที่ × 10
const tab = (y, m, store, f = {}) => ({ store, y, m, rows: Array.from({ length: 31 }, (_, i) => { const d = i + 1, r = f[d] || {};
  return { c: [{ v: d }, { v: WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] }, { v: 5e4 }, 'sale' in r ? (r.sale == null ? null : { v: r.sale }) : { v: d * 1000 * (f.k || 1) }, null, null, null, 'tc' in r ? (r.tc == null ? null : { v: r.tc }) : { v: d * 10 }, { v: 100 + d }, null, 'waste' in r ? (r.waste == null ? null : { v: r.waste }) : { v: d * 10 }] }; }) });
const HEAD = ['Date', 'Day', 'Target Sales', 'Actual Sales', 'Target MTD', 'Actual Sales MTD', 'Diff MTD', 'TC', 'TA', 'TA MTD', 'Waste'];
const google = tabs => { const first = Object.keys(tabs)[0], log = []; const get = async u => {
  const q = new URL(u).searchParams, name = q.get('sheet'), t = tabs[name] || tabs[first]; log.push(name);
  const table = q.get('range') === 'J2:M2' ? { cols: [{}, {}, {}, {}], rows: [{ c: [{ v: 'STORE NAME' }, null, null, { v: t.store }] }] } : { cols: HEAD.map(label => ({ label })), rows: t.rows };
  return `/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify({ status: 'ok', table })});`; }; return { get, log }; };
const all = tab(2026, 12, 'All stores', { k: 9 });
const sum = (tabs, code, center, a, b) => S.reader(ID, google(tabs).get)(code, center, a, b);
const fails = (p, code) => assert.rejects(p, e => (assert.equal(e.code, code), true));

test('อ่านรหัสชีตจากลิงก์ทุกแบบ', () => {
  for (const u of [`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=drivesdk`, `https://docs.google.com/spreadsheets/u/0/d/${ID}/edit#gid=1`, ` ${ID} `]) assert.equal(S.linkId(u), ID);
  assert.equal(S.linkId('https://example.com/x'), null); assert.equal(S.linkId(''), null);
});
test('รวมเฉพาะวันที่ในรอบ นับทั้งวันแรกและวันสุดท้าย', async () => {
  const t = await sum({ DEC: all, 'ABC Dec.': tab(2026, 12, 'Themall Example') }, 'ABC', 'The Mall Example', '2026-12-03', '2026-12-05');
  assert.deepEqual([t.sale, t.waste, t.ready, t.mine, t.tabs], [12000, 120, true, true, ['ABC Dec.']]);
});
test('ชื่อแท็บมีจุดหรือไม่มีจุดก็ได้ และข้ามเดือนได้', async () => {
  const t = await sum({ DEC: all, 'ABC Nov': tab(2026, 11, 'Shop A'), 'ABC Dec.': tab(2026, 12, 'Shop A') }, 'abc dec.'.toUpperCase(), 'Shop A', '2026-11-29', '2026-12-02');
  assert.equal(t.sale, 29000 + 30000 + 1000 + 2000); assert.deepEqual(t.tabs, ['ABC Nov', 'ABC Dec.']);
});
test('แท็บที่ไม่มีจริง: ไม่เอายอดรวมทุกสาขาจากแท็บแรกมาใช้', () => fails(sum({ DEC: all }, 'ABC', 'Shop A', '2026-12-01', '2026-12-02'), 'tab'));
test('มีแท็บเดียวและเป็นแท็บแรกของไฟล์ก็อ่านได้', async () => assert.equal((await sum({ 'ABC Dec': tab(2026, 12, 'Shop A') }, 'ABC', 'Shop A', '2026-12-01', '2026-12-02')).sale, 3000));
test('แท็บชื่อเดือนเดียวกันแต่คนละปี ไม่ดึงมาใช้', () => fails(sum({ DEC: all, 'ABC Dec.': tab(2025, 12, 'Shop A') }, 'ABC', 'Shop A', '2026-12-01', '2026-12-02'), 'year'));
test('วันสุดท้ายยังไม่กรอก = ยังไม่ครบ', async () => {
  const t = await sum({ DEC: all, 'ABC Dec.': tab(2026, 12, 'Shop A', { 5: { sale: null, waste: null } }) }, 'ABC', 'Shop A', '2026-12-01', '2026-12-05');
  assert.deepEqual([t.ready, t.last, t.noSale], [false, '2026-12-04', ['2026-12-05']]);
});
test('วันที่ขาดกลางเดือนถูกแจ้ง ไม่เงียบ', async () => {
  const t = await sum({ DEC: all, 'ABC Dec.': tab(2026, 12, 'Shop A', { 2: { sale: null }, 3: { waste: null } }) }, 'ABC', 'Shop A', '2026-12-01', '2026-12-04');
  assert.deepEqual([t.ready, t.sale, t.noSale, t.noWaste, t.waste], [true, 8000, ['2026-12-02'], ['2026-12-03'], 50]);
});
test('หลายตัวย่อ: เลือกแท็บที่ชื่อร้านตรงกับไฟล์', async () => {
  const tabs = { DEC: all, 'AAA Dec.': tab(2026, 12, 'Shop A'), 'BBB Dec.': tab(2026, 12, 'Shop B', { k: 2 }) };
  assert.equal((await sum(tabs, 'AAA, BBB', 'Shop B', '2026-12-01', '2026-12-01')).sale, 2000);
  await fails(sum(tabs, 'AAA, BBB', 'Shop C', '2026-12-01', '2026-12-01'), 'store');
  const one = await sum(tabs, 'AAA', 'Shop C', '2026-12-01', '2026-12-01'); assert.deepEqual([one.mine, one.store], [false, 'Shop A']);
});
test('ชีตที่ไม่ได้แชร์ให้ข้อความบอกสาเหตุ', () => fails(S.reader(ID, async () => '<html>Sign in</html>')('ABC', 'Shop A', '2026-12-01', '2026-12-02'), 'closed'));

test('TC รวมเฉพาะวันในรอบ และ TA ถ่วงด้วยจำนวนบิล ไม่ใช่เฉลี่ยรายวัน', async () => {
  const t = await sum({ DEC: all, 'ABC Dec.': tab(2026, 12, 'Shop A') }, 'ABC', 'Shop A', '2026-12-01', '2026-12-03');
  assert.deepEqual([t.tc, t.ta, t.noTc], [60, Math.round((10 * 101 + 20 * 102 + 30 * 103) / 60 * 100) / 100, []]);
});
test('วันที่ไม่มี TC ถูกแจ้ง และไม่ทำให้ TA เพี้ยน', async () => {
  const t = await sum({ DEC: all, 'ABC Dec.': tab(2026, 12, 'Shop A', { 2: { tc: null } }) }, 'ABC', 'Shop A', '2026-12-01', '2026-12-03');
  assert.deepEqual([t.tc, t.ta, t.noTc, t.sale], [40, 102.5, ['2026-12-02'], 6000]);
});
