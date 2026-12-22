"""Render the paper figures from the recorded process summaries."""
import json
from pathlib import Path
from statistics import median
import matplotlib.pyplot as plt

root = Path("docs/lab")
data = json.loads((root / "workers.json").read_text())
fg, mint, sky = "#eaf3ff", "#63efda", "#709dfb"
plt.rcParams.update({"text.color":fg, "axes.facecolor":"#101a29",
                     "xtick.color":fg, "ytick.color":fg, "font.size":11})
fig, axes = plt.subplots(1,2,figsize=(12,4),facecolor="#101a29")
for ax, name in zip(axes, ["swarm","stack"]):
    ax.spines[:].set_visible(False)
    ax.set_title(("500 spheres" if name=="swarm" else "125 boxes")+"   /   P95 step time (ms)", color=fg, loc="left")
    for i, count in enumerate([1,4]):
        values = [r["step_ms_p95"] for r in data if r["scene"]==name and r["workers"]==count]
        ax.barh(i, median(values), height=.45, color=[mint,sky][i])
        ax.scatter(values,[i]*len(values),s=35,color=fg,edgecolors="#101a29",zorder=3)
        ax.text(.02,i+.36,f"{median(values):.4f} ms",va="center")
    ax.set_yticks([0,1],["1 thread","4 threads"])
    ax.set_ylim(1.65,-.45)
    ax.set_xlim(left=0)
fig.subplots_adjust(left=.09,right=.96,top=.83,bottom=.22,wspace=.31)
fig.text(.03,.045,"Bar = median   /   Dots = six process runs   /   Independent scales   /   Core i3 13100F   /   MSVC Release")
fig.savefig(root/"threads.png",dpi=150)

