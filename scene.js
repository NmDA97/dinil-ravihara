// The inside of the camera, lit and photographed like a real object.
// Light travels along -z: lens barrel (0 to -6), mirror box (-6 to -10), shutter, sensor.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const small = matchMedia('(max-width: 760px)').matches;
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#inside'), powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
const cam = new THREE.PerspectiveCamera(55, 1, .04, 30);
const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, HALF = Math.PI / 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), seg = (p, a, b) => clamp((p - a) / (b - a)), ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const add = (g, m, x = 0, y = 0, z = 0, parent = scene, sh = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = sh; parent.add(o); return o; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---- surfaces ---- */
function texture(draw, rx, ry, n = 512) {
  const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
}
const speckle = (g, n) => { const d = g.createImageData(n, n); for (let i = 0; i < d.data.length; i += 4) { const v = 120 + (rnd() - .5) * 150 * (rnd() > .7 ? 1 : .4); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); g.globalAlpha = .5; g.filter = 'blur(1px)'; g.drawImage(g.canvas, 0, 0); };
const worn = (g, n) => { g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, n, n); for (let i = 0; i < 260; i++) { const v = 90 + rnd() * 130; g.strokeStyle = `rgba(${v},${v},${v},${.05 + rnd() * .3})`; g.lineWidth = .4 + rnd(); g.beginPath(); const x = rnd() * n, y = rnd() * n, a = rnd() * TAU, l = 8 + rnd() * 90; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } for (let i = 0; i < 40; i++) { const x = rnd() * n, y = rnd() * n, r = 20 + rnd() * 80, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rnd() > .5 ? 210 : 70},0,0,.16)`); q.addColorStop(1, 'rgba(120,120,120,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } };
const brushed = (g, n) => { for (let y = 0; y < n; y++) { const v = 110 + rnd() * 90; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, n, 1); } };
const std = o => new THREE.MeshStandardMaterial(o);
const paint = std({ color: 0x0f0f10, roughness: .74, metalness: .15, bumpMap: texture(speckle, 5, 5), bumpScale: .9 });       // crinkled black paint
const satin = std({ color: 0x141416, roughness: .62, metalness: .85, roughnessMap: texture(worn, 1.5, 1.5) });                   // anodised black
const ribs = std({ color: 0x0c0c0d, roughness: .68, metalness: .35 });
const steel = std({ color: 0xa9a7a2, roughness: .5, metalness: 1, roughnessMap: texture(brushed, 1, 3) });
const gold = std({ color: 0xc79a4e, roughness: .32, metalness: 1 }), foam = std({ color: 0x060606, roughness: 1, metalness: 0, bumpMap: texture(speckle, 9, 1), bumpScale: 3 });

/* studio reflections: strips of soft light the metal can catch */
{
  const e = new THREE.Scene(), box = (w, h, x, y, z, v) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v * .96, v * .9), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  e.background = new THREE.Color(.012, .012, .014); box(5, 1.4, 0, 6, 1, 7); box(.8, 6, -6, 1, 2, 3.5); box(.5, 5, 6, 0, -2, 2); box(3, 3, 1, 1, 8, 2.2);
  const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromScene(e, .03).texture;
}

/* ---- lens barrel ---- */
add(new THREE.CylinderGeometry(1.04, 1.04, 6.1, 128, 1, true), Object.assign(paint.clone(), { side: THREE.BackSide }), 0, 0, -3).rotation.x = HALF;
const lathe = (pts, mat, z) => { const o = add(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), 128), mat, 0, 0, z); o.rotation.x = HALF; return o; };
{ // baffle threads: a saw-tooth profile, so each one has a lit face and a dark face
  const thread = (z0, z1, r) => { const pts = [], n = Math.round((z0 - z1) / .05); for (let i = 0; i <= n; i++) { pts.push([r, i * .05], [r - .028, i * .05 + .012]); } const o = lathe(pts, Object.assign(ribs.clone(), { side: THREE.DoubleSide }), z1); return o; };
  thread(-.1, -.95, 1.02); thread(-1.15, -2.0, .985); thread(-2.55, -3.0, .95); thread(-3.45, -4.0, .95); thread(-4.35, -4.95, .95); thread(-5.3, -5.9, .96);
}
const glasses = [[-.42, .93, 2.1, 0], [-1.05, .88, -2.6, 1], [-2.25, .84, 2.9, 2], [-4.18, .8, -2.2, 3], [-5.12, .82, 2.4, 4]].map(([z, r, curve, k]) => {
  // retaining ring: chamfered, with two spanner slots like the real thing
  lathe([[1.03, -.05], [r + .012, -.05], [r, -.035], [r, .02], [r + .05, .06], [1.03, .06], [1.03, -.05]], Object.assign(satin.clone(), { side: THREE.DoubleSide }), z);
  for (const a of [.6, .6 + Math.PI]) { const s = add(new THREE.BoxGeometry(.05, .11, .03), paint, Math.cos(a) * (r + .055), Math.sin(a) * (r + .055), z + .05); s.rotation.z = a - HALF; }
  const R = Math.abs(curve), th = Math.asin(r / R), g = new THREE.SphereGeometry(R, 96, 32, 0, TAU, 0, th); g.rotateX(HALF); g.translate(0, 0, -R * Math.cos(th)); if (curve < 0) g.scale(1, 1, -1);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { tint: { value: new THREE.Color(...[[.55, .4, 1], [.35, 1, .62], [1, .62, .3], [.5, .45, 1], [.4, .95, .7]][k]) }, rad: { value: r }, lit: { value: 1 } },
    vertexShader: 'varying vec3 w,n;varying vec2 q;void main(){q=position.xy;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec3 w,n;varying vec2 q;uniform vec3 tint;uniform float rad,lit;
      float win(vec2 p,vec2 c,vec2 s){vec2 d=abs(p-c)-s;float m=smoothstep(.035,-.035,max(d.x,d.y));vec2 b=abs(p-c);return m*smoothstep(.008,.03,b.x)*smoothstep(.008,.03,b.y);}
      void main(){vec3 v=normalize(cameraPosition-w),m=normalize(n);if(dot(m,v)<0.)m=-m;float c=max(dot(m,v),0.);vec3 r=reflect(-v,m);
      vec2 d=r.xy/max(.12,r.z);float f=.05+.95*pow(1.-c,4.);
      float s=win(d,vec2(-.42,.5),vec2(.17,.24))*1.0+smoothstep(.5,.0,length(d-vec2(.55,-.5)))*.09+smoothstep(.22,.0,abs(d.y-.95))*smoothstep(1.2,.2,abs(d.x))*.16;
      float edge=smoothstep(.93,.995,length(q)/rad);vec3 col=mix(tint,vec3(1.),.25)*s*.55+tint*(.006+f*.05)+vec3(1.,.96,.9)*edge*.10;
      gl_FragColor=vec4(col*lit*smoothstep(.1,.5,distance(w,cameraPosition)),1.);}`
  });
  const o = add(g, m, 0, 0, z, scene, false); o.renderOrder = 5; return o;
});
// aperture: nine curved, overlapping blades
const iris = new THREE.Group(); iris.position.z = -3.2; scene.add(iris);
const bladeShape = new THREE.Shape(); bladeShape.moveTo(-1.15, -.78); bladeShape.quadraticCurveTo(0, -.52, 1.15, -.78); bladeShape.lineTo(1.3, .7); bladeShape.lineTo(-1.3, .7); bladeShape.closePath();
const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: .006, bevelEnabled: true, bevelSize: .004, bevelThickness: .003, bevelSegments: 2, curveSegments: 24 });
const bladeMat = std({ color: 0x3a3a3d, roughness: .42, metalness: 1, roughnessMap: texture(brushed, 1, 2) });
const blades = Array.from({ length: 9 }, (_, k) => { const arm = new THREE.Group(); arm.rotation.z = k * TAU / 9; iris.add(arm); const b = add(bladeGeo, bladeMat, .25, 0, k * .011, arm); b.rotation.set(.05, .075, 0); return b; });

