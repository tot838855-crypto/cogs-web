const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
const S = require(fs.existsSync(path.join(__dirname, '../share.js')) ? '../share.js' : '../site/share.js');
const none = { groups: {}, items: {} };
test('รู้ที่เก็บจากที่อยู่เว็บ', () => {
  assert.deepEqual(S.place('someone.github.io', '/shop/'), { owner: 'someone', repo: 'shop' });
  assert.equal(S.place('localhost', '/shop/'), null); assert.equal(S.place('', '/a/index.html'), null); assert.equal(S.place('someone.github.io', '/'), null); assert.equal(S.place('x.github.io.evil.com', '/shop/'), null);
});
test('เขียนแล้วอ่านกลับได้เท่าเดิม แม้ชื่อมีอักขระพิเศษ', () => {
  const x = { groups: { drinks: { inVar: false } }, items: { 'a```b "ไก่" \\ 1*20': { bucket: 'none' } }, key: { s: 'a', i: 'b', n: 1, d: 'c' } };
  assert.deepEqual(S.parse(S.text(x)), x); assert.deepEqual(S.parse(S.text(none)), { ...none, key: null });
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
