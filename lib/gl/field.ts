/**
 * Page ground: one fixed full-viewport raw-WebGL quad that matches the carterogunsola.com "paper stock" grammar
 * (see plans/revamp/BACKGROUND-RESEARCH.md): flat CSS --bg underneath, faint 45° halftone lattice, fibre tooth,
 * and a pointer wake that lights whole cells then winks them off. No glitter dump, no cursor spotlight.
 *
 * - Canvas is transparent ink over --bg; theme switch is a uniform change only.
 * - Wake: decaying stroke samples (~0.55–0.85 s). Cells switch on against per-cell thresholds; fibre tooth
 *   scintillates in the swept region (the quiet "glisten"). Click adds soft expanding rings.
 * - One rAF loop that sleeps when idle. Reduced motion / Save-Data / coarse pointers: static draw once.
 * Loaded after first paint from components/bg-field.tsx.
 */

const MAX_PTS = 32;
const MAX_RINGS = 3;
/** css px between lattice neighbours. Template buffer pitch is ~6; 10 keeps the screen readable on ordinary monitors without looking stamped. */
const CELL = 10;
const PARALLAX = 0.06;

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uScale;
uniform float uTime;
uniform vec3 uInk;
uniform vec3 uA;        // x resting lattice, y wake lattice, z rare fleck
uniform float uScroll;
uniform vec2 uView;
uniform float uCount;
uniform vec4 uPts[${MAX_PTS}];
uniform vec3 uSheen;             // kept for API; strength driven near zero (no spotlight)
uniform vec4 uRing[${MAX_RINGS}];
uniform float uBand;             // unused (< 0); reserved so uniforms stay stable

float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){
  vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
}

