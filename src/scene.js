/* ฉาก 3D หลังโดนแฮก:
   - โฮโลแกรมรูปโปรไฟล์ที่ประกอบจากอนุภาค (หมุนตามเมาส์ / ลากหมุนได้)
   - อุโมงค์ข้อมูลที่กล้องบินเข้าไปตามการเลื่อนหน้า พร้อมเส้นแสงวาร์ปและวัตถุลอย
   แก้ไฟล์นี้แล้วต้อง build ใหม่ (ดูคำสั่งใน README.md) */
import * as THREE from "three";
import photoUrl from "../profile.jpg";
import { breach } from "./breach.js";

const GREEN = 0x00ff9c;
const CYAN = 0x31d7ff;
const FRAME_GAP = 6;
const HOLO_DISTANCE = 9;

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

function ring(radius, segments = 96) {
  const points = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

/* ---------- แปลงรูปเป็นจุด 3D ---------- */
async function photoPoints(cols) {
  const img = new Image();
  img.src = photoUrl;
  await img.decode();
  const rows = Math.round((cols * img.height) / img.width);
  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, cols, rows);
  const px = g.getImageData(0, 0, cols, rows).data;

  const lum = new Float32Array(cols * rows);
  for (let i = 0; i < lum.length; i++) {
    lum[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
  }
  const L = (x, y) => lum[Math.min(rows - 1, Math.max(0, y)) * cols + Math.min(cols - 1, Math.max(0, x))];
  const bump = (u, v, cu, cv, su, sv, h) => h * Math.exp(-(((u - cu) ** 2) / su + ((v - cv) ** 2) / sv));

  const width = 3;
  const height = (width * rows) / cols;
  const position = [];
  const scatter = [];
  const shade = [];
  const seed = [];
  // เสื้อขาวสว่างเท่าพื้นหลัง จึงใช้หน้ากากรูปคน (ศีรษะ คอ ลำตัว มือ) ที่วัดจากรูป profile.jpg
  const inEllipse = (u, v, cu, cv, ru, rv) => ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 <= 1;
  const torso = [[0.06, 0.52], [0.36, 0.44], [0.76, 0.44], [0.93, 0.53], [0.96, 1], [0.04, 1]];
  const inPolygon = (u, v) => {
    let inside = false;
    for (let i = 0, j = torso.length - 1; i < torso.length; j = i++) {
      const [ui, vi] = torso[i];
      const [uj, vj] = torso[j];
      if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) inside = !inside;
    }
    return inside;
  };
  const isPerson = (u, v) =>
    inEllipse(u, v, 0.59, 0.24, 0.165, 0.2) ||
    (u > 0.5 && u < 0.68 && v > 0.38 && v < 0.5) ||
    inEllipse(u, v, 0.19, 0.52, 0.1, 0.17) ||
    inPolygon(u, v);

  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const u = x / cols;
      const v = y / rows;
      if (!isPerson(u, v)) continue;
      const l = L(x, y);
      const edge = Math.hypot(L(x + 1, y) - L(x - 1, y), L(x, y + 1) - L(x, y - 1));
      // จุดหนาแน่นตรงส่วนเข้ม (ผม ตา เนกไท) และโปร่งตรงเสื้อขาว
      const ink = Math.min(1, (0.98 - l) * 2.2 + edge * 3);
      if (Math.random() > 0.22 + ink * 0.9) continue;
      // ความลึกโดยประมาณ: ศีรษะนูนที่สุด ตามด้วยมือและลำตัว
      const z = bump(u, v, 0.59, 0.25, 0.03, 0.05, 0.55)
        + bump(u, v, 0.55, 0.8, 0.18, 0.22, 0.32)
        + bump(u, v, 0.19, 0.52, 0.01, 0.04, 0.4)
        + ink * 0.08;
      position.push((u - 0.5) * width, -(v - 0.5) * height, z);
      const d = new THREE.Vector3().randomDirection().multiplyScalar(5 + Math.random() * 7);
      scatter.push(d.x, d.y, d.z);
      shade.push(Math.max(0, ink));
      seed.push(Math.random());
    }
  }
  return { position, scatter, shade, seed, height };
}

