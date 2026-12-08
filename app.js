/* แผนผังระบบ: วาดเส้นเชื่อม แพ็กเก็ตวิ่ง และกรองโปรเจกต์ตามจุดที่เลือก */
(() => {
  document.documentElement.classList.add("js");

  // เส้นเชื่อมในแผนผัง [ต้นทาง, ปลายทาง] — แพ็กเก็ตวิ่งจากต้นทางไปปลายทาง
  // AWS Training เป็นการอบรม จึงไม่ต่อสายเข้ากับระบบ
  const EDGES = [
    ["camera", "switch"], ["embedded", "switch"], ["rpi", "switch"], ["smarthome", "switch"],
    ["switch", "router"],
    ["router", "ai"], ["router", "server"], ["router", "mqtt"],
    ["ai", "server"], ["mqtt", "server"],
    ["server", "web"], ["server", "db"]
  ];
  const SVG = "http://www.w3.org/2000/svg";

  const board = document.getElementById("board");
  const wires = document.getElementById("wires");
  const nodes = new Map([...board.querySelectorAll("[data-node]")].map((el) => [el.dataset.node, el]));
  const cards = [...document.querySelectorAll("#projects [data-nodes]")];
  const info = {
    title: document.getElementById("info-title"),
    desc: document.getElementById("info-desc"),
    links: document.getElementById("info-links")
  };
  const initial = { title: info.title.textContent, desc: info.desc.textContent };
  const count = document.getElementById("count");
  const reset = document.getElementById("reset");
  const wide = window.matchMedia("(min-width: 961px)");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let selected = null;
  let edges = [];

  const nodesOf = (card) => card.dataset.nodes.split(" ").filter(Boolean);

  function svg(tag, attributes) {
    const el = document.createElementNS(SVG, tag);
    Object.entries(attributes).forEach(([key, value]) => el.setAttribute(key, value));
    return el;
  }

  function route(from, to, origin) {
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const x = (value) => (value - origin.left).toFixed(1);
    const y = (value) => (value - origin.top).toFixed(1);
    if (b.left > a.right) {
      const middle = (a.right + b.left) / 2;
      const ay = a.top + a.height / 2;
      const by = b.top + b.height / 2;
      return `M${x(a.right)} ${y(ay)} C${x(middle)} ${y(ay)} ${x(middle)} ${y(by)} ${x(b.left)} ${y(by)}`;
    }
    // อยู่คอลัมน์เดียวกัน: ลากเส้นตรงแนวตั้ง
    const down = b.top > a.top;
    return `M${x(a.left + a.width / 2)} ${y(down ? a.bottom : a.top)} L${x(b.left + b.width / 2)} ${y(down ? b.top : b.bottom)}`;
  }

  function draw() {
    wires.replaceChildren();
    edges = [];
    if (!wide.matches || !board.clientWidth) return; // จอแคบใช้ผังแบบเรียงบนลงล่าง ไม่มีเส้นโค้ง
    // ใช้พื้นที่ด้านในกรอบ ให้ตรงกับตำแหน่งของ <svg>
    const origin = wires.getBoundingClientRect();
    wires.setAttribute("viewBox", `0 0 ${origin.width} ${origin.height}`);
    EDGES.forEach(([from, to], index) => {
      const d = route(nodes.get(from), nodes.get(to), origin);
      const group = svg("g", { class: "edge" });
      group.appendChild(svg("path", { class: "wire", d }));
      if (!still.matches) {
        const packet = svg("circle", { class: "packet", r: "3.5" });
        packet.appendChild(svg("animateMotion", {
          path: d,
          dur: `${3 + (index % 3) * 0.6}s`,
          begin: `-${(index * 0.73).toFixed(2)}s`,
          repeatCount: "indefinite"
        }));
        group.appendChild(packet);
      }
      wires.appendChild(group);
      edges.push({ from, to, group });
    });
    paintEdges();
  }

  const matches = () => (selected ? cards.filter((card) => nodesOf(card).includes(selected)) : []);
  const edgeKey = (a, b) => [a, b].sort().join("-");

  // เส้นทางที่สั้นที่สุดระหว่างสองจุดในแผนผัง (BFS)
  function path(start, goal) {
    const queue = [[start]];
    const seen = new Set([start]);
    while (queue.length) {
      const trail = queue.shift();
      const here = trail[trail.length - 1];
      if (here === goal) return trail;
      EDGES.forEach(([a, b]) => {
        const next = a === here ? b : b === here ? a : null;
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push([...trail, next]);
        }
      });
    }
    return [];
  }

  // ลำดับจุดใน data-nodes ของแต่ละการ์ดคือทิศทางข้อมูลของงานนั้น
  function trace() {
    const used = new Set(selected ? [selected] : []);
    const passed = new Set();
    const lit = new Set();
    const found = matches();
    found.forEach((card) => {
      const list = nodesOf(card);
      list.forEach((id) => used.add(id));
      list.slice(1).forEach((id, i) => {
        const trail = path(list[i], id);
        trail.forEach((step) => passed.add(step));
        trail.slice(1).forEach((step, j) => lit.add(edgeKey(trail[j], step)));
      });
    });
    // จุดที่ไม่มีโปรเจกต์ ให้ไฮไลต์แค่สายที่ต่อกับมัน
    if (!found.length) EDGES.filter(([a, b]) => a === selected || b === selected).forEach(([a, b]) => lit.add(edgeKey(a, b)));
    return { found, used, passed, lit };
  }

  function paintEdges() {
    const { lit } = trace();
    edges.forEach(({ from, to, group }) => {
      const hot = Boolean(selected) && lit.has(edgeKey(from, to));
      group.classList.toggle("hot", hot);
      group.classList.toggle("dim", Boolean(selected) && !hot);
    });
  }

  function link(href, text) {
    const a = document.createElement("a");
    a.className = "btn small";
    a.href = href;
    a.textContent = text;
    return a;
  }

  function update() {
    const { found, used, passed } = trace();
    const node = selected ? nodes.get(selected) : null;

    board.classList.toggle("has-selection", found.length > 0);
    nodes.forEach((el, id) => {
      el.setAttribute("aria-pressed", String(id === selected));
      el.classList.toggle("related", id !== selected && used.has(id));
      el.classList.toggle("via", !used.has(id) && passed.has(id));
    });
    paintEdges();

    // จุดที่ไม่มีโปรเจกต์ (เช่น Router) ยังโชว์การ์ดครบ แล้วชี้ไปที่ประสบการณ์หรือใบรับรองแทน
    cards.forEach((card) => { card.hidden = found.length > 0 && !found.includes(card); });
    count.textContent = found.length ? `${found.length} จาก ${cards.length} งาน · ${node.dataset.title}` : `ทั้งหมด ${cards.length} งาน`;
    reset.hidden = found.length === 0;

    // บนจอแคบ กล่องคำอธิบายจะเกาะขอบล่างระหว่างที่เลือกจุดอยู่
    info.title.closest(".inspector").classList.toggle("active", Boolean(selected));
    info.title.textContent = node ? node.dataset.title : initial.title;
    info.desc.textContent = node ? node.dataset.desc : initial.desc;
    const links = [];
    if (found.length) links.push(["#projects", `ดูโปรเจกต์ (${found.length}) ↓`]);
    if (node?.hasAttribute("data-exp")) links.push(["#experience", "ดูประสบการณ์ ↓"]);
    if (node?.hasAttribute("data-certs")) links.push(["#certs", "ดูใบรับรอง ↓"]);
    info.links.replaceChildren(...links.map(([href, text]) => link(href, text)));
  }

  function select(id) {
    selected = selected === id ? null : id;
    update();
  }

  nodes.forEach((el, id) => el.addEventListener("click", () => select(id)));
  reset.addEventListener("click", () => select(selected));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selected) select(selected);
  });

  new ResizeObserver(draw).observe(board);
  wide.addEventListener("change", draw);
  still.addEventListener("change", draw);
  document.fonts?.ready.then(draw);

  // แสงบนการ์ดตามตำแหน่งเมาส์
  document.querySelectorAll(".card").forEach((el) => {
    el.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      const box = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${(event.clientX - box.left).toFixed(0)}px`);
      el.style.setProperty("--my", `${(event.clientY - box.top).toFixed(0)}px`);
    });
  });

  // การ์ดเอียงตามเมาส์
  document.querySelectorAll(".tilt").forEach((el) => {
    el.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || still.matches) return;
      const box = el.getBoundingClientRect();
      el.style.setProperty("--ry", `${(((event.clientX - box.left) / box.width - 0.5) * 7).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${((0.5 - (event.clientY - box.top) / box.height) * 7).toFixed(2)}deg`);
    });
    el.addEventListener("pointerleave", () => {
      el.style.removeProperty("--rx");
      el.style.removeProperty("--ry");
    });
  });

  // ชั้นของระบบในหัวข้อ Skills: ชี้ที่การ์ด หรือกดที่แผ่น แล้วชั้นนั้นยกขึ้น
  const tiers = [...document.querySelectorAll("[data-tier]")];
  const raise = (name) => tiers.forEach((el) => el.classList.toggle("lifted", el.dataset.tier === name));
  tiers.forEach((el) => {
    el.addEventListener("click", () => raise(el.dataset.tier));
    if (el.classList.contains("tier")) el.addEventListener("pointerenter", () => raise(el.dataset.tier));
  });
  document.querySelector(".skillmap")?.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") raise(null);
  });

  /* ---------- ลูกเล่นส่วนหัว ----------
     ชื่อตัวใหญ่ลอยตามเมาส์ทีละตัวและมีแสงวิ่งตาม, รูปกับชื่อขยับคนละระยะให้เห็นเป็นชั้น, ตัวเลขนับขึ้น
     ไม่มีเมาส์ (มือถือ) หรือไม่ได้ขยับเมาส์สักพัก: แสงกวาดผ่านชื่อเองเป็นช่วงๆ
     ระหว่างเคอร์เซอร์สร้างหน้า หรือเครื่องตั้งค่าลดการเคลื่อนไหว / ?still: อยู่นิ่ง */
  const root = document.documentElement;
  const hero = document.querySelector(".hero");
  const word = document.querySelector(".hero-word");
  const photo = document.querySelector(".me img");
  const calm = () => still.matches || /[?&]still/.test(location.search);
  if (hero && word && photo && !calm()) {
    const letters = [...word.textContent].map((char) => {
      const el = document.createElement("span");
      el.textContent = char;
      return { el, x: 0, left: 0, y: 0, v: 0 };
    });
    word.replaceChildren(...letters.map(({ el }) => el));
    word.classList.add("split");

    const mouse = { x: 0, y: 0, at: -1e9, inside: false };
    const eased = { x: 0, y: 0, light: 0, lx: 0, ly: 0 };
    let size = { width: 1, height: 1, top: 0, left: 0, hero: 1 };
    let seen = false;
    let raf = 0;
    let last = 0;
    let sweepAt = 0;

    // offset* ไม่ขึ้นกับ transform จึงวัดได้แม้ตัวอักษรกำลังลอยอยู่
    function measure() {
      letters.forEach((l) => {
        l.left = l.el.offsetLeft;
        l.x = l.left + l.el.offsetWidth / 2;
        l.el.style.setProperty("--ox", `${l.left}px`);
      });
      const me = word.offsetParent.getBoundingClientRect();
      size = {
        width: word.offsetWidth, height: word.offsetHeight, hero: hero.offsetHeight,
        left: me.left + scrollX + word.offsetLeft - word.offsetWidth / 2, // translate: -50%
        top: me.top + scrollY + word.offsetTop
      };
    }

    function frame(now) {
      raf = 0;
      const dt = last ? Math.min(0.04, (now - last) / 1000) : 0.016;
      last = now;
      const building = root.classList.contains("building") || root.classList.contains("agents-on");
      const active = !building && mouse.inside && now - mouse.at < 2600;
      const k = 1 - Math.exp(-dt * 7);

      // เป้าหมายของแสง: ตามเมาส์ หรือกวาดเองทุก 5 วินาที
      let lx = mouse.x - size.left;
      let ly = mouse.y - size.top;
      let power = 0;
      let reach = 0;
      if (active) {
        const away = Math.max(0, -ly, ly - size.height) / size.height;
        power = Math.exp(-away * away * 0.55);
        reach = Math.exp(-away * away * 1.6);
        sweepAt = now + 1600;
        eased.lx += (lx - eased.lx) * (eased.light < 0.04 ? 1 : 1 - Math.exp(-dt * 14));
      } else if (!building) {
        const p = (now - sweepAt) / 2300;
        if (p > 1) sweepAt = now + 2700;
        lx = size.width * (-0.15 + p * 1.3);
        ly = size.height * 0.45;
        power = p > 0 && p < 1 ? Math.sin(p * Math.PI) * 0.75 : 0;
        reach = power * 0.75;
        if (p > 0 && p < 1) eased.lx = lx;
      } else {
        sweepAt = now + 900;
      }
      eased.ly += (ly - eased.ly) * k;
      eased.light += (power - eased.light) * k;
      word.style.setProperty("--lx", `${eased.lx.toFixed(1)}px`);
      word.style.setProperty("--ly", `${eased.ly.toFixed(1)}px`);
      word.style.setProperty("--li", eased.light.toFixed(3));

      // เลื่อนลง: ตัวอักษรแยกออกจากกัน ชื่อลอยช้ากว่าหน้า
      const gone = building ? 0 : Math.min(1, Math.max(0, scrollY / size.hero));
      const spread = size.height * 0.16;
      letters.forEach((l) => {
        const d = (l.x - eased.lx) / (size.height * 0.95);
        const goal = -spread * reach * Math.exp(-d * d);
        l.v += ((goal - l.y) * 150 - l.v * 15) * dt; // สปริง: เด้งนิดๆ ตอนกลับลงมา
        l.y += l.v * dt;
        const out = (l.x / size.width - 0.5) * gone * size.width * 0.35;
        l.el.style.transform = `translate3d(${out.toFixed(1)}px, ${l.y.toFixed(2)}px, 0) scale(${(1 - l.y / size.height * 0.3).toFixed(4)})`;
      });

      // รูปกับชื่อขยับสวนกัน
      const tx = active ? (mouse.x / innerWidth) * 2 - 1 : 0;
      const ty = active ? ((mouse.y - scrollY) / innerHeight) * 2 - 1 : 0;
      eased.x += (tx - eased.x) * (k * 0.55);
      eased.y += (ty - eased.y) * (k * 0.55);
      word.style.transform = `translate3d(${(-eased.x * 16).toFixed(2)}px, ${(-eased.y * 8 + gone * size.hero * 0.22).toFixed(2)}px, 0)`;
      photo.style.transform = `translate3d(${(eased.x * 12).toFixed(2)}px, ${(Math.max(0, eased.y) * 5).toFixed(2)}px, 0) scale(${(1.008 + gone * 0.07).toFixed(4)})`;

      if (seen && !document.hidden) raf = requestAnimationFrame(frame);
    }
    const wake = () => {
      if (!seen || document.hidden || raf) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };

    addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      mouse.x = event.pageX;
      mouse.y = event.pageY;
      mouse.at = performance.now();
      mouse.inside = event.pageY < size.hero + 61;
    }, { passive: true });
    document.addEventListener("pointerleave", () => { mouse.inside = false; });
    new ResizeObserver(measure).observe(hero);
    document.fonts?.ready.then(measure);
    document.addEventListener("visibilitychange", wake);
    new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1].isIntersecting;
      wake();
    }).observe(hero);
    measure();

    // ตัวเลขนับขึ้นตอนที่เห็นครั้งแรก (มีเคอร์เซอร์: ตอนเคอร์เซอร์สร้างช่องนั้น)
    document.querySelectorAll(".facts dd").forEach((el) => {
      const text = el.textContent;
      const end = Number(text);
      const digits = (text.split(".")[1] || "").length;
      const box = el.parentElement;
      let started = false;
      const run = () => {
        if (started) return;
        started = true;
        const t0 = performance.now();
        const step = (now) => {
          const p = Math.min(1, Math.max(0, now - t0) / 1100);
          el.textContent = p < 1 ? (end * (1 - (1 - p) ** 3)).toFixed(digits) : text;
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      };
      const watch = new IntersectionObserver((entries) => {
        if (!entries[entries.length - 1].isIntersecting) return;
        watch.disconnect();
        if (!root.classList.contains("building") && box.dataset.b !== "0") {
          run();
          return;
        }
        const built = new MutationObserver(() => {
          if (box.dataset.b === "0" || root.classList.contains("building")) return;
          built.disconnect();
          run();
        });
        built.observe(box, { attributes: true, attributeFilter: ["data-b"] });
        built.observe(root, { attributes: true, attributeFilter: ["class"] });
      });
      watch.observe(box);
    });
  }
})();
