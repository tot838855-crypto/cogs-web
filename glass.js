/* ส่วนที่ CSS ทำเองไม่ได้ของกระจก: ขอบเจียของแผ่นหน้าแรก แผ่นที่ไหลตามปุ่มที่เลือก และจังหวะกดปุ่ม
   ถ้าไฟล์นี้ไม่ทำงาน หน้าเว็บยังใช้ได้ครบ */
{
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  // ขอบเจียที่หักภาพข้างหลัง ใช้เฉพาะแผ่นในหน้าแรกซึ่งไม่ต้องเลื่อน แผ่นอื่นใช้ขอบสว่างนิ่ง ๆ จาก CSS เพราะทำให้การเลื่อนหน้าช้าลงครึ่งหนึ่ง
  if (fine) document.querySelectorAll('.card').forEach(e => { const b = document.createElement('span'); b.className = 'lens'; b.setAttribute('aria-hidden', 'true'); b.append(document.createElement('i')); e.append(b); });

  // แผ่นไหล: อ่านปุ่มที่เลือกจาก aria แล้วเลื่อนไปอยู่ใต้ปุ่มนั้น
  // ขอบหน้าไปก่อน ขอบหลังตามมา แผ่นจึงยืดแล้วหดเหมือนหยดน้ำ (เฉพาะตอนกดเลือก ไม่ใช่ตอนย่อขยายจอ)
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const slide = (box, picked) => {
    const on = box.querySelector('[aria-pressed=true],[aria-current=page]'); if (!on || !on.offsetWidth) return;
    const l = on.offsetLeft, r = box.clientWidth - l - on.offsetWidth, was = box._l, key = [l, r, on.offsetTop, on.offsetHeight].join(); if (box._key === key) return;
    const go = picked && was != null && was !== l && !still.matches;
    box.classList.toggle('flow', !!go); box.classList.toggle('back', !!go && l < was);
    box.style.setProperty('--l', l + 'px'); box.style.setProperty('--e', r + 'px'); box.style.setProperty('--y', on.offsetTop + 'px'); box.style.setProperty('--h', on.offsetHeight + 'px');
    box._l = l; box._key = key;
    if (go) box.animate({ scale: ['1 1', '1 .74', '1 1.1', '1 .96', '1 1'] }, { duration: 340, easing: 'ease-out', pseudoElement: '::before' });
  };
  const boxes = new ResizeObserver(es => new Set(es.map(e => e.target.closest('.seg,.tabs'))).forEach(b => slide(b)));
  const picks = new MutationObserver(ms => new Set(ms.map(m => m.target.closest('.seg,.tabs'))).forEach(b => slide(b, true)));
  document.querySelectorAll('.seg,.tabs').forEach(b => { b.classList.add('slides'); boxes.observe(b); [...b.children].forEach(c => boxes.observe(c)); picks.observe(b, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current'] }); });

  /* ---------- กดปุ่ม: ยุบตามนิ้ว แสงกระจายจากจุดที่แตะ แล้วเด้งคืน ---------- */
  const PRESS = '.btn,.drop,.seg button,.tabs a,.inputs button,summary';
  const ok = e => e && !e.disabled && e;
  // ปุ่มใหญ่ยุบน้อยกว่าปุ่มเล็ก ระยะที่ขอบขยับจึงใกล้เคียงกันทุกปุ่ม
  const give = el => { const w = el.offsetWidth, h = el.offsetHeight; return [Math.min(.09, 9.5 / w), Math.min(.17, 8 / h)]; };
  const pop = (el, k = 1) => {
    if (still.matches || !el?.isConnected) return;
    const [x, y] = give(el).map(v => v * k), at = (a, b) => `${1 + x * a} ${1 + y * b}`;
    el.animate({ scale: [at(1, -1), at(-.85, .95), at(.48, -.48), at(-.2, .2), '1 1'], offset: [0, .24, .5, .76, 1], easing: 'cubic-bezier(.25,.6,.45,1)' }, { duration: 380 });
  };
  const drip = (el, x, y) => {
    if (still.matches || el.matches('.inputs button')) return;
    const b = el.getBoundingClientRect(), d = document.createElement('span'), size = 2 * Math.hypot(Math.max(x - b.left, b.right - x), Math.max(y - b.top, b.bottom - y));
    d.className = 'drip'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = `left:${x - b.left}px;top:${y - b.top}px;width:${size}px;height:${size}px`;
    el.append(d); d.addEventListener('animationend', () => d.remove()); setTimeout(() => d.remove(), 900);
  };
  let held = null, since = 0;
  const release = spring => {
    const el = held; held = null; if (!el) return;
    // แตะเร็วก็ยังเห็นจังหวะยุบก่อนเด้ง
    setTimeout(() => { el.classList.remove('press'); if (spring) pop(el); }, Math.max(0, 45 - (performance.now() - since)));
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
