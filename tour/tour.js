/* Luna Stay — 3D walkthrough of the third floor.
   Tap-to-walk between stops, look buttons, floor-plan (dollhouse) view, day / evening light. */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const $ = s => document.querySelector(s);
const MOBILE = matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 600;
const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const START_HASH = location.hash;
const progress = (p, txt) => { $("#prog").style.width = Math.round(p * 100) + "%"; if (txt) $("#progTxt").textContent = txt; };

/* ================= renderer, scene, camera ================= */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
let PR = Math.min(devicePixelRatio, MOBILE ? 1.5 : 2);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$("#stage").appendChild(renderer.domElement);
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x15100d);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 220);
camera.rotation.order = "YXZ";
const baseFov = () => innerHeight > innerWidth ? 80 : 66;

const world = new THREE.Group(); scene.add(world);
const ceilings = new THREE.Group(); world.add(ceilings);
const fx = new THREE.Group(); scene.add(fx);              // shafts, dust (hidden in plan view)
const blockers = [];                                       // meshes that hide hotspot labels

/* ================= textures ================= */
const canvasTex = (w, h, draw, { srgb = true, mirror = false, rep = [1, 1] } = {}) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  t.repeat.set(rep[0], rep[1]); t.anisotropy = maxAniso;
  return t;
};
const noise = (g, w, h, amt) => {
  const d = g.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const n = (Math.random() - .5) * amt; a[i] += n; a[i + 1] += n; a[i + 2] += n; }
  g.putImageData(d, 0, 0);
};
const blotch = (g, w, h, n, rgb, r0, r1, a0) => {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = r0 + Math.random() * (r1 - r0);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a0 * Math.random()})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
};
const TX = {};
function makeTextures(img) {
  const photo = (im, rep, mirror = true) => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = maxAniso; t.needsUpdate = true; return t; };
  TX.plaster = photo(img.plaster, [1 / 1.3, 1 / 2.9]);
  TX.terra = photo(img.terra, [1 / 3.2, 1 / 1.05]);
  TX.pine = photo(img.wood, [1 / 0.9, 1 / 1.8]);
  TX.woodLogo = photo(img.woodLogo, [1, 1], false); TX.woodLogo.wrapS = TX.woodLogo.wrapT = THREE.ClampToEdgeWrapping;
  // floor: 0.6 m polished tiles, texture spans 2.4 m
  TX.floor = canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = "#e7e0d5"; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const k = 226 + Math.random() * 9; g.fillStyle = `rgb(${k + 4},${k},${k - 8})`; g.fillRect(i * 256, j * 256, 256, 256); }
    g.lineCap = "round";
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(150,138,124,${.04 + Math.random() * .05})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); const x = Math.random() * w, y = Math.random() * w; g.moveTo(x, y); g.bezierCurveTo(x + Math.random() * 300 - 150, y + 80, x + Math.random() * 300 - 150, y + 200, x + Math.random() * 400 - 200, y + 320); g.stroke(); }
    noise(g, w, w, 7);
    g.strokeStyle = "#cbc1b3"; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256, w); g.moveTo(0, i * 256); g.lineTo(w, i * 256); g.stroke(); }
  }, { rep: [1 / 2.4, 1 / 2.4] });
  TX.ceil = canvasTex(512, 512, (g, w) => {
    g.fillStyle = "#ecebe7"; g.fillRect(0, 0, w, w);
    for (let x = 8; x < w; x += 21) for (let y = 8; y < w; y += 21) { g.fillStyle = "rgba(0,0,0,.035)"; g.beginPath(); g.arc(x + ((y / 21) % 2) * 10, y, 6, 0, TAU); g.fill(); }
    g.strokeStyle = "#cfcbc4"; g.lineWidth = 4; for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256, w); g.moveTo(0, i * 256); g.lineTo(w, i * 256); g.stroke(); }
  }, { rep: [1 / 1.2, 1 / 1.2] });
  TX.brick = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = "#9a918c"; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 16; r++) for (let c = -1; c < 9; c++) {
      const x = c * 128 + (r % 2) * 64, y = r * 32, k = 118 + Math.random() * 26;
      g.fillStyle = `rgb(${k + 6},${k - 2},${k - 4})`; g.fillRect(x + 2, y + 2, 124, 28);
      for (let s = 0; s < 5; s++) { g.fillStyle = `rgba(${Math.random() > .5 ? "255,255,255" : "60,50,50"},.06)`; g.fillRect(x + Math.random() * 100, y + 4 + Math.random() * 18, 30 + Math.random() * 60, 3 + Math.random() * 5); }
    }
    noise(g, w, h, 14);
  }, { rep: [1 / 2, 1 / 1] });
  TX.concrete = canvasTex(512, 512, (g, w) => {
    g.fillStyle = "#a39b91"; g.fillRect(0, 0, w, w);
    blotch(g, w, w, 70, "120,112,102", 10, 50, .5); blotch(g, w, w, 50, "200,194,184", 8, 40, .5); noise(g, w, w, 10);
  }, { rep: [1 / 1.6, 1 / 1.6] });
  TX.marble = canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = "#f3f1ed"; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(110,110,118,${.08 + Math.random() * .22})`; g.lineWidth = .6 + Math.random() * 1.8; g.beginPath();
      let x = Math.random() * w, y = Math.random() * w; g.moveTo(x, y);
      for (let s = 0; s < 14; s++) { x += 20 + Math.random() * 40; y += (Math.random() - .5) * 60; g.lineTo(x, y); }
      g.stroke();
    }
    noise(g, w, w, 4);
  }, { rep: [1 / 1.5, 1 / 1.5] });
  TX.grain = canvasTex(256, 1024, (g, w, h) => {
    g.fillStyle = "#cfcfcf"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(0,0,0,${.03 + Math.random() * .08})`; g.lineWidth = .5 + Math.random() * 2; g.beginPath(); let x = Math.random() * w; g.moveTo(x, 0); for (let y = 0; y < h; y += 64) { x += (Math.random() - .5) * 6; g.lineTo(x, y); } g.stroke(); }
    noise(g, w, h, 8);
  }, { rep: [1 / .5, 1 / 2] });
  TX.greyTile = canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = "#a8a19a"; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const k = 160 + Math.random() * 10; g.fillStyle = `rgb(${k + 4},${k},${k - 4})`; g.fillRect(i * 256, j * 512, 256, 512); }
    blotch(g, w, w, 80, "130,124,118", 10, 60, .25); noise(g, w, w, 8);
    g.strokeStyle = "#c6c0b9"; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256, w); g.stroke(); } for (let j = 0; j <= 2; j++) { g.beginPath(); g.moveTo(0, j * 512); g.lineTo(w, j * 512); g.stroke(); }
  }, { rep: [1 / 2.4, 1 / 2.4] });
  TX.mosaic = canvasTex(512, 512, (g, w) => {
    const pal = ["#2f6f6c", "#3e817a", "#255c5a", "#4d8f86", "#5d8c7c", "#7c8f74", "#3a6b77", "#1f4f52", "#8a7c5c"];
    g.fillStyle = "#d9d5cc"; g.fillRect(0, 0, w, w);
    const s = w / 12;
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
      const c = pal[Math.floor(Math.random() * pal.length)];
      const gr = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s); gr.addColorStop(0, c); gr.addColorStop(1, `rgba(20,30,30,.9)`);
      g.fillStyle = c; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); g.globalAlpha = .25; g.fillStyle = gr; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); g.globalAlpha = 1;
    }
    noise(g, w, w, 12);
  }, { rep: [1 / .6, 1 / .6] });
  TX.linen = canvasTex(256, 256, (g, w) => { g.fillStyle = "#f6f4f0"; g.fillRect(0, 0, w, w); for (let x = 0; x < w; x += 8) { g.fillStyle = "rgba(0,0,0,.028)"; g.fillRect(x, 0, 4, w); } noise(g, w, w, 4); }, { rep: [1 / .4, 1 / .4] });
  TX.curtain = canvasTex(512, 256, (g, w, h) => { for (let x = 0; x < w; x++) { const k = .82 + .18 * Math.sin(x / w * TAU * 7) ** 2; g.fillStyle = `rgb(${205 * k},${190 * k},${165 * k})`; g.fillRect(x, 0, 1, h); } noise(g, w, h, 6); });
  TX.louvre = canvasTex(256, 512, (g, w, h) => { g.fillStyle = "#fffaf2"; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 26) { const gr = g.createLinearGradient(0, y, 0, y + 26); gr.addColorStop(0, "#d8d2c8"); gr.addColorStop(.6, "#fbf7f0"); gr.addColorStop(1, "#b8b0a5"); g.fillStyle = gr; g.fillRect(0, y, w, 22); } });
  TX.skyDay = canvasTex(2048, 768, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#c9dce8"); gr.addColorStop(.45, "#f6f1e8"); gr.addColorStop(.62, "#f3ede2"); gr.addColorStop(1, "#d7dccd"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    trees(g, w, h, "rgba(88,112,74,.9)", "rgba(110,128,92,.55)");
  });
  TX.skyNight = canvasTex(2048, 768, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#060b1c"); gr.addColorStop(.5, "#16213d"); gr.addColorStop(.7, "#2a2638"); gr.addColorStop(1, "#1a1418"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .8})`; g.fillRect(Math.random() * w, Math.random() * h * .55, 1.6, 1.6); }
    for (const [mx, my] of [[1520, 150], [480, 170]]) {
      const glow = g.createRadialGradient(mx, my, 10, mx, my, 120); glow.addColorStop(0, "rgba(255,226,190,.35)"); glow.addColorStop(1, "rgba(255,226,190,0)"); g.fillStyle = glow; g.fillRect(mx - 120, my - 120, 240, 240);
      g.fillStyle = "#ffe8cc"; g.beginPath(); g.arc(mx, my, 38, 0, TAU); g.fill();
      g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(mx + 17, my - 12, 34, 0, TAU); g.fill(); g.globalCompositeOperation = "source-over";
      const gr2 = g.createLinearGradient(0, 0, 0, h); gr2.addColorStop(0, "#060b1c"); gr2.addColorStop(.5, "#16213d"); g.fillStyle = gr2; g.globalCompositeOperation = "destination-over"; g.fillRect(mx - 60, my - 60, 120, 120); g.globalCompositeOperation = "source-over";
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${180 + Math.random() * 50},120,${.5 + Math.random() * .5})`; g.fillRect(Math.random() * w, h * .72 + Math.random() * h * .2, 2.5, 2.5); }
    trees(g, w, h, "rgba(6,8,12,1)", "rgba(10,12,18,.95)");
  });
  // a door per room number, from the real door photo
  TX.door = n => canvasTex(512, 1200, (g, w, h) => {
    g.drawImage(img.door, 0, 0, w, h);
    if (n) {
      g.fillStyle = "#e9dcc4"; g.fillRect(205, 172, 150, 94);
      g.strokeStyle = "rgba(80,50,30,.35)"; g.lineWidth = 2; g.strokeRect(206, 173, 148, 92);
      g.fillStyle = "#4a2a17"; g.font = "700 62px Jost, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 280, 222);
    }
  }, { mirror: false });
}
function trees(g, w, h, crown, far) {
  g.fillStyle = far;
  for (let x = 0; x < w; x += 40) { g.beginPath(); g.arc(x + Math.random() * 30, h * .78 + Math.random() * 20, 50 + Math.random() * 40, 0, TAU); g.fill(); }
  g.fillRect(0, h * .8, w, h * .2);
  const palm = (x, y, s) => {
    g.strokeStyle = crown; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(x - 30 * s, h); g.quadraticCurveTo(x - 10 * s, (h + y) / 2, x, y); g.stroke();
    for (let f = 0; f < 13; f++) {
      const a = (f / 13) * TAU + Math.random() * .3, len = (110 + Math.random() * 60) * s;
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len * .45 + len * .35;
      g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len * .5, y - 30 * s, ex, ey); g.stroke();
      for (let l = 0; l < 14; l++) { const t = l / 14, px = x + (ex - x) * t, py = y + (ey - y) * t - Math.sin(t * Math.PI) * 26 * s; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a + 1.2) * 26 * s, py + 22 * s); g.moveTo(px, py); g.lineTo(px + Math.cos(a - 1.2) * 26 * s, py + 22 * s); g.stroke(); }
    }
  };
  for (let i = 0; i < 11; i++) palm(80 + i * 190 + Math.random() * 80, h * (.42 + Math.random() * .16), .7 + Math.random() * .5);
}

/* ================= materials ================= */
const M = {};
function makeMaterials() {
  const S = o => new THREE.MeshStandardMaterial(o);
  const tinted = (tex, color, rough) => S({ map: tex, color, roughness: rough });
  M.floor = S({ map: TX.floor, roughness: .14, metalness: 0 });
  M.ceil = S({ map: TX.ceil, roughness: .95 });
  M.white = S({ color: 0xf2eee8, roughness: .92 });
  M.plaster = S({ map: TX.plaster, roughness: .82, color: 0xf0ece6 });
  M.brick = S({ map: TX.brick, roughness: .9 });
  M.terra = S({ map: TX.terra, roughness: .88 });
  M.concrete = S({ map: TX.concrete, roughness: .92 });
  M.marble = S({ map: TX.marble, roughness: .12 });
  M.teak = tinted(TX.grain, 0x9c3f1d, .38);
  M.walnut = tinted(TX.grain, 0x4b3328, .5);
  M.slat = tinted(TX.grain, 0x4a2a1c, .55);
  M.cabinet = tinted(TX.grain, 0x6e3218, .45);
  M.pine = S({ map: TX.pine, roughness: .7 });
  M.alu = S({ color: 0xf4f3f0, roughness: .35, metalness: .2 });
  M.steel = S({ color: 0x1f1d1c, roughness: .45, metalness: .6 });
  M.chrome = S({ color: 0xffffff, roughness: .07, metalness: 1 });
  M.glass = new THREE.MeshPhysicalMaterial({ color: 0xdfeef2, roughness: .03, metalness: 0, transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide });
  M.ceramic = S({ color: 0xf8f8f6, roughness: .14 });
  M.linen = S({ map: TX.linen, roughness: .96 });
  M.runner = S({ color: 0xc2a682, roughness: .97 });
  M.towel = S({ color: 0xf5f2ec, roughness: 1 });
  M.greyTile = S({ map: TX.greyTile, roughness: .5 });
  M.mosaic = S({ map: TX.mosaic, roughness: .25 });
  M.leather = S({ color: 0x1c1a19, roughness: .42 });
  M.darkGlass = S({ color: 0x141211, roughness: .05, metalness: .35, transparent: true, opacity: .9 });
  M.acWhite = S({ color: 0xf3f1ec, roughness: .45 });
  M.black = S({ color: 0x151312, roughness: .6 });
  M.teal = S({ color: 0x22302e, roughness: .55 });
  M.pot = S({ color: 0x2f302c, roughness: .35, metalness: .4 });
  M.leaf = S({ color: 0x3f6e2e, roughness: .6, side: THREE.DoubleSide });
  M.curtain = S({ map: TX.curtain, roughness: 1 });
  M.louvre = new THREE.MeshBasicMaterial({ map: TX.louvre, color: new THREE.Color(1.25, 1.2, 1.1) });
  M.woodLogo = S({ map: TX.woodLogo, roughness: .6 });
  M.whiteDoor = S({ color: 0xf6f4f0, roughness: .4 });
  M.emit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .9, .76).multiplyScalar(5) });
  M.emitCool = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .97, .9).multiplyScalar(4) });
  M.ring = new THREE.MeshBasicMaterial({ color: new THREE.Color(.9, .77, .55).multiplyScalar(2.2), transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide });
  M.doorEdge = S({ color: 0x3a2014, roughness: .5 });
}

/* ================= geometry helpers ================= */
function boxM(w, h, d, u0 = 0, v0 = 0) {     // box with UVs in metres
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i; let u = uv.getX(k) * dims[f][0], v = uv.getY(k) * dims[f][1];
    if (f >= 4) { u += u0; v += v0; }
    uv.setXY(k, u, v);
  }
  return g;
}
const add = (mesh, parent = world, cast = true, recv = true) => { mesh.castShadow = cast; mesh.receiveShadow = recv; parent.add(mesh); return mesh; };
function box(w, h, d, mat, x, y, z, parent = world, opts = {}) {
  const m = new THREE.Mesh(boxM(w, h, d), mat); m.position.set(x, y, z);
  if (opts.ry) m.rotation.y = opts.ry;
  add(m, parent, opts.cast !== false, opts.recv !== false);
  if (opts.block) blockers.push(m);
  return m;
}
function floor(x0, x1, z0, z1, mat = M.floor, y = 0, parent = world) {
  const w = x1 - x0, d = z1 - z0, g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x0 + uv.getX(i) * w, -z1 + uv.getY(i) * d);
  const m = new THREE.Mesh(g, mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  return add(m, parent, false, true);
}
function ceiling(x0, x1, z0, z1, y, mat = M.ceil) {
  const m = box(x1 - x0, .2, z1 - z0, mat, (x0 + x1) / 2, y + .1, (z0 + z1) / 2, ceilings);
  blockers.push(m); return m;
}
/* wall from a to b (x,z) — "front" faces left of a→b … i.e. normal = (sin θ, 0, cos θ) */
function wall(a, b, h, front, back = front, holes = [], t = .16, y0 = 0) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), th = Math.atan2(-dz, dx);
  const g = new THREE.Group(); g.position.set(a[0], y0, a[1]); g.rotation.y = th; world.add(g);
  const mats = [front, front, front, front, front, back];
  const seg = (u0, u1, v0, v1) => {
    if (u1 - u0 < 1e-3 || v1 - v0 < 1e-3) return;
    const m = new THREE.Mesh(boxM(u1 - u0, v1 - v0, t, u0, v0), mats);
    m.position.set((u0 + u1) / 2, (v0 + v1) / 2, 0); add(m, g); blockers.push(m);
  };
  let u = 0;
  for (const [u0, u1, v0, v1] of [...holes].sort((p, q) => p[0] - q[0])) { seg(u, u0, 0, h); seg(u0, u1, 0, v0); seg(u0, u1, v1, h); u = u1; }
  seg(u, L, 0, h);
  g.updateMatrixWorld();
  return g;
}
function rod(a, b, r, mat, parent = world, seg = 8) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return add(m, parent, true, false);
}
const discGeo = new THREE.CircleGeometry(.055, 20), trimGeo = new THREE.RingGeometry(.055, .075, 20);
const downlights = [];
function downlight(x, y, z) {
  const d = new THREE.Mesh(discGeo, M.emit); d.rotation.x = Math.PI / 2; d.position.set(x, y - .002, z); ceilings.add(d);
  const t = new THREE.Mesh(trimGeo, M.alu); t.rotation.x = Math.PI / 2; t.position.set(x, y - .003, z); ceilings.add(t);
  downlights.push(d);
}
const points = [];
function lamp(x, y, z, color, day, night, dist = 7) {
  const l = new THREE.PointLight(color, day, dist, 2); l.position.set(x, y, z); scene.add(l);
  points.push({ l, day, night }); return l;
}

/* ================= the floor ================= */
const H = 2.95;                 // corridor and room wall height
const DOORS = [0, 1, 2, 3, 4].map(k => ({ n: 301 + k, z: -4.6 - 6 * k, win: -2.6 - 6 * k }));
function build(img) {
  makeTextures(img); makeMaterials();

  /* ---------- floors ---------- */
  floor(-1, 1, -40, 0);                           // corridor
  floor(-4.4, 4, 0, 9);                           // lobby (stairwell cut out on the left)
  floor(-7, -4.4, 0, 3); floor(-7, -4.4, 6.6, 9); floor(-7, -6.6, 3, 6.6);
  floor(-6.4, -1, -40, 0);                        // rooms
  floor(-6.32, -4.28, -2.12, -.08, M.greyTile, .004);  // 301 bathroom
  floor(-4, 5, -48, -40);                         // lounge
  floor(-7, -4, -48, -40, M.greyTile);            // kitchen
  // slab edge seen in plan view
  box(13.6, .3, 48.5, M.concrete, -1.2, -.16, -24.25, world, { cast: false });

  /* ---------- lobby ---------- */
  const LH = 3.3;
  wall([-7, 0], [-1, 0], LH, M.white, M.white);                 // behind the desk (room 301 / bath behind)
  wall([1, 0], [4, 0], LH, M.white, M.white);
  box(2.16, LH - H, .16, M.white, 0, H + (LH - H) / 2, 0, world, { block: true });   // header over corridor
  wall([-7, 9], [-7, 0], LH, M.brick, M.white, [[3.8, 5.2, .95, 2.35]]);            // window wall
  wall([4, 9], [-7, 9], LH, M.white, M.white);
  wall([4, 0], [4, 9], LH, M.white, M.white, [[3.4, 5.0, .95, 2.35]]);
  // wood trims on the brick wall (as in the photo)
  for (const y of [1.0, 2.3]) box(.03, .025, 9, M.teak, -6.905, y, 4.5, world, { cast: false });
  windowUnit({ x: -7, z: 4.5, w: 1.4, v0: .95, v1: 2.35, axis: "x", inward: 1 });
  windowUnit({ x: 4, z: 4.2, w: 1.6, v0: .95, v1: 2.35, axis: "x", inward: -1 });
  ac(-6.9, 2.75, 4.5, Math.PI / 2, 1.0);
  // tray ceiling with cove glow
  ceiling(-7, 4, 0, 1.4, 3.0); ceiling(-7, 4, 7.6, 9, 3.0); ceiling(-7, -5.2, 1.4, 7.6, 3.0); ceiling(2.2, 4, 1.4, 7.6, 3.0);
  ceiling(-7, 4, 0, 9, 3.25);
  for (const [x0, x1, z0, z1] of [[-5.2, 2.2, 1.43, 1.47], [-5.2, 2.2, 7.53, 7.57], [-5.17, -5.13, 1.4, 7.6], [2.13, 2.17, 1.4, 7.6]]) box(x1 - x0, .02, z1 - z0, M.emit, (x0 + x1) / 2, 3.09, (z0 + z1) / 2, ceilings, { cast: false });
  for (const [x, z] of [[-6, .7], [-3.5, .7], [-1, .7], [1.5, .7], [3.2, .7], [-6, 8.3], [-3, 8.3], [0, 8.3], [3.2, 8.3], [-6.1, 3], [-6.1, 6], [3.1, 3], [3.1, 6]]) downlight(x, 3.0, z);
  lamp(-1.5, 2.7, 4.2, 0xffd2a0, 10, 26, 11);
  // reception wall: the real timber panel with the moon sign
  const panel = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.08, .05), [M.pine, M.pine, M.pine, M.pine, M.woodLogo, M.pine]);
  panel.position.set(-3.85, 1.62, .105); add(panel);
  desk(-3.85, 1.15);
  // stairwell to the street with an L railing
  railing([[-4.4, 6.6], [-4.4, 3.0], [-6.6, 3.0]]);
  for (let i = 0; i < 16; i++) box(1.0, .05, .3, M.pine, -6.05, -.18 * (i + 1), 6.35 - .28 * i, world, { cast: false });
  box(2.4, .1, 3.8, M.concrete, -5.5, -3.1, 4.8, world, { cast: false });
  wall([-6.6, 3], [-4.4, 3], 3.1, M.white, M.white, [], .1, -3.1);
  wall([-4.4, 6.6], [-6.6, 6.6], 3.1, M.white, M.white, [], .1, -3.1);
  wall([-4.4, 3], [-4.4, 6.6], 3.1, M.white, M.white, [], .1, -3.1);

  /* ---------- corridor ---------- */
  const leftHoles = [];
  for (const d of DOORS) { const u = -d.z; leftHoles.push([u - .5, u + .5, 0, 2.15]); leftHoles.push([-d.win - .62, -d.win + .62, 1.0, 2.2]); }
  wall([-1, 0], [-1, -40], H, M.plaster, M.white, leftHoles);
  const rightHoles = [];
  for (let z = -2; z >= -38; z -= 4) rightHoles.push([z + 40 - .7, z + 40 + .7, .95, 2.4]);
  wall([1, -40], [1, 0], H, M.white, M.white, rightHoles);
  ceiling(-1.08, 1.08, -40, 0, 2.9);
  box(.05, .012, 39, M.emitCool, 0, 2.893, -20, ceilings, { cast: false });           // linear light down the middle
  for (let z = -1.5; z > -40; z -= 3) downlight(0, 2.9, z);
  for (let z = -2; z >= -38; z -= 4) {
    windowUnit({ x: 1, z, w: 1.4, v0: .95, v1: 2.4, axis: "x", inward: -1 });
    if (z > -38) box(.12, H, .3, M.white, .94, H / 2, z - 2, world, { block: true });   // pilasters between windows
    box(.07, .05, .14, M.emit, .93, .2, z - 1, world, { cast: false });                 // floor-level wall lights
    box(.07, .05, .14, M.emit, -.93, .2, z - 1, world, { cast: false });
  }
  for (const d of DOORS) {
    doorUnit({ x: -1, z: d.z, n: d.n, open: d.n === 301 ? 1.75 : 0 });
    windowUnit({ x: -1, z: d.win, w: 1.24, v0: 1.0, v1: 2.2, axis: "x", inward: 1, curtain: true, louvre: d.n === 301 });
  }
  cctv(.8, 2.75, -.6, Math.PI * .75); cctv(.8, 2.75, -39.2, -Math.PI * .25);
  for (const z of [-9, -29]) lamp(0, 2.6, z, 0xffd6a8, 5, 16, 12);

  /* ---------- room 301 + bath, and furnished shells for 302-306 ---------- */
  room301();
  for (let k = 1; k < 5; k++) roomShell(k);
  wall([-6.4, -6.2], [-6.4, -40], H, M.white, M.white);              // outer wall of the rooms
  ceiling(-6.4, -1.08, -40, 0, 2.9);

  /* ---------- dining lounge ---------- */
  const LO = 3.45;
  wall([-1, -40], [-4, -40], LO, M.white, M.white);
  wall([5, -40], [1, -40], LO, M.white, M.white);
  box(2.16, LO - H, .16, M.white, 0, H + (LO - H) / 2, -40, world, { block: true });
  wall([-4, -40], [-4, -48], LO, M.terra, M.white, [[6.55, 7.45, 0, 2.1]]);
  wall([-4, -48], [5, -48], LO, M.concrete, M.concrete, [[.25, 8.75, .8, 3.25]]);
  wall([5, -48], [5, -40], LO, M.concrete, M.concrete, [[.25, 7.75, .8, 3.25]]);
  glazing([-4, -48], [5, -48], .25, 8.75, .8, 3.25, 6);
  glazing([5, -48], [5, -40], .25, 7.75, .8, 3.25, 5);
  ceiling(-4, 5, -46.7, -40, LO); ceiling(-4, 2.4, -48, -46.7, LO);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), M.emitCool); sky.rotation.x = Math.PI / 2; sky.position.set(3.7, 5.2, -47.35); ceilings.add(sky);
  for (const [x0, x1, z0, z1] of [[2.4, 5, -48, -47.95], [2.4, 5, -46.75, -46.7], [2.4, 2.45, -48, -46.7]]) box(x1 - x0, 1.8, z1 - z0, M.white, (x0 + x1) / 2, LO + .9, (z0 + z1) / 2, ceilings);
  box(.42, LO, .42, M.concrete, 1.6, LO / 2, -44.2, world, { block: true });
  box(.3, .4, 8, M.concrete, 1.6, LO - .2, -44, ceilings);
  box(9, .4, .3, M.concrete, .5, LO - .2, -44.2, ceilings);
  for (const [x, z] of [[-2.5, -41.3], [-.5, -41.3], [3.2, -41.3], [-2.5, -45.8], [-.5, -45.8], [3.2, -44.5]]) downlight(x, LO, z);
  cabinet(-3.75, -43.6, 4.6);
  doorUnit({ x: -4, z: -47, white: true, inward: 1 });
  stairs();
  for (const [x, z, n, r] of [[-2.4, -42.6, 3, .4], [-2.2, -45.7, 2, 1.2], [.4, -46.0, 3, 2.1], [3.3, -43.1, 2, .9]]) tableSet(x, z, n, r);
  lamp(-1.5, 3.1, -42.5, 0xffd2a0, 6, 22, 11); lamp(2.5, 3.1, -45.5, 0xffd2a0, 6, 20, 11);
  kitchen();

  /* ---------- outside: sky and palms behind every window ---------- */
  backdrops();
  sunAndSky();
  shafts();
  dust();
}

/* ---------- reusable pieces ---------- */
function windowUnit({ x, z, w, v0, v1, axis, inward, curtain, louvre }) {
  // window in a wall running along z at position x; inward = side (+1/-1 in x) the frame lip shows on
  const h = v1 - v0, yc = (v0 + v1) / 2, fw = .08, dep = .26;
  box(dep, fw, w + fw * 2, M.teak, x, v1 + fw / 2, z, world, { cast: true });
  box(dep, fw, w + fw * 2, M.teak, x, v0 - fw / 2, z);
  box(dep, h, fw, M.teak, x, yc, z - w / 2 - fw / 2);
  box(dep, h, fw, M.teak, x, yc, z + w / 2 + fw / 2);
  box(.16, .035, w + .2, M.teak, x + inward * .14, v0 - .02, z);                 // sill
  // white sliding frame with two panes
  box(.05, .04, w, M.alu, x, v1 - .02, z, world, { cast: false }); box(.05, .04, w, M.alu, x, v0 + .02, z, world, { cast: false });
  box(.05, h, .04, M.alu, x, yc, z - w / 2 + .02, world, { cast: false }); box(.05, h, .04, M.alu, x, yc, z + w / 2 - .02, world, { cast: false });
  box(.07, h, .05, M.alu, x, yc, z + .02, world, { cast: false });
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w - .06, h - .06), M.glass); gl.rotation.y = Math.PI / 2; gl.position.set(x, yc, z); world.add(gl);
  if (curtain) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.curtain); c.rotation.y = -Math.PI / 2 * inward * -1; c.position.set(x - inward * .06, yc, z); add(c, world, false, true);
    c.rotation.y = inward > 0 ? Math.PI / 2 : -Math.PI / 2; c.position.x = x - inward * .05;
    if (louvre) { const l = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.louvre); l.rotation.y = inward > 0 ? -Math.PI / 2 : Math.PI / 2; l.position.set(x - inward * .065, yc, z); world.add(l); }
  }
}
function glazing(a, b, u0, u1, v0, v1, n) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, ry = Math.atan2(-dz, dx);
  const P = u => [a[0] + ux * u, a[1] + uz * u];
  for (let i = 0; i <= n; i++) { const [x, z] = P(u0 + (u1 - u0) * i / n); box(.07, v1 - v0, .1, M.alu, x, (v0 + v1) / 2, z, world, { ry: ry + Math.PI / 2 }); }
  for (const v of [v0 + .02, 2.05, v1 - .02]) { const [x, z] = P((u0 + u1) / 2); box(u1 - u0, .06, .1, M.alu, x, v, z, world, { ry }); }
  const [x, z] = P((u0 + u1) / 2); const g = new THREE.Mesh(new THREE.PlaneGeometry(u1 - u0, v1 - v0), M.glass); g.position.set(x, (v0 + v1) / 2, z); g.rotation.y = ry; world.add(g);
}
const doorTex = {};
function doorUnit({ x, z, n, open = 0, white = false, inward = 1 }) {
  const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
  const fw = .085, dep = .26, h = 2.15, w = 1.0;
  box(dep, fw, w + fw * 2, M.teak, 0, h + fw / 2, 0, g);
  box(dep, h, fw, M.teak, 0, h / 2, -w / 2 - fw / 2, g); box(dep, h, fw, M.teak, 0, h / 2, w / 2 + fw / 2, g);
  let face = M.whiteDoor;
  if (!white) { if (!doorTex[n]) doorTex[n] = new THREE.MeshStandardMaterial({ map: TX.door(n), roughness: .42 }); face = doorTex[n]; }
  const back = white ? M.whiteDoor : doorTex[0] || (doorTex[0] = new THREE.MeshStandardMaterial({ map: TX.door(0), roughness: .42 }));
  const hinge = new THREE.Group(); hinge.position.set(0, 0, w / 2 - .02); g.add(hinge);
  // leaf: front face (+x) toward the corridor
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(.045, h - .03, w - .04), [face, back, M.doorEdge, M.doorEdge, M.doorEdge, M.doorEdge]);
  leaf.position.set(0, h / 2, -(w - .04) / 2); add(leaf, hinge); blockers.push(leaf);
  if (white) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.35, .5), M.glass); p.rotation.y = Math.PI / 2; p.position.set(.03, 1.45, -(w - .04) / 2); hinge.add(p); }
  for (const s of [1, -1]) {
    const hz = -(w - .04) + .09;
    box(.02, .16, .035, M.chrome, s * .035, 1.02, hz, hinge, { cast: false });
    box(.05, .022, .13, M.chrome, s * .06, 1.06, hz + .05, hinge, { cast: false });
  }
  hinge.rotation.y = open;
  if (inward < 0) g.rotation.y = Math.PI;
  return g;
}
function ac(x, y, z, ry, w = .9) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; world.add(g);
  add(new THREE.Mesh(new RoundedBoxGeometry(w, .3, .22, 3, .04), M.acWhite), g);
  const v = new THREE.Mesh(new THREE.BoxGeometry(w * .85, .035, .01), M.black); v.position.set(0, -.08, .112); g.add(v);
  return g;
}
function cctv(x, y, z, ry) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; world.add(g);
  const b = new THREE.Mesh(new RoundedBoxGeometry(.08, .08, .2, 2, .02), M.acWhite); b.rotation.x = .35; g.add(b);
  box(.02, .12, .02, M.acWhite, 0, .08, -.04, g, { cast: false });
}
function railing(pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    rod(V(ax, .95, az), V(bx, .95, bz), .035, M.teak, world, 6);
    for (const y of [.22, .42, .62, .8]) rod(V(ax, y, az), V(bx, y, bz), .008, M.steel);
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2);
    for (let k = 0; k <= n; k++) { const t = k / n; box(.07, .98, .07, M.teak, ax + (bx - ax) * t, .49, az + (bz - az) * t); }
  }
}
function desk(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
  const W = 3.3, D = .72;
  box(W + .1, .05, D + .08, M.marble, 0, 1.07, 0, g);                   // top
  box(.06, 1.05, D, M.marble, W / 2 + .02, .525, 0, g);                // right end panel
  // slatted walnut front
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(.045, .98, .04), M.slat, 46);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 46; i++) { m4.makeTranslation(-W / 2 + .05 + i * (W - .1) / 45, .5, D / 2 - .01); sl.setMatrixAt(i, m4); }
  sl.castShadow = sl.receiveShadow = true; g.add(sl);
  box(W, 1.0, D - .1, M.walnut, 0, .5, -.05, g);
  // marble wave across the front
  const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(-W / 2 + .38, 0);
  s.bezierCurveTo(-W / 2 + 1.0, .1, -W / 2 + .95, .86, .45, .84); s.lineTo(W / 2, .84); s.lineTo(W / 2, 1.05); s.lineTo(-W / 2, 1.05); s.lineTo(-W / 2, 0);
  const wave = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .035, bevelEnabled: false, curveSegments: 32 }), M.marble);
  wave.position.set(0, 0, D / 2 + .01); add(wave, g);
  const uv = wave.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.5, uv.getY(i) / 1.5);
  blockers.push(wave);
}
function plant(x, y, z, s = 1, parent = world) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.1, .08, .16, 18), M.pot); pot.position.y = .08; add(pot, g);
  const leafG = new THREE.PlaneGeometry(.06, .32); leafG.translate(0, .16, 0);
  for (let i = 0; i < 18; i++) { const l = new THREE.Mesh(leafG, M.leaf); l.position.y = .14; l.rotation.set((Math.random() - .5) * .9, i * 2.4, (Math.random() - .5) * 1.1 + .25); l.castShadow = true; g.add(l); }
  return g;
}
function chair(parent, x, z, ry) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  const seat = new THREE.Mesh(new RoundedBoxGeometry(.42, .05, .4, 2, .02), M.leather); seat.position.set(0, .47, 0); add(seat, g);
  const back = new THREE.Mesh(new RoundedBoxGeometry(.4, .19, .035, 2, .015), M.leather); back.position.set(0, .86, .2); back.rotation.x = -.12; add(back, g);
  for (const sx of [-.2, .2]) {
    rod(V(sx, 0, -.2), V(sx, .78, .23), .011, M.steel, g, 6);
    rod(V(sx, 0, .26), V(sx, .44, -.15), .011, M.steel, g, 6);
  }
  rod(V(-.2, .1, -.14), V(.2, .1, -.14), .008, M.steel, g, 6);
  return g;
}
function tableSet(x, z, n, r) {
  const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .02, 40), M.darkGlass); top.position.y = .73; add(top, g);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.45, .012, 6, 40), M.steel); rim.rotation.x = Math.PI / 2; rim.position.y = .73; add(rim, g);
  for (const a of [0, Math.PI / 2]) { const c = Math.cos(a) * .32, s = Math.sin(a) * .32; rod(V(-c, 0, -s), V(c, .72, s), .012, M.steel, g, 6); rod(V(c, 0, s), V(-c, .72, -s), .012, M.steel, g, 6); }
  for (let i = 0; i < n; i++) { const a = r + i * TAU / n; chair(g, Math.sin(a) * .72, Math.cos(a) * .72, a); }
}
function cabinet(x, z, len) {
  const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
  box(.5, .86, len, M.cabinet, 0, .45, 0, g);
  box(.52, .04, len + .02, M.cabinet, 0, .9, 0, g);
  for (const [zc, w, y, h] of [[-1.5, 1.0, .62, .38], [.2, 1.1, .62, .38], [1.6, .9, .45, .7]]) box(.02, h, w, M.black, .25, y, zc, g, { cast: false });
  for (const zc of [-1.5, -.5, .2]) for (const y of [.18, .32]) box(.01, .02, .3, M.steel, .26, y, zc, g, { cast: false });
}
function stairs() {
  const n = 17, run = .3, rise = LOUNGE_RISE, x0 = -.2, zc = -47.45, w = .9;
  for (let i = 0; i < n; i++) box(.28, .05, w, M.teak, x0 + run * i + .15, rise * (i + 1), zc);
  const len = Math.hypot(n * run, n * rise), ang = Math.atan2(n * rise, n * run);
  for (const dz of [-w / 2 - .02, w / 2 + .02]) { const s = box(len, .22, .03, M.steel, x0 + n * run / 2, n * rise / 2 - .05, zc + dz); s.rotation.z = ang; }
  const zr = zc + w / 2 + .03;
  for (let k = 0; k < 5; k++) { const t = k / 4, px = x0 + n * run * t, py = n * rise * t; rod(V(px, py, zr), V(px, py + .95, zr), .018, M.steel, world, 6); }
  for (const dy of [.3, .55, .8]) rod(V(x0, dy, zr), V(x0 + n * run, n * rise + dy, zr), .005, M.steel, world, 4);
  rod(V(x0, .95, zr), V(x0 + n * run, n * rise + .95, zr), .02, M.steel, world, 6);
}
const LOUNGE_RISE = .2;
function kitchen() {
  wall([-7, -40], [-7, -48], 3.45, M.white, M.white);
  wall([-4, -48], [-7, -48], 3.45, M.white, M.white);
  wall([-7, -40], [-4, -40], 3.45, M.white, M.white);
  ceiling(-7, -4, -48, -40, 3.45);
  box(.6, .9, 6, M.alu, -6.6, .45, -44); box(.62, .04, 6, M.marble, -6.6, .92, -44);
  box(.7, 1.9, .7, M.acWhite, -6.55, .95, -40.5);
  box(1.6, .9, .6, M.alu, -5.2, .45, -47.6);
}
function room301() {
  // walls (lobby wall z=0 already exists)
  wall([-6.4, 0], [-6.4, -2.2], H, M.greyTile, M.white);
  wall([-6.4, -2.2], [-6.4, -6.2], H, M.white, M.white);
  wall([-6.4, -6.2], [-1, -6.2], H, M.white, M.white);
  wall([-4.2, -2.2], [-6.4, -2.2], H, M.white, M.greyTile, [[.25, 1.05, 0, 2.05]], .12);
  wall([-4.2, 0], [-4.2, -2.2], H, M.white, M.greyTile, [], .12);
  box(2.2, H, .02, M.greyTile, -5.3, H / 2, -.09, world, { block: true });          // bath tiles on the lobby wall's back
  // balcony nook with sliding glass door
  wall([-1.9, -3.35], [-1.9, -1.85], H, M.white, M.white, [[.1, 1.4, 0, 2.1]], .12);
  wall([-1.9, -1.85], [-1, -1.85], H, M.white, M.white, [], .1);
  wall([-1, -3.35], [-1.9, -3.35], H, M.white, M.white, [], .1);
  for (const dz of [-.65, 0, .65]) box(.06, 2.1, .05, M.alu, -1.9, 1.05, -2.6 + dz, world, { cast: false });
  box(.06, .05, 1.3, M.alu, -1.9, 2.1, -2.6, world, { cast: false });
  const gd = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.05), M.glass); gd.rotation.y = Math.PI / 2; gd.position.set(-1.9, 1.05, -2.6); world.add(gd);
  box(.05, .035, .06, M.black, -1.94, 1.05, -2.62, world, { cast: false });
  ac(-1.96, 2.55, -2.6, -Math.PI / 2);
  downlight(-3, 2.9, -3.2); downlight(-5.3, 2.9, -1.1);
  // furniture (shared with the shells)
  const f = furniture(); world.add(f);
  bathFixtures(world, true);
  // mirror over the vanity — a real reflection
  const mirror = new Reflector(new THREE.PlaneGeometry(.96, .72), { textureWidth: MOBILE ? 384 : 768, textureHeight: MOBILE ? 288 : 576, color: 0xbdbab5, clipBias: .003 });
  mirror.position.set(-2.95, 1.47, -6.095); world.add(mirror); mirrors.push(mirror);
  // wall lights over the bed: spotlights wash the wall like the photos
  for (const dz of [-1.15, 1.15]) {
    const zc = -4.2 + dz;
    box(.06, .06, .06, M.black, -6.28, 1.9, zc, world, { cast: false });
    const sp = new THREE.SpotLight(0xffc68a, 10, 5, .62, .85, 2); sp.position.set(-6.2, 1.95, zc); sp.target.position.set(-6.4, .9, zc); scene.add(sp, sp.target);
    points.push({ l: sp, day: 10, night: 20 });
  }
  lamp(-3.2, 2.5, -3.6, 0xffe0bc, 12, 18, 7);
  lamp(-5.3, 2.4, -1.1, 0xfff1de, 6, 10, 3.5);
  const lb = box(.6, .03, .03, M.emitCool, -6.25, 2.0, -1.3, world, { cast: false }); lb.rotation.y = Math.PI / 2;
  const bm = new Reflector(new THREE.PlaneGeometry(.42, .58), { textureWidth: MOBILE ? 256 : 512, textureHeight: MOBILE ? 352 : 704, color: 0xbdbab5, clipBias: .003 });
  bm.rotation.y = Math.PI / 2; bm.position.set(-6.18, 1.62, -1.2); world.add(bm); mirrors.push(bm);
}
const mirrors = [];
function furniture() {
  const g = new THREE.Group();
  // bed: headboard on the outer wall
  const bx = -5.25, bz = -4.2;
  box(2.12, .26, 1.78, M.walnut, bx, .3, bz, g);
  for (const [dx, dz] of [[-.95, -.78], [-.95, .78], [.95, -.78], [.95, .78]]) box(.14, .18, .14, M.walnut, bx + dx, .09, bz + dz, g);
  box(.08, 1.02, 1.95, M.walnut, -6.27, .76, bz, g);
  const mat = new THREE.Mesh(new RoundedBoxGeometry(2.0, .24, 1.62, 3, .05), M.linen); mat.position.set(bx + .02, .55, bz); add(mat, g);
  box(.5, .014, 1.68, M.runner, bx + .52, .672, bz, g);
  for (const dz of [-.37, .37]) { const p = new THREE.Mesh(new RoundedBoxGeometry(.4, .14, .62, 3, .06), M.linen); p.position.set(-6.0, .76, bz + dz); p.rotation.z = .35; add(p, g); }
  // vanity with mirror frame, kettle, water, plant
  box(1.42, .17, .42, M.walnut, -2.95, .8, -5.99, g);
  box(.012, .1, .01, M.black, -2.95, .8, -5.777, g, { cast: false });
  box(1.08, .84, .05, M.walnut, -2.95, 1.47, -6.15, g);
  box(.05, .05, .1, M.black, -3.3, 1.92, -6.08, g, { cast: false });
  const k = new THREE.Mesh(new THREE.CylinderGeometry(.065, .075, .2, 20), M.chrome); k.position.set(-3.45, .98, -6.0); add(k, g);
  for (const dx of [-3.27, -3.18]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .24, 12), M.glass); b.position.set(dx, 1.0, -6.0); g.add(b); }
  box(.32, .05, .16, M.teak, -3.05, .91, -5.95, g);
  plant(-2.45, .885, -5.98, 1, g);
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(.12, .1, .3, 16, 1, true), M.steel); bin.position.set(-3.9, .15, -5.95); add(bin, g);
  // towel rack with towels
  for (const [x, z, h] of [[-1.55, -.7, 1.05], [-1.3, -1.05, .9]]) {
    for (const dz of [-.22, .22]) box(.03, h, .03, M.black, x, h / 2, z + dz, g);
    box(.03, .03, .47, M.black, x, h, z, g); box(.03, .03, .47, M.black, x, h * .55, z, g);
    box(.04, .45, .3, M.towel, x + .02, h - .2, z, g);
  }
  return g;
}
function bathFixtures(parent, hero) {
  const g = new THREE.Group(); parent.add(g);
  box(.02, 2.2, .62, M.mosaic, -6.31, 1.1, -1.3, g, { cast: false });
  // wall-hung basin from a lathe profile
  const prof = [[0, 0], [.08, .0], [.14, .06], [.2, .16], [.24, .2], [.25, .23], [.235, .235], [.2, .19], [.04, .14], [0, .14]].map(p => new THREE.Vector2(p[0], p[1]));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), M.ceramic); bowl.scale.set(1, 1, 1.15); bowl.position.set(-6.07, .66, -1.3); add(bowl, g);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(.12, .07, .34, 24, 1, false, 0, Math.PI), M.ceramic); ped.rotation.y = -Math.PI / 2; ped.position.set(-6.3, .55, -1.3); add(ped, g);
  box(.05, .2, .035, M.chrome, -6.26, .98, -1.3, g, { cast: false }); box(.12, .025, .025, M.chrome, -6.21, 1.07, -1.3, g, { cast: false });
  box(.13, .66, .62, M.teal, -6.25, 1.62, -1.25, g);
  // shower on the lobby-side wall
  rod(V(-4.65, .95, -.14), V(-4.65, 2.1, -.14), .014, M.chrome, g); rod(V(-4.65, 2.1, -.14), V(-4.65, 2.14, -.42), .012, M.chrome, g);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .02, 30), M.chrome); head.position.set(-4.65, 2.12, -.45); add(head, g);
  box(.16, .06, .06, M.chrome, -4.65, .97, -.13, g, { cast: false });
  const hand = new THREE.Mesh(new THREE.CylinderGeometry(.045, .02, .22, 16), M.chrome); hand.position.set(-4.65, 1.6, -.16); add(hand, g);
  box(.22, .005, .12, M.black, -4.75, .008, -.5, g, { cast: false });
  rod(V(-5.9, 1.3, -2.12), V(-5.0, 1.3, -2.12), .01, M.chrome, g);
  if (!hero) return g;
  return g;
}
function roomShell(k) {
  const dz = -6 * k, z0 = -6.2 + dz;
  wall([-6.4, z0], [-1, z0], H, M.white, M.white);
  const f = furniture(); f.position.z = dz; world.add(f);
  const b = bathFixtures(world); b.position.z = dz;
  wall([-4.2, -2.2 + dz], [-6.4, -2.2 + dz], H, M.white, M.greyTile, [[.25, 1.05, 0, 2.05]], .12);
  wall([-4.2, dz], [-4.2, -2.2 + dz], H, M.white, M.greyTile, [], .12);
  floor(-6.32, -4.28, -2.12 + dz, -.08 + dz, M.greyTile, .004);
}

/* ---------- light ---------- */
const SUN_DIR = V(-.66, -.48, .58).normalize();
let sun, hemi, backMat;
function sunAndSky() {
  hemi = new THREE.HemisphereLight(0xfff4e8, 0x8a7562, .55); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffd3a1, 4.6);
  const c = V(-1, 0, -19.5); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN_DIR, -46);
  sun.castShadow = true;
  const s = sun.shadow; s.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  Object.assign(s.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 5, far: 100 });
  s.bias = -.0005; s.normalBias = .035; s.radius = 3;
  scene.add(sun, sun.target);
}
function backdrops() {
  backMat = new THREE.ShaderMaterial({
    uniforms: { tDay: { value: TX.skyDay }, tNight: { value: TX.skyNight }, uDay: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform sampler2D tDay,tNight; uniform float uDay; varying vec2 vUv; void main(){ vec3 d=texture2D(tDay,vUv).rgb*1.85; vec3 n=texture2D(tNight,vUv).rgb*1.1; gl_FragColor=vec4(mix(n,d,uDay),1.); }"
  });
  const bd = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), backMat); m.position.set(x, y, z); m.rotation.y = ry; m.userData.backdrop = true; scene.add(m); backs.push(m); };
  bd(80, 26, 12, 2, -18, -Math.PI / 2);
  bd(60, 26, 1, 2, -62, 0);
  bd(40, 26, -18, 2, 4, Math.PI / 2);
}
const backs = [];

/* sun shafts: a soft frustum from each sunlit window towards the floor */
const shaftMat = new THREE.ShaderMaterial({
  uniforms: { uI: { value: 1 }, uTime: { value: 0 } },
  vertexShader: `attribute float aT; attribute float aE; varying float vT; varying float vE; varying vec3 vW;
    void main(){ vT=aT; vE=aE; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform float uI,uTime; varying float vT; varying float vE; varying vec3 vW;
    void main(){ float edge=smoothstep(0.,.35,vE)*smoothstep(1.,.65,vE);
      float fl=.82+.18*sin(uTime*.7+vW.z*1.3+vW.y*2.1);
      float a=uI*.085*edge*(1.-.55*vT)*fl;
      gl_FragColor=vec4(vec3(1.,.8,.58)*a,1.); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
});
function shafts() {
  const pos = [], aT = [], aE = [];
  const proj = (p, lo, hi) => {
    let s = 1e9;
    for (const ax of ["x", "y", "z"]) { const d = SUN_DIR[ax]; if (Math.abs(d) < 1e-4) continue; s = Math.min(s, d < 0 ? (p[ax] - lo[ax]) / -d : (hi[ax] - p[ax]) / d); }
    return p.clone().addScaledVector(SUN_DIR, Math.max(0, s));
  };
  const quad = (a, b, c, d, ta, tb, ea, eb) => { // a,b at window (t=0), c,d far (t=1)
    for (const [p, t, e] of [[a, 0, ea], [b, 0, eb], [c, 1, eb], [a, 0, ea], [c, 1, eb], [d, 1, ea]]) { pos.push(p.x, p.y, p.z); aT.push(t); aE.push(e); }
  };
  const addWindow = (corners, lo, hi) => {
    const far = corners.map(p => proj(p, lo, hi));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(corners[i], corners[j], far[j], far[i], 0, 0, 0, 1); }
  };
  const corr = [V(-.95, 0, -40), V(.95, 2.9, 0)];
  for (let z = -2; z >= -38; z -= 4) addWindow([V(1, .95, z - .65), V(1, .95, z + .65), V(1, 2.4, z + .65), V(1, 2.4, z - .65)], ...corr);
  const lounge = [V(-4, 0, -48), V(5, 3.45, -40)];
  for (let i = 0; i < 6; i++) { const x0 = -3.75 + i * 1.4167; addWindow([V(x0 + .05, .8, -48), V(x0 + 1.37, .8, -48), V(x0 + 1.37, 3.25, -48), V(x0 + .05, 3.25, -48)], ...lounge); }
  for (let i = 0; i < 5; i++) { const z0 = -47.75 + i * 1.5; addWindow([V(5, .8, z0 + .05), V(5, .8, z0 + 1.45), V(5, 3.25, z0 + 1.45), V(5, 3.25, z0 + .05)], ...lounge); }
  addWindow([V(4, .95, 3.4), V(4, .95, 5.0), V(4, 2.35, 5.0), V(4, 2.35, 3.4)], V(-7, 0, 0), V(4, 3, 9));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aT", new THREE.Float32BufferAttribute(aT, 1));
  g.setAttribute("aE", new THREE.Float32BufferAttribute(aE, 1));
  const m = new THREE.Mesh(g, shaftMat); m.frustumCulled = false; m.renderOrder = 2; fx.add(m);
}
const dustMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uAmt: { value: .4 }, uPR: { value: PR } },
  vertexShader: `attribute float aS; uniform float uTime,uPR; varying float vS;
    void main(){ vS=aS; vec3 p=position+vec3(sin(uTime*.13+aS*61.)*.18, sin(uTime*.09+aS*37.)*.14, cos(uTime*.11+aS*23.)*.18);
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(6.+aS*7.)*uPR/max(.5,-mv.z); }`,
  fragmentShader: `uniform float uAmt; uniform float uTime; varying float vS;
    void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d)*uAmt*(.5+.5*sin(uTime*.8+vS*40.)); gl_FragColor=vec4(vec3(1.,.88,.7)*a,1.); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
});
function dust() {
  const n = MOBILE ? 380 : 800, p = [], s = [];
  for (let i = 0; i < n; i++) {
    const r = Math.random();
    if (r < .55) p.push(-.9 + Math.random() * 1.8, .2 + Math.random() * 2.5, -39 * Math.random());
    else if (r < .85) p.push(-3.8 + Math.random() * 8.6, .2 + Math.random() * 3, -47.8 + Math.random() * 7.6);
    else p.push(-5 + Math.random() * 8.8, .2 + Math.random() * 2.8, .2 + Math.random() * 8.6);
    s.push(Math.random());
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(s, 1));
  const pts = new THREE.Points(g, dustMat); pts.frustumCulled = false; pts.renderOrder = 3; fx.add(pts);
}

/* ================= post-processing ================= */
let composer, bloom, finalPass;
function setupPost() {
  const rt = new THREE.WebGLRenderTarget(innerWidth * PR, innerHeight * PR, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(PR); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), .42, .55, .9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  finalPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uNight: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uNight; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec4 c=texture2D(tDiffuse,vUv); vec2 q=vUv-.5; float v=smoothstep(.9,.28,length(q*vec2(1.,1.15)));
        c.rgb*=mix(.7,1.,v);
        c.rgb=mix(c.rgb,c.rgb*mix(vec3(1.04,1.,.94),vec3(.94,.97,1.06),uNight),.7);
        c.rgb+=(h(vUv*vec2(1731.,977.)+fract(uTime))-.5)*.028;
        gl_FragColor=c; }`
  });
  composer.addPass(finalPass);
}

