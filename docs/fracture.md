# What failed first?

[Run the experiment](https://mr444-dev.github.io/QuantumBody/lab/) · [Watch the recording](https://raw.githubusercontent.com/Mr444-dev/QuantumBody/main/docs/lab/fracture.mp4) · [Inspect the C++ model](../src/fracture.hpp)

A rigid body can slide off its support, lose a connection or break into pieces. Counting flying pieces alone mixes all three outcomes. Impact Lab records joint failures separately from blocks that split, then lets the reviewer return to the first fracture.

## Try it in a minute

1. Leave the bridge on **Bonded**. Select **Show bonds** to see the connection graph. Cyan segments join body centers for readability. The solver applies forces near the shared faces.
2. Press **F**. After the shot, select **First fracture** and advance one step. Orange boxes participate in the physics. Small chips and dust are visual effects only.
3. Compare **Jump to peak** with **First fracture**. The highest point force can occur later, including when a falling block hits the ground.
4. Save the CSV before switching modes. Repeat with **Tough** at the same camera position and aim. Changing the material or structure clears the run.

![Initial connections across the bridge supports](lab/bonds.png)

## Two independent failure rules

| Mode | Joint release threshold | Block split threshold |
| --- | ---: | ---: |
| Loose blocks | No connections | Disabled |
| Brittle | 235 N | 14 N·s |
| Bonded | 650 N | 48 N·s |
| Tough | 1,450 N | 135 N·s |

These are synthetic thresholds. The experiment compares model settings. It cannot certify a structure or predict the strength of steel, concrete or masonry.

**Connections.** The builder scans the initial axis aligned boxes. A gap up to 45 mm is allowed on the joining axis. At least 80 mm of overlap is required along both other axes. Each side stores a local anchor at the midpoint of the overlap region. At every step the anchors rotate with their blocks. The model uses a damped point connection with no independent torsional constraint.

For anchor displacement Δx and relative velocity Δv including rotation, the trial force on A is

```text
reduced mass = 1 / (1/mA + 1/mB)
F = reduced mass × (2200 × Δx + 28 × Δv)
```

If the force magnitude reaches the joint threshold, the joint releases before applying the force. Otherwise both bodies receive opposite forces at the same pivot. The overlay interpolates from cyan toward orange with joint utilization. Broken links disappear. A released joint never reforms during the run.

**Fracture.** After solving contact constraints the adapter takes the largest accumulated normal impulse at any one contact on each original block. If it reaches the split threshold, the block is partitioned along local X and Y. Four equal boxes retain the original depth and orientation. Each receives one quarter of the mass and velocity **v + ω × r** at its center. The model adds no explosion impulse. All attached links release. Broken joint totals therefore include both force failures and detachments caused by splitting.

![Breakup of a bridge pier and the contact force timeline](lab/fracture.png)

```mermaid
flowchart TD
    A[Initial face adjacency] --> B[Update anchor positions and velocities]
    B --> C{Joint limit reached?}
    C -->|Yes| D[Release joint]
    C -->|No| E[Apply balanced forces]
    D --> F[Advance fixed step and solve contacts]
    E --> F
    F --> G{Impulse limit reached and capacity available?}
    G -->|Yes| H[Detach links and partition block]
    H --> I[Invalidate cached impulses]
    I --> J[Capture poses, links, timings and events]
    G -->|No| J
    J --> B
```

## Evidence from 18 runs

![Comparison of nine impacts with the same initial projectile conditions](lab/comparison.png)

The [raw results](lab/fracture.csv) contain three scenes, three connected modes and two conditions each. Scene IDs 0, 1 and 2 mean bridge, wall and tower. Mode IDs 1, 2 and 3 mean Brittle, Bonded and Tough. The test projectile has a mass of 12 kg, velocity (0, 1, −31) m/s and starts at (−1.6, 1.8, 8) for the bridge or (0, 1.8, 8) otherwise. The video uses camera aiming and therefore differs from the fixed shot.

All nine controls finished 720 steps with no split or release. The greatest center displacement during a control was about 6.8 cm. In the bonded bridge shot 28 of 106 joints released and seven blocks split. The tough tower lost nine joints without splitting a single block. This is the reason for keeping separate counters.

The brittle wall and tower reached the 16 split ceiling. Only original blocks can split. A split adds three body slots. The largest initial scene uses 70 slots including ground. Eight projectiles and 48 additional fragments leave the total below the 192 slot capacity. The graph holds at most 256 links. The current scenes use 106, 110 and 36.

## Profiling and replay

The Pareto panel sorts cumulative time through the selected step. Teal marks the smallest set of phases reaching 80%. Amber ticks represent cumulative share. Integration, broad phase, narrow phase, solver and validation come from the physics timer. The sixth series times joint force application and fragment creation. It excludes contact readback, graph serialization, rendering and replay capture. Browser timing resolution can hide short phases.

The CSV includes every recorded step, even when playback is paused earlier. The peak contact column is the largest normal impulse at that step divided by 1/120 s. Timing columns are cumulative milliseconds. Subtract adjacent samples to estimate per step time. Replay restores recorded snapshots and does not branch into a new simulation.

## Reproduction and limits

From the repository root with Node 24, Python and Matplotlib installed, run the following in PowerShell.

```powershell
$header = "scene,mode,fired,links,broken,splits,max_unforced_drift_m"
$rows = node tools/check-fracture.mjs
if ($LASTEXITCODE -ne 0) { throw "Regression check failed" }
@($header) + $rows | Set-Content docs/lab/fracture.csv -Encoding ascii
python tools/fracture-plot.py
```

The [native regression](../tests/physics_tests.cpp) checks balanced restoring forces, impulse threshold behavior, mass, center of mass, linear momentum and angular momentum around Z. The [browser binary checks](../tools/check-fracture.mjs) cover drift, monotonic damage counters, finite positions, fragment count and invalid configuration. See the [build instructions](impact.md#rebuild) to regenerate WebAssembly.

This model has no mesh cutting, crack propagation, fatigue or calibrated stress field. The fixed timestep solver can miss fast impacts. The contact cache is cleared globally on a split to avoid reusing impulses on a replaced shape. This trades warm start continuity for a simpler invariant. Browser results are local and do not enter the PostgreSQL history.
