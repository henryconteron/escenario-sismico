// Pruebas de la geometría, la mezcla de modelos y la conversión a intensidad.
// Comparan contra valores calculados a mano o con fórmulas independientes.
//
// Uso:  node tests/pruebas.js
"use strict";
var fs = require("fs"), path = require("path");
var GE = require("../js/geometria.js");
var ES = require("../js/escenario.js");
var GM = require("../js/gmpe.js");
var SLAB = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "slab2_ecuador.json"), "utf8")).grilla;

var n = 0, fallas = 0;
function cerca(nombre, calc, esp, tol) {
  n++;
  var ok = Math.abs(calc - esp) <= tol;
  if (!ok) fallas++;
  console.log((ok ? "OK    " : "FALLA ") + nombre + ": " + (+calc).toPrecision(6) + " (esperado " + (+esp).toPrecision(6) + " ± " + tol + ")");
}
function cierto(nombre, v) {
  n++;
  if (!v) fallas++;
  console.log((v ? "OK    " : "FALLA ") + nombre);
}

// ------------------------------------------------------------ normal estándar
console.log("\nDistribución normal");
cerca("Φ(0)", ES.Phi(0), 0.5, 1e-7);
cerca("Φ(1)", ES.Phi(1), 0.8413447461, 1e-7);
cerca("Φ(-1.96)", ES.Phi(-1.96), 0.0249978952, 1e-7);
cerca("Φ(3)", ES.Phi(3), 0.9986501020, 1e-7);

// ------------------------------------------------------------ mezcla de lognormales
console.log("\nÁrbol lógico (mezcla de lognormales)");
var uno = [{ w: 1, mu: Math.log(0.2), sigma: 0.6 }];
cerca("Un modelo: mediana = exp(μ)", ES.percentil(uno, 0.5), 0.2, 1e-6);
cerca("Un modelo: p84 = exp(μ + σ)", ES.percentil(uno, 0.84134475), 0.2 * Math.exp(0.6), 1e-6);
cerca("Un modelo: P(Y > mediana) = 0.5", ES.excedencia(uno, 0.2), 0.5, 1e-7);
var dos = [{ w: 0.5, mu: Math.log(0.1), sigma: 0.7 }, { w: 0.5, mu: Math.log(0.4), sigma: 0.7 }];
cerca("Dos modelos simétricos: mediana = media geométrica", ES.percentil(dos, 0.5), 0.2, 1e-6);
var tres = [{ w: 0.2, mu: -2.1, sigma: 0.55 }, { w: 0.5, mu: -1.7, sigma: 0.72 }, { w: 0.3, mu: -1.2, sigma: 0.64 }];
[0.05, 0.16, 0.5, 0.84, 0.95].forEach(function (q) {
  cerca("Percentil " + q + " y excedencia son inversos", ES.excedencia(tres, ES.percentil(tres, q)), 1 - q, 1e-7);
});
// Integración numérica directa de la mezcla para P(Y > 0.3 g).
var y = 0.3, num = 0;
tres.forEach(function (c) {
  var s = 0, a = Math.log(y), b = c.mu + 10 * c.sigma, m = 4000, h = (b - a) / m;
  for (var i = 0; i <= m; i++) {
    var x = a + i * h, f = Math.exp(-0.5 * Math.pow((x - c.mu) / c.sigma, 2)) / (c.sigma * Math.sqrt(2 * Math.PI));
    s += (i === 0 || i === m ? 1 : (i % 2 ? 4 : 2)) * f;
  }
  num += c.w * s * h / 3;
});
cerca("Excedencia contra integración de Simpson", ES.excedencia(tres, y), num, 1e-6);

