import { gsap } from 'gsap';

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

/** ใบไม้ฉากหลังขยับตาม scroll */
export function startParallax() {
  if (reduce) return;
  const ls = [...document.querySelectorAll('.jungle-bg .leaves')];
  addEventListener('scroll', () => {
    const y = scrollY;
    ls.forEach((l, i) => { l.style.translate = `0 ${y * (i + 1) * -0.06}px`; });
  }, { passive: true });
}

/** เอฟเฟกต์ตอนเปลี่ยนหน้า: ไล่แสดงองค์ประกอบที่มี data-reveal */
export function revealPage(root) {
  if (reduce) return;
  const items = root.querySelectorAll('[data-reveal]');
  if (!items.length) return;
  gsap.fromTo(items, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: .7, ease: 'power3.out', stagger: .06, clearProps: 'transform' });
}

export function heroIntro(root) {
  if (reduce) return;
  const tl = gsap.timeline();
  tl.from(root.querySelector('.hero .logo'), { scale: .7, autoAlpha: 0, rotate: -8, duration: 1.1, ease: 'expo.out' })
    .from(root.querySelectorAll('.hero [data-hero]'), { y: 18, autoAlpha: 0, duration: .8, stagger: .1, ease: 'power3.out' }, '-=.6');
}

export function animateBars(root) {
  requestAnimationFrame(() => root.querySelectorAll('.bar-fill[data-w]').forEach(b => { b.style.width = b.dataset.w + '%'; }));
}