/* ================= environment reflections captured from the floor itself ================= */
let pmrem, envRT;
function captureEnv() {
  pmrem = pmrem || new THREE.PMREMGenerator(renderer);
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const cc = new THREE.CubeCamera(.1, 120, cubeRT); cc.position.set(0, 1.5, -12); scene.add(cc);
  const hide = [fx, ...mirrors, ...rings]; const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false);
  const env = scene.environment; scene.environment = null;
  cc.update(renderer, scene);
  hide.forEach((o, i) => o.visible = vis[i]);
  const next = pmrem.fromCubemap(cubeRT.texture);
  scene.environment = next.texture; scene.environmentIntensity = .75;
  if (envRT) envRT.dispose(); envRT = next; cubeRT.dispose(); scene.remove(cc);
  if (env && env !== next.texture) env.dispose?.();
}

/* ================= stops ================= */
const STOPS = [
  { id: "lobby", name: "Front desk", pos: V(2.6, 1.6, 6.6), look: V(-3.8, 1.35, .3), hub: V(0, 1.6, 2.2), photo: "reception", book: false,
    text: "Check in at the marble-and-walnut desk under the moon sign — any time, day or night. The stairs up from the street arrive on the left, and the corridor to the rooms starts on the right." },
  { id: "corridor", name: "The corridor", pos: V(0, 1.6, -.6), look: V(0, 1.4, -30), photo: "corridor-long",
    text: "Polished plaster on one side, timber-framed windows to the palms on the other. In the afternoon the sun lays bright stripes across the floor." },
  { id: "door301", name: "Room 301", pos: V(.3, 1.6, -4.6), look: V(-1.2, 1.25, -4.3), hub: V(0, 1.6, -4.6), photo: "door-301", book: true,
    text: "Every room opens off the corridor through a solid timber door, with a curtained window beside it." },
  { id: "room", name: "Inside Room 301", pos: V(-1.5, 1.6, -4.95), look: V(-5.5, .8, -3.55), hub: V(0, 1.6, -4.6), via: [V(-.95, 1.6, -4.6)], photo: "room-bed", book: true,
    text: "A low walnut double bed with crisp white linen, warm wall lights over the headboard and quiet air conditioning." },
  { id: "desk", name: "Vanity and mirror", pos: V(-3.15, 1.6, -3.0), look: V(-2.75, 1.2, -6.2), hub: V(0, 1.6, -4.6), via: [V(-.95, 1.6, -4.6), V(-1.95, 1.6, -4.4)], photo: "room-vanity", book: true,
    text: "A floating walnut vanity with a large mirror, kettle, cups and bottled water. Behind you, a sliding glass door opens to a small louvred balcony." },
  { id: "bath", name: "Private bathroom", pos: V(-4.6, 1.56, -1.75), look: V(-6.3, 1.05, -1.15), hub: V(0, 1.6, -4.6), via: [V(-.95, 1.6, -4.6), V(-2.4, 1.6, -3.55), V(-4.85, 1.6, -2.8), V(-4.85, 1.58, -2.2)], photo: "bath-basin", book: true,
    text: "A rain shower with hand spray, a wall-hung basin on a teal mosaic wall and a mirror cabinet with its own light." },
  { id: "halfway", name: "Halfway down", pos: V(0, 1.6, -21), look: V(0, 1.4, -40), photo: "corridor-dusk",
    text: "Five rooms line one side of the corridor. Cameras watch the corridor, and soft floor-level lights guide you at night." },
  { id: "lounge", name: "Dining lounge", pos: V(.15, 1.6, -41.2), look: V(-2.7, 1.0, -45.5), hub: V(0, 1.6, -39.6), photo: "lounge",
    text: "A bright lounge with a terracotta wall at the end of the corridor. Bring food in from outside, or order breakfast and lunch from our kitchen at the back." },
  { id: "window", name: "By the windows", pos: V(3.45, 1.6, -41.5), look: V(-3, 1.1, -46.6), hub: V(0, 1.6, -39.6), via: [V(1.1, 1.6, -40.9)], photo: "lounge-low",
    text: "Floor-to-ceiling glass, a steel staircase and the afternoon sun. Pick a table and settle in." }
];
const INFO = [
  { name: "Kitchen", at: V(-3.85, 1.35, -47), text: "Breakfast and lunch are cooked here. Order at the front desk or on WhatsApp — ideally the night before." },
  { name: "Stairs to the street", at: V(-5.5, 1.05, 4.8), text: "The guesthouse is on the third floor, reached by these stairs only — there is no lift." }
];
STOPS.forEach(s => { s.hub = s.hub || s.pos.clone(); s.via = s.via || []; });
const rings = [];
function makeRings() {
  const g = new THREE.RingGeometry(.2, .27, 40);
  for (const s of STOPS) { const r = new THREE.Mesh(g, M.ring); r.rotation.x = -Math.PI / 2; r.position.set(s.pos.x, .012, s.pos.z); r.userData.stop = s; scene.add(r); rings.push(r); }
}

