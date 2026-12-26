/* Los dibujos de las fichas y del informe. Salen de los datos y del modelo, no son ilustraciones sueltas:
   el mapa usa las trazas GEM y la intensidad calculada; la falla de frente y el corte de la placa están a escala.
   Los colores son fijos (claro y oscuro iguales) para que sirvan también al imprimir. */
(function (root) {
  "use strict";
  var T = "#1c1a3a", ROJO = "#e0321c", MAR = "#a8dcf4", TIERRA = "#edf6dd", VECINO = "#dfdfec";
  var KM = 111.195;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function n(x) { return +x.toFixed(1); }
  function svg(o, dentro) { return "<svg viewBox='0 0 " + n(o.w) + " " + n(o.h) + "' role='img' aria-label='" + esc(o.texto || "Dibujo") + "'>" + dentro + "</svg>"; }
  function camino(p, cierra) { return "M" + p.map(function (q) { return n(q[0]) + " " + n(q[1]); }).join("L") + (cierra ? "Z" : ""); }
  function letrero(x, y, u, texto, op) {
    op = op || {};
    return "<text x='" + n(x) + "' y='" + n(y) + "' font-size='" + n(u) + "' font-weight='" + (op.peso || 800) + "' text-anchor='" + (op.a || "middle") + "' fill='" + (op.c || T) + "'" +
      (op.halo === false ? "" : " stroke='" + (op.halo || "#fff") + "' stroke-width='" + n(u * 0.28) + "' stroke-linejoin='round' paint-order='stroke'") + ">" + esc(texto) + "</text>";
  }
  // Texto en una etiqueta blanca, para que se lea encima de líneas.
  function placa(x, y, u, t, c, w) {
    var a = anchoTexto(t, u) + u * 1.3, X = Math.max(4 + a / 2, Math.min(w - 4 - a / 2, x));
    return "<rect x='" + n(X - a / 2) + "' y='" + n(y - u * 1.08) + "' width='" + n(a) + "' height='" + n(u * 1.6) + "' rx='" + n(u * 0.8) + "' fill='#fff' stroke='" + T + "' stroke-width='" + n(u * 0.13) + "'/>" + letrero(X, y, u, t, { halo: false, c: c });
  }
  function anchoTexto(t, u) { return String(t).length * u * 0.56; }
  function estrella(x, y, r) {
    var p = []; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * 0.45 : r; p.push([x + k * Math.cos(a), y + k * Math.sin(a)]); }
    return "<path d='" + camino(p, true) + "' fill='#ffcf3f' stroke='" + T + "' stroke-width='" + n(r * 0.24) + "' stroke-linejoin='round'/>";
  }
  function pin(x, y, r) {
    return "<path d='M" + n(x) + " " + n(y) + "C" + n(x - r * 0.5) + " " + n(y - r * 0.9) + " " + n(x - r) + " " + n(y - r * 1.3) + " " + n(x - r) + " " + n(y - r * 2) + "A" + n(r) + " " + n(r) + " 0 1 1 " + n(x + r) + " " + n(y - r * 2) + "C" + n(x + r) + " " + n(y - r * 1.3) + " " + n(x + r * 0.5) + " " + n(y - r * 0.9) + " " + n(x) + " " + n(y) + "Z' fill='" + T + "' stroke='#fff' stroke-width='" + n(r * 0.28) + "'/><circle cx='" + n(x) + "' cy='" + n(y - r * 2) + "' r='" + n(r * 0.38) + "' fill='#fff'/>";
  }
  var ultimo = null; // proyección del último mapa, para saber dónde tocó la persona

  // ---------------------------------------------------------------- mapa
  // Encaja una lista de puntos [lon, lat] en el dibujo, con un tamaño mínimo en km.
  function encaje(o) {
    var a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    o.puntos.forEach(function (p) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); });
    var lat = (c + d) / 2, lon = (a + b) / 2, k = Math.cos(lat * Math.PI / 180) * KM, m = o.margen === undefined ? 1.35 : o.margen;
    var kmx = Math.max((b - a) * k * m, o.minimo || 60), kmy = Math.max((d - c) * KM * m, (o.minimo || 60) * o.h / o.w), s = Math.min(o.w / kmx, o.h / kmy);
    return { s: s, x: function (q) { return o.w / 2 + (q - lon) * k * s; }, y: function (q) { return o.h / 2 - (q - lat) * KM * s; },
      lon: function (x) { return lon + (x - o.w / 2) / (k * s); }, lat: function (y) { return lat - (y - o.h / 2) / (KM * s); } };
  }
  /* La intensidad sobre el mapa: se calcula en una malla y se interpola para que el borde de cada clase no salga a cuadros. */
  function manchas(o, pr) {
    var nx = o.celdas || 34, ny = Math.max(8, Math.round(nx * o.h / o.w)), v = [], i, j, F = 6, W = (nx - 1) * F, H = (ny - 1) * F;
    for (j = 0; j < ny; j++) { v.push([]); for (i = 0; i < nx; i++) v[j].push(o.imm(pr.lon(i / (nx - 1) * o.w), pr.lat(j / (ny - 1) * o.h))); }
    var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var cx = cv.getContext("2d"), im = cx.createImageData(W, H), hay = {};
    var rgb = o.colores.map(function (c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; });
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var fx = (x + 0.5) / F, fy = (y + 0.5) / F, a = Math.floor(fx), b = Math.floor(fy), p = fx - a, q = fy - b;
      var m = v[b][a] * (1 - p) * (1 - q) + v[b][a + 1] * p * (1 - q) + v[b + 1][a] * (1 - p) * q + v[b + 1][a + 1] * p * q;
      var k = Math.round(m); if (!(k >= 4)) continue; k = Math.min(10, k); hay[k] = 1;
      var z = 4 * (y * W + x); im.data[z] = rgb[k - 1][0]; im.data[z + 1] = rgb[k - 1][1]; im.data[z + 2] = rgb[k - 1][2]; im.data[z + 3] = 255;
    }
    cx.putImageData(im, 0, 0);
    return { url: cv.toDataURL(), clases: Object.keys(hay).map(Number).sort(function (a, b) { return a - b; }) };
  }
  var ROMANOS = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  /* o: w, h, letra, puntos, minimo, contorno, fallas [{id, c}], elegida, ruptura {traza, contorno, hipo}, sitios [{nombre, lon, lat, texto}],
        imm(lon, lat), colores, tocar, sinTexto */
  function mapa(o) {
    var pr = encaje(o), u = o.letra || 14, h = "<rect width='" + n(o.w) + "' height='" + n(o.h) + "' fill='" + (o.contorno ? MAR : VECINO) + "'/>", cajas = [];
    function pt(p) { return [pr.x(p[0]), pr.y(p[1])]; }
    function anillos(l) { return l.map(function (r) { return camino(r.map(pt), true); }).join(""); }
    if (o.contorno) {
      h += "<path d='" + anillos(o.contorno.paises.vecinos) + "' fill='" + VECINO + "'/><path d='" + anillos(o.contorno.paises.ecuador) + "' fill='" + TIERRA + "'/>";
    }
    var M = o.imm ? manchas(o, pr) : null;
    if (M) h += "<image href='" + M.url + "' width='" + n(o.w) + "' height='" + n(o.h) + "' preserveAspectRatio='none' opacity='.82'/>";
    if (o.contorno) h += "<path d='" + anillos(o.contorno.paises.ecuador) + "' fill='none' stroke='" + T + "' stroke-width='" + n(u * 0.13) + "' stroke-linejoin='round' opacity='.75'/>";
    var lineas = "", toques = "";
    (o.fallas || []).forEach(function (f) {
      var p = f.c.map(pt), fuera = p.every(function (q) { return q[0] < 0 || q[0] > o.w || q[1] < 0 || q[1] > o.h; });
      if (fuera) return;
      var d = camino(p);
      if (f.id !== o.elegida) lineas += "<path d='" + d + "' fill='none' stroke='" + T + "' stroke-width='" + n(o.trazo || u * 0.12) + "' stroke-linejoin='round' opacity='.55'/>";
      if (o.tocar) toques += "<path d='" + d + "' data-falla='" + esc(f.id) + "' class='toque' stroke-width='" + n(u * 1.5) + "'/>";
    });
    h += lineas;
    var e = (o.fallas || []).filter(function (f) { return f.id === o.elegida; })[0];
    if (e) h += "<path d='" + camino(e.c.map(pt)) + "' fill='none' stroke='#fff' stroke-width='" + n(u * 0.62) + "' stroke-linecap='round' stroke-linejoin='round'/><path d='" + camino(e.c.map(pt)) + "' fill='none' stroke='" + T + "' stroke-width='" + n(u * 0.3) + "' stroke-linecap='round' stroke-linejoin='round'/>";
    var R = o.ruptura;
    if (R) {
      if (R.contorno) h += "<path d='" + camino(R.contorno.map(pt), true) + "' fill='" + ROJO + "' fill-opacity='.16' stroke='" + ROJO + "' stroke-width='" + n(u * 0.14) + "' stroke-dasharray='" + n(u * 0.4) + " " + n(u * 0.3) + "'/>";
      if (R.traza) h += "<path d='" + camino(R.traza.map(pt)) + "' fill='none' stroke='" + ROJO + "' stroke-width='" + n(u * 0.36) + "' stroke-linecap='round' stroke-linejoin='round'/>";
      if (R.hipo) { var q = pt(R.hipo); h += estrella(q[0], q[1], u * 0.62); cajas.push([q[0] - u, q[1] - u, q[0] + u, q[1] + u]); }
    }
    h += toques;
    var marcas = "", rotulos = "";
    function cabe(c) { return !cajas.some(function (z) { return c[0] < z[2] && c[2] > z[0] && c[1] < z[3] && c[3] > z[1]; }); }
    (o.sitios || []).forEach(function (s, i) {
      var p = pt([s.lon, s.lat]), r = u * (o.sitios.length > 1 && i !== o.sitio ? 0.42 : 0.56), a = anchoTexto(s.nombre, u), izq = p[0] + r * 1.5 + a > o.w - 4;
      marcas += pin(p[0], p[1], r); cajas.push([p[0] - r, p[1] - r * 3, p[0] + r, p[1]]);
      if (o.sinTexto) return;
      // A la derecha o a la izquierda del marcador, y si otro nombre ya está ahí, un poco más abajo o arriba.
      var lados = izq ? [-1, 1] : [1, -1], y0 = p[1] - r * 1.5, puesto = false;
      [0, u * 1.15, -u * 1.15].forEach(function (dy) { lados.forEach(function (l) {
        var x = p[0] + l * r * 1.5, c = l > 0 ? [x, y0 + dy - u * 0.8, x + a, y0 + dy + u * 0.25] : [x - a, y0 + dy - u * 0.8, x, y0 + dy + u * 0.25];
        if (puesto || c[0] < 0 || c[2] > o.w || c[1] < 0 || !cabe(c)) return;
        puesto = true; cajas.push(c); rotulos += letrero(x, y0 + dy, u, s.nombre, { a: l > 0 ? "start" : "end" });
      }); });
    });
    // Ciudades de referencia, solo donde no tapan nada.
    if (o.contorno && !o.sinTexto) o.contorno.ciudades.forEach(function (c) {
      var p = pt([c[1], c[2]]), v = u * 0.78, a = anchoTexto(c[0], v), z = [p[0] - v * 0.4, p[1] - v, p[0] + v * 0.6 + a, p[1] + v * 0.5];
      if (z[0] < 4 || z[2] > o.w - 4 || z[1] < 4 || z[3] > o.h - u * 2.6 || !cabe(z) || (o.sitios || []).some(function (s) { return s.nombre === c[0]; })) return;
      cajas.push(z); marcas = "<circle cx='" + n(p[0]) + "' cy='" + n(p[1]) + "' r='" + n(v * 0.22) + "' fill='" + T + "'/>" + letrero(p[0] + v * 0.5, p[1] + v * 0.34, v, c[0], { a: "start", peso: 600 }) + marcas;
    });
    h += marcas + rotulos;
    if (!o.sinTexto) {
      var km = [1, 2, 5, 10, 20, 50, 100, 200, 500].filter(function (z) { return z * pr.s < o.w * 0.24; }).pop() || 1, x1 = o.w - u * 0.9, y1 = o.h - u * 0.8, L = km * pr.s;
      h += "<path d='M" + n(x1 - L) + " " + n(y1) + "H" + n(x1) + "' stroke='#fff' stroke-width='" + n(u * 0.55) + "'/><path d='M" + n(x1 - L) + " " + n(y1) + "H" + n(x1) + "' stroke='" + T + "' stroke-width='" + n(u * 0.24) + "'/>" + letrero(x1 - L / 2, y1 - u * 0.5, u * 0.82, km + " km");
      if (M && M.clases.length) {
        var g = u * 1.75, x0 = u * 0.6, y0 = o.h - u * 2;
        h += "<rect x='" + n(x0 - u * 0.25) + "' y='" + n(y0 - u * 0.25) + "' width='" + n(g * M.clases.length + u * 0.5) + "' height='" + n(u * 1.95) + "' rx='" + n(u * 0.4) + "' fill='#fff'/>";
        M.clases.forEach(function (k, i) { h += "<rect x='" + n(x0 + i * g) + "' y='" + n(y0) + "' width='" + n(g) + "' height='" + n(u * 1.45) + "' fill='" + o.colores[k - 1] + "'/>" + letrero(x0 + (i + 0.5) * g, y0 + u * 1.05, u * 0.86, ROMANOS[k], { halo: false, c: k === 10 ? "#fff" : T }); });
      }
    }
    if (!o.fijo) ultimo = { lon: pr.lon, lat: pr.lat, w: o.w, h: o.h };
    return svg(o, h);
  }
  // Coordenadas de un toque sobre el último mapa. El dibujo llena su caja sin deformarse.
  function donde(caja, x, y) {
    if (!ultimo) return null;
    var r = caja.getBoundingClientRect(), k = Math.min(r.width / ultimo.w, r.height / ultimo.h);
    return [ultimo.lon((x - r.left - (r.width - ultimo.w * k) / 2) / k), ultimo.lat((y - r.top - (r.height - ultimo.h * k) / 2) / k)];
  }

  // ---------------------------------------------------------------- la falla vista de frente
  /* o: w, h, letra, largo, ancho (km sobre el plano), L, W, pedido, d0, baja, hipo (km desde el borde de arriba), sinTexto */
  function cara(o) {
    var u = o.letra || 14, suelo = o.h * 0.3, total = Math.max(o.largo, Math.min(o.pedido, 2.4 * o.largo));
    var s = Math.min(o.w * 0.86 / total, (o.h - suelo - u * 2.2) / o.ancho), x0 = (o.w - o.largo * s) / 2, y0 = suelo + u * 0.35, id = "r" + Math.random().toString(36).slice(2, 8);
    var h = "<defs><pattern id='" + id + "' width='" + n(u * 0.8) + "' height='" + n(u * 0.8) + "' patternTransform='rotate(45)' patternUnits='userSpaceOnUse'><rect width='" + n(u * 0.3) + "' height='" + n(u * 0.8) + "' fill='" + ROJO + "' opacity='.6'/></pattern></defs>" +
      "<rect width='" + n(o.w) + "' height='" + n(suelo + 2) + "' fill='#cfeefb'/>";
    // Tierra con capas
    h += "<rect y='" + n(suelo) + "' width='" + n(o.w) + "' height='" + n(o.h - suelo) + "' fill='#e2b98f'/>";
    [0.36, 0.72].forEach(function (k, i) { var y = suelo + (o.h - suelo) * k; h += "<path d='M0 " + n(y) + "C" + n(o.w * 0.3) + " " + n(y - u) + " " + n(o.w * 0.6) + " " + n(y + u) + " " + n(o.w) + " " + n(y) + "V" + n(o.h) + "H0Z' fill='" + ["#d3a477", "#c18f63"][i] + "'/>"; });
    h += "<rect y='" + n(suelo - u * 0.32) + "' width='" + n(o.w) + "' height='" + n(u * 0.42) + "' fill='#5fae4b'/>";
    // El plano de la falla
    h += "<rect x='" + n(x0) + "' y='" + n(y0) + "' width='" + n(o.largo * s) + "' height='" + n(o.ancho * s) + "' fill='#fff' fill-opacity='.62' stroke='" + T + "' stroke-width='" + n(u * 0.2) + "'/>";
    var rx = x0 + o.d0 * s, ry = y0 + o.baja * s, rw = o.L * s, rh = Math.min(o.W, o.ancho - o.baja) * s, no = o.pedido > o.L * 1.001;
    if (no) {
      var pw = o.pedido * s, px = rx + rw / 2 - pw / 2;
      h += "<rect x='" + n(px) + "' y='" + n(ry) + "' width='" + n(pw) + "' height='" + n(rh) + "' fill='url(#" + id + ")' stroke='" + ROJO + "' stroke-width='" + n(u * 0.18) + "' stroke-dasharray='" + n(u * 0.5) + " " + n(u * 0.35) + "'/>";
    }
    h += "<rect x='" + n(rx) + "' y='" + n(ry) + "' width='" + n(rw) + "' height='" + n(rh) + "' fill='" + ROJO + "' stroke='" + T + "' stroke-width='" + n(u * 0.2) + "'/>";
    var hx = rx + rw / 2, hy = y0 + o.hipo * s;
    if (rh > u * 1.2) [1.5, 2.4].forEach(function (k) { h += "<circle cx='" + n(hx) + "' cy='" + n(hy) + "' r='" + n(u * k) + "' fill='none' stroke='#fff' stroke-width='" + n(u * 0.13) + "' opacity='.75' clip-path='url(#c" + id + ")'/>"; });
    h += "<clipPath id='c" + id + "'><rect x='" + n(rx) + "' y='" + n(ry) + "' width='" + n(rw) + "' height='" + n(rh) + "'/></clipPath>" + estrella(hx, hy, Math.min(u * 0.75, Math.max(u * 0.45, rh * 0.3)));
    if (!o.sinTexto) {
      var yl = suelo - u * 0.95, ax = x0, bx = x0 + o.largo * s, t = "La falla: " + Math.round(o.largo) + " km";
      h += "<path d='M" + n(ax) + " " + n(yl - u * 0.45) + "V" + n(yl + u * 0.45) + "M" + n(bx) + " " + n(yl - u * 0.45) + "V" + n(yl + u * 0.45) + "M" + n(ax) + " " + n(yl) + "H" + n(bx) + "' stroke='" + T + "' stroke-width='" + n(u * 0.16) + "' fill='none'/>" + letrero(o.w / 2, yl - u * 0.75, u, t, { halo: "#cfeefb" });
      var ye = Math.min(o.h - u * 0.85, ry + rh + u * 0.5);
      h += placa(rx + rw / 2, ye, u, no ? "Necesita " + Math.round(o.pedido) + " km: no cabe" : "Se rompen " + km(o.L) + " × " + km(o.W) + " km", no ? "#a3180a" : T, o.w);
    }
    o.texto = o.texto || "La falla vista de frente: mide " + Math.round(o.largo) + " km y la ruptura necesita " + km(o.pedido) + " km";
    return svg(o, h);
  }
  function km(x) { return x < 10 ? String(+x.toFixed(1)) : String(Math.round(x)); }

  // ---------------------------------------------------------------- corte de la placa que se hunde
  /* o: w, h, letra, lat, slab(lon) -> km, costa (lon), frente (lon), hipo {lon, z}, ruptura {z0, z1}, fondo (km), sitio {lon, nombre} */
  function corte(o) {
    var u = o.letra || 14, k = Math.cos(o.lat * Math.PI / 180) * KM, suelo = o.h * 0.27, s = Math.min((o.h - suelo) / o.fondo, o.w / 420);
    var medio = (Math.min(o.costa, o.hipo.lon) + Math.max(o.frente || o.hipo.lon, o.hipo.lon)) / 2, X = function (lon) { return o.w / 2 + (lon - medio) * k * s; }, Y = function (z) { return suelo + z * s; };
    var l0 = medio - o.w / 2 / (k * s) - 0.2, l1 = medio + o.w / 2 / (k * s) + 0.2, p = [];
    for (var l = l0; l <= l1; l += 0.05) { var z = o.slab(l); if (z !== null) p.push([l, z]); }
    if (!p.length) return svg(o, "<rect width='" + n(o.w) + "' height='" + n(o.h) + "' fill='" + MAR + "'/>");
    var h = "<rect width='" + n(o.w) + "' height='" + n(o.h) + "' fill='#cfeefb'/><rect y='" + n(suelo) + "' width='" + n(o.w) + "' height='" + n(o.h) + "' fill='#f0a988'/>";
    // Al oeste del primer dato la placa sigue hasta el fondo del mar.
    var pend = p.length > 4 ? (p[4][1] - p[0][1]) / (p[4][0] - p[0][0]) : 20, fosa = Math.max(l0 - 1, p[0][0] - Math.max(0, p[0][1] - 6) / Math.max(pend, 12));
    var techo = [[X(l0 - 1), Y(6)], [X(fosa), Y(6)]].concat(p.map(function (q) { return [X(q[0]), Y(q[1])]; }));
    h += "<path d='" + camino(techo.concat([[X(p[p.length - 1][0]), -10], [X(fosa), Y(0)]]), true) + "' fill='#e2b98f'/>";
    var g = 42 * s; // grosor de esquema
    h += "<path d='" + camino(techo.concat(techo.slice().reverse().map(function (q) { return [q[0], q[1] + g]; })), true) + "' fill='#7f8fb8' stroke='" + T + "' stroke-width='" + n(u * 0.18) + "' stroke-linejoin='round'/>";
    // Mar, costa y volcanes
    h += "<rect y='" + n(-1) + "' width='" + n(o.w) + "' height='" + n(suelo + 1) + "' fill='#cfeefb'/><path d='M0 " + n(suelo - u * 0.5) + "H" + n(X(o.costa)) + "L" + n(X(fosa)) + " " + n(Y(6)) + "H0Z' fill='#4aa8d8'/>" +
      "<path d='M" + n(X(o.costa)) + " " + n(suelo - u * 0.5) + "H" + n(o.w) + "V" + n(suelo) + "H" + n(X(o.costa) - u) + "Z' fill='#5fae4b'/>";
    if (o.frente) { var fx = X(o.frente), t = suelo - u * 0.5; h += "<path d='M" + n(fx - u * 2.6) + " " + n(t) + "L" + n(fx - u * 0.5) + " " + n(t - u * 2.5) + "H" + n(fx + u * 0.5) + "L" + n(fx + u * 2.6) + " " + n(t) + "Z' fill='#8a6a9c' stroke='" + T + "' stroke-width='" + n(u * 0.16) + "' stroke-linejoin='round'/><path d='M" + n(fx - u * 1.1) + " " + n(t - u * 1.8) + "L" + n(fx - u * 0.5) + " " + n(t - u * 2.5) + "H" + n(fx + u * 0.5) + "L" + n(fx + u * 1.1) + " " + n(t - u * 1.8) + "L" + n(fx + u * 0.3) + " " + n(t - u * 2.05) + "L" + n(fx - u * 0.3) + " " + n(t - u * 1.65) + "Z' fill='#fff'/>"; }
    if (o.ruptura) {
      var r = p.filter(function (q) { return q[1] >= o.ruptura.z0 && q[1] <= o.ruptura.z1; });
      if (r.length > 1) h += "<path d='" + camino(r.map(function (q) { return [X(q[0]), Y(q[1])]; })) + "' fill='none' stroke='" + ROJO + "' stroke-width='" + n(u * 0.62) + "' stroke-linecap='round' stroke-linejoin='round'/>";
    }
    var hx = X(o.hipo.lon), hy = Y(o.hipo.z);
    [1.6, 2.6, 3.6].forEach(function (q, i) { h += "<circle cx='" + n(hx) + "' cy='" + n(hy) + "' r='" + n(u * q) + "' fill='none' stroke='" + ROJO + "' stroke-width='" + n(u * 0.16) + "' opacity='" + (0.8 - i * 0.22) + "'/>"; });
    h += estrella(hx, hy, u * 0.8);
    if (!o.sinTexto) {
      var der = hx + u * 5 < o.w; h += letrero(hx + (der ? 1.3 : -1.3) * u, Math.min(o.h - u * 0.6, hy + u * 0.35), u, Math.round(o.hipo.z) + " km", { a: der ? "start" : "end" });
      var xp = X(fosa) - u; if (xp > u * 4) h += letrero(Math.max(u * 0.7, xp - u * 6), Y(6) + g * 0.62 + u * 0.3, u * 0.86, "Placa de Nazca", { a: "start", halo: false, c: "#fff" });
    }
    if (o.sitio && X(o.sitio.lon) > u && X(o.sitio.lon) < o.w - u) { h += pin(X(o.sitio.lon), suelo - u * 0.5, u * 0.5); if (!o.sinTexto) h += letrero(X(o.sitio.lon), suelo - u * 2.4, u * 0.9, o.sitio.nombre); }
    return svg(o, h);
  }

  // ---------------------------------------------------------------- el suelo
  function casa(x, y, t, color, giro) {
    return "<g transform='translate(" + n(x) + " " + n(y) + ") skewX(" + n(giro || 0) + ")'><path d='M" + n(-t * 0.5) + " 0V" + n(-t * 0.62) + "H" + n(t * 0.5) + "V0Z' fill='" + color + "' stroke='" + T + "' stroke-width='" + n(t * 0.07) + "' stroke-linejoin='round'/><path d='M" + n(-t * 0.64) + " " + n(-t * 0.58) + "L0 " + n(-t * 1.08) + "L" + n(t * 0.64) + " " + n(-t * 0.58) + "Z' fill='#e0321c' stroke='" + T + "' stroke-width='" + n(t * 0.07) + "' stroke-linejoin='round'/><path d='M" + n(-t * 0.13) + " 0V" + n(-t * 0.34) + "H" + n(t * 0.13) + "V0' fill='" + T + "'/></g>";
  }
  var CAPAS = { A: ["#8f97ba", "#79819f"], B: ["#a7adc9", "#8f97ba"], C: ["#d5b98b", "#bfa173"], D: ["#e6c98f", "#d3b276"], E: ["#a98468", "#8f6d54"] };
  function columna(x, w, o, clase, vs, amp, rotulo, giro) {
    var u = o.letra, suelo = o.h * 0.4, base = o.h * 0.8, c = CAPAS[clase], h = "", i, j, cx = x + w / 2;
    h += "<rect x='" + n(x) + "' y='" + n(suelo) + "' width='" + n(w) + "' height='" + n(base - suelo) + "' fill='" + c[0] + "'/>";
    var paso = (base - suelo) / 3;
    for (i = 0; i < 3; i++) for (j = 0; j < Math.ceil(w / (u * 2.4)); j++) {
      var X = x + (j + (i % 2 ? 0.2 : 0.7)) * u * 2.4, Y = suelo + (i + 0.5) * paso; if (X > x + w - u * 1.4) continue;
      if (clase === "A" || clase === "B") h += "<path d='M" + n(X) + " " + n(Y - paso * 0.3) + "l" + n(u) + " " + n(u * 0.2) + "l" + n(u * 0.3) + " " + n(paso * 0.5) + "l" + n(-u * 1.1) + " " + n(paso * 0.05) + "z' fill='" + c[1] + "'/>";
      else if (clase === "C" || clase === "D") h += "<circle cx='" + n(X) + "' cy='" + n(Y) + "' r='" + n(u * (clase === "C" ? 0.5 : 0.26)) + "' fill='" + c[1] + "'/><circle cx='" + n(X + u * 0.9) + "' cy='" + n(Y + paso * 0.28) + "' r='" + n(u * (clase === "C" ? 0.32 : 0.16)) + "' fill='" + c[1] + "'/>";
      else h += "<path d='M" + n(X - u * 0.4) + " " + n(Y) + "q" + n(u * 0.5) + " " + n(-u * 0.4) + " " + n(u) + " 0t" + n(u) + " 0' fill='none' stroke='" + c[1] + "' stroke-width='" + n(u * 0.22) + "'/>";
    }
    h += "<rect x='" + n(x) + "' y='" + n(base) + "' width='" + n(w) + "' height='" + n(o.h - base) + "' fill='#5d6688'/>";
    // La onda sube desde la roca. Arriba su ancho es proporcional a la aceleración calculada; en suelo lento las ondas se acortan.
    var p = [], f = 0, y; for (y = o.h; y >= suelo; y -= 2) { var d = Math.max(0, Math.min(1, (base - y) / (base - suelo))); f += 2 / (u * (y > base ? 3.4 : Math.max(1.3, 3.4 * Math.min(1, vs / 760)))); p.push([cx + Math.sin(f * 2 * Math.PI) * (o.onda + (amp - o.onda) * d), y]); }
    h += "<path d='" + camino(p) + "' fill='none' stroke='" + T + "' stroke-width='" + n(u * 0.5) + "' stroke-linecap='round' stroke-linejoin='round'/><path d='" + camino(p) + "' fill='none' stroke='#fff' stroke-width='" + n(u * 0.24) + "' stroke-linecap='round' stroke-linejoin='round'/>";
    h += "<rect x='" + n(x) + "' y='" + n(suelo - u * 0.3) + "' width='" + n(w) + "' height='" + n(u * 0.5) + "' fill='#5fae4b'/>" + casa(cx, suelo - u * 0.2, Math.min(w * 0.42, suelo * 0.52), "#fff", giro);
    if (rotulo) h += letrero(cx, u * 1.5, u, rotulo, { halo: "#cfeefb" });
    return h;
  }
  /* o: clase, vs, pga, pgaRoca (g; proporción entre las dos ondas) */
  function suelo(o) {
    var u = o.letra = o.letra || 14, m = Math.max(o.pga, o.pgaRoca), A = Math.min(o.w * 0.13, u * 3.6), a = A * o.pgaRoca / m, b = A * o.pga / m; o.onda = a;
    var h = "<rect width='" + n(o.w) + "' height='" + n(o.h) + "' fill='#cfeefb'/>", g = u * 0.35, w = (o.w - g) / 2;
    h += columna(0, w, o, "B", 760, a, o.sinTexto ? "" : "En roca", a / A * 7) + columna(w + g, w, o, o.clase, o.vs, b, o.sinTexto ? "" : "En tu suelo", b / A * 7);
    return svg(o, h + "<rect x='" + n(w) + "' width='" + n(g) + "' height='" + n(o.h) + "' fill='#fff'/>");
  }

  // ---------------------------------------------------------------- la sacudida
  function pueblo(o) {
    var u = o.letra || 14, i = Math.max(1, o.imm || 1), g = o.h * 0.72, a = Math.max(0, i - 3) * 1.5, amp = Math.max(0, i - 2) * o.h * 0.006, p = [], x;
    for (x = 0; x <= o.w; x += 6) p.push([x, g + Math.sin(x / o.h * 13) * amp]);
    var color = o.color || "#e4e3f1", h = "<rect width='" + n(o.w) + "' height='" + n(o.h) + "' fill='#cfeefb'/>";
    // Cerros
    h += "<path d='M0 " + n(o.h * 0.55) + "L" + n(o.w * 0.2) + " " + n(o.h * 0.26) + "L" + n(o.w * 0.4) + " " + n(o.h * 0.56) + "L" + n(o.w * 0.66) + " " + n(o.h * 0.2) + "L" + n(o.w) + " " + n(o.h * 0.58) + "V" + n(g + 20) + "H0Z' fill='#b6c8e6'/>";
    h += "<path d='" + camino(p.concat([[o.w, o.h], [0, o.h]]), true) + "' fill='" + color + "'/><path d='" + camino(p) + "' fill='none' stroke='" + T + "' stroke-width='" + n(u * 0.3) + "'/>";
    var t = Math.min(o.h * 0.3, o.w * 0.17), Y = function (f) { return g + Math.sin(o.w * f / o.h * 13) * amp; };
    function gr(f, dentro, s) { return "<g transform='translate(" + n(o.w * f) + " " + n(Y(f)) + ") skewX(" + n(a * s) + ")'>" + dentro + "</g>"; }
    function torre(w, al, c) { var v = "", r, k; for (r = 0; r < Math.floor(al / (w * 0.42)) - 0; r++) for (k = 0; k < 2; k++) v += "<rect x='" + n(-w * 0.32 + k * w * 0.38) + "' y='" + n(-al + w * 0.16 + r * w * 0.42) + "' width='" + n(w * 0.25) + "' height='" + n(w * 0.22) + "' fill='" + T + "'/>"; return "<rect x='" + n(-w / 2) + "' y='" + n(-al) + "' width='" + n(w) + "' height='" + n(al) + "' fill='" + c + "' stroke='" + T + "' stroke-width='" + n(t * 0.06) + "'/>" + v; }
    h += gr(0.12, "<path d='M0 0V" + n(-t * 0.6) + "' stroke='#7a5236' stroke-width='" + n(t * 0.14) + "'/><circle cy='" + n(-t * 0.85) + "' r='" + n(t * 0.4) + "' fill='#5fae4b' stroke='" + T + "' stroke-width='" + n(t * 0.06) + "'/>", 1.4) +
      casa(o.w * 0.31, Y(0.31), t, "#ffd84f", -a) + gr(0.5, torre(t * 0.8, t * 1.75, "#ffffff"), 1.1) + casa(o.w * 0.69, Y(0.69), t * 0.92, "#ffffff", a) +
      gr(0.88, "<path d='M" + n(-t * 0.36) + " 0V" + n(-t * 1.2) + "L0 " + n(-t * 1.75) + "L" + n(t * 0.36) + " " + n(-t * 1.2) + "V0Z' fill='#d3bdff' stroke='" + T + "' stroke-width='" + n(t * 0.06) + "' stroke-linejoin='round'/><path d='M" + n(-t * 0.14) + " 0V" + n(-t * 0.42) + "H" + n(t * 0.14) + "V0M0 " + n(-t * 1.95) + "V" + n(-t * 1.6) + "M" + n(-t * 0.1) + " " + n(-t * 1.85) + "H" + n(t * 0.1) + "' fill='" + T + "' stroke='" + T + "' stroke-width='" + n(t * 0.06) + "'/>", -1.2);
    if (i >= 4.5) [0.215, 0.405, 0.595, 0.785].forEach(function (f, j) { var X = o.w * f, y = g - t * (j === 1 || j === 2 ? 1.5 : 1.3), q = t * 0.16; h += "<path d='M" + n(X - q) + " " + n(y) + "l" + n(q * 0.7) + " " + n(-q) + "l" + n(q * 0.6) + " " + n(q * 1.6) + "l" + n(q * 0.7) + " " + n(-q) + "' fill='none' stroke='" + T + "' stroke-width='" + n(t * 0.055) + "' stroke-linecap='round' stroke-linejoin='round'/>"; });
    return svg(o, h);
  }

  // ---------------------------------------------------------------- el edificio
  /* o: pisos, sa (g), T (s), curva [[T, sa]], sinTexto */
  function edificio(o) {
    var u = o.letra || 14, g = o.h * 0.86, div = o.w * 0.43, alto = Math.min((g - u * 2.4) / Math.max(o.pisos, 3), o.h * 0.17), H = alto * o.pisos, w = Math.min(div * 0.5, o.h * 0.27), D = Math.min(div * 0.2, u * (0.4 + 2.2 * o.sa)), cx = div * 0.42;
    var h = "<rect width='" + n(o.w) + "' height='" + n(o.h) + "' fill='#cfeefb'/><rect y='" + n(g) + "' width='" + n(o.w) + "' height='" + n(o.h - g) + "' fill='#5fae4b'/>";
    function dx(y) { return D * Math.pow(y / H, 1.3); }
    h += "<rect x='" + n(cx - w / 2) + "' y='" + n(g - H) + "' width='" + n(w) + "' height='" + n(H) + "' fill='none' stroke='" + T + "' stroke-width='" + n(u * 0.12) + "' stroke-dasharray='" + n(u * 0.4) + " " + n(u * 0.3) + "' opacity='.6'/>";
    for (var i = 0; i < o.pisos; i++) {
      var y0 = i * alto, y1 = y0 + alto, a = dx(y0), b = dx(y1), P = [[cx - w / 2 + a, g - y0], [cx + w / 2 + a, g - y0], [cx + w / 2 + b, g - y1], [cx - w / 2 + b, g - y1]];
      h += "<path d='" + camino(P, true) + "' fill='" + (i % 2 ? "#ffffff" : "#dfe8ff") + "' stroke='" + T + "' stroke-width='" + n(Math.min(u * 0.16, alto * 0.12)) + "' stroke-linejoin='round'/>";
      for (var k = 0; k < 3; k++) h += "<rect x='" + n(cx - w * 0.36 + k * w * 0.27 + (a + b) / 2) + "' y='" + n(g - y1 + alto * 0.28) + "' width='" + n(w * 0.17) + "' height='" + n(alto * 0.42) + "' fill='" + T + "'/>";
    }
    // Curva de sacudida según el período, con el edificio marcado.
    var x0 = div + u * 1.2, x1 = o.w - u * 0.9, yb = g - u * 1.9, yt = u * 2.6, m = Math.max.apply(null, o.curva.map(function (q) { return q[1]; })), Tm = o.curva[o.curva.length - 1][0];
    h += "<rect x='" + n(div) + "' width='" + n(o.w - div) + "' height='" + n(o.h) + "' fill='#fff'/>";
    var X = function (t) { return x0 + t / Tm * (x1 - x0); }, Y = function (s) { return yb - s / m * (yb - yt); }, c = o.curva.map(function (q) { return [X(q[0]), Y(q[1])]; });
    h += "<path d='" + camino(c.concat([[x1, yb], [c[0][0], yb]]), true) + "' fill='#a9c3ff'/><path d='" + camino(c) + "' fill='none' stroke='" + T + "' stroke-width='" + n(u * 0.22) + "' stroke-linejoin='round'/><path d='M" + n(x0) + " " + n(yb) + "H" + n(x1) + "' stroke='" + T + "' stroke-width='" + n(u * 0.18) + "'/>";
    var px = X(Math.min(o.T, Tm)), py = Y(o.sa);
    h += "<path d='M" + n(px) + " " + n(yb) + "V" + n(py) + "' stroke='" + ROJO + "' stroke-width='" + n(u * 0.2) + "'/><circle cx='" + n(px) + "' cy='" + n(py) + "' r='" + n(u * 0.5) + "' fill='" + ROJO + "' stroke='" + T + "' stroke-width='" + n(u * 0.16) + "'/>";
    if (!o.sinTexto) h += letrero(x0, u * 1.4, u * 0.86, "Sacudida según la altura", { a: "start", halo: false }) + letrero(x0, yb + u * 1.25, u * 0.86, "bajos", { a: "start", halo: false, peso: 600 }) + letrero(x1, yb + u * 1.25, u * 0.86, "altos", { a: "end", halo: false, peso: 600 });
    return svg(o, h);
  }

  root.Dibujos = { mapa: mapa, donde: donde, cara: cara, corte: corte, suelo: suelo, pueblo: pueblo, edificio: edificio, km: km };
})(window);
