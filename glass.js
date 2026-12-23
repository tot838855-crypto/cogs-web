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
  const slide = box => {
    const on = box.querySelector('[aria-pressed=true],[aria-current=page]'); if (!on || !on.offsetWidth) return;
    box.style.setProperty('--x', on.offsetLeft + 'px'); box.style.setProperty('--y', on.offsetTop + 'px'); box.style.setProperty('--w', on.offsetWidth + 'px'); box.style.setProperty('--h', on.offsetHeight + 'px');
    if (!box.classList.contains('flow')) requestAnimationFrame(() => box.classList.add('flow'));
  };
  const boxes = new ResizeObserver(es => new Set(es.map(e => e.target.closest('.seg,.tabs'))).forEach(slide));
  const picks = new MutationObserver(ms => new Set(ms.map(m => m.target.closest('.seg,.tabs'))).forEach(slide));
  document.querySelectorAll('.seg,.tabs').forEach(b => { b.classList.add('slides'); boxes.observe(b); [...b.children].forEach(c => boxes.observe(c)); picks.observe(b, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current'] }); });

  if (sizes) {
    const watch = () => LENS.forEach(([s]) => document.querySelectorAll(s).forEach(e => sizes.observe(e)));
    watch();
    const late = new MutationObserver(watch); late.observe(document.getElementById('pGrid'), { childList: true }); // จานของแท็บสองสร้างทีหลัง
  }
}
