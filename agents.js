/* เคอร์เซอร์หลายตัวช่วยกันสร้างหน้าเว็บ
   - สคริปต์ส่วนหัวใน index.html เป็นคนตัดสินว่าจะเล่นไหม (ทุกครั้งที่เปิดหรือรีโหลด ยกเว้นกดย้อนกลับมา) แล้วใส่คลาส building ไว้
   - เนื้อหาทั้งหมดอยู่ใน HTML ตั้งแต่แรก สคริปต์นี้แค่ซ่อนไว้แล้วค่อยๆ โชว์ทีละชิ้น
   - คอมพิวเตอร์: จอเลื่อนตามงานให้เอง (Touring) เลื่อนเมาส์หรือกดอะไรเมื่อไรก็หยุด
   - มือถือ: ไม่เลื่อนจอให้ เคอร์เซอร์สร้างเฉพาะส่วนที่อยู่บนจอ
   - ชิ้นที่อยู่บนจอนานเกิน 2 วินาที แตะ คลิก หรือกดคีย์ จะโผล่ทันที และกด Skip ได้ตลอด */
(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const touch = matchMedia("(hover: none), (pointer: coarse)").matches;
  const roomy = matchMedia("(min-width: 621px)").matches;
  const stage = document.getElementById("stage");

  // ชื่อเอเจนต์มาจากเครื่องมือที่ใช้จริงในหัวข้อ Skills
  const NAMES = ["ESP32", "MQTT", "PHP", "MySQL", "Python", "Ubuntu", "VPN", "Raspberry Pi", "Router", "PCB",
    "Apache", "MongoDB", "JavaScript", "TSX", "CSS", "HTML", "C++", "NumPy", "Wi-Fi AP", "Pandas"];
  const COLORS = ["#2563eb", "#e11d48", "#059669", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#ea580c", "#4f46e5", "#0d9488"];

  // ชิ้นที่ให้เอเจนต์สร้าง: pop = คลิกแล้วเด้งขึ้น, drag = ลากกรอบ, type = ปาดจากซ้ายไปขวา, para = ปาดจากบนลงล่าง
  const SPEC = [
    [".topbar .brand", "pop"], [".topbar nav a", "pop"],
    ["#home .status", "pop"], ["#home h1", "type"], ["#home .name-th", "type"], ["#home .role", "type"],
    ["#home .actions .btn", "pop"], [".me", "drag"], [".hero-word", "type"], [".stage-wrap", "drag"], [".chip-btn", "pop"], ["#home .bio", "para"],
    [".portrait", "drag"], [".portrait .facts > div", "pop"],
    ["main h2", "type"], [".lead", "para"],
    [".board", "drag"], [".layer-name", "pop"], [".node", "pop"], [".inspector", "drag"],
    [".sec-head .count", "pop"],
    [".screen", "drag"], [".feature", "drag"], [".feature .shot", "drag"], [".feature .num", "pop"], [".feature .meta", "pop"], [".feature h3", "type"], [".feature dl > div", "para"],
    [".others-head", "type"], [".row", "drag"], [".row-year", "pop"], [".row-main", "para"], [".row-side", "pop"],
    [".card", "drag"], [".card .meta", "pop"], [".card h3", "type"], [".card > p:not(.meta)", "para"],
    [".card .chips", "pop"], [".card .bullets", "para"],
    [".more .btn", "pop"], [".iso", "drag"],
    [".edu-card", "drag"], [".edu-card h3", "type"],
    [".contact", "drag"], [".contact > p", "para"], [".contact dl > div", "pop"],
    ["footer p", "pop"], ["footer .replay", "pop"]
  ];

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const rand = (low, high) => low + Math.random() * (high - low);
  function make(tag, className, parent) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (parent) parent.appendChild(el);
    return el;
  }

  /* ---------- การเคลื่อนไหว: เดินตามเวลาของเฟรม คูณความเร็วที่เลือกได้ ---------- */
  const ease = {
    inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
    in: (p) => p * p * p,
    line: (p) => p
  };
  const tweens = new Set();
  const tween = (ms, update, easing = ease.inOut) => new Promise((resolve) => tweens.add({ t: 0, d: Math.max(1, ms), update, easing, resolve }));
  const wait = (ms) => tween(ms, () => {});

  let phase = "idle"; // idle → scan → build → done → idle
  let speed = 1;
  let touring = false;
  let targets = [];
  let heroTargets = [];
  let agents = [];
  let built = 0;
  let layer = null;
  let scan = null;
  let hud = null;
  const ui = {};
  const running = new Set(); // แอนิเมชันโชว์ชิ้นงานที่กำลังเล่น
  let camY = 0;
  let setY = -1;
  let tourAt = 0;
  let startAt = 0;
  let activeMs = 0;
  let measuredAt = 0;
  let placedAt = 0; // เวลาที่วางกรอบฉาก 3D ลง (ชิปเริ่มประกอบ)
  let scanMs = 0;
  let scanX = 0;
  let scanY = 0;
  let last = 0;
  let hudTimer = 0;

  /* ---------- ชิ้นงาน ---------- */
  function collect() {
    const kinds = new Map();
    SPEC.forEach(([selector, kind]) => document.querySelectorAll(selector).forEach((el) => { if (!kinds.has(el)) kinds.set(el, kind); }));
    const list = [...kinds].map(([el, kind]) => ({ el, kind, state: 0, parent: null, x: 0, y: 0, w: 0, h: 0, tx: 0, tw: 0, seen: 0 }));
    list.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const byEl = new Map(list.map((t) => [t.el, t]));
    // ชิ้นที่อยู่ในกรอบ ต้องรอกรอบสร้างเสร็จก่อน
    list.forEach((t) => {
      for (let up = t.el.parentElement; up && !t.parent; up = up.parentElement) t.parent = byEl.get(up) || null;
    });
    return list;
  }

  // ตำแหน่งบนหน้า (ไม่ขึ้นกับการเลื่อนจอ) ส่วนแบบ type ใช้ขอบเขตของตัวอักษรจริง
  function measure(t) {
    const box = t.el.getBoundingClientRect();
    t.x = box.left + scrollX;
    t.y = box.top + scrollY;
    t.w = box.width;
    t.h = box.height;
    t.tx = t.x;
    t.tw = t.w;
    if (t.kind === "type") {
      // วัดจากตัวอักษรจริงทีละก้อน (หัวข้อที่มีบรรทัดย่อยแบบ block ไม่ทำให้กรอบยาวเต็มแถว)
      const walker = document.createTreeWalker(t.el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let left = Infinity;
      let right = -Infinity;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.data.trim()) continue;
        range.selectNodeContents(node);
        const text = range.getBoundingClientRect();
        if (!text.width) continue;
        left = Math.min(left, text.left);
        right = Math.max(right, text.right);
      }
      // ตัวอักษรที่ล้นกรอบ (เช่นแถบวิ่ง) นับแค่ส่วนที่อยู่ในกรอบ
      left = Math.max(left, box.left);
      right = Math.min(right, box.right);
      if (right > left) {
        t.tx = left + scrollX;
        t.tw = right - left;
      }
    }
    return box.width > 0 && box.height > 0;
  }
  function measureAll() {
    targets.forEach(measure);
    measuredAt = performance.now();
  }

  const FRAMES = {
    pop: () => [{ opacity: 0, scale: "0.6" }, { opacity: 1, scale: "1" }],
    drag: () => [{ opacity: 0, scale: "0.97" }, { opacity: 1, scale: "1" }],
    para: () => [{ clipPath: "inset(-6% -4% 100% -4%)" }, { clipPath: "inset(-6% -4% -6% -4%)" }],
    type: (t) => {
      const left = Math.max(0, t.tx - t.x);
      const right = t.x + t.w - (t.tx + t.tw);
      return [{ clipPath: `inset(-25% ${(t.w - left).toFixed(1)}px -25% -8px)` }, { clipPath: `inset(-25% ${(right - 10).toFixed(1)}px -25% -8px)` }];
    }
  };
  const EASING = { pop: "cubic-bezier(.34, 1.56, .64, 1)", drag: "cubic-bezier(.2, .8, .2, 1)", type: "linear", para: "linear" };

  // โชว์ชิ้นงาน: ms = 0 คือโชว์ทันทีไม่มีแอนิเมชัน
  function show(t, ms) {
    if (t.state === 2) return;
    t.state = 2;
    built++;
    t.el.dataset.b = "1";
    if (phase === "build" && ms !== 0 && t.el.animate) {
      const anim = t.el.animate(FRAMES[t.kind](t), { duration: ms || 300, easing: EASING[t.kind], fill: "backwards" });
      anim.playbackRate = speed;
      running.add(anim);
      const end = () => {
        running.delete(anim);
        if (t.el.dataset.b === "1") t.el.dataset.b = "2";
      };
      anim.onfinish = end;
      anim.oncancel = end;
    } else {
      t.el.dataset.b = "2";
    }
    // ฉาก 3D เริ่มประกอบชิปตอนที่กรอบของมันถูกวางลง
    if (stage && t.el.contains(stage)) {
      placedAt = performance.now();
      document.dispatchEvent(new CustomEvent("agents:placed"));
    }
  }

  // โชว์ทันที พร้อมกรอบทั้งหมดที่ครอบอยู่
  function showNow(t) {
    for (let up = t; up; up = up.parent) show(up, 0);
  }
  function showOnScreen() {
    if (phase !== "scan" && phase !== "build") return;
    const top = scrollY;
    const bottom = scrollY + innerHeight;
    targets.forEach((t) => { if (t.state !== 2 && t.y < bottom && t.y + t.h > top) showNow(t); });
  }

  /* ---------- เอเจนต์ ---------- */
  const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 2.2v17.6l4.7-4.5 3.1 6.9 3.3-1.5-3.1-6.8h6.6z"/></svg>';

  function spawn(index, count, cx, cy) {
    const node = make("div", "agent", layer);
    const color = COLORS[index % COLORS.length];
    node.style.setProperty("--c", color);
    node.style.setProperty("--i", index);
    node.innerHTML = ARROW;
    make("span", "agent-tag", node).textContent = NAMES[index % NAMES.length];
    const angle = (index / count) * Math.PI * 2;
    const radius = rand(70, 118);
    return { node, color, angle, radius, x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
  }
  function place(a) {
    a.node.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0)`;
  }

  // เดินแบบโค้งนิดๆ ให้ดูเหมือนคนขยับเมาส์
  function move(a, x, y, ms, straight) {
    if (phase !== "scan" && phase !== "build") return Promise.resolve();
    const x0 = a.x;
    const y0 = a.y;
    const dx = x - x0;
    const dy = y - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return Promise.resolve();
    const bend = straight ? 0 : rand(-0.22, 0.22) * Math.min(dist, 500);
    const nx = -dy / dist;
    const ny = dx / dist;
    return tween(ms ?? clamp(130 + dist * 0.26, 180, 540), (p) => {
      const arc = Math.sin(Math.PI * p) * bend;
      a.x = x0 + dx * p + nx * arc;
      a.y = y0 + dy * p + ny * arc;
    }, straight ? ease.line : ease.inOut);
  }

  // กรอบเลือกแบบโปรแกรมออกแบบ มีจุดจับที่มุม และป้ายขนาดตอนลาก
  function outline(a, x, y, w, h, badge) {
    const box = make("div", "sel", layer);
    box.style.setProperty("--c", a.color);
    box.innerHTML = "<i></i><i></i><i></i><i></i><b></b>";
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    box.badge = badge;
    resize(box, w, h);
    return box;
  }
  function resize(box, w, h) {
    box.style.width = `${Math.max(0, w)}px`;
    box.style.height = `${Math.max(0, h)}px`;
    if (box.badge) box.lastChild.textContent = `${Math.round(w)} × ${Math.round(h)}`;
  }
  function release(box) {
    box.classList.add("out");
    setTimeout(() => box.remove(), 300);
  }
  function click(a) {
    a.node.classList.add("press");
    const ring = make("div", "ripple", layer);
    ring.style.setProperty("--c", a.color);
    ring.style.translate = `${a.x.toFixed(1)}px ${a.y.toFixed(1)}px`;
    setTimeout(() => a.node.classList.remove("press"), 120);
    setTimeout(() => ring.remove(), 480);
  }

  async function build(a, t) {
    if (!measure(t)) {
      show(t, 0);
      return;
    }
    const fit = (x) => clamp(x, 8, root.clientWidth - 8);
    a.node.classList.add("busy");
    try {
      if (t.kind === "pop") {
        await move(a, fit(t.x + t.w * rand(0.3, 0.7)), t.y + t.h * rand(0.35, 0.75));
        if (t.state === 2 || phase !== "build") return;
        click(a);
        show(t);
        await wait(70);
      } else if (t.kind === "drag") {
        const x0 = fit(t.x);
        const x1 = fit(t.x + t.w);
        await move(a, x0, t.y);
        if (t.state === 2 || phase !== "build") return;
        a.node.classList.add("press");
        const box = outline(a, x0, t.y, 0, 0, true);
        await tween(clamp(Math.hypot(t.w, t.h) * 0.35, 240, 460), (p) => {
          a.x = x0 + (x1 - x0) * p;
          a.y = t.y + t.h * p;
          resize(box, a.x - x0, a.y - t.y);
        });
        a.node.classList.remove("press");
        show(t);
        await wait(90);
        release(box);
      } else {
        const line = t.kind === "type";
        const x0 = fit(line ? t.tx : t.x);
        const x1 = fit(line ? t.tx + t.tw : t.x + t.w);
        const y0 = line ? t.y + Math.min(t.h, 48) * 0.55 : t.y + 4;
        await move(a, x0, y0);
        if (t.state === 2 || phase !== "build") return;
        const box = outline(a, x0, t.y, x1 - x0, t.h, false);
        const ms = line ? clamp((x1 - x0) * 0.6, 200, 520) : clamp(t.h * 1.6 + 160, 240, 560);
        show(t, ms);
        await move(a, line ? x1 : fit(t.x + t.w * rand(0.55, 0.9)), line ? y0 : t.y + t.h - 4, ms, true);
        release(box);
      }
    } finally {
      a.node.classList.remove("busy", "press");
    }
  }

  // เลือกงานถัดไป: ต้องอยู่บนจอ (หรือในช่วงที่จอกำลังจะเลื่อนไปถึง) เรียงตามลำดับในหน้า แล้วเลือกชิ้นที่ใกล้ตัว
  function pick(a) {
    const top = touring ? camY : scrollY;
    const low = top - innerHeight * 0.1;
    const high = top + innerHeight * 1.2;
    let best = null;
    let bestScore = Infinity;
    let seen = 0;
    for (const t of targets) {
      if (t.state !== 0 || (t.parent && t.parent.state !== 2)) continue;
      if (t.y > high || t.y + t.h < low) continue;
      const score = Math.hypot(t.x - a.x, t.y - a.y) + seen * 160;
      if (score < bestScore) {
        best = t;
        bestScore = score;
      }
      if (++seen >= 8) break;
    }
    return best;
  }

  // ไม่มีงานบนจอ: กระจายตัวรอทางครึ่งล่างของจอ (งานใหม่จะเลื่อนขึ้นมาจากด้านล่าง)
  function idle(a) {
    const top = touring ? camY : scrollY;
    const low = top + innerHeight * 0.35;
    const high = top + innerHeight - 70;
    const x = clamp(a.x + rand(-150, 150), 24, root.clientWidth - 24);
    let y = a.y + rand(-40, 120);
    if (y < low || y > high) y = rand(low, high); // หลุดช่วงแล้วสุ่มจุดใหม่ ไม่ให้ไปกองเป็นแถวที่ขอบ
    return move(a, x, y, rand(240, 380));
  }

  async function work(a) {
    while (phase === "build") {
      const t = pick(a);
      if (!t) {
        await idle(a);
        continue;
      }
      t.state = 1;
      try {
        await build(a, t);
      } catch (error) {
        console.warn("agents", error);
      }
      if (t.state === 1) show(t, 0);
    }
  }

  /* ---------- จอเลื่อนตามงาน (Touring) ---------- */
  function tour(dt, now) {
    if (!tourAt) {
      if (heroTargets.some((t) => t.state === 0)) return;
      // ค้างที่ส่วนหัวแป๊บหนึ่ง ให้ชิปมีเวลาประกอบก่อนจอเลื่อนลง
      tourAt = Math.max(now + 300 / speed, placedAt + 1100 / speed);
    }
    if (now < tourAt) return;
    // จอตามชิ้นที่อยู่สูงสุดในหน้าที่ยังไม่มีใครรับ แต่ไม่เลื่อนจนชิ้นที่กำลังสร้างหลุดขอบบน
    let open = null;
    let busy = null;
    for (const t of targets) {
      if (t.state === 0 && (!open || t.y < open.y)) open = t;
      if (t.state === 1 && (!busy || t.y < busy.y)) busy = t;
    }
    const max = root.scrollHeight - innerHeight;
    let goal = open ? open.y - innerHeight * 0.3 : max;
    if (busy) goal = Math.min(goal, busy.y - Math.max(84, innerHeight * 0.2)); // ให้เห็นชิ้นที่กำลังสร้าง ไม่หลบใต้แถบเมนู
    goal = clamp(goal, camY, max);
    const k = 1 - Math.exp(-(dt * speed) / 200);
    camY = Math.min(goal, camY + Math.min((goal - camY) * k, 2 * dt * speed));
    const y = Math.round(camY);
    if (y !== setY) {
      setY = y;
      scrollTo({ top: y, behavior: "instant" });
    }
  }
  function stopTour() {
    if (!touring) return;
    touring = false;
    updateHud();
  }

  // กันจอว่าง: ชิ้นบนจอที่รอนานเกิน 2 วินาทีโผล่เอง, ชิ้นที่จอเลื่อนผ่านไปแล้วก็โผล่เอง
  function watch(now) {
    const top = scrollY;
    const bottom = scrollY + innerHeight;
    for (const t of targets) {
      if (t.state === 2) continue;
      if (touring) {
        if (t.y + t.h < top - 20) showNow(t);
        continue;
      }
      if (!(t.y < bottom - 40 && t.y + t.h > top + 40)) {
        t.seen = 0;
        continue;
      }
      if (!t.seen) t.seen = now;
      else if (now - t.seen > 2200 / speed) showNow(t);
    }
  }

  /* ---------- สแกนหน้า ----------
     ระหว่างรอฉาก 3D เตรียมตัว (ไม่เกิน 4.5 วิ; เครื่องปกติราว 1.5 วิ) เคอร์เซอร์ลอยอยู่รอบโลโก้ด้วย CSS ซึ่งไม่สะดุดแม้หน้าเว็บกำลังทำงานหนัก
     พร้อมแล้วค่อยหมุนรอบโลโก้ 0.45 วิ แล้วแยกย้ายไปสร้างหน้า */
  const ready3d = () => !root.classList.contains("want-3d") || root.classList.contains("ready-3d");
  function scanStep(dt) {
    if (!ready3d() && performance.now() - startAt < 4500) return;
    layer.classList.remove("waiting");
    scanMs += dt * speed;
    agents.forEach((a) => {
      const angle = a.angle + scanMs * 0.0033;
      const radius = a.radius * (1 + Math.sin(scanMs * 0.007) * 0.12);
      a.x = scanX + Math.cos(angle) * radius;
      a.y = scanY + Math.sin(angle) * radius;
    });
    if (scanMs >= 450) {
      phase = "build";
      scan.classList.add("gone");
      showHud("build");
      agents.forEach((a, i) => { wait(i * 18).then(() => work(a)); });
    }
  }

  /* ---------- วนเฟรม ---------- */
  function loop(now) {
    if (phase === "idle") return;
    requestAnimationFrame(loop);
    const dt = last ? Math.min(now - last, 50) : 16;
    last = now;
    try {
      tweens.forEach((tw) => {
        tw.t += dt * speed;
        const p = Math.min(1, tw.t / tw.d);
        tw.update(tw.easing(p), p);
        if (p >= 1) {
          tweens.delete(tw);
          tw.resolve();
        }
      });
      if (phase === "scan") scanStep(dt);
      agents.forEach(place);
      if (phase !== "build") return;
      activeMs += dt;
      if (now - measuredAt > 1000) measureAll();
      if (touring) tour(dt, now);
      watch(now);
      updateHud();
      if ((built >= targets.length && !running.size) || activeMs > 22000) finish();
    } catch (error) {
      console.warn("agents", error);
      finish();
    }
  }

  /* ---------- เริ่ม / จบ ---------- */
  function begin() {
    if (phase !== "idle") return;
    targets = collect().filter(measure);
    if (!targets.length) {
      root.classList.remove("building");
      return;
    }
    targets.forEach((t) => { t.el.dataset.b = "0"; });
    heroTargets = targets.filter((t) => t.el.closest("#home, .topbar"));
    root.classList.add("agents-on");
    root.classList.remove("building");
    document.dispatchEvent(new CustomEvent("agents:start"));

    phase = "scan";
    speed = 1;
    built = 0;
    activeMs = 0;
    tourAt = 0;
    placedAt = 0;
    last = 0;
    touring = !touch;
    camY = scrollY;
    setY = Math.round(scrollY);
    startAt = performance.now();
    measuredAt = startAt;

    layer = make("div", "agents-layer waiting", document.body);
    layer.setAttribute("aria-hidden", "true");
    scan = make("div", "agents-scan", document.body);
    scan.setAttribute("aria-hidden", "true");
    scan.innerHTML = '<svg><use href="#i-logo"/></svg>';
    if (!hud) makeHud();
    setSpeed(1);
    showHud("scan");

    const count = touch || !roomy ? 10 : 20;
    scanMs = 0;
    scanX = scrollX + innerWidth / 2;
    scanY = scrollY + innerHeight / 2;
    agents = Array.from({ length: count }, (_, i) => spawn(i, count, scanX, scanY));
    agents.forEach(place);
    requestAnimationFrame(loop);
  }

  function finish() {
    if (phase !== "scan" && phase !== "build") return;
    const skipped = built < targets.length;
    const toured = touring && !skipped;
    const seconds = (performance.now() - startAt) / 1000;
    phase = "done";
    touring = false;
    tweens.forEach((tw) => tw.resolve());
    tweens.clear();
    running.forEach((anim) => anim.finish());
    targets.forEach((t) => show(t, 0));
    scan?.classList.add("gone");
    showHud("done", seconds, skipped);
    scatter();
    setTimeout(cleanup, 900);
    document.dispatchEvent(new CustomEvent("agents:done"));
    // ดูจนจบทัวร์โดยไม่ได้แตะอะไร: พากลับขึ้นไปที่ส่วนหัว (ถ้าระหว่างนั้นคนดูเลื่อนเองก็ไม่ยุ่ง)
    if (toured) {
      const endY = scrollY;
      setTimeout(() => { if (phase === "idle" && Math.abs(scrollY - endY) < 4) scrollTo({ top: 0, behavior: "smooth" }); }, 1300);
    }
  }

  // จบงาน: เคอร์เซอร์กระจายออกนอกจอแล้วจางหาย
  function scatter() {
    const cx = scrollX + innerWidth / 2;
    const cy = scrollY + innerHeight / 2;
    const far = Math.hypot(innerWidth, innerHeight) * 0.75;
    agents.forEach((a) => {
      const angle = Math.atan2(a.y - cy, a.x - cx) + rand(-0.4, 0.4);
      const x0 = a.x;
      const y0 = a.y;
      const x1 = cx + Math.cos(angle) * far;
      const y1 = cy + Math.sin(angle) * far;
      tween(rand(520, 820), (p) => {
        a.x = x0 + (x1 - x0) * p;
        a.y = y0 + (y1 - y0) * p;
      }, ease.in);
    });
    layer?.classList.add("gone");
  }

  function cleanup() {
    phase = "idle";
    tweens.forEach((tw) => tw.resolve());
    tweens.clear();
    layer?.remove();
    scan?.remove();
    layer = null;
    scan = null;
    agents = [];
    targets.forEach((t) => t.el.removeAttribute("data-b"));
    root.classList.remove("agents-on", "agents-paused");
  }

  function replay() {
    if (phase !== "idle" || reduce.matches) return;
    scrollTo({ top: 0, behavior: "instant" });
    begin();
  }

  /* ---------- แถบสถานะด้านล่าง ---------- */
  function button(className, text, onClick) {
    const el = make("button", className, hud);
    el.type = "button";
    el.textContent = text;
    el.addEventListener("click", onClick);
    return el;
  }
  function makeHud() {
    hud = make("div", "agents-hud gone", document.body);
    hud.hidden = true;
    hud.lang = "en";
    hud.setAttribute("role", "group");
    hud.setAttribute("aria-label", "แอนิเมชันเคอร์เซอร์สร้างหน้าเว็บ");
    ui.faces = make("span", "hud-faces", hud);
    ui.faces.setAttribute("aria-hidden", "true");
    COLORS.slice(0, 3).forEach((color) => make("i", "", ui.faces).style.setProperty("--c", color));
    ui.text = make("span", "hud-text", hud);
    ui.bar = make("span", "hud-bar", hud);
    ui.bar.setAttribute("aria-hidden", "true");
    ui.fill = make("i", "", ui.bar);
    ui.tour = button("hud-tour", "Touring", () => {
      if (phase !== "build") return;
      if (touring) {
        stopTour();
      } else {
        touring = true;
        tourAt = 1;
        camY = scrollY;
        updateHud();
      }
    });
    ui.speed = button("hud-speed", "1×", () => setSpeed(speed >= 3 ? 1 : speed + 1));
    ui.skip = button("hud-skip", "Skip", finish);
    ui.replay = button("hud-replay", "Replay", () => {
      hideHud();
      replay();
    });
    ui.close = button("hud-close", "✕", hideHud);
    ui.close.setAttribute("aria-label", "Close");
    hud.addEventListener("pointerleave", () => { if (phase === "idle") hudTimer = setTimeout(hideHud, 1500); });
  }
  function setSpeed(next) {
    speed = next;
    running.forEach((anim) => { anim.playbackRate = speed; });
    if (!ui.speed) return;
    ui.speed.textContent = `${speed}×`;
    ui.speed.setAttribute("aria-label", `Speed ${speed}×`);
  }
  function showHud(mode, seconds, skipped) {
    clearTimeout(hudTimer);
    hud.hidden = false;
    requestAnimationFrame(() => hud.classList.remove("gone"));
    const working = mode !== "done";
    ui.bar.hidden = !working;
    ui.tour.hidden = mode !== "build" || touch;
    ui.speed.hidden = !working;
    ui.skip.hidden = !working;
    ui.replay.hidden = working;
    ui.close.hidden = working;
    if (mode === "scan") ui.text.textContent = "Scanning page…";
    if (mode === "build") updateHud();
    if (mode === "done") {
      ui.text.textContent = skipped ? `${agents.length} agents · skipped` : `Built by ${agents.length} agents in ${seconds.toFixed(1)}s`;
      hudTimer = setTimeout(() => { if (!hud.matches(":hover, :focus-within")) hideHud(); }, 6000);
    }
  }
  function updateHud() {
    if (!hud || phase !== "build") return;
    const text = `${agents.length} agents · ${built}/${targets.length} layers`;
    if (ui.text.textContent !== text) ui.text.textContent = text;
    ui.fill.style.transform = `scaleX(${(built / targets.length).toFixed(3)})`;
    const label = touring ? "Touring" : "Tour";
    if (ui.tour.textContent !== label) ui.tour.textContent = label;
    ui.tour.setAttribute("aria-pressed", String(touring));
  }
  function hideHud() {
    clearTimeout(hudTimer);
    if (!hud || hud.hidden) return;
    hud.classList.add("gone");
    setTimeout(() => { if (hud.classList.contains("gone")) hud.hidden = true; }, 400);
  }

  /* ---------- คนดูทำอะไรก็ตาม ให้เนื้อหาพร้อมใช้ก่อนเสมอ ---------- */
  addEventListener("wheel", stopTour, { passive: true });
  addEventListener("touchstart", stopTour, { passive: true });
  addEventListener("scroll", () => { if (touring && Math.abs(scrollY - setY) > 4) stopTour(); }, { passive: true });
  let press = null;
  addEventListener("pointerdown", (event) => {
    if ((phase !== "scan" && phase !== "build") || hud?.contains(event.target)) return;
    if (event.pointerType === "touch") {
      press = { x: event.clientX, y: event.clientY, time: event.timeStamp };
      return;
    }
    stopTour();
    showOnScreen();
  }, true);
  // แตะ (ไม่ใช่ปัด) ก่อน click จะทำงาน ของบนจอต้องโผล่ครบแล้ว
  addEventListener("pointerup", (event) => {
    if (!press || event.pointerType !== "touch") return;
    const tap = Math.hypot(event.clientX - press.x, event.clientY - press.y) < 12 && event.timeStamp - press.time < 600;
    press = null;
    if (tap) showOnScreen();
  }, true);
  addEventListener("keydown", (event) => {
    if ((phase !== "scan" && phase !== "build") || hud?.contains(event.target)) return;
    stopTour();
    showOnScreen();
  }, true);
  document.addEventListener("focusin", (event) => {
    if (phase !== "scan" && phase !== "build") return;
    targets.forEach((t) => { if (t.state !== 2 && t.el.contains(event.target)) showNow(t); });
  });
  // กดลิงก์ไปหัวข้อไหน แปลว่าอยากอ่านแล้ว: โชว์ทุกอย่าง
  document.addEventListener("click", (event) => {
    if ((phase === "scan" || phase === "build") && event.target.closest?.('a[href^="#"]')) finish();
  }, true);
  addEventListener("hashchange", finish);
  // กดย้อนกลับมาตอนที่ยังสร้างไม่เสร็จ (เบราว์เซอร์คืนหน้าเดิมจากหน่วยความจำ): โชว์ทุกอย่างเลย ไม่เล่นต่อ
  addEventListener("pageshow", (event) => { if (event.persisted) finish(); });
  reduce.addEventListener?.("change", () => { if (reduce.matches) finish(); });
  // สลับแท็บ: หยุดทั้งแอนิเมชันและตัวจับเวลาสำรองใน CSS ไว้ก่อน
  document.addEventListener("visibilitychange", () => {
    root.classList.toggle("agents-paused", document.hidden);
    last = 0;
  });
  addEventListener("resize", () => { if (phase === "build") measureAll(); });
  document.fonts?.ready.then(() => { if (phase === "build" || phase === "scan") measureAll(); });

  // ปุ่มดูอีกครั้งท้ายหน้า (ไม่มีให้ถ้าเครื่องตั้งค่าลดการเคลื่อนไหว)
  if (!reduce.matches) {
    const footer = document.querySelector("footer");
    if (footer) {
      const again = make("button", "replay", footer);
      again.type = "button";
      again.lang = "en";
      again.innerHTML = `${ARROW}Replay the build`;
      again.addEventListener("click", replay);
    }
  }

  // ให้ชุดทดสอบอ่านสถานะได้
  window.agentsState = () => ({ phase, built, total: targets.length, touring, speed, agents: agents.length });

  function start() {
    try {
      begin();
    } catch (error) {
      console.warn("agents", error);
      targets.forEach((t) => t.el.removeAttribute("data-b"));
      root.classList.remove("building", "agents-on");
    }
  }
  if (root.classList.contains("building")) {
    if (document.hidden) {
      // เปิดไว้ในแท็บเบื้องหลัง: รอให้คนเปิดมาดูจริงค่อยเริ่ม
      root.classList.remove("building");
      const go = () => {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", go);
        start();
      };
      document.addEventListener("visibilitychange", go);
    } else {
      start();
    }
  }
})();
