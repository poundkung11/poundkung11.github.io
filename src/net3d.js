/* ฉาก 3D ของเว็บ
   1) ไดโอรามาระบบเครือข่ายในส่วนหัว — คลิกอุปกรณ์แล้วแผนผังกับโปรเจกต์เลือกตาม
   2) โมเดล 3D บนการ์ดโปรเจกต์
   แก้ไฟล์นี้แล้วต้อง build ใหม่ (คำสั่งอยู่ใน ../README.md) */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const root = document.documentElement;
const params = new URLSearchParams(location.search);
const reduceMotion = params.has("still") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;

const C = {
  white: 0xffffff, soft: 0xe6ecfa, steel: 0xbfc9dc, slate: 0x394766, ink: 0x1b2440,
  blue: 0x2f6bf0, sky: 0x57b6ff, violet: 0x8b5cf6, teal: 0x12a594, green: 0x2f9e5e,
  lime: 0x34d27b, orange: 0xf59e0b, gold: 0xf2c14e, coral: 0xff7a59, red: 0xe5484d,
  skin: 0xf1c7a3, hair: 0x2b2118, soil: 0x7a4b2b, cable: 0xa9b6d6, cloud: 0xdce8ff
};
const FADE = new THREE.Color(0xdde3f2);

/* ---------- ชิ้นส่วนพื้นฐาน ---------- */
const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.52, metalness: 0.08, ...extra });
const glow = (color, strength = 0.9) => std(color, { emissive: color, emissiveIntensity: strength });

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
}
function group(...children) {
  const g = new THREE.Group();
  if (children.length) g.add(...children);
  return g;
}
const rounded = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.05, h / 2.05, d / 2.05));
const box = (w, h, d, color, x, y, z, r = 0.07) => mesh(rounded(w, h, d, r), std(color), x, y, z);
const cyl = (top, bottom, h, color, x, y, z, sides = 32) => mesh(new THREE.CylinderGeometry(top, bottom, h, sides), std(color), x, y, z);
const ball = (r, color, x, y, z) => mesh(new THREE.SphereGeometry(r, 24, 18), std(color), x, y, z);
const led = (color, x, y, z, r = 0.055) => mesh(new THREE.SphereGeometry(r, 10, 8), glow(color), x, y, z);
const torus = (radius, tube, color, x, y, z, arc = Math.PI * 2) => mesh(new THREE.TorusGeometry(radius, tube, 10, 64, arc), std(color), x, y, z);

function waves(color, x, y, z) {
  const g = group();
  [0.34, 0.6].forEach((r) => {
    const arc = torus(r, 0.04, color, 0, 0, 0, Math.PI / 2);
    arc.rotation.z = Math.PI / 4;
    g.add(arc);
  });
  g.position.set(x, y, z);
  return g;
}
const pulse = (g, t) => g.children.forEach((arc, i) => arc.scale.setScalar(1 + Math.max(0, Math.sin(t * 3 - i * 1.3)) * 0.18));
const standoffs = (g, x, z, h) => [[-x, -z], [x, -z], [-x, z], [x, z]].forEach(([px, pz]) => g.add(cyl(0.07, 0.07, h, C.steel, px, h / 2, pz, 12)));

function addLights(scene) {
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(-6, 12, 8);
  const fill = new THREE.DirectionalLight(0xbba4ff, 0.8);
  fill.position.set(9, 4, -3);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb6c3e8, 1.65), sun, fill);
}

// เงานุ่มใต้วัตถุ (วาดเป็นภาพไล่สี ไม่ต้องคำนวณเงาจริง)
let shadowMaterial;
function shadow(w, d) {
  if (!shadowMaterial) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const g = canvas.getContext("2d");
    const fade = g.createRadialGradient(64, 64, 6, 64, 64, 63);
    fade.addColorStop(0, "rgba(30,45,95,.34)");
    fade.addColorStop(1, "rgba(30,45,95,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 128, 128);
    shadowMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false });
  }
  const plane = mesh(new THREE.PlaneGeometry(w, d), shadowMaterial, 0, 0.015, 0);
  plane.rotation.x = -Math.PI / 2;
  return plane;
}

function picture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
}

/* ---------- อุปกรณ์ ---------- */
function ipCamera() {
  const head = group(box(1.36, 0.64, 0.7, C.white, 0, 0, 0, 0.18), box(1.0, 0.1, 0.82, C.blue, 0.08, 0.38, 0));
  const lens = cyl(0.25, 0.25, 0.32, C.ink, 0.76, 0, 0);
  lens.rotation.z = Math.PI / 2;
  head.add(lens, ball(0.14, C.sky, 0.9, 0, 0), led(C.red, 0.42, -0.14, 0.37));
  head.position.y = 1.46;
  head.rotation.y = -1.15;
  const g = group(cyl(0.55, 0.64, 0.18, C.soft, 0, 0.09, 0), cyl(0.12, 0.12, 1.08, C.slate, 0, 0.66, 0), head);
  g.userData = { height: 1.95, tick: (t) => { head.rotation.y = -1.15 + Math.sin(t * 0.7) * 0.45; } };
  return g;
}

function espBoard() {
  const g = group(box(1.95, 0.15, 1.28, C.teal, 0, 0.44, 0), box(0.74, 0.17, 0.68, C.ink, -0.26, 0.59, 0), box(0.58, 0.09, 0.52, C.steel, -0.26, 0.71, 0));
  for (let i = 0; i < 8; i++) {
    const x = -0.8 + i * 0.23;
    g.add(box(0.09, 0.2, 0.09, C.gold, x, 0.6, 0.53, 0.02), box(0.09, 0.2, 0.09, C.gold, x, 0.6, -0.53, 0.02));
  }
  for (let i = 0; i < 3; i++) g.add(box(0.06, 0.05, 0.6, C.gold, -0.9 + i * 0.1, 0.54, 0, 0.01));
  const lamp = led(C.lime, 0.84, 0.56, 0.26, 0.075);
  g.add(box(0.44, 0.26, 0.4, C.blue, 0.48, 0.65, 0), ball(0.11, C.white, 0.48, 0.83, 0), lamp);
  standoffs(g, 0.8, 0.46, 0.38);
  g.userData = { height: 1.15, tick: (t) => { lamp.material.emissiveIntensity = Math.sin(t * 5) > 0 ? 1.3 : 0.15; } };
  return g;
}

