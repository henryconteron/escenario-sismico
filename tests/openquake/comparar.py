"""Recalcula con OpenQuake (hazardlib) los escenarios de exportar.js y compara
distancias y medianas. Uso: node tests/openquake/exportar.js && python tests/openquake/comparar.py
Requiere: pip install openquake.engine
"""
from importlib.metadata import version
import json
from pathlib import Path
import numpy as np

if version("openquake.engine") != "3.25.1":
    raise RuntimeError("Usar openquake.engine==3.25.1 para comparar con esta referencia")
from openquake.hazardlib.geo import Point, PlanarSurface, Mesh
from openquake.hazardlib.geo.surface.multi import MultiSurface
from openquake.hazardlib.geo import geodetic
from openquake.hazardlib.contexts import ContextMaker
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

def exigir(condicion, mensaje):
    if not condicion:
        raise ValueError(mensaje)


def diferencia(a, b):
    exigir(np.isfinite(a) and np.isfinite(b), "Resultado no finito")
    return abs(a - b)


esc = json.loads(Path(__file__).with_name("escenarios.json").read_text(encoding="utf8"))
esperados = ["ATA_148 Mw6.5", "ATA_148 Mw7", "QUITO FAULT Mw7.0", "Pallatanga Mw7.0",
             "Interfase Mw7.8 (-80.1, 0.2)", "Intraplaca Mw7.0 bajo Puyo"]
exigir([g["nombre"] for g in esc] == esperados, "Escenarios distintos a la referencia")
total = controles = 0
for g in esc:
    cortical = g["tipo"] == "cortical"
    exigir(len(g["sitios"]) == len({s["nombre"] for s in g["sitios"]}) == 14, "Faltan sitios")
    # Envolvente de regresión de estos seis casos. Rx local frente a GC2.
    limites = dict(rrup=1.33, rjb=1.37 if g["tipo"] == "interfase" else .46,
                   rhipo=.054, mediana_pct=1.8, control_ln=.0001, control_sigma=.0001)
    if cortical:
        limites["rx"] = 67.64
    peor = dict.fromkeys(limites, 0.)
    n = 0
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
        for k, valor in (("rrup", rrup[i]), ("rjb", rjb[i]), ("rhipo", rhypo[i]), ("rx", rx[i])):
            if k in limites:
                peor[k] = max(peor[k], diferencia(d[k], valor))
        exigir(len(s["ln"]) == (11 if cortical else 9), "Faltan medidas en " + s["nombre"])
        muestras = s["controles"]
        exigir(len(muestras) == 4 and {(p["lado"], p["medido"]) for p in muestras} ==
               {(False, False), (True, False), (False, True), (True, True)}, "Controles incompletos")
        # GMPE con distancias de OpenQuake
        for mid, gs in G[g["tipo"]].items():
            for k in ["pga", "0.2", "1", "pgv"]:
                if k == "pgv" and mid not in ("ASB14", "CY14"):
                    continue
                key = mid + "|" + k
                imt = imtde(k)
                cm = ContextMaker(TRTS[g["tipo"]], [gs], {"imtls": {imt.string: [0.1]}, "truncation_level": 3})
                ctx = cm.new_ctx(1)
                ctx.mag = g["mw"]; ctx.rake = g["rake"]; ctx.dip = g["dip"]; ctx.ztor = g["ztor"]; ctx.hypo_depth = g["hipo"]["z"]
                ctx.width = 10.; ctx.rrup = rrup[i]; ctx.rjb = rjb[i]; ctx.rx = rx[i]; ctx.rhypo = rhypo[i]; ctx.ry0 = 0.
                ctx.vs30 = 400.; ctx.vs30measured = False; ctx.z1pt0 = -999.; ctx.backarc = bool(s["trasarco"]); ctx.lon = s["lon"]; ctx.lat = s["lat"]
                mean, sig, tau, phi = cm.get_mean_stds([ctx])
                lo = float(mean[0, 0, 0])
                delta = s["ln"][key] - lo
                exigir(np.isfinite(delta), "Mediana no finita")
                peor["mediana_pct"] = max(peor["mediana_pct"], abs(np.expm1(delta)) * 100)
                n += 1
                if k == "pga":
                    for p in muestras:
                        if mid != p["id"]:
                            continue
                        ctx.rrup, ctx.rjb, ctx.rhypo = d["rrup"], d["rjb"], d["rhipo"]
                        ctx.rx = (1 if p["lado"] else -1) * abs(d["rx"])
                        ctx.vs30measured, ctx.backarc = p["medido"], p["lado"]
                        mu, sd, _, _ = cm.get_mean_stds([ctx])
                        peor["control_ln"] = max(peor["control_ln"], diferencia(mu.item(), p["ln"]))
                        peor["control_sigma"] = max(peor["control_sigma"], diferencia(sd.item(), p["sigma"]))
                        controles += 1
    total += n
    print(n, "medianas", " ".join(f"{k}={v:.8g}" for k, v in peor.items()))
    for k, v in peor.items():
        exigir(v <= limites[k], f'{g["nombre"]} {k}: {v} supera {limites[k]}')
exigir(total == 868 and controles == 336, "Cobertura incompleta")
print(f"{total} medianas y {controles} controles de PGA y sigma dentro de tolerancia")
