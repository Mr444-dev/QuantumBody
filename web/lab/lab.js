import * as T from "three";
import { OrbitControls } from "./OrbitControls.js";

const el = (id) => document.getElementById(id);
const presets = [...el("scene").options].map((option, index) => {
  const button = document.createElement("button");
  const icons = [
    Array.from(
      { length: 15 },
      (_, i) =>
        '<circle cx="' +
        (5 + 8 * (i % 5)) +
        '" cy="' +
        (8 + 9 * Math.floor(i / 5) + 2 * (i % 2)) +
        '" r="3" opacity="' +
        (0.45 + 0.035 * i) +
        '"/>',
    ).join(""),
    '<path d="M21 1 36 9 21 17 6 9Z"/><path opacity=".6" d="M5 11 20 19V35L5 27Z"/><path opacity=".35" d="M37 11 22 19V35L37 27Z"/>',
    '<circle cx="21" cy="5" r="3" opacity=".3"/><circle cx="21" cy="15" r="4" opacity=".6"/><circle cx="21" cy="28" r="6"/>',
  ];
  button.innerHTML =
    '<svg viewBox="0 0 42 36" fill="currentColor" aria-hidden="true">' +
    icons[index] +
    "</svg>";
  button.append(option.text);
  button.onclick = () => {
    el("scene").value = option.value;
    load();
  };
  el("presets").append(button);
  return button;
});
el("expand").onclick = () => {
  const expanded = document.body.classList.toggle("expanded");
  el("expand").setAttribute("aria-pressed", String(expanded));
  el("expand").title = expanded ? "Collapse viewport" : "Expand viewport";
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("expanded"))
    el("expand").click();
});
el("step").onclick = () => {
  play(false);
  time = time >= 5 ? 0 : Math.min(5, (Math.floor(time * 12 + 1e-6) + 1) / 12);
};
let heights = [];
const stage = el("stage"),
  world = new T.Scene();
