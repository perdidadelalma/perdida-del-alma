/* Pérdida del Alma · el mundo. Ciudad de hormigón y niebla hecha solo con código (three.js), sin modelos.
   Los contenidos salen de window.PDA (los escribe construir_mundo.py desde catalogo.json).
   Cada barrio es un grupo con +Z hacia el centro y -Z hacia fuera. */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const D = window.PDA, $ = s => document.querySelector(s);
const tactil = matchMedia("(pointer: coarse)").matches;
const lento = matchMedia("(prefers-reduced-motion: reduce)").matches;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sujeta = (v, a, b) => Math.min(b, Math.max(a, v));
let semilla = 7;
const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };

/* ---------- barrios ---------- */
const RADIO = 68;
const BARRIOS = D.barrios.map((b, i) => {
  const a = (i / D.barrios.length) * Math.PI * 2;
  return { ...b, a, dir: V(Math.sin(a), 0, -Math.cos(a)), centro: V(Math.sin(a) * RADIO, 0, -Math.cos(a) * RADIO), col: new THREE.Color(b.color) };
});

/* ---------- andamos por la parte media-alta de la ciudad: plaza y barrios son plataformas; lo demás cae hasta el fondo ---------- */
const FONDO = 62;
const PASARELAS = BARRIOS.map((b, i) => { const c = BARRIOS[(i + 1) % BARRIOS.length], W = (B, lx, lz) => B.centro.clone().addScaledVector(V(Math.cos(B.a), 0, Math.sin(B.a)), lx).addScaledVector(B.dir, -lz); return [W(b, 34, -30), W(c, -34, -30)]; });
const aSeg = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = sujeta(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
function andable(x, z) { if (Math.hypot(x, z) < 44) return true; for (const [a, b] of PASARELAS) if (aSeg(x, z, a, b) < 3.2) return true; for (const b of BARRIOS) { const rx = x - b.centro.x, rz = z - b.centro.z, lx = rx * Math.cos(b.a) + rz * Math.sin(b.a), lz = -(rx * b.dir.x + rz * b.dir.z); if (Math.abs(lx) < 36 && lz > -50 && lz < 40) return true; } return false; }
/* ---------- motor ---------- */
const lienzo = $("#lienzo");
const R = new THREE.WebGLRenderer({ canvas: lienzo, antialias: !tactil, powerPreference: "high-performance" });
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.3;
let dpr = Math.min(devicePixelRatio || 1, tactil ? 1.3 : 1.25);
const escena = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(58, 1, .1, 900);
const U = { uT: { value: 0 }, uNiebla: { value: new THREE.Color("#869da3") }, uAlto: { value: new THREE.Color("#26373c") }, uDens: { value: .0050 }, uSol: { value: V(-.45, .75, .35).normalize() }, uYo: { value: V() }, uSM: { value: null }, uSF: { value: null }, uSMm: { value: new THREE.Matrix4() }, uSFm: { value: new THREE.Matrix4() } };

const NIEBLA = `
uniform vec3 uNiebla,uAlto; uniform float uDens,uT;
vec3 cielo(vec3 d){ float h=clamp(d.y*1.25,0.,1.); return mix(uNiebla,uAlto,pow(h,.62)); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ruido(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 niebla(vec3 c,vec3 wp){ vec3 v=wp-cameraPosition; float l=length(v); float h=exp(-clamp(wp.y,-90.,1e4)*.016);
  float f=1.-exp(-l*uDens*(.45+.75*h)); f+=(1.-f)*(1.-exp(-l*.012))*exp(-max(wp.y,0.)*.22)*.32*ruido(wp.xz*.03+vec2(uT*.05,uT*.03)); return mix(c,cielo(v/max(l,.001)),clamp(f,0.,1.)); }
`;
const SOMBRA = `
uniform sampler2D uSM,uSF; uniform mat4 uSMm,uSFm;
float sombra(vec3 p,vec3 N){ vec4 k=uSMm*vec4(p+N*.16,1.); vec3 c=k.xyz*.5+.5; float s=1.;
  if(c.x>.002&&c.x<.998&&c.y>.002&&c.y<.998&&c.z<1.){ s=0.; float e=1.3/2048.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=step(c.z-.0009,texture2D(uSM,c.xy+vec2(float(i),float(j))*e).r); s/=9.; }
  k=uSFm*vec4(p+N*.03,1.); c=k.xyz*.5+.5; if(c.x>.01&&c.x<.99&&c.y>.01&&c.y<.99&&c.z<1.){ float f=0.; float e=1.6/512.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) f+=step(c.z-.004,texture2D(uSF,c.xy+vec2(float(i),float(j))*e).r); s*=f/9.; }
  return s; }
`;
const VERT = `
varying vec3 vW,vN,vO; varying vec2 vUv;
void main(){ vUv=uv; vec4 p=vec4(position,1.); vec3 n=normal; vO=vec3(0.);
#ifdef USE_INSTANCING
  p=instanceMatrix*p; mat3 im=mat3(instanceMatrix); n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]))); vO=instanceMatrix[3].xyz;
#endif
  vec4 w=modelMatrix*p; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`;

function hormigon({ tono = "#7d8d91", ventanas = 0, ao = 12, plano = false, tinte = "#4fe3f0" } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uTono: { value: new THREE.Color(tono) }, uVent: { value: ventanas }, uAo: { value: ao }, uTinte: { value: new THREE.Color(tinte) } },
    vertexShader: VERT, side: THREE.FrontSide,
    fragmentShader: NIEBLA + SOMBRA + `
varying vec3 vW,vN,vO; uniform vec3 uTono,uSol,uTinte; uniform float uVent,uAo;
void main(){
  vec3 N=${plano ? "normalize(cross(dFdx(vW),dFdy(vW)))" : "normalize(vN)"};
  vec3 A=abs(N); vec2 q=A.y>.6?vW.xz:(A.x>A.z?vW.zy:vW.xy);
  float man=ruido(q*.16)*.5+ruido(q*.7)*.3+ruido(q*3.)*.2;
  float chorro=A.y>.6?ruido(q*.4):ruido(vec2(q.x*1.7,q.y*.06));
  vec3 c=uTono*(.62+.5*man); c*=mix(.72,1.06,smoothstep(.2,.75,chorro));
  float l=length(vW-cameraPosition), det=exp(-l*.018);
  if(A.y<.6){ vec2 t=abs(fract(q/vec2(4.8,1.2))-.5); float j=max(smoothstep(.485,.5,t.x),smoothstep(.465,.5,t.y)*.6); c*=1.-.42*j*det;
    vec2 pa=abs(fract(q/vec2(2.4,1.2)+.5)-.5)*vec2(2.4,1.2); c*=1.-.5*det*(1.-smoothstep(.05,.08,length(pa))); }
  float sol=max(dot(N,uSol),0.); if(sol>0.) sol*=sombra(vW,N); float amb=.36+.28*N.y+.12*dot(N,normalize(vec3(.6,0.,-.5)));
  c*=amb+sol*1.7*vec3(1.06,1.01,.95); c*=mix(.5,1.,smoothstep(0.,uAo,vW.y));
  vec3 emi=vec3(0.);
  if(uVent>0.&&A.y<.5){ vec2 g=q/vec2(.9,1.15); vec2 id=floor(g),f=fract(g); float hueco=step(.3,f.x)*step(f.x,.7)*step(.3,f.y)*step(f.y,.7);
    float fino=exp(-l*.006); c*=1.-hueco*.5*fino; c*=1.-.12*step(.94,fract(q.y/4.6))*fino;
    float e=h21(id+floor(vO.xz)); float on=step(1.-uVent,e)*hueco; emi+=on*mix(vec3(.82,.92,.92),uTinte,step(.97,e))*(.6+.6*h21(id.yx)); }
  vec3 o=niebla(c,vW); float lf=1.-exp(-l*uDens*.8); o+=emi*(1.-lf);
  gl_FragColor=vec4(o,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
}
function neon(color, fuerza = 1.6) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, uC: { value: new THREE.Color(color) }, uF: { value: fuerza } }, vertexShader: VERT,
    fragmentShader: NIEBLA + `varying vec3 vW,vN,vO; uniform vec3 uC; uniform float uF;
void main(){ float l=length(vW-cameraPosition); vec3 c=uC*uF; gl_FragColor=vec4(mix(c,cielo(normalize(vW-cameraPosition))+uC*.12,1.-exp(-l*uDens*.5)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
}
const ANIMA_ = [];
const CUBO = new THREE.BoxGeometry(1, 1, 1);
const MH = hormigon(), MHO = hormigon({ tono: "#3d4b4f", ao: 5 }), MHC = hormigon({ tono: "#9aa8aa" });

/* cajas instanciadas: se acumulan y se vuelcan de una vez */
class Cajas {
  constructor(dy = 0) { this.m = []; this.dy = dy; }
  pon(x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) { this.m.push(new THREE.Matrix4().compose(V(x, y + this.dy, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), V(sx, sy, sz))); return this; }
  viga(a, b, g) { const d = b.clone().sub(a), l = d.length(); this.m.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5).setY((a.y + b.y) / 2 + this.dy), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.normalize()), V(g, g, l))); return this; }
  en(padre, mat) { const im = new THREE.InstancedMesh(CUBO, mat, Math.max(1, this.m.length)); this.m.forEach((m, i) => im.setMatrixAt(i, m)); im.count = this.m.length; im.frustumCulled = false; padre.add(im); return im; }
}
/* choques: cajas orientadas en planta */
const SOLIDOS = [];
function solido(grupo, x, z, hx, hz, alto = 99, ry = 0) {
  grupo.updateMatrixWorld(); const p = V(x, 0, z).applyMatrix4(grupo.matrixWorld);
  const a = grupo.rotation.y + ry; SOLIDOS.push({ x: p.x, z: p.z, hx, hz, alto, c: Math.cos(a), s: Math.sin(a) });
}
const local = (o, x, z) => { const dx = x - o.x, dz = z - o.z; return [o.c * dx - o.s * dz, o.s * dx + o.c * dz]; };
const PASO = .38;
function piso(x, z, y) { let h = 0; for (const o of SOLIDOS) { if (o.alto > y + PASO || o.alto <= h) continue; const [lx, lz] = local(o, x, z); if (Math.abs(lx) < o.hx + .18 && Math.abs(lz) < o.hz + .18) h = o.alto; } return h; }
function empuja(p, r, y = 0) {
  for (const o of SOLIDOS) {
    if (o.alto <= y + PASO) continue;
    const [lx, lz] = local(o, p.x, p.z); const ex = o.hx + r - Math.abs(lx), ez = o.hz + r - Math.abs(lz);
    if (ex <= 0 || ez <= 0) continue;
    let nx = 0, nz = 0; if (ex < ez) nx = ex * Math.sign(lx || 1); else nz = ez * Math.sign(lz || 1);
    p.x += o.c * nx + o.s * nz; p.z += -o.s * nx + o.c * nz;
  }
}
const dentro = (x, y, z) => SOLIDOS.some(o => { if (y > o.alto) return false; const [lx, lz] = local(o, x, z); return Math.abs(lx) < o.hx + .35 && Math.abs(lz) < o.hz + .35; });

/* ---------- cielo y suelo ---------- */
const RE = { uRe: { value: null }, uReM: { value: new THREE.Matrix4() }, uReOn: { value: 0 } };
{
  const m = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 16), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: NIEBLA + `varying vec3 vD; uniform vec3 uSol; void main(){ vec3 d=normalize(vD); vec3 c=cielo(d); float n=ruido(d.xz/(d.y+.25)*2.+uT*.012)*.6+ruido(d.xz/(d.y+.25)*6.-uT*.02)*.4;
 c+=uNiebla*.16*(n-.4)*smoothstep(.02,.4,d.y); c+=vec3(.5,.62,.64)*pow(max(dot(d,uSol),0.),26.)*.35; gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  m.frustumCulled = false; m.onBeforeRender = () => m.position.copy(cam.position); escena.add(m);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...U, uRe: RE.uRe, uReM: RE.uReM, uReOn: RE.uReOn, uDirs: { value: BARRIOS.map(b => b.dir) }, uCols: { value: BARRIOS.map(b => b.col) }, uPas: { value: PASARELAS.map(([a, b]) => new THREE.Vector4(a.x, a.z, b.x, b.z)) } }, vertexShader: VERT,
    fragmentShader: NIEBLA + SOMBRA + `varying vec3 vW,vN,vO; uniform vec3 uYo,uSol; uniform sampler2D uRe; uniform mat4 uReM; uniform float uReOn; uniform vec3 uDirs[${BARRIOS.length}]; uniform vec3 uCols[${BARRIOS.length}];
