/* ส่วนที่ CSS ทำเองไม่ได้ของกระจก: ขอบเจียของแผ่นหน้าแรก แผ่นที่ไหลตามปุ่มที่เลือก และจังหวะกดปุ่ม
   ถ้าไฟล์นี้ไม่ทำงาน หน้าเว็บยังใช้ได้ครบ */
{
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  // ขอบเจียที่หักภาพข้างหลัง ใช้เฉพาะแผ่นในหน้าแรกซึ่งไม่ต้องเลื่อน แผ่นอื่นใช้ขอบสว่างนิ่ง ๆ จาก CSS เพราะทำให้การเลื่อนหน้าช้าลงครึ่งหนึ่ง
  if (fine) document.querySelectorAll('.card').forEach(e => { const b = document.createElement('span'); b.className = 'lens'; b.setAttribute('aria-hidden', 'true'); b.append(document.createElement('i')); e.append(b); });

  // แผ่นไหล: อ่านปุ่มที่เลือกจาก aria แล้วเลื่อนไปอยู่ใต้ปุ่มนั้น
  // ขอบหน้าไปก่อน ขอบหลังตามมา แผ่นจึงยืดแล้วหดเหมือนหยดน้ำ (เฉพาะตอนกดเลือก ไม่ใช่ตอนย่อขยายจอ)
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  // คำนวณท่าไหลไว้ล่วงหน้าแล้วเล่นด้วย transform อย่างเดียว การ์ดจอเล่นต่อเองได้แม้หน้าเว็บกำลังวาดตารางอยู่
  const bez = (x1, y1, x2, y2) => t => { let a = 0, b = 1, u = t; const at = (p, q) => 3 * u * (1 - u) ** 2 * p + 3 * u * u * (1 - u) * q + u ** 3; for (let i = 0; i < 20; i++) { u = (a + b) / 2; if (at(x1, x2) < t) a = u; else b = u; } return at(y1, y2); };
  const RUN = 340, N = 24, lead = bez(.2, .8, .3, 1), tail = bez(.3, 1.42, .5, 1), ease = bez(0, 0, .58, 1), SQUASH = [1, .74, 1.1, .96, 1];
  const POSE = Array.from({ length: N + 1 }, (_, i) => { const ms = i / N * RUN, e = i === N ? 4 : ease(i / N) * 4, k = Math.min(3, Math.floor(e)); return i === N ? [1, 1, 1] : [ms < 150 ? lead(ms / 150) : 1, ms < 320 ? tail(ms / 320) : 1, SQUASH[k] + (SQUASH[k + 1] - SQUASH[k]) * (e - k)]; });
  const flow = (box, l, w, l1, w1) => {
    const right = l1 + w1 / 2 > l + w / 2, r = l + w, dl = l1 - l, dr = l1 + w1 - r;
    box._a?.cancel();
    box._a = box.animate(POSE.map(([a, b, y]) => { const L = l + dl * (right ? b : a), R = r + dr * (right ? a : b); return { transform: `translateX(${(L + R) / 2 - l1 - w1 / 2}px) scale(${(R - L) / w1},${y})` }; }), { duration: RUN, pseudoElement: '::before' });
  };
  const slide = (box, picked) => {
    const on = box.querySelector('[aria-pressed=true],[aria-current=page]'); if (!on || !on.offsetWidth) return;
    const l = on.offsetLeft, r = box.clientWidth - l - on.offsetWidth, was = box._l, w = on.offsetWidth, key = [l, r, on.offsetTop, on.offsetHeight].join(); if (box._key === key) return;
    const go = picked && was != null && was !== l && !still.matches;
    let from = [was, box._w]; // กดรัว: เริ่มจากตำแหน่งที่แผ่นอยู่จริงตอนนั้น
    if (go && box._a?.playState === 'running') { const m = new DOMMatrix(getComputedStyle(box, '::before').transform), fw = box._w * m.a; from = [was + box._w / 2 + m.e - fw / 2, fw]; }
    box.style.setProperty('--l', l + 'px'); box.style.setProperty('--e', r + 'px'); box.style.setProperty('--y', on.offsetTop + 'px'); box.style.setProperty('--h', on.offsetHeight + 'px');
    box._l = l; box._w = w; box._key = key;
    if (go) flow(box, ...from, l, w);
  };
  const boxes = new ResizeObserver(es => new Set(es.map(e => e.target.closest('.seg,.tabs')).filter(Boolean)).forEach(b => slide(b)));
  const picks = new MutationObserver(ms => new Set(ms.map(m => m.target.closest('.seg,.tabs')).filter(Boolean)).forEach(b => slide(b, true)));
  const fills = new MutationObserver(ms => new Set(ms.map(m => m.target)).forEach(b => { [...b.children].forEach(c => boxes.observe(c)); slide(b); })); // แถบที่สร้างปุ่มใหม่ทีหลัง (หมวดไฟล์)
  document.querySelectorAll('.seg,.tabs').forEach(b => { b.classList.add('slides'); boxes.observe(b); [...b.children].forEach(c => boxes.observe(c)); fills.observe(b, { childList: true }); picks.observe(b, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current'] }); });

  /* ---------- กดปุ่ม: ยุบตามนิ้ว แสงกระจายจากจุดที่แตะ แล้วเด้งคืน ---------- */
  const PRESS = '.btn,.drop,.seg button,.p3 button,.tabs a,.inputs button,summary';
  const ok = e => e && !e.disabled && e;
  // ปุ่มใหญ่ยุบน้อยกว่าปุ่มเล็ก ระยะที่ขอบขยับจึงใกล้เคียงกันทุกปุ่ม
  const give = el => { const w = el.offsetWidth, h = el.offsetHeight; return [Math.min(.09, 9.5 / w), Math.min(.17, 8 / h)]; };
  const pop = (el, k = 1, delay = 0) => {
    if (still.matches || !el?.isConnected) return;
    const [x, y] = give(el).map(v => v * k), at = (a, b) => `${1 + x * a} ${1 + y * b}`;
    el.animate({ scale: [at(1, -1), at(-.85, .95), at(.48, -.48), at(-.2, .2), '1 1'], offset: [0, .24, .5, .76, 1], easing: 'cubic-bezier(.25,.6,.45,1)' }, { duration: 380, delay, fill: 'backwards' });
  };
  const drip = (el, x, y) => {
    if (still.matches || el.matches('.inputs button')) return;
    const b = el.getBoundingClientRect(), d = document.createElement('span'), size = 2 * Math.hypot(Math.max(x - b.left, b.right - x), Math.max(y - b.top, b.bottom - y));
    d.className = 'drip'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = `left:${x - b.left}px;top:${y - b.top}px;width:${size}px;height:${size}px`;
    el.append(d); d.addEventListener('animationend', () => d.remove()); setTimeout(() => d.remove(), 900);
  };
  // จอสัมผัสไม่มีการชี้: แตะการ์ดแล้วลอยขึ้น แตะซ้ำหรือแตะที่อื่นแล้วลง เลื่อนหน้าจอไม่นับ
  const CARD = '.ln,.it'; let lifted = null, down = null;
  addEventListener('pointerdown', e => { const c = e.pointerType !== 'mouse' && e.isPrimary && e.target.closest?.(CARD); down = c ? { c, x: e.clientX, y: e.clientY, top: scrollY } : null; }, { passive: true });
  addEventListener('pointercancel', () => { down = null; });
  addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    const d = down, was = lifted; down = lifted = null;
    const tap = d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10 && Math.abs(scrollY - d.top) < 4;
    if (d && !tap) { lifted = was; return; }
    was?.classList.remove('lift'); if (!tap || d.c === was) return;
    // แตะแล้วช่องที่กำลังพิมพ์ปิดลง การ์ดอาจถูกสร้างใหม่ จึงหาใบเดิมจากลำดับ
    const box = d.c.closest('[id]'), n = [...box.querySelectorAll(CARD)].indexOf(d.c);
    setTimeout(() => { if (lifted) return; lifted = box.querySelectorAll(CARD)[n] || null; lifted?.classList.add('lift'); }, 40);
  });
  let held = null, since = 0;
  const release = spring => {
    const el = held; held = null; if (!el) return;
    // แตะเร็วก็ยังเห็นจังหวะยุบก่อนเด้ง
    // สั่งเด้งทันทีที่ปล่อยนิ้ว ไม่รองานที่ปุ่มนั้นสั่งให้ทำ
    const wait = Math.max(0, 45 - (performance.now() - since)); if (spring) pop(el, 1, wait);
    if (spring && !still.matches) el.classList.remove('press'); else setTimeout(() => el.classList.remove('press'), wait);
  };
  addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary) return;
    const el = ok(e.target.closest?.(PRESS)); if (!el) return;
    const [x, y] = give(el); el.style.setProperty('--sx', 1 + x); el.style.setProperty('--sy', 1 - y);
    held = el; since = performance.now(); el.classList.add('press'); drip(el, e.clientX, e.clientY);
  }, { passive: true });
  addEventListener('pointerup', () => release(true)); addEventListener('pointercancel', () => release(false)); addEventListener('blur', () => release(false));
  addEventListener('click', e => {
    const el = e.target.closest?.(PRESS);
    if (el && e.detail === 0 && e.isTrusted) { const b = el.getBoundingClientRect(); drip(el, b.left + b.width / 2, b.top + b.height / 2); pop(el); } // กดด้วยคีย์บอร์ด
    // หัวตารางถูกสร้างใหม่หลังเรียงลำดับ จึงเด้งที่ปุ่มตัวใหม่
    const k = e.target.closest?.('#list th [data-k]')?.dataset.k || (e.target.isConnected ? '' : e.target.dataset?.k); if (k) pop(document.querySelector(`#list th [data-k="${CSS.escape(k)}"]`), .6);
  });
  // สวิตช์ในตารางกลุ่ม: ตารางถูกสร้างใหม่ทันทีที่กด จึงเล่นการเลื่อนบนสวิตช์ตัวใหม่
  document.getElementById('groups').addEventListener('change', e => {
    const s = e.target.id && document.getElementById(e.target.id); if (still.matches || !s?.matches('.sw')) return;
    const [a, b] = s.checked ? ['3px', '21px'] : ['21px', '3px'];
    s.animate({ left: [a, s.checked ? '11px' : '3px', b], width: ['22px', '32px', '22px'], scale: ['1 1', '1 .84', '1.06 1.06', '1 1'] }, { duration: 260, easing: 'cubic-bezier(.3,.9,.4,1)', pseudoElement: '::after' });
  });
}
