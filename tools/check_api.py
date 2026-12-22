"""Check a running local Lab stack. Inserts a single experiment."""
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import json

root = "http://127.0.0.1:5187/"
assert b"QuantumBody" in urlopen(root+"lab/").read()

def submit(scene, workers):
    body = json.dumps(dict(scene=scene, workers=workers, persistent=True)).encode()
    return urlopen(Request(root+"api/runs", body, {"Content-Type":"application/json"}), timeout=20)

for scene, workers in [("unknown", 1), ("stack", 8)]:
    try:
        submit(scene, workers)
        raise AssertionError("Invalid input accepted")
    except HTTPError as error:
        assert error.code == 400
response = submit("stack", 4)
assert response.status == 201
run = json.load(response)
assert len(run["replay"]["frames"]) == 61
metrics = run["metrics"]
assert metrics["warm_hits"] > 0 and metrics["workers"] == 4
assert abs(sum(metrics["phase_ms_total"].values()) - 1000*metrics["wall_seconds"]) < .51
assert any(row["id"] == run["id"] and row["metrics"] == metrics
           for row in json.load(urlopen(root+"api/runs")))
print("API validation, native run, phase totals, replay and persisted history passed")