uniform vec4 uPas[${PASARELAS.length}];
bool andable(vec2 p){ if(length(p)<44.) return true; for(int i=0;i<${PASARELAS.length};i++){ vec2 a=uPas[i].xy, b=uPas[i].zw, d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); if(length(p-a-d*t)<3.2) return true; } for(int i=0;i<${BARRIOS.length};i++){ vec2 d=uDirs[i].xz; vec2 r=p-d*${RADIO}.; float lx=dot(r,vec2(-d.y,d.x)), lz=-dot(r,d); if(abs(lx)<36.&&lz>-50.&&lz<40.) return true; } return false; }
void main(){ vec2 p=vW.xz; if(!andable(p)) discard; float l=length(vW-cameraPosition), det=exp(-l*.02);
  float n=ruido(p*.11)*.5+ruido(p*.9)*.3+ruido(p*5.)*.2;
  /* losas grandes con juntas negras, como en el fotograma de la ciudad */
  float fila=floor(p.y/3.2); vec2 q=vec2(p.x+fila*2.7+h21(vec2(fila,2.))*4.,p.y)/vec2(6.4,3.2); vec2 id=floor(q),f=abs(fract(q)-.5); float tono=h21(id+7.);
  vec3 c=vec3(.15,.175,.18)*(.5+.75*n)*(.72+.45*tono); c*=mix(.8,1.1,ruido(vec2(p.x*.8,p.y*9.)));
  float j=max(smoothstep(.5-.035/6.4*2.,.5-.012/6.4,f.x),smoothstep(.5-.07/3.2,.5-.02/3.2,f.y)); c*=1.-.85*det*j; float ranura=step(.86,h21(vec2(fila,11.)))*smoothstep(.45,.465,f.y); c*=1.-.8*det*ranura;
  vec2 an=abs(fract(q*vec2(2.,1.)+.5)-.5); c*=1.-.5*det*(1.-smoothstep(.012,.02,length((f-vec2(.46,.42))*vec2(1.,.5))));
  float sh=sombra(vW,vec3(0.,1.,0.)); c*=.5+1.35*sh*max(uSol.y,0.)*vec3(1.05,1.01,.94);
  vec3 v=normalize(vW-cameraPosition); float fr=pow(1.-abs(v.y),4.); float agua=smoothstep(.40,.66,ruido(p*.085+9.)*.7+ruido(p*.4)*.3);
  vec3 ref=cielo(normalize(vec3(v.x,abs(v.y)+.04,v.z)));
  if(uReOn>.5){ vec4 k=uReM*vec4(vW,1.); vec2 u=k.xy/k.w+(vec2(ruido(p*2.2+uT*.2),ruido(p*2.2-uT*.2+5.))-.5)*(.004+.012*(1.-agua)); float e=.004+.014*(1.-agua); ref=texture2D(uRe,u).rgb*.34+texture2D(uRe,u+vec2(0.,e)).rgb*.22+texture2D(uRe,u-vec2(0.,e)).rgb*.22+texture2D(uRe,u+vec2(e*.5,0.)).rgb*.11+texture2D(uRe,u-vec2(e*.5,0.)).rgb*.11; }
  float re=(.05+.75*fr)*(.28+.72*agua)+agua*.14; c=mix(c*(1.-.35*agua),ref*.95,clamp(re,0.,.9)*(1.-.6*j*det));
  vec3 emi=vec3(0.);
  for(int i=0;i<${BARRIOS.length};i++){ vec2 d=uDirs[i].xz; float s=dot(p,d), w=abs(dot(p,vec2(-d.y,d.x)));
    if(s>14.&&s<40.){ float tramo=step(.28,fract(s/4.-uT*.35)); emi+=uCols[i]*(1.-smoothstep(.07,.13,w))*tramo*1.5; emi+=uCols[i]*exp(-w*1.1)*.12; } }
  float rp=length(p); emi+=vec3(.31,.89,.94)*(1.-smoothstep(.06,.14,abs(rp-14.)))*1.1; emi+=vec3(.31,.89,.94)*exp(-abs(rp-14.)*1.2)*.08;
  c*=1.-.5*exp(-pow(length(p-uYo.xz)/.7,2.))*exp(-uYo.y*1.5);
  vec3 o=niebla(c,vW); o+=emi*exp(-l*uDens*1.1); gl_FragColor=vec4(o,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  suelo.frustumCulled = false; escena.add(suelo); RE.suelo = suelo;
  const lo = new Cajas(), pi = new Cajas(), pr = new Cajas(), lz_ = new Cajas(), o = new THREE.Group();
  const borde = (a, b) => { const m = a.clone().add(b).multiplyScalar(.5), d = b.clone().sub(a), l = d.length(), n = V(d.z, 0, -d.x).normalize(); const f = m.clone().addScaledVector(n, 1.2), g2 = m.clone().addScaledVector(n, -1.2);
    if (andable(f.x, f.z) && andable(g2.x, g2.z)) return; if (andable(f.x, f.z)) n.negate(); const ry = Math.atan2(d.x, d.z), c = m.clone().addScaledVector(n, -.3);
    pr.pon(c.x, .55, c.z, .55, 1.1, l + .02, ry); lz_.pon(c.x, 1.12, c.z, .14, .05, l + .02, ry); solido(o, c.x, c.z, .3, l / 2 + .05, 99, ry); };
  /* plaza: losa redonda, núcleo y anillo de pilares */
  const pl = new THREE.Mesh(new THREE.CylinderGeometry(44, 40, 5, 64), MH); pl.position.y = -2.53; escena.add(pl);
  pi.pon(0, -FONDO / 2 - 3, 0, 22, FONDO, 22, .785); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; pi.pon(Math.sin(a) * 33, -FONDO / 2 - 3, Math.cos(a) * 33, 4, FONDO, 4, -a); }
  for (let i = 0; i < 96; i++) { const a0 = i / 96 * Math.PI * 2, a1 = (i + 1) / 96 * Math.PI * 2; borde(V(Math.sin(a0) * 43.6, 0, Math.cos(a0) * 43.6), V(Math.sin(a1) * 43.6, 0, Math.cos(a1) * 43.6)); }
  /* cada barrio: losa rectangular con su retícula de pilares */
  for (const b of BARRIOS) { const d = V(Math.cos(b.a), 0, Math.sin(b.a)), W = (lx, lz) => b.centro.clone().addScaledVector(d, lx).addScaledVector(b.dir, -lz), ry = -b.a, cc = W(0, -5);
    lo.pon(cc.x, -2.53, cc.z, 72, 5, 90, ry); for (const lx of [-28, -9.3, 9.3, 28]) for (const lz of [-42, -24, -6, 12]) { const q = W(lx, lz); if (Math.hypot(q.x, q.z) > 40) pi.pon(q.x, -FONDO / 2 - 3, q.z, 3.6, FONDO, 3.6, ry); }
    const es = [[-35.7, -49.7], [35.7, -49.7], [35.7, 39.7], [-35.7, 39.7]]; for (let k = 0; k < 4; k++) { const [x0, z0] = es[k], [x1, z1] = es[(k + 1) % 4], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 3); for (let t = 0; t < n; t++) borde(W(x0 + (x1 - x0) * t / n, z0 + (z1 - z0) * t / n), W(x0 + (x1 - x0) * (t + 1) / n, z0 + (z1 - z0) * (t + 1) / n)); } }
  /* pasarelas entre barrios: losa con vigas de canto, pilas cada 20 m hasta el fondo y pretil a los dos lados */
  for (const [a, b] of PASARELAS) { const d = b.clone().sub(a), L = d.length(), ry = Math.atan2(d.x, d.z), m = a.clone().add(b).multiplyScalar(.5), n = V(d.z, 0, -d.x).normalize();
    lo.pon(m.x, -.8, m.z, 6.6, 1.6, L, ry); for (const o of [-3, 3]) { const q = m.clone().addScaledVector(n, o); lo.pon(q.x, -2.4, q.z, .9, 3.2, L, ry); }
    const np = Math.round(L / 20); for (let k = 1; k < np; k++) { const q = a.clone().lerp(b, k / np); pi.pon(q.x, -FONDO / 2 - 2, q.z, 2.6, FONDO - 4, 2.6, ry); pi.pon(q.x, -4.6, q.z, 7.2, 1.2, 3, ry); }
    const nb = Math.ceil(L / 3); for (let k = 0; k < nb; k++) for (const o of [-3.2, 3.2]) { const p0 = a.clone().lerp(b, k / nb).addScaledVector(n, o), p1 = a.clone().lerp(b, (k + 1) / nb).addScaledVector(n, o); borde(p0, p1); } }
  lo.en(escena, MH); pi.en(escena, hormigon({ tono: "#5d6e72", ao: 30 })); pr.en(escena, MHO); lz_.en(escena, neon("#4fe3f0", .8));
  /* el fondo, muy abajo, entre la niebla */
  new Cajas().pon(0, -FONDO - .5, 0, 1400, 1, 1400).en(escena, hormigon({ tono: "#36464a", ao: 1 }));
}

/* ---------- la ciudad ---------- */
const VIA = 116;
{
  const torres = new Cajas(-FONDO), piezas = new Cajas(-FONDO), luces = new Cajas(-FONDO), base = new THREE.Group();
  /* arcos gigantes como los de los renders de la escena 4: cruzan las avenidas lejos de la plaza y entre barrios */
  const ARCOS = [];
  for (const b of BARRIOS) ARCOS.push({ c: b.dir.clone().multiplyScalar(150), d: V(Math.cos(b.a), 0, Math.sin(b.a)), R: 30, H: 90 });
  for (let i = 0; i < BARRIOS.length; i++) { const a = BARRIOS[i].a + Math.PI / BARRIOS.length, dir = V(Math.sin(a), 0, -Math.cos(a)); ARCOS.push({ c: dir.multiplyScalar(140), d: V(Math.cos(a), 0, Math.sin(a)), R: 24, H: 70 }); }
  const PIES = []; for (const A of ARCOS) for (const s of [-1, 1]) PIES.push(A.c.clone().addScaledVector(A.d, s * A.R));
  const libre = (x, z, m) => {
    for (const p of PIES) if (Math.hypot(x - p.x, z - p.z) < 9 + m) return false;
    for (const [ox, oz] of [[0, 0], [m + 2, 0], [-m - 2, 0], [0, m + 2], [0, -m - 2], [m + 2, m + 2], [-m - 2, m + 2], [m + 2, -m - 2], [-m - 2, -m - 2]]) if (andable(x + ox, z + oz)) return false;
    const r = Math.hypot(x, z); if (r < 41 + m || Math.abs(r - VIA) < 5 + m || Math.hypot(x, z + RADIO + 62) < 42 + m || (Math.abs(x) < 42 + m && z > -56 - m && z < -30)) return false;
    for (const b of BARRIOS) {
      if (Math.hypot(x - b.centro.x, z - b.centro.z) < 41 + m) return false;
      const s = x * b.dir.x + z * b.dir.z, w = Math.abs(-x * b.dir.z + z * b.dir.x);
      if (s > 0 && s < RADIO + 30 && w < 17 + m) return false;
    }
    return true;
  };
  const P = 23;
  for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
    const x = i * P + (azar() - .5) * 7, z = j * P + (azar() - .5) * 7, r = Math.hypot(x, z);
    if (r > 225) continue; const an = 9 + azar() * 7, pr = 9 + azar() * 7, tipo = azar(), ab = tipo > .6 && tipo < .8 ? 1.3 : 1, m = Math.max(an, pr) / 2 * ab;
    /* rascacielos como los de los renders de la escena 4: muy altos y estrechos, trama fina de ventanas, neón vertical */
    const al = FONDO + 34 + Math.pow(azar(), 1.4) * 95 + Math.max(0, r - 90) * .55;
    if (!libre(x, z, m)) continue;
    solido(base, x, z, an / 2 * ab + .6, pr / 2 * ab + .6, al - FONDO);
    /* tira de luz pegada a una cara de una caja (centro cx,cz, medio ancho hx,hz), de y0 a y1 */
    const tira = (cx, cz, hx, hz, y0, y1, cara, s = azar() - .5, g = .16) => { const yy = (y0 + y1) / 2, h = y1 - y0; if (h < 1) return;
      if (cara === 0) luces.pon(cx - hx - .03, yy, cz + s * hz * 1.6, g, h, g); else if (cara === 1) luces.pon(cx + hx + .03, yy, cz + s * hz * 1.6, g, h, g);
      else if (cara === 2) luces.pon(cx + s * hx * 1.6, yy, cz - hz - .03, g, h, g); else luces.pon(cx + s * hx * 1.6, yy, cz + hz + .03, g, h, g); };
    const raya = (cx, cz, hx, hz, y, cara) => { const s = (azar() - .5) * 1.2; if (cara < 2) luces.pon(cx + (cara ? hx : -hx) + (cara ? .03 : -.03), y, cz + s * hz, .12, .22, hz * .5); else luces.pon(cx + s * hx, y, cz + (cara === 3 ? hz : -hz) + (cara === 3 ? .03 : -.03), hx * .5, .22, .12); };
    const neones = (cx, cz, hx, hz, top) => { const n = azar() < .55 ? 1 + (azar() * 2 | 0) : 0; for (let k = 0; k < n; k++) { const y0 = top * (.02 + azar() * .3); tira(cx, cz, hx, hz, y0, top * (.75 + azar() * .22), azar() * 4 | 0); }
      if (azar() < .35) { const c = azar() * 4 | 0, y = top * (.55 + azar() * .3); for (let k = 0; k < 3; k++) raya(cx, cz, hx, hz, y + k * 1.6, c); } };
    if (tipo < .4) { /* torre esbelta con remate */
      torres.pon(x, al / 2, z, an, al, pr); torres.pon(x, al + 1.5, z, an * .82, 3, pr * .82); piezas.pon(x, 1.5, z, an + .6, 3, pr + .6); neones(x, z, an / 2, pr / 2, al); }
    else if (tipo < .6) { /* rascacielos escalonado */
      const h1 = al * .58, h2 = al * .26, h3 = al * .16; torres.pon(x, h1 / 2, z, an, h1, pr); torres.pon(x, h1 + h2 / 2, z, an * .76, h2, pr * .76); torres.pon(x, h1 + h2 + h3 / 2, z, an * .52, h3, pr * .52);
      piezas.pon(x, al + 5, z, .5, 10, .5); neones(x, z, an / 2, pr / 2, h1); if (azar() < .5) tira(x, z, an * .38, pr * .38, h1, h1 + h2 - .5, azar() * 4 | 0); }
    else if (tipo < .8) { /* torre con aletas curvas que bajan hasta el suelo */
      const hx = an * .36, hz = pr * .36; torres.pon(x, al / 2, z, hx * 2, al, hz * 2); torres.pon(x, al + 1.2, z, hx * 2.2, 2.4, hz * 2.2); const n = 5, ya = al * .5;
      for (const sx of [-1, 1]) for (let k = 0; k < n; k++) { const zf = z + (k / (n - 1) - .5) * hz * 1.7; let ant = V(x + sx * an * .62, 0, zf);
        for (let t = 1; t <= 6; t++) { const u = t / 6, p = V(x + sx * (hx + .45 + (an * .62 - hx - .45) * Math.pow(1 - u, 2)), ya * u, zf); piezas.viga(ant, p, .9); ant = p; }
        piezas.pon(x + sx * (hx + .45), ya + (al * .86 - ya) / 2, zf, .9, al * .86 - ya, .9); if (k < n - 1 && azar() < .5) luces.pon(x + sx * (hx + .06), al * .45, zf + hz * .21, .12, al * .7, .12); } }
    else { /* dos torres unidas por pasarelas que apoyan en las dos */
      torres.pon(x - an * .3, al / 2, z, an * .36, al, pr); torres.pon(x + an * .3, al * .8 / 2, z, an * .36, al * .8, pr);
      for (let y = 14; y < al * .72; y += 17) piezas.pon(x, y, z, an * .9, 1.6, pr * .5); neones(x - an * .3, z, an * .18, pr / 2, al); }
    if (azar() < .35) { const q = 4 + azar() * 10; piezas.pon(x + (azar() - .5) * an * .3, al + q / 2, z + (azar() - .5) * pr * .3, .35, q, .35); }
  }
  torres.en(escena, hormigon({ tono: "#6f8488", ventanas: .05 })); piezas.en(escena, hormigon({ tono: "#8a9b9e", ao: 6 })); luces.en(escena, neon("#c9f5f7", 2));

  /* puentes de celosía cruzando las avenidas */
  const pu = new Cajas();
  const puente = (c, ang, largo, y, h) => {
    const d = V(Math.cos(ang), 0, Math.sin(ang)), n = V(-d.z, 0, d.x), p = (s, yy, o) => c.clone().addScaledVector(d, s).addScaledVector(n, o).setY(yy);
    for (const o of [-2.4, 2.4]) { pu.viga(p(-largo, y, o), p(largo, y, o), 1.1).viga(p(-largo, y + h, o), p(largo, y + h, o), 1.3);
      const t = h * 1.05; for (let s = -largo; s < largo - t / 2; s += t) { pu.viga(p(s, y, o), p(s + t, y + h, o), .6).viga(p(s + t, y, o), p(s, y + h, o), .6).viga(p(s, y, o), p(s, y + h, o), .7); } }
    pu.m.push(new THREE.Matrix4().compose(c.clone().setY(y - .9), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -ang), V(largo * 2, .7, 6.4)));
    const pilas = largo > 60 ? [-largo, -largo / 2, largo / 2, largo] : [-largo, largo], hp = y - 1.25, op = new THREE.Group();
    for (const s of pilas) { const q = p(s, 0, 0); pu.pon(q.x, (hp - FONDO) / 2, q.z, 3.2, hp + FONDO, 7.4, -ang).pon(q.x, hp - .6, q.z, 4.4, 1.2, 8, -ang).pon(q.x, .6 - FONDO, q.z, 5, 1.2, 9, -ang); solido(op, q.x, q.z, 2, 4, hp, -ang); }
  };
  for (const b of BARRIOS) if (b !== BARRIOS[0]) { puente(b.dir.clone().multiplyScalar(43), b.a, 46, 24, 7); puente(b.dir.clone().multiplyScalar(134), b.a + .12, 80, 46, 10); }
  puente(V(-60, 0, -196), .5, 80, 62, 9);
  /* viaducto curvo que rodea la ciudad (los puentes blandos de la escena Poder) */
  const vi = new Cajas(), vl = new Cajas(); let ant = null, antF = true;
  for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, y = 21 + Math.sin(a * 3) * 4, q = V(Math.sin(a) * VIA, y, -Math.cos(a) * VIA); const fuera = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .36;
    if (ant && !fuera && !antF) { const m = ant.clone().add(q).multiplyScalar(.5), rum = Math.atan2(q.x - ant.x, q.z - ant.z), lg = ant.distanceTo(q) * 1.03, inc = -Math.asin((q.y - ant.y) / ant.distanceTo(q)); vi.pon(m.x, m.y, m.z, 8, 1.5, lg, rum, inc); const ex = V(Math.cos(rum), 0, -Math.sin(rum)); for (const o of [-3.8, 3.8]) vi.pon(m.x + ex.x * o, m.y + 1.3, m.z + ex.z * o, .5, 1.4, lg, rum, inc); vl.pon(m.x + ex.x * 4.03, m.y - .1, m.z + ex.z * 4.03, .06, .16, lg, rum, inc); vl.pon(m.x - ex.x * 4.03, m.y - .1, m.z - ex.z * 4.03, .06, .16, lg, rum, inc);
      if (i % 6 === 0) { for (let k = 0; k < 7; k++) { const h = k / 6; const an = 2.2 + Math.pow(h, 3) * 6; vi.pon(q.x, (q.y - 1) * (h * .86 + .07), q.z, an, (q.y - 1) / 6.5, 2.4 + h, rum); } if (!andable(q.x, q.z)) vi.pon(q.x, -FONDO / 2, q.z, 2.2, FONDO, 2.4, rum); const o = new THREE.Group(); solido(o, q.x, q.z, 1.6, 1.6, 30, rum); } }
    ant = q; antF = fuera; }
  vi.en(escena, hormigon({ tono: "#74858a", ao: 8 })); vl.en(escena, neon("#4fe3f0", 1.2));
  pu.en(escena, hormigon({ tono: "#56666b", ao: 4 }));
  /* los arcos: dos vigas curvas que bajan hasta sus zapatas, con una línea de luz por encima */
  const ar = new Cajas(), al_ = new Cajas(), oa = new THREE.Group();
  for (const A of ARCOS) { const n = A.d.clone().cross(V(0, 1, 0)).normalize(), pt = (t, k = 0, o = 0) => A.c.clone().addScaledVector(A.d, Math.cos(t) * (A.R + k)).addScaledVector(n, o).setY(Math.sin(t) * (A.H + k)), N = 28;
    for (let i = 0; i < N; i++) { const t0 = i / N * Math.PI, t1 = (i + 1) / N * Math.PI; for (const o of [-1.7, 1.7]) ar.viga(pt(t0, 0, o), pt(t1, 0, o), 3.4); al_.viga(pt(t0, 1.85), pt(t1, 1.85), .2); }
    for (const s of [-1, 1]) { const p = A.c.clone().addScaledVector(A.d, s * A.R); ar.pon(p.x, -FONDO / 2, p.z, 5.4, FONDO, 6.8, -Math.atan2(A.d.z, A.d.x)).pon(p.x, -FONDO + 2, p.z, 9, 4, 11, -Math.atan2(A.d.z, A.d.x)); solido(oa, p.x, p.z, 3.6, 4.6, 70, -Math.atan2(A.d.z, A.d.x)); } }
  ar.en(escena, hormigon({ tono: "#a9bcbe", ao: 6 })); al_.en(escena, neon("#d8fbfc", 3));
}

