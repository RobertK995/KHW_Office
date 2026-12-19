"""Generate app/js/map-data.js from Natural Earth admin-1 (public domain).
Usage: python tools/generate_map.py /path/to/ne_10m_admin_1_states_provinces.shp
Requires pyshp, pyproj and shapely >= 2.1. Not required to run the app.
Source: https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/
"""
import json
from pathlib import Path
import sys

from pyproj import Transformer
import shapefile
from shapely import coverage_is_valid, coverage_simplify, make_valid
from shapely.geometry import Point, shape
from shapely.ops import transform, unary_union

TERRITORIES = {
    "khw": ("NW NI HB HE RP SL", [
        ("koeln", 6.9603, 50.9375), ("bremen", 8.8017, 53.0793),
        ("marburg", 8.7706, 50.8070), ("trier", 6.6371, 49.7499),
        ("aachen", 6.0839, 50.7753), ("dortmund", 7.4653, 51.5136),
        ("kassel", 9.4797, 51.3127),
    ]),
    "wrestlution": ("BY BW", [
        ("muenchen", 11.5820, 48.1351), ("nuernberg", 11.0767, 49.4521),
        ("ulm", 9.9876, 48.4011), ("passau", 13.4310, 48.5667),
        ("wuerzburg", 9.9534, 49.7913), ("konstanz", 9.1732, 47.6779),
        ("rosenheim", 12.1286, 47.8564),
    ]),
    "gwf": ("BE BB HH SH MV SN ST TH", [
        ("berlin", 13.4050, 52.5200), ("leipzig", 12.3731, 51.3397),
        ("luebeck", 10.6866, 53.8655), ("neubrandenburg", 13.2614, 53.5570),
        ("magdeburg", 11.6276, 52.1205), ("dresden", 13.7373, 51.0504),
        ("frankfurt-oder", 14.5506, 52.3471),
    ]),
}
project = Transformer.from_crs(4326, 3035, always_xy=True).transform


def polygons(g):
    if g.geom_type == "Polygon":
        yield g
    elif hasattr(g, "geoms"):
        for member in g.geoms:
            yield from polygons(member)


def main():
    reader = shapefile.Reader(sys.argv[1])
    states = {}
    for item in reader.iterShapeRecords(fields=["admin", "iso_3166_2"]):
        if item.record["admin"] == "Germany":
            iso = item.record["iso_3166_2"].removeprefix("DE-")
            states[iso] = unary_union(list(polygons(make_valid(transform(project, shape(item.shape.__geo_interface__))))))
    assigned = [s for codes, _ in TERRITORIES.values() for s in codes.split()]
    assert len(assigned) == len(set(assigned)) == 16 and set(assigned) == set(states)
    geoms = [unary_union([states[s] for s in codes.split()]) for codes, _ in TERRITORIES.values()]
    assert coverage_is_valid(geoms), "Source regions have overlapping polygons or mismatched borders."
    simplified = coverage_simplify(geoms, tolerance=8500)
    assert coverage_is_valid(simplified)
    x0, y0, x1, y1 = unary_union(geoms).bounds
    scale = min(448 / (x1 - x0), 520 / (y1 - y0))
    tx, ty = (510 - scale * (x1 - x0)) / 2, (574 - scale * (y1 - y0)) / 2

    def coords(x, y):
        return [round(tx + (x - x0) * scale, 1), round(ty + (y1 - y) * scale, 1)]

    def ring(r):
        return "M" + "L".join(",".join(f"{n:g}" for n in coords(*xy)) for xy in list(r.coords)[:-1]) + "Z"

    result = {"paths": {}, "points": {}}
    for (name, (_, markers)), orig, geom in zip(TERRITORIES.items(), geoms, simplified):
        result["paths"][name] = "".join(ring(p.exterior) + "".join(ring(h) for h in p.interiors) for p in polygons(geom))
        for key, lon, lat in markers:
            xy = project(lon, lat)
            assert orig.covers(Point(*xy)), f"{key} outside {name}"
            assert geom.covers(Point(*xy)), f"{key} outside simplified {name}"
            result["points"][key] = coords(*xy)
    target = Path(__file__).resolve().parents[1] / "app/js/map-data.js"
    target.write_text(
        "// Deutschland-SVG: Natural Earth Admin 1 (Public Domain), siehe tools/generate_map.py.\n"
        "window.KHW = window.KHW || {};\nwindow.KHW.mapData = " + json.dumps(result, indent=2) + ";\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
