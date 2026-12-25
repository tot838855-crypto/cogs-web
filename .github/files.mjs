// อ่านรายชื่อไฟล์ในโฟลเดอร์ร้าน แล้ววางแบบเข้ารหัสไว้ที่ branch "files" ให้หน้าเว็บอ่าน
// ลิงก์โฟลเดอร์อยู่ใน Secret ชื่อ FOLDER เท่านั้น บันทึกการทำงานเป็นสาธารณะ จึงพิมพ์ได้แค่จำนวน ห้ามพิมพ์ชื่อหรือลิงก์
import { createRequire } from 'node:module';
const S = createRequire(import.meta.url)('../files.js'), { FOLDER, GH, GITHUB_REPOSITORY: REPO, GITHUB_API_URL: API = 'https://api.github.com' } = process.env;
const api = (path, o = {}) => fetch(`${API}/repos/${REPO}/${path}`, { ...o, headers: { authorization: `Bearer ${GH}`, accept: 'application/vnd.github+json', 'user-agent': 'files-list' } });
const wait = ms => new Promise(f => setTimeout(f, ms));
async function list(id) {
  for (let n = 1; ; n++) {
    try { const r = await fetch(`https://drive.google.com/embeddedfolderview?id=${id}#list`, { signal: AbortSignal.timeout(20000) }), x = r.ok && S.parse(await r.text()); if (x) return x; } catch {}
    if (n === 3) throw new Error('อ่านโฟลเดอร์ไม่ได้'); await wait(n * 3000);
  }
}
// โฟลเดอร์ย่อยชั้นแรกเป็นชื่อหมวด ลึกกว่านั้นนับรวมในหมวดเดียวกัน
async function walk(id, cat = '', depth = 0) {
  const out = []; for (const e of await list(id)) { if (e.kind !== 'dir') out.push([e.id, e.name, cat, e.kind]); else if (depth < 3) out.push(...await walk(e.id, cat || e.name, depth + 1)); } return out;
}
async function main() {
  const dir = S.dirId(FOLDER); if (!dir) return console.log('ยังไม่ได้ใส่ Secret ชื่อ FOLDER จึงยังไม่ทำอะไร');
  const now = await walk(dir); if (!now.length) throw new Error('ไม่พบไฟล์ในโฟลเดอร์');
  const got = await api('contents/files.json?ref=files'), was = got.ok ? await got.json() : null; if (!got.ok && got.status !== 404) throw new Error(`อ่านรายชื่อเดิมไม่ได้ (${got.status})`);
  const old = was && await S.open(dir, Buffer.from(was.content, 'base64').toString()), files = S.since(now, old, new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10));
  if (old && JSON.stringify(old.files) === JSON.stringify(files)) return console.log(`${files.length} ไฟล์ ไม่มีอะไรเปลี่ยน`);
  const r = await api('contents/files.json', { method: 'PUT', body: JSON.stringify({ message: 'Update the file list', branch: 'files', sha: was?.sha, content: Buffer.from(await S.seal(dir, { files })).toString('base64') }) });
  if (!r.ok) throw new Error(`บันทึกรายชื่อไม่ได้ (${r.status})`); console.log(`บันทึกแล้ว ${files.length} ไฟล์`);
}
try { await main(); } catch (e) {
  console.log(`::warning::${e.message}`);
  // ล้มแบบแจ้งเตือน (GitHub ส่งอีเมล) วันละครั้งพอ ถ้าเพิ่งแจ้งไปในรอบ 20 ชั่วโมงให้ผ่านไปก่อน
  const last = await api('actions/workflows/files.yml/runs?status=failure&per_page=1').then(r => r.ok ? r.json() : null).catch(() => null);
  if (!(Date.now() - Date.parse(last?.workflow_runs?.[0]?.created_at) < 20 * 36e5)) process.exitCode = 1;
}
// GitHub ปิดงานตามเวลาของ repo ที่ไม่มีความเคลื่อนไหว 60 วัน สั่งเปิดซ้ำไว้เพื่อไม่ให้ถูกปิด
await api('actions/workflows/files.yml/enable', { method: 'PUT' }).catch(() => {});
