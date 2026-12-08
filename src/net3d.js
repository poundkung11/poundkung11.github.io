/* ฉาก 3D ส่วนหัว: ชิปบนแผงวงจร ถ่ายแบบภาพสินค้า มีข้อมูลวิ่งไปตามลายทองแดง
   - ประกอบชิ้นส่วนตอนที่เคอร์เซอร์วางกรอบฉากลง (agents.js ส่ง agents:placed) หรือตอนเห็นฉากครั้งแรกถ้าไม่มีเคอร์เซอร์
   - ขยับตามเมาส์เล็กน้อย ตอนเลื่อนผ่าน ตัวชิปจะยกขึ้นจากแผง
   - ลากเพื่อหมุน กดที่ชิปหรือปุ่มใต้ภาพเพื่อแยก/ประกอบชิ้นส่วน
   - ?still หรือเครื่องตั้งค่าลดการเคลื่อนไหว: ภาพนิ่งที่ประกอบเสร็จแล้ว
   สร้างไฟล์ net3d.js ใหม่ด้วยคำสั่งใน README.md */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { startScreen } from "./screen3d.js";

const root = document.documentElement;
const params = new URLSearchParams(location.search);
const still = params.has("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = matchMedia("(max-width: 620px)").matches;
const clamp = THREE.MathUtils.clamp;
const easeOut = (p) => 1 - (1 - p) ** 3;

/* ---------- ขนาด (หน่วยในฉาก) ---------- */
const BOARD = 7.2;
const HALF = BOARD / 2;
const THICK = 0.16;
const CHIP = 2.3;
const PITCH = 0.13;
const PINS = 16; // ขาต่อด้าน
const PAD = [1.25, 1.55]; // ระยะแผ่นทองใต้ขาชิป วัดจากกลางชิป
const TEX = small ? 1024 : 2048;
const PX = TEX / BOARD;
const FONT = "'Space Grotesk', 'Segoe UI', Arial, sans-serif";

// สีบนแผง และค่าความเงา/ความเป็นโลหะของจุดเดียวกัน (G = ความหยาบ, B = ความเป็นโลหะ)
const COLOR = { mask: "#4a0f1a", copper: "#6e1a2a", antenna: "#8f2437", gold: "#dcb052", silk: "#f4ecea", hole: "#0f0406" };
const RM = { mask: "rgb(0,100,0)", copper: "rgb(0,100,0)", antenna: "rgb(0,100,0)", gold: "rgb(0,62,255)", silk: "rgb(0,205,0)", hole: "rgb(0,235,0)" };

// ตำแหน่งชิ้นส่วน [x, z] บนแผง (x ไปทางขวา, z เข้าหาคนดู)
const PARTS = {
  caps: [[1.95, 1.95, Math.PI / 4], [-1.95, 1.95, -Math.PI / 4], [1.95, -1.95, -Math.PI / 4], [-1.95, -1.95, Math.PI / 4], [-2.55, 2.32, 0], [-2.55, 2.68, 0]],
  crystal: [2.45, -2.45],
  led: [2.55, 2.55],
  usb: [-3.29, 0],
  holes: [[3.12, 3.12], [-3.12, 3.12], [3.12, -3.12], [-3.12, -3.12]]
};

const SIDES = [
  { key: "south", n: [0, 1], t: [1, 0] },
  { key: "east", n: [1, 0], t: [0, -1] },
  { key: "north", n: [0, -1], t: [-1, 0] },
  { key: "west", n: [-1, 0], t: [0, 1] }
];
const at = (side, r, o) => [side.n[0] * r + side.t[0] * o, side.n[1] * r + side.t[1] * o];

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ลายทองแดงจากขาชิปกระจายออกไป (สุ่มแบบตายตัว แผงจึงหน้าตาเหมือนเดิมทุกครั้ง)
function makeTraces() {
  const rnd = seeded(2027);
  const traces = [];
  SIDES.forEach((side) => {
    for (let i = 0; i < PINS; i++) {
      const o = (i - (PINS - 1) / 2) * PITCH;
      const fan = o * 1.6;
      const r1 = PAD[1] + 0.12;
      const r2 = r1 + Math.abs(fan - o);
      let end = r2 + 0.15 + rnd() * 0.4;
      let kind = "via";
      if (side.key === "east" && rnd() < 0.5) {
        end = HALF - 0.1;
        kind = "edge";
      } else if (side.key === "west" && Math.abs(o) < 0.27) {
        end = 2.8;
        kind = "usb";
      } else if (side.key === "south") {
        end = Math.min(end + rnd() * 0.3, 2.75);
      }
      if (kind === "via" && rnd() < 0.1) {
        traces.push({ points: [at(side, PAD[0] + 0.15, o), at(side, r1 + 0.06, o)], kind });
        continue;
      }
      traces.push({ points: [at(side, PAD[0] + 0.15, o), at(side, r1, o), at(side, r2, fan), at(side, end, fan)], kind });
    }
  });
  return traces;
}

/* ---------- วาดลายแผงวงจรลงผืนผ้าใบ ---------- */
const P = (v) => (v + HALF) * PX;

function rect(ctx, x, z, w, d, angle = 0) {
  ctx.save();
  ctx.translate(P(x), P(z));
  ctx.rotate(angle);
  ctx.fillRect((-w / 2) * PX, (-d / 2) * PX, w * PX, d * PX);
  ctx.restore();
}
function ring(ctx, paint, x, z, outer, inner) {
  ctx.fillStyle = paint.gold;
  ctx.beginPath();
  ctx.arc(P(x), P(z), outer * PX, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = paint.hole;
  ctx.beginPath();
  ctx.arc(P(x), P(z), inner * PX, 0, Math.PI * 2);
  ctx.fill();
}
function text(ctx, value, x, z, size, weight = 600, spacing = 0.12, angle = 0) {
  ctx.save();
  ctx.translate(P(x), P(z));
  ctx.rotate(angle);
  ctx.font = `${weight} ${(size * PX).toFixed(1)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(size * PX * spacing).toFixed(1)}px`;
  ctx.fillText(value, 0, 0);
  ctx.restore();
}

function paintBoard(ctx, paint, traces, detail) {
  ctx.save();
  ctx.fillStyle = paint.mask;
  ctx.fillRect(0, 0, TEX, TEX);

  if (detail) {
    // ผิวหมึกเคลือบ: จุดเล็กๆ จางๆ
    const rnd = seeded(7);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.05)";
      ctx.fillRect(rnd() * TEX, rnd() * TEX, 2, 2);
    }
    // เงาใต้ตัวชิป
    ctx.save();
    ctx.shadowColor = "rgba(18, 3, 7, 0.85)";
    ctx.shadowBlur = 0.35 * PX;
    ctx.fillStyle = "rgba(18, 3, 7, 0.7)";
    ctx.fillRect(P(-CHIP / 2 + 0.05), P(-CHIP / 2 + 0.05), (CHIP - 0.1) * PX, (CHIP - 0.1) * PX);
    ctx.restore();
  }

  // ลายทองแดงใต้หมึกเคลือบ
  ctx.strokeStyle = paint.copper;
  ctx.lineWidth = 0.05 * PX;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  traces.forEach(({ points }) => {
    ctx.beginPath();
    points.forEach(([x, z], i) => (i ? ctx.lineTo(P(x), P(z)) : ctx.moveTo(P(x), P(z))));
    ctx.stroke();
  });
  // เส้นไฟเลี้ยงหนาๆ ไปหาคาปาซิเตอร์
  ctx.lineWidth = 0.11 * PX;
  [[[-1.3, 1.3], [-1.95, 1.95], [-2.55, 2.32]], [[-2.55, 2.68], [-2.9, 2.9]]].forEach((line) => {
    ctx.beginPath();
    line.forEach(([x, z], i) => (i ? ctx.lineTo(P(x), P(z)) : ctx.moveTo(P(x), P(z))));
    ctx.stroke();
  });

  // เสาอากาศ Wi-Fi แบบลายบนแผง (ขอบด้านหลัง)
  ctx.strokeStyle = paint.antenna;
  ctx.lineWidth = 0.07 * PX;
  ctx.beginPath();
  ctx.moveTo(P(-1.5), P(-2.75));
  for (let i = 0; i < 6; i++) {
    const x = -1.5 + i * 0.6;
    ctx.lineTo(P(x), P(-3.38));
    ctx.lineTo(P(x + 0.3), P(-3.38));
    ctx.lineTo(P(x + 0.3), P(-2.92));
    ctx.lineTo(P(x + 0.6), P(-2.92));
  }
  ctx.stroke();

  // แผ่นทองที่ไม่มีหมึกเคลือบ
  ctx.fillStyle = paint.gold;
  SIDES.forEach((side) => {
    for (let i = 0; i < PINS; i++) {
      const o = (i - (PINS - 1) / 2) * PITCH;
      const [x, z] = at(side, (PAD[0] + PAD[1]) / 2, o);
      const radial = PAD[1] - PAD[0];
      ctx.fillStyle = paint.gold;
      rect(ctx, x, z, side.n[0] ? radial : 0.078, side.n[0] ? 0.078 : radial);
    }
  });
  traces.forEach(({ points, kind }) => {
    const [x, z] = points[points.length - 1];
    if (kind === "via") ring(ctx, paint, x, z, 0.06, 0.026);
    if (kind === "edge") {
      ctx.fillStyle = paint.gold;
      rect(ctx, HALF - 0.11, z, 0.22, 0.085);
      ring(ctx, paint, HALF, z, 0.05, 0.03);
    }
    if (kind === "usb") {
      ctx.fillStyle = paint.gold;
      rect(ctx, x - 0.08, z, 0.2, 0.07);
    }
  });
  ctx.fillStyle = paint.gold;
  PARTS.caps.forEach(([x, z, angle]) => {
    const dx = Math.cos(angle) * 0.11;
    const dz = Math.sin(angle) * 0.11;
    rect(ctx, x - dx, z - dz, 0.09, 0.15, angle);
    rect(ctx, x + dx, z + dz, 0.09, 0.15, angle);
  });
  rect(ctx, PARTS.crystal[0] - 0.33, PARTS.crystal[1], 0.2, 0.3);
  rect(ctx, PARTS.crystal[0] + 0.33, PARTS.crystal[1], 0.2, 0.3);
  rect(ctx, PARTS.led[0] - 0.1, PARTS.led[1], 0.08, 0.14);
  rect(ctx, PARTS.led[0] + 0.1, PARTS.led[1], 0.08, 0.14);
  rect(ctx, -3.06, -0.48, 0.24, 0.12);
  rect(ctx, -3.06, 0.48, 0.24, 0.12);
  PARTS.holes.forEach(([x, z]) => ring(ctx, paint, x, z, 0.24, 0.13));
  // vias เสริมตามมุม
  const rnd = seeded(99);
  for (let i = 0; i < 26; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (2.25 + rnd() * 0.75);
    const z = (rnd() < 0.5 ? -1 : 1) * (2.25 + rnd() * 0.75);
    if (Math.hypot(Math.abs(x) - 3.12, Math.abs(z) - 3.12) < 0.42) continue;
    if (Math.hypot(x - PARTS.led[0], z - PARTS.led[1]) < 0.35 || Math.hypot(x - PARTS.crystal[0], z - PARTS.crystal[1]) < 0.62) continue;
    if (x < -2.2 && z > 2.1 && z < 2.95) continue;
    ring(ctx, paint, x, z, 0.05, 0.022);
  }

  // ตัวอักษรสีขาวบนแผง
  ctx.fillStyle = paint.silk;
  ctx.strokeStyle = paint.silk;
  ctx.lineWidth = 0.022 * PX;
  ctx.strokeRect(P(-CHIP / 2 - 0.05), P(-CHIP / 2 - 0.05), (CHIP + 0.1) * PX, (CHIP + 0.1) * PX);
  ctx.beginPath();
  ctx.arc(P(-1.4), P(-1.4), 0.05 * PX, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeRect(P(PARTS.crystal[0] - 0.5), P(PARTS.crystal[1] - 0.26), 1.0 * PX, 0.52 * PX);
  ctx.strokeRect(P(PARTS.led[0] - 0.2), P(PARTS.led[1] - 0.14), 0.4 * PX, 0.28 * PX);
  ctx.strokeRect(P(-3.6), P(-0.5), 0.72 * PX, 1.0 * PX);
  text(ctx, "U1", -1.5, -1.62, 0.13);
  text(ctx, "Y1", PARTS.crystal[0], PARTS.crystal[1] - 0.42, 0.13);
  text(ctx, "D1", PARTS.led[0], PARTS.led[1] - 0.3, 0.13);
  text(ctx, "J1", -2.7, -0.75, 0.13);
  text(ctx, "ANT", 1.95, -3.12, 0.13);
  text(ctx, "C1", 2.3, 1.7, 0.11);
  text(ctx, "C2", -2.3, 1.7, 0.11);
  text(ctx, "C3", 2.3, -1.7, 0.11);
  text(ctx, "C4", -2.3, -1.7, 0.11);
  text(ctx, "C5", -2.15, 2.5, 0.11);
  text(ctx, "USB-C", -2.85, 0.82, 0.11);
  text(ctx, "LATTHAPHON SATTHA", 0, 3.08, 0.22, 700, 0.16);
  text(ctx, "IoT · NETWORK · FULL-STACK   REV 2026", 0, 3.36, 0.115, 600, 0.2);
  text(ctx, "I/O", 2.75, 1.9, 0.12, 600, 0.12, -Math.PI / 2);
  ctx.restore();
}

// ลายสลักบนตัวชิป
function paintMarking(ctx, size) {
  const s = size / 1000;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "rgba(170, 178, 192, 0.9)";
  ctx.strokeStyle = "rgba(170, 178, 192, 0.9)";
  // สัญลักษณ์เครือข่ายแบบเดียวกับโลโก้เว็บ
  ctx.lineWidth = 9 * s;
  ctx.beginPath();
  ctx.moveTo(150 * s, 300 * s);
  ctx.lineTo(200 * s, 205 * s);
  ctx.lineTo(250 * s, 300 * s);
  ctx.closePath();
  ctx.stroke();
  [[200, 205], [150, 300], [250, 300]].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x * s, y * s, 24 * s, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${120 * s}px ${FONT}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${-2 * s}px`;
  ctx.fillText("LATTHAPHON", 120 * s, 520 * s, 760 * s);
  ctx.font = `600 ${50 * s}px ${FONT}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${6 * s}px`;
  ctx.fillText("IoT · NET · FULL-STACK", 124 * s, 610 * s, 760 * s);
  ctx.font = `500 ${44 * s}px ${FONT}`;
  ctx.fillText("LS-2027   TH", 124 * s, 800 * s);
  // รอยบุ๋มบอกขา 1
  ctx.fillStyle = "rgba(8, 9, 12, 0.6)";
  ctx.beginPath();
  ctx.arc(110 * s, 890 * s, 34 * s, 0, Math.PI * 2);
  ctx.fill();
}

function canvas(size) {
  const el = document.createElement("canvas");
  el.width = size;
  el.height = size;
  return el;
}
function glowTexture() {
  const el = canvas(128);
  const ctx = el.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(255,255,255,0.75)");
  g.addColorStop(0.5, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(el);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function shadowTexture() {
  const el = canvas(256);
  const ctx = el.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(40, 10, 16, 0.6)");
  g.addColorStop(0.4, "rgba(40, 10, 16, 0.3)");
  g.addColorStop(0.75, "rgba(40, 10, 16, 0.06)");
  g.addColorStop(1, "rgba(40, 10, 16, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(el);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function roundedRect(w, h, r) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  shape.lineTo(x + w, y + h - r);
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  shape.lineTo(x + r, y + h);
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}

// ขาชิปแบบปีกนก: ออกจากตัวชิป งอลง แล้ววางราบบนแผ่นทอง
function pinGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.175);
  shape.lineTo(0.1, 0.175);
  shape.lineTo(0.19, 0.034);
  shape.lineTo(0.37, 0.034);
  shape.lineTo(0.37, 0);
  shape.lineTo(0.17, 0);
  shape.lineTo(0.082, 0.141);
  shape.lineTo(0, 0.141);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.062, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1, curveSegments: 1 });
  geometry.translate(0, 0, -0.031);
  return geometry;
}

/* ---------- ฉาก ---------- */
function startChip(stage) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.setClearColor(0x000000, 0);
  renderer.debug.checkShaderErrors = false; // ข้ามการถามผลคอมไพล์ทีละตัว (ช่วยให้เริ่มเร็วขึ้น)
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.appendChild(renderer.domElement);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.95;
  room.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 120);
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(-4, 9, 5);
  const rim = new THREE.DirectionalLight(0xffdcdc, 1.6);
  rim.position.set(6, 3.5, -6);
  const sweep = new THREE.PointLight(0xffffff, 0, 7, 2);
  scene.add(key, rim, sweep);

  // ผิวแผงวงจร: สี + ความเงา/โลหะ จากผืนผ้าใบเดียวกัน
  const traces = makeTraces();
  const colorCanvas = canvas(TEX);
  const rmCanvas = canvas(TEX);
  const colorMap = new THREE.CanvasTexture(colorCanvas);
  const rmMap = new THREE.CanvasTexture(rmCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  [colorMap, rmMap].forEach((texture) => {
    texture.anisotropy = anisotropy;
    texture.repeat.set(1 / BOARD, 1 / BOARD);
    texture.offset.set(0.5, 0.5);
  });
  const markCanvas = canvas(small ? 512 : 1024);
  const markMap = new THREE.CanvasTexture(markCanvas);
  markMap.colorSpace = THREE.SRGBColorSpace;
  markMap.anisotropy = anisotropy;
  function paint() {
    paintBoard(colorCanvas.getContext("2d"), COLOR, traces, true);
    paintBoard(rmCanvas.getContext("2d"), RM, traces, false);
    paintMarking(markCanvas.getContext("2d"), markCanvas.width);
    colorMap.needsUpdate = true;
    rmMap.needsUpdate = true;
    markMap.needsUpdate = true;
  }
  // วาดลายจริงตอนเตรียมตัวท้ายฟังก์ชัน (รอฟอนต์ก่อน จะได้วาดครั้งเดียว)

  const rig = new THREE.Group();
  const boardGroup = new THREE.Group();
  const chipGroup = new THREE.Group();
  rig.add(boardGroup);
  boardGroup.add(chipGroup);
  scene.add(rig);

  const boardGeometry = new THREE.ExtrudeGeometry(roundedRect(BOARD, BOARD, 0.42), {
    depth: THICK - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 10
  });
  boardGeometry.rotateX(-Math.PI / 2);
  boardGeometry.translate(0, -(THICK - 0.02), 0);
  const top = new THREE.MeshPhysicalMaterial({
    map: colorMap, roughnessMap: rmMap, metalnessMap: rmMap, roughness: 1, metalness: 1, clearcoat: 0.55, clearcoatRoughness: 0.32
  });
  const edge = new THREE.MeshStandardMaterial({ color: 0xd6c69a, roughness: 0.62 });
  boardGroup.add(new THREE.Mesh(boardGeometry, [top, edge]));

  const metal = new THREE.MeshStandardMaterial({ color: 0xe4e7ec, metalness: 1, roughness: 0.26 });
  const brushed = new THREE.MeshStandardMaterial({ color: 0xd2d6dc, metalness: 1, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.7 });

  // ตัวชิป ขา และลายสลัก
  const body = new THREE.Mesh(new RoundedBoxGeometry(CHIP, 0.3, CHIP, 4, 0.05), new THREE.MeshPhysicalMaterial({
    color: 0x16181d, roughness: 0.5, metalness: 0, clearcoat: 0.85, clearcoatRoughness: 0.26
  }));
  body.position.y = 0.2;
  const marking = new THREE.Mesh(new THREE.PlaneGeometry(CHIP * 0.9, CHIP * 0.9), new THREE.MeshStandardMaterial({
    map: markMap, transparent: true, roughness: 0.78, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
  }));
  marking.rotation.x = -Math.PI / 2;
  marking.position.y = 0.352;
  const pins = new THREE.InstancedMesh(pinGeometry(), metal, PINS * 4);
  const turn = new THREE.Matrix4();
  const shift = new THREE.Matrix4();
  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((angle, s) => {
    for (let i = 0; i < PINS; i++) {
      const o = (i - (PINS - 1) / 2) * PITCH;
      pins.setMatrixAt(s * PINS + i, turn.makeRotationY(angle).multiply(shift.makeTranslation(CHIP / 2 - 0.02, 0, o)));
    }
  });
  chipGroup.add(body, marking, pins);

  // ชิ้นส่วนเล็ก: แต่ละชิ้นตกลงมาวางตอนประกอบ
  const parts = [];
  const addPart = (object, x, z, delay) => {
    object.position.set(x, 0, z);
    boardGroup.add(object);
    parts.push({ object, delay });
  };
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xb8936a, roughness: 0.6 });
  PARTS.caps.forEach(([x, z, angle], i) => {
    const cap = new THREE.Group();
    const middle = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.12, 0.12, 2, 0.02), ceramic);
    middle.position.y = 0.065;
    const ends = [-0.1, 0.1].map((dx) => {
      const end = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.13, 0.13, 2, 0.02), metal);
      end.position.set(dx, 0.065, 0);
      return end;
    });
    cap.add(middle, ...ends);
    cap.rotation.y = -angle;
    addPart(cap, x, z, 0.3 + i * 0.06);
  });
  const crystal = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.2, 0.36, 3, 0.07), brushed);
  crystal.position.y = 0.1;
  const crystalGroup = new THREE.Group();
  crystalGroup.add(crystal);
  addPart(crystalGroup, PARTS.crystal[0], PARTS.crystal[1], 0.42);

  const usb = new THREE.Group();
  const shell = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.24, 0.8, 4, 0.1), metal);
  shell.position.y = 0.12;
  const mouth = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.1, 0.62, 2, 0.02), dark);
  mouth.position.set(-0.3, 0.12, 0);
  usb.add(shell, mouth);
  addPart(usb, PARTS.usb[0], PARTS.usb[1], 0.5);

  const glow = glowTexture();
  const led = new THREE.Group();
  const ledBody = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.08, 0.13, 2, 0.02), new THREE.MeshStandardMaterial({ color: 0xf2f3ef, roughness: 0.35 }));
  ledBody.position.y = 0.04;
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.09), new THREE.MeshStandardMaterial({ color: 0xff2d47, emissive: 0xff2d47, emissiveIntensity: 2 }));
  lens.position.y = 0.085;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff4d63, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  halo.position.y = 0.12;
  halo.scale.setScalar(0.75);
  led.add(ledBody, lens, halo);
  addPart(led, PARTS.led[0], PARTS.led[1], 0.56);
  // แสงใต้ชิปตอนแยกชิ้นส่วน
  const core = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), new THREE.MeshBasicMaterial({ map: glow, color: 0xff2d47, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
  core.rotation.x = -Math.PI / 2;
  core.position.y = 0.02;
  boardGroup.add(core);

  // ข้อมูลวิ่งไปตามลายทองแดง: จุดเรืองแสงพร้อมหาง
  const routes = traces.filter((trace) => trace.points.length > 2).map((trace) => {
    const pts = trace.points.map(([x, z]) => new THREE.Vector3(x, 0.012, z));
    const lengths = [0];
    for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + pts[i].distanceTo(pts[i - 1]));
    return { pts, lengths, total: lengths[lengths.length - 1] };
  });
  const rnd = seeded(31);
  const COUNT = small ? 16 : 28;
  const TRAIL = 6;
  const pulses = Array.from({ length: COUNT }, () => ({ route: routes[Math.floor(rnd() * routes.length)], s: -rnd() * 4, speed: 1.1 + rnd() * 1.1, out: rnd() < 0.6 }));
  const trails = Array.from({ length: TRAIL }, (_, k) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: glow, color: k === 0 ? 0xffd3d9 : 0xff3b55, size: 0.34 * (1 - k / (TRAIL + 1)), transparent: true,
      opacity: 1 - k / TRAIL * 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    }));
    points.frustumCulled = false;
    boardGroup.add(points);
    return points;
  });
  const spot = new THREE.Vector3();
  function pointOn(route, distance, out) {
    const d = out ? distance : route.total - distance;
    let i = 1;
    while (i < route.lengths.length - 1 && route.lengths[i] < d) i++;
    const span = route.lengths[i] - route.lengths[i - 1] || 1;
    return spot.lerpVectors(route.pts[i - 1], route.pts[i], (d - route.lengths[i - 1]) / span);
  }
  function movePulses(dt, fade) {
    trails.forEach((points, k) => {
      const array = points.geometry.attributes.position.array;
      pulses.forEach((pulse, i) => {
        if (k === 0) {
          pulse.s += dt * pulse.speed;
          if (pulse.s > pulse.route.total + 1.5) {
            pulse.route = routes[Math.floor(rnd() * routes.length)];
            pulse.s = -rnd() * 2.5;
            pulse.out = rnd() < 0.6;
          }
        }
        const d = pulse.s - k * 0.075;
        const inside = fade > 0 && d >= 0 && d <= pulse.route.total;
        const p = inside ? pointOn(pulse.route, d, pulse.out) : spot.set(0, -50, 0);
        array[i * 3] = p.x;
        array[i * 3 + 1] = p.y;
        array[i * 3 + 2] = p.z;
      });
      points.geometry.attributes.position.needsUpdate = true;
      points.material.opacity = (1 - (k / TRAIL) * 0.85) * fade;
    });
  }

  // เงานุ่มๆ บนพื้น (อยู่กับที่ ตัวแผงลอยอยู่เหนือมัน)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(BOARD * 1.45, BOARD * 1.45), new THREE.MeshBasicMaterial({
    map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0, toneMapped: false
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.95;
  scene.add(shadow);

  /* ---------- กล้อง ---------- */
  let distance = 30;
  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const vertical = THREE.MathUtils.degToRad(camera.fov);
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
    // เผื่อที่ให้แผงที่เอียงไปมาและเงาบนพื้น ไม่ให้ชนขอบภาพ
    distance = (5.3 / Math.sin(Math.min(vertical, horizontal) / 2)) * 0.97;
    const elevation = THREE.MathUtils.degToRad(36);
    const azimuth = THREE.MathUtils.degToRad(30);
    camera.position.set(Math.sin(azimuth) * Math.cos(elevation) * distance, Math.sin(elevation) * distance, Math.cos(azimuth) * Math.cos(elevation) * distance);
    camera.lookAt(0, -0.35, 0);
    camera.updateProjectionMatrix();
    requestRender();
  }

  /* ---------- ประกอบชิ้นส่วน ---------- */
  const wrap = stage.closest(".stage-wrap");
  let assembleAt = null;
  const assemble = () => { if (assembleAt === null) assembleAt = performance.now(); requestRender(); };
  const waitingForAgents = () => wrap?.dataset.b === "0";
  document.addEventListener("agents:placed", assemble);
  document.addEventListener("agents:done", assemble);
  document.addEventListener("agents:start", () => {
    if (waitingForAgents()) assembleAt = null;
  });
  // เผื่อเคอร์เซอร์ไม่มาวางสักที: ประกอบเองหลัง 9 วินาที
  setTimeout(assemble, 9000);

  function pose(seconds) {
    const a = still ? 99 : seconds;
    const base = easeOut(clamp(a / 0.6, 0, 1));
    boardGroup.visible = a > 0;
    boardGroup.position.y = -1.7 * (1 - base);
    boardGroup.rotation.x = 0.5 * (1 - base);
    boardGroup.rotation.y = -0.35 * (1 - base);
    parts.forEach(({ object, delay }) => {
      const p = easeOut(clamp((a - delay) / 0.4, 0, 1));
      object.visible = p > 0;
      object.position.y = 2.2 * (1 - p);
    });
    const c = clamp((a - 0.72) / 0.62, 0, 1);
    chipGroup.visible = c > 0;
    chipGroup.position.y = 3.4 * (1 - easeOut(c));
    chipGroup.rotation.y = (1 - easeOut(c)) * Math.PI * 0.55;
    shadow.material.opacity = 0.75 * base;
    return clamp((a - 1.3) / 0.5, 0, 1); // ข้อมูลเริ่มวิ่งหลังชิปลงที่
  }

  /* ---------- เมาส์และการเลื่อน ---------- */
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  let lift = 0;
  if (!still) {
    addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      look.tx = (event.clientX / innerWidth) * 2 - 1;
      look.ty = (event.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    document.addEventListener("pointerleave", () => { look.tx = look.ty = 0; });
  }
  /* ---------- ลากหมุน / กดแยกชิ้นส่วน ---------- */
  const TURN = Math.PI * 2;
  const hand = { down: false, moved: 0, x: 0, y: 0, spin: 0, v: 0, tilt: 0, at: -1e9 };
  let apart = 0;
  let apartGoal = 0;
  const button = document.getElementById("chip-btn");
  function toggle() {
    apartGoal = apartGoal ? 0 : 1;
    if (still) apart = apartGoal;
    button?.setAttribute("aria-pressed", String(apartGoal === 1));
    if (button) button.textContent = apartGoal ? "กดประกอบกลับ · ลากเพื่อหมุน" : "กดแยกชิ้นส่วน · ลากเพื่อหมุน";
    requestRender();
  }
  button?.addEventListener("click", toggle);
  stage.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    Object.assign(hand, { down: true, moved: 0, x: event.clientX, y: event.clientY, v: 0 });
    stage.setPointerCapture(event.pointerId);
    stage.classList.add("dragging");
  });
  stage.addEventListener("pointermove", (event) => {
    if (!hand.down) return;
    const dx = event.clientX - hand.x;
    const dy = event.clientY - hand.y;
    hand.x = event.clientX;
    hand.y = event.clientY;
    hand.moved += Math.abs(dx) + Math.abs(dy);
    if (hand.moved < 6) return; // มือสั่นนิดเดียวยังนับเป็นกด
    hand.spin += dx * 0.011;
    hand.v = dx * 0.011 * 60;
    hand.tilt = clamp(hand.tilt + dy * 0.006, -0.45, 0.5);
    hand.at = performance.now();
    requestRender();
  });
  const drop = (event) => {
    if (!hand.down) return;
    hand.down = false;
    hand.v = clamp(performance.now() - hand.at > 80 ? 0 : hand.v, -9, 9);
    stage.classList.remove("dragging");
    if (event.type === "pointerup" && hand.moved < 6) toggle();
  };
  stage.addEventListener("pointerup", drop);
  stage.addEventListener("pointercancel", drop);
  // ปล่อยแล้วหมุนต่อด้วยแรงเหวี่ยง สักพักค่อยหันกลับด้านหน้า
  function swing(dt, now) {
    if (hand.down) return;
    hand.spin += hand.v * dt;
    hand.v *= Math.exp(-dt * 2.2);
    if (now - hand.at < 2200) return;
    const k = 1 - Math.exp(-dt * 2.4);
    hand.spin += (Math.round(hand.spin / TURN) * TURN - hand.spin) * k;
    hand.tilt -= hand.tilt * k;
  }
  function scrollLift() {
    const box = stage.getBoundingClientRect();
    return clamp(-box.top / Math.max(1, box.height * 0.85), 0, 1);
  }

  /* ---------- วาด ---------- */
  let ready = false; // ยังไม่วาดจนกว่าเชดเดอร์ทุกตัวจะพร้อม (ไม่ให้หน้าเว็บค้างกลางแอนิเมชัน)
  let visible = false;
  let raf = 0;
  let last = 0;
  let clock = 0;
  function draw(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    clock += dt;
    const seconds = assembleAt === null ? 0 : (now - assembleAt) / 1000;
    const fade = pose(seconds);
    if (!still) {
      swing(dt, now);
      apart += (apartGoal - apart) * (1 - Math.exp(-dt * 5.5));
      look.x += (look.tx - look.x) * 0.05;
      look.y += (look.ty - look.y) * 0.05;
      lift += (scrollLift() - lift) * 0.12;
      rig.rotation.y = Math.sin(clock * 0.21) * 0.13 + look.x * 0.2 + hand.spin;
      rig.rotation.x = look.y * 0.08 + lift * 0.35 + hand.tilt;
      rig.position.y = Math.sin(clock * 0.75) * 0.07;
      chipGroup.position.y += lift * 1.25;
      sweep.position.set(Math.cos(clock * 0.45) * 2.4, 1.9, Math.sin(clock * 0.45) * 2.4);
      sweep.intensity = 9 * fade;
      halo.material.opacity = fade * (0.55 + 0.45 * Math.max(0, Math.sin(clock * 2.6)));
      movePulses(dt * (1 + apart * 1.4), fade);
      shadow.scale.setScalar(1 - rig.position.y * 0.15);
    } else {
      rig.rotation.set(hand.tilt, hand.spin, 0);
      halo.material.opacity = 0.9;
      movePulses(0.6, 1);
    }
    // แยกชิ้นส่วน: ชิปลอยสูงสุด ชิ้นเล็กลอยลดหลั่นกัน แผงจมลงเล็กน้อยให้อยู่กลางภาพ
    if (apart > 0.001) {
      chipGroup.position.y += apart * (2.15 + Math.sin(clock * 1.3) * 0.06);
      chipGroup.rotation.y += apart * 0.35;
      parts.forEach(({ object }, i) => { object.position.y += apart * (0.55 + (i % 3) * 0.3 + Math.sin(clock * 1.5 + i) * 0.05); });
      boardGroup.position.y -= apart * 0.9;
    }
    core.material.opacity = apart * 0.8;
    lens.material.emissiveIntensity = 0.6 + 1.6 * fade;
    renderer.render(scene, camera);
    if (!still && visible && !document.hidden) raf = requestAnimationFrame(draw);
  }
  function requestRender() {
    if (ready && !raf) raf = requestAnimationFrame(draw);
  }

  new ResizeObserver(resize).observe(stage);
  resize();
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    // ไม่มีเคอร์เซอร์มาวาง: ประกอบตอนเห็นฉากครั้งแรก
    if (visible && !waitingForAgents()) assemble();
    if (visible) {
      last = 0;
      requestRender();
    }
  }, { rootMargin: "-60px 0px 0px 0px" }).observe(stage);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && visible) {
      last = 0;
      requestRender();
    }
  });
  if (still) addEventListener("scroll", requestRender, { passive: true });

  /* ---------- เตรียมตัวก่อนเริ่มเล่น (ระหว่างที่เคอร์เซอร์สแกนหน้า) ----------
     1) การ์ดจอคอมไพล์เชดเดอร์ไปเงียบๆ ไม่บล็อกหน้าเว็บ  2) รอฟอนต์ไม่เกิน 1.2 วิ แล้ววาดลายแผงครั้งเดียว
     3) วาดครบทุกชิ้นหนึ่งรอบ ให้ส่งเท็กซ์เจอร์และเตรียมเชดเดอร์ไว้ก่อน ไม่ไปสะดุดตอนชิปประกอบ */
  const fontReady = document.fonts ? document.fonts.load(`700 40px ${FONT}`).catch(() => {}) : Promise.resolve();
  const warm = () => {
    try {
      const fontOk = !document.fonts || document.fonts.check(`700 40px ${FONT}`);
      paint();
      if (!fontOk) fontReady.then(() => { paint(); requestRender(); }); // ฟอนต์มาช้า: วาดตัวอักษรใหม่ทีหลัง
      pose(99);
      renderer.render(scene, camera);
      ready = true;
      if (assembleAt !== null) assembleAt = performance.now(); // ยังไม่เคยวาด: เริ่มนับการประกอบใหม่
      draw(performance.now()); // วาดท่าจริงทับในงานเดียวกัน ภาพตอนอุ่นเครื่องจึงไม่โผล่ให้เห็น
    } catch (error) {
      fail(error);
    } finally {
      // บอก agents.js ว่าเริ่มสร้างหน้าได้แล้ว
      root.classList.add("ready-3d");
      document.dispatchEvent(new CustomEvent("net3d:ready"));
    }
  };
  Promise.all([
    renderer.compileAsync(scene, camera).catch(() => {}),
    Promise.race([screenReady(), new Promise((resolve) => setTimeout(resolve, 1500))]),
    Promise.race([fontReady, new Promise((resolve) => setTimeout(resolve, 1200))])
  ]).then(warm);
}

/* ---------- จอคอม 3D ในส่วน Projects (screen3d.js) ---------- */
let screenJob = null;
// พังแค่จอนี้: ส่วน Projects กลับไปใช้รูปใหญ่ ชิปส่วนหัวยังอยู่
function screenReady() {
  const place = document.getElementById("screen");
  const features = [...document.querySelectorAll(".feature")];
  if (screenJob || !place || !features.length || !root.classList.contains("want-screen")) return screenJob || Promise.resolve();
  try {
    screenJob = startScreen(place, features, still);
  } catch (error) {
    screenJob = Promise.reject(error);
  }
  screenJob = screenJob.catch((error) => {
    root.classList.remove("want-screen");
    console.warn("จอ 3D ใช้งานไม่ได้", error);
  });
  return screenJob;
}
// เปิดมาตอนหน้าต่างแคบแล้วค่อยขยาย
matchMedia("(min-width: 961px)").addEventListener("change", (event) => {
  if (!event.matches || screenJob || !root.classList.contains("ready-3d") || !root.classList.contains("want-3d")) return;
  root.classList.add("want-screen");
  screenReady();
});

/* ---------- เริ่ม ---------- */
const stage = document.getElementById("stage");
// ไม่มี WebGL หรือพังกลางทาง: กลับไปใช้หน้าแบบมีรูปโปรไฟล์ใหญ่
function fail(error) {
  root.classList.remove("want-3d", "has-3d");
  stage.replaceChildren();
  console.warn("3D ใช้งานไม่ได้", error);
}
if (stage && root.classList.contains("want-3d")) {
  root.classList.add("has-3d"); // บอกสคริปต์ส่วนหัวว่าฉาก 3D กำลังมา
  // ให้หน้าเว็บ (และเคอร์เซอร์ช่วงสแกน) ขึ้นจอก่อน แล้วค่อยทำงานหนัก
  requestAnimationFrame(() => setTimeout(() => {
    try {
      startChip(stage);
    } catch (error) {
      fail(error);
    }
  }, 0));
}
