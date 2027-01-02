const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../roster.js'), C = require('../engine.js');
const ID = 'TEST_roster_id_0123456789_abcdefghij', add = C.addDays, dm = d => { const [, m, a] = d.split('-').map(Number); return `${a}/${m}/26`; };
// กะสมมติ: w = 7 ช่อง 'เข้า-ออก' หรือ OFF  num = คอลัมน์เป็นตัวเลข ช่องที่เป็นคำจะว่าง
const week = (d, people, { head, num } = {}) => {
  const c = v => v == null ? null : { v }, t = (x, i) => { const v = (x || '').split('-')[i]; return v == null || v === '' ? null : /^[\d.]+$/.test(v) ? c(num ? +v : v) : num ? null : c(v); };
  return [{ c: [c('Nickname'), ...(head || Array.from({ length: 7 }, (_, i) => dm(add(d, i)))).flatMap(x => [c(x), null, null])] }, { c: [c('Navigator '), ...Array(7).fill([c('IN'), c('OUT'), c('hr.')]).flat()] },
    ...people.map(([n, w]) => ({ c: [c(n), ...Array.from({ length: 7 }, (_, i) => [t(w[i], 0), t(w[i], 1), c(8)]).flat()] })),
    { c: [c('Total HR.'), c('อังคาร'), null, c(118)] }, { c: [c('ใต้ตาราง'), c('8'), c('20')] }];
};
const PRIVATE = [{ c: [{ v: 'เบอร์โทร' }, { v: 'EMAIL' }, { v: 'รหัสพนักงาน' }] }, { c: [{ v: 'ความลับ' }, { v: 'ความลับ' }] }];
const google = tabs => { const log = []; return { log, get: async u => { const q = new URL(u).searchParams, n = q.get('sheet'), rows = tabs[n] || PRIVATE, head = q.get('range') === 'E2:W2'; log.push([n, q.get('range')]); return `x(${JSON.stringify({ status: 'ok', table: { cols: [], rows: head ? [{ c: tabs[n] ? rows[0].c.slice(1) : rows[0].c }] : rows } })});`; } }; };
const all = s => Array(7).fill(s), run = (g, a = '2026-11-21', b = '2026-12-20', known) => R.reader(ID, g.get, known)(a, b);
const W = ['2026-11-17', '2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15'], NAME = ['17-23/11/26', '24-30/11/26', '1-7/12/26', '8-14/12/26', '15-21/12/26'];
const TEAM = [['เอ', all('14.00-23.00')], ['บี (PT)', ['OFF', ...Array(6).fill('14.00-23.00')]], ['ซี(PT)', all('17.00-23.00')]], five = (f = {}) => Object.fromEntries(W.map((d, i) => [NAME[i], week(d, f[i] || TEAM)]));