// ------------------------------------------------------------ Worden et al. (2012)
console.log("\nIntensidad, Worden et al. (2012)");
cerca("PGA 0.1 g → IMM", ES.mmi("pga", 0.1), -1.60 + 3.70 * Math.log10(0.1 * 980.665), 1e-9);
cerca("PGA 0.02 g → IMM (tramo medio)", ES.mmi("pga", 0.02), 1.78 + 1.55 * Math.log10(0.02 * 980.665), 1e-9);
cerca("PGA 0.001 g → IMM (tramo bajo)", ES.mmi("pga", 0.001), 1.71 + 2.08 * Math.log10(0.001 * 980.665), 1e-9);
cerca("PGV 10 cm/s → IMM", ES.mmi("pgv", 10), 2.89 + 3.16, 1e-9);
cerca("PGV 2 cm/s → IMM (tramo medio)", ES.mmi("pgv", 2), 3.78 + 1.47 * Math.log10(2), 1e-9);
cierto("PGA 0.1 g se lee como VI", ES.romano(ES.mmi("pga", 0.1)) === "VI");

// ------------------------------------------------------------ tamaño de la ruptura
console.log("\nTamaño de la ruptura, Thingbaijam et al. (2017)");
var t = GE.tamano(7, "SS");
cerca("Rumbo, Mw 7: largo (km)", t.L, Math.pow(10, -2.943 + 0.681 * 7), 1e-9);
cerca("Rumbo, Mw 7: ancho (km)", t.W, Math.pow(10, -0.543 + 0.261 * 7), 1e-9);
cerca("Rumbo, Mw 7: área (km²)", t.A, Math.pow(10, -3.486 + 0.942 * 7), 1e-9);
t = GE.tamano(6.5, "R");
cerca("Inversa, Mw 6.5: largo (km)", t.L, Math.pow(10, -2.693 + 0.614 * 6.5), 1e-9);
cerca("Inversa, Mw 6.5: ancho (km)", t.W, Math.pow(10, -1.669 + 0.435 * 6.5), 1e-9);

// ------------------------------------------------------------ distancias, falla cortical
// Falla recta norte-sur de 111 km, ruptura centrada. Cerca del centro y lejos de
// los extremos el problema es 2D: la distancia es la del sitio al segmento del
// plano en un corte perpendicular, que se calcula aparte.
console.log("\nDistancias a una ruptura cortical (corte 2D independiente)");
function dist2D(px, pz, ax, az, bx, bz) {
  var ux = bx - ax, uz = bz - az, t_ = Math.max(0, Math.min(1, ((px - ax) * ux + (pz - az) * uz) / (ux * ux + uz * uz)));
  return Math.hypot(px - (ax + t_ * ux), pz - (az + t_ * uz));
}
var traza = [[-78, -1.5], [-78, -0.5]];
[{ mec: "R", buz: 45, mw: 6.5 }, { mec: "N", buz: 60, mw: 6.8 }, { mec: "SS", buz: 90, mw: 6.5 }, { mec: "R", buz: 30, mw: 7.2 }].forEach(function (cs) {
  var r = GE.rupturaCortical({ traza: traza, mw: cs.mw, mec: cs.mec, buz: cs.buz, buzaDerecha: true, ztop: 0, zbot: 20, centro: 0.5 });
  var rad = cs.buz * Math.PI / 180, off = cs.buz < 89.9 ? r.ztor / Math.tan(rad) : 0;
  var x0 = off, z0 = r.ztor, x1 = off + r.W * Math.cos(rad), z1 = r.ztor + r.W * Math.sin(rad);
  cerca(cs.mec + " " + cs.buz + "°: profundidad de la base = zbot o menos", Math.min(r.zbase, 20), r.zbase, 1e-9);
  [-25, -5, 0, 3, 10, 30, 60].forEach(function (x) {
    var lon = -78 + x / (111.195 * Math.cos(1 * Math.PI / 180)), d = GE.distancias(r, lon, -1.0);
    var rrup = dist2D(x, 0, x0, z0, x1, z1);
    var rjb = x < Math.min(x0, x1) ? Math.min(x0, x1) - x : (x > Math.max(x0, x1) ? x - Math.max(x0, x1) : 0);
    var et = cs.mec + " " + cs.buz + "°, Mw " + cs.mw + ", sitio a " + x + " km";
    cerca(et + ": Rrup", d.rrup, rrup, 0.02);
    cerca(et + ": Rjb", d.rjb, rjb, 0.02);
    if (cs.buz < 89.9) cerca(et + ": Rx", d.rx, x - off, 0.02);
  });
});

