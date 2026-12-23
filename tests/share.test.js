const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
const S = require(fs.existsSync(path.join(__dirname, '../share.js')) ? '../share.js' : '../site/share.js');
const none = { groups: {}, items: {} };
test('รู้ที่เก็บจากที่อยู่เว็บ', () => {
  assert.deepEqual(S.place('someone.github.io', '/shop/'), { owner: 'someone', repo: 'shop' });
  assert.equal(S.place('localhost', '/shop/'), null); assert.equal(S.place('', '/a/index.html'), null); assert.equal(S.place('someone.github.io', '/'), null); assert.equal(S.place('x.github.io.evil.com', '/shop/'), null);
});
test('เขียนแล้วอ่านกลับได้เท่าเดิม แม้ชื่อมีอักขระพิเศษ', () => {
  const x = { groups: { drinks: { inVar: false } }, items: { 'a```b "ไก่" \\ 1*20': { bucket: 'none' } }, key: { s: 'a', i: 'b', n: 1, d: 'c' }, list: null };
  assert.deepEqual(S.parse(S.text(x)), x); assert.deepEqual(S.parse(S.text(none)), { ...none, key: null, list: null });
});
test('ข้อความเสียไม่ถูกใช้', () => { for (const t of [null, '', 'hello', '```json\n{\n```', '```json\n[]\n```', '```json\n{"groups":[],"items":{}}\n```', '```json\n{"groups":{}}\n```']) assert.equal(S.parse(t), null, String(t)); });
test('กุญแจเปิดได้ด้วยรหัสที่ถูกเท่านั้น', async () => {
  const k = await S.seal('github_pat_test', 'right'); assert.ok(!JSON.stringify(k).includes('github_pat')); assert.equal(k.n, 6e5);
  assert.equal(await S.unseal(k, 'right'), 'github_pat_test'); await assert.rejects(S.unseal(k, 'wrong'), { code: 'key' }); await assert.rejects(S.unseal({}, 'right'), { code: 'key' });
});
test('รวมเฉพาะที่แก้ ไม่ทับของคนอื่น', () => {
  const base = { groups: {}, items: { a: { bucket: 'food' }, b: { inVar: true } } }, mine = { groups: { g: { inVar: false } }, items: { a: { bucket: 'paper' } } }, now = { groups: {}, items: { a: { bucket: 'food' }, b: { inVar: true }, c: { bucket: 'none' } } };
  assert.deepEqual(S.merge(base, mine, now), { groups: { g: { inVar: false } }, items: { a: { bucket: 'paper' }, c: { bucket: 'none' } } });
  assert.deepEqual(S.merge(base, base, now), now);
});
test('รายชื่อ Item ของทุกร้าน: รวม เขียน อ่านกลับได้เท่าเดิม', async () => {
  const key = s => s.trim().toLowerCase(), b = new Map();
  assert.equal(S.note(b, 'ไก่', 'ไก่', 'Protein', ['ก']), true); assert.equal(S.note(b, 'ไก่', 'ไก่', 'Protein', ['ก']), false); assert.equal(S.note(b, 'ไก่', 'ไก่', 'Protein', ['ข']), true); S.note(b, 'cup', 'Cup', 'Packaging material', ['ข']);
  const w = S.bookText(b), r = S.bookRead(w, key); assert.equal(S.bookText(r), w); assert.deepEqual([...r.get('ไก่').at].sort(), ['ก', 'ข']); assert.equal(r.get('cup').item, 'Cup');
  for (const bad of ['', '[]', 'null', '{"i":[[1,2,3],["a","b",[9]]],"c":[]}']) assert.ok(S.bookRead(bad, key).size <= 1, bad);
  const k = await S.seal('github_pat_x', 'pw'), l = await S.seal(w, 'pw', k); assert.equal(l.s, k.s); assert.notEqual(l.i, k.i); assert.equal(await S.unseal(l, 'pw'), w); await assert.rejects(S.unseal(l, 'no'), { code: 'key' });
  const x = { groups: {}, items: {}, key: k, list: l }; assert.deepEqual(S.parse(S.text(x)), x);
});