function piBoard() {
  const g = group(
    box(2.05, 0.15, 1.4, C.green, 0, 0.38, 0), box(0.52, 0.15, 0.52, C.ink, -0.18, 0.52, 0.08),
    box(0.48, 0.38, 0.34, C.steel, 0.82, 0.64, 0.4), box(0.48, 0.38, 0.34, C.steel, 0.82, 0.64, 0), box(0.48, 0.42, 0.4, C.soft, 0.82, 0.66, -0.44)
  );
  for (let i = 0; i < 10; i++) {
    const x = -0.86 + i * 0.14;
    g.add(box(0.07, 0.24, 0.07, C.gold, x, 0.57, -0.57, 0.02), box(0.07, 0.24, 0.07, C.gold, x, 0.57, -0.43, 0.02));
  }
  const lamp = led(C.lime, 0.2, 0.5, 0.54);
  g.add(ball(0.1, C.red, -0.68, 0.52, 0.34), ball(0.1, C.red, -0.52, 0.52, 0.44), ball(0.1, C.red, -0.53, 0.52, 0.27), box(0.22, 0.05, 0.12, C.lime, -0.62, 0.48, 0.1), lamp);
  standoffs(g, 0.86, 0.52, 0.32);
  g.userData = { height: 1.15, tick: (t) => { lamp.material.emissiveIntensity = Math.sin(t * 7) > 0.3 ? 1.3 : 0.2; } };
  return g;
}

function smartHome() {
  const roof = mesh(new THREE.ConeGeometry(1.24, 0.76, 4), std(C.coral, { flatShading: true }), 0, 1.42, 0);
  roof.rotation.y = Math.PI / 4;
  const pane = mesh(rounded(0.36, 0.34, 0.08, 0.02), glow(C.orange, 0.8), 0.36, 0.62, 0.66);
  const signal = waves(C.blue, 0, 1.95, 0);
  const g = group(box(1.55, 1.02, 1.32, C.white, 0, 0.53, 0), roof, box(0.36, 0.6, 0.08, C.blue, -0.3, 0.33, 0.66), pane, signal);
  g.userData = { height: 2.45, tick: (t) => { pulse(signal, t); pane.material.emissiveIntensity = 0.55 + Math.sin(t * 1.7) * 0.4; } };
  return g;
}

function netSwitch() {
  const g = group(box(2.65, 0.62, 1.4, C.slate, 0, 0.4, 0, 0.12), box(2.35, 0.06, 0.26, C.blue, 0, 0.73, 0.1));
  const lamps = [];
  for (let i = 0; i < 8; i++) {
    const x = -1.03 + i * 0.295;
    const lamp = led(C.lime, x, 0.55, 0.72, 0.045);
    lamps.push(lamp);
    g.add(box(0.21, 0.2, 0.07, C.ink, x, 0.31, 0.7, 0.02), lamp);
  }
  standoffs(g, 1.1, 0.5, 0.1);
  g.userData = { height: 1.05, tick: (t) => lamps.forEach((lamp, i) => { lamp.material.emissiveIntensity = Math.sin(t * (3 + i * 1.1) + i * 2) > -0.2 ? 1.2 : 0.1; }) };
  return g;
}

function router() {
  const signal = waves(C.blue, 0, 1.95, -0.3);
  const g = group(box(2.15, 0.48, 1.4, C.white, 0, 0.34, 0, 0.2), box(1.55, 0.07, 0.82, C.blue, 0, 0.6, 0.1), signal);
  [-0.82, 0, 0.82].forEach((x) => {
    const antenna = group(cyl(0.055, 0.075, 0.98, C.slate, 0, 0.49, 0, 12), ball(0.11, C.blue, 0, 1.0, 0));
    antenna.position.set(x, 0.52, -0.5);
    antenna.rotation.z = -x * 0.24;
    g.add(antenna);
  });
  const lamps = [-0.5, -0.25, 0, 0.25].map((x) => led(C.lime, x, 0.36, 0.71, 0.05));
  g.add(...lamps);
  g.userData = { height: 2.55, tick: (t) => { pulse(signal, t); lamps.forEach((lamp, i) => { lamp.material.emissiveIntensity = Math.sin(t * 6 + i * 1.8) > 0 ? 1.2 : 0.2; }); } };
  return g;
}

function cloud() {
  const puffs = [[0, 0.14, 0, 0.74], [-0.8, -0.08, 0, 0.52], [0.82, -0.05, 0.02, 0.57], [0.36, 0.44, 0.1, 0.5], [-0.36, 0.36, -0.08, 0.45]];
  const body = group(...puffs.map(([x, y, z, r]) => ball(r, C.cloud, x, y, z)), box(1.8, 0.46, 0.86, C.cloud, 0, -0.28, 0, 0.22));
  body.position.y = 2.2;
  const g = group(body);
  g.userData = { height: 3.2, tick: (t) => { body.position.y = 2.2 + Math.sin(t * 1.1) * 0.14; } };
  return g;
}

function aiCore() {
  const core = mesh(new THREE.IcosahedronGeometry(0.62, 0), std(C.violet, { flatShading: true, emissive: C.violet, emissiveIntensity: 0.2 }), 0, 1.22, 0);
  const ring = torus(0.95, 0.045, C.violet, 0, 1.22, 0);
  ring.rotation.x = Math.PI / 2.4;
  const bits = group();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    bits.add(box(0.18, 0.18, 0.18, C.sky, Math.cos(a) * 1.02, 0, Math.sin(a) * 1.02, 0.04));
  }
  bits.position.y = 1.22;
  const g = group(cyl(0.74, 0.88, 0.28, C.soft, 0, 0.14, 0), cyl(0.4, 0.52, 0.22, C.violet, 0, 0.38, 0), core, ring, bits);
  g.userData = { height: 2.1, tick: (t) => { core.rotation.set(t * 0.5, t * 0.7, 0); ring.rotation.y = Math.sin(t * 0.8) * 0.5; bits.rotation.y = -t * 0.9; } };
  return g;
}

