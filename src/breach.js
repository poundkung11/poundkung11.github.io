/* ฉากโดนแฮกเต็มจอ: ฝนโค้ด + หัวกะโหลก 3D จากอนุภาค + หน้าต่างเทอร์มินัล + ACCESS GRANTED
   หน้าตาอยู่ใน hackfx.css — แก้ไฟล์นี้แล้วต้อง build ใหม่ (ดูคำสั่งใน README.md) */
import * as THREE from "three";

// จังหวะของฉาก (มิลลิวินาที นับจากจอดำ)
const GRANTED_AT = 3200;
const EXPLODE_AT = 4150;
const DONE_AT = 4750;
const ASSEMBLE_MS = 1500;

const STAGES = ["BYPASSING FIREWALL", "CRACKING PASSWORD", "ESCALATING PRIVILEGES", "INJECTING PAYLOAD", "DECRYPTING PROFILE"];
const RAIN_CHARS = "01ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ#$%&*<>=+";

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const int = (max) => Math.floor(Math.random() * max);
const hex = (len) => Array.from({ length: len }, () => "0123456789ABCDEF"[int(16)]).join("");

/* ---------- ข้อความในหน้าต่าง (ข้อมูลสมมติทั้งหมด) ---------- */
const WINDOWS = [
  {
    title: "recon — port scan",
    line: () => pick([
      `${pick([22, 80, 443, 1883, 3306, 554, 8080])}/tcp  OPEN   ${pick(["ssh", "http", "https", "mqtt", "mysql", "rtsp"])}`,
      `Scanning 192.168.${int(255)}.${int(255)} ... up`,
      `TTL=${40 + int(88)}  latency ${(Math.random() * 9).toFixed(2)}ms`
    ])
  },
  {
    title: "crack — brute force",
    line: (t) => (t >= GRANTED_AT - 500
      ? "[+] KEY FOUND  ********"
      : `try ${hex(4)}-${hex(4)}-${hex(4)}  ✗ FAIL`)
  },
  {
    title: "memdump — /dev/mem",
    line: () => `0x${hex(6)}  ${Array.from({ length: 6 }, () => hex(2)).join(" ")}`
  },
  {
    title: "payload — uplink",
    line: () => pick([
      `[+] upload hacker.css  ${int(100)}%`,
      `[*] spawn shell pid=${1000 + int(8000)}`,
      `[!] IDS alert suppressed`,
      `[+] mount /profile  OK`,
      `[*] TX ${int(900) + 100} KB/s`
    ])
  }
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/* ---------- ฝนโค้ด 2D ---------- */
function createRain(canvas, color) {
  const g = canvas.getContext("2d");
  const SIZE = 16;
  let drops = [];
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    drops = Array.from({ length: Math.ceil(canvas.width / SIZE) }, () => -Math.random() * 30);
    // เติมให้เต็มจอตั้งแต่เฟรมแรก
    for (let i = 0; i < 26; i++) tick();
  }
  function tick() {
    g.fillStyle = "rgba(0,0,0,0.11)";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = `${SIZE}px monospace`;
    drops.forEach((y, x) => {
      g.fillStyle = Math.random() < 0.06 ? "#fff" : color();
      g.fillText(pick(RAIN_CHARS), x * SIZE, y * SIZE);
      drops[x] = y * SIZE > canvas.height && Math.random() > 0.9 ? 0 : y + 1;
    });
  }
  resize();
  return { tick, resize };
}

/* ---------- หัวกะโหลก 3D ---------- */
function drawSkull() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d", { willReadFrequently: true });
  const oval = (x, y, rx, ry, rot = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    g.fill();
  };
  const shape = (points) => {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  };

  g.fillStyle = "#fff";
  oval(128, 106, 94, 88);
  shape([[46, 135], [58, 174], [82, 183], [88, 228], [104, 240], [152, 240], [168, 228], [174, 183], [198, 174], [210, 135]]);

  g.globalCompositeOperation = "destination-out";
  oval(88, 130, 31, 25, 0.28);
  oval(168, 130, 31, 25, -0.28);
  shape([[128, 150], [111, 180], [123, 185], [128, 176], [133, 185], [145, 180]]);
  oval(43, 160, 15, 20);
  oval(213, 160, 15, 20);
  g.fillRect(91, 206, 74, 5);
  [106, 121, 135, 150].forEach((x) => g.fillRect(x - 2, 193, 4, 40));
  return g.getImageData(0, 0, 256, 256).data;
}

