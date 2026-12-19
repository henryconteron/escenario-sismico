/* Modelos de movimiento del suelo (GMPE) para el escenario de sacudida.
 *
 * Cada modelo recibe un objeto "ctx" con la magnitud, la geometría de la
 * ruptura, las distancias y el sitio, y una medida de intensidad (imt):
 * "pga", "pgv" o un período espectral en segundos (número).
 * Devuelve { ln: media del logaritmo natural (g, o cm/s para PGV),
 *            sigma, tau, phi } o null si el modelo no da esa medida.
 *
 * Implementación propia en JavaScript de las ecuaciones publicadas. Se
 * comprueba contra las tablas de verificación de OpenQuake (tests/).
 */
(function (raiz) {
  "use strict";
  var COEF = (typeof module !== "undefined") ? require("./coeficientes.js") : raiz.COEF_GMPE;
  var G = 9.80665; // m/s², la misma constante que usa OpenQuake (scipy)

  // ---------------------------------------------------------------------
  // Coeficientes para una medida: fila exacta o interpolación lineal en
  // ln(T) entre los dos períodos vecinos (como CoeffsTable de OpenQuake).
  // Por debajo del primer período tabulado (si es <= 0.05 s) se interpola
  // entre la PGA (anclada en T = 0.01 s) y ese primer período.
  // ---------------------------------------------------------------------
  function fila(tabla, imt) {
    if (imt === "pga" || imt === "pgv") return tabla[imt] || null;
    var T = +imt, sa = tabla.sa, i;
    for (i = 0; i < sa.length; i++) if (Math.abs(sa[i][0] - T) < 1e-9) return sa[i][1];
    var abajo = null, arriba = null;
    for (i = 0; i < sa.length; i++) {
      if (sa[i][0] < T) abajo = sa[i];
      else if (sa[i][0] > T && !arriba) arriba = sa[i];
    }
    if (!abajo && arriba && tabla.pga && T >= 0.01 && arriba[0] <= 0.05) abajo = [0.01, tabla.pga];
    if (!abajo || !arriba) return null;
    var r = (Math.log(T) - Math.log(abajo[0])) / (Math.log(arriba[0]) - Math.log(abajo[0]));
    var o = {};
    for (var k in abajo[1]) o[k] = abajo[1][k] + (arriba[1][k] - abajo[1][k]) * r;
    return o;
  }

  function clip(x, a, b) { return Math.min(Math.max(x, a), b); }
  function cosh(x) { return (Math.exp(x) + Math.exp(-x)) / 2; }
  function tanh(x) { var a = Math.exp(2 * x); return isFinite(a) ? (a - 1) / (a + 1) : 1; }
  function log1pexp(x) { return x > 30 ? x : Math.log(1 + Math.exp(x)); }
  var rad = Math.PI / 180;

  // =====================================================================
  // Akkar, Sandikkaya y Bommer (2014), versión con distancia Joyner-Boore.
  // Bull. Earthquake Eng. 12(1): 359-387. doi:10.1007/s10518-013-9461-4
  // =====================================================================
  function asb14Ref(C, ctx) {
    var M = ctx.mag, c1 = 6.75;
    var fn = (ctx.rake > -135 && ctx.rake < -45) ? 1 : 0;
    var fr = (ctx.rake > 45 && ctx.rake < 135) ? 1 : 0;
    return C.a1 + (M <= c1 ? C.a2 : C.a7) * (M - c1) + C.a3 * Math.pow(8.5 - M, 2) +
      (C.a4 + C.a5 * (M - c1)) * Math.log(Math.sqrt(ctx.rjb * ctx.rjb + C.a6 * C.a6)) +
      C.a8 * fn + C.a9 * fr;
  }
  function asb14Sitio(C, vs30, pgaRef) {
    var Vref = 750, Vcon = 1000;
    if (vs30 < Vref) {
      var r = vs30 / Vref;
      return C.b1 * Math.log(r) + C.b2 * Math.log((pgaRef + C.c * Math.pow(r, C.n)) / ((pgaRef + C.c) * Math.pow(r, C.n)));
    }
    if (vs30 <= Vcon) return C.b1 * Math.log(vs30 / Vref);
    return C.b1 * Math.log(Vcon / Vref);
  }
  function ASB14(ctx, imt) {
    var C = fila(COEF.ASB14, imt);
    if (!C) return null;
    var pgaRef = Math.exp(asb14Ref(COEF.ASB14.pga, ctx));
    return {
      ln: asb14Ref(C, ctx) + asb14Sitio(C, ctx.vs30, pgaRef),
      sigma: Math.sqrt(C.sigma * C.sigma + C.tau * C.tau), tau: C.tau, phi: C.sigma
    };
  }

  // =====================================================================
  // Chiou y Youngs (2014), modelo global (California y otras regiones).
  // Earthquake Spectra 30(3): 1117-1153. doi:10.1193/072813EQS219M
  // Sin directividad (ΔDPP = 0) y con profundidad de cuenca centrada
  // (Z1.0 igual a la media para el Vs30), como hace OpenQuake por defecto.
  // =====================================================================
  var CY = { c2: 1.06, c4: -2.1, c4a: -0.5, crb: 50, c11: 0, vref: 1130 };
  function cy14ZtorMedia(M, rake) {
    if (rake >= 30 && rake <= 150) return Math.pow(Math.max(2.704 - 1.226 * Math.max(M - 5.849, 0), 0), 2);
    return Math.pow(Math.max(2.673 - 1.136 * Math.max(M - 4.970, 0), 0), 2);
  }
  function cy14LnYref(C, ctx) {
    var M = ctx.mag, rake = ctx.rake, dip = ctx.dip * rad;
    var fm = CY.c2 * (M - 6) + ((CY.c2 - C.c3) / C.cn) * log1pexp(C.cn * (C.cm - M));
    var ch = cosh(2 * Math.max(M - 4.5, 0));
    var fsrc = 0;
    if (rake >= 30 && rake <= 150) fsrc += C.c1a + C.c1c / ch;
    if (rake >= -120 && rake <= -60) fsrc += C.c1b + C.c1d / ch;
    fsrc += (C.c7 + C.c7b / ch) * (ctx.ztor - cy14ZtorMedia(M, rake));
    fsrc += (CY.c11 + C.c11b / ch) * Math.pow(Math.cos(dip), 2);
    var fgeo = CY.c4 * Math.log(ctx.rrup + C.c5 * cosh(C.c6 * Math.max(M - C.chm, 0)));
    var fff = (CY.c4a - CY.c4) * Math.log(Math.sqrt(ctx.rrup * ctx.rrup + CY.crb * CY.crb)) +
      (C.cg1 + C.cg2 / cosh(Math.max(M - C.cg3, 0))) * ctx.rrup;
    var fhw = 0;
    if (ctx.rx >= 0) {
      var fd = 1 - Math.sqrt(ctx.rjb * ctx.rjb + ctx.ztor * ctx.ztor) / (ctx.rrup + 1);
      fd *= C.c9a + (1 - C.c9a) * tanh(ctx.rx / C.c9b);
      fhw = C.c9 * Math.cos(dip) * fd;
    }
    return C.c1 + fm + fsrc + fgeo + fff + fhw;
  }
  function cy14Base(C, ctx) {
    var lnYref = cy14LnYref(C, ctx), yref = Math.exp(lnYref);
    var flin = C.phi1 * Math.min(Math.log(ctx.vs30 / CY.vref), 0);
    var vs = Math.min(ctx.vs30, CY.vref);
    var esc = C.phi2 * (Math.exp(C.phi3 * (vs - 360)) - Math.exp(C.phi3 * (CY.vref - 360)));
    var fnl = Math.log((yref + C.phi4) / C.phi4) * esc;
    var nl0 = esc * (yref / (yref + C.phi4));
    var dM = clip(ctx.mag - 5, 0, 1.5);
    var tau = C.tau1 + (C.tau2 - C.tau1) / 1.5 * dM;
    var phi = (C.sig1 + (C.sig2 - C.sig1) * dM / 1.5) *
      Math.sqrt((ctx.vs30medido ? 0.7 : C.sig3) + Math.pow(1 + nl0, 2));
    // Término de cuenca: solo si se da Z1.0 (m). Sin dato, ΔZ1 = 0 y vale 0.
    var fb = 0;
    if (ctx.z1 > 0) {
      var z1m = Math.exp(-7.15 / 4 * Math.log((Math.pow(ctx.vs30, 4) + Math.pow(570.94, 4)) /
        (Math.pow(1360, 4) + Math.pow(570.94, 4))));
      fb = C.phi5 * (1 - Math.exp(-(ctx.z1 - z1m) / 300));
    }
    return {
      ln: lnYref + flin + fnl + fb,
      sigma: Math.sqrt(Math.pow(1 + nl0, 2) * tau * tau + phi * phi),
      tau: Math.abs((1 + nl0) * tau), phi: phi
    };
  }
  function CY14(ctx, imt) {
    var C = fila(COEF.CY14, imt);
    if (!C) return null;
    var r = cy14Base(C, ctx);
    // Pág. 1144: para T <= 0.3 s, la ordenada espectral no baja de la PGA.
    if (typeof imt === "number" && imt <= 0.3) {
      var p = cy14Base(COEF.CY14.pga, ctx);
      if (r.ln < p.ln) r.ln = p.ln;
    }
    return r;
  }

  // =====================================================================
  // Zhao et al. (2006): cortical, interfase e intraplaca.
  // Bull. Seismol. Soc. Am. 96(3): 898-913. doi:10.1785/0120050122
  // Clase de sitio a partir de Vs30 (tabla 2 del artículo).
  // =====================================================================
  function z06Base(C, ctx, r) {
    var h = clip(ctx.hipo, 0, 125);
    var sitio = ctx.vs30 > 1100 ? C.CH : ctx.vs30 > 600 ? C.C1 : ctx.vs30 > 300 ? C.C2 : ctx.vs30 > 200 ? C.C3 : C.C4;
    return C.a * ctx.mag + C.b * r - Math.log(r + C.c * Math.exp(C.d * ctx.mag)) +
      (h >= 15 ? C.e * (h - 15) : 0) + sitio;
  }
  var LN_CM_A_G = Math.log(0.01 / G);
  function Z06(tipo) {
    return function (ctx, imt) {
      if (imt === "pgv") return null;
      var C = fila(COEF.Z06_ASC, imt);
      if (!C) return null;
      var ln, tau;
      if (tipo === "cortical") {
        var fr = (ctx.rake > 45 && ctx.rake < 135) ? C.FR : 0;
        ln = z06Base(C, ctx, ctx.rrup) + fr + C.QC * Math.pow(ctx.mag - 6.3, 2) + C.WC;
        tau = C.tauC;
      } else if (tipo === "interfase") {
        var I = fila(COEF.Z06_INTER, imt);
        ln = z06Base(C, ctx, ctx.rrup) + I.QI * Math.pow(ctx.mag - 6.3, 2) + I.WI + I.SI;
        tau = I.tauI;
      } else {
        var S = fila(COEF.Z06_SLAB, imt), d = ctx.rrup === 0 ? 0.1 : ctx.rrup;
        ln = z06Base(C, ctx, d) + S.PS * (ctx.mag - 6.5) + S.QS * Math.pow(ctx.mag - 6.5, 2) + S.WS + S.SS +
          S.SSL * Math.log(d);
        tau = S.tauS;
      }
      return { ln: ln + LN_CM_A_G, sigma: Math.sqrt(C.sigma * C.sigma + tau * tau), tau: tau, phi: C.sigma };
    };
  }

  // =====================================================================
  // Abrahamson, Gregor y Addo (2016), "BC Hydro", interfase e intraplaca,
  // con el ajuste central de ΔC1. Earthquake Spectra 32(1): 23-44.
  // doi:10.1193/051712EQS188MR
  // Montalva, Bastías y Rodríguez-Marek (2017): misma forma recalibrada
  // con datos de Chile. Bull. Seismol. Soc. Am. 107(2): 901-911.
  // doi:10.1785/0120160221
  // =====================================================================
  var BC = { n: 1.18, c: 1.88, theta3: 0.1, theta4: 0.9, theta5: 0, theta9: 0.4, c4: 10 };
  function bchMag(C, M, dc1, montalva) {
    var C1 = montalva ? 7.2 : 7.8;
    var t4 = montalva ? C.theta4 : BC.theta4, t5 = montalva ? C.theta5 : BC.theta5;
    var t13 = montalva ? 0 : C.theta13;
    var dm = C1 + dc1;
    return C.theta1 + t4 * dc1 + (M > dm ? t5 : t4) * (M - dm) + t13 * Math.pow(10 - M, 2);
  }
  function bchDist(C, ctx, slab, montalva) {
    var C1 = montalva ? 7.2 : 7.8, t3 = montalva ? C.theta3 : BC.theta3;
    var R = slab ? ctx.rhipo : ctx.rrup;
    var t14 = slab ? C.theta14 : 0, t10 = slab ? C.theta10 : 0;
    return (C.theta2 + t14 + t3 * (ctx.mag - C1)) * Math.log(R + BC.c4 * Math.exp((ctx.mag - 6) * BC.theta9)) +
      C.theta6 * R + t10;
  }
  function bchProf(C, ctx, slab) { return slab ? C.theta11 * (Math.min(ctx.hipo, 120) - 60) : 0; }
  function bchArco(C, ctx, slab) {
    if (!ctx.trasarco) return 0;
    return slab ? C.theta7 + C.theta8 * Math.log(Math.max(ctx.rhipo, 85) / 40)
      : C.theta15 + C.theta16 * Math.log(Math.max(ctx.rrup, 100) / 40);
  }
  function bchSinSitio(C, ctx, dc1, slab, montalva) {
    return bchMag(C, ctx.mag, dc1, montalva) + bchDist(C, ctx, slab, montalva) + bchProf(C, ctx, slab) + bchArco(C, ctx, slab);
  }
  function BCH(tipo, montalva) {
    var slab = tipo === "intraplaca";
    var T = montalva ? (slab ? COEF.M17_SLAB : COEF.M17_INTER) : COEF.BCH;
    var TD = montalva ? COEF.M17_DC1 : COEF.BCH_DC1;
    function dc1De(imt) { return slab ? -0.3 : fila(TD, imt).dc1; }
    return function (ctx, imt) {
      if (imt === "pgv") return null;
      var C = fila(T, imt);
      if (!C) return null;
      var Cp = T.pga;
      var pga1000 = Math.exp(bchSinSitio(Cp, ctx, dc1De("pga"), slab, montalva) +
        (Cp.theta12 + Cp.b * BC.n) * Math.log(1000 / Cp.vlin));
      var arg = Math.min(ctx.vs30, 1000) / C.vlin;
      var sitio = C.theta12 * Math.log(arg);
      if (ctx.vs30 >= C.vlin) sitio += C.b * BC.n * Math.log(arg);
      else sitio += -C.b * Math.log(pga1000 + BC.c) + C.b * Math.log(pga1000 + BC.c * Math.pow(arg, BC.n));
      return { ln: bchSinSitio(C, ctx, dc1De(imt), slab, montalva) + sitio, sigma: C.sigma, tau: C.tau, phi: C.phi };
    };
  }

  // ---------------------------------------------------------------------
  // Catálogo de modelos por tipo de fuente. Pesos iguales por defecto; el
  // árbol lógico de Beauval et al. (2018) usa estos mismos modelos.
  // ---------------------------------------------------------------------
  var MODELOS = {
    cortical: [
      { id: "ASB14", nombre: "Akkar, Sandikkaya y Bommer (2014)", corto: "ASB14", f: ASB14, dist: "Rjb" },
      { id: "CY14", nombre: "Chiou y Youngs (2014)", corto: "CY14", f: CY14, dist: "Rrup, Rjb, Rx" },
      { id: "Z06c", nombre: "Zhao et al. (2006), cortical", corto: "Z06", f: Z06("cortical"), dist: "Rrup" }
    ],
    interfase: [
      { id: "BCH", nombre: "Abrahamson et al. (2016), BC Hydro", corto: "BCH16", f: BCH("interfase", false), dist: "Rrup" },
      { id: "M17", nombre: "Montalva et al. (2017)", corto: "M17", f: BCH("interfase", true), dist: "Rrup" },
      { id: "Z06i", nombre: "Zhao et al. (2006), interfase", corto: "Z06", f: Z06("interfase"), dist: "Rrup" }
    ],
    intraplaca: [
      { id: "BCHs", nombre: "Abrahamson et al. (2016), BC Hydro", corto: "BCH16", f: BCH("intraplaca", false), dist: "Rhipo" },
      { id: "M17s", nombre: "Montalva et al. (2017)", corto: "M17", f: BCH("intraplaca", true), dist: "Rhipo" },
      { id: "Z06s", nombre: "Zhao et al. (2006), intraplaca", corto: "Z06", f: Z06("intraplaca"), dist: "Rrup" }
    ]
  };

  var API = { fila: fila, MODELOS: MODELOS, ASB14: ASB14, CY14: CY14, Z06: Z06, BCH: BCH, G: G };
  if (typeof module !== "undefined") module.exports = API;
  else raiz.GMPE = API;
})(this);