/* ---------- la plaza: bloques para saltar y la luna cian ---------- */
{
  const b = new Cajas(), osc = new Cajas(), luz = new Cajas(), o = new THREE.Group();
  const bloque = (x, z, an, pr, al, ry = 0, sube = 0) => { b.pon(x, al / 2 + sube, z, an, al, pr, ry); osc.pon(x, .06, z, an + .5, .12, pr + .5, ry); solido(o, x, z, an / 2, pr / 2, al + sube, ry); };
  /* plinto del centro */
  for (const [l, h] of [[9, .3], [7, .6]]) { b.pon(0, h / 2, 0, l, h, l, .785); solido(o, 0, 0, l / 2, l / 2, h, .785); } luz.pon(0, .31, 0, 7.12, .05, 7.12, .785);
  /* cuatro escaladas, una en cada esquina de la plaza */
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, d = V(Math.sin(a), 0, -Math.cos(a)), n = V(-d.z, 0, d.x), ry = -a, en = (s, w) => d.clone().multiplyScalar(s).addScaledVector(n, w), gi = i % 2 ? -1 : 1;
    const q = (s, w, an, pr, al) => { const r = en(s, w * gi); bloque(r.x, r.z, an, pr, al, ry); return r; };
    q(19, -3, 4, 3, .8); q(22, 1.5, 3.4, 3.4, 1.7); q(26, 5.2, 3.6, 3.2, 2.7); q(30.5, 2.2, 3.4, 3.4, 3.7); const t = q(34.5, -3, 7.5, 6, 4.7);
    q(24.5, -5.5, 5.5, 1.4, .55); q(33, 8.6, 2.2, 7, 1.2); q(21, 7.2, 1.6, 1.6, 1.1); q(37, 4.4, 4, 4, 9);
    luz.pon(t.x, 4.62, t.z, 7.56, .06, 6.06, ry); }
  b.en(escena, hormigon({ tono: "#93a2a5", ao: 1.2 })); osc.en(escena, MHO); luz.en(escena, neon("#4fe3f0", 1.5));
  /* la luna cian de la escena Poder, con losas flotando delante */
  const lu = new THREE.Mesh(new THREE.CircleGeometry(21, 64), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, transparent: true, depthWrite: false, fragmentShader: `varying vec2 vUv; void main(){ float d=length(vUv-.5)*2.; float a=1.-smoothstep(.975,1.,d); gl_FragColor=vec4(mix(vec3(.16,.86,.93),vec3(.07,.62,.72),vUv.y),a*.92); 
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); lu.position.set(74, 96, -205); lu.lookAt(0, 0, 0); escena.add(lu);
  /* (las losas que flotaban delante de la luna, quitadas: nada sin apoyo) */
}

/* ---------- rótulos, pantallas y nodos ---------- */
const NODOS = [], ANIMA = ANIMA_, CIMA = {};
function textura(an, al, pinta) { const c = document.createElement("canvas"); c.width = an; c.height = al; pinta(c.getContext("2d"), an, al); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function materialTexto(tex, f = 1.25) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, uM: { value: tex }, uF: { value: f } }, vertexShader: VERT, transparent: true, depthWrite: false,
    fragmentShader: NIEBLA + `varying vec3 vW; varying vec2 vUv; uniform sampler2D uM; uniform float uF; void main(){ vec4 t=texture2D(uM,vUv); if(t.a<.02) discard; float l=length(vW-cameraPosition); gl_FragColor=vec4(t.rgb*uF,t.a*exp(-l*uDens*.3));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
}
function rotulo(txt, alto, color = "#dbe6e7", fuente = "PerdidaSenal, Anton, Impact", f = 1.25) {
  const px = 150, med = document.createElement("canvas").getContext("2d"); med.font = `${px}px ${fuente}`; const w = Math.min(2048, Math.ceil(med.measureText(txt).width) + 24);
  const t = textura(w, 200, (g, a) => { g.font = `${px}px ${fuente}`; g.fillStyle = color; g.textBaseline = "middle"; g.textAlign = "center"; g.fillText(txt, a / 2, 106, a - 12); });
  return new THREE.Mesh(new THREE.PlaneGeometry(alto * w / 200, alto), materialTexto(t, f));
}
const cargador = new THREE.TextureLoader();
const NIEVE = textura(64, 36, (g, a, b) => { const d = g.createImageData(a, b); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 90 + 20; d.data[i] = v * .8; d.data[i + 1] = v; d.data[i + 2] = v * 1.05; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); });
function pantalla(url, an, al, { color = "#4fe3f0", fuerza = 1.15, gris = .45 } = {}) {
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uM: { value: NIEVE }, uA: { value: 1 }, uC: { value: new THREE.Color(color) }, uF: { value: fuerza }, uG: { value: gris }, uS: { value: azar() * 50 }, uOn: { value: 0 } }, vertexShader: VERT,
    fragmentShader: NIEBLA + `varying vec3 vW; varying vec2 vUv; uniform sampler2D uM; uniform vec3 uC; uniform float uA,uF,uG,uS,uOn;
void main(){ float t=uT+uS; vec2 p=vUv; float pico=step(.965,h21(vec2(floor(t*3.),uS)))*(1.-uOn*.7); float fila=floor(p.y*34.);
  p.x+=(h21(vec2(fila,floor(t*18.)))-.5)*.16*pico; p.y=fract(p.y+pico*.08*sin(t*9.));
  vec2 q=p-.5; if(uA>1.) q.x/=uA; else q.y*=uA; q+=.5; float d=.0022+.006*pico;
  vec3 c=vec3(texture2D(uM,q+vec2(d,0.)).r,texture2D(uM,q).g,texture2D(uM,q-vec2(d,0.)).b);
  c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*mix(vec3(1.),uC,.25),uG*(1.-uOn)); c*=.82+.18*sin(vUv.y*620.); c+=uC*.10*smoothstep(.06,0.,abs(fract(vUv.y+t*.13)-.5)-.02);
  vec2 b=abs(vUv-.5); c*=1.-.5*dot(vUv-.5,vUv-.5)*2.2; float l=length(vW-cameraPosition); c*=uF*(1.+.35*uOn); gl_FragColor=vec4(mix(c,cielo(normalize(vW-cameraPosition)),1.-exp(-l*uDens*.55)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  if (url) cargador.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; m.uniforms.uM.value = t; m.uniforms.uA.value = (t.image.width / t.image.height) / (an / al); if (m.uniforms.uA.value > 1) m.uniforms.uA.value = m.uniforms.uA.value; });
  return new THREE.Mesh(new THREE.PlaneGeometry(an, al), m);
}
function nodo(grupo, obj, datos, x, z, radio = 9) {
  obj.updateWorldMatrix?.(true, true); grupo.updateMatrixWorld(true);
  const n = { datos, pos: V(x, 0, z).applyMatrix4(grupo.matrixWorld), radio, obj, pant: [] };
  obj.traverse(o => { o.userData.nodo = n; if (o.material?.uniforms?.uOn) n.pant.push(o.material.uniforms.uOn); }); NODOS.push(n); return n;
}
const pieza = id => D.piezas.find(p => p.id === id);
const grupos = {};
for (const b of BARRIOS) { const g = new THREE.Group(); g.position.copy(b.centro); g.rotation.y = -b.a; escena.add(g); g.updateMatrixWorld(true); grupos[b.id] = g; b.grupo = g; }

/* monolito con pantalla: lo usan varios barrios */
function monolito(g, x, z, ry, datos, { an = 8, al = 4.6, y = 4.4, color, marco = MHO, img, gris, titulo, sub } = {}) {
  const k = new THREE.Group(); k.position.set(x, 0, z); k.rotation.y = ry; g.add(k);
  const c = new Cajas(); c.pon(0, y, -.7, an + 1.2, al + 1.2, 1.2).pon(-an * .33, (y - al / 2) / 2, -.8, 1.1, y - al / 2, 1.5).pon(an * .33, (y - al / 2) / 2, -.8, 1.1, y - al / 2, 1.5).pon(0, .25, -.6, an + 2.4, .5, 3.4).pon(0, y + al / 2 + 1.1, -.5, an + 2.6, 1.1, 3); c.en(k, marco);
  const p = pantalla(img, an, al, { color, gris }); p.position.set(0, y, -.04); k.add(p);
  const l = new Cajas().pon(0, y - al / 2 - .2, .02, an, .07, .07); l.en(k, neon(color));
  const t = rotulo(titulo || datos.titulo, 1.6, "#e8f0f0"); const maxW = an + .6; if (t.geometry.parameters.width > maxW) t.scale.setScalar(maxW / t.geometry.parameters.width); t.position.set(0, y - al / 2 - 1.2, .25); k.add(t);
  if (sub) { const s = rotulo(sub, .62, color, "'IBM Plex Mono', monospace", 1.1); if (s.geometry.parameters.width > maxW) s.scale.setScalar(maxW / s.geometry.parameters.width); s.position.set(0, y + al / 2 + 1.1, 1.03); k.add(s); }
  solido(g, x, z, an / 2 + .9, 1.6, y + al / 2 + 2, ry);
  const f = V(0, 0, 4).applyEuler(new THREE.Euler(0, ry, 0)); nodo(g, k, datos, x + f.x, z + f.z, 8.5); return k;
}

/* --- puerta de cada barrio: pilón con el nombre en vertical --- */
for (const b of BARRIOS) {
  if (b.id === "pelicula") continue; const g = b.grupo, z = RADIO - 30;
  for (const sx of [-1, 1]) { const c = new Cajas().pon(sx * 12.5, 8, z, 3.4, 16, 3.4).pon(sx * 12.5, 16.8, z, 5.4, 1.6, 5.4).pon(sx * 12.5, .5, z, 5, 1, 5); c.en(g, MHO); new Cajas().pon(sx * 10.72, 8.4, z + 1.2, .1, 13, .1).en(g, neon(b.color)); solido(g, sx * 12.5, z, 2.5, 2.5, 17); }
  const d = new Cajas().pon(0, 17.4, z, 30, 2.6, 3.2).pon(0, 12.6, z, 21.6, .7, 1.2); d.en(g, MHO);
  const t = rotulo(b.nombre, 3.6, b.color); if (t.geometry.parameters.width > 20.5) t.scale.setScalar(20.5 / t.geometry.parameters.width); t.position.set(0, 14.9, z + 1.4); g.add(t);
  const t2 = rotulo(b.nombre, 3.6, b.color); t2.scale.copy(t.scale); t2.position.set(0, 14.9, z - 1.4); t2.rotation.y = Math.PI; g.add(t2);
}

/* --- PELÍCULA: avenida de seis pantallas y la cabeza al fondo --- */
{
  const g = grupos.pelicula, b = BARRIOS.find(x => x.id === "pelicula"), esc = D.piezas.filter(p => p.barrio === "pelicula" && p.tipo === "Escena");
  esc.forEach((e, i) => { const l = i % 2 ? 1 : -1, z = 34 - i * 10.4; monolito(g, l * 12.5, z, -l * .82, e, { color: b.color, img: e.img, gris: .7, sub: e.pre, an: 9, al: 5.2, y: 4.9 }); });
  /* la cabeza-edificio de la escena 4, aligerada, con su textura */
  const base = new URL("individuo/", import.meta.url).href, K = .62;
  const [inf, bin, tex] = await Promise.all([fetch(base + "cabeza.json").then(r => r.json()), fetch(base + "cabeza.bin").then(r => r.arrayBuffer()), cargador.loadAsync(base + "cabeza_color.jpg")]);
  const n = inf.nv; let o = 0; const par = () => { o = (o + 3) & ~3; }, ge = new THREE.BufferGeometry();
  const q16 = new Uint16Array(bin, o, n * 3); o += n * 6; const nor = new Int8Array(bin, o, n * 3); o += n * 3; par(); const uv = new Uint16Array(bin, o, n * 2); o += n * 4; par(); const ix = new Uint32Array(bin, o, inf.ni);
  const pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = (q16[i] / 65535 * inf.ex + inf.min[i % 3]) * K;
  ge.setAttribute("position", new THREE.BufferAttribute(pos, 3)); ge.setAttribute("normal", new THREE.BufferAttribute(nor, 3, true)); ge.setAttribute("uv", new THREE.BufferAttribute(uv, 2, true)); ge.setIndex(new THREE.BufferAttribute(ix, 1));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mc = new THREE.ShaderMaterial({ uniforms: { ...U, uM: { value: tex } }, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: NIEBLA + SOMBRA + `varying vec3 vW,vN; varying vec2 vUv; uniform sampler2D uM; uniform vec3 uSol;
