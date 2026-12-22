/*
 * Geometría de la ruptura y distancias fuente-sitio.
 *
 * Coordenadas: proyección equirectangular local (km) centrada en la ruptura.
 * Para distancias de hasta unos 300 km el error es menor que el 1 %.
 *
 * Tamaño de la ruptura: Thingbaijam, Mai y Goda (2017), log10(X) = a + b·Mw,
 * las mismas relaciones de la calculadora paleosísmica.
 */
(function (root, fabrica) {
  if (typeof module !== "undefined" && module.exports) module.exports = fabrica();
  else root.GEOM = fabrica();
})(this, function () {
  "use strict";

  var KM_GRADO = 6371.0 * Math.PI / 180; // 111.195 km
  var RAD = Math.PI / 180;

  // Thingbaijam et al. (2017), tablas 1 y 2 (regresión ortogonal general).
  var TMG17 = {
    R:  { RLD: [-2.693, 0.614], RW: [-1.669, 0.435], RA: [-4.362, 1.049] },
    N:  { RLD: [-1.722, 0.485], RW: [-0.829, 0.323], RA: [-2.551, 0.808] },
    SS: { RLD: [-2.943, 0.681], RW: [-0.543, 0.261], RA: [-3.486, 0.942] },
    SZ: { RLD: [-2.412, 0.583], RW: [-0.880, 0.366], RA: [-3.292, 0.949] }
  };

  // Thingbaijam et al. (2017), tabla 1. Intervalos de la muestra.
  var MUESTRAS = { R: [5.59, 7.69], N: [5.86, 8.39], SS: [5.38, 8.70], SZ: [6.68, 9.19] };
  function avisoEscala(mw, mec) {
    var m = MUESTRAS[mec];
    return m && (mw < m[0] || mw > m[1]) ?
      "Escalamiento de ruptura extrapolado. Mw fuera de " + m[0] + "–" + m[1] + " para este mecanismo." : "";
  }

  function areaVectores(u, v) {
    return Math.hypot(u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]);
  }

  function tamano(mw, mec) {
    var c = TMG17[mec] || TMG17.R;
    return {
      L: Math.pow(10, c.RLD[0] + c.RLD[1] * mw),
      W: Math.pow(10, c.RW[0] + c.RW[1] * mw),
      A: Math.pow(10, c.RA[0] + c.RA[1] * mw)
    };
  }

  // ---------------------------------------------------------------- proyección
  function proyeccion(lon0, lat0) {
    var k = Math.cos(lat0 * RAD) * KM_GRADO;
    return {
      lon0: lon0, lat0: lat0,
      xy: function (lon, lat) { return [(lon - lon0) * k, (lat - lat0) * KM_GRADO]; },
      ll: function (x, y) { return [lon0 + x / k, lat0 + y / KM_GRADO]; }
    };
  }

  // ---------------------------------------------------------- álgebra mínima
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norma(a) { return Math.sqrt(dot(a, a)); }

  // Distancia de un punto a un segmento (3D; usar z=0 para 2D).
  function distSegmento(p, a, b) {
    var ab = sub(b, a), ap = sub(p, a), l2 = dot(ab, ab);
    var t = l2 > 0 ? Math.max(0, Math.min(1, dot(ap, ab) / l2)) : 0;
    return norma(sub(p, add(a, mul(ab, t))));
  }

  // Distancia de un punto a un paralelogramo {o, u, v}: X = o + s·u + t·v, s,t ∈ [0,1].
  function distParalelogramo(p, o, u, v) {
    var uu = dot(u, u), vv = dot(v, v), uv = dot(u, v);
    var w = sub(p, o), wu = dot(w, u), wv = dot(w, v);
    var det = uu * vv - uv * uv;
    if (det > 1e-9 * (uu * vv + 1e-12)) {
      var s = (wu * vv - wv * uv) / det, t = (wv * uu - wu * uv) / det;
      if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return norma(sub(w, add(mul(u, s), mul(v, t))));
    }
    var a = o, b = add(o, u), c = add(b, v), d = add(o, v);
    return Math.min(distSegmento(p, a, b), distSegmento(p, b, c), distSegmento(p, c, d), distSegmento(p, d, a));
  }

  // --------------------------------------------------------- utilidades traza
  var BRUJULA = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

  // Valor central de propiedades GEM del tipo "(52.0,45,60)".
  function numeroGem(txt) {
    if (txt === undefined || txt === null) return null;
    var m = String(txt).match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  }

  // Mecanismo a partir del slip_type de GEM.
  function mecanismoGem(slip) {
    var s = String(slip || "").toLowerCase();
    if (s.indexOf("subduction") >= 0) return "R";
    var primero = s.split("-")[0];
    if (primero.indexOf("reverse") >= 0 || primero.indexOf("thrust") >= 0) return "R";
    if (primero.indexOf("normal") >= 0) return "N";
    if (primero) return "SS";
    return "R";
  }
  var RAKE = { R: 90, N: -90, SS: 0 };
  var BUZ_DEFECTO = { R: 40, N: 50, SS: 90 };

  function largoPolilinea(pts) {
    var L = 0, acum = [0];
    for (var i = 1; i < pts.length; i++) {
      L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      acum.push(L);
    }
    return { L: L, acum: acum };
  }

  // Tramo de una polilínea (xy) entre las distancias d0 y d1 medidas sobre ella.
  function tramo(pts, acum, d0, d1) {
    function punto(d) {
      for (var i = 1; i < pts.length; i++) {
        if (d <= acum[i] || i === pts.length - 1) {
          var seg = acum[i] - acum[i - 1], f = seg > 0 ? (d - acum[i - 1]) / seg : 0;
          f = Math.max(0, Math.min(1, f));
          return [pts[i - 1][0] + f * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1])];
        }
      }
      return pts[pts.length - 1].slice();
    }
    var out = [punto(d0)];
    for (var i = 0; i < pts.length; i++) if (acum[i] > d0 && acum[i] < d1) out.push(pts[i].slice());
    out.push(punto(d1));
    return out;
  }

  // Azimut (grados desde el norte, sentido horario) de a hacia b en xy.
  function azimut(a, b) {
    var az = Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD;
    return (az + 360) % 360;
  }

  // ============================================================ cortical
  /*
   * op: { traza: [[lon,lat],...], mw, mec: 'R'|'N'|'SS', buz (°),
   *       buzaDerecha: bool (buza a la derecha del sentido de la traza),
   *       ztop, zbot (km, capa sismogénica), centro: 0..1 (posición a lo largo) }
   */
  function rupturaCortical(op) {
    var avisos = [];
    var n = op.traza.length;
    var mlon = 0, mlat = 0;
    op.traza.forEach(function (p) { mlon += p[0]; mlat += p[1]; });
    var pr = proyeccion(mlon / n, mlat / n);
    var xy = op.traza.map(function (p) { return pr.xy(p[0], p[1]); });
    var lp = largoPolilinea(xy);

    var buz = Math.max(10, Math.min(90, op.buz));
    var sd = Math.sin(buz * RAD), cd = Math.cos(buz * RAD);
    var ztop = Math.max(0, op.ztop), zbot = Math.max(ztop + 1, op.zbot);
    var t = tamano(op.mw, op.mec);
    var escala = avisoEscala(op.mw, op.mec);
    if (escala) avisos.push(escala);
    var Wmax = (zbot - ztop) / sd;
    var W = t.W, L = t.L;
    if (W > Wmax) {
      W = Wmax;
      L = Math.max(L, t.A / W);
      avisos.push("El ancho de la ruptura se limitó al espesor sismogénico (" + Wmax.toFixed(1) + " km); se amplió la longitud solicitada antes de comprobar la cobertura.");
    }
    var Lpedido = L;
    if (L > lp.L) {
      L = lp.L;
      avisos.push("La ruptura de Mw " + op.mw.toFixed(1) + " (" + Lpedido.toFixed(0) + " km) es más larga que la traza mapeada (" + lp.L.toFixed(0) + " km); se usa la traza completa.");
    }
    if (L < Lpedido) avisos.push("El recorte reduce el área nominal un " +
      (100 * (1 - L * W / t.A)).toFixed(2) + " %. Se mantiene Mw para el cálculo de sacudida.");
    var c = (op.centro === undefined ? 0.5 : op.centro) * lp.L;
    var d0 = Math.max(0, Math.min(lp.L - L, c - L / 2));
    var sub_ = tramo(xy, lp.acum, d0, d0 + L);

    // Dirección de buzamiento única (perpendicular al rumbo medio del tramo).
    var rumbo = azimut(sub_[0], sub_[sub_.length - 1]);
    var azb = (rumbo + (op.buzaDerecha === false ? -90 : 90) + 360) % 360;
    var h = [Math.sin(azb * RAD), Math.cos(azb * RAD), 0];

    // Profundidad de la ruptura según Kaklamanos, Baise y Boore (2011):
    // hipocentro con la ec. 4 (de Scherbaum et al., 2004) y techo con la ec. 3,
    // Ztor = Zhip − 0.6·W·sen(δ); luego se acota a la capa sismogénica.
    var zhip = op.mec === "SS" ? 5.63 + 0.68 * op.mw : 11.24 - 0.2 * op.mw;
    var ztor = Math.max(ztop, zhip - 0.6 * W * sd);
    if (ztor + W * sd > zbot) ztor = Math.max(ztop, zbot - W * sd);
    var fHip = Math.max(0, Math.min(1, (zhip - ztor) / (W * sd)));
    var off = buz < 89.9 ? ztor / Math.tan(buz * RAD) : 0;
    var v = [h[0] * W * cd, h[1] * W * cd, W * sd];
    var quads = [];
    for (var i = 1; i < sub_.length; i++) {
      var o = [sub_[i - 1][0] + h[0] * off, sub_[i - 1][1] + h[1] * off, ztor];
      var b = [sub_[i][0] + h[0] * off, sub_[i][1] + h[1] * off, ztor];
      var u = sub(b, o);
      if (norma(u) < 1e-6) continue;
      quads.push({ o: o, u: u, v: v });
    }
    var areaEfectiva = quads.reduce(function (a, q) { return a + areaVectores(q.u, q.v); }, 0);
    if (!(areaEfectiva > 0) || !Number.isFinite(areaEfectiva))
      return {error: "No se obtuvo una superficie cortical válida."};
    // Hipocentro a mitad del largo y a la profundidad Zhip (acotada a la ruptura).
    var lp2 = largoPolilinea(sub_);
    var mid = tramo(sub_, lp2.acum, lp2.L / 2, lp2.L / 2)[0];
    var hip = [mid[0] + h[0] * (off + fHip * W * cd), mid[1] + h[1] * (off + fHip * W * cd), ztor + fHip * W * sd];

    // Contorno de la proyección en superficie (para el mapa).
    var arriba = sub_.map(function (p) { return [p[0] + h[0] * off, p[1] + h[1] * off]; });
    var abajo = arriba.map(function (p) { return [p[0] + v[0], p[1] + v[1]]; }).reverse();
    var contorno = arriba.concat(abajo).map(function (p) { return pr.ll(p[0], p[1]); });

    return {
      tipo: "cortical", pr: pr, quads: quads, h: h, buz: buz, rake: RAKE[op.mec] !== undefined ? RAKE[op.mec] : 90,
      L: L, W: W, area: L * W, areaObjetivo: t.A, areaEfectiva: areaEfectiva, ztor: ztor, zbase: ztor + W * sd, largoTraza: lp.L,
      hipo: { ll: pr.ll(hip[0], hip[1]), z: hip[2] },
      trazaRuptura: sub_.map(function (p) { return pr.ll(p[0], p[1]); }),
      contorno: buz < 89.9 ? contorno : null,
      rumbo: rumbo, azBuz: azb, avisos: avisos
    };
  }

  function distanciasCortical(r, lon, lat) {
    var p2 = r.pr.xy(lon, lat), p = [p2[0], p2[1], 0];
    var rrup = Infinity, rjb = Infinity;
    var mejorTop = Infinity, rx = 0;
    for (var i = 0; i < r.quads.length; i++) {
      var q = r.quads[i];
      rrup = Math.min(rrup, distParalelogramo(p, q.o, q.u, q.v));
      var o2 = [q.o[0], q.o[1], 0], u2 = [q.u[0], q.u[1], 0], v2 = [q.v[0], q.v[1], 0];
      rjb = Math.min(rjb, norma(v2) < 1e-6 ? distSegmento(p, o2, add(o2, u2)) : distParalelogramo(p, o2, u2, v2));
      // Rx: distancia perpendicular firmada al tramo del borde superior más cercano.
      var dtop = distSegmento(p, o2, add(o2, u2));
      if (dtop < mejorTop) {
        mejorTop = dtop;
        var un = norma(u2), nrm = [u2[1] / un, -u2[0] / un, 0];
        if (dot(nrm, r.h) < 0) nrm = mul(nrm, -1);
        rx = dot(sub(p, o2), nrm);
      }
    }
    var hip = r.pr.xy(r.hipo.ll[0], r.hipo.ll[1]);
    var rhipo = Math.sqrt(Math.pow(p[0] - hip[0], 2) + Math.pow(p[1] - hip[1], 2) + r.hipo.z * r.hipo.z);
    if (rjb < 1e-3) rjb = 0;
    return { rrup: rrup, rjb: rjb, rx: rx, rhipo: rhipo };
  }

  // ============================================================ Slab2
  // grilla: { lon0, lat0, dlon, dlat, nlon, nlat, prof[] } (km, positivo hacia abajo)
  function profundidadSlab(g, lon, lat) {
    var fi = (lon - g.lon0) / g.dlon, fj = (lat - g.lat0) / g.dlat;
    var i = Math.floor(fi), j = Math.floor(fj);
    if (i < 0 || j < 0 || i >= g.nlon - 1 || j >= g.nlat - 1) return null;
    var a = fi - i, b = fj - j;
    var v = [g.prof[j * g.nlon + i], g.prof[j * g.nlon + i + 1], g.prof[(j + 1) * g.nlon + i], g.prof[(j + 1) * g.nlon + i + 1]];
    var w = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b];
    var s = 0, sw = 0;
    for (var k = 0; k < 4; k++) if (v[k] !== null && v[k] !== undefined) { s += v[k] * w[k]; sw += w[k]; }
    if (sw < 0.5) return null;
    return s / sw;
  }

  /*
   * Interfase: op { lon, lat (centro), mw, ztop, zbot, grilla }
   * Superficie: la placa Slab2, dentro de la franja de profundidad [ztop, zbot].
   */
  // Triangula dos cortes consecutivos en orden de avance relativo.
  // Admite diferente número de nodos sin prolongar el borde de un corte corto.
  function areaFranja(a, b) {
    var i = 0, j = 0, total = 0;
    while (i + 1 < a.length || j + 1 < b.length) {
      var u = a[i], v = b[j];
      var avanzarA = j + 1 === b.length ||
        (i + 1 < a.length && (i + 1) * (b.length - 1) <= (j + 1) * (a.length - 1));
      var w = avanzarA ? a[++i] : b[++j];
      total += areaVectores(sub(v, u), sub(w, u)) / 2;
    }
    return total;
  }

  function rupturaInterfase(op) {
    var g = op.grilla, avisos = [];
    if (![op.mw, op.lon, op.lat, op.ztop, op.zbot].every(Number.isFinite) || op.ztop >= op.zbot)
      return { error: "Revisa el centro, la magnitud y los límites de la interfase." };
    var pr = proyeccion(op.lon, op.lat);
    function z(x, y) { var ll = pr.ll(x, y); return profundidadSlab(g, ll[0], ll[1]); }
    var z0 = z(0, 0);
    if (z0 === null) return { error: "No hay datos de la placa (Slab2) en ese punto. Elige un centro sobre la zona de subducción." };
    var ztop = op.ztop, zbot = op.zbot;
    if (z0 < ztop || z0 > zbot) {
      avisos.push("El centro está a " + z0.toFixed(0) + " km de profundidad sobre la placa, fuera de la franja sismogénica (" + ztop + "–" + zbot + " km); se ajustó la ruptura a la franja.");
    }
    // Dirección de buzamiento: gradiente de la profundidad.
    var e = 5, gx = 0, gy = 0, cnt = 0;
    var zx1 = z(e, 0), zx0 = z(-e, 0), zy1 = z(0, e), zy0 = z(0, -e);
    if (zx1 !== null && zx0 !== null) { gx = (zx1 - zx0) / (2 * e); cnt++; }
    if (zy1 !== null && zy0 !== null) { gy = (zy1 - zy0) / (2 * e); cnt++; }
    var gn = Math.hypot(gx, gy);
    var hd = gn > 1e-6 ? [gx / gn, gy / gn] : [1, 0];  // hacia donde se profundiza
    var hs = [hd[1], -hd[0]];                           // rumbo

    var t = tamano(op.mw, "SZ");
    var escala = avisoEscala(op.mw, "SZ");
    if (escala) avisos.push(escala);
    // Perfil a lo largo del buzamiento por el centro: longitud medida sobre la placa.
    var paso = 1, perfil = [];
    for (var nn = -400; nn <= 400; nn += paso) {
      var zz = z(hd[0] * nn, hd[1] * nn);
      perfil.push({ n: nn, z: zz });
    }
    var dentro = perfil.filter(function (q) { return q.z !== null && q.z >= ztop && q.z <= zbot; });
    if (!dentro.length) return { error: "La placa no pasa por la franja de " + ztop + "–" + zbot + " km bajo ese punto." };
    // Si el perfil central es discontinuo no se suman tramos desconectados.
    if (dentro[dentro.length - 1].n - dentro[0].n !== (dentro.length - 1) * paso)
      return {error: "Perfil central discontinuo en la franja de Slab2. Cambia el centro o la franja."};
    var nmin = dentro[0].n, nmax = dentro[dentro.length - 1].n;
    function largoSobrePlaca(a, b) {
      var s = 0, prev = null;
      for (var k = 0; k < perfil.length; k++) {
        var q = perfil[k];
        if (q.n < a || q.n > b || q.z === null) continue;
        if (prev) s += Math.hypot(q.n - prev.n, q.z - prev.z);
        prev = q;
      }
      return s;
    }
    var Wmax = largoSobrePlaca(nmin, nmax);
    if (!(Wmax > 0) || !Number.isFinite(Wmax))
      return { error: "La franja de profundidad contiene un solo punto del perfil. Amplía la franja o cambia el centro." };
    var W = t.W, L = t.L;
    if (W > Wmax) {
      W = Wmax; L = Math.max(L, t.A / W);
      avisos.push("El ancho se limitó a la franja sismogénica sobre la placa (" + Wmax.toFixed(0) + " km); se amplió la longitud solicitada antes de comprobar la cobertura.");
    }
    // Ventana [n1, n2] de ancho W sobre la placa, centrada en el centro y dentro de la franja.
    var c = Math.max(nmin, Math.min(nmax, 0));
    var n1 = c, n2 = c;
    while (largoSobrePlaca(n1, n2) < W && (n1 > nmin || n2 < nmax)) {
      if (n1 > nmin) n1 -= paso;
      if (largoSobrePlaca(n1, n2) >= W) break;
      if (n2 < nmax) n2 += paso;
    }
    // Malla de puntos sobre la placa.
    // pasoMax permite contrastar la discretización en ensayos de refinamiento.
    var maximo = op.pasoMax === undefined ? 3 : op.pasoMax;
    if (!(maximo > 0 && maximo <= 3)) return {error: "Paso máximo de malla inválido."};
    var ds = Math.min(maximo, L, Math.max(1, L / 30));
    var dn = Math.min(maximo, Math.max(1, (n2 - n1) / 15));
    // Límite de trabajo del navegador para perfiles muy estrechos.
    var cortes = Math.floor(L / ds + 1e-6) + 1;
    if (!Number.isFinite(L) || L <= 0 || cortes > 4096 || cortes * (Math.ceil((n2 - n1) / dn) + 1) > 60000)
      return { error: "La malla excede la capacidad de cálculo. Amplía la franja o reduce la magnitud." };
    // La placa cambia de profundidad a lo largo del rumbo, así que en cada franja
    // transversal se busca de nuevo dónde cruza la capa sismogénica y se pone la
    // ruptura en la misma posición relativa que en el perfil central.
    var malla = [], desde = n1 - nmin, ancho = n2 - n1, bordeA = [], bordeB = [];
    var anterior = null, areaEfectiva = 0, conDatos = 0, discontinuos = 0, estrechos = 0;
    for (var s = -L / 2; s <= L / 2 + 1e-6; s += ds) {
      var a = null, b = null, ultimoSalto = null;
      for (var nn2 = -400; nn2 <= 400; nn2 += paso) {
        var zq = z(hs[0] * s + hd[0] * nn2, hs[1] * s + hd[1] * nn2);
        if (zq !== null && zq >= ztop && zq <= zbot) {
          if (a === null) a = nn2;
          if (b !== null && nn2 - b > paso) ultimoSalto = nn2;
          b = nn2;
        }
      }
      if (a === null) { anterior = null; continue; }
      conDatos++;
      var m1 = Math.min(a + desde, b), m2 = Math.min(m1 + ancho, b);
      if (ultimoSalto !== null) {
        discontinuos++;
        anterior = null;
        continue;
      }
      var fila = [], hueco = false;
      bordeA.push(pr.ll(hs[0] * s + hd[0] * m1, hs[1] * s + hd[1] * m1));
      bordeB.push(pr.ll(hs[0] * s + hd[0] * m2, hs[1] * s + hd[1] * m2));
      for (var n2_ = m1; n2_ <= m2 + 1e-6; n2_ += dn) {
        var x = hs[0] * s + hd[0] * n2_, y = hs[1] * s + hd[1] * n2_;
        var zz2 = z(x, y);
        if (zz2 === null || zz2 < ztop || zz2 > zbot) hueco = true;
        else fila.push([x, y, zz2]);
      }
      if (hueco || fila.length < 2) {
        if (hueco) discontinuos++;
        else estrechos++;
        anterior = null;
        continue;
      }
      if (anterior) areaEfectiva += areaFranja(anterior, fila);
      anterior = fila;
      malla.push.apply(malla, fila);
    }
    var cobertura = conDatos + " de " + cortes + " cortes con datos";
    if (conDatos !== cortes || discontinuos || estrechos || !(areaEfectiva > 0) || !Number.isFinite(areaEfectiva))
      return {
        error: "Superficie incompleta en Slab2. " + cobertura + ", " + discontinuos + " discontinuos y " +
          estrechos + " sin ancho suficiente. Revisa la ubicación, la franja o Mw. " + escala,
        cortesConDatos: conDatos, cortesPrevistos: cortes,
        areaObjetivo: t.A, areaEfectiva: areaEfectiva
      };
    var esquinas = bordeA.concat(bordeB.reverse());
    var hz = z(hd[0] * (n1 + n2) / 2, hd[1] * (n1 + n2) / 2);
    if (hz === null || hz < ztop || hz > zbot)
      return {error: "El hipocentro no pertenece a la franja seleccionada."};
    var zs = malla.map(function (m) { return m[2]; });
    return {
      cortesConDatos: conDatos, cortesPrevistos: cortes, areaObjetivo: t.A, areaEfectiva: areaEfectiva,
      tipo: "interfase", pr: pr, malla: malla, paso: Math.max(ds, dn),
      L: L, W: W, area: L * W, ztor: Math.min.apply(null, zs), zbase: Math.max.apply(null, zs),
      hipo: { ll: pr.ll(hd[0] * (n1 + n2) / 2, hd[1] * (n1 + n2) / 2), z: hz },
      contorno: esquinas, rumbo: (Math.atan2(hs[0], hs[1]) / RAD + 360) % 360,
      buz: Math.atan(gn) / RAD, rake: 90, avisos: avisos
    };
  }

  function distanciasMalla(r, lon, lat) {
    var p = r.pr.xy(lon, lat);
    var rrup = Infinity, rh = Infinity;
    for (var i = 0; i < r.malla.length; i++) {
      var m = r.malla[i];
      var dx = p[0] - m[0], dy = p[1] - m[1], d2 = dx * dx + dy * dy;
      if (d2 < rh) rh = d2;
      var d3 = d2 + m[2] * m[2];
      if (d3 < rrup) rrup = d3;
    }
    rh = Math.sqrt(rh); rrup = Math.sqrt(rrup);
    var rjb = rh < 0.75 * r.paso ? 0 : rh;
    var hip = r.pr.xy(r.hipo.ll[0], r.hipo.ll[1]);
    var rhipo = Math.sqrt(Math.pow(p[0] - hip[0], 2) + Math.pow(p[1] - hip[1], 2) + r.hipo.z * r.hipo.z);
    return { rrup: rrup, rjb: rjb, rx: rh, rhipo: rhipo };
  }

  // ============================================================ intraplaca
  // Fuente puntual: op { lon, lat, z }.
  function fuentePuntual(op) {
    var pr = proyeccion(op.lon, op.lat);
    return { tipo: "intraplaca", pr: pr, hipo: { ll: [op.lon, op.lat], z: op.z }, ztor: op.z, rake: -90, buz: 45, avisos: [] };
  }
  function distanciasPuntual(r, lon, lat) {
    var p = r.pr.xy(lon, lat);
    var rep = Math.hypot(p[0], p[1]);
    var rh = Math.sqrt(rep * rep + r.hipo.z * r.hipo.z);
    return { rrup: rh, rjb: rep, rx: rep, rhipo: rh };
  }

  function distancias(r, lon, lat) {
    if (r.tipo === "cortical") return distanciasCortical(r, lon, lat);
    if (r.tipo === "interfase") return distanciasMalla(r, lon, lat);
    return distanciasPuntual(r, lon, lat);
  }

  // Trasarco: el sitio está detrás (al este) del frente volcánico, como lo
  // definen Beauval et al. (2017) para el sismo de Pedernales: antearco entre la
  // fosa y el eje del frente volcánico, trasarco detrás de él. El frente se traza
  // por los volcanes más occidentales del arco (Global Volcanism Program),
  // de Cumbal a Chimborazo, y se prolonga con el mismo rumbo hasta 2.5° S. Más
  // al sur no hay arco volcánico y el sitio se toma como antearco (desconocido).
  var FRENTE = [[-77.87, 0.95], [-77.938, 0.817], [-78.364, 0.308], [-78.49, 0.046], [-78.598, -0.171],
    [-78.617, -0.353], [-78.716, -0.662], [-78.904, -0.859], [-78.817, -1.469]];
  var RUMBO_ARCO = (FRENTE[FRENTE.length - 1][0] - FRENTE[0][0]) / (FRENTE[FRENTE.length - 1][1] - FRENTE[0][1]); // grados de lon por grado de lat
  function lonFrente(lat) {
    if (lat < -2.5) return null;
    var n = FRENTE.length;
    if (lat >= FRENTE[0][1]) return FRENTE[0][0] + RUMBO_ARCO * (lat - FRENTE[0][1]);
    if (lat <= FRENTE[n - 1][1]) return FRENTE[n - 1][0] + RUMBO_ARCO * (lat - FRENTE[n - 1][1]);
    for (var k = 1; k < n; k++) {
      var a = FRENTE[k - 1], b = FRENTE[k];
      if (lat <= a[1] && lat >= b[1]) return a[0] + (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]);
    }
    return null;
  }
  function esTrasarco(g, lon, lat) {
    var lf = lonFrente(lat);
    if (lf === null) return false;
    return lon > lf;
  }

  return {
    avisoEscala: avisoEscala, TMG17: TMG17, tamano: tamano, proyeccion: proyeccion,
    numeroGem: numeroGem, mecanismoGem: mecanismoGem, BRUJULA: BRUJULA, RAKE: RAKE, BUZ_DEFECTO: BUZ_DEFECTO,
    largoPolilinea: largoPolilinea, azimut: azimut,
    rupturaCortical: rupturaCortical, rupturaInterfase: rupturaInterfase, fuentePuntual: fuentePuntual,
    distancias: distancias, profundidadSlab: profundidadSlab, esTrasarco: esTrasarco, lonFrente: lonFrente, FRENTE: FRENTE,
    _distParalelogramo: distParalelogramo
  };
});