void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uScale;
  vec2 sp=p+vec2(0.,uScroll);
  // 45° print screen — the carterogunsola paper lattice (reads as diamonds only when overdriven).
  mat2 R=mat2(0.7071,0.7071,-0.7071,0.7071);
  vec2 hp=R*sp/${CELL.toFixed(1)};
  vec2 cid=floor(hp);
  vec2 cf=fract(hp)-0.5;
  float d=length(cf);
  float aa=0.9/${CELL.toFixed(1)};
  vec2 cpx=((cid+0.5)*${CELL.toFixed(1)})*R-vec2(0.,uScroll);

  // Paper tooth + mottle (slow). Wake remaps this for the quiet glisten.
  float tooth=vnoise(sp*vec2(0.9,1.15)*0.55+uTime*0.01);
  float mottle=vnoise(cid*0.11+vec2(uTime*0.012,-uTime*0.008));
  float rb=mix(0.08,0.22,mottle);

  float e=0.;
  if(uCount>0.5){
    for(int i=0;i<${MAX_PTS};i++){
      if(float(i)>=uCount)break;
      vec4 q=uPts[i];
      vec2 dd=cpx-q.xy;
      e+=q.z*exp(-dot(dd,dd)*q.w);
    }
  }
  for(int i=0;i<${MAX_RINGS};i++){
    vec4 r=uRing[i];
    if(r.w<0.001)continue;
    float rr=(length(cpx-r.xy)-r.z)/36.;
    e+=r.w*exp(-rr*rr)*0.85;
  }
  e=1.-exp(-e*1.2);

  float hc=hash(cid);
  // Resting screen: barely there (dark especially). Swells a touch under wake tone.
  float rad=rb+e*0.1;
  float dotB=smoothstep(rad+aa,rad-aa,d);
  float a=uA.x*(0.7+0.3*mottle)*dotB;

  // Fibre scintillation in the wake — this is the glisten, not sparkles.
  float fibre=max(tooth-0.55,0.);
  a+=fibre*0.04*(0.15+0.85*e);
  a+=uA.x*dotB*e*0.35;

  // Discrete wake cells (template: hash threshold, wink off with energy).
  float lit=smoothstep(hc*0.85+0.06,hc*0.85+0.35,e);
  float rw=mix(0.16,0.28,min(e,1.));
  float dotW=smoothstep(rw+aa,rw-aa,d);
  a+=uA.y*lit*dotW;

  // Rare single-pixel flecks (paper fibres), not twinkling glitter.
  float fleck=step(0.992,hash(cid+41.3))*smoothstep(0.1,0.,d);
  a+=uA.z*fleck*(0.35+0.65*e);

  // Tiny sheen lift of existing dots only when the uniform is driven (normally ~0).
  vec2 sd=p-uSheen.xy;
  float sh=uSheen.z*exp(-dot(sd,sd)/(280.*280.));
  a+=uA.x*dotB*0.35*sh;

  // Keep uBand referenced so the linker does not strip it on some drivers.
  a+=uBand*0.0;

  a=clamp(a,0.,0.38);
  gl_FragColor=vec4(uInk*a,a);
}`;

export type FieldEnv = {
  /** Animate with the pointer. False draws the static pattern once. */
  animated: boolean;
  /** Called when the canvas is drawn for the first time (fade it in). */
  onLive: () => void;
  /** Called when WebGL is unavailable or lost (switch to the CSS fallback). */
  onFail: () => void;
};

export type Field = {
  setAnimated(on: boolean): void;
  dispose(): void;
};

type Sample = { x: number; y: number; t0: number; life: number; w: number; inv: number };
type Ring = { x: number; y: number; t0: number };

const INTERACTIVE = "a[href],button:not(:disabled),input,select,textarea,summary,label,[role=button],[role=tab],[role=option],[data-no-fx]";
const QUIET = ".paper,.cab,.cv-root,[data-no-fx]";

export function startField(canvas: HTMLCanvasElement, env: FieldEnv): Field | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT);
  const fs = sh(gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram()!;
  if (!vs || !fs) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const U = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = U("uRes"),
    uScale = U("uScale"),
    uTime = U("uTime"),
    uInk = U("uInk"),
    uA = U("uA"),
    uScroll = U("uScroll");
  const uView = U("uView"),
    uCount = U("uCount"),
    uPts = U("uPts[0]"),
    uSheen = U("uSheen"),
    uRing = U("uRing[0]"),
    uBand = U("uBand");

  const ptsBuf = new Float32Array(MAX_PTS * 4);
  const ringBuf = new Float32Array(MAX_RINGS * 4);
  const samples: Sample[] = [];
  const rings: Ring[] = [];

  let animated = env.animated;
  let scale = 1;
  let scaleCap = 1;
  let vw = innerWidth;
  let vh = innerHeight;
  let time = 0;
  let live = false;
  let disposed = false;
  let raf = 0;
  let last = 0;
  let prevNow = 0;
  let slow = 0;
  let resizeT = 0;
  let scrollY = 0;
  let px = 0,
    py = 0,
    lx = 0,
    ly = 0,
    lt = 0,
    seen = false;
  let sx = 0,
    sy = 0,
    sStr = 0,
    lastMove = 0;
  let hot = false;
  let coarse = false;
  let capMs = 0;
  let capCheck = 0;

  const ink = () => (document.documentElement.getAttribute("data-theme") === "light" ? LIGHT : DARK);

  function resize() {
    vw = innerWidth;
    vh = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    scale = dpr * scaleCap;
    const w = Math.max(1, Math.round(vw * scale));
    const h = Math.max(1, Math.round(vh * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl!.viewport(0, 0, w, h);
  }

  function draw() {
    if (disposed) return;
    const th = ink();
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.uniform2f(uRes, canvas.width, canvas.height);
    gl!.uniform1f(uScale, canvas.width / vw);
    gl!.uniform1f(uTime, time);
    gl!.uniform3fv(uInk, th.ink);
    gl!.uniform3fv(uA, th.a);
    gl!.uniform1f(uScroll, animated && !coarse ? scrollY * PARALLAX : 0);
    gl!.uniform2f(uView, vw, vh);
    gl!.uniform1f(uCount, samples.length);
    gl!.uniform4fv(uPts, ptsBuf);
    // Sheen strength capped very low: template has no cursor spotlight.
    gl!.uniform3f(uSheen, sx, sy, sStr * 0.22);
    gl!.uniform4fv(uRing, ringBuf);
    gl!.uniform1f(uBand, -1);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (!live) {
      live = true;
      env.onLive();
    }
  }

  function loop(now: number) {
    raf = 0;
    if (disposed || document.hidden) return;
    if (now - capCheck > 1000) {
      capCheck = now;
      capMs = document.querySelector(".hero[data-gl]") ? 33 : 0;
    }
    if (capMs && now - last < capMs - 2) {
      raf = requestAnimationFrame(loop);
      return;
    }
    const dt = Math.min(0.05, (now - (last || now - 16)) / 1000);
    const interval = now - (prevNow || now);
    prevNow = now;
    last = now;
    time += dt;

    if (interval > (capMs ? 48 : 26)) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 40 && scaleCap > 0.6) {
      scaleCap = Math.max(0.6, scaleCap * 0.78);
      slow = 0;
      resize();
    }

    let n = 0;
    for (let i = samples.length - 1; i >= 0; i--) if (now - samples[i].t0 >= samples[i].life) samples.splice(i, 1);
    for (const s of samples) {
      const k = 1 - (now - s.t0) / s.life;
      ptsBuf[n * 4] = s.x;
      ptsBuf[n * 4 + 1] = s.y;
      ptsBuf[n * 4 + 2] = s.w * Math.pow(k, 1.6);
      ptsBuf[n * 4 + 3] = s.inv;
      n++;
    }
    for (let i = rings.length - 1; i >= 0; i--) if (now - rings[i].t0 > 1150) rings.splice(i, 1);
    ringBuf.fill(0);
    rings.forEach((r, i) => {
      const age = (now - r.t0) / 1000;
      ringBuf[i * 4] = r.x;
      ringBuf[i * 4 + 1] = r.y;
      ringBuf[i * 4 + 2] = age * 880;
      ringBuf[i * 4 + 3] = Math.pow(Math.max(0, 1 - age / 1.15), 1.5);
    });

    const moving = now - lastMove < 140;
    sx += (px - sx) * (1 - Math.exp(-dt * 6));
    sy += (py - sy) * (1 - Math.exp(-dt * 6));
    sStr += ((moving && !hot ? 1 : 0) - sStr) * (1 - Math.exp(-dt * (moving ? 10 : 3.5)));

    const busy =
      samples.length > 0 || rings.length > 0 || sStr > 0.02 || moving || Math.abs(px - sx) + Math.abs(py - sy) > 0.5;
    if (!busy) sStr = 0;
    draw();
    if (busy) raf = requestAnimationFrame(loop);
    else {
      last = 0;
      prevNow = 0;
      slow = 0;
    }
  }

  function kick() {
    if (!animated || raf || disposed || document.hidden) return;
    raf = requestAnimationFrame(loop);
  }

  function once() {
    if (disposed) return;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      draw();
    });
  }

  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch" || !animated) return;
    const now = performance.now();
    px = e.clientX;
    py = e.clientY;
    hot = !!(e.target as Element | null)?.closest?.(QUIET);
    if (!seen) {
      seen = true;
      sx = lx = px;
      sy = ly = py;
      lt = now;
      return;
    }
    if (hot) {
      lx = px;
      ly = py;
      lt = now;
      lastMove = now;
      kick();
      return;
    }
    const dx = px - lx;
    const dy = py - ly;
    const dist = Math.hypot(dx, dy);
    const dtMs = Math.max(1, now - lt);
    const speed = dist / dtMs;
    if (dist < 1.5) return;
    const f = Math.min(speed / 1.4, 1);
    const w = 0.35 + 0.5 * f;
    const life = 550 + 280 * f;
    const r = 58 + 48 * f;
    const inv = 1 / (r * r);
    const steps = Math.min(8, Math.max(1, Math.ceil(dist / 30)));
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      samples.push({ x: lx + dx * k, y: ly + dy * k, t0: now - (1 - k) * dtMs, life, w, inv });
    }
    if (samples.length > MAX_PTS) samples.splice(0, samples.length - MAX_PTS);
    lx = px;
    ly = py;
    lt = now;
    lastMove = now;
    kick();
  };
  const onDown = (e: PointerEvent) => {
    if (!animated || e.button !== 0 || e.pointerType === "touch") return;
    const t = e.target as Element | null;
    if (t?.closest?.(INTERACTIVE) || t?.closest?.(QUIET)) return;
    if (rings.length >= MAX_RINGS) rings.shift();
    rings.push({ x: e.clientX, y: e.clientY, t0: performance.now() });
    kick();
  };
  const onLeave = () => {
    lastMove = 0;
    kick();
  };
  const onScroll = () => {
    scrollY = window.scrollY;
    if (!animated || coarse) return;
    if (raf) return;
    kick();
  };
  const onResize = () => {
    clearTimeout(resizeT);
    resizeT = window.setTimeout(() => {
      resize();
      once();
    }, 120);
  };
  const onVis = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      prevNow = 0;
    } else once();
  };
  const mo = new MutationObserver(once);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  const onLost = (e: Event) => {
    e.preventDefault();
    teardown();
    env.onFail();
  };

  function bind() {
    coarse = !matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (animated && !coarse) {
      addEventListener("pointermove", onMove, { passive: true });
      addEventListener("pointerdown", onDown, { passive: true });
      addEventListener("scroll", onScroll, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    }
  }
  function unbind() {
    removeEventListener("pointermove", onMove);
    removeEventListener("pointerdown", onDown);
    removeEventListener("scroll", onScroll);
    document.documentElement.removeEventListener("pointerleave", onLeave);
  }

  function teardown() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    clearTimeout(resizeT);
    unbind();
    removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVis);
    canvas.removeEventListener("webglcontextlost", onLost);
    mo.disconnect();
    gl!.getExtension("WEBGL_lose_context")?.loseContext();
  }

  canvas.addEventListener("webglcontextlost", onLost);
  addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVis);
  scrollY = window.scrollY;
  bind();
  resize();
  draw();

  return {
    setAnimated(on) {
      if (on === animated || disposed) return;
      unbind();
      animated = on;
      samples.length = 0;
      rings.length = 0;
      sStr = 0;
      bind();
      once();
    },
    dispose: teardown,
  };
}

// a = [resting lattice, wake lattice, fleck]. Tuned to carterogunsola paper stock: dark nearly invisible at rest,
// light theme shows a clearer dotted tooth; wake lifts discrete cells without glitter.
const DARK = { ink: new Float32Array([0.97, 0.97, 0.97]), a: new Float32Array([0.018, 0.09, 0.06]) };
const LIGHT = { ink: new Float32Array([0.14, 0.11, 0.04]), a: new Float32Array([0.055, 0.12, 0.08]) };