void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 t=texture2D(uM,vUv).rgb; float l=max(dot(t,vec3(.3,.6,.1)),.02); vec3 c=mix(t,vec3(l)*vec3(.82,.98,1.),.6)*1.7+.018; c*=.36+.3*N.y+1.45*max(dot(N,normalize(uSol+vec3(.1,0.,.35))),0.)*(.25+.75*sombra(vW,N*3.)); c*=mix(.6,1.,smoothstep(0.,12.,vW.y));
  gl_FragColor=vec4(niebla(c,vW),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const cara = new THREE.Mesh(ge, mc); cara.position.set(2.6 * K, 8.7 * K, -38 - 90 * K); g.add(cara); solido(g, 0, -38 - 63 * K, 30, 27 * K, 42);
  new Cajas().pon(0, .2, -40, 66, .4, 10).en(g, MH); new Cajas().pon(0, -FONDO / 2, -38 - 63 * K, 62, FONDO + .2, 56 * K + 14).pon(0, -.3, -38 - 63 * K, 64, .6, 56 * K + 16).en(g, hormigon({ tono: "#5d6e72", ao: 30 }));
  const hc = new THREE.Group(); g.add(hc); const tapa = new THREE.Mesh(CUBO, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); tapa.userData.sinSombra = true; tapa.scale.set(54, 40, 20); tapa.position.set(0, 20, -50); hc.add(tapa); nodo(g, hc, pieza("la-pelicula"), 0, -6, 13);
  CIMA.grupo = g; CIMA.y = (57.15 + 8.7) * K; CIMA.z = -38 - 6.5 * K;
}
/* --- ADDONS: un plató con croma, focos y tres monitores de campo --- */
{
  const g = grupos.addons, b = BARRIOS.find(x => x.id === "addons"), lista = D.piezas.filter(p => p.barrio === "addons");
  /* ciclorama: media caña verde */
  const per = [[0, 0]], pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push([6 * Math.sin(a), 6 - 6 * Math.cos(a)]); } pts.push([6, 21]); const forma = [[-20, .02], ...pts.map(([x, y]) => [x, y + .02])];
  const ve = [], ix = []; const AN = 34; forma.forEach(([z, y]) => { ve.push(-AN, y, -z - 24, AN, y, -z - 24); }); for (let i = 0; i < forma.length - 1; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const gc = new THREE.BufferGeometry(); gc.setAttribute("position", new THREE.Float32BufferAttribute(ve, 3)); gc.setIndex(ix); gc.computeVertexNormals();
  const mc = new THREE.ShaderMaterial({ uniforms: { ...U, uC: { value: new THREE.Color("#2fbf63") } }, vertexShader: VERT.replace("vUv=uv;", "vUv=vec2(0.);"), side: THREE.DoubleSide,
    fragmentShader: NIEBLA + `varying vec3 vW,vN; uniform vec3 uC; void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; float n=ruido(vW.xz*.1+vW.y*.07); vec3 c=uC*(.34+.3*n+.25*N.y); gl_FragColor=vec4(niebla(c,vW),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  g.add(new THREE.Mesh(gc, mc)); solido(g, 0, -31.5, 36, 2.2, 21);
  const est = new Cajas(); for (let i = -4; i <= 4; i++) est.pon(i * 8.2, 11, -32.4, .5, 22, .5).pon(i * 8.2, 5.5, -35, .4, 12, .4, 0, -.45); est.pon(0, 21.6, -31.5, 70, .8, .8); est.en(g, MHO);
  /* marcadores tipo ArUco pegados en el croma (RASTRO) */
  const bl = new Cajas(), ng = new Cajas(); for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { const x = (i - 3) * 8.4, y = 9.4 + j * 4.6, q = .42; bl.pon(x, y, -29.92, 3, 3, .06); ng.pon(x, y, -29.88, 2.5, 2.5, .06);
    for (let a = 0; a < 4; a++) for (let d = 0; d < 4; d++) if (azar() > .5) bl.pon(x + (a - 1.5) * q, y + (d - 1.5) * q, -29.83, q, q, .06); } bl.en(g, neon("#cfd9d8", .75)); ng.en(g, MHO.clone().copy(hormigon({ tono: "#10181a" })));
  /* parrilla de focos (PLATÓ) */
  const tr = new Cajas(); for (const z of [-6, -20]) tr.viga(V(-30, 19, z), V(30, 19, z), .5).viga(V(-30, 20.2, z), V(30, 20.2, z), .35); for (let x = -28; x <= 28; x += 2.6) for (const z of [-6, -20]) tr.viga(V(x, 19, z), V(x + 1.3, 20.2, z), .16).viga(V(x + 1.3, 20.2, z), V(x + 2.6, 19, z), .16);
  for (const s of [-30, 30]) for (const z of [-6, -20]) { tr.pon(s, 10, z, .9, 20, .9); solido(g, s, z, .6, .6, 20); }
  const haz = new THREE.ShaderMaterial({ uniforms: { ...U, uC: { value: new THREE.Color("#cfe9dc") } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: VERT,
    fragmentShader: NIEBLA + `varying vec3 vW,vN; varying vec2 vUv; uniform vec3 uC; void main(){ vec3 v=normalize(cameraPosition-vW); float e=pow(abs(dot(normalize(vN),v)),1.6); float n=.7+.3*ruido(vW.xz*.4+vW.y*.3+uT*.25); gl_FragColor=vec4(uC,pow(clamp(vUv.y,0.,1.),1.6)*e*.16*n); }` });
  [-18, -6, 6, 18].forEach((x, i) => { tr.pon(x, 18, -6, 1.5, 1.5, 1.9, 0, .9); const co = new THREE.Mesh(new THREE.ConeGeometry(4.6, 17, 28, 1, true), haz); co.position.set(x, 9.6, -13); co.rotation.x = .48; g.add(co); ANIMA.push(t => { co.rotation.z = Math.sin(t * .35 + i * 1.7) * .16; }); }); tr.en(g, MHO);
  lista.forEach((p, i) => { const n = lista.length, a = n > 1 ? (i / (n - 1) - .5) * 1.5 : 0; monolito(g, Math.sin(a) * 25, 8 - Math.cos(a) * 24, -a, p, { color: b.color, img: p.img, gris: .1, sub: p.pre, an: 8.4, al: 5.4, y: 5 }); });
  /* cámara sobre trípode: la que mueve RASTRO */
  const k = new THREE.Group(); k.position.set(0, 0, 16); g.add(k); const ca = new Cajas(); for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28 + .5; ca.viga(V(0, 2.9, 0), V(Math.sin(a) * 1.3, 0, Math.cos(a) * 1.3), .14); } ca.en(k, MHO);
  const cab = new THREE.Group(); cab.position.y = 3.3; k.add(cab); new Cajas().pon(0, 0, 0, .9, .9, 1.7).pon(0, 0, -1.15, .6, .6, .7).pon(.62, .2, .3, .1, .5, .8).pon(0, .62, .2, .16, .35, .9).en(cab, MHO); new Cajas().pon(0, .5, -.6, .12, .12, .12).en(cab, neon("#ff4a3d", 3)); solido(g, 0, 16, 1, 1, 4);
  ANIMA.push((t, dt, yo) => { const p = k.worldToLocal(yo.clone()); const q = Math.atan2(-p.x, -p.z); cab.rotation.y += Math.atan2(Math.sin(q - cab.rotation.y), Math.cos(q - cab.rotation.y)) * Math.min(1, dt * 2); });
}
/* --- SONIDO: campo de columnas que hacen de ecualizador --- */
let ESPECTRO = new Float32Array(32);
{
  const g = grupos.sonido, b = BARRIOS.find(x => x.id === "sonido"), lista = D.piezas.filter(p => p.barrio === "sonido");
  const N = 40, M = 13, im = new THREE.InstancedMesh(CUBO, MHO, N * M), tp = new THREE.InstancedMesh(CUBO, neon(b.color, 1.5), N * M); im.frustumCulled = tp.frustumCulled = false; g.add(im, tp); const m4 = new THREE.Matrix4();
  const niv = new Float32Array(N).fill(1);
  ANIMA.push((t, dt, yo) => { if (yo.distanceTo(g.position) > 75 && im.userData.ya) return; im.userData.ya = 1; let i = 0;
    for (let a = 0; a < N; a++) { const f = Math.abs(a - N / 2 + .5) / (N / 2), s = ESPECTRO[Math.min(31, f * 26 | 0)], o = s * 9 + 1.2 * (1 + Math.sin(t * 1.6 + a * .45)) + .9 * (1 + Math.sin(t * 2.7 - a * .9)); niv[a] += (o - niv[a]) * Math.min(1, dt * (o > niv[a] ? 16 : 5)); }
    for (let a = 0; a < N; a++) for (let d = 0; d < M; d++) { const k = Math.max(0, a - 0), h = .5 + niv[k] * (.25 + .75 * Math.sin((d + 1) / (M + 1) * 3.14)) + d * .5; const x = (a - N / 2 + .5) * 1.55, z = -24 - d * 1.55 - Math.abs(x) * -.18; m4.makeScale(1.2, h, 1.2).setPosition(x, h / 2, z + Math.abs(x) * .22); im.setMatrixAt(i, m4); m4.makeScale(1.22, .1, 1.22).setPosition(x, h + .05, z + Math.abs(x) * .22); tp.setMatrixAt(i++, m4); }
    im.instanceMatrix.needsUpdate = tp.instanceMatrix.needsUpdate = true; });
  for (let x = -28; x <= 28; x += 7) solido(g, x, -33 + Math.abs(x) * .4, 3.6, 11, 12);
  /* torres de altavoces */
  for (const s of [-1, 1]) { const k = new THREE.Group(); k.position.set(s * 29, 0, -2); k.rotation.y = -s * .75; g.add(k); new Cajas().pon(0, 11, 0, 10, 22, 8).pon(0, .4, 0, 12, .8, 10).en(k, MHO); solido(g, s * 29, -2, 5.6, 4.6, 22, -s * .75);
    [[4.6, 3.6], [12.4, 3.6], [18.6, 1.7]].forEach(([y, r], i) => { const aro = new THREE.Mesh(new THREE.TorusGeometry(r, .22, 8, 40), neon(b.color, 1.1)); aro.position.set(0, y, 4.1); k.add(aro); const co = new THREE.Mesh(new THREE.CylinderGeometry(r * .95, r * .3, 1.6, 36, 1, true).rotateX(Math.PI / 2), hormigon({ tono: "#2a3437", ao: 1 })); co.material.side = THREE.DoubleSide; co.position.set(0, y, 3.5); k.add(co); const cu = new THREE.Mesh(new THREE.SphereGeometry(r * .36, 20, 14), MH); cu.position.set(0, y, 3); k.add(cu); ANIMA.push(() => { const e = ESPECTRO[i * 3 + 1] || 0; cu.position.z = 3 + e * 1.1; aro.material.uniforms.uF.value = .8 + e * 2.2; }); }); }
  lista.forEach((p, i) => { const n = lista.length, a = n > 1 ? (i / (n - 1) - .5) * 1.3 : 0; monolito(g, Math.sin(a) * 22, 12 - Math.cos(a) * 20, -a, p, { color: b.color, img: p.img, gris: 0, sub: p.pre, an: 8.4, al: 5.6, y: 5.1 }); });
  /* mesa de mezclas: de ella salen los cables a las columnas y a los altavoces */
  const me = new Cajas(); me.pon(0, .55, 8, 6.4, 1.1, 2.8).pon(0, 1.25, 7.6, 6.4, .5, 1.6, 0, -.35).pon(0, .05, 8, 7.2, .1, 3.6); me.en(g, MHO); solido(g, 0, 8, 3.4, 1.6, 1.6);
  const bo = new Cajas(); for (let i = 0; i < 12; i++) bo.pon(-2.75 + i * .5, 1.52, 7.5, .14, .06, .7, 0, -.35); bo.en(g, neon(b.color, 1.4));
  const cb = new Cajas(), cj = new Cajas(), cable = (...ps) => { for (let i = 0; i < ps.length - 1; i++) tramo(ps[i], ps[i + 1]); }, tramo = (a, z) => { const n = Math.max(4, a.distanceTo(z) / 2.2 | 0), d = z.clone().sub(a), nn = V(-d.z, 0, d.x).normalize(), f = azar() * 6; let ant = a;
    for (let k = 1; k <= n; k++) { const t = k / n, r = a.clone().lerp(z, t).addScaledVector(nn, Math.sin(t * Math.PI * 2 + f) * Math.sin(t * Math.PI) * .9); cb.viga(ant, r, .2); ant = r; } };
  for (const x of [-12, -4, 4, 12]) { const fz = -24 + Math.abs(x) * .4 + .7; const sx = Math.sign(x); cable(V(x * .2, .1, 6.5), V(sx * (6.2 + Math.abs(x) * .12), .1, -2), V(sx * (6.2 + Math.abs(x) * .12), .1, -11), V(x, .1, fz)); cj.pon(x, .3, fz - .1, .9, .6, .5); }
  for (const sx of [-1, 1]) cable(V(sx * 3.1, .1, 8), V(sx * 24.5, .1, -.5));
  cb.en(g, hormigon({ tono: "#171f21", ao: .1 })); cj.en(g, MHO);
}
/* --- CASTING: el muro de teles del reel «Pantallas vacías», buscando rostros --- */
{
  const g = grupos.casting, b = BARRIOS.find(x => x.id === "casting"), p = pieza("casting");
  new Cajas().pon(0, .12, -6, 62, .24, 60).en(g, MH); solido(g, 0, -6, 31, 30, .24);
  const marco = new Cajas(), vid = new Cajas(), luz = new Cajas(); let n = 0;
  for (let j = 0; j < 4; j++) for (let i = -4; i <= 4; i++) { if (Math.abs(i) < 2 && (j === 1 || j === 2)) continue; const x = i * 5.5, y = 2.6 + j * 3.9, z = -20 + Math.abs(i) * Math.abs(i) * .34, ry = -i * .12; marco.pon(x, y, z - .5, 5.1, 3.5, 1, ry); if (j === 0) { marco.pon(x + Math.sin(ry) * -1.3, 8.1, z - 1.3 * Math.cos(ry), 5.1, 16.2, 1.8, ry); marco.pon(x, .4, z - .6, 5.6, .8, 2.6, ry); } vid.pon(x + Math.sin(ry) * .03, y, z + .01, 4.6, 3, .06, ry); n++; }
  marco.pon(0, 8.4, -21.6, 52, 17.4, 1).pon(0, 17.8, -18.6, 56, 1.8, 9.2).pon(-25, 9, -15.5, 3, 18, 4).pon(25, 9, -15.5, 3, 18, 4); marco.en(g, MHO); solido(g, 0, -21, 27, 2.4, 18);
  for (const x of [-25, 25]) luz.pon(x, 9, -13.46, .12, 14, .06); luz.pon(0, 16.88, -14.1, 46, .08, .08); luz.en(g, neon(b.color, 1.2));
  vid.en(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: NIEBLA + `varying vec3 vW,vN,vO; varying vec2 vUv;
void main(){ float s=h21(floor(vO.xz*3.)+floor(vO.y*3.)), paso=floor(uT*(.35+s*.5)+s*40.), on=step(.42,h21(vec2(paso,s*91.))); float t=uT+s*30.; vec2 p=vUv;
  float nieve=h21(floor(p*vec2(96.,64.))+floor(t*24.)); float barra=smoothstep(.12,0.,abs(fract(p.y+t*(.1+s*.2))-.5));
  /* una silueta vacía: cabeza y hombros sin cara */
  vec2 q=(p-vec2(.5,.56))*vec2(1.5,1.); float cab=smoothstep(.185,.165,length(q*vec2(1.15,.9))), hom=smoothstep(.02,0.,length(max(abs(p-vec2(.5,.05))-vec2(.2,.16),0.))-.1);
  float sil=max(cab,hom); vec3 c=mix(vec3(.30,.42,.43),vec3(.04,.06,.065),sil)*(.75+.35*nieve); c+=vec3(.3,.1,.08)*barra*.5; c*=.8+.2*sin(p.y*300.); c*=1.-.7*dot(p-.5,p-.5)*2.;
  c=mix(vec3(.016,.022,.024)+.02*nieve,c*1.25,on); float l=length(vW-cameraPosition); gl_FragColor=vec4(mix(c,cielo(normalize(vW-cameraPosition)),1.-exp(-l*uDens*.55)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  /* en el centro, la que falta */
  const k = new THREE.Group(); k.position.set(0, 8.45, -19.4); g.add(k); new Cajas().pon(0, 0, -.5, 16.2, 7.4, 1).en(k, MHO); const tp = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 6.6), neon("#07090a", 1)); tp.position.z = .03; k.add(tp); new Cajas().pon(0, -3.4, .06, 15.4, .08, .06).pon(0, 3.4, .06, 15.4, .08, .06).en(k, neon(b.color, 1.6));
  const a = rotulo("¿EL TUYO?", 3.6, "#e8f0f0", "PerdidaBloque, Anton, Impact", 1.3); if (a.geometry.parameters.width > 14) a.scale.setScalar(14 / a.geometry.parameters.width); a.position.set(0, .7, .1); k.add(a); const a2 = rotulo("Casting abierto · Galicia · +18", .8, b.color, "'IBM Plex Mono', monospace", 1.3); a2.position.set(0, -2, .1); k.add(a2); ANIMA.push(t => { a2.visible = Math.sin(t * 3) > -.75; });
  nodo(g, k, p, 0, -11, 10);
  /* a los lados, el proyecto y las redes */
  const otras = D.piezas.filter(x => x.barrio === "casting" && x.id !== "casting"); otras.forEach((e, i) => { const l = i % 2 ? 1 : -1; monolito(g, l * 18.5, -3.5, -l * .8, e, { color: b.color, img: e.img, gris: .7, sub: e.pre, an: 8.4, al: 5, y: 4.9 }); });
  /* fichas de la convocatoria en el camino */
  (p.datos || []).forEach(([x, y], i) => { const l = i % 2 ? 1 : -1, z = 23 - (i >> 1) * 8, r = new THREE.Group(); r.position.set(l * 9.5, 0, z); r.rotation.y = -l * .6; g.add(r); new Cajas().pon(0, 2.1, -.3, 5.4, 4.2, .5).pon(0, .3, -.3, 6.4, .6, 1.6).en(r, MHC); solido(g, l * 9.5, z, 3, .8, 4.4, -l * .6);
    const tex = textura(640, 440, (c, w, h) => { c.fillStyle = "#dbe6e7"; c.fillRect(0, 0, w, h); c.fillStyle = "#ff4a3d"; c.fillRect(0, 0, w, 14); c.fillStyle = "#0a1112"; c.font = "92px PerdidaBloque, Anton, Impact"; c.fillText(x.toUpperCase(), 36, 138, w - 72); c.font = "500 37px 'IBM Plex Mono', monospace"; let li = "", yy = 220; for (const q of y.split(" ")) { if (c.measureText(li + q).width > w - 72) { c.fillText(li, 36, yy); yy += 50; li = ""; } li += q + " "; } c.fillText(li, 36, yy); });
    const m = materialTexto(tex, .62); m.transparent = false; m.depthWrite = true; const h = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.44), m); h.position.set(0, 2.3, -.02); r.add(h); });
}
/* ---------- el título, apretado entre dos vigas de un pórtico en la plaza; la tilde, tallada en la viga de arriba ---------- */
{
  await document.fonts.load("58px Anton").catch(() => {});
  const W = 400, H = 86, q = .155, pinta = t => { const f = document.createElement("canvas"); f.width = W; f.height = H; const g = f.getContext("2d"); g.fillStyle = "#fff"; g.font = "58px Anton, Impact, sans-serif"; g.textBaseline = "middle"; g.textAlign = "center"; g.fillText(t, W / 2, H / 2 + 9, W - 6); return g.getImageData(0, 0, W, H).data; };
  const sin = pinta("PERDIDA DEL ALMA"), con = pinta("PÉRDIDA DEL ALMA"), c = new Cajas(), cy = new Cajas(), ti = new Cajas(); let arriba = H, abajo = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (sin[(y * W + x) * 4 + 3] > 128) { arriba = Math.min(arriba, y); abajo = y; }
  const filas = (d, fn) => { for (let y = 0; y < H; y++) { let x0 = -1; for (let x = 0; x <= W; x++) { const on = x < W && fn(y * W + x); if (on && x0 < 0) x0 = x; if (!on && x0 >= 0) { d(y, x0, x); x0 = -1; } } } };
  filas((y, x0, x) => { const w = (x - x0) * q, px = ((x0 + x) / 2 - W / 2) * q, py = (H / 2 - y) * q; c.pon(px, py, 0, w, q * 1.02, 1.5); if (y % 4 === 0) cy.pon(px, py, .76, w, q * .5, .04); }, i => sin[i * 4 + 3] > 128);
  filas((y, x0, x) => { if (y < arriba) ti.pon(((x0 + x) / 2 - W / 2) * q, (H / 2 - y) * q, 2.02, (x - x0) * q, q * 1.02, .06); }, i => con[i * 4 + 3] > 128 && sin[i * 4 + 3] <= 128);
  const ya = 28.9, ky = ya - ((H / 2 - arriba) * q + q / 2), yb = ky + (H / 2 - abajo) * q - q / 2;
  const k = new THREE.Group(); k.position.set(0, ky, -44.4); escena.add(k); c.en(k, hormigon({ tono: "#b9c6c7", ao: 1 })); cy.en(k, neon("#4fe3f0", 1.35)); ti.en(k, hormigon({ tono: "#0b1214", ao: .1 }));
  const p = new Cajas().pon(0, ya + 1.2, -44.4, 78, 2.4, 4).pon(0, yb - 1.2, -44.4, 72, 2.4, 4).pon(-35, 16, -44.4, 4.4, 32, 4.4).pon(35, 16, -44.4, 4.4, 32, 4.4).pon(-35, 33.6, -44.4, 8, 2, 8).pon(35, 33.6, -44.4, 8, 2, 8);
  p.en(escena, MHO); const o = new THREE.Group(); solido(o, -35, -44.4, 2.5, 2.5, 34); solido(o, 35, -44.4, 2.5, 2.5, 34);
}

/* ---------- ceniza en el aire ---------- */
{
  const n = tactil ? 500 : 1300, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random() * 60; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT; uniform vec3 uYo; varying float vA; void main(){ vec3 p=position; p.y-=uT*(.35+fract(position.x*7.)*.5); p.x+=uT*.5+sin(uT*.5+position.z)*.8; p=mod(p-uYo,60.)-30.+uYo; p.y=mod(position.y-uT*(.35+fract(position.x*7.)*.5),26.); vec4 v=viewMatrix*vec4(p,1.); vA=smoothstep(30.,8.,-v.z)*smoothstep(.6,2.5,-v.z); gl_PointSize=(14.+18.*fract(position.z*3.))/-v.z; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(.8,.88,.88,(1.-smoothstep(.2,.5,d))*vA*.5); }` })); m.frustumCulled = false; escena.add(m);
}

/* ---------- la figura: el Individuo 1 de la escena Poder (malla original aligerada, con su textura y sus pesos) ---------- */
const figura = new THREE.Group(), cuerpo = new THREE.Group(); figura.add(cuerpo); escena.add(figura);
const uVel = { value: 0 }, H = {}, HS = [], ESC = 2.3; let alza = 0;
{
  const base = new URL("individuo/", import.meta.url).href, [inf, bin] = await Promise.all([fetch(base + "individuo.json").then(r => r.json()), fetch(base + "individuo.bin").then(r => r.arrayBuffer())]);
  const n = inf.nv, g = new THREE.BufferGeometry(); let o = 0; const par = () => { o = (o + 3) & ~3; };
  const i16 = new Int16Array(bin, o, n * 3); o += n * 6; const nor = new Int8Array(bin, o, n * 3); o += n * 3; par(); const uv = new Uint16Array(bin, o, n * 2); o += n * 4;
  const si = new Uint8Array(bin, o, n * 4); o += n * 4; const sw = new Uint8Array(bin, o, n * 4); o += n * 4; par(); const ix = new Uint32Array(bin, o, inf.ni);
  g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(i16, v => v / 30000), 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3, true)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(si), 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(Float32Array.from(sw, v => v / 255), 4)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const tex = await cargador.loadAsync(base + "individuo.jpg"); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uM: { value: tex } },
    vertexShader: `#include <skinning_pars_vertex>
varying vec3 vW,vN; varying vec2 vUv; void main(){ vUv=uv;
#include <skinbase_vertex>
#include <beginnormal_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
 vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: NIEBLA + `varying vec3 vW,vN; varying vec2 vUv; uniform sampler2D uM; uniform vec3 uSol;
void main(){ vec3 N=normalize(vN), v=normalize(cameraPosition-vW), t=texture2D(uM,vUv).rgb; float dif=max(dot(N,uSol),0.), am=.5+.35*N.y;
  vec3 R=reflect(-v,N); float fr=pow(1.-max(dot(N,v),0.),3.); vec3 c=t*(am+dif*1.5); c+=cielo(vec3(R.x,abs(R.y),R.z))*(.07+.6*fr)*(.55+.45*smoothstep(-.4,.6,R.y)); c+=vec3(.85,.95,1.)*pow(max(dot(R,uSol),0.),38.)*.55;
  gl_FragColor=vec4(niebla(c,vW),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const hs = inf.huesos.map(h => { const b = new THREE.Bone(); b.name = h.n; H[h.n] = b; return b; });
  inf.huesos.forEach((h, i) => { const q = h.p < 0 ? [0, 0, 0] : inf.huesos[h.p].c; hs[i].position.set(h.c[0] - q[0], h.c[1] - q[1], h.c[2] - q[2]); hs[i].userData.p0 = hs[i].position.clone(); if (h.p >= 0) hs[h.p].add(hs[i]); });
  const m = new THREE.SkinnedMesh(g, mat); m.add(hs[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(hs)); m.frustumCulled = false; cuerpo.add(m); cuerpo.scale.setScalar(ESC); m.traverse(x => x.layers.enable(1)); m.layers.enable(1); HS.push(...hs);
  /* los cinco individuos sobre la losa de la cabeza, con los brazos abiertos */
  for (let i = -2; i <= 2; i++) { if (tactil && i) continue; const hb = inf.huesos.map((h, k) => { const b = new THREE.Bone(); b.position.copy(hs[k].position); return b; }); inf.huesos.forEach((h, k) => { if (h.p >= 0) hb[h.p].add(hb[k]); });
    const c = new THREE.SkinnedMesh(g, mat); c.add(hb[0]); c.updateMatrixWorld(true); c.bind(new THREE.Skeleton(hb)); c.frustumCulled = false; const al = i ? -.05 : .55; hb[4].rotation.z = al; hb[10].rotation.z = -al; hb[3].rotation.x = .12; c.scale.setScalar(i ? 4.2 : 5.6); c.position.set(i * 8, CIMA.y, CIMA.z); CIMA.grupo.add(c); }
}
/* pose: capturas de movimiento reales pasadas a estos huesos (andares_sacar_de_blender.py). Andar y correr van
   sincronizados por fase y la cadencia sale de los metros recorridos, así los pies no patinan. */
const AN = await fetch(new URL("individuo/andares.json?5", import.meta.url).href).then(r => r.json()), NH = HS.length;
delete AN.munecas; for (const k in AN) { AN[k].q = Float32Array.from(AN[k].q); AN[k].h = Float32Array.from(AN[k].h); }
const PQ = new Float32Array(NH * 4), PH = [0, 0, 0], q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
/* mezcla en PQ/PH el fotograma f (con decimales) del clip con peso w */
function mezcla(c, f, w, ciclo, yFija) {
  if (w <= .001) return; let i = Math.floor(f), k = f - i, j = i + 1; if (ciclo) { i = ((i % c.n) + c.n) % c.n; j = (i + 1) % c.n; } else { i = sujeta(i, 0, c.n - 1); j = Math.min(j, c.n - 1); }
  for (let b = 0; b < NH; b++) { q0.fromArray(c.q, (i * NH + b) * 4).slerp(q1.fromArray(c.q, (j * NH + b) * 4), k); if (w < .999) q0.copy(q2.fromArray(PQ, b * 4).slerp(q0, w)); q0.toArray(PQ, b * 4); }
  for (let e = 0; e < 3; e++) { let v = c.h[i * 3 + e] * (1 - k) + c.h[j * 3 + e] * k; if (e === 1 && yFija !== undefined) v = yFija; PH[e] += (v - PH[e]) * w; }
}
const EX_ = V(1, 0, 0), VUELO = {}; for (const b of HS) VUELO[b.name] = new THREE.Quaternion(); { const e = (n, x, z = 0) => VUELO[n].setFromEuler(new THREE.Euler(x, 0, z)); e("spine", -.08); e("chest", -.08); e("head", -.12); e("arm_l", 0, .34); e("arm_r", 0, -.34); e("thigh_l", -.08); e("thigh_r", -.2); e("shin_l", .1); e("shin_r", .34); e("foot_l", .7); e("foot_r", .7); }
const ZA = AN.andar.vel * ESC * AN.andar.n / 30, ZC = AN.correr.vel * ESC * AN.correr.n / 30;
let pZan = 0, pCorre = 0, pAnda = 0, pBrinco = 0, fBrinco = 0, inclina = 0, rumboA = Math.PI, empuje = 0, vA = 0;
function posa(v, t, dt) {
  const al = alza, s01 = x => x * x * (3 - 2 * x); pCorre += (s01(sujeta((v - 2) / 1.6, 0, 1)) - pCorre) * Math.min(1, dt * 7); pAnda += (s01(sujeta(v / 1.1, 0, 1)) - pAnda) * Math.min(1, dt * 9);
  const salta2 = !enSuelo && gesto !== 1; pZan += ((salta2 ? 1 : 0) - pZan) * Math.min(1, dt * (salta2 ? 12 : 9));
  if (salta2) paso = (paso + Math.min(v * dt / ZC, Math.max(0, (.5 - ((paso + .04) % .5)) * Math.min(1, dt * 9)))) % 1; else paso = (paso + v * dt / (ZA + (ZC - ZA) * pCorre)) % 1;
  mezcla(AN.reposo, t * 30, 1, true); mezcla(AN.andar, (paso + AN.andar.fase) * AN.andar.n, pAnda, true); mezcla(AN.correr, (paso + AN.correr.fase) * AN.correr.n, Math.max(pCorre * pAnda, pZan * (gesto === 2 ? 1 : .35)), true); if (pZan > .001) mezcla(AN.saltar, 24, pZan * .28, false, 0);
  if (pBrinco > .001) { const c = AN.saltar, k = sujeta((fBrinco - 16) / 17, 0, 1); mezcla(c, fBrinco, pBrinco, false, fBrinco > 16 && fBrinco < 33 ? c.h[16 * 3 + 1] * (1 - k) + c.h[33 * 3 + 1] * k : undefined); }
  H.hips.position.copy(H.hips.userData.p0); H.hips.position.x += PH[0] * (1 - al); H.hips.position.y += (PH[1] + dobla) * (1 - al) + al * Math.sin(t * 2.2) * .015; H.hips.position.z += PH[2] * (1 - al);
  for (let b = 0; b < NH; b++) { HS[b].quaternion.fromArray(PQ, b * 4); if (al > .001) HS[b].quaternion.slerp(VUELO[HS[b].name], al); }
  if (dobla < -.002) { const g = Math.acos(sujeta(1 + dobla / .41, .6, 1)); for (const l of ['l', 'r']) { H['thigh_' + l].quaternion.premultiply(q0.setFromAxisAngle(EX_, -g)); H['shin_' + l].quaternion.multiply(q0.setFromAxisAngle(EX_, 2 * g)); H['foot_' + l].quaternion.premultiply(q0.setFromAxisAngle(EX_, -g)); } }
  /* se echa un poco hacia el lado al girar y adelante al arrancar */
  const g = Math.atan2(Math.sin(rumbo - rumboA), Math.cos(rumbo - rumboA)) / Math.max(dt, .001); rumboA = rumbo; inclina += (sujeta(-g * v * .006, -.09, .09) - inclina) * Math.min(1, dt * 6); empuje += (sujeta((v - vA) / Math.max(dt, .001) * .004, -.06, .07) - empuje) * Math.min(1, dt * 6); vA = v;
  cuerpo.rotation.set(empuje * (1 - al), 0, inclina * (1 - al));
}
const uEst = { value: 0 }, ESTELA = 64, est = new Float32Array(ESTELA * 3), gEst = new THREE.BufferGeometry(); gEst.setAttribute("position", new THREE.BufferAttribute(est, 3)); gEst.setAttribute("i", new THREE.BufferAttribute(new Float32Array(ESTELA).map((_, i) => i / ESTELA), 1));
const estela = new THREE.Points(gEst, new THREE.ShaderMaterial({ uniforms: { ...U, uFuerza: uEst }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float i; uniform float uT,uFuerza; varying float vA; void main(){ vec3 p=position; p.y+=i*1.2+sin(uT*2.+i*20.)*.08; p.x+=sin(uT*1.3+i*30.)*.2*i; p.z+=cos(uT*1.1+i*26.)*.2*i; vA=(1.-i)*uFuerza; vec4 v=viewMatrix*vec4(p,1.); gl_PointSize=(34.*(1.-i*.6))/-v.z; gl_Position=projectionMatrix*v; }`,
  fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.31,.89,.94)*1.4,(1.-smoothstep(.0,.5,d))*vA*.55); }` })); estela.frustumCulled = false; escena.add(estela);
let iEst = 0, tEst = 0;

/* ---------- controles ---------- */
const yo = V(0, 0, 8), vel = V(); let yaw = 0, pitch = .09, dist = 6.4, anda_ = false, rumbo = Math.PI, paso = 0, viaje = null, vivo = false, cerca = null, abierto = false;
const tec = new Set(); let arrastra = null, ultimoGiro = 0;
const TE = { KeyW: "ad", ArrowUp: "ad", KeyS: "at", ArrowDown: "at", KeyA: "iz", ArrowLeft: "iz", KeyD: "de", ArrowRight: "de", ShiftLeft: "corre", ShiftRight: "corre" };
let py = 0, vy = 0, enSuelo = true, quiere = 0, tSuelo = 0, tCae = 9; let prepara = -1, gesto = 0, dobla = 0, vDobla = 0; const G = 20, V0 = 8;
function despega() { sSalto(); vy = V0; enSuelo = false; tSuelo = 1; prepara = -1; }
function brinca() { if (vivo && !abierto && !salto) quiere = .14; }
const escribiendo = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "");
addEventListener("keydown", e => { if (!vivo || escribiendo() || e.ctrlKey || e.metaKey) return;
  if (e.code === "Escape") { cierra(); return; }
  if (e.code === "Space" && !abierto) { e.preventDefault(); document.activeElement?.blur?.(); if (!e.repeat) { viaje = null; brinca(); } return; }
  if (abierto) { if (TE[e.code] && TE[e.code] !== "corre") cierra(); else return; }
  if (TE[e.code]) { tec.add(TE[e.code]); if (TE[e.code] !== "corre") viaje = null; if (e.code.startsWith("Arrow")) e.preventDefault(); }
  if (e.code === "KeyC" && !e.repeat) anda_ = !anda_;
  if (e.code === "KeyE" || (e.code === "Enter" && document.activeElement === document.body)) { if (cerca) abre(cerca.datos); }
  if (/^Digit[1-4]$/.test(e.code)) viajar(BARRIOS[+e.code.slice(-1) - 1]?.id);
  if (e.code === "Digit0") viajar("plaza"); });
addEventListener("keyup", e => TE[e.code] && tec.delete(TE[e.code])); addEventListener("blur", () => tec.clear());
$("#salta").addEventListener("pointerdown", e => { e.preventDefault(); brinca(); });
const palo = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, elPalo = $("#palo"), elBola = $("#palo i");
lienzo.addEventListener("pointerdown", e => { if (!vivo) return; if (document.pointerLockElement) { const n = apunta({ clientX: innerWidth / 2, clientY: innerHeight / 2 }); if (cerca) abre(cerca.datos); else if (n) iA(n.pos, n.obj); return; } lienzo.setPointerCapture(e.pointerId); document.activeElement?.blur?.();
  if (e.pointerType !== "mouse" && e.clientX < innerWidth * .45 && e.clientY > innerHeight * .35 && palo.id === null) { palo.id = e.pointerId; palo.ox = e.clientX; palo.oy = e.clientY; palo.t = performance.now(); elPalo.style.left = e.clientX + "px"; elPalo.style.top = e.clientY + "px"; elPalo.classList.add("on"); return; }
  arrastra = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }; });
const captura = () => { if (!tactil && vivo && !abierto) { const r = lienzo.requestPointerLock?.(); r?.catch?.(() => {}); } };
const libera = () => document.pointerLockElement && document.exitPointerLock();
addEventListener("mousemove", e => { if (document.pointerLockElement !== lienzo || Math.abs(e.movementX) > 250) return; yaw -= e.movementX * .0024; pitch = sujeta(pitch + e.movementY * .0019, -.28, .95); });
document.addEventListener("pointerlockchange", () => document.body.classList.toggle("mira", document.pointerLockElement === lienzo));
lienzo.addEventListener("pointermove", e => { if (document.pointerLockElement) return;
  if (e.pointerId === palo.id) { let dx = (e.clientX - palo.ox) / 52, dy = (e.clientY - palo.oy) / 52; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } palo.x = dx; palo.y = dy; elBola.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; if (l > .25) viaje = null; return; }
  if (arrastra?.id === e.pointerId) { yaw -= (e.clientX - arrastra.x) * .0042; pitch = sujeta(pitch + (e.clientY - arrastra.y) * .003, -.28, .95); arrastra.x = e.clientX; arrastra.y = e.clientY; ultimoGiro = performance.now(); lienzo.classList.add("agarra"); }
  else if (vivo && e.pointerType === "mouse") { const n = apunta(e); lienzo.style.cursor = n ? "pointer" : ""; } });
const suelta = e => { if (e.pointerId === palo.id) { const toque = performance.now() - palo.t < 250 && Math.hypot(palo.x, palo.y) < .15; palo.id = null; palo.x = palo.y = 0; elPalo.classList.remove("on"); elBola.style.transform = ""; if (toque && e.type === "pointerup") toca(e); return; }
  if (arrastra?.id === e.pointerId) { const q = arrastra; arrastra = null; lienzo.classList.remove("agarra"); if (e.type === "pointerup" && Math.hypot(e.clientX - q.x0, e.clientY - q.y0) < 7 && performance.now() - q.t < 450) toca(e); } };
lienzo.addEventListener("pointerup", suelta); lienzo.addEventListener("pointercancel", suelta);
lienzo.addEventListener("wheel", e => { if (!vivo) return; e.preventDefault(); dist = sujeta(dist + e.deltaY * .006, 3.2, 16); }, { passive: false });
const rayo = new THREE.Raycaster(), pt = new THREE.Vector2();
function apunta(e) { pt.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); rayo.setFromCamera(pt, cam); rayo.far = 70; let mejor = null, d = 1e9; for (const n of NODOS) { const c = rayo.intersectObject(n.obj, true)[0]; if (c && c.distance < d) { d = c.distance; mejor = n; } } return mejor; }
function toca(e) { const n = apunta(e); if (!n) { if (abierto) cierra(); else if (e.pointerType === "mouse") captura(); return; } if (yo.distanceTo(n.pos) < n.radio * 1.6) abre(n.datos); else iA(n.pos, n.obj); }

/* ---------- viajes ---------- */
function iA(p, mira) { const o = mira ? mira.getWorldPosition(V()) : null; viaje = { p: p.clone().setY(0), mira: o }; }
function viajar(id) { if (!id) return; cierra(); if (id === "plaza") { saltar(V(0, 0, 8), 0); return; } const b = BARRIOS.find(x => x.id === id); if (!b) return; saltar(b.dir.clone().multiplyScalar(RADIO - 24), -b.a); }
let salto = null, seguido = 0;
function saltar(p, y) { if (lento) { yo.copy(p); yaw = y; return; } viaje = null; let dy = Math.atan2(Math.sin(y - yaw), Math.cos(y - yaw)); salto = { a: yo.clone(), b: p.clone(), y0: yaw, dy, t: 0, d: sujeta(yo.distanceTo(p) / 52, 1.1, 3.4), p0: pitch, p1: p.z < -60 && Math.abs(p.x) < 5 ? -.12 : .09 }; }
function aPieza(id) { const n = NODOS.find(n => n.datos.id === id); if (!n) return false; const o = n.obj.getWorldPosition(V()), c = BARRIOS.find(b => b.id === n.datos.barrio) || null; const dir = n.pos.clone().sub(o).setY(0).normalize(); if (id === "la-pelicula") dir.set(0, 0, 1).applyQuaternion(grupos.pelicula.quaternion); saltar(n.pos.clone().addScaledVector(dir, 2), Math.atan2(dir.x, dir.z)); return true; }

/* ---------- interfaz ---------- */
const ficha = $("#cerca"), panel = $("#panel");
function abre(d) { abierto = true; libera(); tec.clear(); viaje = null; panel.hidden = false; const x = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  panel.querySelector(".cont").innerHTML = `${d.img ? `<img src="${x(d.img)}" alt="">` : ""}<span class="pre">${x([d.tipo, d.pre].filter(Boolean).join(" · "))}</span><h2>${x(d.titulo)}</h2>${d.texto.split(/\n+/).map(p => `<p>${x(p)}</p>`).join("")}${(d.datos || []).length ? `<dl>${d.datos.map(([a, b]) => `<dt>${x(a)}</dt><dd>${x(b)}</dd>`).join("")}</dl>` : ""}<div class="acc">${d.url ? `<a class="bt" href="${x(d.url)}"${/^https?:/.test(d.url) ? ' target="_blank" rel="noopener"' : ""}>${x(d.accion || "Ver la página")}</a>` : ""}</div>`;
  requestAnimationFrame(() => { panel.classList.add("on"); panel.querySelector(".x").focus({ preventScroll: true }); }); document.body.classList.add("conpanel"); bip(660); }
function cierra() { if (!abierto) return; abierto = false; panel.classList.remove("on"); document.body.classList.remove("conpanel"); panel.querySelector(".x").blur(); setTimeout(() => { if (!abierto) panel.hidden = true; }, 350); }
panel.querySelector(".x").onclick = cierra; ficha.onclick = () => cerca && abre(cerca.datos);
const brujula = $("#brujula"); const marcas = [...BARRIOS.map(b => ({ id: b.id, nombre: b.nombre, color: b.color, pos: b.centro })), { id: "plaza", nombre: "Plaza", color: "#7f969a", pos: V() }].map(m => { const b = document.createElement("button"); b.type = "button"; b.innerHTML = `<i style="background:${m.color}"></i><span>${m.nombre}</span><small></small>`; b.onclick = () => viajar(m.id); b.setAttribute("aria-label", "Ir a " + m.nombre); brujula.append(b); return { ...m, el: b, sm: b.querySelector("small") }; });
const mapa = $("#mapa"), gm = mapa.getContext("2d");
let barrioHoy = null;
function hud(t) {
  const an = innerWidth, medio = Math.min(an, 900) / 2;
  for (const m of marcas) { const d = Math.hypot(m.pos.x - yo.x, m.pos.z - yo.z); let a = Math.atan2(m.pos.x - yo.x, -(m.pos.z - yo.z)) + yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); m.a_ = a; m.d_ = d; const ver = Math.abs(a) < 1.35 && d > 22 && (m.id !== 'plaza' || !marcas.some(o => o !== m && Math.abs(o.a_ - a) < .24 && o.d_ > 22)); m.el.style.transform = `translateX(calc(-50% + ${(a / 1.35 * medio).toFixed(1)}px))`; m.el.style.opacity = ver ? Math.min(1, 1.5 - Math.abs(a)).toFixed(2) : 0; m.el.style.pointerEvents = ver ? "" : "none"; m.el.tabIndex = ver ? 0 : -1; if (ver) m.sm.textContent = Math.round(d) + " m"; }
  /* plano */
  const W = mapa.width, e = W / 2 / 112, px = x => W / 2 + x * e; gm.clearRect(0, 0, W, W); gm.lineWidth = 2; for (const b of BARRIOS) { gm.strokeStyle = b.color; gm.globalAlpha = .35; gm.beginPath(); gm.moveTo(px(b.dir.x * 14), px(b.dir.z * 14)); gm.lineTo(px(b.centro.x), px(b.centro.z)); gm.stroke(); gm.globalAlpha = 1; gm.fillStyle = b.color; gm.fillRect(px(b.centro.x) - 5, px(b.centro.z) - 5, 10, 10); } gm.strokeStyle = "#7f969a"; gm.beginPath(); gm.arc(W / 2, W / 2, 14 * e, 0, 7); gm.stroke();
  gm.save(); gm.translate(px(yo.x), px(yo.z)); gm.rotate(-yaw); gm.fillStyle = "#fff"; gm.beginPath(); gm.moveTo(0, -9); gm.lineTo(6, 7); gm.lineTo(0, 3); gm.lineTo(-6, 7); gm.fill(); gm.restore();
  /* qué hay cerca */
  let mejor = null, dm = 1e9; for (const n of NODOS) { const d = yo.distanceTo(n.pos); if (d < n.radio && d < dm) { dm = d; mejor = n; } }
  if (mejor !== cerca) { cerca = mejor; ficha.classList.toggle("on", !!cerca); if (cerca) { const d = cerca.datos; ficha.querySelector("b").textContent = d.titulo; ficha.querySelector("small").textContent = [d.tipo, d.pre].filter(Boolean).join(" · "); bip(440); } }
  for (const n of NODOS) for (const u of n.pant) u.value += ((n === cerca ? 1 : 0) - u.value) * .1;
  const bh = BARRIOS.find(b => Math.hypot(yo.x - b.centro.x, yo.z - b.centro.z) < 36) || null;
  if (bh !== barrioHoy) { barrioHoy = bh; if (bh) { const c = $("#llegada"); c.querySelector("b").textContent = bh.nombre; c.querySelector("span").textContent = bh.lema; c.style.setProperty("--c", bh.color); c.classList.remove("on"); void c.offsetWidth; c.classList.add("on"); $("#pista").classList.add("fuera"); } }
}

/* ---------- sonido (solo si lo pides) ---------- */
let AC = null, maestro, gB, gD, an, datosAn, sig = 0, pasoB = 0;
function bip(f) { if (!AC || AC.state !== "running") return; const o = AC.createOscillator(), g = AC.createGain(); o.type = "square"; o.frequency.value = f; g.gain.setValueAtTime(.025, AC.currentTime); g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + .12); o.connect(g).connect(maestro); o.start(); o.stop(AC.currentTime + .13); }
function arranca() {
  AC = new (window.AudioContext || window.webkitAudioContext)(); maestro = AC.createGain(); maestro.gain.value = .7; maestro.connect(AC.destination);
  gD = AC.createGain(); gD.gain.value = .06; const lp = AC.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 190; lp.Q.value = 3; lp.connect(gD).connect(maestro); for (const f of [55, 55.4, 82.4, 110.3]) { const o = AC.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(lp); o.start(); } const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = .06; lg.gain.value = 90; lfo.connect(lg).connect(lp.frequency); lfo.start();
  const nb = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; const ns = AC.createBufferSource(); ns.buffer = nb; ns.loop = true; const nf = AC.createBiquadFilter(); nf.type = "bandpass"; nf.frequency.value = 420; nf.Q.value = .7; const ng = AC.createGain(); ng.gain.value = .03; ns.connect(nf).connect(ng).connect(maestro); ns.start(); arranca.ruido = nb;
  an = AC.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = .72; datosAn = new Uint8Array(an.frequencyBinCount); const entra = AC.createGain(); entra.connect(an); gB = AC.createGain(); gB.gain.value = 0; entra.connect(gB).connect(maestro); arranca.entra = entra; sig = AC.currentTime + .1;
}
function ritmo() {
  if (!AC || AC.state !== "running") return; const e = arranca.entra;
  while (sig < AC.currentTime + .2) { const s = pasoB % 16, t = sig;
    if ([0, 4, 8, 11, 12].includes(s)) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); g.gain.setValueAtTime(.8, t); g.gain.exponentialRampToValueAtTime(.001, t + .32); o.connect(g).connect(e); o.start(t); o.stop(t + .34); }
    if (s % 2 === 0 || s === 15) { const n = AC.createBufferSource(); n.buffer = arranca.ruido; const f = AC.createBiquadFilter(); f.type = "highpass"; f.frequency.value = s % 8 === 4 ? 1400 : 7000; const g = AC.createGain(); g.gain.setValueAtTime(s % 8 === 4 ? .3 : .1, t); g.gain.exponentialRampToValueAtTime(.001, t + (s % 8 === 4 ? .18 : .05)); n.connect(f).connect(g).connect(e); n.start(t, Math.random()); n.stop(t + .2); }
    if ([2, 3, 6, 10, 14].includes(s)) { const o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter(); o.type = "sawtooth"; o.frequency.value = [55, 55, 65.4, 49, 82.4][(pasoB / 16 | 0) % 5]; f.type = "lowpass"; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(120, t + .22); g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(f).connect(g).connect(e); o.start(t); o.stop(t + .26); }
    pasoB++; sig += 60 / 98 / 4; }
  if (sig < AC.currentTime - 1) sig = AC.currentTime + .1;
  const b = BARRIOS.find(x => x.id === "sonido"), d = Math.hypot(yo.x - b.centro.x, yo.z - b.centro.z); gB.gain.setTargetAtTime(sujeta(1.15 - d / 62, 0, .8), AC.currentTime, .2); an.getByteFrequencyData(datosAn); for (let i = 0; i < 32; i++) ESPECTRO[i] = Math.pow(datosAn[i] / 255, 1.6);
}
/* efectos: impulso y caída, hechos con ruido filtrado y un eco corto de hormigón */
let FX = null, fxN = 0;
function efectos() {
  const n = AC.sampleRate, ir = AC.createBuffer(2, n * 1.1, n); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.4) * (i < 260 ? i / 260 : 1); }
  const eco = AC.createConvolver(); eco.buffer = ir; const ge = AC.createGain(); ge.gain.value = .28; const sal = AC.createGain(); sal.gain.value = 1.5; eco.connect(ge).connect(maestro); sal.connect(maestro); sal.connect(eco); FX = sal;
}
function soplo(t, tipo, f0, f1, q, vol, dur, pan = 0, ataque = .002) {
  const b = AC.createBufferSource(); b.buffer = arranca.ruido; b.playbackRate.value = .9 + Math.random() * .25; const f = AC.createBiquadFilter(); f.type = tipo; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(.0001, t + dur); const p = AC.createStereoPanner(); p.pan.value = pan; b.connect(f).connect(g).connect(p).connect(FX); b.start(t, Math.random() * 2); b.stop(t + dur + .02);
}
function golpe(t, f0, f1, vol, dur) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * .7); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(FX); o.start(t); o.stop(t + dur + .02); }
const suena = () => { if (!AC || AC.state !== "running") return false; if (!FX) efectos(); fxN++; return true; };
function sSalto() { if (!suena()) return; const t = AC.currentTime + .002; golpe(t, 96, 48, .3, .1); soplo(t, "bandpass", 900, 2300, .9, .2, .07); soplo(t + .02, "bandpass", 380, 1500, .8, .17, .34, 0, .09); }
function sCae(vy) { if (!suena()) return; const t = AC.currentTime + .002, a = sujeta(-vy / 9, .25, 1.1); golpe(t, 92, 34, .62 * a, .2); soplo(t, "lowpass", 1500, 260, .7, .5 * a, .13); soplo(t + .035, "bandpass", 2400, 1100, .8, .16 * a, .08); if (py < .1) soplo(t + .02, "highpass", 3600, 6000, .5, .1 * a, .26, 0, .02); }
/* al entrar ya suena (hace falta un clic o una tecla: lo pide el navegador); el botón lo quita y se recuerda */
let quiereSon = true; try { quiereSon = localStorage.getItem("pda-son") !== "no"; } catch (e) { }
function pintaSon() { const b = $("#sonido"), on = quiereSon; b.setAttribute("aria-pressed", on); b.textContent = on ? "Sonido: sí" : "Sonido: no"; }
function ponSon() { pintaSon(); if (quiereSon && vivo && navigator.userActivation?.hasBeenActive !== false) { if (!AC) arranca(); AC.resume?.(); } else if (!quiereSon || !vivo) { AC?.suspend(); ESPECTRO.fill(0); } }
$("#sonido").onclick = () => { quiereSon = !quiereSon; try { localStorage.setItem("pda-son", quiereSon ? "si" : "no"); } catch (e) { } ponSon(); };
for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { if (vivo && quiereSon && AC?.state !== "running") ponSon(); }); pintaSon();

/* ---------- postproceso ---------- */
let comp = null, bloom;
if (!tactil) {
  comp = new EffectComposer(R, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 })); comp.addPass(new RenderPass(escena, cam)); bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .55, .82); comp.addPass(bloom);
  comp.addPass(new OutputPass());
  comp.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: U.uT, uR: { value: new THREE.Vector2() } }, vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float uT; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2))+uT)*43758.5); } void main(){ vec2 d=v-.5; float r=dot(d,d); vec2 o=d*r*.009; vec3 c=vec3(texture2D(tDiffuse,v+o).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-o).b); c*=1.-r*.85; c+=(h(v*900.)-.5)*.035; c*=.975+.025*sin(gl_FragCoord.y*2.1); c=mix(c,c*vec3(.94,1.01,1.02),.6); gl_FragColor=vec4(c,1.); }` }));
}
function medir() { const w = Math.max(16, innerWidth), h = Math.max(16, innerHeight); R.setPixelRatio(dpr); R.setSize(w, h, false); if (comp) { comp.setPixelRatio(dpr); comp.setSize(w, h); } cam.aspect = w / h; cam.fov = w < h ? 70 : 56; cam.updateProjectionMatrix(); }
addEventListener("resize", medir); medir();

