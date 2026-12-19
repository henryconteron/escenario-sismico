// Verificación de los modelos de atenuación contra las tablas de prueba de
// OpenQuake (GEM). Las tablas se descargan del repositorio oficial de
// OpenQuake al correr este archivo (no se copian aquí porque tienen su propia
// licencia) y se guardan en tests/.cache.
//
// Uso:  node tests/verificar-openquake.js        (Node 18 o más nuevo)
"use strict";
var fs = require("fs"), path = require("path");
var G = require("../js/gmpe.js");
var BASE = "https://raw.githubusercontent.com/gem/oq-engine/master/openquake/hazardlib/tests/gsim/data/";
var dir = path.join(__dirname, ".cache");
function leer(f) {
  var l = fs.readFileSync(path.join(dir, f), "utf8").trim().split(/\r?\n/);
  var cab = l[0].split(",").map(function (s) { return s.trim(); });
  return l.slice(1).map(function (x) {
    var v = x.split(",").map(function (s) { return s.trim(); }), o = {};
    cab.forEach(function (c, i) { o[c] = v[i]; });
    return o;
  });
}
var NOPER = ["rup_mag", "rup_rake", "rup_dip", "rup_ztor", "rup_hypo_depth", "dist_rjb", "dist_rrup", "dist_rx", "dist_rhypo", "site_vs30", "site_vs30measured", "site_z1pt0", "site_backarc", "result_type", "damping"];
function ctxDe(r) {
  return { mag: +r.rup_mag, rake: +(r.rup_rake || 0), dip: +(r.rup_dip || 90), ztor: +(r.rup_ztor || 0),
    hipo: +(r.rup_hypo_depth || 0), rjb: +(r.dist_rjb || 0), rrup: +(r.dist_rrup || 0), rx: +(r.dist_rx || 0),
    rhipo: +(r.dist_rhypo || 0), vs30: +r.site_vs30, vs30medido: +(r.site_vs30measured || 0) === 1,
    z1: r.site_z1pt0 !== undefined ? +r.site_z1pt0 : undefined, trasarco: +(r.site_backarc || 0) === 1 };
}
function probar(nombre, f, archivo, campo, tolPct) {
  var filas = leer(archivo.split("/").pop()), peor = 0, n = 0, peorDonde = "";
  filas.forEach(function (r) {
    var ctx = ctxDe(r);
    Object.keys(r).forEach(function (k) {
      if (NOPER.indexOf(k) >= 0 || r[k] === undefined || r[k] === "") return;
      var imt = k.toLowerCase() === "pga" ? "pga" : k.toLowerCase() === "pgv" ? "pgv" : +k;
      var res = f(ctx, imt);
      if (!res) return;
      var calc = campo === "media" ? Math.exp(res.ln) : res[campo];
      var esp = +r[k], d = Math.abs(calc - esp) / Math.abs(esp) * 100;
      n++;
      if (d > peor) { peor = d; peorDonde = JSON.stringify(ctx) + " imt=" + imt + " calc=" + calc + " esp=" + esp; }
    });
  });
  var ok = peor <= tolPct;
  console.log((ok ? "OK   " : "FALLA") + " " + nombre + " [" + archivo + "] n=" + n + " máx dif=" + peor.toFixed(4) + "% (tol " + tolPct + "%)");
  if (!ok) console.log("      " + peorDonde);
  return ok;
}
var M = G.MODELOS, todo = true;
function m(t, id) { return M[t].filter(function (x) { return x.id === id; })[0].f; }
var PRUEBAS = [
  ["ASB14 media", m("cortical", "ASB14"), "AKKAR14/AKKAR_2014_RJB_MEAN.csv", "media", 0.1],
  ["ASB14 sigma", m("cortical", "ASB14"), "AKKAR14/AKKAR_2014_RJB_STD_TOTAL.csv", "sigma", 0.1],
  ["CY14 media NM", m("cortical", "CY14"), "NGA/CY14/CY14_MEDIAN_MS_HW_NM.csv", "media", 0.05],
  ["CY14 media RV", m("cortical", "CY14"), "NGA/CY14/CY14_MEDIAN_MS_HW_RV.csv", "media", 0.05],
  ["CY14 media SS", m("cortical", "CY14"), "NGA/CY14/CY14_MEDIAN_MS_HW_SS.csv", "media", 0.05],
  ["CY14 sigma total", m("cortical", "CY14"), "NGA/CY14/CY14_TOTAL_EVENT_SIGMA.csv", "sigma", 0.05],
  ["CY14 tau", m("cortical", "CY14"), "NGA/CY14/CY14_INTER_EVENT_SIGMA.csv", "tau", 0.05],
  ["CY14 phi", m("cortical", "CY14"), "NGA/CY14/CY14_INTRA_EVENT_SIGMA.csv", "phi", 0.05],
  ["Z06 cortical media", m("cortical", "Z06c"), "ZHAO06/Z06Asc_MEAN.csv", "media", 0.4],
  ["Z06 cortical media Vs1200", m("cortical", "Z06c"), "ZHAO06/Z06Asc_MEAN_Vs30_1200.csv", "media", 0.4],
  ["Z06 cortical sigma", m("cortical", "Z06c"), "ZHAO06/Z06Asc_STD_TOTAL.csv", "sigma", 0.1],
  ["Z06 interfase media", m("interfase", "Z06i"), "ZHAO06/Z06SInter_MEAN.csv", "media", 0.4],
  ["Z06 interfase sigma", m("interfase", "Z06i"), "ZHAO06/Z06SInter_STD_TOTAL.csv", "sigma", 0.1],
  ["Z06 intraplaca media", m("intraplaca", "Z06s"), "ZHAO06/Z06SSlab_MEAN.csv", "media", 0.4],
  ["Z06 intraplaca sigma", m("intraplaca", "Z06s"), "ZHAO06/Z06SSlab_STD_TOTAL.csv", "sigma", 0.1],
  ["BCH16 interfase media", m("interfase", "BCH"), "BCHYDRO/BCHYDRO_SINTER_CENTRAL_MEAN.csv", "media", 0.1],
  ["BCH16 interfase sigma", m("interfase", "BCH"), "BCHYDRO/BCHYDRO_SINTER_CENTRAL_STDDEV_TOTAL.csv", "sigma", 0.1],
  ["BCH16 intraplaca media", m("intraplaca", "BCHs"), "BCHYDRO/BCHYDRO_SSLAB_CENTRAL_MEAN.csv", "media", 0.1],
  ["BCH16 intraplaca sigma", m("intraplaca", "BCHs"), "BCHYDRO/BCHYDRO_SSLAB_CENTRAL_STDDEV_TOTAL.csv", "sigma", 0.1],
  ["M17 interfase media", m("interfase", "M17"), "mont17/MONTALVA_SINTER_MEAN.csv", "media", 0.1],
  ["M17 interfase sigma", m("interfase", "M17"), "mont17/MONTALVA_SINTER_TOTAL.csv", "sigma", 0.1],
  ["M17 intraplaca media", m("intraplaca", "M17s"), "mont17/MONTALVA_SSLAB_MEAN.csv", "media", 0.1],
  ["M17 intraplaca sigma", m("intraplaca", "M17s"), "mont17/MONTALVA_SSLAB_TOTAL.csv", "sigma", 0.1]
];

async function descargar() {
  fs.mkdirSync(dir, { recursive: true });
  for (const p of PRUEBAS) {
    const local = path.join(dir, p[2].split("/").pop());
    if (fs.existsSync(local)) continue;
    const r = await fetch(BASE + p[2]);
    if (!r.ok) throw new Error("No se pudo descargar " + p[2] + " (" + r.status + ")");
    fs.writeFileSync(local, await r.text());
  }
}
descargar().then(function () {
  PRUEBAS.forEach(function (p) { todo = probar.apply(null, p) && todo; });
  console.log(todo ? "\nTodas las tablas coinciden." : "\nHay diferencias fuera de tolerancia.");
  process.exit(todo ? 0 : 1);
}).catch(function (e) { console.error(e.message); process.exit(2); });