/* ---- mirror box ---- */
const HW = 1.9, HH = 1.35;
{
  const rect = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h); s.lineTo(-w, h); s.closePath(); return s; };
  const front = rect(HW + .1, HH + .1), h = new THREE.Path(); h.absarc(0, 0, 1.06, 0, TAU, true); front.holes.push(h);
  add(new THREE.ExtrudeGeometry(front, { depth: .08, bevelEnabled: false, curveSegments: 96 }), paint, 0, 0, -6.04);
  lathe([[1.0, -.04], [1.0, .03], [1.03, .05], [1.12, .05], [1.14, .03], [1.14, -.04]], Object.assign(steel.clone(), { side: THREE.DoubleSide }), -6.06);
  add(new RoundedBoxGeometry(.12, HH * 2 + .2, 4.1, 3, .02), paint, -HW - .06, 0, -8); add(new RoundedBoxGeometry(.12, HH * 2 + .2, 4.1, 3, .02), paint, HW + .06, 0, -8);
  add(new RoundedBoxGeometry(HW * 2 + .2, .12, 4.1, 3, .02), paint, 0, -HH - .06, -8); add(new RoundedBoxGeometry(HW * 2 + .2, .12, 4.1, 3, .02), paint, 0, HH + .1, -8);
  const m = new THREE.Matrix4(), n = 56, side = new THREE.InstancedMesh(new THREE.BoxGeometry(.045, HH * 1.96, .026), ribs, n * 2), floor = new THREE.InstancedMesh(new THREE.BoxGeometry(HW * 1.96, .04, .026), ribs, n);
  for (let i = 0; i < n; i++) { const z = -6.3 - i * .064; side.setMatrixAt(i * 2, m.makeTranslation(-HW, 0, z)); side.setMatrixAt(i * 2 + 1, m.makeTranslation(HW, 0, z)); floor.setMatrixAt(i, m.makeTranslation(0, -HH, z)); }
  side.castShadow = side.receiveShadow = floor.receiveShadow = true; scene.add(side, floor);
  const screw = (x, y, z, rx, rz, s = 1) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, 0, rz); g.scale.setScalar(s); scene.add(g); add(new THREE.CylinderGeometry(.05, .055, .03, 32), steel, 0, 0, 0, g); const a = rnd() * 3; for (const k of [0, HALF]) { const b = add(new THREE.BoxGeometry(.06, .012, .012), foam, 0, .012, 0, g); b.rotation.y = a + k; } };
  for (const s of [-1, 1]) { // side plates and the mirror's drive linkage
    add(new RoundedBoxGeometry(.05, .62, 1.5, 4, .02), satin, s * (HW - .035), .72, -8.6); for (const z of [-8.0, -9.2]) screw(s * (HW - .065), .9, z, 0, s * HALF, .8);
    const arm = add(new RoundedBoxGeometry(.03, .1, 1.1, 3, .012), steel, s * (HW - .09), .42, -8.45); arm.rotation.x = -.5;
    add(new THREE.CylinderGeometry(.075, .075, .08, 40), satin, s * (HW - .09), .16, -7.98).rotation.z = HALF;
  }
  for (let i = 0; i < 8; i++) add(new RoundedBoxGeometry(.085, .02, .16, 3, .01), gold, -.52 + i * .15, -HH + .05, -6.2); // lens contacts
  add(new RoundedBoxGeometry(3.1, .07, .12, 3, .03), foam, 0, HH - .05, -6.42); // bumper that catches the mirror
  const gate = rect(HW, HH), hole = new THREE.Path(); hole.moveTo(-1.6, -1.07); hole.lineTo(-1.6, 1.07); hole.lineTo(1.6, 1.07); hole.lineTo(1.6, -1.07); hole.closePath(); gate.holes.push(hole);
  add(new THREE.ExtrudeGeometry(gate, { depth: .06, bevelEnabled: true, bevelSize: .03, bevelThickness: .025, bevelSegments: 4 }), satin, 0, 0, -10.02);
  for (const [x, y] of [[-1.77, 1.22], [1.77, 1.22], [-1.77, -1.22], [1.77, -1.22]]) screw(x, y, -9.92, HALF, 0);
  // bezel round the focusing screen
  const bz = rect(1.62, 1.14), bh = new THREE.Path(); bh.moveTo(-1.45, -.97); bh.lineTo(-1.45, .97); bh.lineTo(1.45, .97); bh.lineTo(1.45, -.97); bh.closePath(); bz.holes.push(bh);
  add(new THREE.ExtrudeGeometry(bz, { depth: .04, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 3 }), satin, 0, HH - .02, -8).rotation.x = HALF;
}
const photoTex = new THREE.TextureLoader().load('assets/portrait.jpg?v=202612310038'); photoTex.generateMipmaps = true;
const plain = 'varying vec2 u;varying vec3 w;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';
const hash = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}';
// ground glass: the picture forms here, dim and soft, before it is ever taken
const screenMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { on: { value: 0 }, map: { value: photoTex } }, vertexShader: plain,
  fragmentShader: `varying vec2 u;varying vec3 w;uniform float on;uniform sampler2D map;${hash}void main(){vec2 c=(u-.5)*vec2(1.5,1.);vec2 q=vec2(.5+c.x*.74,.55+c.y*.49);
    float ph=dot(texture2D(map,clamp(q,0.,1.),2.6).rgb,vec3(.33))*step(0.,q.x)*step(q.x,1.);float d=length(c);float fall=exp(-d*d*3.2);float g=.82+.36*h(floor(u*vec2(900.,600.)));
    vec2 a=abs(fract(c*vec2(5.,5.)+.5)-.5);float af=step(max(a.x,a.y),.13)*step(.105,max(a.x,a.y))*step(abs(c.x)*5.,2.5)*step(abs(c.y)*5.,1.5)*step(.4,abs(1.5-mod(floor(c.x*5.+.5)+floor(c.y*5.+.5),2.)));
    float ring=smoothstep(.004,.0,abs(d-.2));vec3 col=vec3(1.,.95,.87)*(.16*fall+ph*1.5*fall)*g*on;col*=1.-.55*max(af,ring);gl_FragColor=vec4(col+.003,1.);}`
});
add(new THREE.PlaneGeometry(2.92, 1.96), screenMat, 0, HH + .005, -8, scene, false).rotation.x = HALF;