function broker() {
  const orbit = group();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const arm = cyl(0.03, 0.03, 0.98, C.steel, Math.cos(a) * 0.49, 0, Math.sin(a) * 0.49, 8);
    arm.rotation.set(0, -a, Math.PI / 2);
    orbit.add(arm, ball(0.22, i ? C.blue : C.teal, Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0));
  }
  orbit.position.y = 1.12;
  const g = group(cyl(0.74, 0.88, 0.28, C.soft, 0, 0.14, 0), cyl(0.1, 0.1, 0.6, C.steel, 0, 0.5, 0), ball(0.48, C.orange, 0, 1.12, 0), orbit);
  g.userData = { height: 1.9, tick: (t) => { orbit.rotation.y = t * 0.9; } };
  return g;
}

function serverRack() {
  const g = group(box(1.95, 0.12, 1.5, C.soft, 0, 0.06, 0));
  const lamps = [];
  [0.36, 0.88, 1.4].forEach((y) => {
    g.add(box(1.75, 0.46, 1.3, C.slate, 0, y, 0, 0.09), box(1.05, 0.07, 0.05, C.ink, -0.22, y, 0.66, 0.01));
    [0.48, 0.67].forEach((x, i) => {
      const lamp = led(i ? C.sky : C.lime, x, y, 0.67, 0.06);
      lamps.push(lamp);
      g.add(lamp);
    });
  });
  g.userData = { height: 1.8, tick: (t) => lamps.forEach((lamp, i) => { lamp.material.emissiveIntensity = Math.sin(t * (4 + i) + i * 3) > -0.1 ? 1.2 : 0.15; }) };
  return g;
}

function database() {
  const g = group();
  const discs = [0.3, 0.8, 1.3].map((y) => group(cyl(0.8, 0.8, 0.4, C.blue, 0, y, 0), cyl(0.82, 0.82, 0.07, C.white, 0, y + 0.23, 0)));
  g.add(...discs);
  g.userData = { height: 1.75, tick: (t) => discs.forEach((disc, i) => { disc.position.y = Math.max(0, Math.sin(t * 1.6 - i * 0.7)) * 0.07 * i; }) };
  return g;
}

