/* หน้าต่างกรอกฟอร์มเบิกเงินในแท็บไฟล์ร้าน (ตำแหน่งช่องและการวาดอยู่ใน forms.js)
   สิ่งที่พิมพ์เก็บในเครื่องนี้เท่านั้น ปิดแล้วเปิดใหม่ยังอยู่จนกว่าจะกดล้าง */
const FORMPAGE = (() => {
  const $ = id => document.getElementById(id), KEPT = 'cogs-web:forms', BOOK = 'cogs-web:bills', { KINDS, FILED, COMMON, money, show, W, H } = FORMS;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  let kept = { me: {}, d: {} }, kind = null, side = 0, base = null, small = null, dir = null, cardKey = '', busy = false, flash, again, hand; const bases = {}, scripts = {};
  try { const v = JSON.parse(localStorage.getItem(KEPT) || 'null'); if (v?.me && v?.d) kept = v; } catch {}
  let saveT; const keep = () => { clearTimeout(saveT); saveT = setTimeout(keepNow, 250); }, keepNow = () => { clearTimeout(saveT); try { localStorage.setItem(KEPT, JSON.stringify(kept)); } catch {} };
  /* ---------- แฟ้ม ----------
     มีแฟ้มเดียว อ่านจากเครื่องก่อนแก้ทุกครั้ง เปิดสองแท็บพร้อมกันบิลจึงไม่ทับกัน */
  const readBook = () => { try { const a = JSON.parse(localStorage.getItem(BOOK) || '[]'); return Array.isArray(a) ? a.filter(b => b?.s?.f && FILED.includes(b.k)) : []; } catch { return []; } };
  let bills = readBook(), editing = null, home = false; // editing = บิลที่เปิดจากแฟ้ม · home = ปิดแล้วกลับไปที่แฟ้ม
  const change = work => { const a = readBook(); work(a); try { localStorage.setItem(BOOK, JSON.stringify(a)); } catch { return false; } bills = a; folder(); return true; };
  const plainSlip = s => { const { id, auto, edited, ...x } = s; return JSON.parse(JSON.stringify(x)); };
  const slipBook = () => FORMS.book(bills, { f: {}, rows: [] }), prqs = () => bills.filter(b => b.k === 'prq');
  const folder = () => { const { list, total } = slipBook(); $('foldN').textContent = [list.length ? `${list.length} ใบ รวม ${show(total)} บาท` : bills.length ? '' : 'ยังไม่มีบิล', prqs().length ? 'มี PRQ แล้ว' : ''].filter(Boolean).join(' · '); };
  // ใบคุมของแฟ้มนี้ และยอดรวมบนใบคุม
  const ctrl = () => kept.d.ctrl?.[0]?.rows ? kept.d.ctrl[0] : { f: {}, rows: [] }, sumAll = () => FORMS.book(bills, ctrl()).total;
  const lastNo = () => { const a = FORMS.book(bills, ctrl()).list.filter(b => FORMS.noKey(b.ref)); return a.length ? a[a.length - 1].ref : ''; };
  // เลขลำดับให้บิลที่เพิ่มเองในใบคุม ข้ามเลขที่แถวอื่นจองไว้แล้ว
  const newNo = rows => { let n = FORMS.nextNo(lastNo()); while (n && rows.some(r => FORMS.noKey(r.ref) === n)) n = FORMS.nextNo(n); return n; };
  const script = src => scripts[src] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; s.remove(); no(new Error('load')); }; document.head.append(s); });
  const picture = async pair => { const i = new Image(); i.src = URL.createObjectURL(new Blob([await FORMS.unlock(dir, pair)], { type: 'image/webp' })); await i.decode(); return i; };
  const face = () => { if (!$('fmFont')) document.head.insertAdjacentHTML('beforeend', '<link id="fmFont" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sarabun:wght@500&display=swap">'); const l = $('fmFont'); return (l.sheet ? Promise.resolve() : new Promise(ok => { l.onload = l.onerror = ok; setTimeout(ok, 4000); })).then(() => document.fonts.load('500 40px Sarabun', 'กA1')).catch(() => {}); };

  /* ---------- การ์ดในแท็บไฟล์ร้าน ---------- */
  function cards(root, words, on) {
    if (root !== dir) { dir = root; small = null; for (const k in bases) delete bases[k]; }
    const list = Object.entries(KINDS).filter(([, k]) => words.every(w => `${k.name} ฟอร์ม กรอก เบิกเงิน แฟ้ม บิล`.toLowerCase().includes(w)));
    $('forms').hidden = !on || !list.length; if ($('forms').hidden) return false; $('fold').hidden = !list.some(([k]) => k === 'ctrl'); folder();
    const key = list.map(([k]) => k).join() + dir; if (cardKey === key) return true; cardKey = key;
    $('formList').innerHTML = list.map(([k, v]) => `<li><button type="button" class="fcard" data-k="${k}"><span class="ph" data-k="ฟอร์ม"></span><b>${esc(v.name)}</b><small>กรอกในเว็บ</small></button></li>`).join('');
    small ??= script('forms-cover.js?v=d5bf4089').then(async () => Object.fromEntries(await Promise.all(Object.keys(KINDS).map(async k => [k, (await picture(FORM_COVER[k])).src])))).catch(() => { small = null; cardKey = ''; return {}; });
    small.then(src => { for (const b of $('formList').querySelectorAll('.fcard')) if (src[b.dataset.k] && !b.querySelector('img')) { const i = new Image(); i.alt = ''; i.src = src[b.dataset.k]; b.querySelector('.ph').append(i); } });
    return true;
  }

  /* ---------- ข้อมูลที่กรอก ---------- */
  // เติมสาขา หน่วยงาน ชื่อผู้เบิก ที่เคยพิมพ์ไว้ลงช่องที่ยังว่าง (ช่องรหัสของใบเบิกเงินสดย่อยมีแค่ 3 หลัก)
  const numbered = k => FILED.includes(k) && k !== 'prq';
  const recall = (k, s) => { for (const [n] of KINDS[k].fields) if (COMMON.includes(n) && !s.f[n] && kept.me[n] && !(k === 'cash' && n === 'code' && kept.me[n].length > 3)) s.f[n] = kept.me[n]; };
  const fresh = (k, after) => { const s = { f: { date: today() }, on: {}, rows: [{}] }; recall(k, s); if (k === 'ctrl') s.rows = []; if (numbered(k)) s.auto = s.f.no = FORMS.nextNo(after || lastNo()); return s; };
  const slips = () => { if (editing) return editing; const a = kept.d[kind] ??= [fresh(kind)]; if (!a[0]) a[0] = fresh(kind); return a; };
  const slip = () => slips()[side] ??= fresh(kind, slips()[0].f.no);
  // ใบล่างที่ยังไม่ได้กรอกอะไรพิมพ์ออกมาเป็นฟอร์มเปล่า
  const used = (s, k = kind) => !!s && (FORMS.filled(k, s).length > 0 || Object.values(s.on || {}).some(Boolean) || Object.entries(s.f).some(([n, v]) => n !== 'date' && !COMMON.includes(n) && String(v ?? '').trim() && !(n === 'no' && v === s.auto)));
  // แต่ละแผ่นคือรายการใบบนแผ่นนั้น ใบคุมมีได้หลายแผ่นตามจำนวนบิล
  const sheets = () => { const a = slips(); return kind === 'ctrl' ? FORMS.book(bills, a[0]).pages.map(p => [p]) : [[a[0], used(a[1]) ? a[1] : null]]; };
  // ใบล่างที่คัดลอกมาทั้งใบเป็นสำเนา ไม่นับเป็นบิลใหม่
  const twin = a => a[1] && JSON.stringify([a[0].f, a[0].on, a[0].rows]) === JSON.stringify([a[1].f, a[1].on, a[1].rows]);
  // ใบที่ยังรอกดบันทึก คือใบใหม่ที่มีรายการ และใบในแฟ้มที่แก้ค้างไว้
  const todo = () => { const a = slips(); return a.filter((s, i) => s && (s.id ? s.edited : FORMS.filled(kind, s).length && !(i && twin(a)))); };
  const touch = () => { const s = slip(); if (s.id) s.edited = true; };
  // เปิดฟอร์มใหม่: ใบที่บันทึกครบแล้วอยู่ในแฟ้ม ฟอร์มจึงเริ่มใบถัดไป ใบที่แก้ค้างไว้ยังอยู่ให้บันทึกต่อ
  function resume() {
    const a = slips(); a.forEach((s, i) => { if (!s?.id) return; const b = bills.find(b => b.id === s.id); if (b) { if (!s.edited) a[i] = { ...plainSlip(b.s), id: b.id }; } else a[i] = s.edited ? plainSlip(s) : i ? null : fresh(kind); });
    if (a.some(s => s?.id) && !todo().length) kept.d[kind] = [fresh(kind)];
  }

  // PRQ ที่คู่กับใบคุม: เติมงวด ยอดรวม สาขา ผู้รับเงิน และผู้ขอเช็คให้ ช่องที่พิมพ์แก้เองแล้วไม่ถูกเปลี่ยน (s.pair จำค่าที่เติมไว้)
  function pair(s) {
    const sum = sumAll(), was = s.pair, c = ctrl(), P = kept.pay || {}; if (!sum || (!was && (used(s) || prqs().length))) return;
    const d = used(c, 'ctrl') && c.f.date || today(), now = { a: show(sum), t: `ชำระค่าเงินสดย่อย งวดวันที่ ${FORMS.dmy(d)}`, br: P.br || c.f.branch || kept.me.branch || '', date: d, s1d: d, pay: P.pay || '', s1: P.s1 || kept.me.name || '' }, r = s.rows[0] ??= {};
    for (const k in now) { const o = ['a', 't', 'br'].includes(k) ? r : s.f; if (!was || (o[k] ?? '') === was[k]) o[k] = now[k]; } s.pair = now;
  }
  const differs = s => !!s.pair && sumAll() > 0 && money(s.rows[0]?.a) !== sumAll();

  /* ---------- ช่องกรอก ---------- */
  const NUM = { money: 'decimal', num: 'decimal' };
  const cell = (id, [k, t, type, w = 6, hint], v, at) => { const [d, m] = [].concat(w, w); return `<div class="fmC" style="--d:${d};--m:${m}"><label for="${id}">${esc(t)}</label><input id="${id}" ${at}="${k}" type="${type === 'date' ? 'date' : 'text'}"${NUM[type] ? ` inputmode="${NUM[type]}"` : ''}${type === 'money' ? ` data-money aria-describedby="${id}e"` : ''}${kind === 'cash' && k === 'code' ? ' maxlength="3"' : ''} autocomplete="off" value="${esc(type === 'money' && money(v) != null ? show(money(v)) : v)}">${hint ? `<small>${esc(hint)}</small>` : ''}${type === 'money' ? `<small class="bad" id="${id}e" role="alert"></small>` : ''}</div>`; };
  const field = (x, s) => cell('fm-' + x[0], x, s.f[x[0]], 'data-f');
  const rowsHtml = s => s.rows.map((r, i) => `<fieldset class="fmR" data-i="${i}"><legend>${kind === 'ctrl' ? 'บิลที่เพิ่มเอง' : 'รายการที่'} ${i + 1}</legend>${s.rows.length > 1 || kind === 'ctrl' ? `<button type="button" class="btn quiet" data-del aria-label="ลบ${kind === 'ctrl' ? 'บิลที่เพิ่มเอง' : 'รายการที่'} ${i + 1}">ลบ</button>` : ''}<div class="fmG">${KINDS[kind].cols.map(c => cell(`fm-${c[0]}-${i}`, c, r[c[0]], 'data-c')).join('')}</div></fieldset>`).join('')
    + `<button type="button" class="btn" id="fmAdd"${kind !== 'ctrl' && s.rows.length >= KINDS[kind].max ? ' disabled' : ''}>${kind === 'ctrl' ? 'เพิ่มบิลที่ไม่ได้ทำในเว็บ' : s.rows.length >= KINDS[kind].max ? `ครบ ${KINDS[kind].max} รายการแล้ว` : 'เพิ่มรายการ'}</button>`;
  const billsHtml = () => { const { list } = slipBook(); return `<div id="fmPrq"></div><div class="fmBH"><h3>บิลในแฟ้ม${list.length ? ` ${list.length} ใบ` : ''}</h3>${bills.length ? '<button type="button" class="btn quiet" id="fmEmpty">ล้างแฟ้ม</button>' : ''}</div>` + (list.length
    ? `<ul class="fmB">${list.map(b => `<li><button type="button" data-bill="${esc(b.id)}"><b>${esc(b.ref || 'ไม่มีเลขที่')}</b><span>${esc(b.t || KINDS[b.k].name)}<small>${esc([FORMS.day(b.d)?.long, KINDS[b.k].name].filter(Boolean).join(' · '))}</small></span><i>${esc(b.a)}</i></button></li>`).join('')}</ul>`
    : '<p class="fmNo">กรอกใบเบิกเงินสดย่อยหรือใบเบิกค่าพาหนะ แล้วกด “บันทึก” บิลจะเข้าแฟ้ม เรียงตามเลขที่ และรวมยอดที่นี่</p>'); };
  const prqHtml = () => { const a = prqs(); return !a.length && !sumAll() ? '' : `<div class="fmBH"><h3>ใบขอให้จ่ายเช็ค PRQ</h3>${a.length ? '' : '<button type="button" class="btn" id="fmMake">ทำ PRQ</button>'}</div>` + (a.length ? `<ul class="fmB">${a.map(b => { const x = FORMS.bill(b); return `<li><button type="button" data-bill="${esc(b.id)}"><b>${esc(x.ref || 'PRQ')}</b><span>${esc(x.t || KINDS.prq.name)}<small>${esc([FORMS.day(x.d)?.long, b.s.f.pay].filter(Boolean).join(' · '))}</small>${differs(b.s) ? '<small class="un">ยอดไม่ตรงกับใบคุม</small>' : ''}</span><i>${esc(x.a)}</i></button></li>`; }).join('')}</ul>` : ''); };
  const diffHtml = s => differs(s) ? `<p>ยอดไม่ตรงกับใบคุม ${show(sumAll())} บาท</p><button type="button" class="btn" id="fmUse">ใช้ยอดใบคุม</button>` : '';
  const put = (id, html) => { const el = $(id); if (el && el._h !== html) el.innerHTML = el._h = html; };
  const part = (t, body) => `<details class="fmD"><summary>${t}</summary><div class="fmG">${body}</div></details>`;
  function form() {
    const K = KINDS[kind], s = slip(); if (kind === 'ctrl') s.rows = s.rows.filter(r => FORMS.filled('ctrl', { rows: [r] }).length);
    $('fmForm').innerHTML = (kind === 'prq' ? '<div id="fmDiff"></div>' : '') + (K.two && !editing ? `<div class="row fmSide"><div class="seg" role="group" aria-label="กระดาษหนึ่งแผ่นมีสองใบ">${['ใบบน', 'ใบล่าง'].map((t, i) => `<button type="button" data-side="${i}" aria-pressed="${side === i}">${t}</button>`).join('')}</div>${side ? '<button type="button" class="btn" id="fmCopy">คัดลอกจากใบบน</button>' : ''}</div>` : '')
      + `<div class="fmG">${K.fields.map(x => field(x, s)).join('')}</div>`
      + (kind === 'ctrl' ? billsHtml() : '') + `<div id="fmRows">${rowsHtml(s)}</div>`
      + (K.rides ? `<div class="fmV"><h3>พาหนะที่ใช้เดินทาง</h3>${K.rides.map(([g, l]) => `<fieldset><legend>${g}</legend><div class="chips">${l.map(([k, t]) => `<label><input type="checkbox" data-on="${k}"${s.on[k] ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>${l.filter(x => x[4]).map(([k]) => `<div class="fmC fmO"${s.on[k] ? '' : ' hidden'} data-for="${k}"><label for="fm-x${k}">โปรดระบุ</label><input id="fm-x${k}" data-f="x${k}" type="text" autocomplete="off" value="${esc(s.f['x' + k])}"></div>`).join('')}</fieldset>`).join('')}</div>` : '')
      + (K.papers ? `<h3>เอกสารแนบ</h3><div class="fmG low">${K.papers.map(([k, t]) => field(['x' + k, k === 'oth' ? 'อื่น ๆ' : t + ' (ฉบับ)', k === 'oth' ? 'text' : 'num', 3], s)).join('')}</div>` : '')
      + (K.more ? part(K.moreT, K.more.map(x => field(x, s)).join('')) : '')
      + part('ชื่อใต้ช่องลายเซ็น', K.sign.map(([k, t, y]) => field([k, t, y || 'text', 3], s)).join(''))
      + (editing ? '' : '<button type="button" class="btn quiet" id="fmClear">ล้างฟอร์ม</button>');
    sums(); paint();
  }
  const rows = () => { touch(); $('fmRows').innerHTML = rowsHtml(slip()); sums(); paint(); keep(); };
  function sums() {
    const s = slip(), t = kind === 'ctrl' ? FORMS.book(bills, s).total : FORMS.total(kind, s), open = kind === 'ctrl' ? money(s.f.open) : null, mine = FILED.includes(kind), list = mine ? todo() : [];
    $('fmSum').innerHTML = `รวม <b>${show(t)}</b> บาท${open != null ? `<span>คงเหลือ <b>${show(open - t)}</b> บาท</span>` : ''}${list.includes(s) ? '<span class="un">ยังไม่ได้บันทึก</span>' : s.id ? '<span class="in">อยู่ในแฟ้มแล้ว</span>' : ''}`;
    put('fmPrq', kind === 'ctrl' ? prqHtml() : ''); put('fmDiff', kind === 'prq' ? diffHtml(s) : '');
    const b = $('fmKeep'); if (b.dataset.o) { clearTimeout(b._s); clearTimeout(b._t); delete b.dataset.sure; b.textContent = b.dataset.o; }
    b.hidden = !mine; $('fmPrint').classList.toggle('main', !mine); $('fmDel').hidden = !editing; $('fmNew').hidden = !mine || !!editing || !!list.length || !slips().some(x => x?.id);
  }
  const say = t => { $('fmSum').textContent = t; };
  // บิลเข้าแฟ้มเมื่อกดบันทึกเท่านั้น แก้แล้วยังไม่กด แฟ้มและใบคุมยังเป็นของเดิม
  function store() {
    if (wrong()) return; const b = $('fmKeep'), a = slips(), list = todo(), has = s => FORMS.filled(kind, s).length, go = (s, id, t) => { const i = a.indexOf(s); if (side !== i) { side = i; form(); } look(0); say(t); const el = $(id) || $('fmAdd'); el.scrollIntoView({ block: 'center' }); el.focus(); };
    if (!list.length && a.some(s => s?.id)) return flash(b, 'บันทึกแล้ว');
    const bare = list.length ? list.find(s => !has(s)) : slip(); if (bare) return go(bare, 'fm-t-0', 'ใส่รายการก่อนบันทึก');
    const none = numbered(kind) && list.find(s => !FORMS.noKey(s.f.no)); if (none) return go(none, 'fm-no', 'ใส่เลขที่ก่อนบันทึก');
    const same = (x, y) => FORMS.noKey(x).toLowerCase() === FORMS.noKey(y).toLowerCase();
    if (a[1] && has(a[0]) && has(a[1]) && !twin(a) && same(a[0].f.no, a[1].f.no)) return go(a[1], 'fm-no', 'ใบล่างใช้เลขที่ซ้ำกับใบบน');
    // เปิดจากแฟ้มแล้วเปลี่ยนเลขที่ คือแก้ใบเดิม ส่วนในฟอร์มถ้าเปลี่ยนเลขที่ คือทำใบใหม่ ใบเดิมจึงไม่ถูกทับ
    const own = (s, x) => x.find(y => s.id && y.id === s.id && (editing || kind === 'prq' || same(y.s.f.no, s.f.no))), other = (s, x) => x.find(y => FORMS.noKey(s.f.no) && y.k === kind && y !== own(s, x) && same(y.s.f.no, s.f.no)), hit = list.find(s => other(s, readBook()));
    const save = () => {
      const ids = new Map(); let more = '';
      if (!change(x => { for (const s of list) {
        const mine = own(s, x), o = other(s, x), was = !mine && x.find(y => y.id === s.id), to = mine || o || { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), k: kind };
        if (mine && o) x.splice(x.indexOf(o), 1); if (!mine && !o) x.push(to); to.s = plainSlip(s); ids.set(s, to.id); if (was) more = `บันทึกเป็นใบใหม่เลขที่ ${FORMS.noKey(s.f.no)} ใบเลขที่ ${FORMS.noKey(was.s.f.no)} ยังอยู่ในแฟ้ม`;
      } })) return flash(b, 'บันทึกไม่สำเร็จ');
      for (const [s, id] of ids) { s.id = id; delete s.edited; if (s.pair) kept.pay = { pay: s.f.pay, br: s.rows[0]?.br, s1: s.f.s1 }; } navigator.storage?.persist?.().catch(() => {}); keepNow(); sums(); if (more) say(more); flash(b, 'บันทึกแล้ว');
    };
    if (!hit) return save(); if (!b.dataset.sure) say(`มีเลขที่ ${FORMS.noKey(hit.f.no)} ในแฟ้มแล้ว`); again(b, 'กดอีกครั้งเพื่อแทน', save);
  }

  /* ---------- ตัวอย่างบนกระดาษจริง ---------- */
  let frame = 0, little = null;
  // บางเบราว์เซอร์ย่อภาพใหญ่รวดเดียวแล้วเส้นตารางหาย จึงย่อลงทีละครึ่งให้เส้นอยู่ครบทุกเส้น
  function shrink(w, h) {
    let from = base, n = Math.floor(Math.log2(W / w) + .4);
    for (; n >= 0; n--) { const c = n ? document.createElement('canvas') : little; if (n) { c.width = w * 2 ** n; c.height = h * 2 ** n; } const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, c.width, c.height); if (from !== base) from.width = 0; from = c; }
  }
  const paint = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paintNow); };
  function paintNow() {
    const first = $('fmPaper'), w = first.clientWidth; if (!base || !w || !$('formw').open) return;
    const px = Math.min(W, Math.round(w * Math.min(devicePixelRatio || 1, 3))), k = px / W;
    if (little?.width !== px) { little = document.createElement('canvas'); little.width = px; little.height = Math.round(H * k); shrink(px, little.height); }
    const list = sheets(), box = $('fmSee'); while (box.children.length > list.length) box.lastElementChild.remove();
    list.forEach((s, i) => {
      const c = box.children[i] || box.appendChild(Object.assign(document.createElement('canvas'), { className: 'fmPage' })); if (c !== first) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', `แผ่นที่ ${i + 1}`); }
      if (c.width !== px) { c.width = px; c.height = little.height; } FORMS.draw(c.getContext('2d'), k, little, FORMS.ops(kind, s));
    });
  }
  async function full(type) {
    const out = [], c = document.createElement('canvas'); c.width = W; c.height = H; await face();
    for (const s of sheets()) { FORMS.draw(c.getContext('2d'), 1, base, FORMS.ops(kind, s)); out.push(await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('canvas')), type, .93))); }
    c.width = c.height = 1; return out;
  }
  const fileName = (ext, page = '') => { const d = FORMS.day(slips()[0].f.date); return `${KINDS[kind].name}${d ? `_${d.d}-${d.m}-${d.y}` : ''}${page}.${ext}`; };

  async function open(k, b, back) {
    if ($('formw').open) keepNow(); editing = b ? [{ ...plainSlip(b.s), id: b.id }] : null; bills = readBook(); kind = k; side = 0; clearTimeout($('fmX')._s); delete $('fmX').dataset.sure; home = !!(b || back); $('fmX').textContent = home ? 'กลับ' : 'ปิด'; base = little = null; $('fmH').textContent = KINDS[k].name; $('fmWait').hidden = false; $('fmWait').textContent = 'กำลังเปิดฟอร์ม…'; $('formw').classList.remove('see', 'zoom'); $('fmPaper').width = 1;
    // ใบที่ยังไม่ได้เริ่มกรอก ใช้วันนี้และเลขที่ถัดจากในแฟ้มเสมอ
    if (!editing && FILED.includes(k)) resume();
    if (!editing) slips().forEach((s, i, a) => { if (!s || s.id) return; if (numbered(k) && (s.f.no || '') === (s.auto || '')) s.auto = s.f.no = FORMS.nextNo(i ? a[0].f.no : lastNo()); if (!used(s) && !FORMS.filled(k, s).length) s.f.date = today(); recall(k, s); if (k === 'prq') pair(s); });
    look(0); $('fmPaper').setAttribute('aria-label', `ตัวอย่าง${KINDS[k].name}ตามที่กรอก`); form(); ready(); if (!$('formw').open) $('formw').showModal(); $('fmForm').scrollTop = $('fmSee').scrollTop = 0;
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
    const pics = (await full('image/png')).map(b => Object.assign(new Image(), { alt: '', src: URL.createObjectURL(b) })); await Promise.all(pics.map(i => i.decode()));
    const p = document.createElement('div'), css = document.createElement('style'); p.id = 'paper'; p.append(...pics);
    css.textContent = '@page{size:A4 portrait;margin:0}@media print{html,body{margin:0!important;padding:0!important;background:#fff!important;min-height:0!important;height:auto!important}body::before,body::after,html::before{display:none!important}body>*:not(#paper){display:none!important}#paper,#paper img{display:block!important;width:210mm}#paper img{height:296.8mm}#paper img+img{break-before:page;page-break-before:always}}@media screen{#paper{display:none}}';
    $('paper')?.remove(); document.head.append(css); document.body.append(p);
    const clean = () => { removeEventListener('afterprint', clean); css.remove(); p.remove(); for (const i of pics) URL.revokeObjectURL(i.src); };
    addEventListener('afterprint', clean); window.print();
  }

  /* ---------- การกด ---------- */
  $('formList').addEventListener('click', e => { const b = e.target.closest('.fcard'); if (b) open(b.dataset.k); });
  $('fmForm').addEventListener('submit', e => e.preventDefault());
  $('fmForm').addEventListener('input', e => {
    const el = e.target, s = slip(), { f, c, on } = el.dataset; touch();
    if (f) { s.f[f] = el.value; if (COMMON.includes(f) && !editing) kept.me[f] = el.value; }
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
    else if (b.dataset.bill) { const x = readBook().find(y => y.id === b.dataset.bill); if (x) open(x.k, x); else form(); }
    else if (b.id === 'fmMake') open('prq', null, true);
    else if (b.id === 'fmUse') { (s.rows[0] ??= {}).a = s.pair.a = show(sumAll()); touch(); form(); keep(); $('fm-a-0').focus(); }
    else if (b.id === 'fmEmpty') again(b, `กดอีกครั้งเพื่อลบทั้ง ${bills.length} ใบ`, () => { change(x => x.splice(0)); form(); });
    else if (b.id === 'fmClear') again(b, 'กดอีกครั้งเพื่อล้าง', clear);
    else if (b.id === 'fmCopy') { slips()[1] = plainSlip(slips()[0]); form(); keep(); $('fmForm').querySelector('[data-side="1"]').focus(); }
    else if (b.id === 'fmAdd') { s.rows.push(kind === 'ctrl' ? { d: s.rows[s.rows.length - 1]?.d || today(), ref: newNo(s.rows) } : {}); rows(); const i = s.rows.length - 1; $(`fm-${kind === 'ctrl' ? 'd' : 't'}-${i}`).focus(); }
    else if ('del' in b.dataset) { const i = +b.closest('.fmR').dataset.i; s.rows.splice(i, 1); rows(); ($(`fm-t-${Math.min(i, s.rows.length - 1)}`) || $('fmAdd')).focus(); }
  });
  $('fmLook').addEventListener('click', e => { const b = e.target.closest('button'); if (b) look([...$('fmLook').children].indexOf(b)); });
  $('fmZoom').addEventListener('click', () => { const on = $('formw').classList.toggle('zoom'); $('fmZoom').textContent = on ? 'ย่อ' : 'ขยาย'; paint(); });
  // ปิดบิลที่เปิดจากแฟ้มแล้วกลับไปที่ใบคุม ถ้าแก้แล้วยังไม่บันทึกให้ยืนยันก่อนทิ้ง
  const leave = () => { if (!home) return $('formw').close(); const { id, edited } = slips()[0], back = () => { open('ctrl'); ($('fmForm').querySelector(`[data-bill="${id}"]`) || $('fmMake'))?.focus(); }; if (editing && edited) again($('fmX'), 'ทิ้งที่แก้?', back); else back(); };
  $('fmX').addEventListener('click', leave); $('formw').addEventListener('cancel', e => { if (e.target === $('formw')) { e.preventDefault(); leave(); } });
  const clear = () => { kept.d[kind] = [fresh(kind)]; side = 0; keepNow(); form(); $('fmForm').scrollTop = 0; };
  $('fmKeep').addEventListener('click', store);
  $('fmNew').addEventListener('click', () => { clear(); $('fm-t-0').focus(); });
  $('fmDel').addEventListener('click', e => again(e.currentTarget, 'กดอีกครั้งเพื่อลบ', () => { const { id } = editing[0]; change(x => { const i = x.findIndex(b => b.id === id); if (i >= 0) x.splice(i, 1); }); open('ctrl'); }));
  $('fold').addEventListener('click', () => open('ctrl'));
  addEventListener('storage', e => {
    if (e.key !== BOOK) return; bills = readBook(); folder(); if (!$('formw').open) return; if (kind === 'ctrl') return form();
    for (const s of slips()) if (s?.id && !bills.some(b => b.id === s.id)) { delete s.id; delete s.edited; } sums();
  });
  addEventListener('beforeunload', e => { if ($('formw').open && editing?.[0].edited) e.preventDefault(); });
  $('formw').addEventListener('close', () => { keepNow(); $('fmZoom').textContent = 'ขยาย'; editing = null; home = false; folder(); $('formList').querySelector(`[data-k="${kind}"]`)?.focus({ preventScroll: true }); });
  $('fmPrint').addEventListener('click', e => job(e.currentTarget, 'กำลังเตรียม…', 'พิมพ์', 'พิมพ์ไม่สำเร็จ', print));
  $('fmPdf').addEventListener('click', e => job(e.currentTarget, 'กำลังสร้าง…', 'บันทึกแล้ว', 'บันทึกไม่สำเร็จ', async () => hand([new Blob([FORMS.pdf(await Promise.all((await full('image/jpeg')).map(async b => new Uint8Array(await b.arrayBuffer()))), W, H)], { type: 'application/pdf' }), fileName('pdf')])));
  $('fmPic').addEventListener('click', e => job(e.currentTarget, 'กำลังสร้าง…', 'บันทึกแล้ว', 'บันทึกไม่สำเร็จ', async () => { const a = await full('image/png'); return hand(...a.map((b, i) => [b, fileName('png', a.length > 1 ? `_แผ่น${i + 1}` : '')])); }));
  addEventListener('resize', () => { if ($('formw').open) paint(); }); addEventListener('pagehide', keepNow);
  return { cards, use: x => { ({ flash, again, hand } = x); } }; // ปุ่มกะพริบข้อความ กดสองครั้งยืนยัน และส่งไฟล์ ใช้ร่วมกับ app.js
})();