// the mirror: a true reflection, hung from its top rear edge
const hinge = new THREE.Group(); hinge.position.set(0, .93, -8.93); scene.add(hinge);
const mirror = new Reflector(new THREE.PlaneGeometry(2.94, 2.54), {
  textureWidth: small ? 512 : 1280, textureHeight: small ? 512 : 1080, multisample: 4, clipBias: .002,
  shader: {
    name: 'glass', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, on: { value: 0 } },
    vertexShader: 'uniform mat4 textureMatrix;varying vec4 k;varying vec2 u;varying vec3 w;void main(){u=uv;k=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform float on;varying vec4 k;varying vec2 u;varying vec3 w;${hash}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 q=k.xy/k.w;vec3 r=texture2D(tDiffuse,q).rgb;float smear=n(u*vec2(5.,3.))*.6+n(u*vec2(19.,9.))*.4;
      vec2 c=(u-.5)*vec2(2.94,2.54);float d=length(c);float hit=exp(-pow(d/.52,4.));float grain=smoothstep(.985,1.,h(floor(u*vec2(700.,600.))));
      vec3 col=r*vec3(.80,.84,.86)*(.86+.14*smear)+vec3(1.,.95,.87)*on*(hit*(.035+.05*smear+grain*.8)+grain*.02);
      float e=min(min(u.x,1.-u.x)*2.94,min(u.y,1.-u.y)*2.54);col+=smoothstep(.022,.008,e)*vec3(.10,.115,.11)*(.3+on);gl_FragColor=vec4(col,1.);}`
  }
});
mirror.position.set(0, .034, 1.31); mirror.rotation.x = -HALF; hinge.add(mirror);
add(new RoundedBoxGeometry(3.06, .06, 2.66, 4, .025), satin, 0, 0, 1.31, hinge);
add(new THREE.CylinderGeometry(.035, .035, 3.5, 24), steel, 0, 0, 0, hinge).rotation.z = HALF;

const curtain = Array.from({ length: 5 }, (_, i) => { const b = add(new RoundedBoxGeometry(3.4, .5, .012, 2, .005), Object.assign(satin.clone(), { roughness: .5 }), 0, 0, -10.08 - i * .016); for (const x of [-1.5, -1.38, 1.38, 1.5]) add(new THREE.CylinderGeometry(.018, .018, .012, 16), steel, x, .1, .008, b).rotation.x = HALF; return b; });
// sensor: photosites under a filter that throws faint interference colours
const cellWords = (() => { // IT IS / REMEMBERED, one sensor cell per dot
  const F = { I: '111 010 010 010 010 010 111', T: '11111 00100 00100 00100 00100 00100 00100', S: '0111 1000 1000 0110 0001 0001 1110', R: '1110 1001 1001 1110 1010 1001 1001', E: '1111 1000 1000 1110 1000 1000 1111', M: '10001 11011 10101 10101 10001 10001 10001', B: '1110 1001 1001 1110 1001 1001 1110', D: '1110 1001 1001 1001 1001 1001 1110', ' ': '000' };
  const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#fff';
  [['IT IS', 23], ['REMEMBERED', 34]].forEach(([s, y]) => {
    const rows = [...s].map(ch => F[ch].split(' ')).map(r => r.length === 7 ? r : ['000']); let x = 48 - (rows.reduce((a, r) => a + r[0].length + 1, -1) >> 1);
    for (const r of rows) { r.forEach((l, k) => [...l].forEach((b, q) => +b && g.fillRect(x + q, y + k, 1, 1))); x += r[0].length + 1; }
  });
  const t = new THREE.CanvasTexture(c); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
})();
const sensorMat = new THREE.ShaderMaterial({
  uniforms: { on: { value: 0 }, glow: { value: 0 }, t: { value: 0 }, amb: { value: 0 }, say: { value: 0 }, words: { value: cellWords }, map: { value: photoTex } }, vertexShader: plain,
  fragmentShader: `varying vec2 u;varying vec3 w;uniform float on,glow,t,amb,say;uniform sampler2D map,words;${hash}
    void main(){vec2 N=vec2(96.,64.),id=floor(u*N),f=fract(u*N)-.5;float aa=clamp(fwidth(u.x)*N.x*1.2,.03,.5);float box=smoothstep(.43+aa*.5,.43-aa*.5,max(abs(f.x),abs(f.y)));
    float k=h(id),lit=smoothstep(k-.02,k+.08,on*1.12-.05);vec2 at=(id+.5)/N,q=vec2(-.05+at.x*1.1,.33+at.y*.489);vec3 ph=texture2D(map,clamp(q,0.,1.),2.8).rgb*smoothstep(0.,.16,q.x)*smoothstep(1.,.75,q.x);ph=max(ph-.09,0.)*1.25;
    float b=pow(dot(ph,vec3(.33)),1.15)*.62+.003;b*=.95+.05*sin(t*(1.+2.*h(id+3.))+k*40.);float m=mod(id.x+id.y,2.);vec3 tint=m>.5?vec3(.95,1.,.94):(mod(id.y,2.)>.5?vec3(1.,.93,.88):vec3(.9,.95,1.));
    vec3 v=normalize(cameraPosition-w);float a=v.x*2.6+v.y*1.7+u.x*1.3-u.y*.7;vec3 film=.5+.5*cos(6.283*(a+vec3(0.,.33,.67)));float sheen=pow(max(0.,1.-abs(dot(v.xy,vec2(.8,.6))-.12)*2.6),3.);
    vec3 col=vec3(.004,.005,.006)+film*(.003+.022*sheen)*amb+box*tint*lit*b*glow+box*vec3(1.,.95,.87)*texture2D(words,at).r*smoothstep(k*.8,k*.8+.2,say)*.62;gl_FragColor=vec4(col,1.);}`
});
add(new THREE.PlaneGeometry(3.24, 2.16), sensorMat, 0, 0, -10.45, scene, false);
{
  const pads = new THREE.InstancedMesh(new THREE.BoxGeometry(.022, .05, .01), gold, 220), m = new THREE.Matrix4(); // bond pads
  for (let i = 0; i < 110; i++) { const x = -1.62 + i * 3.24 / 109; pads.setMatrixAt(i, m.makeTranslation(x, 1.13, -10.44)); pads.setMatrixAt(i + 110, m.makeTranslation(x, -1.13, -10.44)); }
  scene.add(pads); add(new THREE.PlaneGeometry(4.4, 3), satin, 0, 0, -10.47);
}

/* ---- dust: small, sharp in focus, soft and faint when near ---- */
const dustMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, on: { value: 0 }, px: { value: 1 }, up: { value: 1 }, focus: { value: 2 } },
  vertexShader: `attribute float s;uniform float t,on,px,up,focus;varying float a;void main(){vec3 q=position+vec3(sin(t*.11+s*40.),sin(t*.08+s*70.)-.3*sin(t*.05+s*9.),cos(t*.09+s*20.))*.16;
    float side=q.y+q.z+8.;float r1=length(q.xy)/(.43+up*0.+(1.-up)*max(0.,-q.z-6.)*.14);float r2=length(q.xz-vec2(0.,-8.))/.46;float l=max(exp(-pow(r1,4.))*(up>.5?step(0.,side):1.),exp(-pow(r2,4.))*step(0.,side)*up);
    vec4 m=modelViewMatrix*vec4(q,1.);float z=max(.12,-m.z);float coc=abs(1./z-1./focus)*px*2.6;float d=px*(.35+.9*s*s*s)/z;float D=clamp(d+coc,1.1,60.);
    a=(.012+l)*on*min(1.,(d*d+.9)/(D*D))*(.4+.6*s)*smoothstep(.12,.4,z);gl_Position=projectionMatrix*m;gl_PointSize=D;}`,
  fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.95,.87)*smoothstep(.5,.4,d)*a*1.7,1.);}'
});
{
  const n = small ? 1200 : 3200, p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p[i * 3] = (rnd() - .5) * 2.8; p[i * 3 + 1] = (rnd() - .5) * 2.6; p[i * 3 + 2] = -5.9 - rnd() * 4.2; s[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1)); const o = new THREE.Points(g, dustMat); o.frustumCulled = false; o.renderOrder = 6; scene.add(o); dustMat.points = o;
}

/* ---- the light itself: what was dust outside now flows down the barrel with us, splits into colour in
   the glass, squeezes through the aperture, and gathers into the picture, upside down as in any real lens ---- */
const PLANE = -6.9;
const flowMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { t: { value: 0 }, cz: { value: 0 }, ap: { value: .5 }, on: { value: 0 }, px: { value: 1 }, push: { value: 0 }, hit: { value: 0 } },
  vertexShader: `attribute vec4 s;attribute float k;uniform float t,cz,ap,on,px,push,hit;varying vec3 c;
    void main(){float f=fract(s.x+t*.05),z=min(cz,.9)-(k>.5?.5+s.x*2.9+push*5.:.25+f*3.8);
    float env=z>-3.2?mix(.80,ap*.80,smoothstep(-.5,-3.1,z)):mix(ap*.80,.74,smoothstep(-3.3,-5.6,z));
    float split=smoothstep(-.6,-1.5,z)*smoothstep(-3.1,-2.2,z),rim=sqrt(s.z),hue=rim;
    float strand=(floor(s.y*34.)+.5+(fract(s.y*34.)-.5)*mix(.38,1.,s.w*s.w))/34.;float a=strand*6.2832+z*1.15+t*.10,r=env*rim*(1.+split*(hue-.5)*.3);
    vec3 q=vec3(cos(a)*r,sin(a)*r,z)+.02*vec3(sin(t*.7+s.y*60.),cos(t*.6+s.x*50.),0.);
    float w=k*smoothstep(-4.4,${PLANE.toFixed(1)},z);q.z=k>.5?max(q.z,${PLANE.toFixed(1)}):q.z;q=mix(q,vec3(position.xy,${PLANE.toFixed(1)}+s.w*.22)+.006*vec3(sin(t*.9+s.y*90.),cos(t*.8+s.x*70.),0.),w);
    q.z=mix(q.z,-8.-q.y,hit*hit*k);
    vec3 warm=mix(vec3(1.,.80,.52),vec3(1.,.93,.82),w),rain=.5+.5*cos(6.2832*(hue*.78-vec3(.02,.36,.66)));
    c=mix(warm,mix(vec3(dot(rain,vec3(.33))),rain,.85)*1.35,split*.85);
    float al=k>.5?mix(.62,.09+.62*s.w*s.w,w)*(1.-smoothstep(.55,1.,hit)):smoothstep(0.,.1,f)*smoothstep(1.,.8,f)*.62*smoothstep(-6.4,-5.4,z)*(1.-push*.8);
    vec4 m=modelViewMatrix*vec4(q,1.);float d=max(.12,-m.z);c*=al*on*smoothstep(.12,.7,d);
    gl_Position=projectionMatrix*m;gl_PointSize=clamp(px*mix(.42+.75*pow(s.x,5.),.66,w)/d,1.,7.);}`,
  fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c*smoothstep(.5,.12,d)*1.7,1.);}'
});
let flow = null;
{
  const im = new Image(); im.onload = () => {
    const w = 368, h = 552, k = document.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d'); g.drawImage(im, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
    const pic = small ? 14000 : 34000, stream = small ? 3000 : 7000, n = pic + stream, pos = new Float32Array(n * 3), s = new Float32Array(n * 4), kind = new Float32Array(n);
    for (let i = 0, guard = 0; i < pic && guard < 4e6; guard++) {
      const x = rnd() * w, y = 92 + rnd() * 330, j = ((y | 0) * w + (x | 0)) * 4, lum = Math.max(0, (d[j] + d[j + 1] + d[j + 2]) / 765 - .17) * 1.75 * Math.min(1, x / 60, (w - x) / 60, (y - 92) / 30, (422 - y) / 60);
      if (rnd() > .12 + lum * 1.3 || lum < .012) continue;
      pos[i * 3] = -(x / w - .5) * 1.72; pos[i * 3 + 1] = (y - 257) / w * 1.72; // turned half a circle: that is how a lens draws the world
      s.set([rnd(), rnd(), rnd(), Math.min(1, .16 + lum * 1.15)], i * 4); kind[i] = 1; i++;
    }
    for (let i = pic; i < n; i++) s.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setAttribute('s', new THREE.BufferAttribute(s, 4)); q.setAttribute('k', new THREE.BufferAttribute(kind, 1));
    flow = new THREE.Points(q, flowMat); flow.frustumCulled = false; flow.renderOrder = 7; scene.add(flow);
  }; im.src = 'assets/portrait.jpg?v=202612310038';
}

/* ---- the story, written inside the camera. Light words glow; ink words are shadows cut out of the beam ---- */
const wordScene = new THREE.Scene(), W3 = {};
{
  const mat = (map, ink) => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { map: { value: map }, o: { value: 0 }, ink: { value: ink }, fr: { value: 0 }, soft: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D map;uniform float o,ink,fr,soft,t;float g(float k){vec2 c=u-.5;float a=atan(c.y,c.x);c*=1.+k*fr+fr*.5*sin(a*9.+t*.8);return texture2D(map,c+.5,soft).a;}
      void main(){vec3 a=vec3(g(1.),g(0.),g(-1.));float m=max(a.r,max(a.g,a.b));vec3 light=a*vec3(1.,.95,.86)*.95;gl_FragColor=vec4(mix(light,vec3(.004),ink)*mix(1.,m,ink),m*mix(.55,.93,ink))*o;}`
  });
  const tex = c => { const x = new THREE.CanvasTexture(c); x.anisotropy = 8; x.minFilter = THREE.LinearMipmapLinearFilter; return x; };
  const caps = '300 100px Jost';
  const ready = document.fonts.load(caps, 'A').catch(() => {});
  const px = (font, n) => font.replace('100px', n + 'px');
  // words on a circle: `low` puts them along the bottom, reading left to right
  const arc = (text, font, size, r, gap, low) => {
    const c = document.createElement('canvas'), N = c.width = c.height = 2048, g = c.getContext('2d'), k = N / 2, f = size * k, sp = gap * f; g.font = px(font, f); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    const at = [...text].map((_, i) => g.measureText(text.slice(0, i)).width + i * sp), full = g.measureText(text).width + (text.length - 1) * sp;
    [...text].forEach((ch, i) => { const w = g.measureText(ch).width, a = (at[i] + w / 2 - full / 2) / (r * k); g.save(); g.translate(k, k); g.rotate(low ? -a : a); g.fillText(ch, -w / 2, low ? r * k : -r * k); g.restore(); });
    return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(tex(c), 0));
  };
  const flat_ = (text, font, size, gap, ink) => {
    const f = 170, c = document.createElement('canvas'); let g = c.getContext('2d'); g.font = px(font, f); const sp = gap * f, full = g.measureText(text).width + (text.length - 1) * sp;
    c.width = Math.ceil(full + f); c.height = Math.ceil(f * 1.9); g = c.getContext('2d'); g.font = px(font, f); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    [...text].forEach((ch, i) => g.fillText(ch, f / 2 + g.measureText(text.slice(0, i)).width + i * sp, c.height / 2)); const s = size / f;
    return new THREE.Mesh(new THREE.PlaneGeometry(c.width * s, c.height * s), mat(tex(c), ink));
  };
  ready.then(() => {
    W3.bend = arc('GLASS BENDS IT', caps, .15, .56, .2); W3.bend.position.z = -2.3;
    W3.choose = arc('I CHOOSE HOW MUCH', caps, .108, .62, .17, true); W3.choose.position.z = -3.1;
    W3.world = flat_('THE WORLD,', caps, .115, .16, 0); W3.down = flat_('UPSIDE DOWN', caps, .115, .16, 0);
    W3.turns = flat_('IT TURNS,', caps, .27, .08, 1); W3.turns.rotation.y = -HALF; W3.turns.position.set(0, -.02, -7.05);
    W3.see = flat_('AND I SEE IT', caps, .15, .10, 1); W3.see.rotation.order = 'YXZ'; W3.see.rotation.set(0, -.6, HALF); W3.see.position.set(0, .66, -8);
    Object.values(W3).forEach(m => { m.frustumCulled = false; wordScene.add(m); });
  });
}
const during = (p, a, b, f = .008) => ease(seg(p, a, a + f)) * (1 - ease(seg(p, b - f, b)));
function tell(p, t, z, tall) {
  if (!W3.see) return false; const put = (m, o, fr = 0, soft = 0) => { m.visible = o > .002; const u = m.material.uniforms; u.o.value = o; u.fr.value = fr; u.soft.value = soft; u.t.value = t; };
  const inn = seg(p, .322, .346), out = seg(p, .362, .38);
  put(W3.bend, during(p, .322, .38, .016), .10 * (1 - ease(inn)) + .012 + .09 * out, 3 * (1 - inn)); W3.bend.scale.setScalar(tall ? .62 : 1);
  put(W3.choose, during(p, .372, .42, .01), 0, 2.5 * (1 - seg(p, .372, .384))); W3.choose.rotation.z = .10 * (1 - ease(seg(p, .37, .41))); W3.choose.scale.setScalar(tall ? .72 : 1);
  const w = during(p, .437, .489, .01), turn = ease(seg(p, .455, .476)); put(W3.world, w); put(W3.down, w);
  const slim = cam.aspect < 1.5, edge = tall ? 1.02 : .87; // stacked when there is no room beside the portrait
  W3.world.position.set(slim ? 0 : -1.12, slim ? edge : -.42, PLANE); W3.down.position.set(slim ? 0 : 1.14, slim ? -edge : .46, PLANE); W3.down.rotation.z = Math.PI * (1 - turn);
  W3.turns.rotation.y = tall ? -.26 : -HALF; W3.see.rotation.y = tall ? -.26 : -.6;
  if (tall) { // too narrow for the line along the beam: it runs across, then turns upward
    W3.turns.scale.setScalar(.56); W3.turns.position.set(-.02, -.10, -7.9); W3.see.scale.setScalar(.85); W3.see.position.set(.38, .62, -8);
  } else {
    const k = Math.min(1, cam.aspect / 1.55); W3.turns.scale.setScalar(k * k); W3.turns.position.set(0, -.02, -7.84 + .79 * k * k); W3.see.scale.setScalar(1); W3.see.position.set(0, .66, -8);
  }
  put(W3.turns, during(p, .524, .598, .012)); put(W3.see, during(p, .542, .598, .012));
  return Object.values(W3).some(m => m.visible);
}

