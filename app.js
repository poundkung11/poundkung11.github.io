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
  window.netEdges = EDGES; // ฉาก 3D (net3d.js) ใช้เส้นชุดเดียวกัน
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
    if (!wide.matches || !board.clientWidth) return; // จอแคบ หรือผังถูกซ่อนเพราะใช้ฉาก 3D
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
    const { found, used, passed, lit } = trace();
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

    document.dispatchEvent(new CustomEvent("net:state", {
      detail: { selected, focus: found.length > 0, found: found.length, used: [...used], passed: [...passed], lit: [...lit], links }
    }));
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

  // ฉาก 3D คุยกับแผนผังผ่านเหตุการณ์เหล่านี้ ถ้าฉาก 3D โหลดไม่ได้ ส่วนอื่นยังใช้ได้ครบ
  document.addEventListener("net:select", (event) => select(event.detail.id));
  document.addEventListener("net:clear", () => { if (selected) select(selected); });
  document.addEventListener("net:ready", update);

  new ResizeObserver(draw).observe(board);
  wide.addEventListener("change", draw);
  still.addEventListener("change", draw);
  document.fonts?.ready.then(draw);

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
})();
