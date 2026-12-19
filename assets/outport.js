// Draws a small generated Newfoundland outport in isometric voxels.
// Same seed, same harbour. The default seed is today's date.

(() => {
  const canvas = document.getElementById("outport");
  const nameEl = document.getElementById("outport-name");
  const button = document.getElementById("outport-again");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");

  const N = 26;          // grid size
  const SEA = 3;         // sea level, in voxels
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const darkQuery = matchMedia("(prefers-color-scheme: dark)");

  // ---------- seeded randomness ----------
  function mulberry32(a) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function valueNoise(rand, size, cell) {
    const gw = Math.ceil(size / cell) + 2;
    const g = Array.from({ length: gw * gw }, rand);
    const at = (i, j) => g[(((j % gw) + gw) % gw) * gw + (((i % gw) + gw) % gw)];
    const smooth = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const fx = x / cell, fy = y / cell;
      const i = Math.floor(fx), j = Math.floor(fy);
      const u = smooth(fx - i), v = smooth(fy - j);
      const a = at(i, j) + (at(i + 1, j) - at(i, j)) * u;
      const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
      return a + (b - a) * v;
    };
  }

  // ---------- place names ----------
  const FIRST = ["Caplin", "Herring", "Gull", "Seal", "Mussel", "Raven", "Partridge", "Spruce",
    "Kelp", "Dory", "Puffin", "Juniper", "Fox", "Turr", "Lobster", "Crow", "Salmon"];
  const LAST = ["Cove", "Harbour", "Tickle", "Bight", "Arm", "Point", "Bay", "Head", "Island Cove"];

  // ---------- palettes ----------
  const DAY = {
    sea: ["#5d7f95", "#668a9f"], shallow: "#7d9fae", foam: "#c9d7d9",
    grass: ["#7d8f5a", "#6f8450", "#8a9a63"], barren: "#9c9469", rock: "#8d8f88", soil: "#6b5a46", stone: "#77756d",
    spruce: ["#2f4a35", "#26402d"], wood: "#8a6a48", roof: "#3a3e42", trim: "#efece3",
    houses: ["#b8432f", "#e0a93a", "#3f6c95", "#4f7f58", "#d46f3c", "#2f8a8a", "#efe7d6", "#c44f6a"],
    window: "#e9eef0", light: "#f1d27a", base: "#5a4c3d",
  };
  const NIGHT = {
    sea: ["#1b2c3a", "#203446"], shallow: "#26394a", foam: "#3d5263",
    grass: ["#33402f", "#2d3a2a", "#3a4733"], barren: "#4a4636", rock: "#47494a", soil: "#3a3029", stone: "#3c3c3b",
    spruce: ["#1a271f", "#16221b"], wood: "#4a3a2b", roof: "#1c1f23", trim: "#8f8c84",
    houses: ["#6a2a21", "#7c6129", "#273f57", "#2f4a35", "#73402a", "#1f4f50", "#86806f", "#6b2f3e"],
    window: "#f3c86a", light: "#ffdf8a", base: "#2a241e",
  };

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
    const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
    const b = Math.min(255, Math.round((n & 255) * f));
    return `rgb(${r},${g},${b})`;
  }

  // ---------- generation ----------
  function generate(seed) {
    const rand = mulberry32(seed);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const n1 = valueNoise(rand, N, 9), n2 = valueNoise(rand, N, 4), n3 = valueNoise(rand, N, 2);

    // Harbour mouth somewhere along the front edges
    const coveX = 10 + rand() * 10, coveY = 10 + rand() * 10;
    const coveR = 5 + rand() * 3;

    const H = new Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const front = (x + y) / (2 * N - 2);            // 0 back, 1 front
      let h = 7.5 * (1 - front) + 3.4;
      h += (n1(x, y) - 0.5) * 5 + (n2(x, y) - 0.5) * 2.4 + (n3(x, y) - 0.5) * 1;
      const dx = x - coveX, dy = y - coveY;
      const d = Math.sqrt(dx * dx + dy * dy) / coveR;
      h -= Math.max(0, 1 - d) * 6;                    // carve the cove
      h -= Math.max(0, front - 0.58) * 26;            // open sea in front
      H[y * N + x] = Math.max(1, Math.min(11, Math.round(h)));
    }
    const hAt = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : H[y * N + x]);
    const isWater = (x, y) => hAt(x, y) >= 0 && hAt(x, y) <= SEA;

    const objects = [];   // voxels: {x,y,z,h,c,kind}
    const used = new Uint8Array(N * N);

    // Houses: level ground near the water, in rough rows
    const palette = { day: [], night: [] };
    const houseSlots = [];
    for (let y = 1; y < N - 3; y++) for (let x = 1; x < N - 3; x++) {
      const h0 = hAt(x, y);
      if (h0 <= SEA || h0 > SEA + 5) continue;
      let ok = true, near = 99;
      for (let j = 0; j < 2 && ok; j++) for (let i = 0; i < 2; i++) {
        const hh = hAt(x + i, y + j);
        if (hh <= SEA || Math.abs(hh - h0) > 1) ok = false;
      }
      if (!ok) continue;
      for (let j = -4; j <= 5; j++) for (let i = -4; i <= 5; i++) {
        if (isWater(x + i, y + j)) near = Math.min(near, Math.abs(i) + Math.abs(j));
      }
      if (near > 6) continue;
      houseSlots.push({ x, y, score: near + rand() * 2.5 });
    }
    houseSlots.sort((a, b) => a.score - b.score);
    const houses = [];
    const target = 9 + Math.floor(rand() * 6);
    for (const s of houseSlots) {
      if (houses.length >= target) break;
      const w = rand() < 0.35 ? 3 : 2, d = 2;
      let free = true;
      for (let j = -1; j <= d && free; j++) for (let i = -1; i <= w; i++) {
        const xx = s.x + i, yy = s.y + j;
        if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
        if (used[yy * N + xx]) free = false;
        if (i >= 0 && j >= 0 && i < w && j < d && hAt(xx, yy) <= SEA) free = false;
      }
      if (!free) continue;
      houses.push({ ...s, w, d });
      let base = 0;
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) base = Math.max(base, hAt(s.x + i, s.y + j));
      for (let j = -1; j <= d; j++) for (let i = -1; i <= w; i++) {
        const xx = s.x + i, yy = s.y + j;
        if (xx >= 0 && yy >= 0 && xx < N && yy < N) used[yy * N + xx] = 1;
      }
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) H[(s.y + j) * N + s.x + i] = base;
      const ci = Math.floor(rand() * DAY.houses.length);
      const floors = rand() < 0.45 ? 3 : 2;
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
        for (let f = 0; f < floors; f++) {
          objects.push({ x: s.x + i, y: s.y + j, z: base + f, h: 1, c: ["houses", ci], kind: f > 0 ? "win" : "wall",
            group: houses.length });
        }
        objects.push({ x: s.x + i, y: s.y + j, z: base + floors, h: 0.5, c: ["roof"], group: houses.length });
      }
      // ridge along the long side
      const ridgeAlongX = w >= d;
      for (let k = 0; k < (ridgeAlongX ? w : d); k++) {
        const rx = ridgeAlongX ? s.x + k : s.x + (rand() < 0.5 ? 0 : 1);
        const ry = ridgeAlongX ? s.y + (rand() < 0.5 ? 0 : 1) : s.y + k;
        objects.push({ x: rx, y: ry, z: base + floors + 0.5, h: 0.5, c: ["roof"], group: houses.length });
      }
    }

    // Wharf: from a house near the water, straight out over the sea
    const dirs = [[1, 0], [0, 1]];
    let wharfDone = false;
    for (const hse of houses) {
      if (wharfDone) break;
      for (const [dx, dy] of dirs) {
        let sx = hse.x + (dx ? hse.w : 0), sy = hse.y + (dy ? hse.d : 0);
        let steps = 0, run = [];
        while (steps < 8 && hAt(sx, sy) > SEA) { sx += dx; sy += dy; steps++; }
        if (steps >= 8 || hAt(sx, sy) < 0) continue;
        for (let k = 0; k < 6 && isWater(sx, sy); k++) { run.push([sx, sy]); sx += dx; sy += dy; }
        if (run.length < 3) continue;
        for (const [wx, wy] of run) {
          objects.push({ x: wx, y: wy, z: SEA + 0.4, h: 0.3, c: ["wood"], group: -1 });
          used[wy * N + wx] = 1;
        }
        const [ex, ey] = run[run.length - 1];
        // a fishing stage at the end
        objects.push({ x: ex, y: ey, z: SEA + 0.7, h: 1, c: ["wood"], kind: "wall", group: -1 });
        objects.push({ x: ex, y: ey, z: SEA + 1.7, h: 0.4, c: ["roof"], group: -1 });
        // a boat tied alongside
        const bx = ex - dy, by = ey - dx;
        if (isWater(bx, by) && !used[by * N + bx]) {
          objects.push({ x: bx, y: by, z: SEA + 0.25, h: 0.5, c: ["houses", 0], group: -1 });
          used[by * N + bx] = 1;
        }
        wharfDone = true;
        break;
      }
    }

    // Lighthouse: highest land cell that touches open water, toward the front
    let best = null;
    for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) {
      const h0 = hAt(x, y);
      if (h0 <= SEA || used[y * N + x]) continue;
      const wet = isWater(x + 1, y) || isWater(x, y + 1) || isWater(x - 1, y) || isWater(x, y - 1);
      if (!wet) continue;
      const score = h0 + (x + y) * 0.25;
      if (!best || score > best.score) best = { x, y, score, h: h0 };
    }
    if (best) {
      used[best.y * N + best.x] = 1;
      for (let k = 0; k < 4; k++) objects.push({ x: best.x, y: best.y, z: best.h + k, h: 1,
        c: k === 2 ? ["houses", 0] : ["trim"], group: -1 });
      objects.push({ x: best.x, y: best.y, z: best.h + 4, h: 0.6, c: ["light"], kind: "lamp", group: -1 });
      objects.push({ x: best.x, y: best.y, z: best.h + 4.6, h: 0.4, c: ["roof"], group: -1 });
    }

    // Spruce on the higher ground
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const h0 = hAt(x, y);
      if (h0 <= SEA + 2 || used[y * N + x]) continue;
      if (n1(x + 40, y + 40) > 0.55 && rand() < 0.5) {
        const tall = rand() < 0.4 ? 3 : 2, tone = rand() < 0.5 ? 0 : 1;
        for (let k = 0; k < tall; k++) objects.push({ x, y, z: h0 + k, h: 1, c: ["spruce", tone], kind: "tree", group: -1, s: 1 - k * 0.22 });
        used[y * N + x] = 1;
      }
    }

    // Terrain colours
    const tops = new Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const h0 = hAt(x, y);
      if (h0 <= SEA) {
        const shore = !isWater(x + 1, y) || !isWater(x, y + 1) || !isWater(x - 1, y) || !isWater(x, y - 1);
        tops[y * N + x] = shore ? ["shallow"] : ["sea", rand() < 0.12 ? 1 : 0];
      } else if (h0 === SEA + 1 && (isWater(x + 1, y) || isWater(x, y + 1) || isWater(x - 1, y) || isWater(x, y - 1))) {
        tops[y * N + x] = ["rock"];
      } else if (h0 >= 10 && n2(x, y) > 0.5) {
        tops[y * N + x] = ["rock"];
      } else if (n3(x + 9, y + 3) > 0.66) {
        tops[y * N + x] = ["barren"];
      } else {
        tops[y * N + x] = ["grass", Math.floor(rand() * 3)];
      }
    }

    // Sort for painter's algorithm: back to front, bottom to top
    objects.sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.z - b.z);
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    return { H, tops, objects, name };
  }

  // ---------- drawing ----------
  let scene = null, start = 0, raf = 0, size = { w: 0, h: 0, s: 8, ox: 0, oy: 0 };

  function colour(pal, ref) {
    const v = pal[ref[0]];
    return Array.isArray(v) ? v[ref[1] || 0] : v;
  }

  function layout() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const W = canvas.width, Hh = canvas.height;
    // diorama is 2N*s wide and roughly N*s + 18*s tall
    // tallest things (hills plus spruce) reach about 14 voxels above the base
    const s = Math.min(W / (2 * N + 2), Hh / (N + 15));
    size = { w: W, h: Hh, s, ox: W / 2, oy: (Hh - (N + 15) * s) / 2 + 14.5 * s };
  }

  function prism(x, y, z, h, top, left, right, sx = 1) {
    const s = size.s;
    const cx = size.ox + (x - y) * s, cy = size.oy + (x + y) * s * 0.5 - z * s;
    const hw = s * sx, hh = s * 0.5 * sx;
    const ph = h * s;
    const ox = cx, oy = cy + s * 0.5 * (1 - sx);
    // top
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.moveTo(ox, oy - ph);
    ctx.lineTo(ox + hw, oy + hh - ph);
    ctx.lineTo(ox, oy + 2 * hh - ph);
    ctx.lineTo(ox - hw, oy + hh - ph);
    ctx.closePath(); ctx.fill();
    // left face
    ctx.fillStyle = left;
    ctx.beginPath();
    ctx.moveTo(ox - hw, oy + hh - ph);
    ctx.lineTo(ox, oy + 2 * hh - ph);
    ctx.lineTo(ox, oy + 2 * hh);
    ctx.lineTo(ox - hw, oy + hh);
    ctx.closePath(); ctx.fill();
    // right face
    ctx.fillStyle = right;
    ctx.beginPath();
    ctx.moveTo(ox + hw, oy + hh - ph);
    ctx.lineTo(ox, oy + 2 * hh - ph);
    ctx.lineTo(ox, oy + 2 * hh);
    ctx.lineTo(ox + hw, oy + hh);
    ctx.closePath(); ctx.fill();
    return { ox, oy, hw, hh, ph };
  }

  function windows(g, col) {
    // one small window on each visible face, roughly centred
    const { ox, oy, hw, hh, ph } = g;
    ctx.fillStyle = col;
    for (const side of [-1, 1]) {
      const fx = ox + side * hw * 0.5, fy = oy + hh * 1.5 - ph * 0.62;
      const ww = hw * 0.26, wh = ph * 0.34;
      ctx.beginPath();
      ctx.moveTo(fx - side * ww * 0.5, fy - wh * 0.5 + ww * 0.25);
      ctx.lineTo(fx + side * ww * 0.5, fy - wh * 0.5 - ww * 0.25);
      ctx.lineTo(fx + side * ww * 0.5, fy + wh * 0.5 - ww * 0.25);
      ctx.lineTo(fx - side * ww * 0.5, fy + wh * 0.5 + ww * 0.25);
      ctx.closePath(); ctx.fill();
    }
  }

  const ease = (t) => 1 - Math.pow(1 - t, 3);

  function draw(now) {
    const pal = darkQuery.matches ? NIGHT : DAY;
    const animate = !reduceMotion.matches;
    const t = animate ? (now - start) / 1000 : 99;
    ctx.clearRect(0, 0, size.w, size.h);
    const { H, tops, objects } = scene;
    let pending = false;

    // Interleave terrain columns and objects in diagonal order
    let oi = 0;
    for (let diag = 0; diag <= 2 * (N - 1); diag++) {
      for (let x = Math.max(0, diag - N + 1); x <= Math.min(N - 1, diag); x++) {
        const y = diag - x;
        const delay = diag * 0.018;
        const p = Math.min(1, Math.max(0, (t - delay) / 0.45));
        if (p < 1) pending = true;
        if (p <= 0) continue;
        const lift = (1 - ease(p)) * 6;
        const h0 = H[y * N + x];
        const water = h0 <= SEA;
        const topH = water ? SEA - 0.15 : h0;
        const top = colour(pal, tops[y * N + x]);
        ctx.globalAlpha = Math.min(1, p * 2);
        const sideBase = water ? pal.sea[0] : (topH > SEA + 1 ? pal.soil : pal.stone);
        prism(x, y, -lift, topH + 0, top, shade(sideBase, 0.82), shade(sideBase, 0.66));
        if (!water && topH > 0) {
          // a grass lip on top of the soil
          prism(x, y, topH - 0.35 - lift, 0.35, top, shade(top, 0.8), shade(top, 0.66));
        }
      }
      while (oi < objects.length && objects[oi].x + objects[oi].y === diag) {
        const o = objects[oi++];
        const delay = 0.35 + diag * 0.018 + (o.z - SEA) * 0.03;
        const p = Math.min(1, Math.max(0, (t - delay) / 0.4));
        if (p < 1) pending = true;
        if (p <= 0) continue;
        ctx.globalAlpha = Math.min(1, p * 2);
        const drop = (1 - ease(p)) * 4;
        const base = colour(pal, o.c);
        const sx = o.s || (o.kind === "tree" ? 0.9 : 1);
        const g = prism(o.x, o.y, o.z + drop, o.h, o.kind === "tree" ? shade(base, 1.15) : base,
          shade(base, 0.8), shade(base, 0.64), sx);
        if (o.kind === "win") windows(g, pal.window);
        if (o.kind === "lamp" && pal === NIGHT) {
          const grd = ctx.createRadialGradient(g.ox, g.oy, 0, g.ox, g.oy, size.s * 6);
          grd.addColorStop(0, "rgba(255,214,130,0.35)");
          grd.addColorStop(1, "rgba(255,214,130,0)");
          ctx.fillStyle = grd;
          ctx.beginPath(); ctx.arc(g.ox, g.oy, size.s * 6, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
    if (pending) raf = requestAnimationFrame(draw);
  }

  function render(seed) {
    cancelAnimationFrame(raf);
    scene = generate(seed);
    if (nameEl) nameEl.textContent = scene.name;
    canvas.setAttribute("aria-label",
      `Generated drawing of ${scene.name}, a small fishing settlement with coloured houses, a wharf and a lighthouse.`);
    layout();
    start = performance.now();
    raf = requestAnimationFrame(draw);
  }

  const today = new Date();
  const asked = Number(new URLSearchParams(location.search).get("seed"));
  let seed = asked || today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
  render(seed);

  if (button) button.addEventListener("click", () => {
    seed = Math.floor(Math.random() * 1e9);
    render(seed);
  });

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { layout(); start = -1e6; draw(performance.now()); }, 120);
  });
  darkQuery.addEventListener("change", () => { start = -1e6; draw(performance.now()); });
})();
