"""Cross-check: the same counts and the same two rules in SUMO, the open traffic simulator from DLR, with its sublane model.

    npm run sumo        (needs: pip install eclipse-sumo)

Writes src/data/sumo.json, shown on the method page. Simplifications: the roadway becomes eight marked lanes, vehicles
change lane instead of choosing any heading, and there are no traffic lights on the avenues. SUMO drivers apply priority
to the right strictly, so the ring locks solid under the Etoile rule even in light traffic. Other lane-changing settings
and drivers that ignore priority half of the time at low speed gave the same result.
"""
import json, math, os, subprocess, sys, tempfile, xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIN = Path(sys.executable).parent
LANES, R, ARM, WARM, END = 8, 70, 130, 300, 2100
EXTRA = 1
LC = 'lcKeepRight="0" lcStrategic="5" lcAssertive="2" lcPushy="0.5"'
TYPES = [("car", .76, 4.2, 1.7, 1.8), ("motorcycle", .11, 2.1, .8, 2.6), ("delivery", .10, 5.5, 2.0, 1.5), ("bus", .03, 12, 2.5, 1.1)]


def sh(*a):
    r = subprocess.run([str(x) for x in a], capture_output=True, text=True)
    if r.returncode: sys.exit(r.stderr[-3000:])
    return r


def network(d, data, rule):
    av, n = data["avenues"], len(data["avenues"])
    # "right_before_left" is SUMO's name for priority to the right: ring cars wait for cars coming in.
    kind = "right_before_left" if rule == "etoile" else "priority"
    nodes, edges, cons = [], [], []
    pt = lambda r, t: f"{r*math.cos(t):.2f},{r*math.sin(t):.2f}"
    arc = lambda t0, t1: " ".join(pt(R, t0 + (t1 - t0) * k / 6) for k in range(7))
    node = lambda name, r, t, kind: nodes.append(f'<node id="{name}" x="{r*math.cos(t):.2f}" y="{r*math.sin(t):.2f}" type="{kind}"/>')
    for i, a in enumerate(av):  # first the way out (x), then the way in (e), 14 m further round
        node(f"x{i}", R, a["phi"] - .1, "priority"); node(f"e{i}", R, a["phi"] + .1, kind)
        node(f"o{i}", R + ARM, a["phi"] - .02, "priority"); node(f"a{i}", R + ARM, a["phi"] + .02, "priority")
    for i, a in enumerate(av):
        j, t = (i + 1) % n, a["phi"]
        t1 = av[j]["phi"] + (2 * math.pi if j == 0 else 0)
        edges.append(f'<edge id="mid{i}" from="x{i}" to="e{i}" numLanes="{LANES}" speed="13.9" priority="9" spreadType="center" shape="{arc(t - .1, t + .1)}"/>')
        edges.append(f'<edge id="ring{i}" from="e{i}" to="x{j}" numLanes="{LANES}" speed="13.9" priority="9" spreadType="center" shape="{arc(t + .1, t1 - .1)}"/>')
        if a["nIn"]: edges.append(f'<edge id="in{i}" from="a{i}" to="e{i}" numLanes="{a["nIn"]}" speed="13.9" priority="{9 if rule == "etoile" else 1}"/>')
        if a["nOut"]: edges.append(f'<edge id="out{i}" from="x{i}" to="o{i}" numLanes="{a["nOut"]}" speed="13.9" priority="1"/>')
    for i, a in enumerate(av):
        p = f"ring{(i - 1) % n}"
        for k in range(LANES):
            cons.append(f'<connection from="{p}" to="mid{i}" fromLane="{k}" toLane="{k}"/>')
            cons.append(f'<connection from="mid{i}" to="ring{i}" fromLane="{k}" toLane="{k}"/>')
        # Drivers here leave from further in than the right-hand lanes, and come in across more than one.
        for k in range(a["nOut"] + EXTRA if a["nOut"] else 0): cons.append(f'<connection from="{p}" to="out{i}" fromLane="{k}" toLane="{min(k, a["nOut"] - 1)}"/>')
        for k in range(a["nIn"] + EXTRA if a["nIn"] else 0): cons.append(f'<connection from="in{i}" to="ring{i}" fromLane="{min(k, a["nIn"] - 1)}" toLane="{k}"/>')
    for tag, rows in (("nodes", nodes), ("edges", edges), ("connections", cons)):
        (d / f"{tag}.xml").write_text(f"<{tag}>" + "\n".join(rows) + f"</{tag}>")
    sh(BIN / "netconvert", "-n", d / "nodes.xml", "-e", d / "edges.xml", "-x", d / "connections.xml", "-o", d / "net.xml", "--junctions.corner-detail", "5", "--no-turnarounds", "true")


