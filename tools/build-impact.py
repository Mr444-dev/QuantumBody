"""Run with the Emscripten SDK environment active at the repository root."""
from pathlib import Path
import shutil
import subprocess
compiler = shutil.which("em++")
if not compiler:
    raise SystemExit("Activate Emscripten first")
subprocess.run([compiler, "-std=c++20", "-O3", "-Iinclude", "src/world.cpp",
                "src/impact.cpp", "--no-entry", "-sMODULARIZE=1", "-sEXPORT_ES6=1",
                "-sEXPORTED_RUNTIME_METHODS=HEAPF32", "-sENVIRONMENT=web",
                "-o", str(Path("web/lab/engine.js"))],check=True)
loader = Path("web/lab/engine.js")
loader.write_bytes(("\n".join(line.rstrip() for line in loader.read_text().splitlines())+"\n").encode())
