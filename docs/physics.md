# Physics notes

## State and integration

Each dynamic body stores position `x`, orientation quaternion `q`, linear velocity `v`, angular velocity `Ď‰`, accumulated force `F`, and accumulated torque `Ď„`. The fixed-step update uses semi-implicit Euler:

```text
v(t + h) = v(t) + h (g + F / m)
x(t + h) = x(t) + h v(t + h)
Ď‰(t + h) = Ď‰(t) + h I_world^-1 Ď„
q(t + h) = normalize(q(t) + h/2 [0, Ď‰] q(t))
```

The inertia tensor is diagonal in body space for spheres and boxes. The current implementation rotates a vector into body space, applies the diagonal inverse inertia, and rotates it back. Gyroscopic torque is omitted.

## Broad and narrow phase

An oriented box's conservative world AABB has half-size

```text
e_world = |R ex| hx + |R ey| hy + |R ez| hz
```

where `R ex` etc. are its rotated local axes. Proxies are sorted by AABB minimum x; pairs are considered until x intervals separate, then checked on y and z.

Sphere pairs use center distance. Sphere/box pairs transform the sphere center to box-local coordinates and clamp it to the box. Box pairs test the 3 axes of each box and all 9 pairwise cross products. A separating axis rejects the pair; the minimum-overlap axis gives the contact normal. The baseline contact point uses the midpoint of the support planes and anchors tangentially at the dynamic body (or the smaller body for a dynamic pair). It is an approximation rather than a clipped face manifold.

## Contact impulse

For a unit direction `n`, contact offsets `rA`, `rB`, and inverse mass/inertia, the scalar effective inverse mass is

```text
k(n) = invMassA + invMassB
     + n Â· ((I_A^-1 (rA Ă— n)) Ă— rA + (I_B^-1 (rB Ă— n)) Ă— rB)
```

Relative contact velocity is `vB + Ď‰B Ă— rB - vA - Ď‰A Ă— rA`. The solver computes a normal impulse, accumulates it with a zero lower bound, and applies equal/opposite impulses. Restitution is enabled only when the pre-solve closing speed is below 1 m/s. A small penetration slop and velocity bias reduce visible drift. Friction impulses are accumulated and clamped to `ÎĽ * normalImpulse`, with `ÎĽ = sqrt(ÎĽA ÎĽB)`.

## Known numerical and physical limits

- No continuous collision detection: a sufficiently fast body can tunnel through thin shapes. `failure-lab` exposes this limitation.
- The default path uses one contact and can lose support under load.
- The deep containment regression checks nearest face distance plus sphere radius.
- No friction warm starting, sleeping, joints, gyroscopic term, or mass-ratio conditioning.
- Position correction uses a contact velocity bias, not a separate split-impulse position pass.
- The broad phase is single-threaded and may approach quadratic work when many AABBs overlap.
- Floating-point results are deterministic for a fixed execution environment, not guaranteed bitwise-identical across CPU/compiler combinations.

## Optional persistent path

Enable `--persistent` to select the most opposed incident box face and clip its quad against four side planes of the reference face. The solver keeps up to eight distinct penetrating vertices. Edge axes or empty clips use the original contact. Contact counts in this mode count points, so they can exceed candidate pair counts.

The previous step is sorted by body pair. A match needs normal alignment of at least 0.99 and world anchor displacement of at most 0.02 scene units. Each old point contributes at most once. Apply 80% of the previous normal impulse and let the next iterations correct it. Tangent impulses restart from zero. This heuristic assumes a fixed timestep and may miss fast sliding contacts. The stack CLI preset raises iterations from 10 to 24 unless explicitly overridden.
