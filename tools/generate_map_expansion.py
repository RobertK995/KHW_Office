"""Generate international SVG paths and playable sites from Natural Earth.

Public domain source (1:50m Admin 0 map subunits):
https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-details/
Usage: python tools/generate_map_expansion.py /path/to/ne_50m_admin_0_map_subunits.shp
Requires pyshp, pyproj and shapely >= 2.1. Not required to run the app.
"""
import json
from math import cos, dist, sin, tau
from pathlib import Path
import sys

from pyproj import Transformer
import shapefile
from shapely import coverage_is_valid, coverage_simplify, make_valid, segmentize, set_precision, transform
from shapely.geometry import Point, Polygon, box, shape
from shapely.ops import nearest_points, polylabel, unary_union

from generate_map import polygons
from map_expansion_catalog import CATALOG
from map_expansion_layout import FR_MARKERS, MASKS, NEW, RECTS


def project_at(lon, lat):
    return Transformer.from_crs(4326, f'+proj=laea +lon_0={lon} +lat_0={lat} +datum=WGS84 +units=m', always_xy=True).transform


def fit(geom, frame):
    x0, y0, x1, y1 = geom.bounds
    left, top, width, height = frame
    scale = min(width / (x1 - x0), height / (y1 - y0))
    tx = left + (width - scale * (x1 - x0)) / 2
    ty = top + (height - scale * (y1 - y0)) / 2

    def coords(x, y):
        return [round(tx + (x - x0) * scale, 1), round(ty + (y1 - y) * scale, 1)]

    return coords, scale


def svg(geom, coords):
    def ring(r):
        return "M" + "L".join(",".join(f"{n:g}" for n in coords(*xy)) for xy in list(r.coords)[:-1]) + "Z"

    return "".join(ring(p.exterior) + "".join(ring(h) for h in p.interiors) for p in polygons(geom))


def area_only(geom):
    return unary_union(list(polygons(make_valid(geom))))