function buildHologram(data, pixelRatio) {
  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute("aScatter", new THREE.Float32BufferAttribute(data.scatter, 3));
  geometry.setAttribute("aShade", new THREE.Float32BufferAttribute(data.shade, 1));
  geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(data.seed, 1));

  const uniforms = {
    uTime: { value: 0 },
    uAssemble: { value: 0 },
    uScan: { value: 0 },
    uSize: { value: 2.3 * pixelRatio },
    uColA: { value: new THREE.Color(GREEN) },
    uColB: { value: new THREE.Color(CYAN) }
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    ...additive,
    vertexShader: /* glsl */ `
      uniform float uTime, uAssemble, uScan, uSize;
      attribute vec3 aScatter;
      attribute float aShade, aSeed;
      varying float vBright, vMix;
      void main() {
        float a = clamp(uAssemble * 1.5 - aSeed * 0.5, 0.0, 1.0);
        a = 1.0 - pow(1.0 - a, 3.0);
        vec3 p = mix(aScatter, position, a);
        // แถบกลิตช์สุ่มกระตุกซ้ายขวา
        float row = floor(position.y * 14.0);
        float flick = step(0.94, fract(sin(row * 12.9898 + floor(uTime * 9.0) * 78.233) * 43758.5453));
        p.x += flick * 0.12 * sin(uTime * 60.0 + row);
        p.z += sin(position.y * 7.0 + uTime * 2.2) * 0.035;
        float scan = 1.0 - smoothstep(0.0, 0.14, abs(position.y - uScan));
        vBright = 0.4 + aShade * 0.9 + scan * 1.6;
        vMix = clamp(aShade * 0.6 + scan, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (1.0 + scan * 0.8) * (${HOLO_DISTANCE.toFixed(1)} / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColA, uColB;
      varying float vBright, vMix;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        vec3 col = mix(uColA, uColB, vMix) * vBright;
        gl_FragColor = vec4(col, (1.0 - smoothstep(0.05, 0.5, d)) * 0.9);
      }`
  });
  const cloud = new THREE.Points(geometry, material);
  group.add(cloud);

  // วงแหวนสแกนที่วิ่งขึ้นลงตามแถบสว่าง
  const lineMat = (color, opacity) => new THREE.LineBasicMaterial({ color, opacity, fog: false, ...additive });
  const scanRing = new THREE.LineLoop(ring(1.7), lineMat(CYAN, 0.8));
  scanRing.scale.z = 0.5;
  group.add(scanRing);

  // แท่นฉายโฮโลแกรมด้านล่าง
  const pad = new THREE.Group();
  pad.position.y = -data.height / 2 - 0.15;
  [1.1, 1.5, 1.9].forEach((r, i) => pad.add(new THREE.LineLoop(ring(r), lineMat(i === 1 ? CYAN : GREEN, 0.55 - i * 0.12))));
  const ticks = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const inner = i % 6 ? 2.05 : 1.95;
    ticks.push(new THREE.Vector3(Math.cos(a) * inner, 0, Math.sin(a) * inner), new THREE.Vector3(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2));
  }
  const tickRing = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ticks), lineMat(GREEN, 0.6));
  pad.add(tickRing);
  // ลำแสงจากแท่นขึ้นไปหาตัวโฮโลแกรม
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 1.15, data.height * 0.55, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: GREEN, opacity: 0.06, side: THREE.DoubleSide, fog: false, ...additive })
  );
  beam.position.y = data.height * 0.275;
  pad.add(beam);
  group.add(pad);

  // วงโคจรเอียงรอบตัว
  const orbit = new THREE.LineLoop(ring(2.3, 128), lineMat(GREEN, 0.35));
  orbit.rotation.set(1.2, 0, 0.35);
  group.add(orbit);

  return {
    group,
    height: data.height,
    update(t, assemble) {
      uniforms.uTime.value = t;
      uniforms.uAssemble.value = assemble;
      uniforms.uScan.value = Math.sin(t * 0.9) * data.height * 0.5;
      scanRing.position.y = uniforms.uScan.value;
      scanRing.material.opacity = 0.8 * assemble;
      tickRing.rotation.y = t * 0.4;
      orbit.rotation.z = 0.35 + t * 0.5;
      pad.scale.setScalar(0.3 + assemble * 0.7);
    }
  };
}

