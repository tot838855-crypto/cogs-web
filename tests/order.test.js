const test = require('node:test'), assert = require('node:assert'), O = require('../order.js');
const R = Object.fromEntries(O.ROUNDS.map(r => [r.id, r])), first = (id, d, t = '08:00') => { const s = O.slots(R[id], { d, t }).find(s => !s.late); return [s.order, s.arrive, s.next]; };
const it = (group, item, unit, x = {}) => ({ group, item, unit, open: 0, recv: 0, actual: 0, close: 0, ...x });
const base = items => ({ start: '2026-12-01', end: '2026-12-20', items }); // 20 วัน จบวันอาทิตย์
const run = (items, o = {}) => O.build({ base: base(items), at: { d: '2026-12-21', t: '08:00' }, ...o }), row = (r, n) => r.cards.flatMap(c => c.rows).find(x => x.item === n), card = (r, id) => r.cards.find(c => c.id === id);
const WING = 'CHILLED WINGSTICK 50-60 G', BONE = 'เนื้อน่องไก่ไม่มีกระดูกชุบแป้งทอดแช่แข็ง';

test('จัด Item เข้ารอบจากชื่อ', () => {
  for (const [g, n, id] of [['Cleaning Supplies', 'ผ้าม็อบ', 'supply'], ['Supplies Used', 'กระดาษ A4', 'supply'], ['Protein', 'CHILLED MIDDLE WING WITH TIP 50-60 G', 'wing'], ['Protein', WING, 'wing'], ['Protein', BONE, 'frozen'], ['Protein', 'สันในไก่ชุบแป้งทอดแช่แข็ง', 'frozen'],
    ['Seasoning', 'พาร์มีซาน ตรา แดรี่โกลด์', 'parm'], ['Seasoning', 'Seasoning, French Fry (1*6*1kg)', 'sauce'], ['Produce', 'Farm Frites Crispcoat Fr 10mm.', 'ff'], ['Produce', 'โคลสลอว์(Coleslaw) 620 กรัม/แพ็ค', 'slaw'], ['Other Foods', 'SWISS BEAR COLESLAW DRESSING (3L X 4)', 'sauce'],
    ['Other Foods', 'Batter Mix', 'sauce'], ['Sauce', 'Butter Flavored Oil', 'sauce'], ['Packaging supplies', 'STK.Garlic Parmesan2x2cm(1Rol@2000EA)', 'pack'], ['Packaging material', 'Medium Fry Box(1x4x125)', 'pack'], ['Drinks', 'นมสดพลาสเจอร์ไรส์รสจืด 2000 cc.', 'milk'], ['Drinks', 'Syrup Coke(1*20 Lt.)', 'drink'],
    ['Packaging ใหม่', 'กล่องรุ่นใหม่', 'pack'], ['Other Foods', 'น้ำมันถั่วเหลือง BIB (18.26ลิตร)', 'pack'], ['Supplies Used', 'ผงกรองน้ำมัน 1x10x1kg', 'supply'], ['Other Foods', 'พวงกุญแจ', 'rest'], ['กลุ่มที่ไม่เคยเห็น', 'ของใหม่', 'rest']]) assert.equal(O.roundOf(g, n), id, n);
});

test('รอบส่งตรงกับตาราง', () => {
  assert.deepEqual(first('sauce', '2026-12-24'), ['2026-12-24', '2026-12-28', '2026-12-30']); // เข้าจันทร์ สั่งพฤหัส
  assert.deepEqual(first('sauce', '2026-12-24', '09:00'), ['2026-12-27', '2026-12-30', '2027-01-01']); // เลย 09:00 แล้ว ไปรอบเข้าพุธ สั่งอาทิตย์
  assert.deepEqual(first('sauce', '2026-12-28'), ['2026-12-29', '2027-01-01', '2027-01-04']); // เข้าศุกร์ สั่งอังคาร
  assert.deepEqual(first('pack', '2026-12-25'), ['2026-12-25', '2026-12-29', '2027-01-01']); // เข้าอังคาร สั่งศุกร์
  assert.deepEqual(first('supply', '2026-12-26'), ['2026-12-28', '2027-01-01', '2027-01-05']); // เข้าศุกร์ สั่งจันทร์
  assert.deepEqual(first('frozen', '2026-12-25', '10:00'), ['2026-12-27', '2026-12-30', '2027-01-01']);
  assert.deepEqual(first('slaw', '2026-12-15', '09:59'), ['2026-12-15', '2026-12-22', '2026-12-24']);
  assert.deepEqual(first('milk', '2026-12-21', '14:59'), ['2026-12-21', '2026-12-22', '2026-12-24']);
  assert.deepEqual(first('milk', '2026-12-21', '15:00'), ['2026-12-23', '2026-12-24', '2026-12-26']);
  assert.deepEqual(first('wing', '2026-12-25'), ['2026-12-25', '2027-01-01', '2027-01-02']); // วันหยุดก็ส่ง
});

