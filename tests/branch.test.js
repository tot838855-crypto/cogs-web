// ข้อมูลทั้งหมดในไฟล์นี้เป็นตัวอย่างสมมติ
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), c = require('crypto');
const B = require(fs.existsSync(path.join(__dirname, '../branch.js')) ? '../branch.js' : '../site/branch.js'), b64 = u => Buffer.from(u).toString('base64');
const seal = (raw, plain) => { const iv = c.randomBytes(12), e = c.createCipheriv('aes-256-gcm', raw, iv), d = Buffer.concat([e.update(plain), e.final(), e.getAuthTag()]); return [b64(iv), b64(d)]; };
async function make(all, more) {
  const s = c.randomBytes(16), m = c.randomBytes(32), k = {};
  for (const n of all.flatMap(b => b.a)) { const x = await B.keys(n, s, 1000); k[x.tag] = seal(x.key, m); }
  return { s: b64(s), n: 1000, k, d: seal(m, JSON.stringify({ id: 'some-id', all, ...more })) };
}
const ALL = [{ t: 'ABC, OLD', s: 'Themall Abcde', a: ['abc', 'old', 'เอบีซี'] }, { t: 'XYZ', s: 'Central Xyz', a: ['xyz'] }];
test('ชื่อเดียวกันเขียนได้หลายแบบ', () => {
  for (const s of ['ABC', ' abc ', 'ABC Dec.', 'ABC Sept', 'สาขา ABC', 'The Mall ABC', 'เดอะมอลล์ ABC', 'Wing Stop ABC']) assert.equal(B.norm(s), 'abc', s);
  assert.equal(B.norm('Central'), 'central'); assert.equal(B.norm(''), ''); assert.deepEqual(B.parts('ABC, abc/xyz'), ['abc', 'xyz']);
});
test('เปิดได้ด้วยชื่อสาขาที่ถูกเท่านั้น', async () => {
  const d = await make(ALL);
  for (const s of ['abc', 'OLD', 'สาขาเอบีซี', 'zzz, ABC']) { const r = await B.open(s, d); assert.equal(r.id, 'some-id', s); assert.equal(r.hit.t, 'ABC, OLD', s); }
  assert.equal((await B.open('Xyz', d)).hit.t, 'XYZ'); for (const s of ['zzz', '', 'ab', null]) assert.equal(await B.open(s, d), null, String(s));
  assert.equal(await B.open('abc', null), null); assert.ok(!/some-id|Abcde|ABC/.test(JSON.stringify(d.d)));
});
test('รายชื่อไฟล์ร้านเปิดได้ด้วยชื่อสาขา และอ่านจากโค้ดตรง ๆ ไม่ได้', async () => {
  const files = { dir: 'folder-id', cats: [['Forms', [['file-id', 'Title', 'name.pdf']]]] }, d = await make(ALL, { files });
  assert.deepEqual((await B.open('xyz', d)).files, files); assert.equal(await B.open('nope', d), null); assert.ok(!/folder-id|file-id|name\.pdf/.test(JSON.stringify(d)));
  assert.ok(typeof B.ver === 'string' && B.ver.length > 10);
});
test('หาในรายชื่อที่รู้แล้ว', () => { assert.equal(B.find(ALL, 'old').t, 'ABC, OLD'); assert.equal(B.find(ALL, 'nope'), null); assert.equal(B.find(null, 'abc'), null); });
