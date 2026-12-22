"""Render a portable two panel benchmark figure from measure.py output."""
import json
import sys
from statistics import median
from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.ticker import StrMethodFormatter

rows = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
sizes = sorted({r["bodies"] - 1 for r in rows})
groups = [[r for r in rows if r["bodies"] == n + 1] for n in sizes]
x = list(range(len(sizes)))
ink, dim, blue, gold = "#eff6ff", "#abbcd1", "#46e0ce", "#ffb66c"
plt.rcParams.update({"text.color": ink, "font.size": 11, "axes.facecolor": "#101d2e"})
fig, (time, pairs) = plt.subplots(1, 2, figsize=(12, 4.9), facecolor="#101d2e")
fig.subplots_adjust(left=.065, right=.97, top=.75, bottom=.23, wspace=.23)
fig.text(.065, .9, "QuantumBody    /    CPU step profile", fontsize=19, weight="bold")
fig.text(.065, .83, "SWARM    /    SEED 42    /    900 STEPS PER RUN    /    5 RUNS PER SIZE    /    CORE i3 13100F", color=dim)
for ax in (time, pairs):
    ax.spines[:].set_visible(False)
    ax.grid(axis="y", color="#2a3a50")
    ax.tick_params(colors=dim, length=0, pad=8)
    ax.set_xticks(x, sizes)
    ax.set_xlim(-.35, len(x)-.65)
    ax.set_xlabel("Dynamic spheres", color=dim, labelpad=10)
for key, color, label in [("step_ms_p95", blue, "P95"), ("step_ms_p50", gold, "P50")]:
    values = [[r[key] for r in g] for g in groups]
    mid = list(map(median, values))
    print(key, mid)
    time.fill_between(x, list(map(min, values)), list(map(max, values)), color=color, alpha=.19)
    time.plot(x, mid, "o-", color=color, lw=2, label=label)
time.set_ylim(bottom=0)
time.set_title("Step time (ms)", loc="left")
pairs.set_title("Pairs per step (log scale)", loc="left")
for key, color, label in [("sweep_pairs_total", blue, "X overlaps"), ("contacts_total", gold, "Contacts")]:
    means = [median(r[key] / r["steps"] for r in g) for g in groups]
    pairs.semilogy(x, means, "o-", color=color, lw=2, label=label)
pairs.yaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}"))
pairs.minorticks_off()
for ax in (time, pairs):
    ax.legend(loc="upper left", frameon=False)
fig.text(.065, .035, "Lines show medians across runs. Shading spans the fastest and slowest run for each percentile.", color=dim)
fig.savefig(sys.argv[2], dpi=150)
