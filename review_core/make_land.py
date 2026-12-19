"""
Make review_core/web/land.js: the plain gray background the route maps draw on the artifact page.

    python -m review_core.make_land [--countries SHP] [--states SHP] [--lakes SHP] [--out review_core/web/land.js]

The artifact page may load images only from itself, so no tile basemap reaches it (review_core/web/geo.js). This file
holds country shapes, state or province outlines and the large lakes from Natural Earth (public domain, naturalearthdata.com), cut down
to what a background needs, and geo.js draws them as vectors under the route. It is made once and committed; run this
again only to change the detail. The loopback server does not use it: it draws live tiles.

Inputs default to the copies in the sibling pipelines-researcher repo (data/boundaries/): the 1:50m countries and the
1:10m states and provinces, and the 1:50m lakes (https://naciscdn.org/naturalearth/50m/physical/ne_50m_lakes.zip).
"""
import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
BOUNDS = HERE.parents[1] / "pipelines-researcher" / "data" / "boundaries"
COUNTRY_TOL = 0.03          # degrees; about 3 km
STATE_TOL = 0.04
MIN_COUNTRY_PART = 0.02     # square degrees: smaller islands are left out
MIN_STATE_AREA = 0.25       # square degrees: a state or province smaller than this gets no outline
MIN_LAKE_AREA = 0.3         # square degrees: Lake Ontario is about 2
DECIMALS = 2


def _round(coords):
    out, last = [], None
    for x, y in coords:
        p = [round(x, DECIMALS), round(y, DECIMALS)]
        if p != last:
            out.append(p)
            last = p
    return out


def _polys(geom):
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom]
    if geom.geom_type in ("MultiPolygon", "GeometryCollection"):
        return [g for part in geom.geoms for g in _polys(part)]
    return []


def countries(path):
    """[[ring, ...], ...]: one list of rings per polygon, outer ring first."""
    import geopandas as gpd
    out = []
    for geom in gpd.read_file(path).geometry:
        for p in _polys(geom):
            if p.area < MIN_COUNTRY_PART:
                continue
            s = p.simplify(COUNTRY_TOL, preserve_topology=True)
            for q in _polys(s):
                rings = [_round(q.exterior.coords)] + [_round(i.coords) for i in q.interiors if i.length > 1]
                rings = [r for r in rings if len(r) >= 4]
                if rings:
                    out.append(rings)
    return out


def lakes(path):
    """[[ring, ...], ...] for the large lakes, in the countries' form. A missing file gives none."""
    if not Path(path).is_file():
        return []
    import geopandas as gpd
    out = []
    for geom in gpd.read_file(path).geometry:
        for p in _polys(geom):
            if p.area < MIN_LAKE_AREA:
                continue
            for q in _polys(p.simplify(COUNTRY_TOL, preserve_topology=True)):
                ring = _round(q.exterior.coords)
                if len(ring) >= 4:
                    out.append([ring])
    return out


def states(path):
    """[line, ...]: the outline of every state or province big enough to matter."""
    import geopandas as gpd
    out = []
    for geom in gpd.read_file(path).geometry:
        for p in _polys(geom):
            if p.area < MIN_STATE_AREA:
                continue
            s = p.simplify(STATE_TOL, preserve_topology=True)
            for q in _polys(s):
                line = _round(q.exterior.coords)
                if len(line) >= 4:
                    out.append(line)
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--countries", default=str(BOUNDS / "ne_50m_admin_0_countries.shp"))
    ap.add_argument("--states", default=str(BOUNDS / "ne_10m_admin_1_states_provinces.shp"))
    ap.add_argument("--lakes", default=str(BOUNDS / "ne_50m_lakes.shp"))
    ap.add_argument("--out", default=str(HERE / "web" / "land.js"))
    a = ap.parse_args(argv)
    land = {"source": "Natural Earth", "countries": countries(a.countries), "states": states(a.states), "lakes": lakes(a.lakes)}
    body = json.dumps(land, separators=(",", ":"))
    Path(a.out).write_text(
        "/* The gray background of the route maps on the artifact page: country shapes, state or province outlines and large lakes "
        "from Natural Earth (public domain). Made by review_core/make_land.py; do not edit by hand. */\n"
        "window.REVIEW_LAND = " + body + ";\n", encoding="utf-8")
    print(f"{a.out}: {len(land['countries'])} country polygons, {len(land['states'])} state outlines, {len(land['lakes'])} lakes, "
          f"{len(body) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