/* ---------- อุโมงค์ ---------- */
function buildTunnel(count) {
  const group = new THREE.Group();
  const hex = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    hex.push(new THREE.Vector3(Math.cos(a) * 8, Math.sin(a) * 8, 0));
  }
  const hexGeo = new THREE.BufferGeometry().setFromPoints(hex);
  const innerGeo = new THREE.BufferGeometry().setFromPoints(hex.map((p) => p.clone().multiplyScalar(0.94)));
  const mats = [GREEN, CYAN].map((color) => new THREE.LineBasicMaterial({ color, opacity: 0.45, ...additive }));
  const frames = [];
  for (let i = 0; i < count; i++) {
    const frame = new THREE.Group();
    frame.add(new THREE.LineLoop(hexGeo, mats[i % 2]));
    if (i % 3 === 0) frame.add(new THREE.LineLoop(innerGeo, mats[(i + 1) % 2]));
    frame.position.z = -i * FRAME_GAP;
    frame.rotation.z = i * 0.09;
    group.add(frame);
    frames.push(frame);
  }
  // รางยาวตามแนวอุโมงค์
  const rails = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const r = k % 2 ? 7.6 : 8;
    rails.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 6), new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -count * FRAME_GAP));
  }
  group.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(rails),
    new THREE.LineBasicMaterial({ color: GREEN, opacity: 0.16, ...additive })
  ));
  return { group, frames };
}

function buildFloaters(count, length) {
  const shapes = [
    new THREE.IcosahedronGeometry(0.8, 0),
    new THREE.OctahedronGeometry(0.85),
    new THREE.BoxGeometry(1.1, 1.1, 1.1),
    new THREE.TorusGeometry(0.6, 0.18, 6, 14),
    new THREE.TetrahedronGeometry(0.9)
  ].map((g) => new THREE.EdgesGeometry(g));
  const items = [];
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.LineSegments(
      shapes[i % shapes.length],
      new THREE.LineBasicMaterial({ color: i % 3 ? GREEN : CYAN, opacity: 0.7, ...additive })
    );
    const a = Math.random() * Math.PI * 2;
    const r = 4.2 + Math.random() * 2.4;
    mesh.position.set(Math.cos(a) * r, Math.sin(a) * r, -4 - (i / count) * length);
    mesh.userData.spin = new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(0.8);
    group.add(mesh);
    items.push(mesh);
  }
  return { group, items };
}

function buildStreaks(count) {
  const data = [];
  const array = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 2.5 + Math.random() * 5;
    data.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 9 - Math.random() * 90 });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(array, 3));
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xbfffe6, opacity: 0.55, ...additive }));
  return {
    lines,
    update(dt, cameraZ, speed) {
      const tail = 0.25 + speed * 0.05;
      data.forEach((s, i) => {
        s.z += speed * dt;
        if (s.z > cameraZ + 1) s.z = cameraZ - 70 - Math.random() * 25;
        array.set([s.x, s.y, s.z, s.x, s.y, s.z - tail], i * 6);
      });
      geometry.attributes.position.needsUpdate = true;
    }
  };
}

