# Impact Lab | Loose block baseline

[Launch in a browser](https://mr444-dev.github.io/QuantumBody/lab/) · [Watch the run](https://raw.githubusercontent.com/Mr444-dev/QuantumBody/main/docs/lab/impact.mp4) · [C++ scene adapter](../src/impact.cpp)

Select **Loose blocks** to reproduce this baseline. The current default is **Bonded**. See [fracture and connections](fracture.md) for connected presets.

## A controlled collapse

The baseline experiment asks whether a modular structure can settle on its own and then lose support after a local impact. Each piece is a separate rigid body. The simulation computes the motion of the blocks. No collapse animation, trigger volume or scheduled destruction is involved.

1. Select the bridge. Click a pier to aim and fire, or press **F** to fire at the reticle. Drag to orbit and scroll to zoom.
2. Select **Jump to peak**. The orange label shows the largest normal contact force in that step. Advance one step at a time or play at 0.1×.
3. Return to the latest recorded step before launching again. Each six second run allows eight projectiles. Switch structures or reset for a clean run.
4. Repeat with a different mass while keeping speed and camera fixed. Launch energy is half the mass times speed squared. Changing the camera changes the shot origin and can change the point of contact.

![Inspecting an impact on a bridge support](lab/contact.png)

## From a click to a force vector

```mermaid
flowchart LR
  A[Ray hit on a block] --> B[Ballistic launch velocity]
  B --> C[WebAssembly world step]
  C --> D[Accumulated normal impulses]
  D --> E[Top 12 point forces]
  C --> F[Rigid body poses]
  E --> G[Step history]
  F --> G
  G --> H[Three.js viewport and plot]
```

The same [C++ solver](../src/world.cpp) runs in a single browser thread through WebAssembly. Time advances in 1/120 s increments. Slow machines may fall behind wall time. Stored snapshots contain poses, selected vectors and counters, so replay does not rerun the solver. The CPU Profiler is a separate workspace with native measurements.

For a contact with normal **n** from A to B, the arrow represents **n** multiplied by the accumulated normal impulse divided by the fixed timestep. It describes the average force on B during one step in newtons under SI conventions. Tangential friction is excluded. Arrows are log scaled and only the twelve largest contacts of at least 15 N are displayed. The peak and timeline consider all contacts including floor reactions. They report the strongest individual contact rather than a sum over a body.

The solver uses 40 sequential impulse iterations, optional face clipping enabled and a 1.5 m/s cap on penetration correction velocity. The impulse includes numerical correction. Shapes are simple boxes and spheres. Contacts are discrete, fast bodies can tunnel, and the launcher uses a continuous ballistic approximation. Surface details are visual. This is a physics demonstration with no material failure model or structural safety certification.

## Regression evidence

Run `node tools/check-impact.mjs` with Node 24. The control case advances every structure without firing. It rejects a center displacement of 10 cm or more at any step. The impact case launches a 12 kg sphere from Z = 8 m with velocity (0, 1, −31) m/s. This fixed regression shot differs from the camera aimed shot in the video.

| Structure | Blocks | Max drift without firing | Blocks displaced over 0.5 m at 6 s | Highest point force in impact run |
| --- | ---: | ---: | ---: | ---: |
| Bridge | 69 | 4.74 cm | 23 | 15.24 kN |
| Wall | 63 | 4.14 cm | 8 | 8.96 kN |
| Tower | 36 | 5.95 cm | 13 | 13.32 kN |

The original tower used perpendicular slats. In the control run 33 of its 36 pieces moved more than half a metre. I replaced the interleaved structure with four tapered piers and repeated both trials. The check covers finite output, sorted contact forces, the launch limit and stability for these presets only.

![Bridge after loss of support](lab/collapse.png)

## Rebuild

With Emscripten 4.0.10 activated, run the following from the repository root.

```sh
python tools/build-impact.py
node tools/check-impact.mjs
python -m http.server 8000 --bind 127.0.0.1 --directory web
```

Open [localhost](http://127.0.0.1:8000/lab/). The checked in JS loader and WASM binary are generated together. Serve both over HTTP with the Three.js files. No database or account is required.