/* ---- lights ---- */
const warm = 0xffeedb, spot = (x, y, z, tx, ty, tz, angle, pen, shadow) => { const l = new THREE.SpotLight(warm, 0, 0, angle, pen, 2); l.position.set(x, y, z); l.target.position.set(tx, ty, tz); if (shadow) { l.castShadow = true; l.shadow.mapSize.setScalar(small ? 512 : 1024); l.shadow.bias = -.0006; l.shadow.normalBias = .012; l.shadow.radius = 5; l.shadow.camera.near = .05; l.shadow.camera.far = 8; } scene.add(l, l.target); return l; };
const down = spot(0, HH - .06, -8, 0, -2, -7.95, 1.25, 1, true);       // light spilling back from the ground glass
const through = spot(0, 0, -5.4, 0, 0, -10, .42, .8, true);              // after the shutter: straight to the sensor
const pulse = new THREE.PointLight(warm, 0, 5, 2), key = new THREE.PointLight(0xe8efff, 0, 6, 2), glow = new THREE.PointLight(warm, 0, 4, 2);
glow.position.set(0, .15, -7.7); scene.add(pulse, key, glow);

/* ---- image pipeline: scene, volumetric light, lens blur, bloom, film response ---- */
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 }); rt.depthTexture = new THREE.DepthTexture(4, 4);
const rtVol = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
const rtWords = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, depthBuffer: false }); renderer.setClearColor(0x000000, 0);
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
const flat = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const volMat = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, defines: { STEPS: small ? 14 : 30 },
  uniforms: { tDepth: { value: rt.depthTexture }, ip: { value: new THREE.Matrix4() }, cw: { value: new THREE.Matrix4() }, ro: { value: V(0, 0, 0) }, t: { value: 0 }, head: { value: 0 }, rise: { value: 0 }, snap: { value: 0 }, ang: { value: 0 }, power: { value: 0 }, lens: { value: 0 } },
  vertexShader: flat,
  fragmentShader: `varying vec2 u;uniform sampler2D tDepth;uniform mat4 ip,cw;uniform vec3 ro;uniform float t,head,rise,snap,ang,power,lens;
    float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float light(vec3 p){float side=p.y+p.z+8.,far=-p.z-6.,r=length(p.xy);float R=.40+max(0.,far)*(.05+.20*snap);
      float a=exp(-pow(r/R,6.)*1.3)*(.40*.40)/(R*R);a*=smoothstep(-4.9,-6.2,p.z)*mix(smoothstep(0.,.03,side),1.,step(.5,snap))*smoothstep(head+.1,head-.7,-p.z);
      float q=length(p.xz-vec2(0.,-8.)),b=exp(-pow(q/.45,6.)*1.3)*smoothstep(0.,.03,side)*smoothstep(rise+.05,rise-.5,p.y)*step(snap,.5);
      float inl=lens*exp(-r*r*5.)*smoothstep(.0,-.6,p.z)*smoothstep(-6.3,-5.2,p.z)*.012;
      float haze=.012*exp(-length(p-vec3(0.,.35,-8.))*1.15)*step(p.z,-6.);
      vec3 w=p*2.1+vec3(t*.045,-t*.06,t*.02);float s=n3(w)*.6+n3(w*2.7+4.)*.4;return max(a,b)*(.42+1.7*s*s)+inl+haze*(.5+s);}
    float march(vec3 o,vec3 d,float m,float j){float s=0.,dt=m/float(STEPS);for(int i=0;i<STEPS;i++)s+=light(o+d*dt*(float(i)+j));return s*dt;}
    void main(){float z=texture2D(tDepth,u).x;vec4 q=ip*vec4(u*2.-1.,z*2.-1.,1.);q/=q.w;float m=min(length(q.xyz),9.);vec3 d=normalize(mat3(cw)*q.xyz);
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float start=max(0.,(ro.z+4.6)/max(1e-3,-d.z))*step(lens,.001);start=min(start,m);
      float s=march(ro+d*start,d,m-start,j);
      vec3 H=vec3(0.,.93,-8.93),N=vec3(0.,cos(ang),sin(ang)),D=vec3(0.,-sin(ang),cos(ang));float c=dot(d,N);
      if(c<0.){float k=dot(H+N*.034-ro,N)/c;vec3 p=ro+d*k;float l=dot(p-H,D);if(k>0.&&k<m+.06&&abs(p.x)<1.47&&l>.04&&l<2.58){vec3 r=reflect(d,N);float far=r.y>0.?min(4.,(1.34-p.y)/r.y):2.5;s+=.8*march(p,r,far,j);}}
      gl_FragColor=vec4(vec3(1.,.945,.86)*s*power,1.);}`
});
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
const dof = new ShaderPass(new THREE.ShaderMaterial({
  defines: { TAPS: small ? 16 : 36 },
  uniforms: { tScene: { value: rt.texture }, tDepth: { value: rt.depthTexture }, tVol: { value: rtVol.texture }, tWords: { value: rtWords.texture }, talk: { value: 0 }, px: { value: new THREE.Vector2() }, vpx: { value: new THREE.Vector2() }, near: { value: cam.near }, far: { value: cam.far }, focus: { value: 2 }, blur: { value: 10 } },
  vertexShader: flat,
  fragmentShader: `varying vec2 u;uniform sampler2D tScene,tDepth,tVol,tWords;uniform float talk;uniform vec2 px,vpx;uniform float near,far,focus,blur;
    float dist(vec2 q){float z=texture2D(tDepth,q).x;return near*far/(far-z*(far-near));}float coc(float z){return clamp(abs(1./z-1./focus)*blur,0.,blur*.9);}
    void main(){float z=dist(u),c=coc(z);vec3 s=texture2D(tScene,u).rgb;float w=1.;float rot=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float R=max(c,blur*.55);
      for(int i=1;i<TAPS;i++){float r=sqrt(float(i)/float(TAPS))*R,a=float(i)*2.39996+rot*.35;vec2 q=u+vec2(cos(a),sin(a))*r*px;float zz=dist(q),cc=coc(zz);if(zz>z)cc=min(cc,c*2.);float k=smoothstep(r-1.2,r+.2,cc);s+=min(texture2D(tScene,q).rgb,vec3(6.))*k;w+=k;}
      vec3 v=texture2D(tVol,u).rgb*.28;for(int i=0;i<8;i++){float a=float(i)*.7854;v+=texture2D(tVol,u+vec2(cos(a),sin(a))*vpx*(1.+float(i-(i/2)*2))).rgb*.09;}
      vec4 W=texture2D(tWords,u)*talk;gl_FragColor=vec4((s/w+v)*(1.-W.a)+W.rgb,1.);}`
}), 'none');
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .7, .85);
const film = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, exposure: { value: 1.25 }, ca: { value: .004 }, asp: { value: 1.6 } }, vertexShader: flat,
  fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float exposure,asp,ca;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){vec2 c=u-.5;float r=dot(c,c);vec2 k=c*r*ca;vec3 s=vec3(texture2D(tDiffuse,u+k).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-k).b);
      s*=exposure*(1.-1.05*r);s=aces(s);gl_FragColor=vec4(pow(s,vec3(1./2.2)),1.);}`
});
film.renderToScreen = true; composer.addPass(dof); composer.addPass(bloom); composer.addPass(film);

let W = 0, H = 0, keys = [], quality = small ? 1 : 1.25, slow = 0, lastT = 0;
function resize() {
  const r = Math.min(devicePixelRatio, quality); renderer.setPixelRatio(r); renderer.setSize(W, H, false);
  const w = Math.round(W * r), h = Math.round(H * r); rt.setSize(w, h); rtVol.setSize(w >> 1, h >> 1); rtWords.setSize(w, h); composer.setPixelRatio(r); composer.setSize(W, H);
  dof.uniforms.px.value.set(1 / w, 1 / h); dof.uniforms.vpx.value.set(2 / w, 2 / h); dof.uniforms.blur.value = h * .016; dustMat.uniforms.px.value = h * .0042; flowMat.uniforms.px.value = h * .0046; film.uniforms.asp.value = W / H;
}
/* the visitor's path: [p, x, y, z, lookX, lookY, lookZ, focus] */
function track(p, i) {
  const K = keys, n = K.length; if (p <= K[0][0]) return K[0][i]; if (p >= K[n - 1][0]) return K[n - 1][i];
  let j = 0; while (p > K[j + 1][0]) j++;
  const a = K[j], b = K[j + 1], h = b[0] - a[0], t = (p - a[0]) / h, sl = (u, v) => (v[i] - u[i]) / (v[0] - u[0]), here = sl(a, b), tan = (u, v) => u * v <= 0 ? 0 : 2 * u * v / (u + v);
  const ma = j ? tan(sl(K[j - 1], a), here) : here, mb = j + 2 < n ? tan(here, sl(b, K[j + 2])) : 0, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[i] + (t3 - 2 * t2 + t) * h * ma + (-2 * t3 + 3 * t2) * b[i] + (t3 - t2) * h * mb;
}
window.Inside = {
  fov: tall => tall ? 70 : 55,
  update({ p, t, w, h, tall, dist, dEnd, T, snap, flash }) {
    if (w !== W || h !== H) {
      W = w; H = h; cam.aspect = w / h; resize(); const x = tall ? -.5 : -1.35;
      keys = [[T.dive[1] - .02, 0, 0, dEnd * 1.25, 0, 0, -8, 2.2], [T.dive[1], 0, 0, dEnd, 0, 0, -8, 2.2], [.368, 0, 0, -1.1, 0, 0, -8, 1.8], [.407, 0, 0, -1.75, 0, 0, -8, 1.4], [.445, 0, 0, -4.5, 0, 0, -8, 2.7], [.483, 0, 0, -4.95, 0, 0, -8, 2.5], [.515, x, -.42, -6.2, .15, .02, -8.3, 2.2],
        [.6, x * .82, -.5, -6.35, .12, .14, -8.35, 2.1], [.63, x * .8, -.45, -6.4, .08, .05, -9, 3.6], ...(tall ? [[.69, 0, 0, -7.0, 0, 0, -10.45, 3.4], [.722, 0, 0, -8.15, 0, 0, -10.45, 2.3]] : [[.7, 0, 0, -8.15, 0, 0, -10.45, 2.3]]), [.82, 0, 0, -8.35, 0, 0, -10.45, 2.1], [.92, 0, .1, -7.1, 0, tall ? -1.05 : -.95, -10.45, 3.4]];
    }
    const now = performance.now(), ft = now - lastT; lastT = now; // drop resolution on slower devices
    if (ft < 200) { slow = slow * .96 + (ft > 24 ? .04 : 0); if (slow > .75 && quality > .6) { quality = Math.max(.6, quality * .8); slow = 0; resize(); } }
    const diving = p < T.dive[1], up = ease(snap); let focus = 2.2;
    if (diving) { cam.position.set(0, 0, dist); cam.lookAt(0, 0, dist - 5); focus = dist + .8; }
    else {
      const j = flash * .012; cam.position.set(track(p, 1) + Math.sin(t * .5) * .01 + Math.sin(t * 90) * j, track(p, 2) + Math.sin(t * .37) * .01 + Math.cos(t * 80) * j, track(p, 3));
      cam.lookAt(track(p, 4), track(p, 5), track(p, 6)); focus = track(p, 7);
    }
    const wide = ease(seg(p, .483, .515)) * (1 - ease(seg(p, .62, .7))); cam.fov = this.fov(tall) + (tall ? 12 : 19) * wide; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const z = cam.position.z, a = .13 + .47 * ease(clamp((1.6 - z) / 1.3)) - .36 * ease(clamp((-.1 - z) / 1.2)) + .69 * ease(clamp((-1.55 - z) / 1.25)); blades.forEach(b => b.position.y = a + .62); iris.rotation.z = a * .9; iris.visible = z > -3.4;
    glasses.forEach(g => { g.visible = z - g.position.z > .1; g.material.uniforms.lit.value = mix(1, .05, seg(p, T.dive[1] - .05, T.dive[1] + .03)); });

    // light arrives: a pulse down the barrel, the beam, the turn at the mirror, the ground glass
    const run = seg(p, .2, .46), inBox = seg(p, .465, .515), hit = seg(p, .495, .515), ceil = seg(p, .52, .56) * (1 - up), after = 1 - seg(p, .64, .7), end = 1 - .45 * seg(p, .82, .92);
    pulse.position.set(.3, .28, mix(-.6, -5.7, run)); pulse.intensity = 2.6 * Math.sin(Math.PI * clamp(run * .96 + .03)) + .4 * (1 - inBox); key.position.set(-.45, .62, z - .35); key.intensity = (1.3 * (1 - inBox) + .10 * inBox) * (z < 1.5 ? 1 : .8);
    down.intensity = 12 * ceil + .5 * hit * (1 - up); glow.intensity = 2.6 * hit * (1 - up) + .5 * up * after; through.intensity = up * (20 * after + 260 * flash);
    screenMat.uniforms.on.value = ceil * .42; mirror.material.uniforms.on.value = hit * (1 - up) * (tall ? .6 : 1); hinge.rotation.x = Math.PI / 4 * (1 - up); mirror.visible = p > .3 && up < .98;
    scene.environmentIntensity = mix(.32, .30 + .35 * ceil + .12 * up * after, inBox) * (1 - .5 * seg(p, .63, .7)) + flash * .6;
    curtain.forEach((b, i) => { const shut = .86 - i * .43, open = -1.36 + i * .012; b.position.y = shut + (open - shut) * ease(clamp(snap * 1.6 - .6)); });
    Object.assign(sensorMat.uniforms, {}); sensorMat.uniforms.on.value = seg(p, .682, .716); sensorMat.uniforms.say.value = seg(p, .628, .65) * (1 - seg(p, .69, .714)); sensorMat.uniforms.glow.value = end; sensorMat.uniforms.t.value = t; sensorMat.uniforms.amb.value = up * (.35 + after);
    const lead = seg(p, T.dive[0], T.dive[0] + .07), F = flowMat.uniforms; F.t.value = t; F.cz.value = z; F.ap.value = a; F.on.value = lead; F.push.value = ease(seg(p, .41, .45)); F.hit.value = seg(p, .484, .512);
    if (flow) flow.visible = p < .515; film.uniforms.ca.value = .004 * seg(p, .51, .54); // fringing would tint the fine grains
    const D = dustMat.uniforms; D.t.value = t; D.on.value = inBox * (.15 + .85 * after); D.up.value = snap < .5 ? 1 : 0; D.focus.value = focus; dustMat.points.visible = inBox > 0;
    const U = volMat.uniforms; U.ip.value.copy(cam.projectionMatrixInverse); U.cw.value.copy(cam.matrixWorld); U.ro.value.copy(cam.position); U.t.value = t; U.head.value = snap < .5 ? 5 + seg(p, .478, .512) * 6 : 14; U.rise.value = -1 + seg(p, .507, .55) * 3.2; U.snap.value = snap < .5 ? 0 : 1; U.ang.value = hinge.rotation.x;
    U.power.value = (tall ? .2 : .40) * (snap < .5 ? 1 : .7 * after + flash * 4); U.lens.value = Math.sin(Math.PI * run) * .8;
    dof.uniforms.focus.value = focus; bloom.strength = .26 + flash * .5;

    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    const talk = tell(p, t, z, tall); dof.uniforms.talk.value = +talk; if (talk) { renderer.setRenderTarget(rtWords); renderer.clear(); renderer.render(wordScene, cam); }
    quad.material = volMat; renderer.setRenderTarget(rtVol); renderer.render(quadScene, quadCam); renderer.setRenderTarget(null);
    composer.render();
  },
  get info() { return { quality, calls: renderer.info.render.calls }; }
};
