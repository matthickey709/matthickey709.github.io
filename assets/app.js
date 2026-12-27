// Runs the moving version. Without this file, WebGL 2 or a wish for motion, the page stays the still version.
{
  // the sheet of paper built out of blocks. Keep in step with resume.html
  const ROWS = [
    ['Work'],
    ['2025 to now', 'Senior Product Manager, fraud detection'],
    ['2024 to 2025', 'Product Manager, instant payments fraud'],
    ['2023 to 2024', 'Product Manager, APIs'],
    ['2021 to 2023', 'Product Manager, data integrations'],
    ['2021', 'Senior Software Developer'],
    ['Projects'],
    ['Game', 'The Daily Suspect', 'suspect.alpinefairways.ca'],
    ['App', 'Proper Drop', 'properdrop.ca'],
    ['Game', 'Game Night Trivia', 'trivia.alpinefairways.ca'],
    ['Competition', 'Minecraft settlement generator', 'github.com/matthickey709/gdmc'],
    ['Education'],
    ['2021', 'B.Eng, Memorial University', 'Computer Engineering. First in class, University Medal'],
  ];
  const root = document.documentElement,
    stage = document.getElementById('stage'),
    pin = document.getElementById('pin'),
    canvas = document.getElementById('gl');
  const button = document.getElementById('motion');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const LOOK = {
    dust: ['#ffffff', '#17201d'],
    name: ['#ffffff', '#17201d'],
    case: ['#5e4029', '#fbf1dc'],
    pint: ['#120e0b', '#f3ecdd'],
    board: ['#0e1430', '#f5f0e8'],
    town: ['#c9d6cf', '#16241f'],
    sheet: ['#e4e7e5', '#17201d'],
  };
  const arts = [...pin.querySelectorAll('article')],
    keys = arts.map((a) => a.dataset.k),
    last = keys.length - 1;
  let scene = null,
    on = false,
    raf = 0,
    p = -1,
    since = 0,
    chapter = 0,
    begun = 0,
    prev = 0,
    push = 0,
    building = null;
  const mouse = [0, 0],
    aim = [0, 0];
  const saved = () => {
    try {
      return localStorage.getItem('motion');
    } catch {
      return null;
    }
  };
  const save = (v) => {
    try {
      localStorage.setItem('motion', v);
    } catch {}
  };
  const smooth = (x, a, b) => {
    x = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };

  const pic = async (src) => {
    const i = new Image();
    i.src = URL.createObjectURL(await (await fetch(src)).blob());
    await i.decode();
    return i;
  };
  async function build() {
    await Promise.all([document.fonts.load('500 40px Newsreader'), document.fonts.load('600 40px Newsreader')]);
    return Scene.start(canvas, { images: { case: await pic('assets/case.png') }, rows: ROWS });
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const T = now / 1000,
      dt = Math.min(0.05, T - prev || 0.016);
    prev = T;
    const room = stage.offsetHeight - innerHeight,
      gone = scrollY - stage.offsetTop;
    root.classList.toggle('reading', gone > room + innerHeight - 64); // over the resume the menu needs its own ground
    if (gone > room + innerHeight) return; // the resume covers it
    const raw = Math.min(1, Math.max(0, gone / room)) * last,
      k = Math.min(last - 1, Math.floor(raw)),
      f = raw - k;
    const goal = k + smooth(f, 0.22, 0.78); // rest on each thing, move between them
    if (T - begun < 2.4) p = Math.max(p, -1 + smooth(T - begun, 0.1, 2.4));
    else p += (goal - p) * (1 - Math.exp(-dt * 5.5));
    if (Math.abs(goal - p) < 0.0004) p = goal;
    const i = Math.min(last - 1, Math.max(-1, Math.floor(p))),
      t = p - i,
      near = Math.max(0, Math.round(p));
    if (near !== chapter) {
      chapter = near;
      since = T;
      root.classList.toggle('past', near > 0);
    }
    // the menu changes colour as the new ground reaches it, right side first
    root.style.setProperty('--ink', LOOK[keys[Math.max(0, t > 0.37 ? i + 1 : i)]][1]);
    root.style.setProperty('--ink2', LOOK[keys[Math.max(0, t > 0.6 ? i + 1 : i)]][1]);
    for (let j = 0; j <= last; j++) {
      const s = 1 - smooth(Math.abs(p - j), 0.04, 0.26);
      arts[j].style.opacity = s;
      arts[j].style.transform = `translateY(${(j - p) * 90}px)`;
      arts[j].classList.toggle('on', s > 0.5);
    }
    mouse[0] += (aim[0] - mouse[0]) * (1 - Math.exp(-dt * 7));
    mouse[1] += (aim[1] - mouse[1]) * (1 - Math.exp(-dt * 7));
    push *= Math.exp(-dt * 1.6);
    const a = i < 0 ? 'dust' : keys[i],
      b = keys[i + 1];
    scene.draw({
      a,
      b,
      t,
      bgA: LOOK[a][0],
      bgB: LOOK[b][0],
      time: T % 3600,
      settle: keys[chapter] === 'pint' ? smooth(T - since, 0.6, 5) : 0,
      m: mouse,
      push: Math.min(1, push),
    });
  }

  async function set(go, first) {
    if (go && !scene) {
      try {
        scene = await (building ||= build());
      } catch (e) {
        console.warn('Still version:', e.message);
      }
      if (!scene || (first && !root.classList.contains('wait'))) go = false;
    }
    on = go;
    root.classList.toggle('live', go);
    root.classList.remove('wait');
    button.hidden = !scene && !go && !window.WebGL2RenderingContext;
    button.textContent = go ? 'Stop motion' : 'Start motion';
    cancelAnimationFrame(raf);
    if (go) {
      begun = performance.now() / 1000;
      p = -1;
      raf = requestAnimationFrame(frame);
    } else {
      root.classList.remove('past', 'reading');
      for (const a of arts) a.style.cssText = '';
    }
  }
  const want = () => {
    const s = saved();
    return s ? s === 'on' : !calm.matches && !navigator.connection?.saveData;
  };

  addEventListener(
    'pointermove',
    (e) => {
      const x = (e.clientX / innerWidth) * 2 - 1,
        y = (e.clientY / innerHeight) * 2 - 1;
      push = Math.min(1, push + Math.hypot(x - aim[0], y - aim[1]) * 2.2);
      aim[0] = x;
      aim[1] = y;
    },
    { passive: true },
  );
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.target === canvas || e.target.tagName === 'ARTICLE') push = 1;
    },
    { passive: true },
  );
  pin.addEventListener('focusin', (e) => {
    const j = arts.indexOf(e.target.closest('article'));
    if (on && j >= 0 && j !== chapter && e.target.matches(':focus-visible')) {
      pin.scrollTop = 0;
      scrollTo(0, stage.offsetTop + ((stage.offsetHeight - innerHeight) * j) / last);
    }
  });
  button.addEventListener('click', () => {
    const y = scrollY;
    save(on ? 'off' : 'on');
    set(!on).then(() => scrollTo(0, on ? 0 : Math.min(y, 0)));
  });
  calm.addEventListener('change', () => {
    if (!saved()) set(want());
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    set(false);
  });
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (on && !document.hidden) raf = requestAnimationFrame(frame);
  });
  set(root.classList.contains('wait'), true);
}