function dashboard() {
  const face = mesh(new THREE.PlaneGeometry(2.2, 1.34), picture(256, 156, (g) => {
    g.fillStyle = "#f6f9ff";
    g.fillRect(0, 0, 256, 156);
    g.fillStyle = "#2f6bf0";
    g.fillRect(0, 0, 256, 22);
    g.fillStyle = "#fff";
    [11, 22, 33].forEach((x) => { g.beginPath(); g.arc(x, 11, 3.5, 0, Math.PI * 2); g.fill(); });
    [["#2f6bf0", 10, 40], ["#12a594", 92, 54], ["#f59e0b", 174, 30]].forEach(([color, x, w]) => {
      g.fillStyle = "#e5ecfd";
      g.fillRect(x, 31, 72, 38);
      g.fillStyle = color;
      g.fillRect(x + 9, 49, w, 9);
    });
    g.fillStyle = "#fff";
    g.fillRect(10, 77, 236, 69);
    g.strokeStyle = "#8b5cf6";
    g.lineWidth = 5;
    g.lineJoin = "round";
    g.beginPath();
    [[18, 132], [50, 112], [82, 123], [114, 97], [146, 110], [178, 90], [208, 101], [238, 85]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }), 0, 0, 0.082);
  const screen = group(box(2.4, 1.54, 0.15, C.ink, 0, 0, 0, 0.07), face);
  screen.position.y = 1.58;
  screen.rotation.x = -0.12;
  const g = group(box(1.15, 0.1, 0.75, C.steel, 0, 0.05, 0), cyl(0.1, 0.1, 0.8, C.steel, 0, 0.48, -0.08), screen);
  g.userData = { height: 2.45, tick: (t) => { screen.position.y = 1.58 + Math.sin(t * 0.9) * 0.04; } };
  return g;
}

const DEVICES = {
  camera: ipCamera, embedded: espBoard, rpi: piBoard, smarthome: smartHome,
  switch: netSwitch, router, aws: cloud,
  ai: aiCore, server: serverRack, mqtt: broker,
  web: dashboard, db: database
};

/* ---------- ไดโอรามา ---------- */
// ตำแหน่ง [x, z] ของอุปกรณ์ และโซน [ชื่อ, x, z, กว้าง, ลึก, สี]
// az/el = มุมกล้อง, swing = หมุนได้ไกลสุดซ้ายขวา (เรเดียน)
const WIDE = {
  az: -0.56, el: 0.72, swing: 0.85, flow: "x", scale: 1.2,
  at: {
    camera: [-6.9, -5.4], embedded: [-6.9, -1.8], rpi: [-6.9, 1.8], smarthome: [-6.9, 5.4],
    switch: [-2.9, 0.8], router: [0.3, 1.3], aws: [-0.4, -4.4],
    ai: [4.5, -4.8], server: [4.5, 0], mqtt: [4.5, 4.8],
    web: [8.3, -2.9], db: [8.3, 3.1]
  },
  zones: [
    ["Devices", -6.9, 0, 3.4, 14.4, 0xd6e3ff], ["Network", -1.2, 0, 7.2, 14.4, 0xe4ddff],
    ["Backend", 4.5, 0, 3.4, 14.4, 0xd2f1ea], ["Apps & Data", 8.3, 0, 3.4, 14.4, 0xffe9c9]
  ]
};
const NARROW = {
  az: 0, el: 0.95, swing: 0.4, flow: "z", scale: 1.14,
  raise: { embedded: 3.4, smarthome: 1.1 }, // ยกป้ายบางอันให้สูงขึ้น จะได้ไม่ชนกันบนจอแคบ
  at: {
    camera: [-5.1, -8.7], embedded: [-1.7, -8.7], rpi: [1.7, -8.7], smarthome: [5.1, -8.7],
    switch: [-3.6, -2.9], router: [0.5, -2.9], aws: [4.6, -2.9],
    ai: [-4.5, 3.3], server: [0, 2.9], mqtt: [4.9, 2.9],
    web: [-2.8, 8.7], db: [2.8, 8.7]
  },
  zones: [
    ["Devices", 0, -8.7, 13.8, 4.8, 0xd6e3ff], ["Network", 0, -2.9, 13.8, 4.8, 0xe4ddff],
    ["Backend", 0, 2.9, 13.8, 4.8, 0xd2f1ea], ["Apps & Data", 0, 8.7, 13.8, 4.8, 0xffe9c9]
  ]
};

const edgeKey = (a, b) => [a, b].sort().join("-");
const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
const clamp = THREE.MathUtils.clamp;

function element(tag, className, parent, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  parent.appendChild(el);
  return el;
}

function startDiorama() {
  const stage = document.getElementById("stage");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  stage.appendChild(canvas);

  const scene = new THREE.Scene();
  addLights(scene);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 400);
  const floor = group();
  const wiring = group();
  scene.add(floor, wiring);

  const zoneLabels = element("div", "labels", stage);
  const labels = element("div", "labels tags", stage);
  const hint = element("p", "stage-hint", stage, finePointer ? "ลากเพื่อหมุน · คลิกอุปกรณ์เพื่อดูงาน" : "ปัดซ้ายขวาเพื่อหมุน · แตะอุปกรณ์เพื่อดูงาน");
  // กล่องคำอธิบายอยู่ในหน้าตลอด (คลาส idle ซ่อนไว้) โปรแกรมอ่านหน้าจอจะได้ประกาศตอนเลือกอุปกรณ์
  const info = element("div", "stage-info idle", stage.parentElement); // จอแคบจะย้ายลงใต้ฉาก
  const infoText = element("div", "", info);
  infoText.setAttribute("role", "status");
  const infoTitle = element("b", "", infoText);
  const infoDesc = element("p", "", infoText);
  const infoActions = element("p", "stage-actions", info);
  const infoClose = element("button", "btn small", infoActions, "ปิด");
  infoClose.type = "button";
  infoClose.addEventListener("click", () => emit("net:clear"));

  const devices = new Map();
  Object.entries(DEVICES).forEach(([id, build]) => {
    const model = build();
    const holder = group(model);
    holder.userData.id = id;
    const ring = torus(1.55, 0.07, C.blue, 0, 0.06, 0);
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    const blob = shadow(3.6, 2.9);
    scene.add(holder, ring, blob);
    const materials = [];
    holder.traverse((o) => {
      if (!o.material) return;
      o.material.userData.color = o.material.color.clone();
      o.material.userData.emissive = o.material.emissive?.clone();
      materials.push(o.material);
    });
    const node = document.querySelector(`.node[data-node="${id}"]`);
    const label = element("button", "tag3d", labels, node?.querySelector("b")?.textContent || id);
    label.type = "button";
    label.setAttribute("aria-pressed", "false");
    label.addEventListener("click", () => emit("net:select", { id }));
    devices.set(id, { id, model, holder, ring, blob, materials, node, label, lift: 0, dim: 0, targetLift: 0, targetDim: 0 });
  });

  let layout = null;
  let cables = [];
  let zones = [];
  let base = null;
  let state = { selected: null, focus: false, found: 0, used: [], passed: [], lit: [], links: [] };

  function clear(target) {
    target.children.forEach((child) => { child.geometry?.dispose(); child.material?.dispose?.(); });
    target.clear();
  }

  function applyLayout(next) {
    layout = next;
    devices.forEach((d) => {
      const [x, z] = layout.at[d.id];
      d.holder.position.set(x, d.lift, z);
      d.ring.position.set(x, 0.07, z);
      d.blob.position.set(x, 0.015, z);
      [d.holder, d.ring, d.blob].forEach((o) => o.scale.setScalar(layout.scale));
      d.top = d.model.userData.height * layout.scale;
    });

    clear(floor);
    zoneLabels.replaceChildren();
    const bounds = new THREE.Box2();
    zones = layout.zones.map(([name, x, z, w, depth, color]) => {
      floor.add(box(w, 0.5, depth, color, x, -0.25, z, 0.24));
      bounds.expandByPoint(new THREE.Vector2(x - w / 2, z - depth / 2)).expandByPoint(new THREE.Vector2(x + w / 2, z + depth / 2));
      // จอกว้าง: ชื่อโซนอยู่ใต้ขอบหน้า / จอแคบ: อยู่มุมซ้ายล่างของโซน
      const wide = layout.flow === "x";
      const anchor = wide ? new THREE.Vector3(x, 0, z + depth / 2 + 0.2) : new THREE.Vector3(x - w / 2 + 0.2, 0, z + depth / 2 - 0.15);
      return { anchor, ax: wide ? -0.5 : 0, ay: wide ? 0 : -1, label: element("span", "zone3d", zoneLabels, name) };
    });
    const size = bounds.getSize(new THREE.Vector2());
    const middle = bounds.getCenter(new THREE.Vector2());
    base = { x: middle.x, z: middle.y, w: size.x + 1.3, d: size.y + 1.3 };
    floor.add(box(base.w, 0.45, base.d, C.white, base.x, -0.76, base.z, 0.22));

    clear(wiring);
    cables = window.netEdges.map(([a, b], index) => {
      const [ax, az] = layout.at[a];
      const [bx, bz] = layout.at[b];
      const v = (x, y, z) => new THREE.Vector3(x, y, z);
      let curve;
      if (layout.flow === "x") {
        const mid = (ax + bx) / 2;
        curve = Math.abs(ax - bx) < 0.1 ? new THREE.LineCurve3(v(ax, 0.14, az), v(bx, 0.14, bz)) : new THREE.CubicBezierCurve3(v(ax, 0.14, az), v(mid, 0.14, az), v(mid, 0.14, bz), v(bx, 0.14, bz));
      } else {
        const mid = (az + bz) / 2;
        curve = Math.abs(az - bz) < 0.1 ? new THREE.LineCurve3(v(ax, 0.14, az), v(bx, 0.14, bz)) : new THREE.CubicBezierCurve3(v(ax, 0.14, az), v(ax, 0.14, mid), v(bx, 0.14, mid), v(bx, 0.14, bz));
      }
      const wire = mesh(new THREE.TubeGeometry(curve, 48, 0.085, 8, false), std(C.cable));
      const packet = mesh(new THREE.SphereGeometry(0.2, 14, 10), glow(C.blue, 0.55));
      wiring.add(wire, packet);
      return { key: edgeKey(a, b), wire, packet, curve, at: (index * 0.37) % 1, speed: 0.2 + (index % 3) * 0.05, lit: 0, fade: 0, targetLit: 0, targetFade: 0 };
    });
    applyState();
  }

  function applyState() {
    const used = new Set(state.used);
    const passed = new Set(state.passed);
    const lit = new Set(state.lit);
    devices.forEach((d) => {
      const on = d.id === state.selected;
      const inUse = Boolean(state.selected) && used.has(d.id);
      d.targetLift = on ? 0.7 : inUse ? 0.35 : 0;
      d.targetDim = state.focus && !on && !used.has(d.id) && !passed.has(d.id) ? 1 : 0;
      d.ring.visible = on || inUse;
      d.ring.material.color.setHex(on ? C.blue : C.sky);
      d.label.setAttribute("aria-pressed", String(on));
      d.label.classList.toggle("related", inUse && !on);
      d.label.classList.toggle("dim", d.targetDim === 1);
    });
    cables.forEach((c) => {
      c.targetLit = state.selected && lit.has(c.key) ? 1 : 0;
      c.targetFade = state.selected && !lit.has(c.key) ? 1 : 0;
    });

    const node = state.selected ? devices.get(state.selected).node : null;
    info.classList.toggle("idle", !node);
    infoActions.hidden = !node;
    hint.hidden = Boolean(node);
    infoTitle.textContent = node ? node.dataset.title : "";
    infoDesc.textContent = node ? node.dataset.desc : "";
    // ลิงก์ชุดเดียวกับกล่องคำอธิบายของผัง 2D (app.js ส่งมาใน net:state)
    const links = state.links.map(([href, text], i) => {
      const a = document.createElement("a");
      a.className = i ? "btn small" : "btn small primary";
      a.href = href;
      a.textContent = text;
      return a;
    });
    infoActions.replaceChildren(...links, infoClose);
  }

  /* ----- กล้อง ----- */
  const target = new THREE.Vector3();
  let distance = 60;
  let turned = 60; // ระยะตอนหมุนสุด จะได้ไม่ล้นกรอบ

  function place(az, el, d) {
    camera.position.set(target.x + d * Math.cos(el) * Math.sin(az), target.y + d * Math.sin(el), target.z + d * Math.cos(el) * Math.cos(az));
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  // หาระยะกล้องที่เห็นทั้งแท่นและป้ายชื่อพอดีกรอบ
  function fit() {
    const points = [];
    [-1, 1].forEach((i) => [-1, 1].forEach((j) => points.push(new THREE.Vector3(base.x + (i * base.w) / 2, -0.98, base.z + (j * base.d) / 2))));
    devices.forEach((d) => {
      const [x, z] = layout.at[d.id];
      points.push(new THREE.Vector3(x, d.top + 0.7 + (layout.raise?.[d.id] || 0), z));
    });
    new THREE.Box3().setFromPoints(points).getCenter(target);
    const projected = () => points.map((p) => p.clone().project(camera));
    const search = (az = layout.az) => {
      let near = 5;
      let far = 400;
      for (let i = 0; i < 32; i++) {
        const mid = (near + far) / 2;
        place(az, layout.el, mid);
        if (projected().every((p) => Math.abs(p.x) <= 0.97 && Math.abs(p.y) <= 0.94)) far = mid;
        else near = mid;
      }
      return far;
    };
    for (let pass = 0; pass < 3; pass++) {
      distance = search();
      place(layout.az, layout.el, distance);
      const all = projected();
      const midX = (Math.min(...all.map((p) => p.x)) + Math.max(...all.map((p) => p.x))) / 2;
      const midY = (Math.min(...all.map((p) => p.y)) + Math.max(...all.map((p) => p.y))) / 2;
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * distance;
      target.add(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(midX * half * camera.aspect));
      target.add(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(midY * half));
    }
    distance = search() * 1.015;
    turned = Math.max(distance, search(layout.az - layout.swing), search(layout.az + layout.swing));
  }

  const pointer = { x: 0, y: 0 };
  const view = { az: 0, el: 0.7 };
  let drag = 0;
  let down = null;
  let idle = 0;
  let time = 0;
  let width = 1;
  let height = 1;
  const projectedPoint = new THREE.Vector3();

  const screenY = (point) => ((1 - projectedPoint.copy(point).project(camera).y) / 2) * height;

  // วางป้าย HTML ให้ตรงกับจุดในฉาก; ax/ay บอกว่าป้ายยื่นไปทางไหนของจุด
  function pin(el, point, ax, ay) {
    projectedPoint.copy(point).project(camera);
    const w = el.offsetWidth;
    const x = clamp(((projectedPoint.x + 1) / 2) * width + ax * w, 4, Math.max(4, width - w - 4));
    const y = ((1 - projectedPoint.y) / 2) * height + ay * el.offsetHeight;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    el.style.zIndex = String(Math.round((1 - projectedPoint.z) * 10000));
  }

  const anchor = new THREE.Vector3();
  function draw(dt) {
    time += dt;
    idle += dt;
    const k = reduceMotion ? 1 : Math.min(1, dt * 5);
    const scrolled = reduceMotion ? 0 : clamp(window.scrollY / Math.max(1, stage.offsetHeight), 0, 1);
    if (!down && idle > 5) drag *= 0.99;
    const sway = reduceMotion ? 0 : Math.sin(time * 0.22) * 0.07 + pointer.x * 0.18;
    view.az += (layout.az + drag + sway - view.az) * (down ? 1 : k);
    view.el += (layout.el + (reduceMotion ? 0 : -pointer.y * 0.09) + scrolled * 0.34 - view.el) * k;
    const spread = clamp(Math.abs(view.az - layout.az) / layout.swing, 0, 1);
    place(view.az, view.el, (distance + (turned - distance) * spread) * (1 + scrolled * 0.05));

    devices.forEach((d) => {
      if (!reduceMotion) d.model.userData.tick?.(time);
      d.lift += (d.targetLift - d.lift) * k;
      d.dim += (d.targetDim - d.dim) * k;
      d.holder.position.y = d.lift;
      d.materials.forEach((m) => {
        m.color.copy(m.userData.color).lerp(FADE, d.dim * 0.75);
        if (m.userData.emissive) m.emissive.copy(m.userData.emissive).multiplyScalar(1 - d.dim * 0.9);
      });
    });
    cables.forEach((c) => {
      c.lit += (c.targetLit - c.lit) * k;
      c.fade += (c.targetFade - c.fade) * k;
      c.wire.material.color.setHex(C.cable).lerp(new THREE.Color(C.blue), c.lit).lerp(FADE, c.fade * 0.7);
      c.packet.visible = !reduceMotion && c.targetFade === 0;
      c.at = (c.at + dt * c.speed * (1 + c.lit)) % 1;
      c.curve.getPointAt(c.at, c.packet.position);
      c.packet.position.y += 0.1;
    });

    renderer.render(scene, camera);
    devices.forEach((d) => {
      const raise = layout.raise?.[d.id] || 0;
      anchor.copy(d.holder.position);
      anchor.y += d.top + 0.1;
      const low = raise ? screenY(anchor) : 0;
      anchor.y += raise;
      pin(d.label, anchor, -0.5, -1);
      d.label.style.setProperty("--stem", `${raise ? Math.round(low - screenY(anchor)) : 0}px`);
    });
    zones.forEach((zone) => pin(zone.label, zone.anchor, zone.ax, zone.ay));
    // จอแคบตอนหมุน ซ่อนชื่อโซนไว้ก่อน ป้ายอุปกรณ์จะได้อ่านง่าย
    zoneLabels.classList.toggle("faded", layout.flow === "z" && spread > 0.4);
    if (renderer.info.render.frame % 15 === 0) stage.dataset.frame = renderer.info.render.frame;
  }

  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
    const narrow = width < 620;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, narrow ? 1.5 : 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const next = narrow ? NARROW : WIDE;
    if (layout !== next) applyLayout(next);
    fit();
    view.az = layout.az + drag;
    view.el = layout.el;
    draw(0);
  }

  /* ----- ลาก หมุน และคลิก ----- */
  const ray = new THREE.Raycaster();
  function pick(event) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects([...devices.values()].map((d) => d.holder), true)[0];
    let o = hit?.object;
    while (o && !o.userData.id) o = o.parent;
    return o?.userData.id;
  }
  canvas.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY, drag, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!down) {
      if (finePointer) canvas.style.cursor = pick(e) ? "pointer" : "grab";
      return;
    }
    const dx = e.clientX - down.x;
    if (Math.hypot(dx, e.clientY - down.y) > 6) down.moved = true;
    drag = clamp(down.drag - dx * 0.006, -layout.swing, layout.swing);
    idle = 0;
    if (reduceMotion) draw(0);
  });
  canvas.addEventListener("pointerup", (e) => {
    if (down && !down.moved) {
      const id = pick(e);
      if (id) emit("net:select", { id });
    }
    down = null;
  });
  canvas.addEventListener("pointercancel", () => { down = null; });
  if (finePointer) {
    stage.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      pointer.x = (e.clientX - r.left) / r.width - 0.5;
      pointer.y = (e.clientY - r.top) / r.height - 0.5;
    });
    stage.addEventListener("pointerleave", () => { pointer.x = pointer.y = 0; });
  }

  document.addEventListener("net:state", (e) => {
    state = e.detail;
    applyState();
    draw(reduceMotion ? 1 : 0);
  });

  new ResizeObserver(resize).observe(stage);
  resize();
  emit("net:ready"); // ขอสถานะปัจจุบันจากแผนผัง

  const clock = new THREE.Clock();
  let onScreen = true;
  function sync() {
    clock.getDelta();
    const run = onScreen && !document.hidden && !reduceMotion;
    renderer.setAnimationLoop(run ? () => draw(Math.min(clock.getDelta(), 0.05)) : null);
  }
  // หักความสูงแถบเมนูออก ฉากที่ซ่อนอยู่หลังแถบจะได้หยุดวาด
  new IntersectionObserver((entries) => { onScreen = entries[entries.length - 1].isIntersecting; sync(); }, { rootMargin: "-60px 0px 0px 0px" }).observe(stage);
  document.addEventListener("visibilitychange", sync);
  document.fonts?.ready.then(() => draw(0));
  sync();
}