/* ================= camera state & movement ================= */
const cam = { pos: V(0, 1.6, 0), yaw: 0, pitch: 0 };
let cur = 0, mode = "loading", move = null, nightK = 0, nightTarget = 0;
const lookAngles = (from, to) => { const d = new THREE.Vector3().subVectors(to, from); return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(THREE.MathUtils.clamp(d.y / d.length(), -1, 1)) }; };

function route(a, b) {
  let k = 0; while (k < a.via.length && k < b.via.length && a.via[k].distanceTo(b.via[k]) < .05 && a.hub.distanceTo(b.hub) < .05) k++;
  const pts = k ? [a.pos, ...a.via.slice(k).reverse(), a.via[k - 1], ...b.via.slice(k), b.pos]
                : [a.pos, ...[...a.via].reverse(), a.hub, b.hub, ...b.via, b.pos];
  const out = [];
  for (const p of pts) if (!out.length || out[out.length - 1].distanceTo(p) > .05) out.push(p.clone());
  return out;
}
function goTo(i, opts = {}) {
  if (move && !opts.force) return;
  const to = STOPS[i], from = STOPS[cur];
  const end = lookAngles(to.pos, to.look);
  if (mode === "plan") { flyFromPlan(i); return; }
  if (i === cur && !opts.force) { turn(end.yaw, end.pitch); return; }
  const pts = route(from, to); pts[0] = cam.pos.clone();
  if (pts.length === 1) pts.push(to.pos.clone());
  const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, "centripetal", .4) : new THREE.LineCurve3(pts[0], pts[1]);
  const len = curve.getLength();
  move = { kind: "walk", curve, len, t0: performance.now(), dur: REDUCE ? 1 : Math.min(5.2, 1.3 + len * .1) * 1000, y0: cam.yaw, p0: cam.pitch, y1: end.yaw, p1: end.pitch, to: i };
  setStop(i);
}
function turn(yaw, pitch, dur = 700) { move = { kind: "turn", t0: performance.now(), dur, y0: cam.yaw, p0: cam.pitch, y1: yaw, p1: pitch }; }
const planPose = () => {
  const target = V(-1.2, 0, -19.5), land = innerWidth > innerHeight;
  const yaw = land ? Math.PI / 2 : 0, pitch = land ? -1.0 : -1.22, vf = THREE.MathUtils.degToRad(baseFov()) / 2;
  const along = 58, across = 14, a = camera.aspect;
  const needV = (land ? across : along) * Math.sin(-pitch) / 2 / Math.tan(vf) + 6, needH = (land ? along : across) / 2 / (Math.tan(vf) * a) + 4;
  const dist = Math.max(needV, needH) * (land ? .86 : .98);
  const dir = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  return { pos: target.clone().addScaledVector(dir, -dist), yaw: yaw + planSpin, pitch, target, dist };
};
let planSpin = 0;
function planCamPos() { const p = planPose(); const yaw = p.yaw, dir = V(-Math.sin(yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(yaw) * Math.cos(p.pitch));
  const down = V(Math.sin(yaw), 0, Math.cos(yaw)), t = p.target.clone().addScaledVector(down, p.dist * (innerWidth > innerHeight ? .06 : .16));
  return { pos: t.addScaledVector(dir, -p.dist), yaw, pitch: p.pitch }; }
function toPlan() {
  if (move) return;
  const p = planCamPos(); setPlanVisible(true);
  move = { kind: "fly", a: cam.pos.clone(), b: p.pos, t0: performance.now(), dur: REDUCE ? 1 : 1900, y0: cam.yaw, p0: cam.pitch, y1: p.yaw, p1: p.pitch, done: () => { mode = "plan"; } };
  mode = "moving-plan"; cardWasMin = $("#card").classList.contains("min"); foldCard(true); $("#tPlan").setAttribute("aria-pressed", "true"); $("#tPlan").setAttribute("aria-label", "Back to walking");
}
function flyFromPlan(i) {
  const to = STOPS[i], end = lookAngles(to.pos, to.look);
  move = { kind: "fly", a: cam.pos.clone(), b: to.pos.clone(), t0: performance.now(), dur: REDUCE ? 1 : 2300, y0: cam.yaw, p0: cam.pitch, y1: end.yaw, p1: end.pitch, done: () => { setPlanVisible(false); mode = "walk"; } };
  mode = "moving-walk"; setStop(i); if (cardWasMin === false) foldCard(false); cardWasMin = null;
  $("#tPlan").setAttribute("aria-pressed", "false"); $("#tPlan").setAttribute("aria-label", "Show the floor plan");
}
function setPlanVisible(on) {
  ceilings.visible = !on; backs.forEach(b => b.visible = !on); fx.visible = !on; rings.forEach(r => r.visible = !on);
  scene.background.set(on ? 0x2a1f19 : 0x15100d);
}
function updateMove(now) {
  if (!move) return 0;
  const t = Math.min(1, Math.max(0, (now - move.t0) / move.dur)), e = ease(t);
  let speed = 0;
  if (move.kind === "walk") {
    const p = move.curve.getPointAt(e); cam.pos.copy(p);
    const ahead = move.curve.getPointAt(Math.min(1, e + .04)), flat = V(ahead.x, p.y - .05, ahead.z);
    if (flat.distanceTo(p) > .08) move.tang = lookAngles(p, flat);
    const tang = move.tang || { yaw: move.y1, pitch: move.p1 };
    const k1 = sstep(0, .18, t), k2 = sstep(.62, 1, t);
    const yaw = move.y0 + angDiff(move.y0, tang.yaw) * k1, pitch = move.p0 + (tang.pitch - move.p0) * k1;
    cam.yaw = yaw + angDiff(yaw, move.y1) * k2; cam.pitch = pitch + (move.p1 - pitch) * k2;
    speed = Math.sin(Math.PI * t);
  } else if (move.kind === "turn") {
    cam.yaw = move.y0 + angDiff(move.y0, move.y1) * e; cam.pitch = move.p0 + (move.p1 - move.p0) * e;
  } else if (move.kind === "fly") {
    cam.pos.lerpVectors(move.a, move.b, e);
    cam.yaw = move.y0 + angDiff(move.y0, move.y1) * e; cam.pitch = move.p0 + (move.p1 - move.p0) * e;
  }
  if (t >= 1) {
    const m = move; move = null;
    if (m.done) m.done();
    if (m.kind === "walk" || (m.kind === "fly" && mode === "walk")) arrived();
  }
  return move && move.kind === "walk" ? speed : 0;
}

/* ================= UI ================= */
const stripEl = $("#strip");
stripEl.innerHTML = STOPS.map((s, i) => `<button class="chip" data-i="${i}"><img src="img/${s.photo}-s.webp" alt="" loading="lazy">${s.name}</button>`).join("");
stripEl.addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) { stopAuto(); goTo(+b.dataset.i); } });
let roomPrice = "";
fetch("content.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(c => {
  if (c) { try { const d = c.design || {};
      if (!d.showSwitch) localStorage.removeItem("ls-palette");
      if (!localStorage.getItem("ls-palette")) document.documentElement.dataset.palette = d.palette === "walnut" ? "walnut" : "brand"; } catch {}
    const P = c.prices; roomPrice = ` From ${P.currency}${P.room}` + (P.showLkr && P.lkrRate ? ` (about Rs ${(Math.round(P.room * P.lkrRate / 100) * 100).toLocaleString("en-US")})` : "") + " for 24 hours."; setStop(cur, true); }
}).catch(() => {});
function setStop(i, quiet) {
  cur = i; const s = STOPS[i];
  $("#step").textContent = `Stop ${i + 1} of ${STOPS.length}`;
  $("#sName").textContent = s.name;
  $("#sText").textContent = s.text + (s.id === "room" ? roomPrice : "");
  $("#bBook").textContent = s.book ? "Book this room" : "Book a stay";
  $("#prev").disabled = false;
  $("#next").firstChild.textContent = i === STOPS.length - 1 ? "Back to start" : "Next stop";
  stripEl.querySelectorAll(".chip").forEach((c, k) => c.setAttribute("aria-current", k === i));
  const chip = stripEl.children[i]; chip && chip.scrollIntoView({ inline: "center", block: "nearest", behavior: quiet ? "auto" : "smooth" });
  try { history.replaceState(null, "", "#" + s.id); } catch {}
}
function arrived() { if (auto) autoNext = performance.now() + 5200; }
$("#next").onclick = () => { stopAuto(); goTo((cur + 1) % STOPS.length); };
$("#prev").onclick = () => { stopAuto(); goTo((cur - 1 + STOPS.length) % STOPS.length); };
$("#lookL").onclick = () => { stopAuto(); if (mode === "plan") { planSpin += Math.PI / 4; const p = planCamPos(); move = { kind: "fly", a: cam.pos.clone(), b: p.pos, t0: performance.now(), dur: 700, y0: cam.yaw, p0: cam.pitch, y1: p.yaw, p1: p.pitch }; } else if (!move) turn(cam.yaw + Math.PI / 4, cam.pitch * .5); };
$("#lookR").onclick = () => { stopAuto(); if (mode === "plan") { planSpin -= Math.PI / 4; const p = planCamPos(); move = { kind: "fly", a: cam.pos.clone(), b: p.pos, t0: performance.now(), dur: 700, y0: cam.yaw, p0: cam.pitch, y1: p.yaw, p1: p.pitch }; } else if (!move) turn(cam.yaw - Math.PI / 4, cam.pitch * .5); };
$("#tPlan").onclick = () => { stopAuto(); if (mode === "walk") toPlan(); else if (mode === "plan") flyFromPlan(cur); };
$("#tNight").onclick = () => {
  nightTarget = nightTarget ? 0 : 1;
  const b = $("#tNight"); b.setAttribute("aria-pressed", String(!!nightTarget));
  b.setAttribute("aria-label", nightTarget ? "Switch to afternoon light" : "Switch to evening light");
  b.innerHTML = nightTarget ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>';
};
if (!document.fullscreenEnabled) $("#tFull").hidden = true;
$("#tFull").onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } catch {} };
let cardWasMin = null;
function foldCard(min) { $("#card").classList.toggle("min", min); $("#fold").setAttribute("aria-expanded", String(!min)); }
$("#fold").onclick = () => foldCard(!$("#card").classList.contains("min"));
if (innerWidth < 640 || innerHeight < 560) foldCard(true);
const openPhoto = (src, cap) => { $("#photoImg").src = src; $("#photoImg").alt = cap; $("#photoCap").textContent = cap; $("#photo").hidden = false; $("#photoX").focus(); };
$("#bPhoto").onclick = () => { const s = STOPS[cur]; openPhoto(`img/${s.photo}.webp`, `${s.name} — the real photo`); };
$("#photoX").onclick = () => { $("#photo").hidden = true; };
$("#photo").addEventListener("click", e => { if (e.target.id === "photo") $("#photo").hidden = true; });
addEventListener("keydown", e => {
  if (e.key === "Escape") $("#photo").hidden = true;
  if (!$("#photo").hidden || mode === "loading") return;
  if (e.key === "ArrowRight") $("#next").click(); if (e.key === "ArrowLeft") $("#prev").click();
});
// guided tour
let auto = false, autoNext = 0;
const playBtn = $("#play");
const setPlay = on => { auto = on; playBtn.setAttribute("aria-pressed", String(on)); playBtn.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'; playBtn.setAttribute("aria-label", on ? "Pause the guided tour" : "Play the guided tour"); };
playBtn.onclick = () => { if (auto) setPlay(false); else { setPlay(true); if (mode === "plan") flyFromPlan(cur); else goTo((cur + 1) % STOPS.length); } };
function stopAuto() { if (auto) setPlay(false); }

/* hotspot labels */
const labelsEl = $("#labels");
const labels = [...STOPS.map((s, i) => ({ kind: "stop", i, at: V(s.pos.x, 1.0, s.pos.z), name: s.name })), ...INFO.map(n => ({ kind: "info", at: n.at, name: n.name, text: n.text }))];
labelsEl.innerHTML = labels.map((l, k) => `<button class="hs ${l.kind === "info" ? "info" : ""}" data-k="${k}" hidden><span>${l.name}</span><i></i></button>`).join("");
const labelEls = [...labelsEl.children];
labelsEl.addEventListener("click", e => {
  const b = e.target.closest(".hs"); if (!b) return; stopAuto();
  const l = labels[+b.dataset.k];
  if (l.kind === "stop") goTo(l.i); else hint(`<b>${l.name}.</b> ${l.text}`, 6500);
});
const ray = new THREE.Raycaster(), tmpV = new THREE.Vector3();
let lastOcc = 0; const occluded = new Map();
function updateLabels(now) {
  const plan = mode === "plan" || mode === "moving-plan";
  const showAny = (mode === "walk" && !move) || mode === "plan";
  const doOcc = now - lastOcc > 160; if (doOcc) lastOcc = now;
  const placed = [];
  labels.forEach((l, k) => {
    const el = labelEls[k];
    let vis = showAny && !(l.kind === "stop" && l.i === cur && !plan);
    if (plan && l.kind === "info") vis = false;
    const d = cam.pos.distanceTo(l.at);
    if (vis && !plan && d > 24) vis = false;
    if (vis) { tmpV.copy(l.at).project(camera); if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.1 || Math.abs(tmpV.y) > 1.1) vis = false; }
    if (vis && !plan && doOcc) {
      const dir = new THREE.Vector3().subVectors(l.at, camera.position); const dist = dir.length(); dir.normalize();
      ray.set(camera.position, dir); ray.far = dist - .25;
      occluded.set(k, ray.intersectObjects(blockers, false).length > 0);
    }
    if (vis && !plan && occluded.get(k)) vis = false;
    if (vis) {
      const sx = (tmpV.x * .5 + .5) * innerWidth, sy = (-tmpV.y * .5 + .5) * innerHeight, w = l.name.length * 7.5 + 34;
      if (placed.some(q => Math.abs(q.x - sx) < (q.w + w) / 2 && Math.abs(q.y - sy) < 40)) vis = false; else placed.push({ x: sx, y: sy, w });
    }
    el.hidden = !vis;
    if (vis) {
      el.style.transform = `translate(${(tmpV.x * .5 + .5) * innerWidth}px,${(-tmpV.y * .5 + .5) * innerHeight}px) translate(-50%,-100%)`;
      el.classList.toggle("far", !plan && d > 9); el.classList.toggle("big", plan);
    }
  });
}
let hintT;
function hint(html, ms = 5000) { const h = $("#hint"); h.innerHTML = html; h.hidden = false; h.classList.remove("out"); clearTimeout(hintT); hintT = setTimeout(() => { h.classList.add("out"); setTimeout(() => h.hidden = true, 600); }, ms); }