/* ---------- bucle ---------- */
const obj2 = V(), reloj = new THREE.Clock(), obj = V(), ojo = V(), mira = V(0, 8, -30), fBase = U.uNiebla.value.clone(), fDest = new THREE.Color(); let camY = 0, baseY = 0, ocu = 1, lentos = 0, cuenta = 0, corre = true, arr = 0;
function paso_(dt, t) {
  let ix = 0, iz = 0; if (vivo && !abierto) { ix = (tec.has("de") ? 1 : 0) - (tec.has("iz") ? 1 : 0) + palo.x; iz = (tec.has("ad") ? 1 : 0) - (tec.has("at") ? 1 : 0) - palo.y; } let l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; l = 1; }
  seguido = l > .2 ? seguido + dt : 0; const vmax = tec.has("corre") || (tactil && l > .92) ? 6 : anda_ ? 1.75 : 4.3; const dx = -Math.sin(yaw), dz = -Math.cos(yaw); obj.set(dx * iz - dz * ix, 0, dz * iz + dx * ix).multiplyScalar(vmax);
  if (viaje) { const d = viaje.p.clone().sub(yo).setY(0), q = d.length(); viaje.n = (viaje.n || 0) + dt; if (q < .7 || viaje.n > 9) { if (viaje.mira) { const m = viaje.mira.clone().sub(yo); viaje.giro = Math.atan2(-m.x, -m.z); salto = { a: yo.clone(), b: yo.clone(), y0: yaw, dy: Math.atan2(Math.sin(viaje.giro - yaw), Math.cos(viaje.giro - yaw)), t: 0, d: .7, p0: pitch, suave: true }; } viaje = null; } else obj.copy(d.normalize().multiplyScalar(Math.min(4.6, 1.4 + q))); }
  if (salto) { py += (0 - py) * Math.min(1, dt * 3); vy = 0; enSuelo = true; prepara = -1; salto.t += dt / salto.d; const k = sujeta(salto.t, 0, 1), s = k * k * (3 - 2 * k); yo.lerpVectors(salto.a, salto.b, s); yaw = salto.y0 + salto.dy * s; vel.copy(salto.b).sub(salto.a).multiplyScalar(salto.suave ? 0 : .2); if (!salto.suave) { pitch = salto.p0 + (salto.p1 - salto.p0) * s; arr = Math.sin(k * 3.1416) * Math.min(26, salto.a.distanceTo(salto.b) * .28); } if (k >= 1) { salto = null; vel.set(0, 0, 0); arr = 0; } }
  else { { const q = obj2.copy(obj).sub(vel), n = q.length(), tope = (enSuelo ? (l > .1 || viaje ? 17 : 19) : 5) * dt; vel.addScaledVector(q, n > tope ? tope / n : 1); } yo.addScaledVector(vel, dt); if (l > .1 && !arrastra && !document.pointerLockElement) { const q = performance.now() - ultimoGiro > 500 ? 1 : 0; yaw -= ix * dt * .45 * q; } empuja(yo, .5, py); empuja(yo, .5, py);
    /* salto y bloques: se puede subir encima de todo lo que sea bajo */
    quiere -= dt; tSuelo = enSuelo ? 0 : tSuelo + dt; tCae += dt; const h = piso(yo.x, yo.z, py);
    /* parado coge impulso (gesto 1); en marcha salta de zancada sin parar (gesto 2); gesto 0 es solo caer de un bloque */
    if (quiere > 0 && prepara < 0 && (enSuelo || (tSuelo < .1 && vy <= 0))) { quiere = 0; gesto = vel.length() > 1.5 ? 2 : 1; if (gesto === 1) { prepara = 0; fBrinco = 5; tCae = 9; } else despega(); }
    if (prepara >= 0) { prepara += dt; if (prepara > .09) despega(); }
    if (enSuelo) { if (h < py - PASO) { enSuelo = false; vy = 0; gesto = 0; prepara = -1; } else py += (h - py) * Math.min(1, dt * 14); }
    else { vy -= G * (vy < 0 ? 1.2 : 1) * dt; py += vy * dt; if (vy <= 0 && py <= h) { py = h; enSuelo = true; sCae(vy); tCae = gesto === 1 ? 0 : 9; vDobla = gesto === 1 ? 0 : sujeta(vy, -11, 0) * .28; vy = 0; } }
    const r = Math.hypot(yo.x, yo.z); if (r > 108) { yo.x *= 108 / r; yo.z *= 108 / r; } }
  const v = vel.length(); if (v > .4) { const q = Math.atan2(vel.x, vel.z); const dr = Math.atan2(Math.sin(q - rumbo), Math.cos(q - rumbo)); rumbo += sujeta(dr, -9 * dt, 9 * dt); }
  { const ac = v > 1.5 ? .26 : .62, hacia = (x, k) => pBrinco += (x - pBrinco) * Math.min(1, dt * k);
    if (prepara >= 0) { fBrinco = 5 + 11 * sujeta(prepara / .09, 0, 1); hacia(1, 22); }
    else if (!enSuelo && gesto === 1) { fBrinco += (16 + 17 * sujeta((V0 - vy) / (2 * V0), 0, .97) - fBrinco) * Math.min(1, dt * 30); hacia(1, 22); }
    else if (enSuelo && tCae < ac) { fBrinco = 33 + 17 * Math.pow(tCae / ac, .85); const k = tCae / ac; hacia(1 - k * k * (3 - 2 * k), 30); }
    else hacia(0, 10);
    /* al caer en marcha las rodillas ceden un poco, como un muelle */
    vDobla += (-dobla * 240 - vDobla * 22) * dt; dobla += vDobla * dt; }
  alza += ((salto && !salto.suave && arr > 1.5 ? 1 : 0) - alza) * Math.min(1, dt * 5); uVel.value += (sujeta(v / 12, 0, 1.1) - uVel.value) * Math.min(1, dt * 6);
  figura.position.copy(yo); figura.position.y = py + (arr > 0 ? arr * .35 : 0); figura.rotation.y = rumbo; posa(salto && !salto.suave ? 0 : v, t, dt); U.uYo.value.set(yo.x, figura.position.y, yo.z);
  uEst.value += ((salto && !salto.suave ? 1 : 0) - uEst.value) * Math.min(1, dt * 4); estela.visible = uEst.value > .02; tEst += dt; if (tEst > .045) { tEst = 0; iEst = (iEst + 1) % ESTELA; for (let i = ESTELA - 1; i > 0; i--) { est[i * 3] = est[i * 3 - 3]; est[i * 3 + 1] = est[i * 3 - 2]; est[i * 3 + 2] = est[i * 3 - 1]; } est[0] = yo.x - Math.sin(rumbo) * .14; est[1] = figura.position.y + 1.6; est[2] = yo.z - Math.cos(rumbo) * .14; gEst.attributes.position.needsUpdate = true; }
  /* cámara */
  if (!vivo) { const a = lento ? .2 : Math.sin(t * .06) * .55; cam.position.set(Math.sin(a) * 15, 5.2 + Math.sin(t * .1), -6 + Math.cos(a) * 22); cam.lookAt(0, 13, -24); }
  else { if (enSuelo) baseY = py; const yC = salto ? figura.position.y : enSuelo || py < baseY ? py : baseY + (py - baseY) * .3; camY += (yC - camY) * Math.min(1, dt * (salto ? 30 : 9)); const cy = 2.1 + camY, cp = Math.cos(pitch), D0 = dist + arr * .5; mira.set(yo.x, cy + .35, yo.z); ojo.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp); let k = 1; if (!salto) for (let i = 1; i <= 12; i++) { const q = i / 12 * D0; if (dentro(mira.x + ojo.x * q, mira.y + ojo.y * q, mira.z + ojo.z * q)) { k = Math.max(.18, (i - 1) / 12); break; } } ocu += (k - ocu) * Math.min(1, dt * (k < ocu ? 14 : 2.5)); cam.position.copy(mira).addScaledVector(ojo, D0 * ocu); cam.position.y = Math.max(.35, cam.position.y); cam.lookAt(mira.x - ojo.x * 8, mira.y - .25 + 1.45 * sujeta((D0 * ocu - 2) / 5, 0, 1) - ojo.y * 5, mira.z - ojo.z * 8); }
  figura.visible = !vivo || dist * ocu > 1.2;
  /* cada barrio tiñe la niebla */
  fDest.copy(fBase); for (const b of BARRIOS) { const d = Math.hypot(yo.x - b.centro.x, yo.z - b.centro.z), q = sujeta(1 - (d - 18) / 40, 0, 1); fDest.lerp(b.col, q * .17); } U.uNiebla.value.lerp(fDest, Math.min(1, dt * 1.5));
}
const camS = new THREE.OrthographicCamera(-130, 130, 130, -130, 10, 520), camF = new THREE.OrthographicCamera(-2.2, 2.2, 2.2, -2.2, .1, 14), camR = new THREE.PerspectiveCamera(), prof = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
const rtS = new THREE.WebGLRenderTarget(tactil ? 1024 : 2048, tactil ? 1024 : 2048, { depthTexture: new THREE.DepthTexture(tactil ? 1024 : 2048, tactil ? 1024 : 2048, THREE.UnsignedIntType) }), rtF = new THREE.WebGLRenderTarget(512, 512, { depthTexture: new THREE.DepthTexture(512, 512, THREE.UnsignedIntType) });
const rtR = tactil ? null : new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType }); U.uSM.value = rtS.depthTexture; U.uSF.value = rtF.depthTexture; if (rtR) { RE.uRe.value = rtR.texture; RE.uReOn.value = 1; }
const oculta = cond => { const l = []; escena.traverse(o => { if (o.visible && cond(o)) { o.visible = false; l.push(o); } }); return () => l.forEach(o => o.visible = true); };
function sombraFija() { camS.position.copy(U.uSol.value).multiplyScalar(260).add(V(0, 0, -15)); camS.up.set(0, 1, 0); camS.lookAt(0, 0, -15); camS.updateMatrixWorld(); U.uSMm.value.multiplyMatrices(camS.projectionMatrix, camS.matrixWorldInverse);
  const vuelve = oculta(o => o === figura || o === RE.suelo || o.isPoints || o.userData.sinSombra || (o.material && (o.material.transparent || o.material.side === THREE.BackSide))); escena.overrideMaterial = prof; R.setRenderTarget(rtS); R.clear(); R.render(escena, camS); escena.overrideMaterial = null; R.setRenderTarget(null); vuelve(); }
