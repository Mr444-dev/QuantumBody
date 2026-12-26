import * as T from "three";
import { OrbitControls } from "./OrbitControls.js";
import init from "./engine.js?v=fracture1";
import { createDamageView, profileView } from "./fracture.js";

const $ = (id) => document.getElementById(id);
const paths = {
  external: "M5 19 19 5M6 5H19V18",
  layers: "M2 7 12 2 22 7 12 12Z M2 12 12 17 22 12 M2 17 12 22 22 17",
  aim: "M12 1V7M12 17V23M1 12H7M17 12H23M12 4a8 8 0 1 0 .01 0M11 12h2",
  pulse: "M1 13H6L10 3L14 21L18 10L20 13H23",
  bolt: "M14 2 4 14H11L10 22 21 9H13Z",
  camera: "M3 7H7L9 4H15L17 7H21V20H3ZM12 10a3.5 3.5 0 1 0 .01 0",
  full: "M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15",
  reset: "M4 10A8.5 8.5 0 1 1 6 18M4 4V10H10",
  peak: "M2 18 10 5 15 13 18 9 22 18Z",
  pause: "M8 5V19M16 5V19",
  play: "M6 4 19 12 6 20Z",
  step: "M5 5 15 12 5 19ZM19 5V19",
  bridge:
    "M2 10H38V14H2ZM4 14V27H8V14M18 14V27H22V14M32 14V27H36V14M1 27H39M5 10V6H12V10M16 10V6H24V10M28 10V6H35V10",
  wall: "M4 5H36V27H4ZM4 12H36M4 20H36M14 5V12M26 5V12M9 12V20M21 12V20M32 12V20M14 20V27M26 20V27",
  tower:
    "M12 3H28V29H12ZM12 9H28M12 16H28M12 23H28M17 3V9M23 3V9M17 16V23M23 16V23",
};
function icon(name) {
  return (
    '<svg aria-hidden="true" width="19" height="19" viewBox="' +
    (["wall", "bridge", "tower"].includes(name) ? "0 0 40 32" : "0 0 24 24") +
    '" fill="none" stroke="currentColor" stroke-width="' +
    (name === "pause" ? 4 : 1.75) +
    '" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
document
  .querySelectorAll("[data-icon]")
  .forEach((e) => e.insertAdjacentHTML("afterbegin", icon(e.dataset.icon)));
const stage = $("stage"),
  scene = new T.Scene(),
  camera = new T.PerspectiveCamera(42, 1, 0.1, 140);
let renderer;
try {
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
} catch (error) {
  $("tip").textContent = "WebGL 2 unavailable. Use Classic viewer below.";
  throw error;
}
renderer.setPixelRatio(Math.min(1.65, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
stage.append(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.maxPolarAngle = 1.51;
controls.minDistance = 8;
controls.maxDistance = 60;
const sun = new T.DirectionalLight(0xfff1de, 3.15);
sun.position.set(-7, 14, 7);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {
  left: -14,
  right: 14,
  top: 14,
  bottom: -14,
  near: 0.1,
  far: 48,
});
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.normalBias = 0.018;
sun.shadow.bias = -0.00015;
const rim = new T.DirectionalLight(0x91ceff, 2.1);
rim.position.set(1, 4, -8);
scene.add(sun, rim, new T.HemisphereLight(0xe4f6ff, 0x8999b0, 1.3));
scene.fog = new T.FogExp2(0x1b2933, 0.021);
const floor = new T.Mesh(
  new T.PlaneGeometry(70, 70),
  new T.MeshStandardMaterial({ color: 0x121d26, roughness: 0.8 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
const grid = new T.GridHelper(70, 70, 0x547581, 0x617787);
grid.position.y = 0.008;
grid.material.transparent = true;
grid.material.opacity = 0.52;
scene.add(floor, grid);
for (const radius of [5, 8, 11]) {
  const pts = Array.from(
    { length: 193 },
    (_, i) =>
      new T.Vector3(
        radius * Math.sin((i * Math.PI) / 96),
        0.014,
        radius * Math.cos((i * Math.PI) / 96),
      ),
  );
  const ring = new T.Line(
    new T.BufferGeometry().setFromPoints(pts),
    new T.LineDashedMaterial({
      color: 0x91acb8,
      dashSize: 0.14,
      gapSize: 0.18,
      opacity: 0.5,
      transparent: true,
    }),
  );
  ring.computeLineDistances();
  scene.add(ring);
}
const box = new T.BoxGeometry(2, 2, 2, 4, 4, 4);
const pos = box.attributes.position,
  norm = box.attributes.normal;
for (let i = 0; i < pos.count; i++) {
  const p = new T.Vector3().fromBufferAttribute(pos, i);
  for (const axis of ["x", "y", "z"])
    if (Math.abs(p[axis]) === 0.5) p[axis] *= 1.91;
  const core = p.clone().clampScalar(-0.955, 0.955),
    n = p.sub(core).normalize();
  core.addScaledVector(n, 0.045);
  pos.setXYZ(i, core.x, core.y, core.z);
  norm.setXYZ(i, n.x, n.y, n.z);
}
// A single procedurally painted industrial panel shared by all block instances.
const panel = document.createElement("canvas");
panel.width = panel.height = 512;
const paint = panel.getContext("2d");
// Generate the base layer before painting details. Canvas readback can
// throw InvalidStateError in Safari and must never gate WebAssembly startup.
let seed = 144;
const grain = paint.createImageData(panel.width, panel.height);
for (let i = 0; i < grain.data.length; i += 4) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const shade = 250 - (seed >>> 24) / 12;
  grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = shade;
  grain.data[i + 3] = 255;
}
paint.putImageData(grain, 0, 0);
paint.strokeStyle = "#a5a9ac";
paint.lineWidth = 4;
paint.strokeRect(6, 6, 500, 500);
paint.strokeStyle = "#d3d6d7";
paint.lineWidth = 3;
paint.strokeRect(14, 14, 484, 484);
for (const x of [36, 476])
  for (const y of [36, 476]) {
    paint.fillStyle = "#afb5b8";
    paint.beginPath();
    paint.arc(x, y + 3, 9, 0, Math.PI * 2);
    paint.fill();
    paint.fillStyle = "#606973";
    paint.beginPath();
    paint.arc(x, y, 7, 0, Math.PI * 2);
    paint.fill();
  }
paint.fillStyle = "#9ca5a9";
for (let i = 0; i < 6; i++) paint.fillRect(211 + i * 16, 458, 8, 16);
const texture = new T.CanvasTexture(panel);
texture.colorSpace = T.SRGBColorSpace;
texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
// Bevel vertices share the same face UVs as the corresponding panel edges.
const uv = box.attributes.uv;
const mapUV = (t) => (t === 0.25 ? 0.0225 : t === 0.75 ? 0.9775 : t);
for (let i = 0; i < uv.count; i++)
  uv.setXY(i, mapUV(uv.getX(i)), mapUV(uv.getY(i)));
const palette = [0xd6e0e0, 0x577080, 0xc0fc3c, 0xff6826, 0xff9254];
const blocks = new T.InstancedMesh(
  box,
  new T.MeshStandardMaterial({
    roughness: 0.55,
    metalness: 0.19,
    map: texture,
  }),
  192,
);
const balls = new T.InstancedMesh(
  new T.SphereGeometry(1, 32, 18),
  new T.MeshStandardMaterial({
    color: palette[3],
    roughness: 0.2,
    metalness: 0.38,
    emissive: 0x6a1804,
  }),
  8,
);
for (const obj of [blocks, balls]) {
  obj.count = 0;
  obj.frustumCulled = false;
  obj.castShadow = obj.receiveShadow = true;
  scene.add(obj);
}
const arrows = Array.from({ length: 12 }, () => {
  const arrow = new T.ArrowHelper(
    new T.Vector3(0, 1, 0),
    new T.Vector3(),
    1,
    0xff9036,
  );
  for (const m of [arrow.line, arrow.cone]) {
    m.material.depthTest = false;
    m.material.transparent = true;
    m.renderOrder = 5;
  }
  arrow.visible = false;
  scene.add(arrow);
  return arrow;
});
const forceTag = document.createElement("div");
forceTag.id = "forceTag";
stage.append(forceTag);
const reticle = new T.Group();
for (const radius of [0.25, 0.055]) {
  const ring = new T.Mesh(
    new T.RingGeometry(radius - 0.028, radius, 48),
    new T.MeshBasicMaterial({
      color: 0xc6ff51,
      depthTest: false,
      transparent: true,
    }),
  );
  ring.renderOrder = 8;
  reticle.add(ring);
}
scene.add(reticle);
const trail = new T.Line(
  new T.BufferGeometry(),
  new T.LineBasicMaterial({ color: 0xff9951, transparent: true, opacity: 0.9 }),
);
trail.frustumCulled = false;
scene.add(trail);
const dummy = new T.Object3D(),
  dir = new T.Vector3(),
  aim = new T.Vector3(),
  ray = new T.Raycaster();
const limit = 720,
  dt = 1 / 120;
let api,
  kind = 0,
  count = 0,
  shots = 0,
  frames = [],
  cursor = 0,
  peak = 0,
  playing = false,
  credit = 0,
  last = 0,
  dirty = true;
const stageNames = ["Span bridge", "Block wall", "Pier tower"];
const drawDamage = createDamageView(scene);
const drawProfile = profileView($("ranking"));
let projectile = 0,
  firstBreak = -1;
function frame() {
  const copy = (ptr, n) => api.HEAPF32.slice(ptr / 4, ptr / 4 + n);
  return {
    projectile,
    links: copy(
      api._jointBuffer(),
      3 + 3 * api.HEAPF32[api._jointBuffer() / 4],
    ),
    costs: copy(api._phaseBuffer(), 6),
    poses: copy(api._poseBuffer(), count * 11),
    vectors: copy(api._vectorBuffer(), 84),
    stats: copy(api._statsBuffer(), 5),
    shots,
  };
}
function home() {
  const tall = kind === 2;
  controls.target.set(0, tall ? 3.9 : 2.55, 0);
  const d = tall ? 16 : kind === 0 ? 15.6 : 13.9;
  camera.position
    .copy(controls.target)
    .add(
      new T.Vector3(0.48, 0.36, 1)
        .normalize()
        .multiplyScalar(d * Math.max(1, (tall ? 0.84 : 1.38) / camera.aspect)),
    );
  controls.update();
  dirty = true;
}
controls.addEventListener("change", () => (dirty = true));
new ResizeObserver(() => {
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(stage.clientWidth, stage.clientHeight, false);
  home();
}).observe(stage);
function play(value) {
  playing = value;
  $("play").innerHTML = icon(value ? "pause" : "play");
  $("play").setAttribute("aria-label", value ? "Pause" : "Play");
  dirty = true;
}
function prepare(next) {
  if (!api) return;
  kind = next;
  shots = cursor = peak = credit = 0;
  count = api._prepare(kind);
  projectile = 0;
  firstBreak = -1;
  if (!api._configure(Number($("material").value)))
    throw new Error("Invalid material model");
  frames = [frame()];
  $("title").textContent = stageNames[kind];
  $("id").textContent = "0" + (kind + 1) + " / " + (count - 1) + " BLOCKS";
  document
    .querySelectorAll("[data-scene]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(+b.dataset.scene === kind)),
    );
  aim.set(
    kind === 0 ? -1.6 : 0,
    kind === 2 ? 2.45 : 1.56,
    kind === 0 ? 1.09 : kind === 1 ? 0.61 : 1.63,
  );
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  home();
  play(false);
  chart();
}
function fire() {
  if (!api || shots >= 8 || cursor !== frames.length - 1 || cursor >= limit)
    return;
  const speed = +$("velocity").value;
  const delta = camera.position.clone().sub(aim);
  const distance = Math.min(delta.length() * 0.85, 8);
  const origin = aim.clone().addScaledVector(delta.normalize(), distance);
  origin.y = Math.max(origin.y, 0.45);
  // Low ballistic arc at the selected launch speed. Gravity acts along -Y.
  const offset = aim.clone().sub(origin);
  const g = 9.81,
    k = speed * speed - g * offset.y;
  const disc = k * k - g * g * offset.lengthSq();
  if (disc < 0) {
    $("tip").textContent = "Target out of reach. Increase speed.";
    return;
  }
  const flight = Math.sqrt((2 * offset.lengthSq()) / (k + Math.sqrt(disc)));
  if (flight < 0.001) return;
  const velocity = offset.divideScalar(flight);
  velocity.y += (g * flight) / 2;
  const id = api._launch(
    ...origin.toArray(),
    ...velocity.toArray(),
    +$("mass").value,
  );
  if (!id) return;
  shots++;
  projectile = id;
  count = id + 1;
  frames[cursor] = frame();
  play(true);
}
function advance() {
  if (cursor >= limit) {
    play(false);
    return;
  }
  cursor++;
  if (cursor === frames.length) {
    count = api._advance();
    frames.push(frame());
    if (firstBreak < 0 && frames[cursor].links[2] > 0) firstBreak = cursor;
    if (frames[cursor].stats[4] > frames[peak].stats[4]) peak = cursor;
  }
  dirty = true;
}
function chart() {
  const scale = 46 / Math.max(1, frames[peak].stats[4]);
  const path = frames
    .map(
      (f, i) =>
        (i ? "L" : "M") +
        ((1000 * i) / limit).toFixed(1) +
        " " +
        (47 - f.stats[4] * scale).toFixed(1),
    )
    .join("");
  $("line").setAttribute("d", path);
  $("area").setAttribute(
    "d",
    path + "L" + (1000 * (frames.length - 1)) / limit + " 48H0Z",
  );
  $("peak").disabled = !peak;
  $("breakMarks").setAttribute(
    "d",
    frames
      .map((f, i) =>
        i > 0 && f.links[2] > frames[i - 1].links[2]
          ? "M" + ((1000 * i) / limit).toFixed(2) + " 0v10"
          : "",
      )
      .join(""),
  );
  $("max").textContent = formatForce(frames[peak].stats[4]);
}
function formatForce(n) {
  return n >= 1000 ? (n / 1000).toFixed(2) + " kN" : Math.round(n) + " N";
}
function display() {
  const { poses, vectors, stats, shots: seen } = frames[cursor];
  const firstShot = frames.findIndex((f) => f.shots > 0);
  const t =
    firstShot < 0
      ? 0
      : Math.min(1, Math.max(0, (cursor - firstShot - 26) / 115));
  camera.zoom = 1 - (kind === 2 ? 0.32 : 0.21) * t * t * (3 - 2 * t);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  blocks.count = balls.count = 0;
  for (let i = 11; i < poses.length; i += 11) {
    dummy.position.fromArray(poses, i);
    dummy.quaternion.fromArray(poses, i + 3);
    dummy.scale.fromArray(poses, i + 7);
    dummy.updateMatrix();
    const mat = poses[i + 10],
      obj = mat === 3 ? balls : blocks;
    if (obj === blocks) obj.setColorAt(obj.count, new T.Color(palette[mat]));
    obj.setMatrixAt(obj.count++, dummy.matrix);
  }
  blocks.instanceColor.needsUpdate =
    blocks.instanceMatrix.needsUpdate =
    balls.instanceMatrix.needsUpdate =
      true;
  arrows.forEach((a, i) => {
    const k = i * 7,
      n = vectors[k + 6];
    a.visible = $("vectors").checked && n >= 15;
    if (!a.visible) return;
    a.position.fromArray(vectors, k);
    a.setDirection(dir.fromArray(vectors, k + 3).normalize());
    a.setLength(0.4 + 0.56 * Math.log10(n / 15), 0.19, 0.13);
  });
  forceTag.hidden = true;
  if (arrows[0].visible && stats[4] >= 500) {
    const proj = arrows[0].position.clone().project(camera);
    if (
      Math.abs(proj.x) < 0.85 &&
      Math.abs(proj.y) < 0.8 &&
      Math.abs(proj.z) < 1
    ) {
      forceTag.hidden = false;
      forceTag.style.left = (proj.x + 1) * 50 + "%";
      forceTag.style.top = (1 - proj.y) * 50 + "%";
      forceTag.textContent = formatForce(stats[4]);
    }
  }
  const pts = [];
  for (let i = Math.max(0, cursor - 22); seen && i <= cursor; i++) {
    const p = frames[i].poses;
    if (frames[i].shots === seen)
      pts.push(new T.Vector3().fromArray(p, frames[i].projectile * 11));
  }
  trail.visible = pts.length > 1;
  if (trail.visible) {
    trail.geometry.dispose();
    trail.geometry = new T.BufferGeometry().setFromPoints(pts);
  }
  reticle.position.copy(aim);
  reticle.quaternion.copy(camera.quaternion);
  const reviewing = cursor < frames.length - 1;
  reticle.visible = !reviewing && shots < 8 && cursor < limit;
  $("fire").disabled = !reticle.visible;
  $("impactEnergy").textContent =
    Math.round(
      (+$("mass").value * Number($("velocity").value) ** 2) / 2,
    ).toLocaleString("en") + " J";
  $("round").textContent = seen + " / 8";
  $("state").textContent = reviewing
    ? "REPLAY"
    : playing
      ? "LIVE"
      : cursor
        ? "PAUSED"
        : "READY";
  $("contacts").textContent = stats[0];
  $("time").value = (cursor * dt).toFixed(3) + " s";
  $("seek").value = cursor;
  $("seek").style.setProperty("--pos", (cursor / limit) * 100 + "%");
  $("tip").textContent =
    cursor === limit
      ? "Run complete · Reset to launch again"
      : reviewing
        ? "Replay · " + formatForce(stats[4]) + " at this step"
        : !shots
          ? "Click to fire · Drag to orbit"
          : shots === 8
            ? "All rounds fired · Reset for another run"
            : formatForce(stats[4]) + " at this step · Click to fire";
  const { links, costs } = frames[cursor];
  $("broken").textContent = links[1] + " / " + links[0];
  $("damage").classList.toggle("damaged", links[2] > 0);
  $("split").textContent = links[2] + (links[2] === 16 ? " (cap)" : "");
  $("firstBreak").disabled = firstBreak < 0;
  $("save").disabled = frames.length < 2;
  $("links").disabled = !links[0];
  drawDamage(
    frames,
    cursor,
    $("links").getAttribute("aria-pressed") === "true",
  );
  drawProfile(costs);
  $("cost").textContent = cursor
    ? costs.reduce((a, b) => a + b, 0).toFixed(1) +
      " ms across " +
      cursor +
      " physics steps. Excludes rendering and replay capture."
    : "Fire a shot to measure CPU time.";
  renderer.render(scene, camera);
}
function tick(now) {
  requestAnimationFrame(tick);
  if (playing) {
    credit += Math.min(0.08, (now - last) / 1000) * Number($("speed").value);
    const old = frames.length;
    for (let n = 0; n < 8 && credit >= dt && playing; n++) {
      advance();
      credit -= dt;
    }
    if (frames.length > old) chart();
  }
  last = now;
  if (dirty) {
    display();
    dirty = false;
  }
}
function target(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(
    new T.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      1 - (2 * (e.clientY - r.top)) / r.height,
    ),
    camera,
  );
  blocks.computeBoundingSphere();
  const hit = ray.intersectObject(blocks, false)[0];
  if (hit) {
    aim.copy(hit.point);
    dirty = true;
  }
  return !!hit;
}
let down;
renderer.domElement.addEventListener(
  "pointerdown",
  (e) => (down = [e.clientX, e.clientY]),
);
renderer.domElement.addEventListener("pointermove", (e) => {
  if (api && !e.buttons && e.pointerType === "mouse") target(e);
});
renderer.domElement.addEventListener("pointerup", (e) => {
  if (
    api &&
    e.button === 0 &&
    down &&
    Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5 &&
    target(e)
  )
    fire();
  down = null;
});
for (const id of ["mass", "velocity"]) {
  const input = $(id);
  input.oninput = () => {
    $(id + "Out").value = input.value + (id === "mass" ? " kg" : " m/s");
    dirty = true;
    input.style.setProperty(
      "--progress",
      ((input.value - input.min) / (input.max - input.min)) * 100 + "%",
    );
  };
  input.oninput();
}
$("material").onchange = () => prepare(kind);
$("firstBreak").onclick = () => {
  if (firstBreak >= 0) {
    cursor = firstBreak;
    play(false);
  }
};
$("links").onclick = () => {
  const btn = $("links");
  const on = btn.getAttribute("aria-pressed") !== "true";
  btn.setAttribute("aria-pressed", String(on));
  btn.textContent = on ? "Hide bonds" : "Show bonds";
  dirty = true;
};
$("save").onclick = () => {
  const rows = [
    "scene,mode,step,shots,peak_contact_N,links,broken,splits,integration_ms_total,sweep_ms_total,collision_ms_total,solver_ms_total,validation_ms_total,assembly_ms_total",
  ];
  frames.forEach((f, i) =>
    rows.push(
      [
        stageNames[kind],
        $("material").selectedOptions[0].text,
        i,
        f.shots,
        f.stats[4],
        ...f.links.slice(0, 3),
        ...f.costs,
      ].join(","),
    ),
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([rows.join("\n")], { type: "text/csv" }),
  );
  a.download = "quantumbody-impact.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("fire").onclick = fire;
$("reset").onclick = () => prepare(kind);
$("camera").onclick = home;
$("full").onclick = () => document.body.classList.toggle("expanded");
$("vectors").onchange = () => (dirty = true);
$("seek").oninput = (e) => {
  play(false);
  cursor = Math.min(+e.target.value, frames.length - 1);
};
$("peak").onclick = () => {
  cursor = peak;
  play(false);
};
$("step").onclick = () => {
  if (api) {
    play(false);
    advance();
    chart();
  }
};
$("play").onclick = () => {
  if (cursor === limit) {
    cursor = 0;
    play(true);
  } else play(!playing);
};
document
  .querySelectorAll("[data-scene]")
  .forEach((b) => (b.onclick = () => prepare(+b.dataset.scene)));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.body.classList.remove("expanded");
  if (
    e.key.toLowerCase() === "f" &&
    !e.repeat &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  )
    fire();
});
try {
  api = await init({
    locateFile: (name) => new URL(name + "?v=fracture1", import.meta.url).href,
  });
  prepare(0);
  requestAnimationFrame(tick);
} catch (error) {
  $("tip").textContent =
    "Physics unavailable. Open CPU Profiler for recorded scenes.";
  console.error(error);
}
