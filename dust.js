/* The landing picture: portrait, words and wall, lit by one lamp. As `pull` goes 0 to 1 they
   crumble into dust and stream into the lens. Drawn in WebGL so every grain can move. */
const Dust = (() => {
  const cv = document.querySelector('#dust'), gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const phone = matchMedia('(max-width: 760px)').matches;
  const P = { w: 736, h: 1104, cx: 306, cy: 470, ring: 74, glass: 42 }; // where the lens is inside portrait.jpg
  const common = `#version 300 es
  precision highp float; precision highp int;
  uniform vec2 view, lens, lens0, lamp; uniform float s, s0, pull, lampR, lampOn, t, dpr, hole;
  const vec2 C = vec2(${P.cx}., ${P.cy}.); const float LIFE = .42;
  float h(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fray(vec2 p){ return n(p*.02)*.42 + n(p*.075)*.26 + n(p*.6)*.32; }
  // when each spot lets go: words first, nearest the lens; then the figure, from the outside in
  float relText(vec2 p){ return .03 + .27*clamp(distance(p, lens0)/length(view), 0., 1.) + .15*fray(p); }
  float relPhoto(vec2 q){ return .14 + .30*(1. - smoothstep(60., 620., distance(q, C))) + .13*fray(q); }
  float spot(vec2 p){ float d = distance(p, lamp)/lampR; return exp(-d*d*1.5)*lampOn; }
  vec3 lit(vec3 c, float l){ float g = dot(c, vec3(.3,.59,.11)); return mix(vec3(g), c, .22 + .46*min(l, 1.)) * (.13 + .22*lampOn + 1.05*l) * mix(vec3(1.), vec3(1.05,1.,.93), l); }
  float frame(vec2 q){ return smoothstep(0., 150., q.x)*smoothstep(736., 640., q.x)*smoothstep(0., 90., q.y)*smoothstep(1104., 880., q.y); }
  `;
  const make = (vs, fs) => {
    const p = gl.createProgram();
    for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(k); gl.shaderSource(o, common + src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    ['a', 'c'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const solid = make('void main(){ vec2 v = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(v, 0., 1.); }', `
  uniform sampler2D photo, words; uniform float turn, ext, act; out vec4 o;
  // the lens can be turned by hand: the engraved ring goes round, and the barrel slides out (ext > 0) or in (ext < 0)
  const float F = 73.; const vec2 S = vec2(736., 1104.);
  vec3 lensAt(vec2 q, vec3 im, float px, out float cover){
    float e = max(ext, 0.), k = 1. + .2*e + .2*min(ext, 0.); vec2 off = vec2(-25., 35.)*e, d = (q - C - off)/k; float r = length(d), a = atan(d.y, d.x), base = distance(q, C);
    im *= 1. - .62*e*(1. - smoothstep(F*k - 4., F*k + 30., distance(q, C + off*1.12 + vec2(3., 6.)*e)));       // its shadow falls on the hand and the face
    vec2 up = normalize(vec2(-.35, -1.));
    if (e > .001) for (int i = 1; i <= 36; i++) {                                                            // the side of the barrel, found from the front backwards
      float z = 1. - float(i)/36.; vec2 v = q - C - off*z; float R = F*.975*(1. + .2*e*z), dv = length(v);
      if (dv < R) { float b = atan(v.y, v.x) - turn, li = max(dot(v/dv, up), 0.), side = max(dot(v/dv, vec2(.8, -.6)), 0.);
        float grip = smoothstep(.16, .2, z)*(1. - smoothstep(.72, .76, z)), rib = .5 + .5*sin(b*84.);
        vec3 m = vec3(.12,.13,.15) + vec3(.42,.43,.46)*pow(li, 3.)*.75 + vec3(.50,.40,.30)*pow(side, 4.)*.7; m *= mix(1., .35 + .95*rib, grip); m += .12*(1. - smoothstep(.0, .03, abs(z - .8)));
        im = mix(im, m, smoothstep(R, R - px, dv)); break; } }
    if (ext < -.001) { float th = .5 + .5*sin(base*2.6), tube = smoothstep(F - 3., F - 3. - px, base);           // drawn in: the threaded wall of the tube shows
      vec3 w = vec3(.035,.04,.048)*(.6 + .8*th) + .16*pow(max(dot((q - C)/max(base, 1.), -up), 0.), 3.)*th; im = mix(im, w, tube); }
    vec2 qs = C + d; float cs = cos(turn), sn = sin(turn); vec2 qr = C + vec2(cs*d.x + sn*d.y, -sn*d.x + cs*d.y);
    vec3 still = texture(photo, qs/S).rgb, moving = textureLod(photo, qs/S, 3.4).rgb + texture(photo, qr/S).rgb - textureLod(photo, qr/S, 3.4).rgb; // light stays, engraving turns
    vec3 f = mix(still, max(moving, 0.), smoothstep(38., 40., r)*(1. - smoothstep(62., 65., r))*smoothstep(0., .02, abs(sin(turn*.5))));
    float b = (a - turn)/6.28318*72., near = abs(fract(b + .5) - .5)*6.28318/72.*r, big = step(abs(mod(floor(b + .5), 6.)), .5);
    f += vec3(.62,.60,.55)*act*smoothstep(.42 + px, .42, near)*smoothstep(mix(62.5, 59.5, big), mix(63., 60., big), r)*(1. - smoothstep(66.5, 67., r));       // the distance scale
    f *= 1. + .25*min(ext, 0.); float in_ = smoothstep(F, F - 1.2*px/k, r); if (abs(ext) < .001) in_ *= 1. - smoothstep(66., 69., r);
    cover = max(in_, e > .001 || ext < -.001 ? smoothstep(F, F - px, base) : 0.); return mix(im, f, in_);
  }
  void main(){
    vec2 p = vec2(gl_FragCoord.x, view.y*dpr - gl_FragCoord.y)/dpr, q = (p - lens)/s + C; float l = spot(p), far = distance(q, C);
    vec3 wall = lit(vec3(.085,.10,.125), l*1.1) * (.86 + .28*fray(p*.35)) * (1. - smoothstep(.25, .75, pull));
    float in_ = frame(q), keep = 1. - smoothstep(72., 74.5, far), r = relPhoto(q);
    float alive = max(1. - smoothstep(r - .012, r + .012, pull), keep);
    float cover = 0.; vec3 im = texture(photo, q/S).rgb; if (act > .001 || abs(ext) > .001) { im = lensAt(q, im, 1./(s*dpr), cover); keep = max(keep, cover); alive = max(alive, cover); } vec3 col = lit(im*im*.55 + im*.5, l);
    col += vec3(1.,.86,.66)*dot(im, vec3(.4))*smoothstep(r - .05, r, pull)*(1. - keep)*.8;              // the edge glows as it goes
    col = mix(wall, col, alive*max(in_, keep)*step(0., min(q.x, q.y)));
    vec4 w = texture(words, p/view); float rt = relText(p), aw = w.a*(1. - smoothstep(rt - .01, rt + .01, pull));
    vec3 wc = w.rgb/max(w.a, .001); col = mix(col, wc*mix(.0, .84 + .3*l, lampOn), aw);
    float g = hole*(1. - smoothstep(${P.glass - 1}., ${P.glass}., far));
    o = vec4(col, 1.)*(1. - g);
  }`);
  const grains = make(`
  layout(location=0) in vec4 a; layout(location=1) in vec4 c; uniform float grain; out vec4 v;
  void main(){
    bool ph = a.z < .5, mote = a.z > 1.5; float r = a.w; vec2 home = ph ? lens + (a.xy - C)*s : a.xy*(mote ? view : vec2(1.));
    float rel = mote ? .1 + .4*r : ph ? relPhoto(a.xy) : relText(a.xy), k = (pull - rel)/LIFE; v = vec4(0.); gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.;
    if (k >= 1. || (k <= 0. && !mote)) return; k = max(k, 0.);
    if (mote) home += vec2(sin(t*.13 + r*50.), cos(t*.1 + r*90.))*26. + vec2(0., sin(t*.05 + r*20.)*30.);
    float m = min(view.x, view.y), e = pow(k, 2.3), l = spot(home);
    // lift off gently, drift on slow air, then get caught by the turn of the lens
    vec2 air = vec2(n(home*.007 + vec2(t*.10, 3.)) - .5, n(home*.007 + vec2(9., t*.08)) - .5) + .35*(vec2(h(a.xy + 1.7), h(a.xy + 5.1)) - .5);
    vec2 d = home + air*m*.42*sin(3.1416*min(1., k*1.05))*(1. - e) - lens; float ang = 2.9*pow(k, 1.9)*(.8 + .4*r), R = 1. - e;
    vec2 p = lens + mat2(cos(ang), sin(ang), -sin(ang), cos(ang))*d*R; float near = length(p - lens)/(s*${P.glass}.);
    float size = mote ? .8 + 1.5*r*r : mix((ph ? grain*s : grain)*1.2, .65 + 1.0*r*r*r, smoothstep(0., .22, k));
    vec3 col = mote ? vec3(1.,.93,.82)*(.07 + .8*l) : ph ? lit(c.rgb*c.rgb*.55 + c.rgb*.5, l) : c.rgb*(.84 + .3*l);
    float g = dot(col, vec3(.33)); col = mix(col, vec3(1.,.90,.74)*(g*1.35 + .24), smoothstep(.06, .6, k));  // dust turns to light
    v = vec4(col, (mote ? .7 : 1.)*smoothstep(.05, .5, near)*mix(1., .35 + .65*r, smoothstep(0., .3, k)));
    gl_Position = vec4(p/view*2. - 1., 0., 1.); gl_Position.y *= -1.; gl_PointSize = max(1., size*dpr);
  }`, `
  in vec4 v; out vec4 o; void main(){ float d = length(gl_PointCoord - .5), m = smoothstep(.55, .3, d); o = vec4(v.rgb*v.a*m, v.a*m*.55); }`);

  const tex = unit => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return x; };
  tex(0); tex(1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const bA = gl.createBuffer(), bC = gl.createBuffer(); let count = 0, photoG = null, textG = null, W = 1, H = 1, D = 1;
  const step = phone ? 2.3 : 1.55, wordStep = phone ? 1 : 1.05;
  function upload() {
    const sets = [photoG, textG].filter(Boolean), motes = phone ? 60 : 170, N = sets.reduce((a, g) => a + g.n, motes), a = new Float32Array(N * 4), c = new Uint8Array(N * 4); let i = 0;
    for (const g of sets) { a.set(g.a, i * 4); c.set(g.c, i * 4); i += g.n; }
    for (; i < N; i++) a.set([Math.random(), Math.random(), 2, Math.random()], i * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bC); gl.bufferData(gl.ARRAY_BUFFER, c, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 0, 0); count = N;
  }
  const pack = (a, c) => ({ n: a.length / 4, a, c });
  const img = new Image(); img.onload = () => {
    gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const k = document.createElement('canvas'); k.width = P.w; k.height = P.h; const g = k.getContext('2d'); g.drawImage(img, 0, 0, P.w, P.h); const d = g.getImageData(0, 0, P.w, P.h).data, a = [], c = [];
    for (let y = 0; y < P.h; y += step) for (let x = 0; x < P.w; x += step) {
      const px = x + Math.random() * step, py = y + Math.random() * step; if (Math.hypot(px - P.cx, py - P.cy) < P.ring) continue;
      const j = (Math.min(P.h - 1, py | 0) * P.w + Math.min(P.w - 1, px | 0)) * 4, lum = (d[j] + d[j + 1] + d[j + 2]) / 765, edge = Math.min(1, px / 150, (P.w - px) / 96, py / 90, (P.h - py) / 224);
      if (Math.random() > (.12 + lum * 5) * edge) continue; a.push(px, py, 0, Math.random()); c.push(d[j], d[j + 1], d[j + 2], 255);
    }
    photoG = pack(a, c); upload();
  }; img.src = 'assets/portrait.jpg?v=202612310038';

  // copy the real page text, letter by letter, so the dust starts exactly where the words are
  function words(root) {
    const k = document.createElement('canvas'); k.width = Math.round(W * D); k.height = Math.round(H * D); const g = k.getContext('2d', { willReadFrequently: true }); g.scale(D, D);
    const o = cv.getBoundingClientRect(), walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let nd; (nd = walk.nextNode());) {
      const st = getComputedStyle(nd.parentElement); g.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; g.fillStyle = st.getPropertyValue('--tone') || '#f1f0ec'; g.textBaseline = 'alphabetic';
      for (let i = 0; i < nd.length; i++) { const ch = nd.data[i]; if (!ch.trim()) continue; range.setStart(nd, i); range.setEnd(nd, i + 1); const b = range.getBoundingClientRect(), m = g.measureText(ch); g.fillText(ch, b.left - o.left, b.top - o.top + (b.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent); }
    }
    root.querySelectorAll('svg').forEach(v => { const b = v.getBoundingClientRect(), vb = v.viewBox.baseVal; g.save(); g.translate(b.left - o.left, b.top - o.top); g.scale(b.width / vb.width, b.height / vb.height); g.fillStyle = '#f4f4f1'; v.querySelectorAll('path').forEach(p => g.fill(new Path2D(p.getAttribute('d')), 'evenodd')); g.restore(); });
    const d = g.getImageData(0, 0, k.width, k.height).data, a = [], c = [];
    for (let y = 0; y < H; y += wordStep) for (let x = 0; x < W; x += wordStep) { const px = x + Math.random() * wordStep, py = y + Math.random() * wordStep, j = (Math.min(k.height - 1, py * D | 0) * k.width + Math.min(k.width - 1, px * D | 0)) * 4; if (d[j + 3] < 90) continue; a.push(px, py, 1, Math.random()); c.push(d[j], d[j + 1], d[j + 2], 255); }
    textG = pack(a, c); gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, k); upload();
  }
  return {
    P, get count() { return count; },
    layout(w, h, root) { W = w; H = h; D = Math.min(devicePixelRatio, 2); cv.width = Math.round(W * D); cv.height = Math.round(H * D); gl.viewport(0, 0, cv.width, cv.height); words(root); },
    draw(q) {
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      for (const pr of q.still ? [solid] : [solid, grains]) {
        const u = pr.u; gl.useProgram(pr.p); gl.uniform2f(u.view, W, H); gl.uniform2f(u.lens, q.x, q.y); gl.uniform2f(u.lens0, q.x0, q.y0); gl.uniform2f(u.lamp, q.lx, q.ly);
        for (const [n, v] of [['s', q.s], ['pull', q.pull], ['lampR', q.lr], ['lampOn', q.on], ['t', q.t], ['dpr', D], ['hole', q.hole], ['turn', q.turn || 0], ['ext', q.ext || 0], ['act', q.act || 0], ['grain', pr === grains ? step : 0]]) if (u[n]) gl.uniform1f(u[n], v);
        if (pr === solid) { gl.uniform1i(u.photo, 0); gl.uniform1i(u.words, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); } else gl.drawArrays(gl.POINTS, 0, count);
      }
    }
  };
})();
