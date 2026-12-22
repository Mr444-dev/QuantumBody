"""Measure scheduling overhead and verify identical poses in a single build."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from statistics import median

def run(scene, workers, *extra):
    args = [sys.argv[1], "--scene", scene, "--count", "500", "--seed", "42",
            "--steps", "600", "--workers", str(workers), *extra]
    return json.loads(subprocess.check_output(args))

results = []
with tempfile.TemporaryDirectory() as tmp:
    for scene in ("stack", "swarm"):
        flags = ["--persistent"] if scene == "stack" else []
        paths = [Path(tmp) / str(n) for n in (1, 4)]
        for n, path in zip((1, 4), paths):
            run(scene, n, *flags, "--trajectory", str(path), "--record-every", "1")
        if paths[0].read_bytes() != paths[1].read_bytes():
            raise ValueError(f"{scene} diverged")
        for i in range(6):
            for workers in ((1, 4) if i % 2 == 0 else (4, 1)):
                results.append(run(scene, workers, *flags))
        for workers in (1, 4):
            group = [r for r in results if r["workers"] == workers and r["scene"] == scene]
            print(scene, workers, median(r["step_ms_p95"] for r in group),
                  median(r["phase_ms_total"]["integration"] for r in group))
Path(sys.argv[2]).write_text(json.dumps(results, indent=2)+"\n", encoding="utf-8")