/* pointer: drag to look, tap a glowing ring to walk */
const el = renderer.domElement; let pd = null;
el.addEventListener("pointerdown", e => { pd = { x: e.clientX, y: e.clientY, drag: false, id: e.pointerId }; stopAuto(); });
el.addEventListener("pointermove", e => {
  if (!pd || e.pointerId !== pd.id) return;
  const dx = e.clientX - pd.x, dy = e.clientY - pd.y;
  if (!pd.drag && Math.hypot(dx, dy) > 6) { pd.drag = true; el.setPointerCapture(e.pointerId); }
  if (!pd.drag || move) return;
  pd.x = e.clientX; pd.y = e.clientY;
  if (mode === "walk") { cam.yaw += dx * .0045; cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * .0035, -.75, .6); }
  else if (mode === "plan") { planSpin += dx * .005; const p = planCamPos(); cam.pos.copy(p.pos); cam.yaw = p.yaw; }
});
el.addEventListener("pointerup", e => {
  if (!pd) return; const wasDrag = pd.drag; pd = null; if (wasDrag || move) return;
  const r = el.getBoundingClientRect(); const ndc = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera); ray.far = 60;
  if (mode === "walk") { const hit = ray.intersectObjects(rings, false)[0]; if (hit) goTo(STOPS.indexOf(hit.object.userData.stop)); }
});
el.addEventListener("pointercancel", () => pd = null);

