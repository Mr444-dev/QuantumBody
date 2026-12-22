import * as T from "three";

export function createDamageView(scene) {
  const lines = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(256 * 6), 3);
  const colors = new T.BufferAttribute(new Float32Array(256 * 6), 3);
  lines.setAttribute("position", xyz);
  lines.setAttribute("color", colors);
  const overlay = new T.LineSegments(
    lines,
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.83,
      depthTest: false,
    }),
  );
  overlay.renderOrder = 4;
  overlay.frustumCulled = false;
  const chips = new T.InstancedMesh(
    new T.TetrahedronGeometry(1),
    new T.MeshStandardMaterial({ roughness: 0.7 }),
    384,
  );
  chips.frustumCulled = false;
  const dummy = new T.Object3D();
  const color = new T.Color();
  scene.add(chips, overlay);
  const dustMap = document.createElement("canvas");
  dustMap.width = dustMap.height = 96;
  const paint = dustMap.getContext("2d");
  const gradient = paint.createRadialGradient(48, 48, 1, 48, 48, 48);
  gradient.addColorStop(0, "#ffe6c4ac");
  gradient.addColorStop(0.45, "#e7c3935c");
  gradient.addColorStop(1, "#e7c39300");
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, 96, 96);
  const map = new T.CanvasTexture(dustMap);
  const dust = Array.from({ length: 16 }, () => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map, transparent: true, depthWrite: false }),
    );
    sprite.visible = false;
    scene.add(sprite);
    return sprite;
  });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return function draw(frames, index, show) {
    const { poses, links } = frames[index];
    overlay.visible = show;
    let n = 0;
    if (show) {
      for (let i = 3; i < links.length; i += 3) {
        const stress = links[i + 2];
        if (stress < 0) continue;
        color
          .set(0x59e5ff)
          .lerp(new T.Color(0xff6424), Math.min(1, stress * 1.5));
        for (let j = 0; j < 2; j++) {
          const p = links[i + j] * 11;
          xyz.setXYZ(n, poses[p], poses[p + 1], poses[p + 2]);
          colors.setXYZ(n, color.r, color.g, color.b);
          n++;
        }
      }
      lines.setDrawRange(0, n);
      xyz.needsUpdate = colors.needsUpdate = true;
    }
    chips.count = 0;
    let plume = 0;
    for (const s of dust) s.visible = false;
    if (reduced) return;
    // Replay these visual chips from the same event and timestep when scrubbing.
    for (let f = index; f > Math.max(0, index - 54); f--) {
      const current = frames[f],
        prior = frames[f - 1];
      if (current.links[2] === prior.links[2]) continue;
      const t = (index - f) / 120;
      for (let p = 11; p < prior.poses.length; p += 11) {
        if (current.poses[p + 10] !== 4 || prior.poses[p + 10] === 4) continue;
        if (plume < dust.length) {
          const s = dust[plume++];
          s.visible = true;
          s.position.fromArray(prior.poses, p);
          s.position.y += t * 0.65;
          s.scale.setScalar(1.15 + t * 6);
          s.material.opacity = 0.85 * (1 - t / 0.45);
        }
        for (let j = 0; j < 24 && chips.count < 384; j++) {
          const phi = j * 2.39996 + p;
          const radius = 0.35 + t * (2 + (j % 7));
          const y = prior.poses[p + 1] + (0.9 + (j % 5)) * t - 4.905 * t * t;
          if (y < 0) continue;
          dummy.position.set(
            prior.poses[p] + Math.cos(phi) * radius,
            y,
            prior.poses[p + 2] + Math.sin(phi) * radius,
          );
          dummy.rotation.set(t * 9, phi + t * 12, phi);
          dummy.scale.setScalar((0.06 + (j % 4) * 0.025) * (1 - t / 0.45));
          dummy.updateMatrix();
          chips.setMatrixAt(chips.count, dummy.matrix);
          chips.setColorAt(
            chips.count++,
            color.set(j % 3 ? 0xffb366 : 0xfff4df),
          );
        }
      }
    }
    chips.instanceMatrix.needsUpdate = true;
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
  };
}

export function profileView(root) {
  const names = [
    "Integration",
    "Sweep",
    "Collision",
    "Solver",
    "Validation",
    "Bonds & fracture",
  ];
  const rows = names.map((name) => {
    const row = document.createElement("div");
    row.className = "phase";
    row.innerHTML = "<span></span><div><b></b><i></i></div><output></output>";
    row.firstChild.textContent = name;
    root.append(row);
    return row;
  });
  return (values) => {
    const total = values.reduce((a, b) => a + b, 0);
    let cumulative = 0;
    const order = Array.from(values.keys()).sort(
      (a, b) => values[b] - values[a],
    );
    for (const [rank, id] of order.entries()) {
      const row = rows[id];
      const share = total ? (100 * values[id]) / total : 0;
      row.style.order = rank;
      row.classList.toggle("major", total > 0 && cumulative < 80);
      cumulative += share;
      row.querySelector("b").style.width = share + "%";
      row.querySelector("i").style.left = Math.min(100, cumulative) + "%";
      row.lastChild.textContent = total ? share.toFixed(1) + "%" : "—";
      row.title =
        values[id].toFixed(2) +
        " ms · " +
        cumulative.toFixed(1) +
        "% cumulative";
    }
  };
}