test('เฟรนช์ฟรายส์ไม่ส่งวันอาทิตย์และวันหยุดนักขัตฤกษ์', () => {
  assert.deepEqual(first('ff', '2026-12-23'), ['2026-12-23', '2026-12-30', '2027-01-02']);
  assert.deepEqual(first('ff', '2026-12-24'), ['2026-12-26', '2027-01-02', '2027-01-04']);
  assert.ok(O.holiday('2028-04-13') && O.holiday('2027-05-20') && !O.holiday('2026-12-30'));
});

test('เวลาไทยไม่ขึ้นกับเครื่อง', () => assert.deepEqual(O.now(Date.UTC(2026, 11, 24, 17, 30)), { d: '2026-12-25', t: '00:30' }));

test('สั่งทีละเท่าไรอ่านจากชื่อและยอดรับ', () => {
  const p = (item, unit, x, day) => O.packOf(it('', item, unit, x), day);
  assert.equal(p(BONE, 'KG(30pcs/kg)'), 14); assert.equal(p('Farm Frites Crispcoat Fr 10mm.', 'KG(kg/kg)'), 15);
  assert.equal(p('8oz Slaw Cup(1x20x50)', 'EA(ea/ea)', { recv: 1000 }), 1000); assert.equal(p('STK.Ranch 4x4cm(1Rol@1000EA)', 'EA(ea/ea)', { recv: 5000 }), 1000);
  assert.equal(p('ถุงใส่แก้ว1ใบ(1CTNx100PACx100EA)', 'EA(ea/ea)', { recv: 200 }), 100, 'รับ 200 แปลว่าไม่ได้สั่งทั้งลัง 10,000');
  assert.equal(p('ถุงใส่แก้ว1ใบ(1CTNx100PACx100EA)', 'EA(ea/ea)', {}, 9), 100, 'ไม่มียอดรับ ไม่เดาเป็นลังที่ใช้ได้หลายปี');
  assert.equal(p('SWISS BEAR NACHO CHEESE SAUCE (1KG X 12)', 'KG(kg/kg)', { recv: 108 }), 12); assert.equal(p('SWISS BEAR GOURMET MAYONNAISE (3LX4)', 'BAG(1bag=3kg)', { recv: 24 }), 4);
  assert.equal(p('McCormick Chilli Spice Blend (1*6*12BT)', 'BT(bt/ea)', { recv: 24 }), 12); assert.equal(p('Syrup Coke(1*20 Lt.)', 'BOX(box/ea)', { recv: 4 }), 1);
  assert.equal(p('Napkinขาว24x24cm. 2ชั้น (1x30x100)', 'PAC(pac/ea)', { recv: 60 }), 30); assert.equal(p('น้ำยาล้างจาน 4X3.8L', 'GAL(gal/ea)', { recv: 12 }), 4);
  assert.equal(p('กระดาษ A4 (1x5 รีม)', 'EA(ea/ea)', { close: 1.4 }), 1); assert.equal(p('โคลสลอว์(Coleslaw) 620 กรัม/แพ็ค', 'PAC(620g/pac)', { recv: 50 }), 1); assert.equal(p('Hot Sauce', 'KG(1000ml = 1kg)', { recv: 20 }), 1);
});