/* ---------- โมเดลบนการ์ดโปรเจกต์ ---------- */
function classroomModel() {
  const cam = ipCamera();
  cam.scale.setScalar(0.85);
  cam.position.x = -1.45;
  cam.rotation.y = 1.15;
  const hair = mesh(new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), std(C.hair), 0, 1.2, -0.03);
  const person = group(ball(0.46, C.skin, 0, 1.14, 0), hair, cyl(0.34, 0.74, 0.56, C.blue, 0, 0.34, 0));
  person.position.x = 1.05;
  [-1, 1].forEach((i) => [-1, 1].forEach((j) => person.add(box(0.3, 0.06, 0.06, C.teal, i * 0.58, 1.18 + j * 0.66, 0.4, 0.02), box(0.06, 0.3, 0.06, C.teal, i * 0.7, 1.18 + j * 0.54, 0.4, 0.02))));
  const scan = mesh(rounded(1.35, 0.045, 0.045, 0.02), glow(C.lime), 0, 1.18, 0.52);
  person.add(scan);
  const g = group(cam, person);
  g.userData.tick = (t) => { cam.userData.tick(t); scan.position.y = 1.18 + Math.sin(t * 1.8) * 0.56; };
  return g;
}

function smartRoomModel() {
  const shade = mesh(new THREE.ConeGeometry(0.34, 0.34, 24), glow(C.orange, 0.8), 1.05, 1.35, -0.45);
  const signal = waves(C.blue, -0.55, 1.45, 0.1);
  const g = group(
    box(3, 0.14, 2.2, 0xd6e3ff, 0, 0.07, 0), box(3, 1.55, 0.12, C.white, 0, 0.9, -1.06), box(0.12, 1.55, 2.2, 0xeef1ff, -1.45, 0.9, 0),
    box(1.15, 0.32, 0.6, C.violet, 0.1, 0.36, -0.55, 0.12), box(1.15, 0.46, 0.18, C.violet, 0.1, 0.66, -0.84, 0.08),
    cyl(0.045, 0.045, 1.15, C.slate, 1.05, 0.7, -0.45, 12), shade, ball(0.17, C.orange, -0.55, 1.2, 0.1), signal
  );
  g.userData.tick = (t) => { pulse(signal, t); shade.material.emissiveIntensity = Math.sin(t * 1.1) > -0.2 ? 0.95 : 0.05; };
  g.userData.view = { base: -0.55, sway: 0.18, hover: -0.22 }; // หมุนแค่ฝั่งที่มองเห็นในห้อง ผนังไม่บัง
  return g;
}

