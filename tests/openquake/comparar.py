"""Recalcula con OpenQuake (hazardlib) los escenarios de exportar.js y compara
distancias y medianas. Uso: node tests/openquake/exportar.js && python tests/openquake/comparar.py
Requiere: pip install openquake.engine
"""
import os
import json, numpy as np, warnings
warnings.filterwarnings("ignore")
from openquake.hazardlib.geo import Point, PlanarSurface, Mesh
from openquake.hazardlib.geo.surface.multi import MultiSurface
from openquake.hazardlib.geo import geodetic
from openquake.hazardlib.source.rupture import BaseRupture
from openquake.hazardlib.contexts import ContextMaker
from openquake.hazardlib.site import Site, SiteCollection
from openquake.hazardlib.imt import PGA, PGV, SA
from openquake.hazardlib.gsim.akkar_2014 import AkkarEtAlRjb2014
from openquake.hazardlib.gsim.chiou_youngs_2014 import ChiouYoungs2014
from openquake.hazardlib.gsim.zhao_2006 import ZhaoEtAl2006Asc, ZhaoEtAl2006SInter, ZhaoEtAl2006SSlab
from openquake.hazardlib.gsim.abrahamson_2015 import AbrahamsonEtAl2015SInter, AbrahamsonEtAl2015SSlab
from openquake.hazardlib.gsim.montalva_2017 import MontalvaEtAl2017SInter, MontalvaEtAl2017SSlab
from openquake.hazardlib.const import TRT

G = {"cortical": {"ASB14": AkkarEtAlRjb2014(), "CY14": ChiouYoungs2014(), "Z06c": ZhaoEtAl2006Asc()},
     "interfase": {"BCH": AbrahamsonEtAl2015SInter(), "M17": MontalvaEtAl2017SInter(), "Z06i": ZhaoEtAl2006SInter()},
     "intraplaca": {"BCHs": AbrahamsonEtAl2015SSlab(), "M17s": MontalvaEtAl2017SSlab(), "Z06s": ZhaoEtAl2006SSlab()}}
TRTS = {"cortical": TRT.ACTIVE_SHALLOW_CRUST, "interfase": TRT.SUBDUCTION_INTERFACE, "intraplaca": TRT.SUBDUCTION_INTRASLAB}
def imtde(k):
    return PGA() if k == "pga" else PGV() if k == "pgv" else SA(float(k))
esc = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "escenarios.json")))
peor = {"rrup": 0, "rjb": 0, "rx": 0, "ln": 0}
for g in esc:
    hyp = Point(g["hipo"]["lon"], g["hipo"]["lat"], g["hipo"]["z"])
    if g["tipo"] == "cortical":
        sups = [PlanarSurface.from_corner_points(*[Point(*c) for c in q]) for q in g["quads"]]
        surf = sups[0] if len(sups) == 1 else MultiSurface(sups)
    else:
        surf = None
    sitios = g["sitios"]
    print("\n=== " + g["nombre"])
    lons = np.array([s["lon"] for s in sitios]); lats = np.array([s["lat"] for s in sitios])
    mesh = Mesh(lons, lats, np.zeros_like(lons))
    if surf is not None:
        rrup = surf.get_min_distance(mesh); rjb = surf.get_joyner_boore_distance(mesh); rx = surf.get_rx_distance(mesh)
    elif g["tipo"] == "interfase":
        m = np.array(g["malla"])
        rrup = np.array([np.min(geodetic.distance(lo, la, 0, m[:, 0], m[:, 1], m[:, 2])) for lo, la in zip(lons, lats)])
        rjb = np.array([np.min(geodetic.geodetic_distance(lo, la, m[:, 0], m[:, 1])) for lo, la in zip(lons, lats)])
        rx = rjb
    else:
        rrup = geodetic.distance(hyp.longitude, hyp.latitude, hyp.depth, lons, lats, 0); rjb = geodetic.geodetic_distance(hyp.longitude, hyp.latitude, lons, lats); rx = rjb
    rhypo = geodetic.distance(hyp.longitude, hyp.latitude, hyp.depth, lons, lats, 0)
    for i, s in enumerate(sitios):
        d = s["d"]
        e = {"rrup": d["rrup"] - rrup[i], "rjb": d["rjb"] - rjb[i], "rx": (d["rx"] - rx[i]) if g["tipo"] == "cortical" else 0}
        for k in e: peor[k] = max(peor[k], abs(e[k]) if k != "rjb" or g["tipo"] != "interfase" else 0)
        # GMPE con distancias de OpenQuake
        lns = []
        for mid, gs in G[g["tipo"]].items():
            for k in ["pga", "0.2", "1", "pgv"]:
                key = mid + "|" + (k if k in ("pga", "pgv") else (k if k != "1" else "1"))
                if key not in s["ln"]: continue
                imt = imtde(k)
                nombres = set(getattr(x, "__name__", str(x)) for x in gs.DEFINED_FOR_INTENSITY_MEASURE_TYPES)
                if imt.name not in nombres: continue
                cm = ContextMaker(TRTS[g["tipo"]], [gs], {"imtls": {imt.string: [0.1]}, "truncation_level": 3})
                ctx = cm.new_ctx(1)
                ctx.mag = g["mw"]; ctx.rake = g["rake"]; ctx.dip = g["dip"]; ctx.ztor = g["ztor"]; ctx.hypo_depth = g["hipo"]["z"]
                ctx.width = 10.; ctx.rrup = rrup[i]; ctx.rjb = rjb[i]; ctx.rx = rx[i]; ctx.rhypo = rhypo[i]; ctx.ry0 = 0.
                ctx.vs30 = 400.; ctx.vs30measured = False; ctx.z1pt0 = -999.; ctx.backarc = bool(s["trasarco"]); ctx.lon = s["lon"]; ctx.lat = s["lat"]
                mean, sig, tau, phi = cm.get_mean_stds([ctx])
                lo = float(mean[0, 0, 0])
                dl = s["ln"][key] - lo
                peor["ln"] = max(peor["ln"], abs(dl))
                lns.append("%s %s %.3f/%.3f" % (mid, k, np.exp(s["ln"][key]), np.exp(lo)))
        print("%-11s Rrup %6.1f/%6.1f Rjb %6.1f/%6.1f Rx %7.1f/%7.1f | %s" % (s["nombre"], d["rrup"], rrup[i], d["rjb"], rjb[i], d["rx"], rx[i], " ".join(l for l in lns if " pga " in l)))
print("\nPEOR diferencia (herramienta - OpenQuake): Rrup %.2f km, Rjb %.2f km, Rx %.2f km, ln(media) %.4f" % (peor["rrup"], peor["rjb"], peor["rx"], peor["ln"]))
