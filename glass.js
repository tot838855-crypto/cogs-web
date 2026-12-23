/* ส่วนที่ CSS ทำเองไม่ได้ของกระจก: ขอบที่หักเหภาพข้างหลัง และแผ่นที่ไหลตามปุ่มที่เลือก
   ถ้าไฟล์นี้ไม่ทำงาน หน้าเว็บยังใช้ได้ครบ เห็นเป็นกระจกฝ้าธรรมดา */
{
  const NS = 'http://www.w3.org/2000/svg', defs = document.querySelector('svg defs');
  // เบราว์เซอร์ตระกูล Chromium เท่านั้นที่ใช้ฟิลเตอร์ SVG กับภาพข้างหลังได้
  const canBend = navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium') && !matchMedia('(prefers-reduced-transparency:reduce)').matches;
  const make = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  let n = 0;

  // แผนที่การหักเห: ยิ่งใกล้ขอบยิ่งดึงภาพจากด้านในมาก แบบขอบเลนส์นูน
  function bend(el, { rim, pull }) {
    const w = el.offsetWidth, h = el.offsetHeight; if (!w || !h || el._size === w + 'x' + h) return;
    el._size = w + 'x' + h;
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2), q = 2;
    const c = document.createElement('canvas'), W = c.width = Math.ceil(w / q), H = c.height = Math.ceil(h / q), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const dx = (x + .5) * q - w / 2, dy = (y + .5) * q - h / 2, px = Math.abs(dx) - (w / 2 - r), py = Math.abs(dy) - (h / 2 - r);
      const ax = Math.max(px, 0), ay = Math.max(py, 0), out = Math.hypot(ax, ay), deep = r - out - Math.min(Math.max(px, py), 0);
      let nx = 0, ny = 0;
      if (deep < rim) {
        const t = Math.min(1, 1 - deep / rim), m = 1 - Math.sqrt(1 - t * t);
        if (px > 0 && py > 0) { nx = ax / out * m; ny = ay / out * m; } else if (px > py) nx = m; else ny = m;
      }
      d[i] = 128 - Math.sign(dx) * nx * 127; d[i + 1] = 128 - Math.sign(dy) * ny * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const id = 'lens' + ++n, f = make('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: h, 'color-interpolation-filters': 'sRGB' });
    f.append(make('feImage', { href: c.toDataURL(), x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'm' }),
      make('feDisplacementMap', { in: 'SourceGraphic', in2: 'm', scale: pull * 2, xChannelSelector: 'R', yChannelSelector: 'G' }));
    defs.append(f); el.style.setProperty('--lens', `url(#${id})`); el._lens?.remove(); el._lens = f;
  }
  const LENS = [['.bar', { rim: 22, pull: 26 }], ['.tabs', { rim: 20, pull: 22 }], ['.lensDisc', { rim: 60, pull: 70 }],
    ...(matchMedia('(pointer:coarse)').matches ? [] : [['.card', { rim: 40, pull: 60 }], ['.say', { rim: 34, pull: 46 }], ['.lines', { rim: 34, pull: 46 }]])]; // โทรศัพท์หักเหเฉพาะแผ่นเล็ก จะได้เลื่อนลื่น
  const sizes = canBend && new ResizeObserver(es => es.forEach(({ target: t }) => bend(t, LENS.find(([s]) => t.matches(s))[1])));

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
    if (go) box.animate({ scale: ['1 1', '1 .74', '1 1.1', '1 .96', '1 1'] }, { duration: 600, easing: 'ease-out', pseudoElement: '::before' });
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
    el.animate({ scale: [at(1, -1), at(-.85, .95), at(.48, -.48), at(-.2, .2), '1 1'], offset: [0, .28, .54, .78, 1] }, { duration: 640, easing: 'ease-in-out' });
  };
  const drip = (el, x, y) => {
    if (still.matches || el.matches('.inputs button')) return;
    const b = el.getBoundingClientRect(), d = document.createElement('span'), size = 2 * Math.hypot(Math.max(x - b.left, b.right - x), Math.max(y - b.top, b.bottom - y));
    d.className = 'drip'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = `left:${x - b.left}px;top:${y - b.top}px;width:${size}px;height:${size}px`;
    el.append(d); d.addEventListener('animationend', () => d.remove()); setTimeout(() => d.remove(), 1200);
  };
  let held = null, since = 0;
  const release = spring => {
    const el = held; held = null; if (!el) return;
    // แตะเร็วก็ยังเห็นจังหวะยุบก่อนเด้ง
    setTimeout(() => { el.classList.remove('press'); if (spring) pop(el); }, Math.max(0, 90 - (performance.now() - since)));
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
    s.animate({ left: [a, s.checked ? '11px' : '3px', b], width: ['22px', '32px', '22px'], scale: ['1 1', '1 .84', '1.06 1.06', '1 1'] }, { duration: 400, easing: 'cubic-bezier(.3,.9,.4,1)', pseudoElement: '::after' });
  });

  if (sizes) {
    const watch = () => LENS.forEach(([s]) => document.querySelectorAll(s).forEach(e => sizes.observe(e)));
    watch();
    const late = new MutationObserver(watch); late.observe(document.getElementById('pGrid'), { childList: true }); // จานของแท็บสองสร้างทีหลัง
  }
}
