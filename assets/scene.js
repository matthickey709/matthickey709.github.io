// One set of blocks, rebuilt into each thing on the page as it scrolls.
// Every shape is a list of blocks worked out once. The graphics card does the flying.
const Scene = (() => {
  const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 q; layout(location=1) in vec3 n;
layout(location=2) in vec3 pA; layout(location=3) in vec3 sA; layout(location=4) in vec4 cA; layout(location=5) in vec4 uA; layout(location=6) in vec4 xA;
layout(location=7) in vec3 pB; layout(location=8) in vec3 sB; layout(location=9) in vec4 cB; layout(location=10) in vec4 uB; layout(location=11) in vec4 xB;
uniform mat4 VP, LP; uniform float time, t, settle, push; uniform vec2 ptr;
uniform vec3 offA, offB; uniform float scA, scB; uniform mat3 RA, RB; uniform int kA, kB;
out vec3 vN, vW, vS, vC; out vec2 vU; out float vT;
float hash(float x){ return fract(sin(x * 12.9898) * 43758.5453); }
mat3 rx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 ry(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rz(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
void place(vec3 p, vec3 s, vec4 x, int kind, float panel, vec3 off, float sc, mat3 R, inout vec3 col, out vec3 c, out vec3 k, out vec3 m){
  mat3 L = mat3(1.);
  if (kind == 2) {                // stout settling from the bottom up
    float h = x.x, dark = smoothstep(0., .16, settle * 1.25 - h);
    float fall = hash(floor(x.y * 40.) + floor((h + time * (.16 + .1 * hash(floor(x.y * 40.)))) * 34.) * 7.);
    vec3 surge = mix(vec3(.55,.40,.27), vec3(.78,.64,.47), step(.62, fall));
    if (x.z < .5) col = mix(surge, col, dark);
  } else if (kind == 3) {                // trivia tiles turning over in a wave
    float w = fract(time / 8. - x.x * .035);
    float a = 6.28318 * smoothstep(0., .13, w);
    L = rx(a); vec3 r = L * vec3(0., p.y - x.y, p.z); p.y = r.y + x.y; p.z = r.z;
  } else if (kind == 4) p.z += sin(p.x * 5. + p.y * 3. - time * 1.7) * .018;
  else if (kind == 5) p += vec3(sin(time * .3 + p.y * 3.), cos(time * .25 + p.x * 3.), 0.) * .1;
  c = off + sc * (R * p); vec3 Q = q; if (panel > .5 && n.z < .5) Q.z = min(Q.z, .3); k = sc * (R * (L * (Q * s))); m = R * (L * n);
}
void main(){
  float id = float(gl_InstanceID), h1 = hash(id + 1.), h2 = hash(id + 77.), h3 = hash(id + 191.);
  vec3 a, ka, ma, b, kb, mb, ca = cA.rgb, cb = cB.rgb;
  place(pA, sA, xA, kA, cA.a, offA, scA, RA, ca, a, ka, ma);
  place(pB, sB, xB, kB, cB.a, offB, scB, RB, cb, b, kb, mb);
  float late = h1 * .45 + .55 * clamp(.5 + (a.x * .5 + a.y) * .16, 0., 1.);
  float e = clamp((t * 1.7 - late * .7), 0., 1.); e = e * e * e * (e * (e * 6. - 15.) + 10.);
  float fl = sin(3.14159 * e);
  vec3 mid = mix(offA, offB, e), c = mix(a, b, e) - mid;
  c = ry(fl * (1.1 + 1.5 * h2)) * c;
  c += mid + fl * (vec3(h1 - .5, h2 - .5, h3 - .35) * vec3(2.6, 2.2, 3.4)
     + .35 * vec3(sin(c.y * 2.3 + time), cos(c.x * 2.1 + time * .8), sin(c.x + c.y)));
  vec2 d = c.xy - ptr; float f = push * exp(-dot(d, d) * 3.2);
  c.xy += d * f * .75; c.z += f * (.35 + .5 * h3);
  float spin = fl * (3. + 7. * h3) + f * (h2 - .5) * 3.;
  mat3 T = spin > .0001 || spin < -.0001 ? rx(spin * (h1 - .5)) * ry(spin * (h2 - .5)) * rz(spin * (h3 - .5)) : mat3(1.);
  vec3 w = c + T * mix(ka, kb, e);
  vN = T * mix(ma, mb, e); vW = w;
  bool front = n.z > .5; bool useB = e > .5;
  vec4 uv = useB ? uB : uA; vC = mix(ca, cb, smoothstep(.3, .7, e));
  vT = front ? (useB ? cB.a * smoothstep(.6, .9, e) : cA.a * smoothstep(.4, .1, e)) : 0.;
  vU = uv.xy + vec2(q.x + .5, .5 - q.y) * uv.zw;
  vec4 s4 = LP * vec4(w + normalize(vN) * .022, 1.); vS = s4.xyz * .5 + .5;
  gl_Position = VP * vec4(w, 1.);
}`;
  const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN, vW, vS, vC; in vec2 vU; in float vT;
uniform sampler2D art; uniform sampler2DShadow sh; uniform vec3 L; uniform float eye; out vec4 o;
void main(){
  vec3 N = normalize(vN); vec3 c = vC;
  if (vT > .001) { vec4 x = texture(art, vU); if (x.a < .3 && vT > .5) discard; c = mix(c, x.rgb, vT); }
  float s = 0.; for (int i = 0; i < 4; i++) s += texture(sh, vec3(vS.xy + (vec2(i & 1, i >> 1) - .5) * .0011, vS.z - .0022)); s *= .25;
  float d = max(dot(N, L), 0.) * s; vec3 V = normalize(vec3(0., 0., eye) - vW);
  float g = pow(max(dot(N, normalize(L + V)), 0.), 40.) * s * .16 + pow(1. - max(dot(N, V), 0.), 2.5) * .10;
  vec3 lit = c * (.52 + .16 * N.y + .10 * N.z + .58 * d) + g;
  o = vec4(mix(lit, c, .55 * step(.5, vT)), 1.);
}`;
  const WV = `#version 300 es
precision highp float; uniform mat4 VP, LP; uniform float back; out vec3 vS; out vec2 vP;
void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 60. - 30.; vP = p; vec4 w = vec4(p, back, 1.); vec4 s = LP * w; vS = s.xyz * .5 + .5; gl_Position = VP * w; }`;
  const WF = `#version 300 es
precision highp float; precision highp sampler2DShadow; in vec3 vS; in vec2 vP; uniform sampler2DShadow sh; uniform vec3 bgA, bgB; uniform vec2 from; uniform float t; out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.54); }
void main(){
  vec2 cell = floor(vP / .24); float r = length((cell + .5) * .24 - from) + hash(cell) * 1.3;
  vec3 c = mix(bgA, bgB, step(r, smoothstep(.18, .82, t) * 12.));
  float s = 0.; vec2 q = vS.xy; for (int i = 0; i < 9; i++) s += texture(sh, vec3(q + (vec2(i % 3, i / 3) - 1.) * .003, vS.z - .003)); s /= 9.;
  if (any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) s = 1.;
  o = vec4(c * (.80 + .20 * s), 1.);
}`;
  const DF = `#version 300 es
precision highp float; void main(){}`;

  const rgb = (h) => {
    const n = parseInt(h.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  const rnd = (() => {
    let a = 7;
    return () => {
      a = (a * 16807) % 2147483647;
      return a / 2147483647;
    };
  })();

  // ---------- shapes: each block is [x,y,z, w,h,d, colour, uv?, extra?] ----------
  const ART = 2048,
    LAP = 1.06,
    OVER = 0.03; // blocks in a flat panel overlap slightly, so no seams show
  const art = document.createElement('canvas');
  art.width = art.height = ART;
  const ax = art.getContext('2d', { willReadFrequently: true });

  function word(lines, cols) {
    const c = document.createElement('canvas'),
      x = c.getContext('2d', { willReadFrequently: true });
    const F = '500 100px Newsreader, Georgia, serif';
    x.font = F;
    x.letterSpacing = '-3px';
    const w = Math.max(...lines.map((l) => x.measureText(l).width)),
      k = cols / w;
    c.width = cols + 4;
    c.height = Math.ceil(88 * k * lines.length + 34 * k);
    x.scale(k, k);
    x.font = F;
    x.letterSpacing = '-3px';
    x.textBaseline = 'alphabetic';
    lines.forEach((l, i) => x.fillText(l, 1 / k, 74 + i * 86));
    const D = x.getImageData(0, 0, c.width, c.height).data,
      out = [],
      u = 1 / cols;
    for (let j = 0; j < c.height; j++)
      for (let i = 0; i < c.width; i++) {
        const a = D[(j * c.width + i) * 4 + 3];
        if (a < 105) continue;
        out.push([(i - c.width / 2) * u, (c.height / 2 - j) * u, 0, u * 0.97, u * 0.97, u * (9 + 3 * rnd()), '#1a1f22']);
      }
    out.h = c.height * u;
    return out;
  }
  function slab(rx, ry, rw, rh, cols, side, depth) {
    const rows = Math.round((cols * rh) / rw),
      D = ax.getImageData(rx, ry, rw, rh).data,
      out = [],
      u = 1 / cols,
      W = rw / cols,
      H = rh / rows;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const px = (Math.min(rh - 1, Math.floor((j + 0.5) * H)) * rw + Math.min(rw - 1, Math.floor((i + 0.5) * W))) * 4;
        if (D[px + 3] < 100) continue;
        const hx = '#' + [0, 1, 2].map((k) => D[px + k].toString(16).padStart(2, '0')).join('');
        out.push([
          (i + 0.5) * u - 0.5,
          (rows / 2 - j - 0.5) * u,
          0,
          u * LAP,
          u * LAP,
          depth,
          side || hx,
          [(rx + (i - OVER) * W) / ART, (ry + (j - OVER) * H) / ART, (W * LAP) / ART, (H * LAP) / ART],
        ]);
      }
    out.h = rows * u;
    return out;
  }
  function board(cols) {
    // colours and layout from the live Game Night Trivia tiles on alpinefairways.ca
    const cats = ['The Rock', 'Movies', 'Science', 'Sports', 'Words'],
      out = [],
      X = 1024,
      Y = 0,
      cw = 196,
      ch = 147,
      g = 8;
    ax.textAlign = 'center';
    ax.textBaseline = 'middle';
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 5; c++) {
        const x = X + c * (cw + g),
          y = Y + r * (ch + g);
        ax.fillStyle = r ? '#1B275C' : '#1A5C38';
        ax.fillRect(x - 3, y - 3, cw + 6, ch + 6);
        ax.fillStyle = r ? '#E0C487' : '#F5F0E8';
        ax.font = `600 ${r ? 76 : 40}px Newsreader, Georgia, serif`;
        ax.fillText(r ? String(r * 200) : cats[c], x + cw / 2, y + ch / 2 + 4);
      }
    const W = 5 * (cw + g) - g,
      H = 5 * (ch + g) - g,
      n = cols,
      m = Math.round(cols * 0.75);
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 5; c++) {
        const x0 = c * (cw + g),
          y0 = r * (ch + g),
          cy = (H / 2 - y0 - ch / 2) / W;
        for (let j = 0; j < m; j++)
          for (let i = 0; i < n; i++) {
            const w = cw / n,
              h = ch / m;
            out.push([
              (x0 + (i + 0.5) * w - W / 2) / W,
              (H / 2 - y0 - (j + 0.5) * h) / W,
              0,
              (w * LAP) / W,
              (h * LAP) / W,
              0.035,
              r ? '#2a3873' : '#237a4b',
              [(X + x0 + (i - OVER) * w) / ART, (Y + y0 + (j - OVER) * h) / ART, (w * LAP) / ART, (h * LAP) / ART],
              [c * 1.2 + r * 2, cy, 0, 0],
            ]);
          }
      }
    out.h = H / W;
    return out;
  }
  function pint(R) {
    // Proper Drop's own glass outline, spun into a solid
    const right = (y) =>
      y < 4.2
        ? 17.5 - (0.2 * (y - 1)) / 3.2
        : y < 8.4
          ? 17.35 + 1.0 * Math.sin(((y - 4.2) / 4.2) * Math.PI)
          : 17.4 - (2.4 * (y - 8.4)) / 22.6;
    const out = [],
      u = 7.5 / R,
      rows = Math.round(30 / u);
    for (let j = 0; j < rows; j++) {
      const y = 1 + (j + 0.5) * u,
        r = (right(y) - 10) / u,
        r0 = (right(Math.min(31, y + u)) - 10) / u,
        rt = (right(Math.max(1, y - u)) - 10) / u,
        glass = y < 4.4 || y > 30.2,
        rim = j === 0,
        head = y < 8,
        h = 1 - (y - 8) / 22.2;
      const n = Math.ceil(r) + 1,
        cap = (y - u < 4.4 && !glass) || j === rows - 1;
      for (let a = -n; a <= n; a++)
        for (let b = -n; b <= n; b++) {
          const d = Math.hypot(a, b);
          if (d > r) continue;
          if (!cap && d < Math.min(r, r0, rt) - 1.45) continue;
          if (glass && !rim) {
            if ((a + b + j) & 1) continue;
            const k = (u * (y > 30 ? 0.8 : 0.34)) / 30;
            out.push([(a * u) / 30, (16 - y) / 30, (b * u) / 30, k, k, k, y > 30 ? '#8a7a6a' : '#b9aa98', 0, [0, 0, 1, 0]]);
            continue;
          }
          if (rim) {
            out.push([(a * u) / 30, (16 - y) / 30, (b * u) / 30, u / 30, (u * 0.6) / 30, u / 30, '#b9aa98', 0, [0, 0, 1, 0]]);
            continue;
          }
          const col = head
            ? ['#EBDCB8', '#E6D5AE', '#F1E5C8'][(a * a + b * 3 + j + 99) % 3]
            : (a + b + j) & 1
              ? '#3d2318'
              : '#331c13';
          out.push([
            (a * u) / 30,
            (16 - y) / 30,
            (b * u) / 30,
            u / 30,
            u / 30,
            u / 30,
            col,
            0,
            [h, Math.atan2(b, a) / 6.2832 + 0.5, head ? 1 : 0, 0],
          ]);
        }
    }
    out.h = 1;
    return out;
  }
  function town(seed) {
    const g = Town.generate(seed),
      { N, SEA, DAY, colour } = Town,
      out = [],
      S = 1 / 30;
    const box = (x, y, z, w, h, d, c) => out.push([(x - N / 2) * S, (y - 5) * S, (z - N / 2) * S, w * S, h * S, d * S, c]);
    const split = (x, y, z, w, h, d, c, k = 2) => {
      for (let i = 0; i < k; i++)
        for (let j = 0; j < k; j++) box(x + ((i + 0.5) * w) / k, y + h / 2, z + ((j + 0.5) * d) / k, w / k, h, d / k, c);
    };
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const h = g.H[y * N + x],
          wet = h <= SEA,
          top = wet ? SEA - 0.15 : h;
        box(x + 0.5, (top + 0.65) / 2, y + 0.5, 1, top - 1.35, 1, wet ? DAY.sea[0] : h > SEA + 1 ? DAY.soil : DAY.stone);
        split(x, top - 0.35, y, 1, 0.35, 1, colour(g.tops[y * N + x]));
      }
    for (const o of g.objects) {
      const s = o.s || 1,
        m = (1 - s) / 2;
      split(o.x + m, o.z, o.y + m, s, o.h, s, colour(o.c));
      if (o.kind === 'win')
        for (const f of [-1, 1]) {
          box(o.x + 0.5 + f * 0.5, o.z + 0.55, o.y + 0.5, 0.06, 0.42, 0.34, DAY.window);
          box(o.x + 0.5, o.z + 0.55, o.y + 0.5 + f * 0.5, 0.34, 0.42, 0.06, DAY.window);
        }
    }
    out.h = 0.75;
    return out;
  }
  function dust(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = 0.012 + rnd() * 0.03;
      out.push([(rnd() - 0.5) * 11, (rnd() - 0.5) * 8, rnd() * 5 - 1, s, s, s, '#1a1f22']);
    }
    out.h = 1;
    return out;
  }
  function sheet(cols, rows) {
    const X = 0,
      Y = 1040,
      W = 760,
      H = 984;
    ax.fillStyle = '#fff';
    ax.fillRect(X, Y, W, H);
    ax.textAlign = 'left';
    ax.textBaseline = 'alphabetic';
    ax.fillStyle = '#17201D';
    ax.font = '500 74px Newsreader, Georgia, serif';
    ax.fillText('Matthew Hickey', X + 56, Y + 116);
    let y = Y + 176;
    for (const [a, b, c] of rows) {
      if (!b) {
        y += 14;
        ax.font = '600 25px Newsreader, Georgia, serif';
        ax.fillStyle = '#17201D';
        ax.fillText(a, X + 58, y);
        y += 16;
        ax.fillRect(X + 58, y, W - 116, 1.5);
        y += 34;
        continue;
      }
      ax.font = '400 21px Newsreader, Georgia, serif';
      ax.fillStyle = '#55605C';
      ax.fillText(a, X + 58, y);
      ax.font = '500 24px Newsreader, Georgia, serif';
      ax.fillStyle = '#17201D';
      ax.fillText(b, X + 196, y);
      if (c) {
        ax.font = '400 20px Newsreader, Georgia, serif';
        ax.fillStyle = '#55605C';
        ax.fillText(c, X + 196, y + 27);
        y += 25;
      }
      y += 33;
    }
    return slab(X, Y, W, H, cols, '#f3f3f0', 0.02);
  }

  function pack(gl, list, N) {
    const M = list.length,
      F = 15,
      f = new Float32Array(N * F),
      u8 = new Uint8Array(f.buffer);
    const order = list.map((b, i) => [b[1] + b[0] * 0.35 + rnd() * 0.35, i]).sort((a, b) => a[0] - b[0]);
    let last = -1;
    for (let i = 0; i < N; i++) {
      const j = Math.floor((i * M) / N),
        b = list[order[j][1]],
        show = j !== last;
      last = j;
      const o = i * F;
      f[o] = b[0];
      f[o + 1] = b[1];
      f[o + 2] = b[2];
      if (show) {
        f[o + 3] = b[3];
        f[o + 4] = b[4];
        f[o + 5] = b[5];
      }
      const n = parseInt(b[6].slice(1), 16),
        p = (o + 6) * 4;
      u8[p] = n >> 16;
      u8[p + 1] = (n >> 8) & 255;
      u8[p + 2] = n & 255;
      u8[p + 3] = b[7] ? 255 : 0;
      if (b[7]) for (let k = 0; k < 4; k++) f[o + 7 + k] = b[7][k];
      if (b[8]) for (let k = 0; k < 4; k++) f[o + 11 + k] = b[8][k];
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
    return buf;
  }

  // ---------- small matrix kit ----------
  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return o;
  };
  const persp = (f, a, n, z) => {
    const t = 1 / Math.tan(f / 2);
    return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, (2 * z * n) / (n - z), 0]);
  };
  const look = (e, c) => {
    const nz = (v) => {
        const l = Math.hypot(...v);
        return v.map((x) => x / l);
      },
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = nz(e.map((v, i) => v - c[i])),
      x = nz(cr([0, 1, 0], z)),
      y = cr(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dt(x, e), -dt(y, e), -dt(z, e), 1]);
  };
  const rot = (yaw, pitch) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      a = Math.cos(pitch),
      b = Math.sin(pitch);
    return new Float32Array([c, b * s, -a * s, 0, a, b, s, -b * c, a * c]);
  };

  const EYE = 10,
    FOV = 0.524,
    VH = 2 * EYE * Math.tan(FOV / 2);

  async function start(canvas, { images, rows }) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const prog = (v, f) => {
      const p = gl.createProgram();
      for (const [t, s] of [
        [gl.VERTEX_SHADER, v],
        [gl.FRAGMENT_SHADER, f],
      ]) {
        const x = gl.createShader(t);
        gl.shaderSource(x, s);
        gl.compileShader(x);
        if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x));
        gl.attachShader(p, x);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const a = gl.getActiveUniform(p, i).name;
        u[a] = gl.getUniformLocation(p, a);
      }
      return { p, u };
    };
    const main = prog(VS, FS),
      wall = prog(WV, WF),
      depth = prog(VS, DF);
    const small = innerWidth < 760;
    ax.drawImage(images.case, 0, 0, 1000, (1000 * images.case.height) / images.case.width);
    const caseH = Math.round((1000 * images.case.height) / images.case.width);

    const shapes = {
      name: word(['Matthew', 'Hickey'], small ? 170 : 270),
      case: slab(0, 0, 1000, caseH, small ? 44 : 66, null, 0.05),
      pint: pint(small ? 13 : 17),
      board: board(small ? 8 : 12),
      town: town(20261227),
      sheet: sheet(small ? 40 : 60, rows),
    };
    const COUNT = Math.max(...Object.values(shapes).map((s) => s.length));
    shapes.dust = dust(COUNT);
    const buf = {};
    for (const k in shapes) buf[k] = pack(gl, shapes[k], COUNT);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const SM = small ? 1024 : 2048,
      sh = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, sh);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [a, b] of [
      ['MIN_FILTER', 'LINEAR'],
      ['MAG_FILTER', 'LINEAR'],
      ['WRAP_S', 'CLAMP_TO_EDGE'],
      ['WRAP_T', 'CLAMP_TO_EDGE'],
      ['COMPARE_MODE', 'COMPARE_REF_TO_TEXTURE'],
      ['COMPARE_FUNC', 'LEQUAL'],
    ])
      gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + a], gl[b]);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sh, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const cube = [];
    for (const [n, u, v] of [
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [
        [-1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 0],
      ],
      [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, -1],
        [0, 1, 0],
        [1, 0, 0],
      ],
    ])
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ])
        cube.push(...[0, 1, 2].map((i) => (n[i] + u[i] * a + v[i] * b) / 2), ...n);
    const cb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW);
    const vaos = {},
      empty = gl.createVertexArray();
    const vao = (a, b) =>
      (vaos[a + b] ||= (() => {
        const v = gl.createVertexArray();
        gl.bindVertexArray(v);
        gl.bindBuffer(gl.ARRAY_BUFFER, cb);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        [a, b].forEach((k, s) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, buf[k]);
          let l = 2 + s * 5;
          for (const [n, t, nm, o] of [
            [3, gl.FLOAT, false, 0],
            [3, gl.FLOAT, false, 12],
            [4, gl.UNSIGNED_BYTE, true, 24],
            [4, gl.FLOAT, false, 28],
            [4, gl.FLOAT, false, 44],
          ]) {
            gl.enableVertexAttribArray(l);
            gl.vertexAttribPointer(l, n, t, nm, 60, o);
            gl.vertexAttribDivisor(l, 1);
            l++;
          }
        });
        return v;
      })());

    const L = (() => {
      const v = [-0.45, 0.72, 1.05],
        l = Math.hypot(...v);
      return v.map((x) => x / l);
    })();
    let dpr = Math.min(2, devicePixelRatio || 1),
      W = 0,
      H = 0,
      asp = 1,
      slow = 0,
      lastT = 0;
    const size = () => {
      W = Math.round(canvas.clientWidth * dpr);
      H = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      asp = W / H;
    };
    const KIND = { pint: 2, board: 3, case: 4, dust: 5 };

    // where each thing sits, for a wide or a tall window
    function pose(k, T, m) {
      const vw = VH * asp,
        tall = asp < 0.9,
        sway = [m[0] * 0.22, -m[1] * 0.12],
        s = shapes[k];
      const fit = (h, w) => Math.min((h * VH) / s.h, w * vw);
      const at = tall ? [0, VH * 0.19, 0] : [vw * 0.2, VH * 0.01, 0];
      if (k === 'dust') return { off: [0, 0, 0], sc: 1, R: rot(T * 0.04, 0) };
      if (k === 'name')
        return {
          off: [tall ? 0 : -vw * 0.0, VH * (tall ? 0.12 : 0.07), 0],
          sc: fit(tall ? 0.5 : 0.7, 0.9),
          R: rot(sway[0] * 0.8, sway[1] * 0.8),
        };
      if (k === 'case')
        return {
          off: at,
          sc: fit(tall ? 0.5 : 0.74, tall ? 0.86 : 0.5),
          R: rot(-0.32 + Math.sin(T * 0.5) * 0.1 + sway[0], 0.1 + sway[1]),
        };
      if (k === 'pint') return { off: at, sc: fit(tall ? 0.46 : 0.7, 2), R: rot(T * 0.22, 0.13 + sway[1]) };
      if (k === 'board')
        return { off: at, sc: fit(tall ? 0.5 : 0.74, tall ? 0.92 : 0.54), R: rot(-0.3 + sway[0], 0.06 + sway[1]) };
      if (k === 'town')
        return {
          off: [at[0], at[1] - VH * 0.03, 0],
          sc: tall ? vw * 0.74 : Math.min(VH * 0.84, vw * 0.46),
          R: rot(-0.785 + Math.sin(T * 0.25) * 0.5 + sway[0], 0.6 + sway[1]),
        };
      return { off: at, sc: fit(tall ? 0.5 : 0.74, tall ? 0.66 : 0.4), R: rot(-0.36 + sway[0], 0.1 + sway[1]) };
    }

    // a, b: shape names. t: 0 to 1 between them. m: pointer, -1 to 1.
    function draw({ a, b, t, bgA, bgB, time, settle, m, push }) {
      size();
      const dt = time - lastT;
      lastT = time; // drop resolution if frames run long
      if (dt > 0.028 && dt < 0.2) {
        if (++slow > 40 && dpr > 1) {
          dpr = Math.max(1, dpr * 0.75);
          slow = 0;
        }
      } else slow = Math.max(0, slow - 1);
      const vw = VH * asp,
        A = pose(a, time, m),
        B = pose(b, time, m),
        deep = (k) => (k === 'name' ? (asp < 0.9 ? -0.13 : -0.42) : k === 'dust' ? -1.6 : -1.5),
        back = deep(a) + (deep(b) - deep(a)) * t - Math.sin(Math.PI * t) * 1.1;
      const VP = mul(persp(FOV, asp, 0.5, 40), look([m[0] * 0.35, m[1] * -0.2, EYE], [0, 0, 0]));
      const e = Math.max(vw, VH) * 0.5 + 1.4,
        c = [0, 0, 0],
        LV = look(
          L.map((x) => x * 9),
          c,
        ),
        O = new Float32Array([1 / e, 0, 0, 0, 0, 1 / e, 0, 0, 0, 0, -1 / 9, 0, 0, 0, -1, 1]),
        LP = mul(O, LV);
      const set = (P) => {
        const u = P.u;
        gl.useProgram(P.p);
        gl.uniformMatrix4fv(u.VP, false, P === depth ? LP : VP);
        if (u.LP) gl.uniformMatrix4fv(u.LP, false, LP);
        gl.uniform1f(u.time, time);
        gl.uniform1f(u.t, t);
        gl.uniform1f(u.settle, settle);
        gl.uniform1f(u.push, push);
        gl.uniform2f(u.ptr, (m[0] * vw) / 2, (-m[1] * VH) / 2);
        gl.uniform3fv(u.offA, A.off);
        gl.uniform3fv(u.offB, B.off);
        gl.uniform1f(u.scA, A.sc);
        gl.uniform1f(u.scB, B.sc);
        gl.uniformMatrix3fv(u.RA, false, A.R);
        gl.uniformMatrix3fv(u.RB, false, B.R);
        gl.uniform1i(u.kA, KIND[a] || 0);
        gl.uniform1i(u.kB, KIND[b] || 0);
      };
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.bindVertexArray(vao(a, b));
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, SM, SM);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      set(depth);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, COUNT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sh);
      set(main);
      gl.uniform1i(main.u.art, 0);
      gl.uniform1i(main.u.sh, 1);
      gl.uniform3fv(main.u.L, L);
      gl.uniform1f(main.u.eye, EYE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, COUNT);
      gl.useProgram(wall.p);
      gl.bindVertexArray(empty);
      gl.disable(gl.CULL_FACE);
      const w = wall.u;
      gl.uniformMatrix4fv(w.VP, false, VP);
      gl.uniformMatrix4fv(w.LP, false, LP);
      gl.uniform1f(w.back, back);
      gl.uniform1i(w.sh, 1);
      gl.uniform3fv(w.bgA, rgb(bgA));
      gl.uniform3fv(w.bgB, rgb(bgB));
      gl.uniform2f(w.from, B.off[0], B.off[1]);
      gl.uniform1f(w.t, t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    return { draw, count: COUNT };
  }
  return { start };
})();
