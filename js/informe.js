/* El informe del escenario. No calcula nada propio: ordena lo que ya dan las secciones.
   Solo entra lo que puso la persona, así que sale igual con un dato que con todos. */
/* global Escena, Dibujos, GEOM, ESC, GMPE, METODO */
(function () {
  "use strict";
  var E = window.Escena, $ = E.$, esc = E.esc, g3 = E.g3, km = Dibujos.km;
  var COLOR = { sismo: "#ff9a7b", magnitud: "#ffcf3f", lugar: "#7fd6c2", suelo: "#dcb489", sacudida: "#ff9dc0", edificio: "#a9c3ff" };
  function v(id) { return $(id).value.trim(); }
  function unir(l) { return l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l[l.length - 1] : l.join(""); }
  function toc(k) { return !!E.toc()[k]; }
  function hayDatos() { return ["sismo", "magnitud", "lugar", "suelo", "edificio"].some(toc); }
  function completo() { return toc("sismo") && toc("magnitud") && toc("lugar") && E.R() && !E.R().error && E.RES().length > 0; }
  function nombreSismo() {
    var s = E.S(), n = s.tipo === "cortical" ? "Falla " + E.falla().properties._nombre : s.tipo === "interfase" ? "Sismo bajo la costa" : "Sismo profundo";
    return n + (toc("magnitud") ? ", Mw " + s.mw.toFixed(1) : "");
  }
  function nombre() { return v("e-nombre") || (toc("sismo") ? nombreSismo() : toc("lugar") ? E.S().sitios.map(function (s) { return s.nombre; }).slice(0, 3).join(", ") : toc("magnitud") ? "Mw " + E.S().mw.toFixed(1) : "Escenario sísmico"); }
  function titulo() { return "Informe " + nombre(); }
  function cabecera() { return [["Quién lo hizo", v("e-autor")], ["Institución o curso", v("e-curso")], ["Fecha del informe", new Date().toLocaleDateString("es", { year: "numeric", month: "long", day: "numeric" })]].filter(function (z) { return z[1]; }); }
  function coord(x, p, m) { return Math.abs(x).toFixed(3) + "° " + (x < 0 ? m : p); }

  // Las referencias se toman de «Cómo se calcula», para no escribirlas dos veces.
  var REFS = null;
  function referencias(claves) {
    if (!REFS) { var t = document.createElement("template"); t.innerHTML = METODO.HTML; REFS = Array.from(t.content.querySelectorAll("ol:last-of-type li")).map(function (l) { return l.textContent.trim(); }); }
    return REFS.filter(function (r) { return Object.keys(claves).some(function (k) { return new RegExp("^" + k).test(r); }); });
  }
  var DE_MODELO = { ASB14: "Akkar", CY14: "Chiou, B. S.-J. y Youngs, R. R. \\(2014", Z06c: "Zhao", Z06i: "Zhao", Z06s: "Zhao", BCH: "Abrahamson", BCHs: "Abrahamson", M17: "Montalva", M17s: "Montalva" };

  function reunir() {
    var S = E.S(), R = E.R(), ok = completo(), refs = {}, sup = [], falta = [], revisar = [], c = S.tipo === "cortical", z = c ? E.cabida(S.mw) : null, bien = "";
    var F = window.Fichas;
    if (toc("sismo")) {
      if (c) {
        refs.Styron = 1;
        var l = F.supuestoFalla(), p = E.falla().properties;
        if (l.length) sup.push("La base GEM no dice " + l.join(" ni ") + " de la falla " + p._nombre + ". Se usa " + S.buz + "°" + (R && R.azBuz !== undefined && S.buz < 90 ? " hacia el " + E.hacia(R.azBuz) : "") + ".");
        if (GEOM.numeroGem(p.lower_seis_depth) === null) sup.push("La falla puede romperse entre " + km(S.ztop) + " y " + km(S.zbot) + " km de profundidad.");
      } else refs.Hayes = 1;
    }
    if (toc("magnitud") && S.tipo !== "intraplaca") { refs.Thingbaijam = 1; sup.push("La ruptura tiene el tamaño medio para esa magnitud (Thingbaijam y otros, 2017). Las reales varían."); }
    if (toc("sismo") && toc("magnitud")) {
      if (z) {
        var tope = E.mayorQueCabe();
        if (z.cabe) bien = "Un Mw " + S.mw.toFixed(1) + " cabe en la falla: necesita " + km(z.L) + " de sus " + km(z.largo) + " km.";
        else revisar.push("Un Mw " + S.mw.toFixed(1) + " no cabe en la falla " + E.falla().properties._nombre + ": necesita " + km(z.L) + " km y la traza mapeada mide " + km(z.largo) + ". El cálculo rompe la falla entera y mantiene la magnitud, así que falta " + Math.max(1, Math.round(100 * z.falta)) + " % del área." + (tope ? " La mayor que cabe entera es Mw " + tope.toFixed(1) + "." : "") + " Puede que el sismo rompa más de una falla, o que la magnitud sea demasiado grande.");
        if (z.cabe && S.centro !== 50) sup.push("La ruptura no está en el centro de la falla: se puso al " + S.centro + " % de su largo.");
        else if (z.cabe) sup.push("La ruptura está en el centro de la falla. Si estuviera más cerca o más lejos del lugar, la sacudida cambiaría.");
      }
      if (R && R.error) revisar.push(R.error);
      else if (R) R.avisos.forEach(function (t) { if (!/^La ruptura de Mw|^El recorte|^El ancho/.test(t)) revisar.push(t); });
      if (c) { refs.Kaklamanos = 1; refs.Scherbaum = 1; }
      if (S.tipo === "intraplaca") sup.push("El sismo se trata como un punto: la distancia se mide desde donde empieza.");
    }
    if (ok) {
      refs["Beauval, C., Marinière, J., Yepes"] = 1; refs.Worden = 1; refs.Pagani = 1;
      var w = E.pesos(), usados = GMPE.MODELOS[S.tipo].filter(function (m) { return w[m.id] > 0; }), iguales = usados.every(function (m) { return w[m.id] === w[usados[0].id]; });
      usados.forEach(function (m) { refs[DE_MODELO[m.id]] = 1; });
      sup.push("La sacudida combina " + (usados.length === 1 ? "un modelo" : usados.length + " modelos") + " (" + unir(usados.map(function (m) { return m.nombre; })) + ")" + (usados.length > 1 ? iguales ? ", todos con el mismo peso" : ", con los pesos que pusiste" : "") + ". Son los que usan Beauval y otros (2018) para Ecuador; se hicieron con datos de otros países.");
      if (!c) { refs["Beauval, C., Marinière, J., Laurendeau"] = 1; refs["Global Volcanism"] = 1; sup.push("Los sitios al este de los volcanes se calculan como trasarco, donde la sacudida baja más rápido."); }
      E.RES().forEach(function (o) { if (o.avisos.length) revisar.push(o.sitio.nombre + ", fuera de lo que cubre algún modelo. " + o.avisos.join("; ") + "."); });
      sup.push("La intensidad se saca de la aceleración con una relación hecha en California (Worden y otros, 2012).");
    }
    if (ok || toc("suelo")) {
      refs.Ministerio = 1;
      var est = S.sitios.filter(function (s) { return !s.medido; });
      if (!toc("suelo")) sup.push("No se eligió el suelo: se usa un Vs30 de " + S.sitios[0].vs30 + " m/s, entre firme y muy firme.");
      else if (est.length) sup.push("El Vs30 es una estimación" + (est.length < S.sitios.length ? " en " + unir(est.map(function (s) { return s.nombre; })) : "") + ". No se midió.");
      if (toc("suelo") && est.length) falta.push("Medir el Vs30 en el sitio.");
    }
    if (toc("edificio") && ok) { refs.Ministerio = 1; sup.push("El edificio es de hormigón armado sin muros, con 3 m por piso. Su período sale de T = 0.055·h^0.9 (NEC-SE-DS)."); }
    if (toc("lugar") && !toc("sismo")) refs.Styron = 1;
    if (!toc("sismo")) falta.push("Elegir la falla o el lugar donde empieza el sismo.");
    if (!toc("magnitud")) falta.push("Poner la magnitud.");
    if (!toc("lugar")) falta.push("Elegir el lugar donde quieres saber la sacudida.");
    if (!toc("suelo")) falta.push("Decir sobre qué suelo está.");
    return { S: S, R: R, ok: ok, z: z, bien: bien, refs: referencias(refs), sup: sup, falta: falta, revisar: revisar };
  }
  function lista(l) { return "<ul>" + l.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>"; }
  function seccion(t, h) { return h ? "<section><h3>" + t + "</h3>" + h + "</section>" : ""; }
  function rango(r) { return g3(r.p16) + " a " + g3(r.p84); }
  var CREDITO = "Fallas: GEM, Styron y Pagani (2020), CC BY-SA 4.0. Contorno: Natural Earth.";

  function datosSismo(q) {
    var S = q.S, R = q.R, l = [], c = S.tipo === "cortical", m = toc("magnitud") && R && !R.error;
    if (c) {
      l.push(["Falla", E.falla().properties._nombre + " (" + S.falla + ")"], ["Tipo", { R: "Inversa", N: "Normal", SS: "De rumbo" }[S.mec]], ["Largo mapeado", km(E.largo(E.falla())) + " km"], ["Inclinación", S.buz + "°" + (R && R.azBuz !== undefined && S.buz < 90 ? " al " + E.hacia(R.azBuz) : "")]);
      if (!toc("magnitud")) { var t = E.mayorQueCabe(); if (t) l.push(["Cabe entero hasta", "Mw " + t.toFixed(1)]); }
    } else l.push(["Tipo", S.tipo === "interfase" ? "Entre placas, bajo la costa" : "Dentro de la placa que se hunde"], ["Centro", coord(S.lat, "N", "S") + ", " + coord(S.lon, "E", "O")]);
    if (toc("magnitud")) l.push(["Magnitud", "Mw " + S.mw.toFixed(1)]);
    if (m && S.tipo !== "intraplaca") l.push(["Se rompen", km(R.L) + " × " + km(R.W) + " km"]);
    if (R && !R.error && (m || !c)) l.push(["Empieza a", km(R.hipo.z) + " km de profundidad"]);
    return l;
  }
  function dl(l) { return "<dl class='inf-med'>" + l.map(function (z) { return "<div><dt>" + z[0] + "</dt><dd>" + esc(z[1]) + "</dd></div>"; }).join("") + "</dl>"; }

  var PAPEL = 0; // ancho fijo de los dibujos al imprimir
  function letra(w) { return 14.5 * w / Math.max(280, Math.min(860, PAPEL || $("hoja").clientWidth - 40 || 700)); }
  function pintar() {
    var h = $("hoja"), hay = hayDatos(); ["n-pdf", "n-copiar"].forEach(function (id) { $(id).disabled = !hay; });
    if (!hay) { h.innerHTML = "<h2 class='inf-tit'>" + esc(v("e-nombre") || "Tu informe") + "</h2><p>Todavía no hay datos. Con elegir una falla o un lugar ya sale el informe.</p><p><button type='button' class='boton' data-volver>Elegir</button></p>"; return false; }
    var q = reunir(), S = q.S, R = q.R, RES = E.RES(), F = window.Fichas, cif = [], c = S.tipo === "cortical", valido = R && !R.error, m = null, cara = "";
    if (toc("magnitud")) cif.push(["magnitud", "Magnitud", S.mw.toFixed(1), "Mw"]);
    if (toc("sismo") && !toc("magnitud") && c && E.mayorQueCabe()) cif.push(["magnitud", "Cabe entero hasta", E.mayorQueCabe().toFixed(1), "Mw"]);
    if (q.ok) {
      // Con varios lugares, las cifras son las del que más se sacude.
      m = RES.slice().sort(function (a, b) { return b.imt.pga.res.p50 - a.imt.pga.res.p50; })[0];
      cif.push(["sacudida", "Intensidad en " + m.sitio.nombre, ESC.romano(m.mmi.p50), E.intensidad(m.mmi.p50)], ["suelo", "Aceleración", g3(m.imt.pga.res.p50), "g"], ["lugar", "Distancia", km(S.tipo === "intraplaca" ? m.d.rhipo : m.d.rrup), "km"]);
    } else if (toc("suelo")) cif.push(["suelo", "Vs30", String(S.sitios[0].vs30), "m/s"]);
    var W = 900, u = letra(W), mapa = "";
    if (toc("sismo") || toc("lugar")) {
      var p = [], si = toc("lugar") ? S.sitios : [];
      si.forEach(function (s) { p.push([s.lon, s.lat]); });
      if (toc("sismo")) { if (c) p = p.concat(E.falla().geometry.coordinates); else p.push([S.lon, S.lat]); if (valido && R.contorno) p = p.concat(R.contorno); }
      else F.cercanas(3).forEach(function (z) { p = p.concat(z.ft.geometry.coordinates); });
      var vs = toc("suelo") ? S.sitios[0].vs30 : S.vs30mapa;
      mapa = Dibujos.mapa({ w: W, h: PAPEL ? 370 : $("hoja").clientWidth > 620 ? 460 : 640, letra: u, fijo: true, puntos: p, minimo: c || !toc("sismo") ? 80 : 280, margen: q.ok ? 2.4 : 1.4, contorno: E.contorno(), fallas: c || !toc("sismo") ? F.trazas() : [], elegida: toc("sismo") && c ? S.falla : null, ruptura: toc("sismo") && toc("magnitud") ? F.ruptura() : null, sitios: si,
        imm: q.ok ? function (lon, lat) { return E.valorPunto(lon, lat, vs, "mmi", 0.5); } : null, celdas: 44, colores: E.colores, texto: q.ok ? "Mapa de la intensidad calculada, con la ruptura y los lugares" : "Mapa con las fallas y los lugares" });
      mapa = "<div class='inf-figura'>" + mapa + "</div><p class='nota'>" + (q.ok ? "Colores: intensidad más probable con Vs30 de " + vs + " m/s en todo el mapa. En rojo, lo que se rompe; el recuadro punteado es la ruptura vista desde arriba. " : "") + CREDITO + "</p>";
    }
    if (toc("sismo") && toc("magnitud") && valido) cara = "<div class='inf-figura'>" + (c ? Dibujos.cara(E.datosCara(q.z, W, 330, u)) : F.corte({ w: W, h: 330, letra: u })) + "</div><p class='nota'>" + (c ? "La falla vista de frente, a escala." + (q.z.cabe ? "" : " Lo punteado es la parte de la ruptura que no cabe.") : "Corte de oeste a este, a escala. La profundidad de la placa es la de Slab2; su grosor y el relieve son un esquema.") + "</p>";
    h.innerHTML = "<header><p class='inf-sub'>Informe de escenario sísmico</p><h2 class='inf-tit'>" + esc(nombre()) + "</h2><dl class='inf-datos'>" + cabecera().map(function (z) { return "<div><dt>" + z[0] + "</dt><dd>" + esc(z[1]) + "</dd></div>"; }).join("") + "</dl></header>" +
      (E.esEjemplo() ? "<p class='aviso'>Es el escenario de ejemplo que trae la página.</p>" : "") +
      (cif.length ? "<div class='inf-cifras'>" + cif.map(function (z) { return "<div style='--tono:" + COLOR[z[0]] + "'><span>" + esc(z[1]) + "</span><b" + (String(z[2]).length > 7 ? " class='largo'" : "") + ">" + z[2] + "<small> " + z[3] + "</small></b></div>"; }).join("") + "</div>" : "") +
      seccion(toc("sismo") ? "El sismo" : "El lugar", (toc("sismo") ? dl(datosSismo(q)) : "") + mapa) +
      seccion("Lo que se rompe", cara || (toc("magnitud") && !toc("sismo") ? "<p>En una falla inversa, un Mw " + S.mw.toFixed(1) + " rompe en promedio " + km(GEOM.tamano(S.mw, "R").L) + " km de largo por " + km(GEOM.tamano(S.mw, "R").W) + " de ancho.</p>" : "")) +
      seccion("Fallas cercanas", toc("lugar") && !toc("sismo") ? tablaCercanas() : "") +
      seccion("Cuánto se sacude", q.ok ? tablaSacudida(S, RES) : "") +
      seccion("El suelo", toc("suelo") && !q.ok ? "<p>Vs30 de " + S.sitios.map(function (s) { return s.vs30 + " m/s" + (toc("lugar") ? " en " + esc(s.nombre) : ""); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(", ") + (S.sitios[0].medido ? ", medido." : ", estimado.") + "</p>" : "") +
      seccion("El edificio", toc("edificio") && E.extra.pisos ? edificio(q, m, W, u) : "") +
      seccion("Según la altura y la distancia", q.ok ? "<div class='par-graficos'><div class='grafico-cont' id='n-espectro'></div><div class='grafico-cont' id='n-atenuacion'></div></div><p class='nota'>Arriba, la sacudida en " + esc(m.sitio.nombre) + " según el período: los edificios altos vibran con períodos largos. Abajo, cómo baja con la distancia. La franja es el 68\u00a0%.</p>" : "") +
      seccion("¿Cuadran los datos?", (q.bien ? "<p class='inf-bien'>" + esc(q.bien) + "</p>" : "") + q.revisar.map(function (t) { return "<p class='aviso'>" + esc(t) + "</p>"; }).join("")) +
      seccion("Notas", v("e-notas") ? "<p class='inf-notas'>" + esc(v("e-notas")) + "</p>" : "") +
      seccion("Qué se supuso", q.sup.length ? lista(q.sup) : "") + seccion("Qué falta", q.falta.length ? lista(q.falta) : "") +
      seccion("Referencias", q.refs.length ? "<ul class='referencias'>" + q.refs.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + "</ul>" : "") +
      "<p class='inf-pie'>Hecho con Escenario de sacudida sísmica. Responde qué pasaría si ocurre ese sismo; no dice si va a ocurrir ni cuándo. No reemplaza un estudio de peligro ni la norma NEC-15.</p>";
    if (q.ok) { var i = RES.indexOf(m); E.curvas($("n-espectro"), i, "espectro", PAPEL, PAPEL ? 270 : 320); E.curvas($("n-atenuacion"), i, "atenuacion", PAPEL, PAPEL ? 270 : 320); }
    return true;
  }
  function tablaCercanas() {
    return E.S().sitios.map(function (s) {
      var l = E.fallas().map(function (ft) { return [ft, E.distanciaTraza(ft, s.lon, s.lat)]; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 4);
      return "<div class='tabla' tabindex='0' role='region' aria-label='Fallas cerca de " + esc(s.nombre) + "'><table><thead><tr><th>Cerca de " + esc(s.nombre) + "</th><th>Código GEM</th><th class='num'>Distancia (km)</th><th class='num'>Largo (km)</th></tr></thead><tbody>" + l.map(function (z) { return "<tr><td>" + esc(z[0].properties._nombre) + "</td><td>" + esc(z[0].properties.catalog_id) + "</td><td class='num'>" + km(z[1]) + "</td><td class='num'>" + km(E.largo(z[0])) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    }).join("") + "<p class='nota'>Distancia en planta a la traza mapeada en la base GEM. No están todas las fallas.</p>";
  }
  function tablaSacudida(S, RES) {
    var pr = S.tipo === "intraplaca";
    return "<div class='tabla' tabindex='0' role='region' aria-label='Tabla, se desliza de lado'><table><thead><tr><th>Lugar</th><th>Intensidad</th><th class='num'>Aceleración (g)</th><th class='num'>68\u00a0%</th><th class='num'>Distancia (km)</th><th class='num'>Vs30 (m/s)</th></tr></thead><tbody>" + RES.map(function (o) {
      var p = o.imt.pga.res;
      return "<tr><td>" + esc(o.sitio.nombre) + "</td><td>" + E.chip(o.mmi.p50) + " " + E.intensidad(o.mmi.p50) + "</td><td class='num'><b>" + g3(p.p50) + "</b></td><td class='num'>" + rango(p) + "</td><td class='num'>" + km(pr ? o.d.rhipo : o.d.rrup) + "</td><td class='num'>" + o.sitio.vs30 + (o.sitio.medido ? "" : " *") + "</td></tr>";
    }).join("") + "</tbody></table></div><p class='nota'>" + (RES.some(function (o) { return !o.sitio.medido; }) ? "* Estimado. " : "") + "Distancia en línea recta hasta " + (pr ? "donde empieza el sismo" : "la parte más cercana de la ruptura") + ".</p>" +
      "<div class='tabla' tabindex='0' role='region' aria-label='Tabla, se desliza de lado'><table><thead><tr><th>Probabilidad de pasar de</th>" + RES[0].exc.map(function (e) { return "<th class='num'>" + e[0] + " g</th>"; }).join("") + "</tr></thead><tbody>" + RES.map(function (o) { return "<tr><td>" + esc(o.sitio.nombre) + "</td>" + o.exc.map(function (e) { return "<td class='num'>" + E.pct(e[1]) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div><p class='nota'>Si ocurre este sismo.</p>";
  }
  function edificio(q, m, W, u) {
    var n = E.extra.pisos, T = E.periodo(n);
    if (!q.ok) return "<p>" + n + (n === 1 ? " piso" : " pisos") + ", con un período de unos " + T.toFixed(2) + " s. Para saber cuánto se sacude faltan el sismo, la magnitud y el lugar.</p>";
    var sa = E.espectral(m, T), c = []; for (var i = 1; i <= 20; i++) c.push([E.periodo(i), E.espectral(m, E.periodo(i)).p50]);
    return "<div class='inf-figura'>" + Dibujos.edificio({ w: W, h: 330, letra: u, pisos: n, T: T, sa: sa.p50, curva: c, texto: "Edificio de " + n + " pisos" }) + "</div><div class='inf-res'><p>" + n + (n === 1 ? " piso" : " pisos") + " en " + esc(m.sitio.nombre) + "<small>Período de " + T.toFixed(2) + " s. 68\u00a0%: " + rango(sa) + " g.</small></p><p class='inf-val'><b>" + g3(sa.p50) + "</b> g</p></div><p class='nota'>Aceleración espectral elástica con 5 % de amortiguamiento. No es la de diseño.</p>";
  }

  function comoTexto() {
    var q = reunir(), S = q.S, l = [titulo()].concat(cabecera().map(function (z) { return z[0] + ": " + z[1]; }));
    if (E.esEjemplo()) l.push("Es el escenario de ejemplo que trae la página.");
    l.push("");
    if (toc("sismo")) datosSismo(q).forEach(function (z) { l.push(z[0] + ": " + z[1]); }); else if (toc("magnitud")) l.push("Magnitud: Mw " + S.mw.toFixed(1));
    if (q.ok) E.RES().forEach(function (o) {
      l.push(o.sitio.nombre + ": intensidad " + ESC.romano(o.mmi.p50) + " (" + E.intensidad(o.mmi.p50) + "), aceleración " + g3(o.imt.pga.res.p50) + " g (68\u00a0%: " + rango(o.imt.pga.res) + "), a " + km(S.tipo === "intraplaca" ? o.d.rhipo : o.d.rrup) + " km, Vs30 " + o.sitio.vs30 + " m/s " + (o.sitio.medido ? "medido" : "estimado"));
      if (toc("edificio") && E.extra.pisos) l.push("  " + E.extra.pisos + (E.extra.pisos === 1 ? " piso" : " pisos") + ": " + g3(E.espectral(o, E.periodo(E.extra.pisos)).p50) + " g");
    });
    else if (toc("lugar")) S.sitios.forEach(function (s) {
      l.push(s.nombre + ": " + coord(s.lat, "N", "S") + ", " + coord(s.lon, "E", "O"));
      if (!toc("sismo")) E.fallas().map(function (ft) { return [ft, E.distanciaTraza(ft, s.lon, s.lat)]; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 4).forEach(function (z) { l.push("  Falla " + z[0].properties._nombre + " (" + z[0].properties.catalog_id + "), a " + km(z[1]) + " km"); });
    });
    if (toc("suelo") && !q.ok) l.push("Vs30: " + S.sitios[0].vs30 + " m/s");
    [["¿CUADRAN LOS DATOS?", (q.bien ? [q.bien] : []).concat(q.revisar)], ["NOTAS", v("e-notas") ? [v("e-notas")] : []], ["QUÉ SE SUPUSO", q.sup], ["QUÉ FALTA", q.falta], ["REFERENCIAS", q.refs]].forEach(function (s) {
      if (s[1].length) l = l.concat(["", s[0]], s[1].map(function (t) { return "- " + t; }));
    });
    l.push("", "Responde qué pasaría si ocurre ese sismo; no dice si va a ocurrir ni cuándo. No reemplaza un estudio de peligro ni la norma NEC-15.");
    return l.join("\n");
  }
  function abrir(sinPaso) { E.vista("informe", "informe", sinPaso); pintar(); }
  function repinta() { if (document.body.dataset.vista === "informe") pintar(); }
  document.addEventListener("cambio", repinta);
  $("v-informe").addEventListener("click", function () { abrir(); });
  $("hoja").addEventListener("click", function (ev) { if (ev.target.closest("[data-volver]")) E.vista("inicio", "inicio"); });
  function imprimir() { if (!E.slab() || !hayDatos()) return E.aviso("Todavía no hay datos para el informe."); if (document.body.dataset.vista !== "informe") abrir(); window.print(); }
  $("n-pdf").addEventListener("click", imprimir); $("x-pdf").addEventListener("click", imprimir);
  $("n-copiar").addEventListener("click", function () {
    var t = comoTexto();
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { E.aviso("Informe copiado."); }, function () { window.prompt("Copia el informe:", t); });
  });
  var ancho = window.innerWidth;
  window.addEventListener("resize", function () { if (window.innerWidth !== ancho) { ancho = window.innerWidth; repinta(); } });
  // Cualquier impresión sale como informe, con los dibujos al ancho de la hoja.
  var antes = null;
  window.addEventListener("beforeprint", function () { if (antes !== null || !E.slab()) return; PAPEL = 720; var ok = pintar(); PAPEL = 0; if (!ok) return; antes = document.title; document.title = titulo(); document.body.classList.add("imprime"); });
  window.addEventListener("afterprint", function () { if (antes === null) return; document.title = antes; antes = null; document.body.classList.remove("imprime"); repinta(); });
  window.Informe = { abrir: abrir, pintar: pintar, texto: comoTexto, titulo: titulo, reunir: reunir, hayDatos: hayDatos, unir: unir, COLOR: COLOR };
})();
