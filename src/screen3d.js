/* จอคอม 3D ในส่วน Projects (เฉพาะจอกว้างตั้งแต่ 961px)
   - จออยู่กับที่ข้างเรื่องของงานเด่น เลื่อนถึงงานไหน จอหันแล้วกวาดเปลี่ยนเป็นรูปของงานนั้น
   - รูปบนจอมาจาก <img> ใน .shot ของแต่ละงาน เปลี่ยนรูปหรือเพิ่มงานใน index.html ได้เลย
   - ใช้ไม่ได้ (ไม่มี WebGL, จอแคบ): CSS กลับไปโชว์รูปใหญ่สลับซ้ายขวาแบบเดิม */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = (p) => p * p * (3 - 2 * p);

/* ---------- ขนาด (หน่วยในฉาก) ---------- */
const W = 6.5;
const H = 3.72;
const BEZEL = 0.085;
const RADIUS = 0.16;
const FLOOR = -2.92;
const YAW = [-0.36, 0.3, -0.3]; // มุมที่จอหันของแต่ละงาน (วนซ้ำถ้ามีมากกว่า 3)

const VERTEX = `
varying vec2 vPos;
void main() {
  vPos = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// ภาพบนจอ: กวาดจากรูป a ไปรูป b มีเส้นแสงแดงนำ และแสงสะท้อนบนกระจกที่เลื่อนตามมุมหัน
const FRAGMENT = `
uniform sampler2D a;
uniform sampler2D b;
uniform float wipe;
uniform float power;
uniform float sheen;
uniform vec2 area;
varying vec2 vPos;
void main() {
  vec2 q = abs(vPos) - area + 0.07;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.07;
  float inside = 1.0 - smoothstep(-fwidth(d), fwidth(d), d);
  vec2 uv = vPos / (area * 2.0) + 0.5;
  float edge = mix(-0.15, 1.15, wipe);
  float next = 1.0 - smoothstep(edge - 0.06, edge + 0.06, uv.x);
  vec3 image = mix(texture2D(a, uv).rgb, texture2D(b, uv).rgb, next);
  image *= 0.9 * power;
  float line = exp(-pow((uv.x - edge) / 0.035, 2.0));
  image += vec3(1.0, 0.06, 0.12) * line * power;
  vec3 color = mix(vec3(0.0045, 0.003, 0.0035), image, inside);
  float s = uv.x + uv.y * 0.45 - sheen;
  color += vec3(0.045) * smoothstep(0.0, 0.02, s) * (1.0 - smoothstep(0.1, 0.5, s));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

function roundedRect(w, h, r) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0);
  shape.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2);
  shape.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI);
  shape.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}