function createSkull(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  } catch (error) {
    console.warn("WebGL ใช้งานไม่ได้ ข้ามหัวกะโหลก 3D", error);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 80);

  const data = drawSkull();
  const filled = (x, y) => data[(y * 256 + x) * 4 + 3] > 128;
  const edge = [];
  const fill = [];
  const STEP = 3;
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      if (!filled(x, y)) continue;
      const isEdge = !filled(x - 3, y) || !filled(x + 3, y) || !filled(x, y - 3) || !filled(x, y + 3);
      if (!isEdge && (x % (STEP * 2) || y % (STEP * 2))) continue;
      const nx = (x - 128) / 104;
      const ny = (y - 120) / 128;
      const z = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny)) * 1.25;
      const px = (x - 128) / 50;
      const py = -(y - 128) / 50;
      (isEdge ? edge : fill).push(px, py, z);
      if (isEdge) edge.push(px, py, z - 0.35);
      else fill.push(px * 0.96, py * 0.96, -z * 0.8);
    }
  }

  const dot = document.createElement("canvas");
  dot.width = dot.height = 64;
  const d = dot.getContext("2d");
  const grad = d.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,.8)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  d.fillStyle = grad;
  d.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(dot);

  const skull = new THREE.Group();
  scene.add(skull);
  const material = (size, opacity) => new THREE.PointsMaterial({
    color: 0xff1744, size, opacity, map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const clouds = [[edge, material(0.105, 1)], [fill, material(0.075, 0.5)]].map(([list, mat]) => {
    const target = new Float32Array(list);
    // จุดเริ่มต้นกระจายรอบๆ แล้วค่อยพุ่งมาประกอบเป็นหัวกะโหลก
    const origin = new Float32Array(target.length);
    for (let i = 0; i < origin.length; i += 3) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(7 + Math.random() * 9);
      origin.set([v.x, v.y, v.z], i);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(origin.slice(), 3));
    skull.add(new THREE.Points(geometry, mat));
    return { target, origin, geometry, mat };
  });

  const eyes = [-0.8, 0.8].map((x) => {
    const eye = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, color: 0xff1744, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    eye.position.set(x, -0.05, 0.75);
    skull.add(eye);
    return eye;
  });

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // จอแนวตั้งต้องถอยกล้องออกให้กะโหลกไม่ล้นข้าง
    camera.position.z = Math.max(9.6, 6.2 / camera.aspect);
    camera.updateProjectionMatrix();
  }
  resize();

  return {
    resize,
    setColor(color) {
      clouds.forEach((c) => c.mat.color.set(color));
      eyes.forEach((eye) => eye.material.color.set(color));
    },
    draw(t) {
      const a = 1 - Math.pow(1 - Math.min(1, t / ASSEMBLE_MS), 3);
      const boom = Math.pow(Math.max(0, (t - EXPLODE_AT) / (DONE_AT - EXPLODE_AT + 300)), 2);
      // แถบกลิตช์เลื่อนซ้ายขวาเป็นช่วงๆ
      const glitching = t < GRANTED_AT && Math.sin(t / 130) > 0.82;
      const band = ((Math.floor(t / 90) * 1.7) % 5) - 2.5;
      clouds.forEach(({ target, origin, geometry }) => {
        const pos = geometry.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) {
          const shift = glitching && Math.abs(target[i + 1] - band) < 0.22 ? 0.45 : 0;
          const spread = 1 + boom * (2 + (i % 11) * 0.5);
          pos[i] = origin[i] + (target[i] * spread - origin[i]) * a + shift;
          pos[i + 1] = origin[i + 1] + (target[i + 1] * spread - origin[i + 1]) * a;
          pos[i + 2] = origin[i + 2] + (target[i + 2] - origin[i + 2]) * a + boom * (i % 17);
        }
        geometry.attributes.position.needsUpdate = true;
      });
      eyes.forEach((eye) => {
        eye.scale.setScalar(a * (0.75 + Math.sin(t / 90) * 0.18) * (1 + boom * 6));
      });
      skull.rotation.y = Math.sin(t / 620) * 0.5 * (1 - boom);
      skull.rotation.x = Math.sin(t / 900) * 0.08;
      skull.scale.setScalar(t > GRANTED_AT ? 1.08 : 1 + Math.sin(t / 160) * 0.012);
      renderer.render(scene, camera);
    },
    destroy() {
      clouds.forEach((c) => { c.geometry.dispose(); c.mat.dispose(); });
      texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}

