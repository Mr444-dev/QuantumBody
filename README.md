# QuantumBody

**C++20 · OpenMP · ASP.NET Core 10 · Three.js**

**Did the block break, or did its joint give way?** I track both events separately. In one fixed shot, the tower lost nine joints while all 36 blocks stayed intact.

[**Launch Impact Lab ↗**](https://mr444-dev.github.io/QuantumBody/lab/) · [**Download MP4 · 20 s · Fracture test**](https://raw.githubusercontent.com/Mr444-dev/QuantumBody/main/docs/lab/fracture.mp4) · [Case study](https://portfolio.michaelrusinek.workers.dev/work/quantumbody/) · [Architecture](#from-a-request-to-a-replay) · [Raw data](docs/lab/fracture.csv)

[![Pier tower splitting in the Bonded preset](docs/overview/impact.gif)](https://raw.githubusercontent.com/Mr444-dev/QuantumBody/main/docs/lab/fracture.mp4)

## How it works

<a href="docs/lab/fracture.csv">
  <picture>
    <source media="(max-width: 700px)" srcset="docs/overview/mobile.svg">
    <img width="100%" src="docs/overview/overview.svg" alt="Fixed shot to Solver to Replay. Tower block splits. Same shot · synthetic thresholds. Brittle 16, Bonded 7, Tough 0.">
  </picture>
</a>

The chart counts **split blocks** only. The zero in Tough mode still leaves nine broken joints. In the interactive lab select the tower, enable **Show bonds**, then fire. These thresholds describe the model and cannot predict structural safety.

**Read the code** · [C++ model](src/fracture.hpp) · [Browser experiment](web/lab/fracture.js) · [Regression checks](tools/check-fracture.mjs) · [Equations](docs/fracture.md)

## Reproduce the comparison

The preview shows the **Bonded** tower. In the fixed shot comparison, seven blocks split in that mode. To see the difference, enable **Show bonds**, press **F** and jump to **First fracture**. You can scrub the impact, inspect forces and export a step trace.

![Broken joints and split blocks for three structures and three strength presets](docs/lab/comparison.png)

The experiment uses breakable point connections and a single generation of box subdivision. Thresholds are synthetic. Each configuration has one fixed shot and a six second control without a projectile. The brittle wall and tower reached the split limit.

[Connection graph and equations](docs/fracture.md) · [C++ implementation](src/fracture.hpp) · [Baseline loose blocks](docs/impact.md)

## CPU Profiler

[CPU Profiler](https://mr444-dev.github.io/QuantumBody/lab/replay.html) · [Watch the 15 second demo (MP4)](https://raw.githubusercontent.com/Mr444-dev/QuantumBody/main/docs/lab/viewport.mp4) · [Run the API](docs/lab/README.md) · [BPMN process](docs/lab/review.bpmn) · [Build native](#build)

[![Dynamics Lab showing a 500 sphere simulation beside the five stage CPU profile](docs/lab/viewport.png)](https://mr444-dev.github.io/QuantumBody/lab/replay.html)

**Follow one body.** Pause Particle field, select a sphere and scrub the timeline. The amber line traces its sampled path. The chart switches from the mean height of all 500 spheres to the selected sphere. Advance one sample at a time to inspect the landing.

**Find the expensive work.** In the [recorded swarm](web/lab/swarm.metrics.json), solving contacts and sweeping bounds account for **88.6%** of measured step time together. The Pareto view ranks phases by total cost. Teal bars identify the first group to reach 80%. Amber ticks mark the cumulative share. These are totals across the run, independent of the playback cursor.

[Local API and PostgreSQL walkthrough, earlier UI](docs/lab/walkthrough.mp4)

## Should physics use four CPU threads?

I built this lab to answer a scheduling question that a smooth video cannot settle. Try **Box stack** in the [public viewer](https://mr444-dev.github.io/QuantumBody/lab/replay.html), drag to orbit and inspect how much step time goes into solving contacts. Switch to **Particle field** to see how the distribution changes. Public playback uses recorded C++ runs. The local service runs new experiments and saves their metrics.

![One versus four integration threads with six samples per configuration](docs/lab/threads.png)

**I kept one thread as the default.** On an i3 13100F, median P95 went from 0.556 to 0.573 ms for the swarm and from 3.317 to 3.382 ms for the stack. Only integration ran in parallel. The solver dominated the recorded stack profile. These small differences do not establish a general slowdown. The serialized trajectories matched at every step for both worker counts in this build.

[Raw data](docs/lab/workers.json) · [Method and failure analysis](docs/lab/README.md) · [Scaling study](#cpu-performance) · [Solver pipeline](#inside-a-step)

## From a request to a replay

```mermaid
flowchart LR
  UI[Three.js lab] -->|POST run| API[ASP.NET Core 10]
  API -->|Bounded process| CPU[C++20 solver]
  CPU -->|Metrics and poses| API
  API -->|JSONB summary| DB[(PostgreSQL)]
  DB -->|Recent runs| API
  API -->|Replay and profile| UI
```

The [service](api/Program.cs) limits concurrent jobs, validates scene options and cancels overdue processes. The [integration check](tools/check_api.py) verifies invalid requests, a native stack run, timing totals and a database round trip. The local API binds to loopback in [Compose](compose.yaml). Only static files are hosted on GitHub Pages.

## Classic replay and CSV export

What happens in the first two seconds after 500 spheres start falling? Use the recorded states to follow their mean height without building the C++ engine.

![The seed 42 trajectory in a browser with playback controls and the mean height chart](docs/interactive-preview.jpg)

**[Explore the replay](https://portfolio.michaelrusinek.workers.dev/demos/quantumbody/)** · [Case study](https://portfolio.michaelrusinek.workers.dev/work/quantumbody/) · [Browser source](web/)

**Try it.** Orbit the camera, play at quarter speed or step through the 31 stored states. The seed 42 scene has 500 moving bodies and one fixed floor. The chart excludes the floor. The solver runs at 120 Hz and the recording samples every 30 steps. Choose **Go to minimum** to inspect the first recorded state with the lowest mean height. **Height CSV** exports the time and mean Y of the dynamic bodies at each saved state. A lower point between samples can go unobserved. Open another version 1 JSON trajectory to inspect your own run.

From the repository root, run `python -m http.server 8000 --bind 127.0.0.1 --directory web` and open [localhost:8000](http://localhost:8000/). The browser view needs no account or API key.


## CPU performance

The scaling study below uses the original single contact solver. It predates the optional persistent contact path and the phase timers. For the newer build, use the [worker comparison](docs/lab/README.md#how-to-read-the-measurements). The two studies vary different inputs and cannot establish a speedup between versions.

How much work does collision detection discard before the solver sees a contact? In the 500 sphere scene the sweep found **5,118,300** pairs with overlapping X intervals over 900 steps. Only **350,860** survived the full bounding box check. Every survivor produced a contact in this run.

![CPU step latency and collision pair counts for 125 to 2000 moving spheres](docs/swarm.png)

| Moving spheres | Median P50 | Median P95 | X overlaps per step |
| ---: | ---: | ---: | ---: |
| 125 | 0.094 ms | 0.130 ms | 715 |
| 250 | 0.192 ms | 0.281 ms | 2,080 |
| 500 | 0.392 ms | 0.571 ms | 5,687 |
| 1,000 | 0.827 ms | 1.148 ms | 16,128 |
| 2,000 | 1.712 ms | 2.368 ms | 45,450 |

Five processes per size on an Intel Core i3 13100F, Windows x64, MSVC Release. Each process runs 900 steps at a fixed 120 Hz with seed 42 and one static floor. The interval is 8.33 ms. The timer covers physics only. Rendering, recording and application work would also need time in a live simulation.

**What changes with scale?** Four times as many spheres from 500 to 2,000 produced about eight times as many X overlaps. The grid also grows wider and taller, so the workloads differ in how quickly bodies reach the floor. A dense pile of rotated boxes would exercise different collision paths and could reject more bounding box candidates.

[Raw measurements](docs/swarm.json) · [Reproduce the figure](docs/benchmark.md) · [Measurement script](tools/measure.py)

## Inside a step

```mermaid
flowchart TD
  A["Seeded scene and fixed timestep"] --> B["Integrate forces and orientation"]
  B --> C["Sort bounds by minimum X then body ID"]
  C --> D["Sweep X intervals and filter static pairs"]
  D --> E["Check all three bounding box axes"]
  E --> F["Sphere tests or 15 axis box SAT"]
  F --> G["Resolve normal impulses and friction"]
  G --> H["Validate state and finish timing"]
  H --> I["CLI summary and optional step CSV"]
  H --> J["Sampled pose JSON"]
  J --> K["Browser replay"]
```

The [scene factory](src/scenes.cpp) defines the initial conditions. [World](src/world.cpp) owns the bodies and reuses scratch buffers between steps. The [CLI](src/main.cpp) handles files and percentiles outside the timed step. The [viewer](web/) plays stored poses without recomputing collisions.

## What works today

- C++20 physics library with optional OpenMP runtime support.
- Fixed-step semi-implicit Euler integration for linear motion and normalized quaternion orientation.
- Sphere and oriented-box shapes; sphere-sphere, sphere-OBB, and OBB-OBB narrow-phase checks (15-axis SAT).
- Sweep-and-prune broad phase using conservative world AABBs.
- Iterative sequential impulses for normal response and Coulomb friction, including angular impulse response and penetration bias.
- Deterministic built-in `stack`, `swarm`, and `drop` scenes, plus a `failure-lab` stress scene.
- JSON trajectory export, CSV per-step metrics, and an offline isometric replay viewer.
- Ten CTest suites cover fracture conservation, face persistence, full stack stability, core integration, determinism, sphere/floor and box/floor contacts, box-stack stability, deep sphere-inside-OBB recovery, and zero allocations after warm-up.
- `World::step()` retains broad-phase proxy, candidate-pair, and solver-contact buffers between calls. A replacement global C++ allocation probe confirms zero `operator new` calls for a warmed, stable workload.
- GitHub Actions build and test workflow on Windows and Ubuntu.

## Build

Requirements: CMake 3.21+, and a C++20 compiler (MSVC 2022, GCC 11+, or Clang 14+).

```powershell
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
```

On a single-configuration generator such as Ninja, `-C Release` is harmless for CTest; configure with `-DCMAKE_BUILD_TYPE=Release` as shown.

## Run a scene

```powershell
.\build\Release\quantumbody.exe --scene stack --steps 600
.\build\Release\quantumbody.exe --scene swarm --count 500 --seed 42 --steps 900
.\build\Release\quantumbody.exe --scene drop --csv work\drop.csv
```

The program prints one JSON metrics record to stdout. `--csv FILE` writes step time, broad-phase candidate count, and contact count per step. Example scene names and all flags are listed by `quantumbody --help`.

## Record and inspect a replay

CSV timing and JSON poses now come from the same world in one simulation pass. The initial pose, each sample interval and the final pose are recorded. Serialization runs outside the step timer but can still affect subsequent timings. For comparable timing trials run without either export.

The viewer follows recorded timestamps, carrying partial frame time across display refreshes. Use single step to inspect each stored pose. Local imports are limited to 32 MiB, 10,000 bodies, 100,000 frames and one million poses.

```powershell
.\build\Release\quantumbody.exe --scene stack --steps 600 --record-every 3 --trajectory web\trajectory.json
.\build\Release\quantumbody.exe --scene swarm --count 500 --seed 42 --steps 900 --record-every 30 --trajectory web\replay-501-seed42.json
python -m http.server 8000
```

Open `http://localhost:8000/web/` and load `trajectory.json` with the file picker. The viewer also accepts `?file=trajectory.json` when the replay sits next to `index.html`.

The viewer starts with the first frame of the checked-in [501-body seed-42 replay](web/replay-501-seed42.json), which records 31 states across 7.5 simulated seconds. Serve the repository root and open `http://localhost:8000/web/?file=replay-501-seed42.json` to inspect it.

## Example output

The JSON summary includes the seed, body count, simulated duration, sum of measured step durations, steps/second, p50/p95/p99 step time, and aggregate broad-phase/contact counts. Times depend on compiler, build mode, and hardware. Run multiple trials before drawing performance conclusions.

## Repository map

```text
include/quantumbody/   Public math, body, world, and scene API
src/                  Solver, collision pipeline, scenes, and CLI
tests/                Small deterministic verification suite
web/                  Classic viewer and Three.js Dynamics Lab
api/                  ASP.NET Core process host and PostgreSQL history
docs/                 Architecture, algorithms, scope, and roadmap
.github/workflows/    Windows and Ubuntu CI
```

## Physics model and current limits

See [docs/architecture.md](docs/architecture.md) for the update pipeline, [docs/physics.md](docs/physics.md) for formulas and solver conventions, and [docs/benchmark.md](docs/benchmark.md) for the scaling study and historical sample. The default solver uses a single contact. Pass `--persistent` to clip box faces and reuse normal impulses. Edge contacts retain the midpoint fallback. Sphere centers fully inside boxes use the nearest-face normal and radius-plus-face-distance penetration fallback. The broad phase is a one-axis sweep and can degrade in highly overlapping scenes. Shapes are limited to spheres and boxes. CCD, articulated joints, sleeping, SIMD, GPU compute, fluid/cloth solvers, and live rendering are not implemented yet.

## Roadmap

1. Improve contact manifolds and regression coverage; add SAT reference cases.
2. Add persistent friction anchors, distance/hinge constraints, and a chain scene.
3. Add XPBD cloth and a neighbor-grid SPH fluid scene.
4. Add an optional CUDA compute backend with CPU/GPU parity checks.
5. Replace replay-only visualization with an interactive real-time debug renderer and profiler.
6. Extend continuous collision detection coverage once a swept solver exists.

## Copyright and reuse

Original project source code by Michał Rusinek (Mr444-dev) is not offered under an open-source license; all rights are reserved. See [LICENSE](LICENSE).

---

Polish documentation: [README.pl.md](README.pl.md).
