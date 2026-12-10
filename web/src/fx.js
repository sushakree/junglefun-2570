const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** หิ่งห้อยลอยบน canvas */
export function startFireflies() {
  const c = document.getElementById('fireflies');
  if (!c || reduce) return;
  const ctx = c.getContext('2d');
  let w, h, dpr, flies = [];
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = c.width = innerWidth * dpr; h = c.height = innerHeight * dpr;
    c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
    const n = Math.round(Math.min(46, (innerWidth * innerHeight) / 32000));
    flies = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: (Math.random() * 1.6 + .6) * dpr,
      a: Math.random() * Math.PI * 2, s: (Math.random() * .25 + .08) * dpr, p: Math.random() * Math.PI * 2,
    }));
  };
  resize();
  addEventListener('resize', resize);
  let last = 0;
  const tick = t => {
    requestAnimationFrame(tick);
    if (document.hidden || t - last < 33) return; // ~30fps
    last = t;
    ctx.clearRect(0, 0, w, h);
    for (const f of flies) {
      f.a += (Math.random() - .5) * .18;
      f.x += Math.cos(f.a) * f.s; f.y += Math.sin(f.a) * f.s - .05 * dpr;
      if (f.x < -10) f.x = w + 10; if (f.x > w + 10) f.x = -10;
      if (f.y < -10) f.y = h + 10; if (f.y > h + 10) f.y = -10;
      const glow = .35 + .65 * Math.max(0, Math.sin(t / 900 + f.p));
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 7);
      g.addColorStop(0, `rgba(243,223,162,${.75 * glow})`);
      g.addColorStop(1, 'rgba(243,223,162,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 7, 0, Math.PI * 2); ctx.fill();
    }
  };
  requestAnimationFrame(tick);
}

/** ฉากป่าขยับตาม scroll (ชั้นหลังช้า เถาวัลย์มุมบนเร็ว) */
export function startParallax() {
  if (reduce) return;
  const back = document.querySelector('.scene-back');
  const tops = [...document.querySelectorAll('.corner.tl, .corner.tr')];
  let raf = 0;
  addEventListener('scroll', () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const y = Math.min(scrollY, 1200);
      if (back) back.style.translate = `0 ${y * -0.025}px`;
      tops.forEach(t => { t.style.translate = `0 ${y * -0.12}px`; });
    });
  }, { passive: true });
}

/**
 * เอฟเฟกต์ตอนเปลี่ยนหน้า (CSS animation — ไม่พึ่ง requestAnimationFrame จึงไม่ค้างแม้เบราว์เซอร์ชะลอการวาด)
 * ลบคลาสออกเมื่อเล่นจบ เพื่อให้การวาดซ้ำ (เช่น Dashboard รีเฟรช) ไม่กระพริบ
 */
export function revealPage(root) {
  if (reduce) return;
  root.querySelectorAll('[data-reveal]').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 10)));
  root.querySelectorAll('[data-hero]').forEach((el, i) => el.style.setProperty('--i', i));
  root.classList.remove('anim');
  void root.offsetWidth;
  root.classList.add('anim');
  clearTimeout(root._animT);
  root._animT = setTimeout(() => root.classList.remove('anim'), 2200);
}

export function animateBars(root) {
  setTimeout(() => root.querySelectorAll('.bar-fill[data-w]').forEach(b => { b.style.width = b.dataset.w + '%'; }), 30);
}