/* ================= day / evening ================= */
function applyLight(k) {    // k: 0 afternoon … 1 evening
  sun.intensity = 4.6 * (1 - k); hemi.intensity = .55 * (1 - k) + .1;
  hemi.color.setRGB(1 - k * .35, .96 - k * .3, .91 - k * .1);
  for (const p of points) p.l.intensity = p.day + (p.night - p.day) * k;
  M.emit.color.setRGB(1, .9, .76).multiplyScalar(4 + 4 * k);
  backMat.uniforms.uDay.value = 1 - k;
  shaftMat.uniforms.uI.value = 1 - k;
  dustMat.uniforms.uAmt.value = .4 * (1 - k) + .08;
  renderer.toneMappingExposure = 1 + k * .25;
  if (finalPass) finalPass.uniforms.uNight.value = k;
  if (bloom) bloom.strength = .42 + k * .25;
  M.louvre.color.setScalar(1.2 - k * .9);
}

/* ================= loop ================= */
let last = performance.now(), frames = 0, slowFrames = 0, checked = false, envDirty = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (nightK !== nightTarget) {
    nightK += Math.sign(nightTarget - nightK) * dt / 1.6; nightK = Math.min(1, Math.max(0, nightK));
    applyLight(nightK); if (nightK === nightTarget) envDirty = true;
  }
  if (envDirty) { captureEnv(); envDirty = false; }
  const speed = updateMove(now);
  if (auto && !move && mode === "walk" && autoNext && now > autoNext) { autoNext = 0; goTo((cur + 1) % STOPS.length); }
  // gentle life: breathing sway when still, a soft step bob while walking
  const tt = now / 1000;
  camera.position.copy(cam.pos);
  if (mode === "walk" || mode === "moving-walk") {
    camera.position.y += Math.sin(tt * 7.2) * .022 * speed;
    const still = move ? 0 : 1;
    camera.rotation.set(cam.pitch + Math.sin(tt * .55) * .004 * still, cam.yaw + Math.sin(tt * .37) * .006 * still, 0);
    if (auto && !move) cam.yaw += dt * .05;
  } else camera.rotation.set(cam.pitch, cam.yaw, 0);
  const fov = baseFov() + speed * 4;
  if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const pulse = 1 + Math.sin(tt * 3) * .12; rings.forEach(r => r.scale.setScalar(pulse));
  shaftMat.uniforms.uTime.value = tt; dustMat.uniforms.uTime.value = tt; finalPass.uniforms.uTime.value = tt;
  composer.render();
  updateLabels(now);
  // drop quality once if the device struggles
  if (!checked && mode !== "loading") { frames++; if (dt > .045) slowFrames++; if (frames > 120) { checked = true; if (slowFrames > 60) degrade(); } }
}
function degrade() {
  PR = 1; renderer.setPixelRatio(1); composer.setPixelRatio(1); bloom.enabled = false; dustMat.uniforms.uPR.value = 1;
  mirrors.forEach(m => { m.getRenderTarget().setSize(256, 192); });
  resize();
}
function resize() {
  camera.aspect = innerWidth / innerHeight; camera.fov = baseFov(); camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  if (mode === "plan" && !move) { const p = planCamPos(); cam.pos.copy(p.pos); cam.yaw = p.yaw; cam.pitch = p.pitch; }
}
addEventListener("resize", resize);

