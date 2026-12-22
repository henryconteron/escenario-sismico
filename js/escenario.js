/*
 * Escenario: evalúa los modelos de atenuación de un tipo de fuente en un sitio,
 * los combina como árbol lógico (mezcla de lognormales con pesos) y convierte
 * a intensidad de Mercalli modificada (Worden et al., 2012).
 */
(function (root, fabrica) {
  if (typeof module !== "undefined" && module.exports) module.exports = fabrica(require("./gmpe.js"));
  else root.ESC = fabrica(root.GMPE);
})(this, function (GMPE) {
  "use strict";

  // ------------------------------------------------------------ normal
  // erfc con error relativo < 1.2e-7 (aproximación de Chebyshev, Press et al.,
  // Numerical Recipes, función erfcc).
  function erfc(x) {
    var z = Math.abs(x), t = 1 / (1 + 0.5 * z);
    var r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
      t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
      t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  }
  function Phi(z) { return 0.5 * erfc(-z / Math.SQRT2); }

  // ------------------------------------------------------------ evaluación
  // ctx: magnitud, geometría y sitio (ver gmpe.js). pesos: { id: peso }.
  function evaluar(tipo, ctx, imt, pesos) {
    var lista = GMPE.MODELOS[tipo], comps = [];
    lista.forEach(function (m) {
      var w = pesos && pesos[m.id] !== undefined ? +pesos[m.id] : 1;
      if (!(w > 0)) return;
      var r = m.f(ctx, imt);
      if (!r || !isFinite(r.ln)) return;
      comps.push({ id: m.id, corto: m.corto, nombre: m.nombre, w: w, mu: r.ln, sigma: r.sigma, tau: r.tau, phi: r.phi });
    });
    var sw = comps.reduce(function (s, c) { return s + c.w; }, 0);
    comps.forEach(function (c) { c.w /= sw; });
    return comps;
  }

  // P(Y > y) para la mezcla.
  function excedencia(comps, y) {
    var ly = Math.log(y), p = 0;
    comps.forEach(function (c) { p += c.w * (1 - Phi((ly - c.mu) / c.sigma)); });
    return p;
  }

  // Percentil q (0–1) de la mezcla, por bisección en ln.
  function percentil(comps, q) {
    if (!comps.length) return NaN;
    var lo = Infinity, hi = -Infinity;
    comps.forEach(function (c) { lo = Math.min(lo, c.mu - 6 * c.sigma); hi = Math.max(hi, c.mu + 6 * c.sigma); });
    for (var k = 0; k < 80; k++) {
      var m = (lo + hi) / 2, F = 0;
      comps.forEach(function (c) { F += c.w * Phi((m - c.mu) / c.sigma); });
      if (F < q) lo = m; else hi = m;
    }
    return Math.exp((lo + hi) / 2);
  }

  function resumen(comps) {
    if (!comps.length) return null;
    return {
      p16: percentil(comps, 0.15865525),
      p50: percentil(comps, 0.5),
      p84: percentil(comps, 0.84134475),
      media: Math.exp(comps.reduce(function (s, c) { return s + c.w * c.mu; }, 0))
    };
  }

  // ------------------------------------------------------------ Worden 2012
  // Ecuaciones 3 y 4 de Worden et al. (2012), coeficientes de la tabla 1
  // (transcritos de la implementación de USGS ShakeLib, wgrw12).
  var W12 = {
    pga: { c1: 1.78, c2: 1.55, c3: -1.60, c4: 3.70, t1: 1.57, sMMI: 0.66, bajo: { c1: 1.71, c2: 2.08, t1: 0.14 } },
    pgv: { c1: 3.78, c2: 1.47, c3: 2.89, c4: 3.16, t1: 0.53, sMMI: 0.63, bajo: { c1: 4.62, c2: 2.17, t1: -1.21 } }
  };
  // pga en g, pgv en cm/s.
  function mmi(imt, valor) {
    var C = W12[imt], x = imt === "pga" ? valor * 100 * GMPE.G : valor; // g → cm/s²
    if (!(x > 0)) return 1;
    var lx = Math.log10(x), m;
    if (lx < C.bajo.t1) m = C.bajo.c1 + C.bajo.c2 * lx;
    else if (lx < C.t1) m = C.c1 + C.c2 * lx;
    else m = C.c3 + C.c4 * lx;
    return Math.max(1, Math.min(10, m));
  }

  var ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  var DESCRIPCION = ["No sentido", "Débil", "Débil", "Leve", "Moderado", "Fuerte", "Muy fuerte", "Severo", "Violento", "Extremo"];
  function romano(m) { var i = Math.max(1, Math.min(10, Math.round(m))); return ROMANOS[i - 1]; }
  function descripcion(m) { var i = Math.max(1, Math.min(10, Math.round(m))); return DESCRIPCION[i - 1]; }

  // ------------------------------------------------------------ rangos de validez
  // Datos publicados, límites de aplicación y umbrales orientativos.
  // Ver la matriz en Metodología. Profundidades en km, Vs30 en m/s.
  var RANGOS = {
    ASB14: { M: [4, 8], R: [0, 200], d: "rjb", Vs: [150, 1200] },
    CY14: { M: [3.5, 8.5], Mnr: 8.0, R: [0, 300], d: "rrup", Vs: [180, 1500], ztor: 20 },
    Z06c: { M: [5, 8.3], R: [0, 300], d: "rrup" },
    BCH: { M: [6, 8.4], R: [0, 300], d: "rrup", Vs: [150, 1000] },
    M17: { M: [5, 8.8], R: [0, 300], d: "rrup", Vs: [150, 1000] },
    Z06i: { M: [5, 8.3], R: [0, 300], d: "rrup" },
    BCHs: { tope: 120, profundidad: 120, M: [5, 7.9], R: [0, 300], d: "rhipo", Vs: [150, 1000] },
    M17s: { tope: 120, profundidad: 180, M: [5, 8.8], R: [0, 300], d: "rhipo", Vs: [150, 1000] },
    Z06s: { tope: 125, profundidad: 125, M: [5, 8.3], R: [0, 300], d: "rrup" }
  };

  function fueraDeRango(id, ctx) {
    var r = RANGOS[id], f = [];
    if (!r) return f;
    var mmax = r.M[1];
    if (r.Mnr && !(Math.abs(ctx.rake) <= 30 || Math.abs(ctx.rake) >= 150)) mmax = r.Mnr;
    if (ctx.mag < r.M[0] || ctx.mag > mmax) f.push("Mw fuera de " + r.M[0] + "–" + mmax);
    var d = ctx[r.d];
    if (id === "BCH" && ctx.mag > 8) f.push("escalamiento apoyado en simulaciones sobre Mw 8");
    if (d < 0 || d > r.R[1]) f.push("distancia " + r.d + " fuera de 0–" + r.R[1] + " km");
    if (ctx.hipo > r.tope)
      f.push("h = " + ctx.hipo + " km, término de profundidad limitado a " + r.tope + " km, distancia sin recortar");
    if (ctx.hipo > r.profundidad)
      f.push("extrapolación en profundidad sobre " + r.profundidad + " km");
    if (r.ztor !== undefined && ctx.ztor > r.ztor) f.push("Ztor > " + r.ztor + " km");
    if (r.Vs && (ctx.vs30 < r.Vs[0] || ctx.vs30 > r.Vs[1])) f.push("Vs30 fuera de " + r.Vs[0] + "–" + r.Vs[1] + " m/s");
    if (f.length && (id === "M17" || id === "M17s" || id.startsWith("Z06") || id === "ASB14"))
      f.push("consultar los límites orientativos en Metodología");
    return f;
  }

  function componente(id) {
    return id === "CY14" ? "RotD50" : "Media geométrica horizontal";
  }

  return {
    componente: componente,
    Phi: Phi, evaluar: evaluar, excedencia: excedencia, percentil: percentil, resumen: resumen,
    mmi: mmi, W12: W12, romano: romano, descripcion: descripcion, RANGOS: RANGOS, fueraDeRango: fueraDeRango
  };
});