function safetyModel() {
  const face = mesh(new THREE.PlaneGeometry(0.9, 1.78), picture(180, 356, (g) => {
    g.fillStyle = "#f6f8ff";
    g.fillRect(0, 0, 180, 356);
    g.fillStyle = "#2f6bf0";
    g.fillRect(0, 0, 180, 54);
    g.fillStyle = "#e5484d";
    g.beginPath();
    g.arc(90, 170, 62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "bold 44px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("SOS", 90, 173);
    g.fillStyle = "#12a594";
    g.fillRect(26, 276, 128, 42);
    g.fillStyle = "#fff";
    g.font = "bold 22px system-ui, sans-serif";
    g.fillText("Check-in", 90, 298);
  }), 0, 0, 0.083);
  const phone = group(box(1.02, 1.94, 0.15, C.ink, 0, 0, 0, 0.1), face);
  phone.position.y = 1.08;
  phone.rotation.x = -0.1;
  const rings = [0, 1, 2].map(() => mesh(new THREE.TorusGeometry(0.62, 0.028, 8, 64), new THREE.MeshBasicMaterial({ color: C.red, transparent: true }), 0, 1.1, -0.3));
  const g = group(phone, ...rings);
  g.userData.tick = (t) => rings.forEach((ring, i) => {
    const k = (t * 0.55 + i / 3) % 1;
    ring.scale.setScalar(0.9 + k * 1.35);
    ring.material.opacity = (1 - k) * 0.75;
  });
  return g;
}

function inventoryModel() {
  const colors = [C.blue, C.teal, C.orange];
  const crates = [];
  [-1.15, 0, 1.15].forEach((x, i) => {
    crates.push(box(0.8, 0.62, 0.8, colors[i], x, 0.31, 0.25, 0.1), box(0.8, 0.62, 0.8, colors[i], x, 0.31, -0.7, 0.1));
    if (i < 2) crates.push(box(0.66, 0.54, 0.66, colors[i], x + 0.1, 0.92, -0.45, 0.1));
  });
  const g = group(...crates);
  const homes = crates.map((c) => c.position.y);
  g.userData.tick = (t) => crates.forEach((crate, i) => { crate.position.y = homes[i] + Math.pow(Math.max(0, Math.sin(t * 1.3 + i * 0.9)), 6) * 0.34; });
  return g;
}

function webServiceModel() {
  const pi = piBoard();
  pi.position.set(-0.8, 0, 0.1);
  const hub = broker();
  hub.scale.setScalar(0.8);
  hub.position.set(1.3, 0, -0.2);
  const g = group(pi, hub);
  g.userData.tick = (t) => { pi.userData.tick(t); hub.userData.tick(t); };
  return g;
}

function farmModel() {
  const g = group(box(2.1, 0.46, 1.25, C.coral, -0.45, 0.23, 0, 0.14), box(1.92, 0.12, 1.08, C.soil, -0.45, 0.48, 0, 0.04));
  const sprouts = [[-1.1, -0.25], [-0.55, 0.22], [0, -0.2], [-1.05, 0.3], [0.2, 0.28]].map(([x, z]) => {
    const left = ball(0.17, C.lime, -0.15, 0.5, 0);
    const right = ball(0.17, C.green, 0.15, 0.52, 0);
    left.scale.set(1.25, 0.45, 0.75);
    right.scale.set(1.25, 0.45, 0.75);
    left.rotation.z = -0.45;
    right.rotation.z = 0.45;
    const sprout = group(cyl(0.04, 0.045, 0.5, C.green, 0, 0.25, 0, 8), left, right);
    sprout.position.set(x, 0.52, z);
    g.add(sprout);
    return sprout;
  });
  const esp = espBoard();
  esp.scale.setScalar(0.62);
  esp.position.set(1.45, 0, 0.25);
  const drops = [0, 1, 2].map((i) => ball(0.075, C.sky, -0.9 + i * 0.45, 1.8, 0));
  g.add(box(0.11, 0.72, 0.11, C.steel, 0.42, 0.86, 0.1, 0.03), box(0.32, 0.24, 0.22, C.blue, 0.42, 1.32, 0.1), esp, ...drops);
  g.userData.tick = (t) => {
    esp.userData.tick(t);
    sprouts.forEach((s, i) => { s.rotation.z = Math.sin(t * 1.4 + i) * 0.09; });
    drops.forEach((drop, i) => { drop.position.y = 2.05 - ((t * 0.85 + i * 0.33) % 1) * 1.3; });
  };
  return g;
}

function documentsModel() {
  const sheets = [0, 1, 2, 3, 4].map((i) => {
    const sheet = group(box(1.45, 0.06, 1.85, i === 4 ? C.white : 0xe9eeff, 0, 0, 0, 0.03));
    sheet.rotation.y = (i - 2) * 0.13;
    return sheet;
  });
  [-0.55, -0.27, 0.01, 0.29].forEach((z, i) => sheets[4].add(box(i === 3 ? 0.5 : 0.95, 0.03, 0.1, C.blue, i === 3 ? -0.22 : 0, 0.045, z, 0.01)));
  const tickShort = box(0.12, 0.04, 0.3, C.teal, 0.2, 0.05, 0.62, 0.02);
  const tickLong = box(0.12, 0.04, 0.55, C.teal, 0.42, 0.05, 0.55, 0.02);
  tickShort.rotation.y = 0.75;
  tickLong.rotation.y = -0.75;
  sheets[4].add(tickShort, tickLong);
  const g = group(...sheets);
  g.userData.tick = (t) => sheets.forEach((sheet, i) => { sheet.position.y = 0.2 + i * 0.22 + Math.sin(t * 1.3 + i * 0.7) * 0.045; });
  g.userData.view = { scale: 1.3 };
  g.userData.tick(0);
  return g;
}

function careModel() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.7);
  shape.bezierCurveTo(-0.15, -0.55, -0.9, -0.1, -0.9, 0.3);
  shape.bezierCurveTo(-0.9, 0.8, -0.25, 0.85, 0, 0.45);
  shape.bezierCurveTo(0.25, 0.85, 0.9, 0.8, 0.9, 0.3);
  shape.bezierCurveTo(0.9, -0.1, 0.15, -0.55, 0, -0.7);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 5, curveSegments: 24 });
  geometry.center();
  const heart = mesh(geometry, std(C.red), 0, 1.28, -0.15);
  const trace = [[-2, 0], [-0.9, 0], [-0.65, 0.2], [-0.45, 0], [-0.2, 0], [-0.05, 0.62], [0.15, -0.34], [0.32, 0], [0.75, 0], [0.95, 0.26], [1.2, 0], [2, 0]];
  const line = new THREE.CurvePath();
  trace.slice(1).forEach(([x, y], i) => line.add(new THREE.LineCurve3(new THREE.Vector3(trace[i][0], trace[i][1] + 0.44, 0.62), new THREE.Vector3(x, y + 0.44, 0.62))));
  const dot = mesh(new THREE.SphereGeometry(0.11, 14, 10), glow(C.sky));
  const g = group(heart, mesh(new THREE.TubeGeometry(line, 220, 0.045, 8, false), std(C.blue)), dot);
  g.userData.tick = (t) => {
    heart.scale.setScalar(1 + Math.pow(Math.max(0, Math.sin(t * 4.2)), 8) * 0.15);
    line.getPointAt((t * 0.34) % 1, dot.position);
  };
  g.userData.tick(0);
  return g;
}