def main():
    reader = shapefile.Reader(sys.argv[1])
    source = {}
    for item in reader.iterShapeRecords(fields=["ADM0_A3", "SU_A3", "GU_A3"]):
        source[item.record["SU_A3"]] = (item.record, shape(item.shape.__geo_interface__))

    result = {"countries": [], "groups": [], "paths": {}, "points": {}, "labels": {}}
    roles = ['Veranstaltungsplanung', 'Hallenvermittlung', 'Tourorganisation']
    for cid, name, natural, center, axis, cuts, regions in CATALOG:
        result["countries"].append({"id": cid, "name": name})
        if natural in {'ENG', 'USA'}:
            units = ['ENG'] if natural == 'ENG' else ['USB']
        elif natural in {'FRA', 'AUS'}:
            units = [key for key, (r, _) in source.items() if r['GU_A3'] == {'FRA': 'FXX', 'AUS': 'AUS'}[natural] and key != 'AUM']
        else:
            units = [key for key, (r, _) in source.items() if r['ADM0_A3'] == natural]

        raw = unary_union([area_only(source[key][1]) for key in units])
        projection = project_at(*center)
        full = area_only(transform(segmentize(raw, 0.3), projection, interleaved=False))
        coords, scale = fit(full, (25, 34, 460, 360) if natural == 'USA' else (29, 34, 452, 506))
        lo, hi = (-180.0, 180.0) if axis == 0 else (-90.0, 90.0)
        edges = [lo, *cuts, hi]
        layout = RECTS.get(natural, [(n+1, (lo, -90, hi, 90) if axis == 0 else (-180, lo, 180, hi))
                                     for n, (lo, hi) in enumerate(zip(edges, edges[1:]))])
        def project_area(geom):
            geo = set_precision(area_only(raw.intersection(segmentize(geom, 0.25))), 0.0000001)
            return area_only(transform(geo, projection, interleaved=False))

        if natural in MASKS:
            layout = MASKS[natural]
            pieces = [project_area(Polygon(mask)) for _, mask in layout]
            remainder = raw.difference(unary_union([Polygon(mask) for _, mask in layout]))
            assert remainder.area < 1e-8, f'{name}: uncovered land'
        else:
            # Include every division crossing on neighbouring edges.
            xs = sorted({v for _, (l, _, r, _) in layout for v in (l, r)})
            ys = sorted({v for _, (_, b, _, t) in layout for v in (b, t)})
            bands = {(l,b,r,t): box(l,b,r,t) for l,r in zip(xs,xs[1:]) for b,t in zip(ys,ys[1:])}
            pieces = []
            for _, (left, bottom, right, top) in layout:
                cells = [project_area(band) for (l,b,r,t), band in bands.items()
                         if left <= l and r <= right and bottom <= b and t <= top]
                pieces.append(unary_union(cells))
        # Shared cuts retain identical vertices in both territories.
        assert coverage_is_valid(pieces), name
        simplified = coverage_simplify(pieces, tolerance=1.5 / scale)
        assert coverage_is_valid(simplified), name

        markers = []
        for idx, ((number, _), orig, boundary) in enumerate(zip(layout, pieces, simplified)):
            area, cities, contacts = NEW.get(natural, {}).get(number) or regions[number-1]
            if natural == 'FRA':
                area, city_names, contact_names = FR_MARKERS[number]
                def moved(names, column, kind):
                    by_name = {row[0]: (*row, f'{cid}-gebiet-{n}-{kind}-{i}')
                               for n, region in enumerate(regions, 1)
                               for i, row in enumerate(region[column], 1)}
                    return [by_name[place] for place in names]
                cities, contacts = moved(city_names, 1, 'stadt'), moved(contact_names, 2, 'kontakt')
            slug = f'{cid}-gebiet-{number}'
            majority = max(polygons(boundary), key=lambda p: p.area)
            result['paths'][slug] = svg(boundary, coords)
            result['points'][slug] = coords(*polylabel(majority, tolerance=2 / scale).coords[0])
            group = {"id": slug, "country": cid, "color": idx + 1,
                     "name": f"Gebiet {idx+1}", "area": area, "hub": cities[0][0],
                     "badge": result["points"][slug], "description": f"Tourgebiet: {area} ({name}).",
                     "cities": [], "contacts": []}
            for kind, entries in [('cities', cities), ('contacts', contacts)]:
                for n, (place, state, lon, lat, *old_number) in enumerate(entries):
                    old_id = old_number[0] if old_number else n + 1
                    key = old_id if isinstance(old_id, str) else f'{slug}-{"stadt" if kind == "cities" else "kontakt"}-{old_id}'
                    pt = Point(*projection(lon, lat))
                    assert orig.distance(pt) * scale < 3, f'{place} außerhalb {slug} ({orig.distance(pt) * scale:.1f} px)'
                    if not boundary.covers(pt):
                        pt = nearest_points(boundary, pt)[0]
                    markers.append((key, pt, boundary))
                    if kind == 'cities':
                        group[kind].append([key, place, state, f'Tourstopp in der Region {state}.'])
                    else:
                        role = roles[n]
                        text = [
                            f'Koordiniert Shows und lokale Veranstaltungsteams in {place}.',
                            f'Vermittelt Veranstaltungsorte rund um {place}.',
                            f'Plant mögliche Tourstopps im Raum {place}.',
                        ][n]
                        group[kind].append([key, place, f'Kontakt {n+1}', role, text])
            result["groups"].append(group)

        # On the fixed-scale map, nearby real locations may fall on top of each
        # other. Nudge later pins to the nearest free spot within their own zone.
        placed = []
        for key, pt, boundary in markers:
            candidates = [(pt.x, pt.y)]
            candidates += [(pt.x + step / scale * cos(angle * tau / 24),
                            pt.y + step / scale * sin(angle * tau / 24))
                           for step in range(4, 69, 4) for angle in range(24)]
            valid = [xy for xy in candidates if boundary.covers(Point(*xy))]
            def clearance(xy):
                return min((dist(coords(*xy), other) for other in placed), default=1e6)
            xy = next((xy for xy in valid if clearance(xy) >= 34), None)
            assert valid, key
            if xy is None:
                xy = max(valid, key=clearance)
            mapped = coords(*xy)
            placed.append(mapped)
            result['points'][key] = mapped

        if natural == 'USA':
            west = f'{cid}-gebiet-1'
            for key, title, cen, frame in [('USK', 'Alaska', (-153, 63), (73, 418, 150, 100)),
                                            ('USH', 'Hawaii', (-156, 20), (252, 418, 136, 100))]:
                p = project_at(*cen)
                inset = area_only(transform(area_only(source[key][1]), p, interleaved=False))
                icoords, iscale = fit(inset, frame)
                result["paths"][west] += svg(inset.simplify(1.3 / iscale), icoords)
                result["labels"].setdefault(cid, []).append([frame[0] + frame[2] / 2, 540, title])

    out = Path(__file__).resolve().parents[1] / "app/js/map-expansion-data.js"
    out.write_text(
        "// SVG-Karten: Natural Earth Admin 0 (Public Domain), siehe tools/generate_map_expansion.py.\n"
        "window.KHW.mapExpansion = " + json.dumps(result, indent=2, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