test('รอบ 21–20 ใช้ 5 สัปดาห์ นับเฉพาะวันที่อยู่ในรอบ', async () => {
  assert.deepEqual(R.weeks('2026-11-21', '2026-12-20'), W); assert.deepEqual(R.weeks('2026-12-01', '2026-12-07'), ['2026-12-01']);
  const x = await run(google(five()));
  // 30 วัน: บีหยุดทุกอังคาร (24 พ.ย. 1 8 15 ธ.ค.) เหลือ 26 วัน × 8 ชม.  ซี 30 วัน × 6 ชม. ไม่ได้ค่าข้าว
  assert.deepEqual([x.full, x.part, x.to, x.gap, x.bad], [1, [['บี', 208, 26], ['ซี', 180, 0]], null, [], []]);
});
test('ไม่อ่านเนื้อหาแท็บที่หัววันที่ไม่ตรง', async () => {
  const g = google({ [NAME[2]]: week(W[2], TEAM) }), x = await run(g);
  assert.deepEqual(g.log.filter(l => l[1] !== 'E2:W2'), [[NAME[2], 'D2:Y80']]); assert.equal(x.to, '2026-12-07'); assert.deepEqual(x.gap, [['2026-11-21', '2026-11-23'], ['2026-11-24', '2026-11-30']]);
  const none = google({}); assert.equal(await run(none), null); assert.ok(none.log.every(l => l[1] === 'E2:W2'));
});
test('ชื่อแท็บหลายแบบ ปีพิมพ์ผิด และหัวตารางที่พิมพ์พลาดบางช่อง', async () => {
  for (const n of ['29-4/1/27', '29-4/1/26', '29/12-4/1/27', '29/12-04/01/26']) assert.ok(R.names('2026-12-29').includes(n), n);
  for (const n of ['27/10-2/11/26', '03/11-09/11/26'].entries()) assert.ok(R.names(['2026-10-27', '2026-11-03'][n[0]]).includes(n[1]), n[1]);
  const x = await run(google({ '29-4/1/26': week('2026-12-29', TEAM, { head: ['29/12/26', '30/12/26', '31/1/27', 'Date(2027,0,1)', '2/1/27', '3/1/27', '4/1/27'] }) }), '2026-12-21', '2027-01-20'); assert.equal(x.part[0][1], 48);
  const split = week(W[4], TEAM); split[0].c.splice(1, 2, { v: 15 }, { v: '/ 12 / 26' }); assert.ok(R.dated({ rows: [{ c: split[0].c.slice(1) }] }, W[4])); assert.ok(!R.dated({ rows: [{ c: split[0].c.slice(1) }] }, W[3]));
});
test('จำชื่อแท็บที่เคยเจอ ครั้งต่อไปถามตรง', async () => {
  const g = google(five()), x = await run(g); g.log.length = 0; await run(g, undefined, undefined, x.tabs); assert.equal(g.log.length, 10);
});
test('เวลา: นาที ข้ามเที่ยงคืน หักพักเมื่อเกิน 8 ชม.', () => {
  assert.deepEqual(['17.30', 17.3, '8:15', '141', 'OFF', null, '17.75'].map(R.clock), [17.5, 17.5, 8.25, null, null, null, null]);
  assert.deepEqual([[14, 23], [10, 20], [10, 18], [14, 22.5], [17, 23], [18, 23], [17, 1]].map(a => R.work(...a)), [8, 9, 8, 8, 6, 5, 8]);
});
test('คอลัมน์ตัวเลขกับคอลัมน์ข้อความได้ผลเท่ากัน และไม่อ่านแถวใต้ Total', () => {
  const a = R.read({ rows: week(W[0], TEAM) }, W[0]), b = R.read({ rows: week(W[0], TEAM, { num: true }) }, W[0]); assert.deepEqual(a, b); assert.deepEqual(a.map(x => [x.n, x.pt]), [['เอ', false], ['บี', true], ['ซี', true]]);
});
test('เปลี่ยนเป็น PT กลางรอบ ชื่อเล่นซ้ำ ลาออก และเวลาที่ใส่ไม่ครบ', async () => {
  const x = await run(google(five({ 0: [['บี', all('14.00-23.00')], ['ออก', all('14.00-23.00')]], 1: [['บี (PT)', all('14.00-23.00')], ['ออก', all('ลาออก')], ['นก(PT)', all('18.00-23.00')], ['นก(PT)', ['18.00-23.00']]], 2: [['นก(PT)', ['18.00', '18.00-23.00']]], 3: [['นก (PT)', all('OFF')]], 4: [['หยุดยาว', all('ลาป่วย')]] })));
  assert.equal(x.full, 1); assert.deepEqual(x.part, [['บี', 80, 10], ['นก', 40, 0], ['นก (2)', 5, 0]]); assert.deepEqual(x.bad, [['นก', '2026-12-01']]);
});
test('COL: Full-time ตามคน Part-time ตามชั่วโมงบวกค่าข้าววันที่ครบ 8 ชม.', () => {
  const T = { full: 10, hours: 200, meals: 20 };
  assert.deepEqual(C.labor({}, C.PAY, T), { full: 160000, part: 11000, sum: 171000, total: 171000, typed: '' });
  assert.deepEqual(C.labor({ full: 11 }, { ...C.PAY, hour: 60, meal: 0 }, T), { full: 176000, part: 12000, sum: 188000, total: 188000, typed: 'count' });
  assert.deepEqual(C.labor({ partB: 9999.5 }, C.PAY, T).total, 169999.5); assert.equal(C.labor({ all: 1 }, C.PAY, T).total, 1);
  assert.deepEqual(C.labor({ full: 6, part: 11 }), { full: 96000, part: 114400, sum: 210400, total: 210400, typed: '' }); assert.equal(C.labor().total, null);
});