/* ---------- เริ่มฉาก ---------- */
function start({ reduceMotion = false } = {}) {
  if (document.getElementById("scene")) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (error) {
    console.warn("WebGL ใช้งานไม่ได้ ข้ามฉาก 3D", error);
    return;
  }
  const small = window.innerWidth < 800;
  const pixelRatio = Math.min(window.devicePixelRatio, small ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.domElement.id = "scene";
  renderer.domElement.setAttribute("aria-hidden", "true");
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x020705, 6, 58);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);
  camera.position.z = 9;
  scene.add(camera);

  const frameCount = 26;
  const tunnel = buildTunnel(frameCount);
  const travel = (frameCount - 6) * FRAME_GAP;
  const floaters = buildFloaters(small ? 10 : 18, travel);
  const streaks = buildStreaks(small ? 90 : 220);
  scene.add(tunnel.group, floaters.group, streaks.lines);

  // โฮโลแกรมผูกกับกล้อง จึงอยู่ตรงช่อง #holo-zone เสมอไม่ว่ากล้องจะบินไปไหน
  const holoAnchor = new THREE.Group();
  const holoSpin = new THREE.Group();
  holoAnchor.position.z = -HOLO_DISTANCE;
  holoAnchor.add(holoSpin);
  camera.add(holoAnchor);
  let hologram = null;
  let holoBorn = 0;

  const zone = document.getElementById("holo-zone");
  const pointer = { x: 0, y: 0 };
  const spin = { y: 0, velocity: 0, dragging: false, lastX: 0 };
  let elapsed = 0;

  photoPoints(small ? 110 : 160)
    .then((data) => {
      hologram = buildHologram(data, pixelRatio);
      holoSpin.add(hologram.group);
      holoBorn = elapsed;
      if (reduceMotion) draw(0);
    })
    .catch((error) => console.warn("สร้างโฮโลแกรมไม่ได้", error));

  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX / window.innerWidth - 0.5;
    pointer.y = e.clientY / window.innerHeight - 0.5;
    if (!spin.dragging) return;
    spin.velocity = (e.clientX - spin.lastX) * 0.01;
    spin.y += spin.velocity;
    spin.lastX = e.clientX;
    if (reduceMotion) draw(0);
  });
  zone.addEventListener("pointerdown", (e) => {
    spin.dragging = true;
    spin.lastX = e.clientX;
  });
  ["pointerup", "pointercancel"].forEach((type) => window.addEventListener(type, () => { spin.dragging = false; }));

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    if (reduceMotion) draw(0);
  }

  function placeHologram() {
    const h = window.innerHeight;
    const rect = zone.getBoundingClientRect();
    holoAnchor.visible = rect.bottom > 0 && rect.top < h;
    if (!hologram || !holoAnchor.visible) return;
    const unit = (2 * HOLO_DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / h;
    holoAnchor.position.x = (rect.left + rect.width / 2 - window.innerWidth / 2) * unit;
    holoAnchor.position.y = -(rect.top + rect.height * 0.47 - h / 2) * unit;
    const fit = Math.min(rect.height * unit * 0.8 / (hologram.height + 0.6), rect.width * unit * 0.9 / 4.6);
    holoAnchor.scale.setScalar(fit);
  }

  let cameraZ = 9;
  let lastZ = 9;
  let roll = 0;
  function draw(dt) {
    elapsed += dt;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? window.scrollY / max : 0;
    const targetZ = 9 - progress * travel;
    cameraZ = reduceMotion ? targetZ : cameraZ + (targetZ - cameraZ) * Math.min(1, dt * 4);
    const velocity = dt > 0 ? (cameraZ - lastZ) / dt : 0;
    lastZ = cameraZ;

    roll += (THREE.MathUtils.clamp(velocity * 0.004, -0.25, 0.25) - roll) * 0.08;
    camera.position.set(
      camera.position.x + (pointer.x * 0.9 - camera.position.x) * 0.05,
      camera.position.y + (-pointer.y * 0.6 - camera.position.y) * 0.05,
      cameraZ
    );
    camera.rotation.z = roll;

    tunnel.frames.forEach((frame, i) => { frame.rotation.z = i * 0.09 + elapsed * 0.05 * (i % 2 ? 1 : -1); });
    floaters.items.forEach((mesh) => {
      mesh.rotation.x += mesh.userData.spin.x * dt;
      mesh.rotation.y += mesh.userData.spin.y * dt;
    });
    streaks.update(dt, cameraZ, 7 + Math.abs(velocity) * 1.4);

    placeHologram();
    if (hologram) {
      const assemble = reduceMotion ? 1 : Math.min(1, (elapsed - holoBorn) / 2.4);
      if (!spin.dragging) {
        spin.velocity *= 0.94;
        spin.y += spin.velocity;
        spin.y += (0 - spin.y) * 0.01;
      }
      holoSpin.rotation.y = spin.y + Math.sin(elapsed * 0.5) * 0.16 + pointer.x * 0.35;
      holoSpin.rotation.x = pointer.y * 0.1;
      hologram.update(elapsed, assemble);
    }
    renderer.render(scene, camera);
  }

  window.addEventListener("resize", resize);
  resize();

  if (reduceMotion) {
    window.addEventListener("scroll", () => draw(0), { passive: true });
    draw(0);
    return;
  }

  const clock = new THREE.Clock();
  const loop = () => draw(Math.min(clock.getDelta(), 0.05));
  renderer.setAnimationLoop(loop);
  document.addEventListener("visibilitychange", () => {
    clock.getDelta();
    renderer.setAnimationLoop(document.hidden ? null : loop);
  });
}

window.HackerScene = { start, breach };