const camera = new T.PerspectiveCamera(42, 1, 0.1, 180);
const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
stage.append(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.maxPolarAngle = Math.PI * 0.49;
controls.enableDamping = true;
controls.minDistance = 3;
controls.maxDistance = 140;
const key = new T.DirectionalLight(0xfff1de, 3.8);
key.position.set(6, 14, 8);
const rim = new T.DirectionalLight(0x71bfff, 4);
rim.position.set(-5, 5, -12);
world.add(
  key,
  rim,
  new T.HemisphereLight(0xd0eaff, 0x263850, 1.7),
  new T.GridHelper(48, 48, 0x387777, 0x233640),
);
const shadowCanvas = document.createElement("canvas");
shadowCanvas.width = shadowCanvas.height = 64;
const ctx = shadowCanvas.getContext("2d");
const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
fade.addColorStop(0, "rgba(0,0,0,0.84)");
fade.addColorStop(1, "rgba(0,0,0,0)");
ctx.fillStyle = fade;
ctx.fillRect(0, 0, 64, 64);
const shadows = new T.InstancedMesh(
  new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new T.MeshBasicMaterial({
    map: new T.CanvasTexture(shadowCanvas),
    transparent: true,
    depthWrite: false,
  }),
  500,
);
shadows.frustumCulled = false;
world.add(shadows);
new ResizeObserver(() => {
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(stage.clientWidth, stage.clientHeight, false);
  reset();
}).observe(stage);
let data,
  mesh,
  playing = false,
  time = 0,
  last = 0,
  live = false,
  request = 0;
function reset() {
  dirty = true;
  const name = data?.scene || "swarm";
  const [radius, y] =
    name === "swarm" ? [15.1, 5.6] : name === "stack" ? [5.6, 2.4] : [13, 10];
  controls.target.set(0, y, 0);
  camera.position.copy(
    new T.Vector3(1, 0.55, -0.56)
      .normalize()
      .multiplyScalar(
        (radius * (camera.aspect > 1.3 ? 2.45 : 3.1)) /
          Math.min(1, camera.aspect),
      )
      .add(controls.target),
  );
  controls.update();
}
el("reset").onclick = reset;
const target = new T.Object3D(),
  q = new T.Quaternion(),
  v = new T.Vector3();
let renderedTime = -1,
  dirty = true;
function draw(now) {
  requestAnimationFrame(draw);
  if (playing)
    time =
      (time + (Math.min(now - last, 100) * Number(el("speed").value)) / 1000) %
      5;
  last = now;
  const moved = controls.update();
  if (!data || el("run").disabled) return;
  if (!dirty && !moved && renderedTime === time) return;
  dirty = false;
  renderedTime = time;
  const idx = Math.min(60, time * 12),
    a = data.frames[Math.floor(idx)],
    b = data.frames[Math.ceil(idx)];
  const t = idx % 1;
  for (let i = 1; i < data.bodies.length; i++) {
    const p = a.poses[i],
      next = b.poses[i];
    target.position.fromArray(p).lerp(v.fromArray(next), t);
    if (i === selected) {
      halo.position.copy(target.position);
      halo.quaternion.copy(camera.quaternion);
    }
    target.quaternion.fromArray(p, 3).slerp(q.fromArray(next, 3), t);
    target.scale.fromArray(data.bodies[i].size);
    target.updateMatrix();
    mesh.setMatrixAt(i - 1, target.matrix);
    target.position.y = 0.008;
    target.quaternion.identity();
    const size = Math.max(0, 1.8 - Math.max(0, p[1] - target.scale.y) * 0.45);
    target.scale.multiplyScalar(size * 2);
    target.updateMatrix();
    shadows.setMatrixAt(i - 1, target.matrix);
  }
  shadows.count = mesh.count;
  shadows.instanceMatrix.needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;
  el("height").value =
    (heights[Math.floor(idx)] * (1 - t) + heights[Math.ceil(idx)] * t).toFixed(
      2,
    ) + " units";
  el("seek").style.setProperty("--pos", time * 20 + "%");
  renderer.render(world, camera);
  el("clock").value = time.toFixed(2) + " s";
  el("seek").value = Math.round(time * 1000);
}
requestAnimationFrame(draw);
function play(on) {
  playing = on;
  el("play").textContent = on ? "Pause" : "Play";
}
el("play").onclick = () => play(!playing);
el("seek").oninput = (e) => {
  play(false);
  time = Number(e.target.value) / 1000;
};
function profile(m) {
  el("latency").replaceChildren();
  for (const p of [50, 95, 99]) {
    const cell = document.createElement("div");
    cell.textContent = "P" + p;
    const n = document.createElement("strong");
    n.textContent = m["step_ms_p" + p].toFixed(3);
    cell.append(n);
    el("latency").append(cell);
  }
  const total = Object.values(m.phase_ms_total).reduce((a, b) => a + b, 0);
  el("phases").replaceChildren();
  const ranked = Object.entries(m.phase_ms_total).sort((a, b) => b[1] - a[1]);
  let cumulative = 0;
  const drivers = [];
  for (const [name, value] of ranked) {
    const row = document.createElement("div");
    const share = (value / total) * 100;
    row.innerHTML =
      '<div class="stat"><div></div><span></span></div><div class="track"><div></div></div>';
    row.querySelector(".stat div").textContent =
      name[0].toUpperCase() + name.slice(1);
    row.querySelector("span").textContent =
      value.toFixed(2) + " ms · " + share.toFixed(1) + "%";
    const bar = row.querySelector(".track div");
    bar.style.width = share + "%";
    if (cumulative < 80) drivers.push(name);
    cumulative += share;
    if (drivers.includes(name)) bar.style.background = "#63efda";
    else bar.style.background = "#819cae";
    const marker = document.createElement("i");
    marker.style.left = "calc(" + Math.min(cumulative, 100) + "% - 2px)";
    bar.parentElement.append(marker);
    marker.setAttribute("aria-hidden", "true");
    row.title = "Cumulative cost: " + cumulative.toFixed(1) + "%";
    row
      .querySelector("span")
      .setAttribute(
        "aria-label",
        row.querySelector("span").textContent + "; " + row.title,
      );
    if (drivers.at(-1) === name) {
      const label = drivers.join(" + ");
      el("insight").textContent =
        label[0].toUpperCase() +
        label.slice(1) +
        " " +
        (drivers.length === 1 ? "accounts" : "account") +
        " for " +
        cumulative.toFixed(1) +
        "% of CPU step time.";
    }
    el("phases").append(row);
  }
  el("details").textContent =
    m.iterations +
    " iterations · " +
    m.steps +
    " steps · " +
    m.workers +
    " thread(s) · " +
    m.warm_hits.toLocaleString("en") +
    " warm starts";
  URL.revokeObjectURL(el("export").href);
  el("export").href = URL.createObjectURL(
    new Blob([JSON.stringify(m, null, 2)], { type: "application/json" }),
  );
}
const ray = new T.Raycaster();
const trail = new T.Line(
  new T.BufferGeometry(),
  new T.LineBasicMaterial({
    color: 0xffbb60,
    depthTest: false,
    transparent: true,
  }),
);
const halo = new T.Mesh(
  new T.RingGeometry(0.9, 1, 44),
  new T.MeshBasicMaterial({
    color: 0xffbf70,
    depthTest: false,
    transparent: true,
  }),
);
trail.renderOrder = 1;
halo.renderOrder = 2;
world.add(trail, halo);
let selected = 0,
  down;
function selectBody(id) {
  selected = id;
  dirty = true;
  trail.visible = halo.visible = Boolean(id);
  el("clear").hidden = !id;
  el("metric").textContent = id
    ? "Body " + id + " · height"
    : "Mean height · sampled at 12 Hz";
  if (id) {
    trail.geometry.dispose();
    trail.geometry = new T.BufferGeometry().setFromPoints(
      data.frames.map((f) => new T.Vector3().fromArray(f.poses[id])),
    );
    halo.scale.setScalar(
      data.bodies[id].size[0] * (data.scene === "stack" ? 2 : 1.55),
    );
  }
  heights = data.frames.map((f) =>
    id
      ? f.poses[id][1]
      : f.poses.slice(1).reduce((sum, p) => sum + p[1], 0) /
        (data.bodies.length - 1),
  );
  const max = Math.max(...heights);
  const points = heights
    .map((h, i) => i * 10 + "," + (40 - (37 * h) / max))
    .join(" ");
  el("plot").innerHTML =
    '<polygon fill="#63efda18" points="0,42 ' +
    points +
    ' 600,42"/><polyline fill="none" stroke="#62f1cd" stroke-width="1.6" points="' +
    points +
    '"/>';
}
el("clear").onclick = () => selectBody(0);
renderer.domElement.addEventListener("pointerdown", (e) => {
  down = [e.clientX, e.clientY];
});
renderer.domElement.addEventListener("pointerup", (e) => {
  if (
    !mesh ||
    !down ||
    Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5
  )
    return;
  const rect = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(
    new T.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    ),
    camera,
  );
  mesh.computeBoundingSphere();
  const hit = ray.intersectObject(mesh, false)[0];
  selectBody(hit ? hit.instanceId + 1 : 0);
});
function show(replay, metrics) {
  data = replay;
  presets.forEach((b, i) =>
    b.setAttribute("aria-pressed", String(i === el("scene").selectedIndex)),
  );
  selectBody(0);
  time = 0;
  if (mesh) {
    world.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  mesh = new T.InstancedMesh(
    data.scene === "stack"
      ? new T.BoxGeometry(2, 2, 2)
      : new T.SphereGeometry(1, 24, 16),
    new T.MeshStandardMaterial({ roughness: 0.24, metalness: 0.34 }),
    data.bodies.length - 1,
  );
  mesh.frustumCulled = false;
  const colors = ["#19738d", "#27c5bd", "#a9fbe1", "#ffae62"];
  for (let i = 0; i < mesh.count; i++)
    mesh.setColorAt(i, new T.Color(colors[Math.floor((4 * i) / mesh.count)]));
  world.add(mesh);
  el("title").textContent = el("scene").selectedOptions[0].text;
  el("count").textContent = mesh.count + " DYNAMIC · 120 Hz";
  profile(metrics);
  reset();
  play(!matchMedia("(prefers-reduced-motion: reduce)").matches);
}
async function json(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw Error("Request failed (" + res.status + ")");
  return res.json();
}
async function load() {
  const name = el("scene").value,
    version = ++request;
  try {
    const pair = await Promise.all([
      json(name + ".json"),
      json(name + ".metrics.json"),
    ]);
    if (version !== request) return;
    show(...pair);
    el("message").textContent =
      "Recorded run · 600 steps · 5 simulated seconds";
  } catch (e) {
    el("message").textContent = e.message;
  }
}
el("scene").onchange = load;
async function historyList() {
  const list = await json("/api/runs");
  live = true;
  document.querySelector("article").hidden = false;
  el("live").hidden = false;
  el("historyTitle").textContent = "Run history · select to restore settings";
  el("history").replaceChildren();
  if (!list.length)
    el("history").textContent = "Run a simulation to store its measurements.";
  for (const { id, metrics: m } of list) {
    const button = document.createElement("button");
    button.textContent = "#" + id + " / " + m.scene + " · " + m.workers + "T";
    const line = document.createElement("small");
    line.textContent = "P95 " + m.step_ms_p95 + " ms";
    button.append(line);
    button.onclick = () => {
      el("scene").value = m.scene;
      el("threads").value = m.workers;
      el("warm").checked = m.persistent;
      load();
    };
    el("history").append(button);
  }
}
el("run").onclick = async () => {
  const version = ++request;
  el("run").disabled = true;
  play(false);
  el("message").textContent = "Solving 600 steps…";
  try {
    const spec = {
      scene: el("scene").value,
      workers: Number(el("threads").value),
      persistent: el("warm").checked,
    };
    const result = await json("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(spec),
    });
    if (request === version) {
      show(result.replay, result.metrics);
      el("message").textContent =
        "Run #" +
        result.id +
        " · Saved to PostgreSQL. Phase totals cover 600 steps.";
    }
    await historyList();
  } catch (e) {
    el("message").textContent = e.message;
  } finally {
    el("run").disabled = false;
  }
};
load();
try {
  if (location.hostname.endsWith(".github.io")) throw Error("Static host");
  await historyList();
} catch {
  el("live").hidden = true;
}
el("status").textContent = live ? "● LOCAL API" : "● REPLAY MODE";