/* ---------- ประกอบฉาก ---------- */
export function breach({ onDone }) {
  const root = el("div");
  root.id = "hx-breach";
  root.setAttribute("role", "status");
  root.setAttribute("aria-label", "กำลังโหลดโปรไฟล์");

  const rainCanvas = el("canvas", "hx-rain");
  const skullCanvas = el("canvas", "hx-skull");
  const top = el("div", "hx-top");
  const alarm = el("b", "", "⚠ SYSTEM BREACH");
  const clockText = el("span", "", "T+00.00");
  top.append(alarm, el("span", "hx-ip", "TRACE 203.0.113.66"), clockText);

  const panes = WINDOWS.map((config, i) => {
    const pane = el("div", `hx-win hx-w${i + 1}`);
    const body = el("pre");
    pane.append(el("header", "", config.title), body);
    return { pane, body, lines: [], line: config.line };
  });

  const hud = el("div", "hx-hud");
  const stage = el("div", "hx-stage", STAGES[0]);
  const percent = el("b", "", "0%");
  const track = el("div", "hx-track");
  const bar = el("i");
  track.appendChild(bar);
  hud.append(stage, percent, track);

  const granted = el("div", "hx-granted", "ACCESS GRANTED");
  granted.dataset.text = "ACCESS GRANTED";

  root.append(rainCanvas, skullCanvas, ...panes.map((p) => p.pane), top, hud, granted,
    el("div", "hx-skip", "คลิกหรือกดปุ่มใดก็ได้เพื่อข้าม"));
  document.documentElement.appendChild(root);

  let isGranted = false;
  const rain = createRain(rainCanvas, () => (isGranted ? "#00ff9c" : "#ff1744"));
  const skull = createSkull(skullCanvas);
  const started = performance.now();
  const elapsed = () => performance.now() - started;

  const feed = setInterval(() => {
    const t = elapsed();
    panes.forEach((p) => {
      p.lines.push(p.line(t));
      if (p.lines.length > 16) p.lines.shift();
      p.body.textContent = p.lines.join("\n");
    });
    const done = Math.min(1, t / (GRANTED_AT - 150));
    percent.textContent = `${Math.floor(done * 100)}%`;
    bar.style.transform = `scaleX(${done})`;
    stage.textContent = STAGES[Math.min(STAGES.length - 1, Math.floor(done * STAGES.length))];
    clockText.textContent = `T+${(t / 1000).toFixed(2).padStart(5, "0")}`;
  }, 65);

  let frame = 0;
  let lastRain = 0;
  const loop = (now) => {
    if (now - lastRain > 38) { rain.tick(); lastRain = now; }
    skull?.draw(elapsed());
    frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame(loop);

  const resize = () => { rain.resize(); skull?.resize(); };
  window.addEventListener("resize", resize);

  // ใช้ setTimeout คุมจังหวะ ฉากจะจบแน่นอนแม้เฟรมถูกหน่วง
  const timers = [
    setTimeout(() => {
      isGranted = true;
      root.classList.add("hx-ok");
      alarm.textContent = "✔ ROOT ACCESS";
      skull?.setColor(0x00ff9c);
    }, GRANTED_AT),
    setTimeout(onDone, DONE_AT)
  ];

  let closed = false;
  return {
    // ปิดแบบจอ CRT ดับ: ยุบเป็นเส้น แล้วหายเป็นจุด
    close() {
      if (closed) return;
      closed = true;
      timers.forEach(clearTimeout);
      clearInterval(feed);
      root.classList.add("hx-off");
      setTimeout(() => {
        cancelAnimationFrame(frame);
        window.removeEventListener("resize", resize);
        skull?.destroy();
        root.remove();
      }, 650);
    }
  };
}
