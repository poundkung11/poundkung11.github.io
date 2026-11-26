/* ลำดับฉาก: ข้อความดิบ → หน้าพัง → จอแฮกเต็มจอ → โปรไฟล์ 3D ค่อยๆ ขึ้น */
(() => {
  // ปรับจังหวะได้ที่นี่ (มิลลิวินาที) — จังหวะของจอแฮกเต็มจออยู่ใน src/breach.js
  const RAW_MS = 2000;
  const GLITCH_MS = 1500;

  const ALERTS = [
    "unauthorized access from 203.0.113.66",
    "firewall.service has stopped",
    "root password changed",
    "/profile is being encrypted",
    "kernel panic: stylesheet injected",
    "connection hijacked"
  ];
  const GLYPHS = "!<>-_\\/[]{}=+*^?#$%&01ｱｲｳｴｵｶｷｸ";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

  const timers = new Set();
  let done = false;
  let breachScene = null;
  let originals = [];
  const injected = [];

  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  history.scrollRestoration = "manual";
  document.getElementById("replay").addEventListener("click", () => {
    window.scrollTo(0, 0);
    // ตัด #hash ออกก่อน ไม่ให้เบราว์เซอร์กระโดดกลับไปกลางหน้า
    history.replaceState(null, "", location.pathname + location.search);
    location.reload();
  });

  /* ================= ฉาก 2: หน้าดิบพังเป็นชิ้นๆ ================= */
  function loadFonts() {
    if (document.querySelector('link[href*="fonts.googleapis"]')) return;
    // ไฟล์นี้มีแค่ @font-face จึงไม่เปลี่ยนหน้าดิบ แต่โหลดฟอนต์รอไว้ก่อนใช้
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700;800&family=Noto+Sans+Thai:wght@300;400;600&display=swap";
    link.onload = () => ["400 16px 'JetBrains Mono'", "800 16px 'JetBrains Mono'", "300 16px 'Noto Sans Thai'"]
      .forEach((font) => document.fonts.load(font));
    document.head.appendChild(link);
  }

  function textNodes() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.textContent.trim() && !n.parentElement.closest("script, noscript")
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT
    });
    const list = [];
    while (walker.nextNode()) list.push(walker.currentNode);
    return list;
  }

  // ของที่แปะระหว่างกลิตช์อยู่นอก body เพราะ transform ของ body ทำให้ position:fixed เพี้ยน
  function inject(className) {
    const el = document.createElement("div");
    el.className = className;
    el.setAttribute("aria-hidden", "true");
    document.documentElement.appendChild(el);
    injected.push(el);
    return el;
  }

  // สำเนาหน้าเว็บที่ถูกตัดเป็นแถบ แล้วเลื่อนเหลื่อมกัน
  function makeSlices() {
    const main = document.querySelector("main");
    const top = main.getBoundingClientRect().top;
    return Array.from({ length: 4 }, () => {
      const slice = inject("hx-slice");
      const copy = document.createElement("div");
      copy.innerHTML = main.innerHTML.replace(/\sid="[^"]*"/g, "");
      copy.style.top = `${top}px`;
      slice.appendChild(copy);
      slice.style.display = "none";
      return slice;
    });
  }

  function popup(index) {
    const box = inject("hx-pop");
    const head = document.createElement("header");
    head.textContent = "⚠ SECURITY ALERT";
    const body = document.createElement("p");
    body.textContent = ALERTS[index % ALERTS.length];
    box.append(head, body);
    const maxX = Math.max(0, window.innerWidth - box.offsetWidth - 16);
    const maxY = Math.max(0, window.innerHeight - box.offsetHeight - 16);
    box.style.left = `${8 + Math.random() * maxX}px`;
    box.style.top = `${8 + Math.random() * maxY}px`;
  }

  // แถบดำ/แดง ค่อยๆ กินจอจนมืด
  function block(progress) {
    const el = inject("hx-block");
    const big = progress > 0.65;
    el.style.cssText = `left:${Math.random() * 90 - 20}vw;top:${Math.random() * 100}vh;` +
      `width:${20 + Math.random() * (big ? 110 : 50)}vw;height:${big ? 6 + Math.random() * 16 : 1 + Math.random() * 4}vh;` +
      `background:${Math.random() < (big ? 0.88 : 0.35) ? "#000" : Math.random() < 0.7 ? "#ff1744" : "#00e5ff"}`;
  }

  function glitch() {
    loadFonts();
    originals = textNodes().map((node) => ({ node, text: node.textContent }));
    const slices = makeSlices();
    const started = performance.now();
    let popped = 0;

    const step = () => {
      const progress = Math.min(1, (performance.now() - started) / GLITCH_MS);

      originals.forEach(({ node, text }) => {
        if (Math.random() > 0.2 + progress * 0.7) return;
        node.textContent = text.replace(/\S/g, (ch) => (Math.random() < progress * 0.9 ? randomGlyph() : ch));
      });

      slices.forEach((slice) => {
        const show = Math.random() < 0.25 + progress * 0.6;
        slice.style.display = show ? "block" : "none";
        if (!show) return;
        const from = Math.random() * 90;
        const size = 2 + Math.random() * 12;
        slice.style.clipPath = `inset(${from}% 0 ${Math.max(0, 100 - from - size)}% 0)`;
        slice.style.transform = `translateX(${(Math.random() - 0.5) * (40 + progress * 220)}px)`;
        slice.style.filter = Math.random() < progress * 0.5 ? "invert(1)" : "none";
      });

      const shake = 3 + progress * 22;
      document.body.style.transform = `translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px) skewX(${(Math.random() - 0.5) * progress * 9}deg)`;
      document.body.style.textShadow = `${progress * 8}px 0 rgba(255,0,60,.8), ${-progress * 8}px 0 rgba(0,200,255,.8)`;

      while (popped < Math.floor(progress * ALERTS.length * 1.15) && popped < ALERTS.length) popup(popped++);
      if (progress > 0.25) {
        for (let i = 0; i < Math.round(progress * progress * 6); i++) block(progress);
      }

      if (progress < 1) later(step, 85);
      else takeover();
    };
    step();
  }

  function clearGlitch() {
    originals.forEach(({ node, text }) => { node.textContent = text; });
    originals = [];
    injected.splice(0).forEach((el) => el.remove());
    document.body.removeAttribute("style");
  }

  /* ================= ฉาก 3: จอแฮกเต็มจอ ================= */
  function takeover() {
    if (!window.HackerScene) { reveal(); return; }
    breachScene = window.HackerScene.breach({ onDone: reveal });
    clearGlitch();
  }

  /* ================= ฉาก 4: โปรไฟล์ 3D ================= */
  function decrypt(el) {
    const text = el.textContent;
    let shown = 0;
    el.setAttribute("aria-label", text);
    const tick = () => {
      shown += Math.max(1, text.length / 22);
      el.textContent = [...text]
        .map((ch, i) => (i < shown || ch === " " ? ch : randomGlyph()))
        .join("");
      if (shown < text.length) setTimeout(tick, 35);
      else el.textContent = text;
    };
    tick();
  }

  function countUp(root) {
    root.querySelectorAll("[data-count]").forEach((el) => {
      const target = el.dataset.count;
      const decimals = (target.split(".")[1] || "").length;
      const started = performance.now();
      const tick = (now) => {
        const k = Math.max(0, Math.min(1, (now - started) / 1200));
        el.textContent = (Number(target) * (1 - Math.pow(1 - k, 3))).toFixed(decimals);
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function showOnScroll() {
    const items = document.querySelectorAll(".reveal");
    const observer = new IntersectionObserver((entries) => {
      let order = 0;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        observer.unobserve(el);
        setTimeout(() => {
          el.classList.add("in");
          if (el.hasAttribute("data-decrypt") && !reduceMotion) decrypt(el);
          if (!reduceMotion) countUp(el);
          // ลบคลาสหลังขึ้นเสร็จ เพื่อให้เอฟเฟกต์เอียง 3D ตอบสนองไว
          setTimeout(() => el.classList.remove("reveal", "in"), 1000);
        }, reduceMotion ? 0 : order++ * 140);
      });
    }, { threshold: 0.1 });
    items.forEach((el) => observer.observe(el));
  }

  // การ์ดเอียงตามเมาส์ ชั้นข้อความในการ์ดลอยขึ้นมาเป็นมิติ
  function enableTilt() {
    if (reduceMotion || !window.matchMedia("(pointer: fine)").matches) return;
    document.querySelectorAll(".tilt").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(800px) rotateX(${-y * 14}deg) rotateY(${x * 14}deg) translateZ(14px)`;
        card.style.setProperty("--mx", `${(x + 0.5) * 100}%`);
        card.style.setProperty("--my", `${(y + 0.5) * 100}%`);
      });
      card.addEventListener("pointerleave", () => { card.style.transform = ""; });
    });
  }

  // บัตรประจำตัวพลิก 3D
  function enableFlip() {
    const card = document.querySelector(".flip");
    const toggle = () => card.classList.toggle("flipped");
    card.addEventListener("click", toggle);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    });
  }

  // ทรงกลมสกิล 3D หมุนได้ ลากได้ และกดหมวดเพื่อไฮไลต์
  function skillSphere() {
    const sphere = document.getElementById("sphere");
    const items = [...sphere.children];
    const points = items.map((_, i) => {
      const y = 1 - ((i + 0.5) / items.length) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * Math.PI * (3 - Math.sqrt(5));
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
    let rx = 0.3;
    let ry = 0;
    let vx = 0;
    let vy = 0.004;
    let drag = null;
    let focus = null;
    let hover = null;
    let running = false;

    sphere.addEventListener("pointerdown", (e) => {
      drag = { x: e.clientX, y: e.clientY };
      sphere.setPointerCapture(e.pointerId);
    });
    sphere.addEventListener("pointermove", (e) => {
      if (!drag) return;
      vy = (e.clientX - drag.x) * 0.004;
      vx = -(e.clientY - drag.y) * 0.004;
      drag = { x: e.clientX, y: e.clientY };
    });
    ["pointerup", "pointercancel"].forEach((type) => sphere.addEventListener(type, () => { drag = null; }));

    const legend = [...document.querySelectorAll(".legend button")];
    const highlight = () => {
      const cat = hover || focus;
      items.forEach((li) => {
        li.classList.toggle("hit", li.dataset.cat === cat);
        li.classList.toggle("dim", Boolean(cat) && li.dataset.cat !== cat);
      });
      legend.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === focus)));
    };
    legend.forEach((button) => {
      button.addEventListener("click", () => { focus = focus === button.dataset.cat ? null : button.dataset.cat; highlight(); });
      button.addEventListener("pointerenter", () => { hover = button.dataset.cat; highlight(); });
      button.addEventListener("pointerleave", () => { hover = null; highlight(); });
    });

    function frame() {
      const radius = (sphere.clientWidth / 2) * 0.74;
      if (!drag) {
        vx += (0 - vx) * 0.04;
        vy += (0.004 - vy) * 0.04;
      }
      rx = Math.max(-1.2, Math.min(1.2, rx + vx));
      ry += vy;
      const [cx, sx, cy, sy] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry)];
      items.forEach((li, i) => {
        const [x, y, z] = points[i];
        const x1 = x * cy + z * sy;
        const z1 = -x * sy + z * cy;
        const y2 = y * cx - z1 * sx;
        const z2 = y * sx + z1 * cx;
        const depth = (z2 + 1) / 2;
        li.style.transform = `translate(-50%, -50%) translate3d(${x1 * radius}px, ${y2 * radius}px, 0) scale(${0.6 + depth * 0.55})`;
        li.style.opacity = String((0.2 + depth * 0.8) * (li.classList.contains("dim") ? 0.25 : 1));
        li.style.zIndex = String(Math.round(depth * 100));
      });
      if (running && !reduceMotion) requestAnimationFrame(frame);
    }

    // หมุนเฉพาะตอนมองเห็น
    new IntersectionObserver(([entry]) => {
      const wasRunning = running;
      running = entry.isIntersecting;
      if (running && !wasRunning) requestAnimationFrame(frame);
    }).observe(sphere);
    frame();
    if (reduceMotion) sphere.addEventListener("pointermove", () => drag && frame());
  }

  function trackScroll() {
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      document.documentElement.style.setProperty("--p", String(max > 0 ? window.scrollY / max : 0));
    };
    window.addEventListener("scroll", update, { passive: true });
    update();
  }

  function reveal() {
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    timers.clear();
    window.removeEventListener("click", skip, true);
    window.removeEventListener("keydown", skip, true);

    clearGlitch();
    loadFonts();

    document.documentElement.classList.add("hacked");
    document.getElementById("skin").media = "all";
    if (!location.hash) window.scrollTo(0, 0);

    breachScene?.close();

    // รอให้ layout ใหม่เข้าที่ก่อนเริ่มฉาก 3D และการเลื่อนขึ้น
    setTimeout(() => {
      if (window.HackerScene) window.HackerScene.start({ reduceMotion });
      showOnScroll();
      enableTilt();
      enableFlip();
      skillSphere();
      trackScroll();
    }, 120);
  }

  function skip(e) {
    // ปุ่มระบบ (Ctrl, F5, Tab ฯลฯ) ไม่นับว่าเป็นการข้าม
    if (e.type === "keydown" && (e.ctrlKey || e.metaKey || e.altKey || /^(F\d+|Tab|Shift|Control|Alt|Meta)$/.test(e.key))) return;
    e.preventDefault();
    e.stopPropagation();
    reveal();
  }

  // ช่วง 2 วิแรกเป็นหน้าดิบ ลิงก์ยังกดได้ตามปกติ การข้ามจึงเริ่มนับตอนเริ่มโดนแฮก
  later(() => {
    if (reduceMotion) { reveal(); return; }
    window.addEventListener("click", skip, true);
    window.addEventListener("keydown", skip, true);
    glitch();
  }, RAW_MS);
})();
