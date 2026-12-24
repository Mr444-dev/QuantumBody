import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import init from "../web/lab/engine.js";
const wasmBinary = await readFile(
  new URL("../web/lab/engine.wasm", import.meta.url),
);
const sim = await init({ wasmBinary });
const stats = () =>
  sim.HEAPF32.slice(sim._statsBuffer() / 4, sim._statsBuffer() / 4 + 5);
const positions = (n) =>
  sim.HEAPF32.slice(sim._poseBuffer() / 4, sim._poseBuffer() / 4 + n * 11);
for (let scene = 0; scene < 3; scene++) {
  for (const shoot of [false, true]) {
    const n = sim._prepare(scene);
    const initial = positions(n);
    assert(n > 1 && initial.length === n * 11);
    assert(initial.every(Number.isFinite));
    let peak = 0,
      maxUnforced = 0;
    if (shoot)
      assert.equal(
        sim._launch(scene === 0 ? -1.6 : 0, 1.8, 8, 0, 1, -31, 12),
        n,
      );
    for (let i = 0; i < 720; i++) {
      sim._advance();
      assert(positions(n).every(Number.isFinite), "Nonfinite body pose");
      const values = stats();
      assert(values.every(Number.isFinite));
      const vectorStart = sim._vectorBuffer() / 4;
      const vectors = sim.HEAPF32.subarray(vectorStart, vectorStart + 84);
      assert.equal(vectors[6], values[4]);
      for (let j = 13; j < vectors.length; j += 7)
        assert(vectors[j] <= vectors[j - 7]);
      if (!shoot) {
        const current = positions(n);
        for (let j = 11; j < current.length; j += 11) {
          maxUnforced = Math.max(
            maxUnforced,
            Math.hypot(
              ...[0, 1, 2].map((k) => current[j + k] - initial[j + k]),
            ),
          );
        }
      }
      peak = Math.max(peak, values[4]);
    }
    const last = positions(n);
    assert(last.every(Number.isFinite));
    let moved = 0,
      drift = 0;
    for (let i = 11; i < n * 11; i += 11) {
      const delta = Math.hypot(
        ...[0, 1, 2].map((j) => last[i + j] - initial[i + j]),
      );
      drift = Math.max(delta, drift);
      if (delta > 0.5) moved++;
    }
    if (shoot) {
      assert(moved >= 5 && peak > 1000);
    } else {
      assert(maxUnforced < 0.1, "Unforced drift above 10 cm");
    }
    console.log({ scene, shoot, moved, drift, peak, maxUnforced });
  }
}

sim._prepare(0);
assert.equal(sim._launch(0, 0, 0, 0, 0, 0, 12), 0);
for (let i = 0; i < 8; i++) assert(sim._launch(i, 2, 8, 0, 0, -12, 2) > 0);
assert.equal(sim._launch(0, 2, 8, 0, 0, -12, 2), 0);
