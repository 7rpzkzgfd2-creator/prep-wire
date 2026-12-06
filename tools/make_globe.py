"""Build a compact list of land points (lat, lon) for the hero globe from world-atlas land-110m topojson."""
import json, sys, math
import numpy as np
from matplotlib.path import Path

topo = json.load(open(sys.argv[1]))
sx, sy = topo["transform"]["scale"]; tx, ty = topo["transform"]["translate"]
arcs = []
for arc in topo["arcs"]:
    x = y = 0; pts = []
    for dx, dy in arc:
        x += dx; y += dy
        pts.append((x * sx + tx, y * sy + ty))
    arcs.append(pts)

def ring(idx):
    out = []
    for i in idx:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        out.extend(a if not out else a[1:])
    return out

rings = []
for geom in topo["objects"]["land"]["geometries"]:
    polys = geom["arcs"] if geom["type"] == "MultiPolygon" else [geom["arcs"]]
    for poly in polys:
        for r in poly:
            rings.append(Path(ring(r)))

# Fibonacci-ish lat bands with even spacing on sphere
pts = []
step = float(sys.argv[3]) if len(sys.argv) > 3 else 1.2
lat = -60.0
while lat <= 84:
    n = max(1, int(360 * math.cos(math.radians(lat)) / step))
    for k in range(n):
        lon = -180 + k * 360 / n
        pts.append((lon, lat))
    lat += step
P = np.array(pts)
inside = np.zeros(len(P), bool)
for r in rings:
    inside ^= r.contains_points(P)
land = P[inside]
out = [[round(float(la), 1), round(float(lo), 1)] for lo, la in land]
json.dump(out, open(sys.argv[2], "w"), separators=(",", ":"))
print(len(out), "points")
