"""Render the fixed shot comparison from check-fracture.mjs stdout."""
import csv
from pathlib import Path
import matplotlib.pyplot as plt

folder = Path("docs/lab")
with (folder / "fracture.csv").open(encoding="utf-8-sig") as file:
    rows = [r for r in csv.DictReader(file) if r["fired"] == "true"]
assert len(rows) == 9
ink = "#eef5f8"
plt.rcParams.update({"text.color":ink,"font.size":11,"font.family":"DejaVu Sans"})
fig, axes = plt.subplots(1,2,figsize=(12,5.5),facecolor="#10171c")
fig.text(.055,.90,"QuantumBody   /   Damage after six seconds",weight="bold",size=19)
fig.text(.055,.835,"Fixed shot      •      12 kg      •      720 steps      •      120 Hz      •      One run per configuration",color="#aebbc4")
for ax,column,title,limit,tint in zip(axes,["broken","splits"],["Broken joints (%)","Original blocks split"],[100,16],["#5de3cc","#ffa568"]):
    ax.set_facecolor("#10171c")
    ax.set_xlim(0,limit*1.18)
    ax.set_ylim(10.7,-.9)
    ax.set_title(title,loc="left",color=ink,pad=12)
    ax.axis("off")
    for row in rows:
        mode = int(row["mode"])
        scene = int(row["scene"])
        y = 4*scene + mode-1
        value = int(row[column])
        if column == "broken":
            value = 100*value/int(row["links"])
        ax.barh(y,limit,height=.54,color="#263840")
        ax.barh(y,value,height=.54,color=tint,alpha=[1,.77,.55][mode-1])
        label = f"{value:.1f}%" if column=="broken" else str(value)+(" *" if value==16 else "")
        ax.text(limit*1.025,y,label,va="center")
        if ax is axes[0]:
            ax.text(-4,y,["Brittle","Bonded","Tough"][mode-1],ha="right",va="center")
            if mode==2:
                ax.text(-29,y,["Bridge","Wall","Tower"][scene],ha="right",va="center",weight="bold")
fig.subplots_adjust(left=.195,right=.976,top=.72,bottom=.15,wspace=.13)
fig.text(.055,.053,"* Split limit reached. The count cannot distinguish exactly 16 failures from demand above the cap.",color="#b9c9d1")
fig.savefig(folder/"comparison.png",dpi=145)
