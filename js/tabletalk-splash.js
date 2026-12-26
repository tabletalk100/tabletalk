/* TableTalk splash screen. No dependencies.
 *
 *   <body>
 *     <script src="/tabletalk-splash.js"></script>   (first thing in body, no defer or async)
 *
 * It covers the page, plays, then opens onto whatever is underneath and removes itself.
 * Options, as attributes on the script tag:
 *   data-always   play on every page load (default: once per browser tab session)
 *   data-wait     hold the splash until your app calls TableTalkSplash.ready()
 */
(() => {
  const LEAVE = 1.3;      // earliest moment the page is revealed, in seconds
  const MAX_WAIT = 6;     // reveal by then even if the page is still loading
  const OPEN = 0.95;      // length of the reveal

  const opts = document.currentScript?.dataset ?? {};
  let readyCalled = false;
  window.TableTalkSplash = { ready() { readyCalled = true; } };

  if (!('always' in opts)) {
    try {
      if (sessionStorage.getItem('tabletalk-splash')) return;
      sessionStorage.setItem('tabletalk-splash', '1');
    } catch { /* storage blocked: just play */ }
  }

  // The icon: one side, repeated by rotation. The box is 255 units, centred on cx, cy.
  const side = [[-127.5, -127.5], [-77.5, -90.8], [-55.5, -74.5], [-28, -68.8], [0, -68.8], [28, -68.8], [55.5, -74.5], [77.5, -90.8]];
  const icon = (cx, cy, k, deg) => {
    let d = '';
    for (let q = 0; q < 4; q++) {
      const r = (q * 90 + deg) * Math.PI / 180, c = Math.cos(r) * k, s = Math.sin(r) * k;
      const p = side.map(([x, y]) => (cx + x * c - y * s).toFixed(2) + ' ' + (cy + x * s + y * c).toFixed(2));
      d += `${q ? 'L' : 'M'}${p[0]}L${p[1]}C${p[2]} ${p[3]} ${p[4]}C${p[5]} ${p[6]} ${p[7]}`;
    }
    return d + 'Z';
  };

  const root = document.documentElement;
  const layer = document.createElement('div');
  layer.id = 'tabletalk-splash';
  layer.setAttribute('aria-hidden', 'true');
  // Not position:fixed: Safari tints its top and bottom bars from fixed elements at the screen edges, which turned
  // them yellow. The layer takes the page's own white; only the part between the bars (100svh) is yellow.
  layer.style.cssText = 'position:absolute;top:0;left:0;right:0;height:100vh;height:100lvh;z-index:2147483647;background:#fff;overflow:hidden;touch-action:none';
  const yellow = document.createElement('div');
  yellow.style.cssText = 'position:absolute;top:0;left:0;right:0;height:100vh;height:100svh;background:radial-gradient(circle at 50% 50%,#ffb700 0,#ffc60d 28%,#ffd63d 60%,#ffe88a 100%)';
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 6px 12px #b5650066)';
  const mark = document.createElementNS(NS, 'path');
  mark.setAttribute('fill', '#fff');
  svg.append(mark);
  layer.append(yellow, svg);
  root.append(layer);
  const overflow = root.style.overflow;
  root.style.overflow = 'hidden';

  const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const out = x => 1 - (1 - x) ** 4;
  const inOut = x => x < .5 ? 8 * x ** 4 : 1 - ((-2 * x + 2) ** 4) / 2;
  const back = x => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isReady = () => readyCalled || (!('wait' in opts) && document.readyState === 'complete');

  let start = null, leave = null;
  const frame = now => {
    start ??= now;
    const t = (now - start) / 1000;
    if (leave === null && t >= LEAVE && (isReady() || t >= MAX_WAIT)) leave = t;
    const w = layer.clientWidth, h = layer.clientHeight, cx = w / 2, cy = yellow.clientHeight / 2;
    const size = .44 * Math.min(w / 402, h / 780, 1.4), flood = Math.hypot(w, h) / 130;

    // 1. the white icon pops in and turns on the yellow background
    const m = calm ? 1 : seg(t, .15, .75);
    mark.setAttribute('d', icon(cx, cy, m > 0 ? Math.max(0, back(m)) * size : 0, -90 * (1 - out(m))));

    // 2. an icon-shaped hole opens onto the page underneath
    if (leave !== null) {
      const x = seg(t, leave, leave + (calm ? .3 : OPEN));
      if (x >= 1) {
        layer.remove();
        root.style.overflow = overflow;
        dispatchEvent(new Event('tabletalk-splash:done'));
        return;
      }
      if (calm) layer.style.opacity = 1 - x;
      else {
        const o = inOut(x);
        layer.style.clipPath = `path(evenodd,"M0 0H${w}V${h}H0Z${icon(cx, cy, size + o ** 2 * flood, 90 * o)}")`;
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})();
