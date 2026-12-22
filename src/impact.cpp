// WebAssembly adapter. Only the simulation owns body and contact state.
#include "fracture.hpp"
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <emscripten/emscripten.h>

namespace {
using namespace qb;
constexpr double dt = 1.0 / 120.0;
constexpr int capacity = 192;
World world;
struct Pose {
    float x, y, z, qx, qy, qz, qw, sx, sy, sz, material;
};
struct Vector {
    float x, y, z, nx, ny, nz, force;
};
static_assert(sizeof(Pose) == 11 * sizeof(float) && sizeof(Vector) == 7 * sizeof(float));
std::array<Pose, capacity> poses{};
std::array<Vector, 12> vectors{};
std::array<float, 5> stats{};
std::array<double, 6> phases{};
std::array<float, 6> phaseView{};
int projectiles = 0;
Assembly assembly;
static_assert(70 + 8 + Assembly::maxSplits * 3 <= capacity);
std::array<float, 3 + Assembly::maxLinks * 3> joints{};
void publishLinks() {
    joints[0] = float(assembly.size);
    joints[1] = float(assembly.broken);
    joints[2] = float(assembly.splits);
    for (int i = 0; i < assembly.size; i++) {
        const auto &link = assembly.links[i];
        joints[3 + i * 3] = float(link.a);
        joints[4 + i * 3] = float(link.b);
        joints[5 + i * 3] = link.broken ? -1.f : float(link.load);
    }
}

void block(double x, double y, double z, double w, double h, double d, int material) {
    auto body = RigidBody::box({x, y, z}, {w / 2, h / 2, d / 2}, w * h * d * 3);
    body.friction = .74;
    body.restitution = .04;
    const auto id = world.addBody(body);
    poses.at(id).material = float(material);
}
void snapshot() {
    for (const auto &b : world.bodies()) {
        auto &p = poses[b.id];
        const auto &q = b.orientation;
        p.x = float(b.position.x);
        p.y = float(b.position.y);
        p.z = float(b.position.z);
        p.qx = float(q.x);
        p.qy = float(q.y);
        p.qz = float(q.z);
        p.qw = float(q.w);
        if (const auto *box = std::get_if<Box>(&b.shape)) {
            p.sx = float(box->halfExtents.x);
            p.sy = float(box->halfExtents.y);
            p.sz = float(box->halfExtents.z);
        } else
            p.sx = p.sy = p.sz = float(std::get<Sphere>(b.shape).radius);
    }
}
} // namespace
extern "C" {
EMSCRIPTEN_KEEPALIVE int prepare(int scene) {
    if (scene < 0 || scene > 2)
        return 0;
    WorldSettings config;
    config.persistentContacts = true;
    config.solverIterations = 40;
    config.maxCorrectionSpeed = 1.5;
    world = World(config);
    projectiles = 0;
    assembly = {};
    joints = {};
    stats = {};
    phases = {};
    phaseView = {};
    vectors = {};
    poses = {};
    world.addBody(RigidBody::box({0, -.5, 0}, {180, .5, 180}, 1, true));
    if (scene == 0) {
        // Three spans supported by four piers. Units are metres.
        for (int p = 0; p < 4; p++) {
            const double x = (p - 1.5) * 3.2;
            block(x, .25, 0, 1.8, .5, 2.4, 1);
            for (int y = 0; y < 5; y++)
                for (double z : {-.55, .55})
                    block(x, .85 + y * .7, z, 1.22, .7, 1.08, y == 3 ? 2 : 0);
            block(x, 4.25, 0, 1.86, .5, 2.4, 1);
        }
        for (int i = -1; i <= 1; i++) {
            block(i * 3.2, 4.8, 0, 3.19, .6, 2.38, 0);
            for (int k = -1; k <= 1; k++)
                for (double z : {-.94, .94})
                    block(i * 3.2 + k * 1.04, 5.34, z, 1.02, .48, .42, k == 0 ? 2 : 1);
        }
    } else if (scene == 1) {
        for (int y = 0; y < 7; y++)
            for (int x = 0; x < 9; x++)
                block((x - 4) * 1.12, .35 + y * .7, 0, 1.1, .7, 1.22, (y == 4 || x == 4) ? 2 : (x + y) % 2);
    } else {
        for (int y = 0; y < 9; y++)
            for (double x : {-.86, .86})
                for (double z : {-.86, .86}) {
                    const double width = 1.68 - .038 * y;
                    block(x, .42 + y * .84, z, width, .84, width, y % 4 == 2 ? 2 : y % 2);
                }
    }
    snapshot();
    return int(world.bodies().size());
}

EMSCRIPTEN_KEEPALIVE int configure(int mode) {
    if (mode < 0 || mode > 3 || world.bodies().empty() || projectiles || world.stats().steps)
        return 0;
    assembly.connect(world, mode);
    publishLinks();
    return 1;
}
EMSCRIPTEN_KEEPALIVE float *jointBuffer() { return joints.data(); }
EMSCRIPTEN_KEEPALIVE int launch(double x, double y, double z, double vx, double vy, double vz, double mass) {
    const Vec3 v{vx, vy, vz}, pos{x, y, z};
    if (world.bodies().empty() || projectiles >= 8 || !pos.finite() || !v.finite() ||
        !(mass >= 1 && mass <= 30) || v.length() > 65 || pos.length() > 100 || y < .38 ||
        world.bodies().size() >= capacity)
        return 0;
    auto b = RigidBody::sphere(pos, .38, mass);
    b.velocity = v;
    b.restitution = .22;
    const auto id = world.addBody(b);
    poses[id].material = 3;
    ++projectiles;
    snapshot();
    return int(id);
}

EMSCRIPTEN_KEEPALIVE int advance() {
    if (world.bodies().empty())
        return 0;
    const auto start = std::chrono::steady_clock::now();
    assembly.apply(world);
    const auto applied = std::chrono::steady_clock::now();
    world.step(dt);
    vectors = {};
    world.eachNormalImpulse([](const Contact &c, double impulse) {
        assembly.observe(c, impulse);
        if (impulse <= 0)
            return;
        const float force = float(impulse / dt);
        if (force <= vectors.back().force)
            return;
        auto at = vectors.size() - 1;
        while (at > 0 && force > vectors[at - 1].force) {
            vectors[at] = vectors[at - 1];
            --at;
        }
        const Vec3 n = c.normal;
        vectors[at] = {
            float(c.point.x), float(c.point.y), float(c.point.z), float(n.x), float(n.y), float(n.z), force};
    });
    const auto &s = world.stats();
    stats = {float(s.contacts), float(s.stepMilliseconds), float(s.solveMs), float(s.warmHits),
             vectors[0].force};
    const auto beforeSplit = std::chrono::steady_clock::now();
    assembly.fracture(world, [](unsigned id) { poses.at(id).material = 4; });
    const double ms = std::chrono::duration<double, std::milli>(
                          applied - start + (std::chrono::steady_clock::now() - beforeSplit))
                          .count();
    const double stage[] = {s.integrateMs, s.sweepMs, s.narrowMs, s.solveMs, s.validateMs, ms};
    for (size_t i = 0; i < phases.size(); i++)
        phaseView[i] = float(phases[i] += stage[i]);
    publishLinks();
    snapshot();
    return int(world.bodies().size());
}
EMSCRIPTEN_KEEPALIVE float *phaseBuffer() { return phaseView.data(); }
EMSCRIPTEN_KEEPALIVE Pose *poseBuffer() { return poses.data(); }
EMSCRIPTEN_KEEPALIVE Vector *vectorBuffer() { return vectors.data(); }
EMSCRIPTEN_KEEPALIVE float *statsBuffer() { return stats.data(); }
}