test('จำนวนที่สั่ง = ใช้ตั้งแต่ของเข้าถึงก่อนรอบถัดไป + เผื่อ − ของที่เหลือตอนนั้น', () => {
  const items = [it('Protein', BONE, 'KG', { actual: 200, close: 60 })], a = run(items), r = row(a, BONE); // วันละ 10 วันนี้จันทร์
  assert.deepEqual([card(a, 'frozen').slot.order, card(a, 'frozen').slot.arrive, card(a, 'frozen').cover], ['2026-12-22', '2026-12-25', '2026-12-27']);
  assert.equal(r.need, 40 - 20); assert.equal(r.qty, 28); assert.equal(r.until, '2026-12-26'); assert.equal(r.short, false); // ถึงวันศุกร์เหลือ 20 ต้องใช้ 3 วัน + เผื่อ 1
  assert.equal(row(run(items, { st: { buf: 0 } }), BONE).qty, 14); assert.equal(row(run(items, { st: { buf: 3 } }), BONE).qty, 42);
  assert.equal(row(run(items, { st: { pack: { [BONE]: 5 } } }), BONE).qty, 20);
  assert.equal(row(run([it('Protein', BONE, 'KG', { actual: 200, close: 200 })]), BONE).qty, 0);
});

test('ของหมดก่อนของเข้า: เตือน และไม่สั่งย้อนหลังส่วนที่ขาดไปแล้ว', () => {
  const r = row(run([it('Protein', WING, 'KG', { actual: 200, close: 30 })]), WING); // เข้าอีก 7 วัน
  assert.ok(r.short); assert.equal(r.need, 20); assert.equal(r.until, '2026-12-23');
});

test('ของที่บันทึกว่าสั่งแล้วหักออกให้เอง ทั้งที่ยังไม่เข้าและที่เข้าแล้ว', () => {
  const items = [it('Protein', WING, 'KG', { actual: 200, close: 30 })], sent = [22, 23, 24, 25, 26, 27, 28].map(d => ({ round: 'wing', arrive: `2026-12-${d}`, t: d, items: { [WING]: 10 } })), a = run(items, { st: { sent } }), r = row(a, WING);
  assert.equal(card(a, 'wing').slot.arrive, '2026-12-29', 'รอบที่สั่งแล้วข้ามไป'); assert.equal(card(a, 'wing').sent.length, 7);
  assert.equal(r.pend, 70); assert.equal(r.short, false); assert.equal(r.need, 20 - (30 + 70 - 80));
  const later = row(run(items, { st: { sent }, at: { d: '2026-12-24', t: '08:00' } }), WING); // 3 วันต่อมา ยังไม่นับใหม่: 30 − 30 + ของที่เข้า 22, 23
  assert.equal(later.left, 20); assert.ok(later.about); assert.equal(later.auto, 50);
  const counted = row(run(items, { st: { sent }, at: { d: '2026-12-24', t: '08:00' }, count: { date: '2026-12-23', list: [{ item: WING, count: 17 }] } }), WING); // นับใหม่แล้ว ของที่เข้าก่อนนับไม่บวกซ้ำ
  assert.equal(counted.left, 17); assert.equal(counted.about, false); assert.equal(counted.auto, 50);
});

test('พิมพ์ยอดที่สั่งไว้เอง: ใช้แทนของเดิม แต่รวมใบสั่งที่บันทึกทีหลัง และหมดอายุเมื่อนับใหม่', () => {
  const items = [it('Protein', WING, 'KG', { actual: 200, close: 30 })], st = { pend: { [WING]: { v: 55, at: '2026-12-20', t: 100 } }, sent: [{ round: 'wing', arrive: '2026-12-22', t: 50, items: { [WING]: 10 } }, { round: 'wing', arrive: '2026-12-28', t: 200, items: { [WING]: 12 } }] };
  assert.equal(row(run(items, { st }), WING).pend, 67);
  assert.equal(row(run(items, { st, at: { d: '2026-12-23', t: '08:00' }, count: { date: '2026-12-22', list: [{ item: WING, count: 17 }] } }), WING).pend, 12);
});

