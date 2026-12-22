# Dynamics Lab | Experiment review

## Why run this?

A gameplay team needs to decide whether to reserve more CPU threads for physics before a build review. A fast replay can hide an expensive solver. A fast solver can also send a stack sliding off the floor. The reviewer needs the scene, the physical outcome and the timing distribution together.

**Decision for this build.** Keep one integration thread by default. In the two measured scenes, four requested workers did not improve median P95. Use the persistent stack preset when demonstrating resting contacts. It costs more work per step and passes a five second stability check. These are engineering decisions for a prototype. There are no customer savings or production throughput claims.

| Stakeholder | Question | Acceptance evidence |
| --- | --- | --- |
| Gameplay designer | Does the stack stay upright? | All 125 centers stay within the footprint and expected layer tolerance at step 600 |
| Engine developer | Is parallel integration worthwhile? | Same serialized poses and lower median P95 in repeated trials |
| QA reviewer | Can a result be challenged? | Downloadable profile, raw process summaries and executable checks |

## Review process

[Open the BPMN 2.0 process model](review.bpmn) in a BPMN editor. It describes the local service workflow and includes diagram coordinates. The public CPU Profiler uses precomputed results. [Impact Lab](../impact.md) runs its own WebAssembly simulation.

```mermaid
flowchart LR
  A[Select scene] --> B{Valid and capacity available?}
  B -->|No| C[Reject or retry later]
  B -->|Yes| D[Run native solver]
  D --> E{Finished in time?}
  E -->|No| F[Report failure]
  E -->|Yes| G[Save metrics]
  G --> H[Inspect replay and export profile]
```

## Run locally

Use Docker Compose with a recent Docker installation. From PowerShell in the repository root run

```powershell
$env:LAB_PASSWORD = [guid]::NewGuid().ToString("N")
docker compose up --build -d
python tools/check_api.py
```

Keep the same password for subsequent starts with this volume. Store it privately before closing your shell. The check inserts one experiment. Open [Dynamics Lab](http://127.0.0.1:5187/lab/replay.html). Select Box stack, enable persistent contacts and run. Select a history card to restore its input settings, then run again. History stores metrics only. The viewport initially returns to the bundled recording when selecting settings. Stop with `docker compose down` to retain the database.

For a native build, use the repository CMake instructions with OpenMP installed. Set `LAB_ENGINE` to the absolute executable path, `LAB_WEB` to the absolute web directory and `LAB_DB` to an Npgsql connection string for an isolated PostgreSQL database with table creation rights. Run `dotnet run --project api --urls http://127.0.0.1:5187` with the .NET 10 SDK.

## Integration contract

```mermaid
sequenceDiagram
    participant UI as Three.js viewer
    participant API as ASP.NET Core
    participant CLI as C++20 process
    participant DB as PostgreSQL
    UI->>API: POST /api/runs
    API->>CLI: Fixed scene arguments and temporary path
    CLI-->>API: Metrics on stdout and poses in JSON
    API->>DB: Insert JSONB metrics
    DB-->>API: Run id
    API-->>UI: 201 with id, metrics and replay
    UI->>API: GET /api/runs
    API->>DB: Latest 20 summaries by id
    DB-->>API: History
    API-->>UI: Saved settings and P95
```

```json
{"scene":"stack","workers":1,"persistent":true}
```

The API accepts stack, drop or swarm and 1, 2 or 4 integration workers. Each process runs seed 42, 600 steps, 120 Hz, with 61 poses per body. The viewer interpolates positions and orientations between samples. Very short contacts can go unseen. The stack preset uses 24 iterations with persistence and 10 otherwise. Comparing the two presets changes two variables. Pass an explicit `--iterations` to the CLI to isolate the solver option.

A 4 KiB request cap, two concurrent jobs per instance, a 15 second cancellation window and isolated temporary directories bound local usage. Expect 400 for invalid options, 429 for saturation and 504 for timeouts. A failed insert yields no successful response. Retrying a completed request creates another experiment. There is no authentication, tenant isolation or retention policy. Keep the API on loopback. Only static assets are published on Pages.

## How to read the measurements

![Latency by scene and thread count](threads.png)

| Scene | One thread | Four threads | Median integrated time over 600 steps, one vs four |
| --- | ---: | ---: | ---: |
| 500 spheres | 0.5555 ms | 0.5725 ms | 7.4105 vs 7.4025 ms |
| 125 boxes with persistence | 3.317 ms | 3.382 ms | 3.5795 vs 18.741 ms |

Columns two and three show medians of six run level P95 values. The last column covers integration alone. Windows x64, Core i3 13100F, MSVC 19.51 Release. Process order alternates each round. No warmup steps were dropped. The comparison runs omit pose export and use the baseline sphere solver. The shipped replay profiles include export and enable persistence on all scenes. Do not mix the series.

```powershell
python tools/compare.py build/Release/quantumbody.exe build/workers.json
```

[Raw records](workers.json) · [Harness](../../tools/compare.py) · [Chart source](../../tools/report.py)

The harness separately compares the serialized trajectories at every step for both worker counts. This checks exported precision within one build. The timer begins before integration and ends after the finite state check. The five stages are integration, sweep including bounds and sort, collision including contact generation, solver including cache lookup, and validation. Export, HTTP, storage and WebGL time fall outside the timer.

Only integration writes independent bodies. A barrier precedes proxy construction. The solver visits contacts serially because multiple constraints can modify the same velocities. For example, the [recorded stack](../../web/lab/stack.metrics.json) spends about 90% of its measured time solving contacts. Parallelizing integration alone has little room to help.

## What failed during development

A face contact approximation lost support when two boxes tilted. In an early five second recording the maximum absolute X center reached about 16.9 scene units. The initial outer column was at 2.08. Clipping the incident quad against four reference side planes and increasing stack iterations to 24 kept the centers inside 2.5 in the regression scene. This observation applies to one layout. Sloped stacks, high velocities and cross platform numerical drift still need separate evaluation.

