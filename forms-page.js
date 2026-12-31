/* หน้าต่างกรอกฟอร์มเบิกเงินในแท็บไฟล์ร้าน (ตำแหน่งช่องและการวาดอยู่ใน forms.js)
   สิ่งที่พิมพ์เก็บในเครื่องนี้เท่านั้น ปิดแล้วเปิดใหม่ยังอยู่จนกว่าจะกดล้าง */
const FORMPAGE = (() => {
  const $ = id => document.getElementById(id), KEPT = 'cogs-web:forms', { KINDS, COMMON, money, show, W, H } = FORMS;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  let kept = { me: {}, d: {} }, kind = null, side = 0, base = null, small = null, dir = null, cardKey = '', busy = false, flash, again, hand; const bases = {}, scripts = {};
  try { const v = JSON.parse(localStorage.getItem(KEPT) || 'null'); if (v?.me && v?.d) kept = v; } catch {}
  let saveT; const keep = () => { clearTimeout(saveT); saveT = setTimeout(keepNow, 250); }, keepNow = () => { clearTimeout(saveT); try { localStorage.setItem(KEPT, JSON.stringify(kept)); } catch {} };
  const script = src => scripts[src] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; s.remove(); no(new Error('load')); }; document.head.append(s); });
  const picture = async pair => { const i = new Image(); i.src = URL.createObjectURL(new Blob([await FORMS.unlock(dir, pair)], { type: 'image/webp' })); await i.decode(); return i; };
  const face = () => { if (!$('fmFont')) document.head.insertAdjacentHTML('beforeend', '<link id="fmFont" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sarabun:wght@500&display=swap">'); const l = $('fmFont'); return (l.sheet ? Promise.resolve() : new Promise(ok => { l.onload = l.onerror = ok; setTimeout(ok, 4000); })).then(() => document.fonts.load('500 40px Sarabun', 'กA1')).catch(() => {}); };

  /* ---------- การ์ดในแท็บไฟล์ร้าน ---------- */
  function cards(folder, words, on) {
    if (folder !== dir) { dir = folder; small = null; for (const k in bases) delete bases[k]; }
    const list = Object.entries(KINDS).filter(([, k]) => words.every(w => `${k.name} ฟอร์ม กรอก เบิกเงิน`.toLowerCase().includes(w)));
    $('forms').hidden = !on || !list.length; if ($('forms').hidden) return false;
    const key = list.map(([k]) => k).join() + dir; if (cardKey === key) return true; cardKey = key;
    $('formList').innerHTML = list.map(([k, v]) => `<li><button type="button" class="fcard" data-k="${k}"><span class="ph" data-k="ฟอร์ม"></span><b>${esc(v.name)}</b><small>กรอกในเว็บ</small></button></li>`).join('');
    small ??= script('forms-cover.js?v=d5bf4089').then(async () => Object.fromEntries(await Promise.all(Object.keys(KINDS).map(async k => [k, (await picture(FORM_COVER[k])).src])))).catch(() => { small = null; cardKey = ''; return {}; });
    small.then(src => { for (const b of $('formList').querySelectorAll('.fcard')) if (src[b.dataset.k] && !b.querySelector('img')) { const i = new Image(); i.alt = ''; i.src = src[b.dataset.k]; b.querySelector('.ph').append(i); } });
    return true;
  }

  /* ---------- ข้อมูลที่กรอก ---------- */
  const fresh = k => { const s = { f: { date: today() }, on: {}, rows: [{}] }; for (const [n] of KINDS[k].fields) if (COMMON.includes(n) && kept.me[n] && !(k === 'cash' && n === 'code' && kept.me[n].length > 3)) s.f[n] = kept.me[n]; if (k === 'ctrl') s.rows[0].d = today(); return s; };
  const slips = () => { const a = kept.d[kind] ??= [fresh(kind)]; if (!a[0]) a[0] = fresh(kind); return a; };
  const slip = () => slips()[side] ??= fresh(kind);
  // ใบล่างที่ยังไม่ได้กรอกอะไรพิมพ์ออกมาเป็นฟอร์มเปล่า
  const used = s => !!s && (FORMS.filled(kind, s).length > 0 || Object.values(s.on || {}).some(Boolean) || Object.entries(s.f).some(([k, v]) => k !== 'date' && !COMMON.includes(k) && String(v ?? '').trim()));
  const drawn = () => { const a = slips(); return [a[0], used(a[1]) ? a[1] : null]; };

  /* ---------- ช่องกรอก ---------- */
  const NUM = { money: 'decimal', num: 'decimal' };
  const cell = (id, [k, t, type, w = 6, hint], v, at) => { const [d, m] = [].concat(w, w); return `<div class="fmC" style="--d:${d};--m:${m}"><label for="${id}">${esc(t)}</label><input id="${id}" ${at}="${k}" type="${type === 'date' ? 'date' : 'text'}"${NUM[type] ? ` inputmode="${NUM[type]}"` : ''}${type === 'money' ? ` data-money aria-describedby="${id}e"` : ''}${kind === 'cash' && k === 'code' ? ' maxlength="3"' : ''} autocomplete="off" value="${esc(type === 'money' && money(v) != null ? show(money(v)) : v)}">${hint ? `<small>${esc(hint)}</small>` : ''}${type === 'money' ? `<small class="bad" id="${id}e" role="alert"></small>` : ''}</div>`; };
  const field = (x, s) => cell('fm-' + x[0], x, s.f[x[0]], 'data-f');
  const rowsHtml = s => s.rows.map((r, i) => `<fieldset class="fmR" data-i="${i}"><legend>รายการที่ ${i + 1}</legend>${s.rows.length > 1 ? `<button type="button" class="btn quiet" data-del aria-label="ลบรายการที่ ${i + 1}">ลบ</button>` : ''}<div class="fmG">${KINDS[kind].cols.map(c => cell(`fm-${c[0]}-${i}`, c, r[c[0]], 'data-c')).join('')}</div></fieldset>`).join('')
    + `<button type="button" class="btn" id="fmAdd"${s.rows.length >= KINDS[kind].max ? ' disabled' : ''}>${s.rows.length >= KINDS[kind].max ? `ครบ ${KINDS[kind].max} รายการแล้ว` : 'เพิ่มรายการ'}</button>`;
  const part = (t, body) => `<details class="fmD"><summary>${t}</summary><div class="fmG">${body}</div></details>`;
  function form() {
    const K = KINDS[kind], s = slip();
    $('fmForm').innerHTML = (K.two ? `<div class="row fmSide"><div class="seg" role="group" aria-label="กระดาษหนึ่งแผ่นมีสองใบ">${['ใบบน', 'ใบล่าง'].map((t, i) => `<button type="button" data-side="${i}" aria-pressed="${side === i}">${t}</button>`).join('')}</div>${side ? '<button type="button" class="btn" id="fmCopy">คัดลอกจากใบบน</button>' : ''}</div>` : '')
      + `<div class="fmG">${K.fields.map(x => field(x, s)).join('')}</div>`
      + `<div id="fmRows">${rowsHtml(s)}</div>`
      + (K.rides ? `<div class="fmV"><h3>พาหนะที่ใช้เดินทาง</h3>${K.rides.map(([g, l]) => `<fieldset><legend>${g}</legend><div class="chips">${l.map(([k, t]) => `<label><input type="checkbox" data-on="${k}"${s.on[k] ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>${l.filter(x => x[4]).map(([k]) => `<div class="fmC fmO"${s.on[k] ? '' : ' hidden'} data-for="${k}"><label for="fm-x${k}">โปรดระบุ</label><input id="fm-x${k}" data-f="x${k}" type="text" autocomplete="off" value="${esc(s.f['x' + k])}"></div>`).join('')}</fieldset>`).join('')}</div>` : '')
      + (K.papers ? `<h3>เอกสารแนบ</h3><div class="fmG low">${K.papers.map(([k, t]) => field(['x' + k, k === 'oth' ? 'อื่น ๆ' : t + ' (ฉบับ)', k === 'oth' ? 'text' : 'num', 3], s)).join('')}</div>` : '')
      + (K.more ? part(K.moreT, K.more.map(x => field(x, s)).join('')) : '')
      + part('ชื่อใต้ช่องลายเซ็น', K.sign.map(([k, t, y]) => field([k, t, y || 'text', 3], s)).join(''));
    sums(); paint();
  }
  const rows = () => { $('fmRows').innerHTML = rowsHtml(slip()); sums(); paint(); keep(); };
  function sums() {
    const s = slip(), t = FORMS.total(kind, s), open = kind === 'ctrl' ? money(s.f.open) : null;
    $('fmSum').innerHTML = `รวม <b>${show(t)}</b> บาท${open != null ? `<span>คงเหลือ <b>${show(open - t)}</b> บาท</span>` : ''}`;
  }

  /* ---------- ตัวอย่างบนกระดาษจริง ---------- */
  let frame = 0, little = null;
  const paint = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paintNow); };
  function paintNow() {
    const c = $('fmPaper'), w = c.clientWidth; if (!base || !w || !$('formw').open) return;
    const px = Math.min(W, Math.round(w * Math.min(devicePixelRatio || 1, 3))), k = px / W;
    if (c.width !== px) { c.width = px; c.height = Math.round(H * k); little = null; }
    if (!little) { little = document.createElement('canvas'); little.width = c.width; little.height = c.height; const g = little.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(base, 0, 0, c.width, c.height); }
    FORMS.draw(c.getContext('2d'), k, little, FORMS.ops(kind, drawn()));
  }
  async function full(type) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; await face(); FORMS.draw(c.getContext('2d'), 1, base, FORMS.ops(kind, drawn()));
    const b = await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('canvas')), type, .93)); c.width = c.height = 1; return b;
  }
  const fileName = ext => { const d = FORMS.day(slips()[0].f.date); return `${KINDS[kind].name}${d ? `_${d.d}-${d.m}-${d.y}` : ''}.${ext}`; };

  async function open(k) {
    kind = k; side = 0; base = little = null; $('fmH').textContent = KINDS[k].name; $('fmWait').hidden = false; $('fmWait').textContent = 'กำลังเปิดฟอร์ม…'; $('formw').classList.remove('see', 'zoom'); $('fmPaper').width = 1;
    look(0); $('fmPaper').setAttribute('aria-label', `ตัวอย่าง${KINDS[k].name}ตามที่กรอก`); form(); ready(); $('formw').showModal(); $('fmForm').scrollTop = $('fmSee').scrollTop = 0;
    try {
      bases[k] ??= script('forms-data.js?v=d9218917').then(() => picture(FORM_DATA[k])); const [i] = await Promise.all([bases[k], face()]); if (kind !== k) return;
      base = i; $('fmWait').hidden = true; paint();
    } catch { delete bases[k]; if (kind === k) $('fmWait').textContent = 'เปิดฟอร์มไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วเปิดใหม่อีกครั้ง'; }
    ready();
  }
  const ready = () => { for (const id of ['fmPrint', 'fmPdf', 'fmPic']) $(id).disabled = !base || busy; };
  const look = n => { $('formw').classList.toggle('see', !!n); [...$('fmLook').children].forEach((b, i) => b.setAttribute('aria-pressed', i === n)); if (n) paint(); };
  // ช่องเงินที่อ่านไม่ออกต้องแก้ก่อน ไม่อย่างนั้นยอดบนใบจะขาดไปเงียบ ๆ
  function wrong() {
    const a = slips();
    for (let i = 0; i < a.length; i++) if (a[i]) {
      const bad = [['f', 'open'], ...a[i].rows.map((_, n) => [n, 'a'])].find(([n, k]) => { const v = n === 'f' ? (kind === 'ctrl' ? a[i].f[k] : '') : a[i].rows[n][k]; return String(v ?? '').trim() && money(v) == null; });
      if (bad) { if (side !== i) { side = i; form(); } look(0); const el = $(bad[0] === 'f' ? 'fm-open' : `fm-a-${bad[0]}`); check(el); el.focus(); return true; }
    }
    return false;
  }
  const check = el => { const bad = el.value.trim() && money(el.value) == null; el.toggleAttribute('aria-invalid', !!bad); if (bad) el.setAttribute('aria-invalid', 'true'); $(el.id + 'e').textContent = bad ? 'ใส่เป็นตัวเลข เช่น 1250.50' : ''; return !bad; };
  async function job(b, wait, done, fail, work) {
    if (busy || !base || wrong()) return; busy = true; ready(); keepNow(); flash(b, wait);
    try { await work(); flash(b, done); } catch (e) { flash(b, e?.code === 'declined' || e?.name === 'AbortError' ? 'ยกเลิกแล้ว' : fail); }
    busy = false; ready();
  }
  async function print() {
    const i = new Image(); i.alt = ''; i.src = URL.createObjectURL(await full('image/png')); await i.decode();
    const p = document.createElement('div'), css = document.createElement('style'); p.id = 'paper'; p.append(i);
    css.textContent = '@page{size:A4 portrait;margin:0}@media print{html,body{margin:0!important;padding:0!important;background:#fff!important;min-height:0!important;height:auto!important}body::before,body::after,html::before{display:none!important}body>*:not(#paper){display:none!important}#paper,#paper img{display:block!important;width:210mm;height:296.8mm}}@media screen{#paper{display:none}}';
    $('paper')?.remove(); document.head.append(css); document.body.append(p);
    const clean = () => { removeEventListener('afterprint', clean); css.remove(); p.remove(); URL.revokeObjectURL(i.src); };
    addEventListener('afterprint', clean); window.print();
  }

  /* ---------- การกด ---------- */
  $('formList').addEventListener('click', e => { const b = e.target.closest('.fcard'); if (b) open(b.dataset.k); });
  $('fmForm').addEventListener('submit', e => e.preventDefault());
  $('fmForm').addEventListener('input', e => {
    const el = e.target, s = slip(), { f, c, on } = el.dataset;
    if (f) { s.f[f] = el.value; if (COMMON.includes(f)) kept.me[f] = el.value; }
    if (c) s.rows[+el.closest('.fmR').dataset.i][c] = el.value;
    if (on) { s.on[on] = el.checked; const x = $('fmForm').querySelector(`[data-for="${on}"]`); if (x) { x.hidden = !el.checked; if (el.checked) x.querySelector('input').focus(); } }
    if ('money' in el.dataset && el.hasAttribute('aria-invalid')) check(el);
    sums(); paint(); keep();
  });
  $('fmForm').addEventListener('focusout', e => {
    const el = e.target; if (!('money' in (el.dataset || {})) || !check(el)) return;
    const v = money(el.value); if (v != null && el.value !== show(v)) { el.value = show(v); if (el.dataset.f) slip().f[el.dataset.f] = el.value; else slip().rows[+el.closest('.fmR').dataset.i][el.dataset.c] = el.value; keep(); }
  });
  $('fmForm').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const s = slip();
    if (b.dataset.side) { side = +b.dataset.side; form(); $('fmForm').querySelector(`[data-side="${side}"]`).focus(); }
    else if (b.id === 'fmCopy') { slips()[1] = JSON.parse(JSON.stringify(slips()[0])); form(); keep(); $('fmForm').querySelector('[data-side="1"]').focus(); }
    else if (b.id === 'fmAdd') { s.rows.push(kind === 'ctrl' ? { d: s.rows[s.rows.length - 1].d || today() } : {}); rows(); const i = s.rows.length - 1; $(`fm-t-${i}`).focus(); }
    else if ('del' in b.dataset) { const i = +b.closest('.fmR').dataset.i; s.rows.splice(i, 1); rows(); $(`fm-t-${Math.min(i, s.rows.length - 1)}`).focus(); }
  });
  $('fmLook').addEventListener('click', e => { const b = e.target.closest('button'); if (b) look([...$('fmLook').children].indexOf(b)); });
  $('fmZoom').addEventListener('click', () => { const on = $('formw').classList.toggle('zoom'); $('fmZoom').textContent = on ? 'ย่อ' : 'ขยาย'; paint(); });
  $('fmX').addEventListener('click', () => $('formw').close());
  $('formw').addEventListener('close', () => { keepNow(); $('fmZoom').textContent = 'ขยาย'; const b = $('formList').querySelector(`[data-k="${kind}"]`); kind && b?.focus({ preventScroll: true }); });
  $('fmClear').addEventListener('click', e => again(e.currentTarget, 'กดอีกครั้งเพื่อล้าง', () => { kept.d[kind] = [fresh(kind)]; side = 0; keepNow(); form(); $('fmForm').scrollTop = 0; }));
  $('fmPrint').addEventListener('click', e => job(e.currentTarget, 'กำลังเตรียม…', 'พิมพ์', 'พิมพ์ไม่สำเร็จ', print));
  $('fmPdf').addEventListener('click', e => job(e.currentTarget, 'กำลังสร้าง…', 'บันทึกแล้ว', 'บันทึกไม่สำเร็จ', async () => hand(new Blob([FORMS.pdf(new Uint8Array(await (await full('image/jpeg')).arrayBuffer()), W, H)], { type: 'application/pdf' }), fileName('pdf'))));
  $('fmPic').addEventListener('click', e => job(e.currentTarget, 'กำลังสร้าง…', 'บันทึกแล้ว', 'บันทึกไม่สำเร็จ', async () => hand(await full('image/png'), fileName('png'))));
  addEventListener('resize', () => { if ($('formw').open) paint(); }); addEventListener('pagehide', keepNow);
  return { cards, use: x => { ({ flash, again, hand } = x); } }; // ปุ่มกะพริบข้อความ กดสองครั้งยืนยัน และส่งไฟล์ ใช้ร่วมกับ app.js
})();
