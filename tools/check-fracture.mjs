import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import init from "../web/lab/engine.js";
const sim = await init({
  wasmBinary: await readFile(
    new URL("../web/lab/engine.wasm", import.meta.url),
  ),
});
function run(scene, mode, fire) {
  const initial = sim._prepare(scene);
  assert.equal(sim._configure(mode), 1);
  const j = sim._jointBuffer() / 4;
  const links = sim.HEAPF32[j];
  assert(links > 0);
  if (fire) sim._launch(scene === 0 ? -1.6 : 0, 1.8, 8, 0, 1, -31, 12);
  let broken = 0,
    splits = 0,
    drift = 0;
  const p = sim._poseBuffer() / 4;
  const rest = sim.HEAPF32.slice(p, p + 11 * initial);
  for (let i = 0; i < 720; i++) {
    const n = sim._advance();
    const heap = sim.HEAPF32;
    assert(heap[j + 1] >= broken && heap[j + 2] >= splits);
    broken = heap[j + 1];
    splits = heap[j + 2];
    assert(broken <= links && splits <= 16);
    assert.equal(n, initial + Number(fire) + splits * 3);
    for (let id = 1; id < n; id++) {
      const k = id * 11;
      const d = Math.hypot(
        ...[0, 1, 2].map((a) => heap[p + k + a] - (rest[k + a] ?? 0)),
      );
      assert(Number.isFinite(d));
      if (!fire) drift = Math.max(drift, d);
    }
  }
  console.log(
    [scene, mode, fire, links, broken, splits, drift.toFixed(3)].join(","),
  );
  return { broken, splits, drift };
}
for (const scene of [0, 1, 2]) {
  for (const mode of [1, 2, 3]) {
    const control = run(scene, mode, false);
    assert(control.drift < 0.1 && control.broken === 0 && control.splits === 0);
    const hit = run(scene, mode, true);
    if (mode === 1) assert(hit.broken > 0 && hit.splits > 0);
    assert.equal(sim._configure(1), 0);
    const ptr = sim._phaseBuffer() / 4;
    assert(
      sim.HEAPF32.slice(ptr, ptr + 6).every(
        (t) => Number.isFinite(t) && t >= 0,
      ),
    );
  }
}

sim._prepare(0);
assert.equal(sim._configure(4), 0);
assert.equal(sim._configure(-1), 0);
assert.equal(sim._launch(0, 1, 1, 0, NaN, 0, 4), 0);