function robotModel() {
  const track = torus(1.35, 0.075, C.ink, 0, 0.07, 0);
  track.rotation.x = Math.PI / 2;
  const car = group(box(1.0, 0.32, 0.72, C.blue, 0, 0.4, 0, 0.12), box(0.52, 0.2, 0.46, C.white, -0.12, 0.66, 0, 0.08), box(0.13, 0.11, 0.68, C.slate, 0.55, 0.25, 0, 0.03));
  [-0.28, 0.28].forEach((x) => [-0.43, 0.43].forEach((z) => {
    const wheel = cyl(0.22, 0.22, 0.15, C.ink, x, 0.28, z, 20);
    wheel.rotation.x = Math.PI / 2;
    car.add(wheel);
  }));
  car.add(led(C.red, 0.62, 0.25, 0.2, 0.065), led(C.red, 0.62, 0.25, -0.2, 0.065), led(C.lime, 0.05, 0.8, 0, 0.08));
  const g = group(track, car);
  g.userData.tick = (t) => {
    const a = t * 0.95 + 1.2;
    car.position.set(Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35);
    car.rotation.y = -a - Math.PI / 2;
  };
  g.userData.view = { scale: 1.18 };
  g.userData.tick(0);
  return g;
}

const MODELS = {
  classroom: classroomModel, room: smartRoomModel, safety: safetyModel, inventory: inventoryModel, webservice: webServiceModel,
  farm: farmModel, documents: documentsModel, care: careModel, robot: robotModel
};

