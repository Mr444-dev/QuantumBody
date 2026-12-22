"""Run independent processes in rotating size order. Keep the raw CLI records."""
import json
import subprocess
import sys
from pathlib import Path

if __name__ == "__main__":
    exe, output = sys.argv[1:]
    sizes = [125, 250, 500, 1000, 2000]
    records = []
    for trial in range(len(sizes)):
        for count in sizes[trial:] + sizes[:trial]:
            args = [exe, "--scene", "swarm", "--count", str(count),
                    "--steps", "900", "--seed", "42"]
            row = json.loads(subprocess.check_output(args))
            if row["bodies"] != count + 1 or row["steps"] != 900:
                raise ValueError(f"Unexpected workload {row}")
            records.append(dict(row, trial=trial + 1))
    Path(output).write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")