function slab(w, h, r, depth, bevel) {
  const geometry = new THREE.ExtrudeGeometry(roundedRect(w - bevel * 2, h - bevel * 2, r), {
    depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 14
  });
  geometry.translate(0, 0, -depth / 2 + bevel);
  return geometry;
}
function softSpot(stops) {
  const el = document.createElement("canvas");
  el.width = el.height = 256;
  const ctx = el.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(el);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* คืน Promise ที่เสร็จเมื่อการ์ดจอพร้อมวาด (net3d.js รอก่อนปล่อยให้เคอร์เซอร์เริ่มสร้างหน้า) */
export function startScreen(stage, features, still) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  renderer.debug.checkShaderErrors = false;
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.appendChild(renderer.domElement);
  // การ์ดจอหลุดกลางทาง: กลับไปใช้แบบรูปใหญ่
  renderer.domElement.addEventListener("webglcontextlost", () => document.documentElement.classList.remove("want-screen"));

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.55;
  room.dispose();
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 80);
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-5, 6, 6);
  const rimLeft = new THREE.DirectionalLight(0xff3350, 3.2);
  rimLeft.position.set(-7, 1.5, -3);
  const rimRight = new THREE.DirectionalLight(0xff5c70, 2.6);
  rimRight.position.set(7, 3, -2.5);
  const spill = new THREE.PointLight(0xffffff, 0, 7, 1.6); // แสงจากจอตกลงบนขาตั้ง
  spill.position.set(0, -1.5, 1.7);
  scene.add(key, rimLeft, rimRight);

  /* ---------- จอ ---------- */
  const black = new THREE.MeshPhysicalMaterial({ color: 0x121013, metalness: 0.85, roughness: 0.34, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const red = new THREE.MeshPhysicalMaterial({ color: 0xc8213a, metalness: 0.75, roughness: 0.3, emissive: 0x5a0714, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const blank = new THREE.DataTexture(new Uint8Array([8, 5, 6, 255]), 1, 1);
  blank.needsUpdate = true;
  const uniforms = {
    a: { value: blank }, b: { value: blank }, wipe: { value: 0 }, power: { value: 0 }, sheen: { value: 0.4 },
    area: { value: new THREE.Vector2(W / 2 - BEZEL, H / 2 - BEZEL) }
  };
  const head = new THREE.Group(); // ส่วนที่หันได้
  const panel = new THREE.Mesh(slab(W + 0.06, H + 0.06, RADIUS, 0.13, 0.03), black);
  panel.position.z = -0.005;
  const frame = new THREE.Mesh(slab(W + 0.15, H + 0.15, RADIUS + 0.04, 0.07, 0.02), red); // ขอบแดงรอบจอ
  frame.position.z = -0.03;
  const bulge = new THREE.Mesh(new RoundedBoxGeometry(W * 0.5, H * 0.5, 0.26, 4, 0.1), black);
  bulge.position.z = -0.16;
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(W, H, RADIUS), 14), new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
  glass.position.z = 0.0625;
  head.add(panel, frame, bulge, glass, spill);

  // โลหะดำไล่แสง: ขาตั้งมืดใต้จอ ฐานสว่างตรงขอบหน้าเหมือนสะท้อนแสงจากจอ
  function shade(base) {
    const el = document.createElement("canvas");
    el.width = 8;
    el.height = 128;
    const ctx = el.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    (base ? [[0, "#000"], [0.45, "#0b090a"], [0.8, "#3a3336"], [1, "#6b5f62"]] : [[0, "#000"], [0.45, "#050405"], [1, "#4a4144"]]).forEach(([at, color]) => g.addColorStop(at, color));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 128);
    const map = new THREE.CanvasTexture(el);
    map.colorSpace = THREE.SRGBColorSpace;
    if (base) {
      // ฐานใช้พิกัดจริงของรูปทรง (กว้าง 2.3 ลึก 1.36)
      map.repeat.set(1 / 2.3, 1 / 1.36);
      map.offset.set(0.5, 0.5);
    }
    return new THREE.MeshPhysicalMaterial({ map, metalness: 0.55, roughness: 0.32, clearcoat: 0.25, clearcoatRoughness: 0.35, envMapIntensity: 0.4 });
  }
  const neck = new THREE.Mesh(new RoundedBoxGeometry(0.62, 2.1, 0.12, 4, 0.05), shade(false));
  neck.position.set(0, FLOOR + 1.06, -0.36);
  neck.rotation.x = 0.07;
  const foot = new THREE.Mesh(slab(2.3, 1.36, 0.3, 0.06, 0.02), [shade(true), black]);
  foot.rotation.x = -Math.PI / 2;
  foot.position.set(0, FLOOR + 0.045, 0);
  const trim = new THREE.Mesh(slab(2.34, 1.4, 0.31, 0.024, 0.008), red);
  trim.rotation.x = -Math.PI / 2;
  trim.position.set(0, FLOOR + 0.015, 0);
  const rig = new THREE.Group();
  rig.add(head, neck, foot, trim);
  scene.add(rig);

  // เงาใต้ขาตั้ง และแสงแดงจางๆ บนพื้น
  const flat = (w, d, map, options) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...options }));
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
    return mesh;
  };
  const shadow = flat(6.4, 4, softSpot([[0, "rgba(6,2,3,.95)"], [0.3, "rgba(6,2,3,.62)"], [0.6, "rgba(6,2,3,.2)"], [0.85, "rgba(6,2,3,.03)"], [1, "rgba(6,2,3,0)"]]));
  shadow.position.y = FLOOR - 0.01;
  const pool = flat(8.4, 5, softSpot([[0, "rgba(200,33,58,.55)"], [0.3, "rgba(200,33,58,.26)"], [0.6, "rgba(200,33,58,.07)"], [0.85, "rgba(200,33,58,.01)"], [1, "rgba(200,33,58,0)"]]), { blending: THREE.AdditiveBlending });
  pool.position.y = FLOOR - 0.02;

  /* ---------- รูปบนจอ ---------- */
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const slides = features.map((el, i) => ({ el, yaw: YAW[i % YAW.length], map: blank }));
  function loadImages() {
    const loader = new THREE.TextureLoader();
    slides.forEach((slide) => {
      loader.loadAsync(slide.el.querySelector(".shot img").src).then(async (texture) => {
        await texture.image.decode?.();
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = anisotropy;
        renderer.initTexture(texture);
        slide.map = texture;
        requestRender();
      }).catch((error) => {
        console.warn("รูปบนจอ 3D โหลดไม่ได้", error);
      });
    });
  }

  /* ---------- กล้อง ---------- */
  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const distance = Math.max(5.5 / 2 / t, 7.35 / 2 / (t * camera.aspect)) + 0.6;
    camera.position.set(0, 0.9, distance);
    camera.lookAt(0, -0.56, 0);
    camera.updateProjectionMatrix();
    requestRender();
  }

  /* ---------- เลื่อนถึงงานไหน ----------
     คืนตำแหน่งเป็นเลขทศนิยม เช่น 0.5 = กึ่งกลางระหว่างงานแรกกับงานที่สอง (นับเฉพาะงานที่โชว์อยู่) */
  let shown = slides;
  function where() {
    shown = slides.filter(({ el }) => !el.hidden);
    const box = stage.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    const centers = shown.map(({ el }) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2;
    });
    let at = 0;
    for (let i = 0; i < centers.length - 1; i++) {
      if (middle >= centers[i]) at = i + clamp((middle - centers[i]) / (centers[i + 1] - centers[i]), 0, 1);
    }
    return { at, enter: clamp((innerHeight * 1.02 - middle) / (innerHeight * 0.42), 0, 1) };
  }

  /* ---------- เมาส์ ---------- */
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!still) {
    addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      look.tx = (event.clientX / innerWidth) * 2 - 1;
      look.ty = (event.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
  }
  // กดที่จอ = เปิดรูปเต็มของงานที่โชว์อยู่
  stage.addEventListener("click", () => shown[Math.round(at)]?.el.querySelector(".shot").click());

  /* ---------- วาด ---------- */
  let ready = false;
  let visible = false;
  let raf = 0;
  let last = 0;
  let clock = 0;
  let at = 0;
  let enter = 0;
  function draw(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1;
    last = now;
    const goal = where();
    if (still) {
      at = Math.round(goal.at);
      enter = 1;
    } else {
      clock += Math.min(dt, 0.05);
      // เพิ่งเลื่อนมาเห็น (dt = 1) ให้ไปอยู่ตำแหน่งจริงทันที
      const k = 1 - Math.exp(-dt * 9);
      at += (goal.at - at) * k;
      enter += (goal.enter - enter) * k;
      look.x += (look.tx - look.x) * Math.min(1, dt * 3.5);
      look.y += (look.ty - look.y) * Math.min(1, dt * 3.5);
    }
    at = clamp(at, 0, Math.max(0, shown.length - 1));
    const i = Math.min(Math.floor(at), Math.max(0, shown.length - 2));
    const from = shown[i] || slides[0];
    const to = shown[i + 1] || from;
    const m = smooth(clamp((at - i - 0.28) / 0.44, 0, 1)); // ค้างที่แต่ละงานก่อน ค่อยเปลี่ยนช่วงกลาง
    const e = smooth(enter);
    uniforms.a.value = from.map;
    uniforms.b.value = to.map;
    uniforms.wipe.value = m;
    uniforms.power.value = smooth(clamp((enter - 0.45) / 0.4, 0, 1));
    spill.intensity = 5 * uniforms.power.value;
    const swing = Math.sin(m * Math.PI) * 0.3 * Math.sign(to.yaw - from.yaw || 1);
    head.rotation.y = lerp(from.yaw, to.yaw, m) + swing - (1 - e) * 0.75 + look.x * 0.09 + Math.sin(clock * 0.5) * 0.02;
    head.rotation.x = -0.02 + look.y * 0.035 + (1 - e) * 0.16 + Math.sin(m * Math.PI) * 0.05;
    neck.rotation.y = foot.rotation.z = trim.rotation.z = head.rotation.y * 0.35;
    uniforms.sheen.value = 0.62 + head.rotation.y * 1.5;
    rig.position.y = -(1 - e) * 1.1;
    shadow.material.opacity = e;
    pool.material.opacity = e * (0.75 + Math.sin(m * Math.PI) * 0.5);
    renderer.render(scene, camera);
    if (!still && visible && !document.hidden) raf = requestAnimationFrame(draw);
  }
  function requestRender() {
    if (ready && !raf && stage.clientWidth) raf = requestAnimationFrame(draw);
  }

  new ResizeObserver(resize).observe(stage);
  resize();
  const wake = () => {
    if (document.hidden || !visible) return;
    last = 0;
    requestRender();
  };
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    wake();
  }, { rootMargin: "80px 0px" }).observe(stage);
  document.addEventListener("visibilitychange", wake);
  if (still) addEventListener("scroll", requestRender, { passive: true });

  return renderer.compileAsync(scene, camera).catch(() => {}).then(() => {
    renderer.render(scene, camera); // วาดทิ้งหนึ่งรอบ ไม่ให้สะดุดตอนเลื่อนมาเห็นครั้งแรก
    ready = true;
    loadImages();
    requestRender();
  });
}