function startModels() {
  const slots = [...document.querySelectorAll(".model[data-model]")];
  // เรนเดอร์เดียวใช้ร่วมกันทุกการ์ด แล้วคัดลอกภาพลง canvas 2D ของแต่ละใบ
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  let current = "";
  const items = slots.map((slot, index) => {
    const canvas = document.createElement("canvas");
    slot.appendChild(canvas);
    const scene = new THREE.Scene();
    addLights(scene);
    const model = MODELS[slot.dataset.model]();
    const view = { base: -0.22, sway: 0.38, hover: 0.7, scale: 1, ...model.userData.view };
    const spin = group(model);
    spin.scale.setScalar(view.scale);
    scene.add(spin, shadow(4.8, 3.2));
    const camera = new THREE.PerspectiveCamera(24, 2, 0.1, 60);
    camera.position.set(0, 3.5, 7.6);
    camera.lookAt(0, 0.8, 0);
    const item = { slot, canvas, context: canvas.getContext("2d"), scene, spin, model, view, camera, index, visible: false, hover: false, turn: 0 };
    const card = slot.closest(".card");
    card.addEventListener("pointerenter", () => { item.hover = true; });
    card.addEventListener("pointerleave", () => { item.hover = false; });
    return item;
  });

  function paint(item, t) {
    const ratio = Math.min(window.devicePixelRatio, 1.5);
    const width = Math.round(item.slot.clientWidth * ratio);
    const height = Math.round(item.slot.clientHeight * ratio);
    if (!width || !height) return;
    if (current !== `${width}x${height}`) {
      renderer.setSize(width, height, false);
      current = `${width}x${height}`;
    }
    if (item.canvas.width !== width || item.canvas.height !== height) {
      item.canvas.width = width;
      item.canvas.height = height;
    }
    item.camera.aspect = width / height;
    item.camera.updateProjectionMatrix();
    if (!reduceMotion) item.model.userData.tick?.(t + item.index * 0.8);
    item.spin.rotation.y = (reduceMotion ? 0 : Math.sin(t * 0.5 + item.index) * item.view.sway) + item.view.base + item.turn;
    item.spin.position.y = item.hover ? 0.14 : 0;
    renderer.render(item.scene, item.camera);
    item.context.clearRect(0, 0, width, height);
    item.context.drawImage(renderer.domElement, 0, 0);
  }

  const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
    const item = items.find((i) => i.slot === entry.target);
    item.visible = entry.isIntersecting;
    if (item.visible) paint(item, performance.now() / 1000);
  }), { rootMargin: "120px" });
  items.forEach((item) => observer.observe(item.slot));

  if (reduceMotion) {
    window.addEventListener("resize", () => items.filter((i) => i.visible).forEach((i) => paint(i, 0)));
    return;
  }
  let last = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (now - last < 32 || document.hidden) return;
    last = now;
    items.forEach((item) => {
      if (!item.visible) return;
      item.turn += ((item.hover ? item.view.hover : 0) - item.turn) * 0.12;
      paint(item, now / 1000);
    });
  };
  requestAnimationFrame(loop);
}

/* ---------- เริ่ม ---------- */
if (root.classList.contains("want-3d")) {
  try {
    startDiorama();
    // ฉาก 3D ขึ้นแล้ว: ผัง 2D ซ่อนอยู่ เมนู Map จึงชี้มาที่ฉากแทน
    root.classList.add("has-3d");
    document.querySelector('nav a[href="#map"]')?.setAttribute("href", "#stage");
  } catch (error) {
    // ไม่มี WebGL: กลับไปใช้หน้าแบบเรียบพร้อมรูปโปรไฟล์
    root.classList.remove("want-3d");
    console.warn("3D ใช้งานไม่ได้", error);
  }
}
if (root.classList.contains("want-3d")) {
  try {
    startModels();
  } catch (error) {
    // การ์ดยังอ่านได้ครบ แค่ไม่มีโมเดล
    document.querySelectorAll(".model").forEach((slot) => slot.remove());
    console.warn("โมเดลบนการ์ดใช้งานไม่ได้", error);
  }
}
