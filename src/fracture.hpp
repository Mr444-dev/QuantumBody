#pragma once
#include "quantumbody/world.hpp"
#include <algorithm>
#include <array>
#include <cmath>

namespace qb {
// Demo-specific constitutive law. Values are tuning parameters, not measured strengths.
class Assembly {
  public:
    static constexpr int maxLinks = 256;
    static constexpr int maxSplits = 16;
    struct Link {
        unsigned a{}, b{};
        Vec3 localA{}, localB{};
        double load{};
        bool broken{};
    };
    struct Preset {
        double jointLimit, impulseLimit;
    };
    static constexpr Preset presets[] = {{0, 0}, {235, 14}, {650, 48}, {1450, 135}};
    std::array<Link, maxLinks> links{};
    int size{}, broken{}, splits{}, mode{};
    unsigned originalCount{};
    std::array<bool, 192> split{};
    std::array<double, 192> peakImpulse{};

    // Initial geometry is axis aligned. Link face neighbours at the centre of their overlap.
    void connect(const World &world, int preset) {
        *this = Assembly{};
        if (preset < 0 || preset > 3 || world.bodies().size() > split.size())
            return;
        mode = preset;
        originalCount = static_cast<unsigned>(world.bodies().size());
        if (!mode)
            return;
        for (unsigned i = 1; i < originalCount; ++i) {
            if (world.bodies()[i].isStatic || !std::holds_alternative<Box>(world.bodies()[i].shape)) {
                mode = 0;
                return;
            }
        }
        for (unsigned i = 1; i < originalCount; i++)
            for (unsigned j = i + 1; j < originalCount; j++) {
                const auto &a = world.bodies()[i];
                const auto &b = world.bodies()[j];
                auto ha = std::get<Box>(a.shape).halfExtents, hb = std::get<Box>(b.shape).halfExtents;
                Vec3 point{};
                int faces = 0;
                auto common = [&](double x, double y, double u, double v, double &mid) {
                    double lo = std::max(x - u, y - v), hi = std::min(x + u, y + v);
                    mid = (lo + hi) * .5;
                    if (hi - lo < .08)
                        ++faces;
                    return hi - lo >= -.045;
                };
                if (common(a.position.x, b.position.x, ha.x, hb.x, point.x) &&
                    common(a.position.y, b.position.y, ha.y, hb.y, point.y) &&
                    common(a.position.z, b.position.z, ha.z, hb.z, point.z) && faces == 1 && size < maxLinks)
                    links[size++] = {i, j, point - a.position, point - b.position};
            }
    }

    void release(Link &link) {
        if (!link.broken) {
            link.broken = true;
            ++broken;
        }
    }
    void apply(World &world) {
        peakImpulse.fill(0);
        for (int i = 0; i < size; i++) {
            auto &l = links[i];
            if (l.broken)
                continue;
            const auto &a = world.bodies()[l.a];
            const auto &b = world.bodies()[l.b];
            const Vec3 ra = a.orientation.rotate(l.localA), rb = b.orientation.rotate(l.localB);
            const Vec3 pa = a.position + ra, pb = b.position + rb;
            const Vec3 dv =
                b.velocity + cross(b.angularVelocity, rb) - a.velocity - cross(a.angularVelocity, ra);
            const double reducedMass = 1 / (a.inverseMass + b.inverseMass);
            const Vec3 force = ((pb - pa) * 2200 + dv * 28) * reducedMass;
            l.load = force.length() / presets[mode].jointLimit;
            if (l.load >= 1) {
                release(l);
                continue;
            }
            // One application point keeps the net torque of this internal force pair zero.
            const Vec3 pivot = (pa + pb) * .5;
            world.addForce(l.a, force, pivot);
            world.addForce(l.b, -force, pivot);
        }
    }

    void observe(const Contact &c, double impulse) {
        if (!mode)
            return;
        for (unsigned id : {c.a, c.b})
            if (id > 0 && id < originalCount)
                peakImpulse[id] = std::max(peakImpulse[id], impulse);
    }
    template <class Mark> void fracture(World &world, Mark mark) {
        if (!mode)
            return;
        for (unsigned id = 1; id < originalCount && splits < maxSplits; id++) {
            if (split[id] || peakImpulse[id] < presets[mode].impulseLimit)
                continue;
            const auto parent = world.bodies()[id]; // addBody can reallocate
            const Vec3 h = std::get<Box>(parent.shape).halfExtents;
            const Vec3 half{h.x / 2, h.y / 2, h.z};
            for (int i = 0; i < size; i++)
                if (links[i].a == id || links[i].b == id)
                    release(links[i]);
            split[id] = true;
            ++splits;
            for (int i = 0; i < 4; i++) {
                const Vec3 r =
                    parent.orientation.rotate({i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, 0});
                auto part = RigidBody::box(parent.position + r, half, .25 / parent.inverseMass);
                part.velocity = parent.velocity + cross(parent.angularVelocity, r);
                part.orientation = parent.orientation;
                part.angularVelocity = parent.angularVelocity;
                part.friction = parent.friction;
                part.restitution = parent.restitution;
                if (i == 0) {
                    part.id = id;
                    world.bodies()[id] = part;
                } else
                    part.id = world.addBody(part);
                mark(part.id);
            }
            world.invalidateContactCache();
        }
    }
};
} // namespace qb
