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
    ['Packaging ใหม่', 'กล่องรุ่นใหม่', 'pack'], ['Other Foods', 'น้ำมันถั่วเหลือง BIB (18.26ลิตร)', 'pack'], ['Supplies Used', 'ผงกรองน้ำมัน Magnesol 1x10x1kg', 'pack'], ['Supplies Used', 'Napkinขาว24x24cm. 2ชั้น (1x30x100)', 'pack'], ['Supplies Used', 'หลอตรงสีดำหุ้มซองDia8 (1x50x100)', 'pack'], ['Supplies Used', 'กระดาษม้วน THERMAL 80x80 mm', 'pack'], ['Supplies Used', 'กระดาษม้วน Theramal 57x38mm', 'supply'], ['Kitchen Supplies', 'Mixing Bowl 8 quart', 'pack'], ['Seasoning', 'Danish Blue Cheese (1x12x100g.)', 'parm'], ['Seasoning', 'LP Worcestershire Sauce (1x12x290 ml.)', 'parm'], ['Other Foods', 'พวงกุญแจ', 'rest'], ['กลุ่มที่ไม่เคยเห็น', 'ของใหม่', 'rest']]) assert.equal(O.roundOf(g, n), id, n);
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

test('สั่งทีละเท่าไรตรงกับขั้นต่ำใน e-Ordering', () => {
  for (const [item, unit, n, g] of [[BONE, 'KG(30pcs/kg)', 14], ['สันในไก่ชุบแป้งทอดแช่แข็ง', 'KG', 14], [WING, 'KG', 2], ['CHILLED MIDDLE WING WITH TIP 50-60 G', 'KG', 2], ['Farm Frites Crispcoat Fr 10mm.', 'KG(kg/kg)', 30], ['โคลสลอว์(Coleslaw) 620 กรัม/แพ็ค', 'PAC(620g/pac)', 10], ['พาร์มีซาน ตรา แดรี่โกลด์', 'KG', 8], ['Danish Blue Cheese (1x12x100g.)', 'EA(100g/ea)', 12], ['LP Worcestershire Sauce (1x12x290 ml.)', 'BT', 12], ['Lemon pepper ice cream 85 g./EA', 'EA', 100],
    ['Batter Mix', 'KG', 2], ['Butter Flavored Oil.122260816', 'KG', 2], ['Hot Sauce 122260819', 'KG', 1], ['McCormick Chilli Spice Blend (1*6*12BT)', 'BT(bt/ea)', 1, 'Seasoning'], ['Sauce Atomic Blast (1KGx1BAG)', 'KG', 1], ['Sauce, Hickory Smoked BBQ 122260809', 'KG', 1], ['Seasoning Dressing (1X60BagX1.78g.)', 'BAG', 1], ['Seasoning Hot Honey', 'KG', 1], ['Seasoning, Export Ranch Dressing', 'KG', .454], ['Seasoning, French Fry (1*6*1kg)', 'KG', 1], ['Seasoning, Garlic', 'KG', 2], ['Seasoning, Lemon Pepper', 'KG', 1],
    ['SWISS BEAR COLESLAW DRESSING (3L X 4)122270136', 'BAG', 4], ['SWISS BEAR GOURMET MAYONNAISE (3LX4)', 'BAG', 4], ['SWISS BEAR NACHO CHEESE SAUCE (1KG X 12)', 'KG', 1],
    ['STK.Garlic Parmesan2x2cm(1Rol@2000EA)', 'EA', 2000], ['STK.Ranch 4x4cm(1Rol@1000EA)', 'EA', 1000], ['STK.กระดาษขาวเงา Blue Cheese(1x1000)', 'EA', 1000], ['STK.วันผลิต หมดอายุ (1x10Setx18 EA)', 'SET', 10], ['8oz Slaw Cup(1x20x50)', 'EA', 50], ['Medium Fry Box(1x4x125)', 'EA', 125], ['Small Fry Box(1x16x125)', 'EA', 125], ['Small Paper Boat Tray(1x20x50)', 'EA', 50], ['Small Patch Handle Bag(1x1x250)', 'EA', 250], ['Small Pulp Clamshell(1x2x125)', 'EA', 125], ['16ozPaperCup(PLALining)(1x20x50)', 'EA', 50], ['PaperLiner(PFAS Free)(1x1x2000)', 'EA', 2000],
    ['ถ้วย 6ozปาก75mm+ฝา(ใส)(1Ctnx40Pckx50EA)', 'EA', 50], ['ถ้วย2oz.ปาก60 +ฝา (ใส)(1Ctnx40Pckx50EA)', 'EA', 50], ['ฝาเรียบ 90 mm(1CTNx20PACx50EA)', 'EA', 50], ['ฝาเรียบ90mmไม่เจาะรูModel V(ใส)(1X20X50)', 'EA', 50], ['ถุงใส่แก้ว1ใบ(1CTNx100PACx100EA)', 'EA', 100], ['ทิชชูเปียกบรรจุซองLogo(1x10x100EA)', 'EA', 100], ['กระดาษกรอง 18x20 เจารู 3.5 CM', 'EA', 100], ['กระดาษม้วน THERMAL 80x80 mm', 'ROL', 10], ['กระดาษม้วน Theramal 57x38mm', 'ROL', 10], ['ผงกรองน้ำมัน Magnesol 1x10x1kg', 'KG', 10], ['น้ำมันถั่วเหลือง BIB (18.26ลิตร)', 'CTN', 1], ['Napkinขาว24x24cm. 2ชั้น (1x30x100)', 'PAC', 1], ['หลอตรงสีดำหุ้มซองDia8 (1x50x100)', 'PAC', 1],
    ['ReadyDose ทำความสะอาดกระจก (1x30x3g.)', 'EA', 1], ['กระดาษ A4 (1x5 รีม)', 'EA', 1], ['กระดาษเช็ดมือ 23766(1x24)', 'EA', 1], ['สก็อตช์ไบรต์เล็กฟองน้ำ3x4" (1x12)', 'EA', 1], ['น้ำยาล้างจาน (คลิกเท็น) 4X3.8L', 'GAL', 1], ['หมวกตัวหนอนใยสังเคราะห์สีขาว(1x100)', 'PAC', 1], ['สก็อตเทป 18มม.x72หลา (1PAC x 8ROLL)', 'ROL', 1],
    ['น้ำดื่มขวด 550ml.(1x12)', 'BT(bt/ea)', 12, 'Drinks'], ['Coca Cola 300ml.(1x24)', 'BT(bt/ea)', 24, 'Drinks'], ['Syrup Coke(1*20 Lt.)', 'BOX', 1, 'Drinks'], ['นมสดพลาสเจอร์ไรส์รสจืด 2000 cc.', 'BT(2000cc/bt)', 1, 'Drinks'], ['กล่องรุ่นใหม่(1x10x200)', 'EA', 200]]) assert.equal(O.packOf(it(g || '', item, unit)), n, item);
  const r = row(run([it('Seasoning', 'Seasoning, Export Ranch Dressing', 'KG', { actual: 20, close: 2 })]), 'Seasoning, Export Ranch Dressing'); assert.ok(Math.abs(r.qty / .454 - Math.round(r.qty / .454)) < 1e-6 && r.qty >= r.need, 'ปัดเป็นเท่าของ 0.454');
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
  const t = row(run(items, { st: { stock: { [n]: { v: 26, d: '2026-12-21' } } } }), n); assert.equal(t.rate, 7); assert.equal(t.from, 'count'); assert.equal(t.left, 26); assert.equal(t.qty, 35); // เข้า ศ. 25 ใช้ 5 วัน = 35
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

test('พาร์มีซานเข้าทุกวันยกเว้นอาทิตย์ ไทยน้ำทิพย์สั่งวันที่ของเข้าได้เลย', () => {
  assert.deepEqual(first('parm', '2026-12-26'), ['2026-12-26', '2027-01-02', '2027-01-04']); // ข้ามอาทิตย์ที่ 3
  assert.deepEqual(first('parm', '2026-12-27'), ['2026-12-28', '2027-01-04', '2027-01-05']);
  assert.deepEqual(first('drink', '2026-12-26'), ['2026-12-28', '2026-12-28', '2026-12-31']);
  assert.deepEqual(first('drink', '2026-12-28', '18:00'), ['2026-12-28', '2026-12-28', '2026-12-31']);
  assert.deepEqual(O.ROUNDS.filter(r => r.ask).map(r => r.id), ['rest']);
  const g = { days: { 2: 7, 4: 7, 6: 7 }, cut: '10:00', hol: false };
  assert.ok(O.stale('parm', g) && O.stale('drink', { days: { 1: 1, 4: 1 }, cut: '', hol: false }), 'ค่าที่กดถูกแล้วไว้ตอนยังเดาอยู่');
  assert.ok(!O.stale('parm', { ...g, v: 2 }) && !O.stale('parm', { ...g, cut: '11:00' }) && !O.stale('slaw', g), 'ค่าที่คนตั้งเองไม่โดนลบ');
});

test('ของที่ร้านไม่ใช้ไม่ขึ้น แต่สาขาที่ใช้ยังเห็น', () => {
  const B = 'Danish Blue Cheese (1x12x100g.)', L = 'LP Worcestershire Sauce (1x12x290 ml.)', P = it('Seasoning', 'พาร์มีซาน ตรา แดรี่โกลด์', 'KG', { actual: 14, close: 18 }), K = 'STK.กระดาษขาวเงา Blue Cheese(1x1000)';
  const names = r => r.cards.flatMap(c => c.rows.map(x => x.item));
  assert.deepEqual(names(run([P, it('Seasoning', B, 'EA'), it('Seasoning', L, 'BT'), it('Packaging supplies', K, 'EA')])).sort(), [P.item, K].sort());
  assert.ok(names(run([P, it('Seasoning', B, 'EA', { actual: 3 }), it('Seasoning', L, 'BT', { close: 2 })])).includes(B));
  assert.ok(names(run([it('Seasoning', L, 'BT', { close: 2 })])).includes(L));
});

const SHOP = [it('Protein', 'CHILLED MIDDLE WING WITH TIP 50-60 G', 'KG(18pcs/kg)'), it('Protein', WING, 'KG(18pcs/kg)'), it('Protein', 'สันในไก่ชุบแป้งทอดแช่แข็ง', 'KG(18pcs/kg)'), it('Protein', BONE, 'KG(30pcs/kg)'), it('Produce', 'Farm Frites Crispcoat Fr 10mm.', 'KG(kg/kg)'), it('Produce', 'โคลสลอว์(Coleslaw) 620 กรัม/แพ็ค', 'PAC(620g/pac)'),
  it('Seasoning', 'พาร์มีซาน ตรา แดรี่โกลด์', 'KG(kg/kg)'), it('Other Foods', 'SWISS BEAR COLESLAW DRESSING (3L X 4)', 'BAG'), it('Other Foods', 'SWISS BEAR NACHO CHEESE SAUCE (1KG X 12)', 'KG'), it('Drinks', 'นมสดพลาสเจอร์ไรส์รสจืด 2000 cc.', 'BT(2000cc/bt)'), it('Packaging supplies', 'STK.Garlic Parmesan2x2cm(1Rol@2000EA)', 'EA')];
const read = (t, d = '2026-12-25') => O.read(t, SHOP, d), flat = r => r.groups.map(g => [g.round, g.items.map(i => i.label).join('/'), ...g.rows.map(x => [x.arrive.slice(2), ...x.q].join(' '))]);

test('อ่านข้อความสรุปของที่สั่งแล้ว', () => {
  const r = read(`🍗ร้านตัวอย่าง🍗

Boneless/Tender สั่งล่วงหน้า 3 วัน
สั่งเข้า
28/12/26 = 28/14 KG
4/1/26 = 42/0 KG

Coleslaw ล่วงหน้า7วัน
29/12/26 = 20 Bag

Classic Wing ปีก/น่อง ล่วงหน้า7วัน
สั่งเข้า
27/12/26 = 3/4 Bag
01/01/27 = 6/7 Bag

FF ล่วงหน้า7วัน สั่งเข้า
31/12/26 = 2 Case **คลังDC**
2/1/26 = 3 Case**คลังDC** 

Pamesan Cheese
4/01/27 = 1 Case`);
  assert.deepEqual(flat(r), [['frozen', 'Boneless/Tender', '26-12-28 28 14', '27-01-04 42 0'], ['slaw', 'Coleslaw', '26-12-29 20'], ['wing', 'ปีก/น่อง', '26-12-27 6 8', '27-01-01 12 14'], ['ff', 'FF', '26-12-31 30', '27-01-02 45'], ['parm', 'Parmesan', '27-01-04 8']]);
  assert.deepEqual(r.bad, []); assert.deepEqual(r.fixed, ['2027-01-04', '2027-01-02'], 'พิมพ์ปีเก่าตอนข้ามปี'); assert.equal(r.groups[3].rows[0].note, 'คลังDC');
  assert.equal(r.groups[0].items[0].item, BONE); assert.equal(r.groups[2].items[1].item, WING);
});

test('อ่านข้อความแบบอื่นที่คนพิมพ์ต่างกัน', () => {
  assert.deepEqual(flat(read('Tender / Boneless\n28/12 = 14/28 กก.')), [['frozen', 'Tender/Boneless', '26-12-28 14 28']], 'เรียงตามหัวข้อ ไม่ใส่ปี');
  assert.deepEqual(flat(read('Classic wing\n5/1/2570 : 1/2 ถุง')), [['wing', 'ปีก/น่อง', '27-01-05 2 4']], 'พ.ศ. และไม่บอกว่าปีกหรือน่อง');
  assert.deepEqual(flat(read('- FF 28-12-69 = 1 ลัง\n- นม 26/12/26 4 ขวด')), [['ff', 'FF', '26-12-28 15'], ['milk', 'นม', '26-12-26 4']], 'ชื่ออยู่บรรทัดเดียวกับวัน');
  assert.deepEqual(flat(read('น่องปีก\n28/12/26 = 6 KG\nNacho Cheese ล่วงหน้า 3 วัน\n30/12/26 = 12 kg')), [['wing', 'น่อง', '26-12-28 6'], ['sauce', '', '26-12-30 12']], 'หน่วยกิโล และชื่อที่ไม่อยู่ในตารางย่อ');
  assert.deepEqual(flat(read('FF\n31/12/26 = 2 Case\n31/12/26 = 1 Case คลัง DC')), [['ff', 'FF', '26-12-31 45']], 'วันเดียวกันในข้อความเดียวบวกกัน');
});

test('บรรทัดที่อ่านไม่ได้ต้องบอก ไม่เดาและไม่เงียบ', () => {
  const why = t => { const r = read(t); return [r.groups.length, ...r.bad.map(b => b.why)]; };
  assert.deepEqual(why('Boneless/Tender\n28/12/26 = 28 KG'), [0, 'หัวข้อมี 2 ชื่อ แต่มีตัวเลข 1 ตัว']);
  assert.deepEqual(why('ของใหม่\n28/12/26 = 28 KG'), [0, 'ไม่รู้จัก "ของใหม่"']);
  assert.deepEqual(why('FF\n31/2/27 = 2 Case'), [0, 'วันที่ไม่ถูก']);
  assert.deepEqual(why('FF\n15/7/26 = 2 Case'), [0, 'วันที่ไม่ถูก']);
  assert.deepEqual(why('FF\n28/12/26 = 2 Bag'), [0, 'ไม่รู้ว่า 1 Bag เท่ากับกี่ KG']);
  assert.deepEqual(why('28/12/26 = 2 Case'), [0, 'ไม่มีชื่อของอยู่ข้างบน']);
  assert.deepEqual(O.read('FF\n28/12/26 = 2 Case', SHOP.slice(0, 2), '2026-12-25').bad.map(b => b.why), ['ไม่มี FF ในรายงานของร้านนี้']);
  assert.deepEqual(why('สวัสดี\nขอบคุณครับ'), [0]);
});

test('วางซ้ำไม่บวกซ้ำ แก้จำนวนได้ และของวันอื่นอยู่ครบ', () => {
  const a = O.put([{ round: 'ff', arrive: '2026-12-30', t: 5, items: { [SHOP[4].item]: 30 } }], read('FF\n28/12/26 = 2 Case\n31/12/26 = 2 Case\nปีก/น่อง\n28/12/26 = 1/2 Bag').groups, 100);
  assert.deepEqual(a.map(o => [o.round, o.arrive.slice(5), ...Object.values(o.items)].join(' ')), ['ff 12-30 30', 'ff 12-28 30', 'ff 12-31 30', 'wing 12-28 2 4']);
  assert.equal(new Set(a.map(o => o.t)).size, 4, 'ยกเลิกได้ทีละรอบ');
  const b = O.put(a, read('FF\n28/12/26 = 3 Case\n31/12/26 = 0 Case\nน่อง\n28/12/26 = 5 Bag').groups, 200);
  assert.deepEqual(b.map(o => [o.round, o.arrive.slice(5), ...Object.values(o.items)].join(' ')).sort(), ['ff 12-28 45', 'ff 12-30 30', 'wing 12-28 10', 'wing 12-28 2']);
});

test('ของที่ยังไม่เข้าเอามาใช้ก่อนไม่ได้ และรอบที่สั่งไว้เกิน 8 วันยังหารอบว่างเจอ', () => {
  const items = [it('Protein', WING, 'KG', { actual: 200, close: 15 })], s = (d, q) => ({ round: 'wing', arrive: d, t: +d.slice(8), items: { [WING]: q } });
  const r = row(run(items, { st: { sent: [s('2026-12-24', 100)] } }), WING); // เหลือ 15 ใช้วันละ 10: 22 ขาด ของเข้า 24
  assert.ok(r.short); assert.equal(r.until, '2026-12-21'); assert.equal(r.need, 0, 'วันที่ 24–28 ใช้ 40 จาก 100');
  const all = [...Array(12)].map((_, i) => s(O.add('2026-12-21', i), 10)), c = card(run(items, { st: { sent: all } }), 'wing'); assert.equal(c.slot.arrive, '2027-01-02'); assert.equal(c.sent.length, 12);
});

test('Lead Time ตามตารางรอบส่ง ของที่ไม่อยู่ในตารางไม่เดาให้ และใช้รอบที่ร้านแก้เอง', () => {
  const L = (g, n, own) => O.lead({ group: g, item: n }, own);
  for (const [g, n, d] of [['Cleaning Supplies', 'ผ้าม็อบ', [4, 4]], ['Packaging', 'กล่อง', [4, 4]], ['Sauce', 'Hot Sauce', [3, 4]], ['Protein', WING, [7, 7]], ['Protein', BONE, [3, 3]], ['Produce', 'Farm Frites Crispcoat Fr 10mm.', [7, 7]], ['Produce', 'โคลสลอว์(Coleslaw) 620 กรัม/แพ็ค', [7, 7]],
    ['Seasoning', 'พาร์มีซาน ตรา แดรี่โกลด์', [7, 7]], ['Drinks', 'นมสดพลาสเจอร์ไรส์รสจืด', [1, 1]], ['Drinks', 'Syrup Coke(1*20 Lt.)', [0, 0]], ['Other Foods', 'พวงกุญแจ', null], ['Seasoning', 'Danish Blue Cheese (1x12x100g.)', null]]) assert.deepEqual(L(g, n), d, n);
  assert.deepEqual(L('Drinks', 'นมสด', { milk: { days: { 1: 2, 4: 5 }, cut: '', v: 2 } }), [2, 5]); assert.deepEqual(L('Other Foods', 'พวงกุญแจ', { rest: { days: { 2: 6 }, cut: '', v: 2 } }), [6, 6]);
  assert.deepEqual(L('Drinks', 'Syrup Coke(1*20 Lt.)', { drink: { days: { 1: 1, 4: 1 }, cut: '' } }), [0, 0]); assert.equal(L('Drinks', 'นมสด', { milk: { days: {}, cut: '', v: 2 } }), null);
});

test('ใช้วันละรวมไฟล์เก่า ตรงกับเฉลี่ยใช้/วันในหน้ารายงาน', () => {
  const COGS = require('../engine.js'), n = 'กระดาษเช็ดมือ (1x24)', rec = (start, end, bone, tissue) => ({ id: start, center: 'c', start, end, items: [it('Protein', BONE, 'KG', { actual: bone, close: 40 }), it('Cleaning Supplies', n, 'EA(ea/ea)', { actual: tissue, close: 50 })] });
  const jan = rec('2027-01-01', '2027-01-01', 90, 0), dec = rec('2026-12-01', '2026-12-31', 230, 62), at = { d: '2027-01-02', t: '08:00' };
  const go = o => { const r = O.build({ base: jan, at, pace: COGS.pace(jan, [dec]), ...o }); return [row(r, BONE), row(r, n)]; }, [b, t] = go();
  assert.equal(b.rate, 10); assert.equal(b.from, 'report'); assert.equal(b.left, 40); assert.equal(b.rate, COGS.analyze(jan, {}, [], [dec]).items[0].day);
  assert.equal(t.rate, 2); assert.equal(t.from, 'old'); assert.equal(t.left, 48); // รายงานนี้ยังไม่ได้นับ หักที่น่าจะใช้ไป 1 วัน
  assert.equal(O.build({ base: jan, at }).cards.flatMap(c => c.rows).find(x => x.item === BONE).rate, 90); // ไม่มีไฟล์เก่า
  const c = go({ count: { date: '2027-01-02', list: [{ item: BONE, count: 28 }, { item: n, count: 46 }] }, at: { d: '2027-01-03', t: '08:00' } });
  assert.equal(c[0].rate, (320 + 12) / 33); assert.equal(c[1].rate, (62 + 4) / 33); assert.equal(c[1].from, 'count'); assert.equal(c[1].left, 46);
});
