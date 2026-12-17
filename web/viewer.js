'use strict';
const $ = (id) => document.getElementById(id);

const canvas = $('view'),
  ctx = canvas.getContext('2d');
const palette = ['#6bf8e1', '#56c5ff', '#b8a3ff', '#ffbf70', '#87f2ff'];
let replay,
  frame = 0,
  scale,
  angle,
  focus,
  radius,
  heights,
  playing = false,
  clock,
  playhead,
  serial = 0;
function project(x, y, z, cx, cy) {
  const a = x * Math.cos(angle) - z * Math.sin(angle),
    b = x * Math.sin(angle) + z * Math.cos(angle);
  return [cx + a * scale, cy + (b * 0.46 - y * 0.888) * scale];
}
function drawBox(meta, pose, cx, cy, color) {
  const [x, y, z, qx, qy, qz, qw] = pose,
    [hx, hy, hz] = meta.size;

  const c = [
    [-hx, -hy, -hz],
    [hx, -hy, -hz],
    [hx, -hy, hz],
    [-hx, -hy, hz],
    [-hx, hy, -hz],
    [hx, hy, -hz],
    [hx, hy, hz],
    [-hx, hy, hz],
  ];

  const rotate = (v) => {
    const [vx, vy, vz] = v;
    const tx = 2 * (qy * vz - qz * vy),
      ty = 2 * (qz * vx - qx * vz),
      tz = 2 * (qx * vy - qy * vx);
    return [
      vx + qw * tx + (qy * tz - qz * ty),
      vy + qw * ty + (qz * tx - qx * tz),
      vz + qw * tz + (qx * ty - qy * tx),
    ];
  };

  const p = c.map((v) => {
    const r = rotate(v);
    return project(x + r[0], y + r[1], z + r[2], cx, cy);
  });

  const faces = [
    [0, 1, 2, 3, '#334e47'],
    [0, 4, 5, 1, '#426b5d'],
    [1, 5, 6, 2, '#52826d'],
    [2, 6, 7, 3, '#75b893'],
    [3, 7, 4, 0, '#426b5d'],
    [4, 7, 6, 5, '#83cba0'],
  ];

  faces.forEach((f) => {
    ctx.beginPath();
    ctx.moveTo(...p[f[0]]);
    for (let i = 1; i < 4; i++) ctx.lineTo(...p[f[i]]);
    ctx.closePath();
    ctx.fillStyle = color || f[4];
    ctx.globalAlpha = meta.static ? 0.38 : 0.92;
    ctx.fill();
    ctx.strokeStyle = meta.static ? '#668078' : '#b9f0d4';
    ctx.globalAlpha = meta.static ? 0.35 : 0.32;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

function drawSphere(meta, pose, cx, cy, color) {
  const [x, y, z] = pose,
    [rx, ry] = project(x, y, z, cx, cy),
    r = Math.max(2, meta.size[0] * scale * 0.88);

  const grad = ctx.createRadialGradient(rx - r * 0.23, ry - r * 0.45, r * 0.08, rx, ry, r);
  grad.addColorStop(0, '#e8fff1');
  grad.addColorStop(0.26, color);
  grad.addColorStop(1, '#24483d');

  ctx.beginPath();
  ctx.ellipse(rx, ry, r, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.globalAlpha = meta.static ? 0.48 : 0.96;
  ctx.fill();
  ctx.strokeStyle = '#cbf5dc';
  ctx.globalAlpha = 0.35;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function draw() {
  if (!replay) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const d = Math.min(2, devicePixelRatio || 1);
  canvas.width = w * d;
  canvas.height = h * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  scale = (((Math.min(w, h) * 0.43) / radius) * Number($('zoom').value)) / 100;
  angle = (Number($('orbit').value) * Math.PI) / 180;
  const origin = project(...focus, 0, 0),
    cx = w / 2 - origin[0],
    cy = h / 2 - origin[1];
  const data = replay.frames[frame];
  const order = replay.bodies.map((b, i) => ({
    b,
    p: data.poses[i],
    i,
    depth:
      data.poses[i][0] * Math.sin(angle) +
      data.poses[i][2] * Math.cos(angle) +
      data.poses[i][1] * 0.52,
  }));
  order.sort((a, b) => Number(b.b.static) - Number(a.b.static) || a.depth - b.depth);
  for (const { b, p, i } of order) {
    const color = b.static ? '#31577e' : palette[i % palette.length];
    if (b.type === 'sphere') drawSphere(b, p, cx, cy, color);
    else drawBox(b, p, cx, cy, color);
    if (b.static && b.type === 'box' && p[4] === 0 && p[3] === 0 && p[5] === 0) {
      ctx.strokeStyle = '#87afd533';
      ctx.lineWidth = 0.8;
      for (let j = -12; j <= 12; j++)
        for (const axis of [0, 2]) {
          ctx.beginPath();
          for (const end of [-1, 1]) {
            const pos = [...p];
            pos[axis] += (j / 12) * b.size[axis];
            pos[2 - axis] += end * b.size[2 - axis];
            pos[1] += b.size[1];
            ctx.lineTo(...project(...pos.slice(0, 3), cx, cy));
          }
          ctx.stroke();
        }
    }
  }
}
let animationId;
function pause() {
  cancelAnimationFrame(animationId);
  playing = false;
  $('play').textContent = '▶ Play';
}
function seek(index) {
  if (!replay) return;
  frame = Math.min(replay.frames.length - 1, Math.max(0, index));
  $('scrub').value = frame;
  $('frame').textContent = frame + 1 + '/' + replay.frames.length;
  $('time').textContent = replay.frames[frame].t.toFixed(2) + ' s';
  $('height').textContent = heights[frame].toFixed(2) + ' units';
  $('point').setAttribute('cx', points[frame][0]);
  $('point').setAttribute('cy', points[frame][1]);
  draw();
}
let points;
function load(data) {
  const valid = (a, n) =>
    Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e10);
  if (
    data?.version !== 1 ||
    !Number.isFinite(data.dt) ||
    data.dt <= 0 ||
    !Array.isArray(data.bodies) ||
    !data.bodies.length || data.bodies.length > 10000 ||
    !Array.isArray(data.frames) ||
    !data.frames.length || data.frames.length > 100000 ||
    data.bodies.length * data.frames.length > 1000000 ||
    data.bodies.some(
      (b) => !b || typeof b.static !== 'boolean' || !['box', 'sphere'].includes(b.type) || !valid(b.size, 3) || b.size.some((n) => n <= 0),
    ) ||
    data.frames.some(
      (f, i) =>
        !f || !Number.isFinite(f.t) || f.t < 0 || f.t > 1e10 ||
        (i > 0 && f.t <= data.frames[i - 1].t) ||
        !Array.isArray(f.poses) ||
        f.poses.length !== data.bodies.length ||
        f.poses.some((p) => !valid(p, 7)),
    )
  )
    throw Error('Choose a valid version 1 trajectory with ordered timestamps.');
  const ids = data.bodies.flatMap((b, i) => (b.static ? [] : [i]));
  if (!ids.length) throw Error('This viewer requires a moving body.');
  const min = [Infinity, Infinity, Infinity],
    max = min.map(() => -Infinity);
  heights = data.frames.map((f) => {
    let sum = 0;
    for (const i of ids) {
      const p = f.poses[i];
      sum += p[1];
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], p[a] - data.bodies[i].size[a]);
        max[a] = Math.max(max[a], p[a] + data.bodies[i].size[a]);
      }
    }
    return sum / ids.length;
  });
  focus = min.map((v, i) => (v + max[i]) / 2);
  radius = Math.max(1, Math.hypot(...max.map((v, i) => v - focus[i])) * 0.86);
  const high = heights.reduce((a, b) => Math.max(a, b)),
    low = heights.reduce((a, b) => Math.min(a, b));
  const start = data.frames[0].t,
    duration = data.frames.at(-1).t - start;
  points = heights.map((v, i) => [
    6 + (288 * (data.frames[i].t - start)) / (duration || 1),
    84 - (76 * (v - low)) / (high - low || 1),
  ]);
  const line = 'M' + points.join(' L');
  $('curve').setAttribute('d', line);
  $('area').setAttribute('d', line + ' L294,90 L6,90 Z');
  pause();
  replay = data;
  const lowest = heights.indexOf(low);
  $('minimum').textContent = 'Lowest sample · ' + low.toFixed(2) + ' units at ' +
    data.frames[lowest].t.toFixed(3) + ' s';
  $('lowest').disabled = $('export').disabled = false;
  $('lowest').onclick = () => {
    pause();
    seek(lowest);
  };
  $('export').onclick = () => {
    const rows = data.frames.map((f, i) => [i + 1, f.t, heights[i]].join(','));
    rows.unshift('state,time_s,mean_dynamic_y_units');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([rows.join('\r\n') + '\r\n'], { type: 'text/csv' }));
    link.download = 'trajectory-heights.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  $('scene').textContent =
    String(data.scene || 'Scene').replace(/^./, (c) => c.toUpperCase()) + ' replay';
  $('count').textContent = data.bodies.length.toLocaleString('en');
  $('status').textContent =
    ids.length +
    ' dynamic bodies  ·  ' +
    duration.toFixed(2) +
    ' s recorded  ·  ' +
    (data.dt * 1000).toFixed(2) +
    ' ms physics step';
  $('scrub').max = data.frames.length - 1;
  $('play').disabled = data.frames.length < 2;
  seek(0);
}
async function openFile(read) {
  const id = ++serial;
  try {
    const data = await read();
    if (id === serial) load(data);
  } catch (e) {
    if (id === serial)
      $('status').textContent =
        'Could not open replay. ' + e.message + ' Use Open JSON to select a trajectory.';
  }
}
function sample(name) {
  openFile(async () => {
    const r = await fetch('./' + name);
    if (!r.ok) throw Error('Unavailable file.');
    return r.json();
  });
}
$('sample').onclick = () => sample('replay-501-seed42.json');
$('open').onclick = () => $('file').click();
$('file').onchange = (e) => {
  const f = e.target.files[0];
  if (f) openFile(async () => {
    if (f.size > 32 * 1024 * 1024) throw Error('Replay exceeds 32 MiB.');
    return JSON.parse(await f.text());
  });
};
$('prev').onclick = () => {
  pause();
  seek(frame - 1);
};
$('next').onclick = () => {
  pause();
  seek(frame + 1);
};
$('scrub').oninput = (e) => {
  pause();
  seek(+e.target.value);
};
$('zoom').oninput = $('orbit').oninput = draw;
$('reset').onclick = () => {
  $('zoom').value = 100;
  $('orbit').value = 23;
  draw();
};
let drag;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = [e.clientX, +$('orbit').value];
};
canvas.onpointermove = (e) => {
  if (drag) {
    $('orbit').value = drag[1] + (e.clientX - drag[0]) * 0.55;
    draw();
  }
};
canvas.onlostpointercapture = () => {
  drag = null;
};
function tick(now) {
  if (!playing) return;
  playhead += Math.max(0, now - clock) * Number($('speed').value) / 1000;
  clock = now;
  let target = frame;
  while (target + 1 < replay.frames.length && replay.frames[target + 1].t <= playhead) target++;
  if (target !== frame) seek(target);
  if (frame === replay.frames.length - 1) pause();
  else animationId = requestAnimationFrame(tick);
}
$('play').onclick = () => {
  if (!replay) return;
  if (playing) return pause();
  if (frame === replay.frames.length - 1) seek(0);
  playhead = replay.frames[frame].t;
  playing = true;
  clock = performance.now();
  $('play').textContent = 'Ⅱ Pause';
  animationId = requestAnimationFrame(tick);
};
new ResizeObserver(draw).observe(canvas);
const name = new URLSearchParams(location.search).get('file');
sample(name && /^[\w.-]+\.json$/i.test(name) ? name : 'replay-501-seed42.json');
