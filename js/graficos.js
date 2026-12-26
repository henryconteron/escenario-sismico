/*
 * Gráficos SVG sin dependencias para el escenario sísmico con el estilo de las otras herramientas.
 * Los colores vienen de clases CSS, así que respetan el modo claro y oscuro.
 */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var ALTO = 340;
  var M = { izq: 62, der: 18, arr: 16, aba: 46 };

  function el(tag, attrs, padre, texto) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (texto !== undefined) e.textContent = texto;
    if (padre) padre.appendChild(e);
    return e;
  }

  // En pantallas angostas el dibujo es más angosto, no más chico: así las letras se leen.
  function lienzo(cont, titulo, alto, ancho) {
    cont.innerHTML = "";
    var h = alto || ALTO, ANCHO = ancho || Math.max(330, Math.min(720, cont.clientWidth || 720));
    var svg = el("svg", { viewBox: "0 0 " + ANCHO + " " + h, role: "img", class: "grafico", preserveAspectRatio: "xMidYMid meet" }, cont);
    if (titulo) el("title", {}, svg, titulo);
    return { svg: svg, x0: M.izq, x1: ANCHO - M.der, y0: h - M.aba, y1: M.arr, alto: h, corto: ANCHO < 520 };
  }

  // ---- Escalas ----
  function lineal(d0, d1, r0, r1) {
    var f = function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); };
    f.dominio = [d0, d1]; f.log = false;
    return f;
  }
  function logaritmica(d0, d1, r0, r1) {
    var l0 = Math.log10(d0), l1 = Math.log10(d1);
    var f = function (v) { return r0 + (Math.log10(v) - l0) / (l1 - l0) * (r1 - r0); };
    f.dominio = [d0, d1]; f.log = true;
    return f;
  }
  function pasoBonito(rango, n) {
    var bruto = rango / n, mag = Math.pow(10, Math.floor(Math.log10(bruto))), r = bruto / mag;
    return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  }
  function marcasLineales(d0, d1, n) {
    var p = pasoBonito(d1 - d0, n || 6), out = [];
    for (var v = Math.ceil(d0 / p) * p; v <= d1 + p * 1e-9; v += p) out.push(Math.abs(v) < p * 1e-9 ? 0 : v);
    return out;
  }
  function marcasLog(d0, d1, corto) {
    var out = [], e0 = Math.floor(Math.log10(d0)), e1 = Math.ceil(Math.log10(d1));
    var decadas = e1 - e0;
    var mult = corto && decadas > 2 ? [1] : decadas <= 2 ? [1, 2, 5] : decadas <= 4 ? [1, 3] : [1];
    for (var e = e0; e <= e1; e++) mult.forEach(function (m) {
      var v = m * Math.pow(10, e);
      if (v >= d0 * 0.999 && v <= d1 * 1.001) out.push(v);
    });
    return out;
  }
  function fmtEje(v) {
    var a = Math.abs(v);
    if (a === 0) return "0";
    if (a >= 1e5 || a < 1e-3) return v.toExponential(0).replace("e+", "e");
    if (a >= 1) return String(+v.toFixed(2));
    return String(+v.toPrecision(2));
  }
  function extremosLog(vals, margen) {
    var v = vals.filter(function (x) { return x > 0 && isFinite(x); });
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    var m = margen || 0.15, l0 = Math.log10(lo), l1 = Math.log10(hi);
    if (l1 - l0 < 0.5) { l0 -= 0.25; l1 += 0.25; }
    return [Math.pow(10, l0 - m), Math.pow(10, l1 + m)];
  }
  function extremosLin(vals, margen) {
    var v = vals.filter(isFinite);
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    if (hi === lo) { lo -= 0.5; hi += 0.5; }
    var m = (hi - lo) * (margen === undefined ? 0.08 : margen);
    return [lo - m, hi + m];
  }

  function ejes(L, ex, ey, etqX, etqY) {
    var g = el("g", { class: "ejes" }, L.svg);
    var mx = ex.log ? marcasLog(ex.dominio[0], ex.dominio[1], L.corto) : marcasLineales(ex.dominio[0], ex.dominio[1], 7);
    var my = ey.log ? marcasLog(ey.dominio[0], ey.dominio[1]) : marcasLineales(ey.dominio[0], ey.dominio[1], 6);
    mx.forEach(function (v) {
      var x = ex(v);
      el("line", { x1: x, x2: x, y1: L.y0, y2: L.y1, class: "rejilla" }, g);
      el("text", { x: x, y: L.y0 + 16, "text-anchor": "middle", class: "marca" }, g, fmtEje(v));
    });
    my.forEach(function (v) {
      var y = ey(v);
      el("line", { x1: L.x0, x2: L.x1, y1: y, y2: y, class: "rejilla" }, g);
      el("text", { x: L.x0 - 6, y: y + 4, "text-anchor": "end", class: "marca" }, g, fmtEje(v));
    });
    el("rect", { x: L.x0, y: L.y1, width: L.x1 - L.x0, height: L.y0 - L.y1, class: "marco" }, g);
    if (etqX) el("text", { x: (L.x0 + L.x1) / 2, y: L.alto - 8, "text-anchor": "middle", class: "etiqueta" }, g, etqX);
    if (etqY) el("text", { x: 14, y: (L.y0 + L.y1) / 2, "text-anchor": "middle", class: "etiqueta", transform: "rotate(-90 14 " + (L.y0 + L.y1) / 2 + ")" }, g, etqY);
  }

  function camino(pts, ex, ey) {
    return pts.map(function (p, i) { return (i ? "L" : "M") + ex(p[0]).toFixed(1) + "," + ey(p[1]).toFixed(1); }).join("");
  }
  function leyenda(L, items) {
    var g = el("g", { class: "leyenda" }, L.svg), x = L.x0 + 8, y = L.y1 + 14;
    items.forEach(function (it, i) {
      var yy = y + i * 16;
      el("line", { x1: x, x2: x + 18, y1: yy - 4, y2: yy - 4, class: it.clase }, g);
      el("text", { x: x + 24, y: yy, class: "marca" }, g, it.texto);
    });
  }

  // ---------------------------------------------------------------------------
  // Curvas con escalas log o lineales, banda opcional por serie y puntos marcados.
  // op: { titulo, etqX, etqY, logX, logY, dominioX, dominioY,
  //       series: [{ etiqueta, clase, trazo, puntos: [[x,y]], banda: [[x,lo,hi]] }],
  //       marcas: [{ x, y, texto, clase }], guias: [{ x, texto }] }
  function curvas(cont, op) {
    var L = lienzo(cont, op.titulo || "", op.alto, op.ancho);
    var xs = [], ys = [];
    op.series.forEach(function (s) {
      s.puntos.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); });
      (s.banda || []).forEach(function (b) { ys.push(b[1], b[2]); });
    });
    (op.marcas || []).forEach(function (m) { xs.push(m.x); ys.push(m.y); });
    var dx = op.dominioX || (op.logX ? extremosLog(xs, 0.02) : extremosLin(xs, 0.02));
    var dy = op.dominioY || (op.logY ? extremosLog(ys, 0.05) : extremosLin(ys.concat([0]), 0.05));
    var ex = op.logX ? logaritmica(dx[0], dx[1], L.x0, L.x1) : lineal(dx[0], dx[1], L.x0, L.x1);
    var ey = op.logY ? logaritmica(dy[0], dy[1], L.y0, L.y1) : lineal(dy[0], dy[1], L.y0, L.y1);
    ejes(L, ex, ey, op.etqX, op.etqY);
    var clip = "c" + Math.random().toString(36).slice(2, 8);
    el("rect", { x: L.x0, y: L.y1, width: L.x1 - L.x0, height: L.y0 - L.y1 }, el("clipPath", { id: clip }, el("defs", {}, L.svg)));
    var g = el("g", { "clip-path": "url(#" + clip + ")" }, L.svg);
    op.series.forEach(function (s) {
      var gg = el("g", { class: "serie " + (s.clase || "") }, g);
      if (s.banda && s.banda.length > 1) {
        var arriba = s.banda.map(function (b) { return [b[0], b[2]]; });
        var abajo = s.banda.map(function (b) { return [b[0], b[1]]; }).reverse();
        el("path", { d: camino(arriba.concat(abajo), ex, ey) + "Z", class: "banda" }, gg);
      }
      var pts = s.puntos.filter(function (p) { return isFinite(p[1]) && (!op.logY || p[1] > 0); });
      if (pts.length > 1) el("path", { d: camino(pts, ex, ey), class: "linea " + (s.trazo || "") }, gg);
    });
    (op.guias || []).forEach(function (m) {
      if (m.x < dx[0] || m.x > dx[1]) return;
      var gm = el("g", { class: "marcador punteado" }, g);
      el("line", { x1: ex(m.x), x2: ex(m.x), y1: L.y0, y2: L.y1 }, gm);
      if (m.texto) el("text", { x: ex(m.x) + 4, y: L.y1 + 12, class: "marca" }, gm, m.texto);
    });
    (op.marcas || []).forEach(function (m) {
      if (!(m.y > 0) && op.logY) return;
      var gm = el("g", { class: "serie " + (m.clase || "") }, L.svg);
      el("circle", { cx: ex(m.x), cy: ey(m.y), r: 4.5, class: "punto" }, gm);
      if (m.texto) el("text", { x: ex(m.x) + 7, y: ey(m.y) - 6, class: "marca" }, gm, m.texto);
    });
    var conEtq = op.series.filter(function (s) { return s.etiqueta; });
    if (conEtq.length > 1) leyendaDerecha(L, conEtq.map(function (s) { return { clase: "serie-l " + (s.clase || "") + " " + (s.trazo || ""), texto: s.etiqueta }; }));
  }

  function leyendaDerecha(L, items) {
    var g = el("g", { class: "leyenda" }, L.svg), x = L.x1 - 150, y = L.y1 + 14;
    el("rect", { x: x - 6, y: y - 12, width: 154, height: items.length * 16 + 6, class: "fondo-leyenda" }, g);
    items.forEach(function (it, i) {
      var yy = y + i * 16;
      el("line", { x1: x, x2: x + 18, y1: yy - 4, y2: yy - 4, class: it.clase }, g);
      el("text", { x: x + 24, y: yy, class: "marca" }, g, it.texto);
    });
  }

  root.Graficos = { curvas: curvas };
})(typeof window !== "undefined" ? window : this);