camF.layers.set(1); let nF = 0;
function antes() {
  camF.position.copy(figura.position).addScaledVector(U.uSol.value, 7); camF.position.y += 1.1; camF.lookAt(figura.position.x, figura.position.y + 1.1, figura.position.z); camF.updateMatrixWorld(); U.uSFm.value.multiplyMatrices(camF.projectionMatrix, camF.matrixWorldInverse);
  escena.overrideMaterial = prof; R.setRenderTarget(rtF); R.clear(); R.render(escena, camF); escena.overrideMaterial = null;
  if (rtR && RE.uReOn.value) { cam.updateMatrixWorld(); camR.copy(cam); camR.position.set(cam.position.x, -cam.position.y, cam.position.z); const d = cam.getWorldDirection(obj2); camR.up.set(0, 1, 0); camR.lookAt(camR.position.x + d.x, camR.position.y - d.y, camR.position.z + d.z); camR.updateMatrixWorld(); RE.uReM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(camR.projectionMatrix).multiply(camR.matrixWorldInverse);
    const on = [RE.suelo, estela]; on.forEach(o => o.visible = false); R.setRenderTarget(rtR); R.clear(); R.render(escena, camR); on.forEach(o => o.visible = true); if (uEst.value <= .02) estela.visible = false; }
  R.setRenderTarget(null);
}
const dibuja = () => { antes(); comp ? comp.render() : R.render(escena, cam); };
function bucle() {
  if (!corre) return; requestAnimationFrame(bucle); const dt = Math.min(.1, reloj.getDelta()); if (!lento || vivo) U.uT.value += dt; const t = U.uT.value;
  paso_(dt, t); for (const f of ANIMA) f(t, dt, yo); ritmo(); if (vivo && (cuenta++ & 1)) hud(t); dibuja();
  /* si va justo, baja resolución */
  if (document.visibilityState === "visible") { lentos = dt > .026 ? lentos + 1 : Math.max(0, lentos - .5); if (lentos > 70 && dpr > .7) { dpr *= .82; lentos = 0; medir(); if (dpr < 1) RE.uReOn.value = 0; if (dpr < .85 && bloom) bloom.enabled = false; } }
}
window.MUNDO = {
  entra() { vivo = true; ponSon(); if (!corre) { corre = true; reloj.getDelta(); bucle(); } }, para() { libera(); vivo = false; corre = false; tec.clear(); AC?.suspend(); }, reposo() { vivo = false; cierra(); libera(); AC?.suspend(); },
  avanza(seg, camara) { if (camara) [yaw, pitch, dist] = camara; for (let i = 0; i < seg * 60; i++) paso_(1 / 60, U.uT.value += 1 / 60); hud(0); dibuja(); }, brinca, sombraFija, pon(x, z) { yo.set(x, 0, z); vel.set(0, 0, 0); }, anda(k) { k ? tec.add(k) : tec.clear(); },
  viajar, aPieza, abre: id => { const n = NODOS.find(n => n.datos.id === id); n && abre(n.datos); }, sonido: () => ({ estado: AC?.state, fx: fxN, quiereSon }), estado: () => ({ py, enSuelo, v: vel.length(), x: yo.x, z: yo.z, yaw, dpr, dibujos: R.info.render.calls, solidos: SOLIDOS.length, cerca: cerca?.datos.id })
};
for (const f of ANIMA) f(0, .016, yo); sombraFija(); bucle();
document.body.classList.add("listo"); dispatchEvent(new Event("mundo-listo"));