console.log("\nProfundidad de la ruptura, Kaklamanos et al. (2011)");
[["R", 6.5, 40], ["SS", 6.5, 90], ["N", 6.0, 50], ["R", 7.0, 40]].forEach(function (k) {
  var rr = GE.rupturaCortical({ traza: traza, mw: k[1], mec: k[0], buz: k[2], buzaDerecha: true, ztop: 0, zbot: 25, centro: 0.5 });
  var zh = k[0] === "SS" ? 5.63 + 0.68 * k[1] : 11.24 - 0.2 * k[1], sd = Math.sin(k[2] * Math.PI / 180);
  var esp = Math.max(0, zh - 0.6 * rr.W * sd);
  if (esp + rr.W * sd > 25) esp = Math.max(0, 25 - rr.W * sd);
  cerca(k[0] + " Mw " + k[1] + ": Ztor = máx(Zhip − 0.6 W sen δ, 0)", rr.ztor, esp, 1e-9);
  cerca(k[0] + " Mw " + k[1] + ": hipocentro a Zhip", rr.hipo.z, Math.min(Math.max(zh, rr.ztor), rr.zbase), 1e-9);
});
var r1 = GE.rupturaCortical({ traza: [[-78, -1.05], [-78, -0.95]], mw: 7.5, mec: "R", buz: 45, ztop: 0, zbot: 20, centro: 0.5 });
cierto("Ruptura más larga que la traza: se avisa y se usa la traza completa", r1.avisos.length >= 1 && Math.abs(r1.L - r1.largoTraza) < 1e-6);
cierto("Ancho limitado al espesor sismogénico", r1.W <= 20 / Math.sin(Math.PI / 4) + 1e-9);

// ------------------------------------------------------------ fuente puntual
console.log("\nFuente puntual (intraplaca)");
var fp = GE.fuentePuntual({ lon: -78, lat: -1, z: 120 });
var dp = GE.distancias(fp, -78 + 50 / (111.195 * Math.cos(Math.PI / 180)), -1);
cerca("Rhipo a 50 km en superficie y 120 km de profundidad", dp.rhipo, 130, 0.05);
cerca("Repi (Rjb) a 50 km", dp.rjb, 50, 0.05);

// ------------------------------------------------------------ Slab2 y trasarco
console.log("\nSlab2 y regla de trasarco");
var zt = GE.profundidadSlab(SLAB, -77.8129, -0.9938), zq = GE.profundidadSlab(SLAB, -78.5, -0.2);
cierto("Bajo Tena la placa está a más de 120 km (" + zt.toFixed(0) + " km)", zt > 120);
cierto("Bajo Quito la placa está a menos de 120 km (" + zq.toFixed(0) + " km)", zq < 120);
cierto("Tena es trasarco", GE.esTrasarco(SLAB, -77.8129, -0.9938) === true);
cierto("Quito, detrás del Guagua Pichincha, es trasarco", GE.esTrasarco(SLAB, -78.5, -0.2) === true);
cierto("Santo Domingo, al oeste del frente volcánico, es antearco", GE.esTrasarco(SLAB, -79.17, -0.25) === false);
cierto("Guaranda, al oeste de Chimborazo, es antearco", GE.esTrasarco(SLAB, -79.0, -1.6) === false);
cierto("Riobamba, al este de Chimborazo, es trasarco", GE.esTrasarco(SLAB, -78.65, -1.67) === true);
cierto("Cuenca, sin arco volcánico al sur de 2.5° S, se toma como antearco", GE.esTrasarco(SLAB, -79.0, -2.9) === false);
cierto("Manta es antearco", GE.esTrasarco(SLAB, -80.73, -0.95) === false);

