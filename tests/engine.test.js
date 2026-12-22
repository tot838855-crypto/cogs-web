// ข้อมูลทั้งหมดในไฟล์นี้เป็นตัวเลขสมมติ
const test = require('node:test'), assert = require('node:assert/strict');
const COGS = require('../engine.js');

const HEAD = COGS.FIELDS.map(f => COGS.LABEL[f]);
const row = (group, item, price, actual, theo) => [group, item, 'EA', price, 0, actual, 0, 0, actual, theo, 0, 0, actual - theo];
const base = () => [
  [], ['myInventory Status All Items by Cost Center'], ['Business Dates', '1/1/2026 - 1/7/2026'], HEAD, ['สาขาทดสอบ'],
  row('Cleaning Supplies', 'น้ำยา', 10, 5, 0), row('Drinks', 'น้ำ', 5, 20, 18),
  row('Packaging material', 'กล่อง', 2, 100, 90), row('Packaging supplies', 'สติกเกอร์', 1, 50, 0),
  row('Protein', 'ไก่', 100, 12, 10), row('Supplies Used', 'กระดาษ', 3, 10, 0),
  ['Note: There may have been Item Groups optionally excluded from this report.'],
];
const run = (rows, cfg) => { const p = COGS.parseBook([{ name: 's', rows }], 'f'); return COGS.analyze({ ...p.records[0], sale: 10000 }, cfg); };
const baht = a => Object.fromEntries(a.lines.map(l => [l.key, l.baht]));
const before = (rows, group, r) => { rows.splice(rows.findIndex(x => x[0] === group), 0, r); return rows; };

test('แยก Food, Paper, Variance ถูกกลุ่ม', () => {
  assert.deepEqual(baht(run(base())), { food: 1380, paper: 250, total: 1630, waste: 0, variance: 280 });
});

test('เพิ่ม Item แล้วยอดเข้าถูกช่อง', () => {
  const r = before(before(base(), 'Protein', row('Protein', 'ไก่ใหม่', 10, 3, 1)), 'Packaging material', row('Packaging material', 'ถุงใหม่', 1, 40, 30));
  assert.deepEqual(baht(run(r)), { food: 1410, paper: 290, total: 1700, waste: 0, variance: 310 });
});

test('ลบ Item แล้วกลุ่มอื่นไม่เลื่อน', () => {
  assert.equal(baht(run(base().filter(r => r[1] !== 'น้ำยา'))).paper, 250);
});

test('เพิ่ม 1,000 Item และสลับแถว', () => {
  const r = base(), add = Array.from({ length: 1000 }, (_, i) => row('Sauce', 'ซอส ' + i, 1, 2, 1));
  r.splice(5, r.length - 6, ...[...r.slice(5, -1), ...add].reverse());
  assert.deepEqual(baht(run(r)), { food: 3380, paper: 250, total: 3630, waste: 0, variance: 1280 });
});

test('กลุ่มใหม่ถูกนับ แจ้งเตือน และเปลี่ยนประเภทได้', () => {
  const r = before(base(), 'Protein', row('Bakery', 'ขนมปัง', 10, 3, 2)), a = run(r);
  assert.equal(baht(a).food, 1410); assert.equal(a.checks.newGroup.length, 1);
  assert.equal(baht(run(r, { groups: { bakery: { bucket: 'paper', inVar: false } } })).paper, 280);
});

test('หลายสาขาในไฟล์เดียวแยกกัน', () => {
  const r = base(); r.splice(-1, 0, ['สาขาสอง'], row('Sauce', 'ซอส', 10, 2, 1));
  assert.deepEqual(COGS.parseBook([{ name: 's', rows: r }], 'f').records.map(x => [x.center, x.items.length]), [['สาขาทดสอบ', 6], ['สาขาสอง', 1]]);
});

test('เฉลี่ยใช้ต่อวัน = Actual ÷ จำนวนวันในรายงาน', () => {
  const a = run(base()), i = a.items.find(x => x.item === 'ไก่');
  assert.equal(a.days, 7); assert.equal(i.day, 12 / 7);
});

test('พอใช้อีก = Closing ÷ เฉลี่ยใช้/วัน', () => {
  const left = (actual, close) => COGS.analyze({ start: '2026-01-01', end: '2026-01-10', items: [{ group: 'Protein', item: 'x', price: 1, open: 0, recv: 0, trans: 0, prod: 0, actual, theo: 0, usage: 0, close, vari: actual }] }).items[0].left;
  assert.equal(left(20, 9), 4.5); assert.equal(left(20, -3), 0); assert.equal(left(0, 9), null);
});