def demand(d, data, scale):
    n, rows = len(data["avenues"]), []
    for name, p, l, w, acc in TYPES:
        rows.append(f'<vType id="{name}" vClass="{"bus" if name == "bus" else "passenger" if name != "motorcycle" else "motorcycle"}" length="{l}" width="{w}" accel="{acc}" decel="4" minGap="1.5" tau="1" speedDev="0.1" probability="{p}" latAlignment="arbitrary" minGapLat="0.4" maxSpeedLat="1.5" jmTimegapMinor="1" impatience="0.3" {LC}/>')
    rows = ['<vTypeDistribution id="mix">', *rows, "</vTypeDistribution>"]
    for i, e in enumerate(data["entries"]):
        for j, share in enumerate(data["od"][i]):
            q = e * share * scale
            if q < 1: continue
            path = [f"in{i}"] + [f"ring{i}"] + [f"{e}{(i + k) % n}" for k in range(1, (j - i) % n or n) for e in ("mid", "ring")] + [f"out{j}"]
            rows.append(f'<flow id="f{i}_{j}" type="mix" begin="0" end="{END}" period="exp({q/3600:.6f})" departLane="random" departSpeed="max"><route edges="{" ".join(path)}"/></flow>')
    (d / "demand.xml").write_text("<routes>" + "\n".join(rows) + "</routes>")


def run(d, data, rule, scale, seed):
    network(d, data, rule); demand(d, data, scale)
    (d / "add.xml").write_text(f'<additional><edgeData id="m" file="edges.out.xml" begin="{WARM}" end="{END}"/></additional>')
    sh(BIN / "sumo", "-n", d / "net.xml", "-r", d / "demand.xml", "-a", d / "add.xml", "--lateral-resolution", ".8", "--step-length", ".5", "--end", END, "--seed", seed,
       "--time-to-teleport", "-1", "--collision.action", "none", "--tripinfo-output", d / "trips.xml", "--no-step-log", "--no-warnings")
    out = sum(float(t.get("arrival")) >= WARM for t in ET.parse(d / "trips.xml").getroot())
    time = dist = 0.0
    for e in ET.parse(d / "edges.out.xml").getroot().iter("edge"):
        if e.get("id").startswith(("ring", "mid")) and e.get("speed"):
            s = float(e.get("sampledSeconds")); time += s; dist += s * float(e.get("speed"))
    return out * 60 / (END - WARM), dist / time * 3.6, time / (END - WARM)


data = json.loads(sh("node", ROOT / "sumo/demand.ts").stdout)
rows, seeds = [], [1, 2, 3]
version = sh(BIN / "sumo", "--version").stdout.split("\n")[0].split()[-1]
for scale in (.1, .25, .6, 1, 1.4):
    row = {"scale": scale}
    for rule in ("etoile", "normal"):
        res = []
        for seed in seeds:
            with tempfile.TemporaryDirectory() as t: res.append(run(Path(t), data, rule, scale, seed))
        row[rule] = dict(zip(("out", "speed", "cars"), (round(sum(v) / len(v), 1) for v in zip(*res))))
    rows.append(row); print(row, flush=True)
(ROOT / "src/data/sumo.json").write_text(json.dumps({"version": version, "seeds": len(seeds), "minutes": (END - WARM) // 60, "rows": rows}, indent=1) + "\n")