var ri = GE.rupturaInterfase({ lon: -80.1, lat: 0.2, mw: 7.8, ztop: 5, zbot: 45, grilla: SLAB });
cierto("Interfase Mw 7.8: ruptura entre 5 y 45 km de profundidad", !ri.error && ri.ztor >= 4.5 && ri.zbase <= 45.5);
var dm = GE.distancias(ri, -80.1, 0.2);
cierto("Interfase: Rjb = 0 sobre el centro de la ruptura", dm.rjb < 1);
var rb = GE.rupturaInterfase({ lon: -80.1, lat: 0.0, mw: 7.8, ztop: 13, zbot: 33, grilla: SLAB });
cierto("Interfase en franja 13–33 km: toda la malla queda dentro de la franja", rb.malla.every(function (m) { return m[2] >= 13 - 1e-9 && m[2] <= 33 + 1e-9; }));

// ------------------------------------------------------------ comportamiento físico de los modelos
console.log("\nComportamiento de los modelos");
["cortical", "interfase", "intraplaca"].forEach(function (tipo) {
  GM.MODELOS[tipo].forEach(function (m) {
    var base = { mag: tipo === "cortical" ? 6.5 : 7.5, rake: 90, dip: 45, ztor: tipo === "intraplaca" ? 80 : 5, hipo: tipo === "intraplaca" ? 90 : 15,
      vs30: 400, vs30medido: false, trasarco: false };
    function pga(dist, mag) {
      var c = Object.assign({}, base, { rjb: dist, rrup: Math.hypot(dist, base.ztor), rx: dist, rhipo: Math.hypot(dist, base.hipo) });
      if (mag) c.mag = mag;
      return Math.exp(m.f(c, "pga").ln);
    }
    cierto(m.corto + " (" + tipo + "): la PGA baja con la distancia", pga(10) > pga(50) && pga(50) > pga(150));
    // A 100 km; cerca de la fuente los modelos de subducción saturan (Montalva 2017
    // incluso baja un poco sobre Mw 7.5), como en las ecuaciones publicadas.
    cierto(m.corto + " (" + tipo + "): la PGA sube con la magnitud", pga(100, base.mag + 0.5) > pga(100));
  });
});

// ------------------------------------------------------------ Pedernales 2016 (tabla de la metodología)
// Comprueba que los valores publicados en la pestaña de metodología siguen
// saliendo del código, y que caen donde dice el texto respecto de lo registrado.
console.log("\nPedernales 2016, valores de la metodología");
var rp = GE.rupturaInterfase({ lon: -80.2, lat: -0.1, mw: 7.8, ztop: 5, zbot: 45, grilla: SLAB });
function pgaPed(lon, lat) {
  var d = GE.distancias(rp, lon, lat), ta = GE.esTrasarco(SLAB, lon, lat);
  var c = ES.evaluar("interfase", { mag: 7.8, rake: 90, dip: rp.buz, ztor: rp.ztor, hipo: rp.hipo.z, rjb: d.rjb, rrup: d.rrup, rx: d.rx, rhipo: d.rhipo, vs30: 400, vs30medido: false, trasarco: ta }, "pga", {});
  return { r: ES.resumen(c), d: d };
}
var q = pgaPed(-78.5, -0.2), mt = pgaPed(-80.73, -0.94), pv = pgaPed(-80.45, -1.05), pd = pgaPed(-80.053, 0.068);
cerca("Quito: mediana (g)", q.r.p50, 0.05, 0.005);
cierto("Quito: el rango registrado 0.017–0.081 g se superpone con el de 68 %", q.r.p16 < 0.081 && q.r.p84 > 0.017);
cerca("Manta: mediana (g)", mt.r.p50, 0.27, 0.005);
cierto("Manta: 0.3 g dentro del rango de 68 %", mt.r.p16 < 0.3 && mt.r.p84 > 0.3);
cerca("Portoviejo: mediana (g)", pv.r.p50, 0.24, 0.005);
cierto("Portoviejo: 0.3 g dentro del rango de 68 %", pv.r.p16 < 0.3 && pv.r.p84 > 0.3);
cerca("Pedernales: mediana (g)", pd.r.p50, 0.37, 0.005);
cierto("Pedernales: 1.41 g queda por encima del percentil 84", pd.r.p84 < 1.41);

console.log("\n" + (n - fallas) + " de " + n + " pruebas correctas.");
process.exit(fallas ? 1 : 0);