/* ================= start ================= */
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Missing " + src)); i.src = src; });
(async () => {
  try {
    const names = { door: "door", plaster: "plaster", wood: "wood", woodLogo: "wood-logo", terra: "terra" };
    const img = {}; let done = 0; const keys = Object.keys(names);
    await Promise.all(keys.map(async k => { img[k] = await loadImg(`tour/tex/${names[k]}.webp`); progress(.08 + .4 * (++done / keys.length), "Loading the materials…"); }));
    try { await Promise.race([document.fonts.load("700 62px Jost"), new Promise(r => setTimeout(r, 1500))]); } catch {}
    progress(.52, "Building the floor…"); await new Promise(r => setTimeout(r, 30));
    build(img); makeRings(); setupPost(); applyLight(0);
    const start = Math.max(0, STOPS.findIndex(s => "#" + s.id === START_HASH));
    cur = start; const p = planCamPos(); cam.pos.copy(p.pos); cam.yaw = p.yaw; cam.pitch = p.pitch; setPlanVisible(true);
    progress(.7, "Lighting the rooms…"); await new Promise(r => setTimeout(r, 30));
    camera.position.copy(cam.pos); camera.rotation.set(cam.pitch, cam.yaw, 0);
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
    setPlanVisible(false); captureEnv(); setPlanVisible(true);
    progress(1, "Ready"); setStop(cur, true);
    mode = "plan"; requestAnimationFrame(frame);
    const enter = $("#enter"); enter.disabled = false; enter.focus();
    enter.onclick = () => {
      $("#loader").classList.add("out"); setTimeout(() => $("#loader").hidden = true, 900);
      flyFromPlan(cur);
      setTimeout(() => hint("Tap a glowing spot or <b>Next stop</b> to walk. Drag, or use the side arrows, to look around."), 2600);
    };
  } catch (err) {
    console.error(err);
    progress(1, "Sorry — the 3D tour could not start on this device. " + (err.message || ""));
  }
})();