test('ศ.–อา. ใช้มากกว่า จ.–พฤ. ตามยอดขาย แต่ยอดรวมทั้งรอบเท่าเดิม', () => {
  const week = { n: [12, 8], per: [1 / 28, 2 / 28], real: false }, a = run([it('Protein', BONE, 'KG', { actual: 280, close: 0 })], { week, st: { pack: { [BONE]: 1 }, buf: 0 } }); // จ.–พฤ. วันละ 10, ศ.–อา. วันละ 20
  assert.ok(Math.abs(a.ratio - 2) < 1e-9); assert.equal(row(a, BONE).qty, 60); // ศ. ส. อา.
  assert.equal(run([it('Protein', BONE, 'KG', { actual: 280 })], { week: { n: [4, 0], per: [.25, null], real: true } }).ratio, 1);
});

test('รายงานไม่มียอดใช้: คิดจากรอบก่อน หรือจากยอดที่นับได้ ไม่เดาถ้าไม่มีข้อมูล', () => {
  const n = 'กระดาษเช็ดมือ (1x24)', items = [it('Cleaning Supplies', n, 'EA(ea/ea)', { open: 70, recv: 96, close: 166 })], none = row(run(items), n);
  assert.deepEqual([none.rate, none.from, none.qty], [0, '', 0]);
  const t = row(run(items, { st: { stock: { [n]: { v: 26, d: '2026-12-21' } } } }), n); assert.equal(t.rate, 7); assert.equal(t.from, 'count'); assert.equal(t.left, 26); assert.equal(t.qty, 48); // เข้า ศ. 25 ใช้ 5 วัน = 35
  const o = row(run(items, { olds: [{ start: '2026-11-01', end: '2026-11-30', items: [{ item: n, actual: 150 }] }] }), n); assert.equal(o.rate, 5); assert.equal(o.from, 'old'); assert.equal(o.left, 66);
  assert.equal(row(run(items, { st: { rate: { [n]: 3 } } }), n).rate, 3, 'จำอัตราที่เคยคิดได้');
  assert.equal(row(run(items, { st: { stock: { [n]: { v: 170, d: '2026-12-21' } } } }), n).rate, 0);
});

test('ยอดนับใหม่ปรับอัตราใช้ ยกเว้นตัวที่เห็นว่ามีของเข้าแต่ยังไม่ได้ใส่', () => {
  const items = [it('Protein', WING, 'KG', { actual: 200, close: 100 })], at = { d: '2026-12-25', t: '08:00' }, c = v => row(run(items, { at, count: { date: '2026-12-24', list: [{ item: WING, count: v }] } }), WING);
  assert.equal(c(40).rate, 260 / 24); assert.equal(c(130).rate, 10); assert.equal(c(130).left, 130);
});

test('ยอดที่พิมพ์เองเก่ากว่าไฟล์ Closing ใหม่ ใช้ไฟล์', () => {
  const items = [it('Protein', WING, 'KG', { actual: 200, close: 100 })], st = { stock: { [WING]: { v: 5, d: '2026-12-22' } } };
  assert.equal(row(run(items, { st, at: { d: '2026-12-22', t: '08:00' } }), WING).left, 5);
  assert.equal(row(run(items, { st, at: { d: '2026-12-25', t: '08:00' }, count: { date: '2026-12-24', list: [{ item: WING, count: 60 }] } }), WING).left, 60);
});

test('แก้รอบส่งเองได้ และ Item ใหม่ในไฟล์ Closing ไม่หาย', () => {
  const a = run([it('Protein', BONE, 'KG', { actual: 200 })], { st: { rounds: { frozen: { days: { 2: 1 }, cut: '12:00' } } }, count: { date: '2026-12-21', list: [{ group: 'Protein', item: 'ไก่ตัวใหม่', unit: 'KG', count: 5 }] } });
  assert.deepEqual([card(a, 'frozen').slot.order, card(a, 'frozen').slot.arrive, card(a, 'frozen').cut], ['2026-12-21', '2026-12-22', '12:00']);
  assert.equal(row(a, 'ไก่ตัวใหม่').left, 5); assert.ok(card(a, 'rest'));
  assert.equal(card(run([it('Protein', BONE, 'KG', { actual: 200 })], { st: { rounds: { frozen: { days: {}, cut: '' } } } }), 'frozen').slot, null);
});
