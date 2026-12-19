/* Interfaz del escenario de sacudida sísmica. Cálculos en gmpe.js, geometria.js y escenario.js. */
(function () {
  "use strict";
  var GM = window.GMPE, GE = window.GEOM, ES = window.ESC, GR = window.Graficos;
  var CLAVE = "escenario-sismico-v1";

  // ---------------------------------------------------------------- utilidades
  function $(id) { return document.getElementById(id); }
  function num(id) {
    var v = parseFloat(String($(id).value).replace(",", "."));
    return isFinite(v) ? v : NaN;
  }
  function f(x, d) { return (x === null || x === undefined || !isFinite(x)) ? "—" : x.toFixed(d); }
  function g3(x) {
    if (!isFinite(x)) return "—";
    if (x >= 1) return x.toFixed(2);
    if (x >= 0.1) return x.toFixed(2);
    if (x >= 0.01) return x.toFixed(3);
    return x.toPrecision(2);
  }
  function pct(p) {
    if (!isFinite(p)) return "—";
    var v = p * 100;
    if (v < 0.1) return "< 0.1 %";
    if (v > 99.9) return "> 99.9 %";
    return (v < 10 ? v.toFixed(1) : v.toFixed(0)) + " %";
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function nota(txt) {
    var n = $("i-nota");
    n.textContent = txt; n.classList.toggle("oculta", !txt);
    if (txt) setTimeout(function () { if (n.textContent === txt) { n.textContent = ""; n.classList.add("oculta"); } }, 4000);
  }
  var RUMBO_ES = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
  function brujula(az) { return RUMBO_ES[Math.round(((az % 360) + 360) % 360 / 45) % 8]; }

  // ---------------------------------------------------------------- pestañas
  function abrir(panel) {
    document.querySelectorAll(".pestanas button").forEach(function (x) {
      var activo = x.dataset.panel === panel;
      x.classList.toggle("activa", activo);
      x.setAttribute("aria-selected", activo ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach(function (x) { x.classList.toggle("activo", x.id === panel); });
    if (history.replaceState) history.replaceState(null, "", location.pathname + location.search + "#" + panel);
    if (panel === "escenario" && mapa) setTimeout(function () { mapa.invalidateSize(); }, 50);
    if (panel === "espectro") graficos();
    if (panel === "metodologia" && window.METODO && !$("metodo").dataset.listo) {
      window.METODO.render($("metodo")); $("metodo").dataset.listo = "1";
    }
  }
  document.querySelectorAll(".pestanas button").forEach(function (b) {
    b.addEventListener("click", function () { abrir(b.dataset.panel); });
  });

  // ---------------------------------------------------------------- estado
  var INICIAL = {
    tipo: "cortical", mw: 6.5, falla: "ATA_148", mec: "R", buz: 40, lado: "d", ztop: 0, zbot: 20, centro: 50,
    lon: -80.1, lat: 0.2, prof: 150, itop: 5, ibot: 45,
    sitios: [
      { nombre: "Tena", lon: -77.8129, lat: -0.9938, vs30: 360, trasarco: "auto" },
      { nombre: "Archidona", lon: -77.8081, lat: -0.9101, vs30: 360, trasarco: "auto" }
    ],
    pesos: {}, medida: "pga", perc: "0.5", vs30mapa: 360, medido: false
  };
  var S = JSON.parse(JSON.stringify(INICIAL));

  function leerGuardado() {
    try {
      var g = JSON.parse(localStorage.getItem(CLAVE) || "null");
      if (g && typeof g === "object") for (var k in INICIAL) if (g[k] !== undefined) S[k] = g[k];
    } catch (e) { /* sin almacenamiento */ }
    // Parámetros en el enlace (?mw=7.1&tipo=cortical&falla=ATA_148 ...)
    var q = new URLSearchParams(location.search);
    ["tipo", "falla", "mec", "lado", "medida", "perc"].forEach(function (k) { if (q.has(k)) S[k] = q.get(k); });
    ["mw", "buz", "ztop", "zbot", "centro", "lon", "lat", "prof", "itop", "ibot"].forEach(function (k) {
      if (q.has(k) && isFinite(parseFloat(q.get(k)))) S[k] = parseFloat(q.get(k));
    });
    if (q.has("sitios")) {
      var ss = q.get("sitios").split(";").map(function (t) {
        var p = t.split(",");
        return { nombre: p[0] || "Sitio", lon: +p[1], lat: +p[2], vs30: +(p[3] || 360), trasarco: p[4] || "auto" };
      }).filter(function (s) { return isFinite(s.lon) && isFinite(s.lat); });
      if (ss.length) S.sitios = ss;
    }
    if (!GM.MODELOS[S.tipo]) S.tipo = "cortical";
  }
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(S)); } catch (e) { /* nada */ } }

  function enlace() {
    var q = new URLSearchParams();
    q.set("tipo", S.tipo); q.set("mw", S.mw);
    if (S.tipo === "cortical") {
      ["falla", "mec", "buz", "lado", "ztop", "zbot", "centro"].forEach(function (k) { q.set(k, S[k]); });
    } else {
      q.set("lon", S.lon); q.set("lat", S.lat);
      if (S.tipo === "intraplaca") q.set("prof", S.prof); else { q.set("itop", S.itop); q.set("ibot", S.ibot); }
    }
    q.set("sitios", S.sitios.map(function (s) {
      return [s.nombre.replace(/[;,]/g, " "), s.lon.toFixed(4), s.lat.toFixed(4), s.vs30, s.trasarco].join(",");
    }).join(";"));
    return location.origin + location.pathname + "?" + q.toString();
  }

  // ---------------------------------------------------------------- datos
  var FALLAS = [], FALLA_ID = {}, SLAB = null;

  function cargarDatos() {
    return Promise.all([
      fetch("data/fallas_gem_ecuador.geojson").then(function (r) { return r.json(); }),
      fetch("data/slab2_ecuador.json").then(function (r) { return r.json(); })
    ]).then(function (res) {
      FALLAS = res[0].features.filter(function (ft) { return ft.geometry && ft.geometry.coordinates.length > 1; });
      FALLAS.forEach(function (ft) {
        var p = ft.properties;
        p._nombre = p.name ? p.name.replace(/_/g, " ").replace(/\s+FAULT$/i, "").replace(/\bFAULT\b/i, "").trim() : "Sin nombre";
        p._nombre = p._nombre.charAt(0) + p._nombre.slice(1).toLowerCase();
        FALLA_ID[p.catalog_id] = ft;
      });
      SLAB = res[1].grilla;
    });
  }

  function etiquetaFalla(ft) {
    var p = ft.properties;
    var L = GE.largoPolilinea(ft.geometry.coordinates.map((function () {
      var pr = GE.proyeccion(ft.geometry.coordinates[0][0], ft.geometry.coordinates[0][1]);
      return function (c) { return pr.xy(c[0], c[1]); };
    })())).L;
    return p._nombre + " (" + p.catalog_id + ", " + L.toFixed(0) + " km)";
  }

  // Al elegir una falla se toman sus parámetros de la base GEM cuando existen.
  function aplicarFalla(id) {
    var ft = FALLA_ID[id];
    if (!ft) return;
    var p = ft.properties;
    S.falla = id;
    S.mec = GE.mecanismoGem(p.slip_type);
    var buz = GE.numeroGem(p.average_dip);
    S.buz = buz ? buz : GE.BUZ_DEFECTO[S.mec];
    var zt = GE.numeroGem(p.upper_seis_depth), zb = GE.numeroGem(p.lower_seis_depth);
    S.ztop = zt !== null ? zt : 0; S.zbot = zb ? zb : 20;
    S.centro = 50;
    var dd = p.dip_dir && GE.BRUJULA[p.dip_dir] !== undefined ? GE.BRUJULA[p.dip_dir] : null;
    if (dd !== null) {
      var c = ft.geometry.coordinates, pr = GE.proyeccion(c[0][0], c[0][1]);
      var rumbo = GE.azimut(pr.xy(c[0][0], c[0][1]), pr.xy(c[c.length - 1][0], c[c.length - 1][1]));
      var difD = Math.abs((((rumbo + 90 - dd) % 360) + 540) % 360 - 180);
      S.lado = difD <= 90 ? "d" : "i";
    } else S.lado = "d";
  }

  // ---------------------------------------------------------------- formulario
  function llenarFormulario() {
    $("f-tipo").value = S.tipo; $("f-mw").value = S.mw;
    $("f-falla").value = S.falla; $("f-mec").value = S.mec; $("f-buz").value = S.buz; $("f-lado").value = S.lado;
    $("f-ztop").value = S.ztop; $("f-zbot").value = S.zbot; $("f-centro").value = S.centro;
    $("f-lon").value = S.lon; $("f-lat").value = S.lat; $("f-prof").value = S.prof;
    $("f-itop").value = S.itop; $("f-ibot").value = S.ibot;
    $("o-medida").value = S.medida; $("o-perc").value = S.perc; $("o-vs30").value = S.vs30mapa; $("o-medido").checked = !!S.medido;
    visibilidad(); pintarPesos(); pintarSitios(); etiquetasLado();
  }

  function visibilidad() {
    var c = S.tipo === "cortical";
    $("b-cortical").classList.toggle("oculto", !c);
    $("b-punto").classList.toggle("oculto", c);
    $("c-prof").classList.toggle("oculto", S.tipo !== "intraplaca");
    $("b-franja").classList.toggle("oculto", S.tipo !== "interfase");
    $("f-punto-nota").textContent = S.tipo === "interfase"
      ? "Toca el mapa y usa «Mover la fuente aquí» para cambiar el centro de la ruptura sobre la placa."
      : "Toca el mapa y usa «Mover la fuente aquí» para cambiar el epicentro. La profundidad se propone 10 km por debajo del techo de la placa.";
    var op = $("o-medida").querySelector("option[value=pgv]");
    if (c && !op) { op = document.createElement("option"); op.value = "pgv"; op.textContent = "PGV"; $("o-medida").appendChild(op); }
    if (!c && op) { op.remove(); if (S.medida === "pgv") S.medida = "pga"; }
  }

  function etiquetasLado() {
    var ft = FALLA_ID[S.falla];
    if (!ft) return;
    var c = ft.geometry.coordinates, pr = GE.proyeccion(c[0][0], c[0][1]);
    var rumbo = GE.azimut(pr.xy(c[0][0], c[0][1]), pr.xy(c[c.length - 1][0], c[c.length - 1][1]));
    $("f-lado").options[0].textContent = "Al " + brujula(rumbo + 90);
    $("f-lado").options[1].textContent = "Al " + brujula(rumbo - 90);
  }

  function pintarPesos() {
    var cont = $("o-pesos");
    cont.innerHTML = GM.MODELOS[S.tipo].map(function (m) {
      var w = S.pesos[m.id] !== undefined ? S.pesos[m.id] : 1;
      return "<label class='campo'>" + esc(m.nombre) + "<input type='number' min='0' max='10' step='0.1' data-peso='" + m.id + "' value='" + w + "'></label>";
    }).join("");
  }

  // Clases de la NEC-15 (NEC-SE-DS, tabla 2). Valor representativo: el límite
  // inferior para A, el punto medio para B, C y D, y 150 m/s para E.
  var CLASES_NEC = [["A", 1500, "A · roca competente (≥ 1500)"], ["B", 1130, "B · roca de rigidez media (760–1500)"], ["C", 560, "C · suelo muy denso o roca blanda (360–760)"],
    ["D", 270, "D · suelo rígido (180–360)"], ["E", 150, "E · suelo blando (< 180)"]];
  function pintarSitios() {
    $("s-lista").innerHTML = S.sitios.map(function (s, i) {
      var opciones = "<option value=''>Clase NEC-15…</option>" + CLASES_NEC.map(function (c) {
        return "<option value='" + c[1] + "'>" + c[2] + "</option>";
      }).join("");
      return "<div class='sitio' data-i='" + i + "'>" +
        "<div class='sitio-cab'><input type='text' data-k='nombre' value='" + esc(s.nombre) + "' aria-label='Nombre del sitio'>" +
        (S.sitios.length > 1 ? "<button type='button' class='boton suave mini' data-quitar='" + i + "'>Quitar</button>" : "") + "</div>" +
        "<div class='fila'>" +
        "<label class='campo'>Longitud<input type='number' step='0.0001' data-k='lon' value='" + s.lon + "'></label>" +
        "<label class='campo'>Latitud<input type='number' step='0.0001' data-k='lat' value='" + s.lat + "'></label>" +
        "</div><div class='fila'>" +
        "<label class='campo'>Vs30 (m/s)<input type='number' min='150' max='1500' step='10' data-k='vs30' value='" + s.vs30 + "'></label>" +
        "<label class='campo'>Clase de suelo<select data-clase='" + i + "'>" + opciones + "</select></label>" +
        "</div><div class='fila'>" +
        "<label class='campo'>Lado del arco volcánico<select data-k='trasarco'>" +
        "<option value='auto'" + (s.trasarco === "auto" ? " selected" : "") + ">Automático</option>" +
        "<option value='si'" + (s.trasarco === "si" ? " selected" : "") + ">Trasarco (oriente)</option>" +
        "<option value='no'" + (s.trasarco === "no" ? " selected" : "") + ">Antearco</option></select></label>" +
        "</div></div>";
    }).join("");
  }

  function leerFormulario() {
    S.tipo = $("f-tipo").value;
    var mw = num("f-mw"); if (isFinite(mw)) S.mw = Math.max(4, Math.min(9.5, mw));
    S.mec = $("f-mec").value; S.lado = $("f-lado").value;
    ["buz", "ztop", "zbot", "centro", "lon", "lat", "prof", "itop", "ibot"].forEach(function (k) {
      var v = num("f-" + k); if (isFinite(v)) S[k] = v;
    });
    S.medida = $("o-medida").value; S.perc = $("o-perc").value;
    var v = num("o-vs30"); if (isFinite(v)) S.vs30mapa = Math.max(150, Math.min(1500, v));
    S.medido = $("o-medido").checked;
  }

  // ---------------------------------------------------------------- cálculo
  var R = null, RES = [];

  function construirRuptura() {
    if (S.tipo === "cortical") {
      var ft = FALLA_ID[S.falla];
      if (!ft) return { error: "Elige una falla." };
      return GE.rupturaCortical({
        traza: ft.geometry.coordinates, mw: S.mw, mec: S.mec, buz: S.buz, buzaDerecha: S.lado !== "i",
        ztop: S.ztop, zbot: S.zbot, centro: S.centro / 100
      });
    }
    if (S.tipo === "interfase") {
      return GE.rupturaInterfase({ lon: S.lon, lat: S.lat, mw: S.mw, ztop: S.itop, zbot: S.ibot, grilla: SLAB });
    }
    var r = GE.fuentePuntual({ lon: S.lon, lat: S.lat, z: S.prof });
    var zs = GE.profundidadSlab(SLAB, S.lon, S.lat);
    if (zs !== null && S.prof < zs) r.avisos.push("El hipocentro está por encima del techo de la placa (" + zs.toFixed(0) + " km): no sería un sismo intraplaca.");
    if (zs === null) r.avisos.push("No hay datos de la placa (Slab2) bajo ese punto.");
    if (S.mw >= 7.3) r.avisos.push("Se trata como fuente puntual; para Mw ≥ 7.3 el tamaño de la ruptura hace que la distancia real al sitio pueda ser menor.");
    return r;
  }

  function trasarco(s) {
    if (s.trasarco === "si") return true;
    if (s.trasarco === "no") return false;
    return GE.esTrasarco(SLAB, s.lon, s.lat);
  }

  function contexto(r, d, vs30, ta) {
    return {
      mag: S.mw, rake: r.rake, dip: r.buz, ztor: r.ztor, hipo: r.hipo.z,
      rjb: d.rjb, rrup: d.rrup, rx: d.rx, rhipo: d.rhipo,
      vs30: vs30, vs30medido: !!S.medido, trasarco: ta
    };
  }

  function pesos() {
    var p = {};
    GM.MODELOS[S.tipo].forEach(function (m) { p[m.id] = S.pesos[m.id] !== undefined ? +S.pesos[m.id] : 1; });
    return p;
  }

  function evaluarSitio(s) {
    var d = GE.distancias(R, s.lon, s.lat), ta = trasarco(s);
    var ctx = contexto(R, d, s.vs30, ta), w = pesos();
    var o = { sitio: s, d: d, ctx: ctx, ta: ta, imt: {} };
    ["pga", "0.2", "1"].concat(S.tipo === "cortical" ? ["pgv"] : []).forEach(function (imt) {
      var comps = ES.evaluar(S.tipo, ctx, imt, w);
      o.imt[imt] = { comps: comps, res: ES.resumen(comps) };
    });
    var pga = o.imt.pga;
    o.mmi = { p50: ES.mmi("pga", pga.res.p50), p16: ES.mmi("pga", pga.res.p16), p84: ES.mmi("pga", pga.res.p84) };
    if (o.imt.pgv) o.mmiPgv = ES.mmi("pgv", o.imt.pgv.res.p50);
    o.exc = [0.05, 0.1, 0.2, 0.4].map(function (x) { return [x, ES.excedencia(pga.comps, x)]; });
    o.avisos = [];
    GM.MODELOS[S.tipo].forEach(function (m) {
      var fr = ES.fueraDeRango(m.id, ctx);
      if (fr.length) o.avisos.push(m.corto + ": " + fr.join(", "));
    });
    return o;
  }

  function calcular() {
    if (!SLAB) return;
    R = construirRuptura();
    pintarRuptura();
    if (R.error) {
      $("r-sitios").innerHTML = "<p class='error'>" + esc(R.error) + "</p>";
      RES = []; capaMalla(null); return;
    }
    RES = S.sitios.map(evaluarSitio);
    pintarResultados();
    pintarMapa();
    programarMalla();
    if ($("espectro").classList.contains("activo")) graficos();
    guardar();
  }

  // ---------------------------------------------------------------- resultados
  var COLORES_MMI = ["#ffffff", "#bfccff", "#a0e6ff", "#80ffff", "#7aff93", "#ffff00", "#ffc800", "#ff9100", "#ff0000", "#c80000"];
  function chipMmi(m) {
    var i = Math.max(1, Math.min(10, Math.round(m)));
    return "<span class='barra-mmi' style='background:" + COLORES_MMI[i - 1] + "'>" + ES.romano(m) + "</span>";
  }

  function pintarRuptura() {
    var c = $("f-ruptura"), av = $("f-avisos");
    if (R.error) { c.innerHTML = ""; av.innerHTML = "<p class='aviso'>" + esc(R.error) + "</p>"; return; }
    var h = "";
    if (R.tipo !== "intraplaca") {
      h += "<div class='cifra'><span>Largo × ancho</span><b>" + f(R.L, 0) + " × " + f(R.W, 0) + " <small>km</small></b></div>";
      h += "<div class='cifra'><span>Techo de la ruptura</span><b>" + f(R.ztor, 1) + " <small>km</small></b></div>";
      h += "<div class='cifra'><span>Hipocentro</span><b>" + f(R.hipo.z, 1) + " <small>km</small></b></div>";
    } else {
      h += "<div class='cifra'><span>Hipocentro</span><b>" + f(R.hipo.z, 0) + " <small>km</small></b></div>";
      var zs = GE.profundidadSlab(SLAB, S.lon, S.lat);
      h += "<div class='cifra'><span>Techo de la placa</span><b>" + (zs === null ? "—" : f(zs, 0)) + " <small>km</small></b></div>";
    }
    c.innerHTML = h;
    av.innerHTML = R.avisos.map(function (a) { return "<p class='aviso'>" + esc(a) + "</p>"; }).join("");
  }

  var ETQ_IMT = { pga: "PGA (g)", "0.2": "SA 0.2 s (g)", "1": "SA 1.0 s (g)", pgv: "PGV (cm/s)" };
  function pintarResultados() {
    var dEtq = S.tipo === "intraplaca" ? "Rhipo" : "Rrup";
    $("r-sitios").innerHTML = RES.map(function (o) {
      var p = o.imt.pga.res, dUsada = S.tipo === "intraplaca" ? o.d.rhipo : o.d.rrup;
      var h = "<div class='res-sitio'><h3>" + esc(o.sitio.nombre) + "</h3>";
      h += "<div class='cifras'>" +
        "<div class='cifra destacada'><span>PGA (mediana)</span><b>" + g3(p.p50) + " <small>g</small></b><small>68 %: " + g3(p.p16) + " – " + g3(p.p84) + " g</small></div>" +
        "<div class='cifra'><span>Intensidad (IMM)</span><b>" + chipMmi(o.mmi.p50) + " <small>" + f(o.mmi.p50, 1) + "</small></b><small>" + ES.descripcion(o.mmi.p50) + "; 68 %: " + f(o.mmi.p16, 1) + "–" + f(o.mmi.p84, 1) + "</small></div>" +
        "<div class='cifra'><span>Distancia (" + dEtq + ")</span><b>" + f(dUsada, 0) + " <small>km</small></b><small>Rjb " + f(o.d.rjb, 0) + " km" + (S.tipo !== "cortical" ? (o.ta ? " · trasarco" : " · antearco") : "") + "</small></div>" +
        "</div>";
      h += "<p class='nota prob'>Probabilidad de superar, con este sismo: " + o.exc.map(function (e) {
        return "<b>" + e[0] + " g</b> " + pct(e[1]);
      }).join(" · ") + "</p>";
      var imts = ["pga", "0.2", "1", "pgv"].filter(function (k) { return o.imt[k]; });
      h += "<div class='tabla'><table><thead><tr><th>Modelo</th><th>Peso</th>" + imts.map(function (k) { return "<th>" + ETQ_IMT[k] + "</th>"; }).join("") + "<th>σ (ln PGA)</th></tr></thead><tbody>";
      o.imt.pga.comps.forEach(function (c, j) {
        h += "<tr><td>" + esc(c.nombre) + "</td><td>" + f(c.w, 2) + "</td>" + imts.map(function (k) {
          var cc = o.imt[k].comps.filter(function (x) { return x.id === c.id; })[0];
          return "<td>" + (cc ? (k === "pgv" ? f(Math.exp(cc.mu), 1) : g3(Math.exp(cc.mu))) : "—") + "</td>";
        }).join("") + "<td>" + f(c.sigma, 2) + "</td></tr>";
      });
      h += "<tr><th>Mezcla, mediana (16–84)</th><th>1</th>" + imts.map(function (k) {
        var r = o.imt[k].res, fx = k === "pgv" ? function (x) { return f(x, 1); } : g3;
        return "<th>" + fx(r.p50) + " <small>(" + fx(r.p16) + "–" + fx(r.p84) + ")</small></th>";
      }).join("") + "<th></th></tr>";
      h += "</tbody></table></div>";
      if (o.mmiPgv) h += "<p class='nota'>Intensidad a partir de la PGV (mezcla de ASB14 y CY14): " + f(o.mmiPgv, 1) + " (" + ES.romano(o.mmiPgv) + ").</p>";
      if (o.avisos.length) h += "<p class='aviso'>Fuera del rango de los datos de algún modelo: " + esc(o.avisos.join("; ")) + ".</p>";
      return h + "</div>";
    }).join("");
  }

  // ---------------------------------------------------------------- mapa
  var mapa = null, capaFallas = null, capaRuptura = null, capaSitios = null, capaImg = null, leyenda = null, modoSitio = false;

  function iniciarMapa() {
    mapa = L.map("mapa", { zoomControl: true, preferCanvas: true }).setView([-1.2, -78.4], 7);
    var bases = {
      "OpenStreetMap": L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; colaboradores de OpenStreetMap" }),
      "Topográfico (OpenTopoMap)": L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "Mapa &copy; OpenTopoMap (CC-BY-SA), datos &copy; OpenStreetMap" }),
      "Satélite (Esri)": L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imágenes &copy; Esri, Maxar, Earthstar Geographics" })
    };
    bases["Topográfico (OpenTopoMap)"].addTo(mapa);
    mapa.createPane("malla"); mapa.getPane("malla").style.zIndex = 350; mapa.getPane("malla").style.pointerEvents = "none";
    capaFallas = L.geoJSON({ type: "FeatureCollection", features: FALLAS }, {
      style: estiloFalla,
      onEachFeature: function (ft, capa) {
        capa.bindTooltip(esc(ft.properties._nombre), { sticky: true });
        capa.on("click", function (e) {
          L.DomEvent.stopPropagation(e);
          if (modoSitio) { agregarSitio(e.latlng); return; }
          if (S.tipo !== "cortical") { popupPunto(e.latlng); return; }
          aplicarFalla(ft.properties.catalog_id); llenarFormulario(); calcular(); encuadrar();
        });
      }
    }).addTo(mapa);
    capaRuptura = L.layerGroup().addTo(mapa);
    capaSitios = L.layerGroup().addTo(mapa);
    L.control.layers(bases, { "Fallas GEM": capaFallas }, { collapsed: true }).addTo(mapa);
    L.control.scale({ imperial: false }).addTo(mapa);
    leyenda = L.control({ position: "bottomright" });
    leyenda.onAdd = function () { var d = L.DomUtil.create("div", "leyenda-mapa"); d.id = "leyenda"; return d; };
    leyenda.addTo(mapa);
    mapa.on("click", function (e) {
      if (modoSitio) { agregarSitio(e.latlng); return; }
      popupPunto(e.latlng);
    });
  }

  function estiloFalla(ft) {
    var sel = S.tipo === "cortical" && ft.properties.catalog_id === S.falla;
    return { color: sel ? "#9a4a17" : "#5b4636", weight: sel ? 3 : 1.4, opacity: sel ? 0.95 : 0.6 };
  }

  function pintarMapa() {
    capaFallas.setStyle(estiloFalla);
    capaRuptura.clearLayers();
    if (S.tipo !== "cortical") {
      // Frente volcánico usado para separar antearco y trasarco.
      var fr = GE.FRENTE.slice(), ext = [GE.lonFrente(-2.5), -2.5];
      L.polyline(fr.concat([ext]).map(function (p) { return [p[1], p[0]]; }), { color: "#6b4f9e", weight: 2, opacity: 0.8, dashArray: "6 5" })
        .bindTooltip("Frente volcánico: al este, trasarco").addTo(capaRuptura);
    }
    if (R && !R.error) {
      if (R.contorno) L.polygon(R.contorno.map(function (p) { return [p[1], p[0]]; }), { color: "#c0562a", weight: 1.5, fillOpacity: 0.12, dashArray: "4 3" }).bindTooltip("Proyección en superficie de la ruptura").addTo(capaRuptura);
      if (R.trazaRuptura) L.polyline(R.trazaRuptura.map(function (p) { return [p[1], p[0]]; }), { color: "#c0562a", weight: 5, opacity: 0.9 }).bindTooltip("Tramo que se rompe (" + f(R.L, 0) + " km)").addTo(capaRuptura);
      L.circleMarker([R.hipo.ll[1], R.hipo.ll[0]], { radius: 7, color: "#fff", weight: 2, fillColor: "#b3261e", fillOpacity: 1 })
        .bindTooltip("Hipocentro, " + f(R.hipo.z, 0) + " km").addTo(capaRuptura);
    }
    capaSitios.clearLayers();
    RES.forEach(function (o, i) {
      L.circleMarker([o.sitio.lat, o.sitio.lon], { radius: 6, color: "#1f2328", weight: 2, fillColor: "#ffffff", fillOpacity: 1 })
        .bindTooltip(esc(o.sitio.nombre) + ": " + g3(o.imt.pga.res.p50) + " g", { permanent: i < 4, direction: "right", offset: [8, 0] })
        .addTo(capaSitios);
    });
  }

  function encuadrar() {
    if (!R || R.error) return;
    var pts = S.sitios.map(function (s) { return [s.lat, s.lon]; });
    pts.push([R.hipo.ll[1], R.hipo.ll[0]]);
    (R.contorno || R.trazaRuptura || []).forEach(function (p) { pts.push([p[1], p[0]]); });
    mapa.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 10 });
  }

  function valorPunto(lon, lat, vs30, imt, q) {
    var d = GE.distancias(R, lon, lat), ta = S.tipo === "cortical" ? false : GE.esTrasarco(SLAB, lon, lat);
    var comps = ES.evaluar(S.tipo, contexto(R, d, vs30, ta), imt === "mmi" ? "pga" : imt, pesos());
    if (!comps.length) return NaN;
    var v = ES.percentil(comps, q);
    return imt === "mmi" ? ES.mmi("pga", v) : v;
  }

  function popupPunto(ll) {
    if (!R || R.error) return;
    var lon = ll.lng, lat = ll.lat, d = GE.distancias(R, lon, lat);
    var comps = ES.evaluar(S.tipo, contexto(R, d, S.vs30mapa, S.tipo === "cortical" ? false : GE.esTrasarco(SLAB, lon, lat)), "pga", pesos());
    var r = ES.resumen(comps);
    var h = "<b>PGA " + g3(r.p50) + " g</b> (68 %: " + g3(r.p16) + "–" + g3(r.p84) + ")<br>IMM " + f(ES.mmi("pga", r.p50), 1) +
      " · Rrup " + f(d.rrup, 0) + " km · Vs30 " + S.vs30mapa + " m/s<br>" +
      "<button type='button' class='boton mini' data-acc='sitio'>Agregar como sitio</button>" +
      (S.tipo !== "cortical" ? " <button type='button' class='boton suave mini' data-acc='fuente'>Mover la fuente aquí</button>" : "");
    var pop = L.popup().setLatLng(ll).setContent(h).openOn(mapa);
    var el = pop.getElement();
    el.querySelector("[data-acc=sitio]").addEventListener("click", function () { mapa.closePopup(); agregarSitio(ll); });
    var bf = el.querySelector("[data-acc=fuente]");
    if (bf) bf.addEventListener("click", function () {
      mapa.closePopup();
      S.lon = +lon.toFixed(3); S.lat = +lat.toFixed(3);
      if (S.tipo === "intraplaca") {
        var zs = GE.profundidadSlab(SLAB, S.lon, S.lat);
        if (zs !== null) S.prof = Math.round(zs + 10);
      }
      llenarFormulario(); calcular();
    });
  }

  function agregarSitio(ll) {
    modoSitio = false; $("s-agregar").classList.remove("modo-activo");
    S.sitios.push({ nombre: "Sitio " + (S.sitios.length + 1), lon: +ll.lng.toFixed(4), lat: +ll.lat.toFixed(4), vs30: S.vs30mapa, trasarco: "auto" });
    pintarSitios(); calcular();
  }

  // ---------------------------------------------------------------- malla de colores
  var CORTES = [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8];
  var PALETA = ["#bfccff", "#a0e6ff", "#80ffff", "#7aff93", "#ffff00", "#ffc800", "#ff9100", "#ff0000", "#c80000"];
  var temporizador = null;
  function programarMalla() { clearTimeout(temporizador); temporizador = setTimeout(malla, 120); }

  function colorDe(v) {
    if (!isFinite(v)) return null;
    if (S.medida === "pgv") {
      // La PGV (cm/s) se colorea con la escala de intensidad (Worden et al., 2012).
      return v >= 1 ? COLORES_MMI[Math.max(1, Math.min(10, Math.round(ES.mmi("pgv", v)))) - 1] : null;
    }
    if (S.medida === "mmi") {
      if (v < 2) return null;
      return COLORES_MMI[Math.max(1, Math.min(10, Math.round(v))) - 1];
    }
    if (v < CORTES[0]) return null;
    var i = 0; while (i < CORTES.length && v >= CORTES[i]) i++;
    return PALETA[i - 1];
  }

  function malla() {
    if (!R || R.error) { capaMalla(null); return; }
    var semi = S.tipo === "cortical" ? Math.max(90, Math.min(220, 2.5 * (R.L || 40))) : (S.tipo === "interfase" ? 300 : 220);
    var c = R.hipo.ll, k = Math.cos(c[1] * Math.PI / 180) * 111.195;
    var dlon = semi / k, dlat = semi / 111.195;
    var lon0 = c[0] - dlon, lon1 = c[0] + dlon, lat0 = c[1] - dlat, lat1 = c[1] + dlat;
    var N = S.tipo === "interfase" ? 56 : 72, q = +S.perc;
    var cv = document.createElement("canvas"); cv.width = N; cv.height = N;
    var cx = cv.getContext("2d");
    for (var j = 0; j < N; j++) {
      var lat = lat1 - (j + 0.5) * (lat1 - lat0) / N;
      for (var i = 0; i < N; i++) {
        var lon = lon0 + (i + 0.5) * (lon1 - lon0) / N;
        var col = colorDe(valorPunto(lon, lat, S.vs30mapa, S.medida, q));
        if (col) { cx.fillStyle = col; cx.fillRect(i, j, 1, 1); }
      }
    }
    capaMalla(cv.toDataURL(), [[lat0, lon0], [lat1, lon1]]);
    pintarLeyenda();
  }

  function capaMalla(url, limites) {
    if (capaImg) { mapa.removeLayer(capaImg); capaImg = null; }
    if (url) capaImg = L.imageOverlay(url, limites, { opacity: 0.55, pane: "malla", className: "malla-img" }).addTo(mapa);
  }

  function pintarLeyenda() {
    var d = $("leyenda"); if (!d) return;
    var tit = { pga: "PGA (g)", "0.2": "SA 0.2 s (g)", "1": "SA 1.0 s (g)", pgv: "PGV (cm/s)", mmi: "Intensidad (IMM)" }[S.medida];
    var pe = { "0.5": "mediana", "0.84134475": "percentil 84", "0.15865525": "percentil 16" }[S.perc];
    var h = "<b>" + tit + ", " + pe + "</b>";
    if (S.medida === "mmi" || S.medida === "pgv") {
      if (S.medida === "pgv") h += "<div>colores según la IMM</div>";
      for (var m = 10; m >= 2; m--) h += "<div><i style='background:" + COLORES_MMI[m - 1] + "'></i>" + ES.romano(m) + "</div>";
    } else {
      for (var i = CORTES.length - 1; i >= 0; i--) h += "<div><i style='background:" + PALETA[i] + "'></i>" + (i === CORTES.length - 1 ? "≥ " + CORTES[i] : CORTES[i] + "–" + CORTES[i + 1]) + "</div>";
    }
    d.innerHTML = h;
    $("m-nota").textContent = "Colores: " + tit.replace(/ \(.*\)/, "") + " de la mezcla de modelos (" + pe + ") con Vs30 = " + S.vs30mapa + " m/s en todo el mapa. Toca un punto para ver su valor.";
  }
  // ---------------------------------------------------------------- gráficos
  var PERIODOS = [0.01, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3, 4];
  function graficos() {
    var sel = $("e-sitio");
    var prev = sel.value;
    sel.innerHTML = S.sitios.map(function (s, i) { return "<option value='" + i + "'>" + esc(s.nombre) + "</option>"; }).join("");
    if (prev && +prev < S.sitios.length) sel.value = prev;
    if (!R || R.error || !RES.length) { $("g-espectro").innerHTML = ""; $("g-atenuacion").innerHTML = ""; return; }
    var o = RES[+sel.value || 0];
    var w = pesos(), modelos = GM.MODELOS[S.tipo];
    var series = modelos.map(function (m, k) {
      if (!(w[m.id] > 0)) return null;
      var pts = PERIODOS.map(function (T) { var r = m.f(o.ctx, T); return [T, r ? Math.exp(r.ln) : NaN]; });
      return { etiqueta: m.corto, clase: "s-m" + k, trazo: "discontinua", puntos: pts };
    }).filter(Boolean);
    var mez = PERIODOS.map(function (T) { var c = ES.evaluar(S.tipo, o.ctx, T, w); var r = ES.resumen(c); return [T, r.p50, r.p16, r.p84]; });
    series.push({ etiqueta: "Mezcla", clase: "s-mez", puntos: mez.map(function (p) { return [p[0], p[1]]; }), banda: mez.map(function (p) { return [p[0], p[2], p[3]]; }) });
    GR.curvas($("g-espectro"), { titulo: "Espectro en " + o.sitio.nombre, etqX: "Período (s)", etqY: "SA (g)", logX: true, logY: true, series: series });

    // Atenuación a lo largo de la línea epicentro → sitio.
    var h = R.hipo.ll, pr = GE.proyeccion(h[0], h[1]), ps = pr.xy(o.sitio.lon, o.sitio.lat);
    var dd = Math.hypot(ps[0], ps[1]), ux = dd > 0.5 ? ps[0] / dd : 1, uy = dd > 0.5 ? ps[1] / dd : 0;
    var xmax = Math.max(300, dd * 1.3), muestras = [];
    for (var t = 0; t <= xmax; t += xmax / 120) {
      var ll = pr.ll(ux * t, uy * t), d = GE.distancias(R, ll[0], ll[1]);
      var ta = S.tipo === "cortical" ? false : GE.esTrasarco(SLAB, ll[0], ll[1]);
      muestras.push({ d: S.tipo === "intraplaca" ? d.rhipo : d.rrup, ctx: contexto(R, d, o.sitio.vs30, ta) });
    }
    muestras.sort(function (a, b) { return a.d - b.d; });
    var series2 = modelos.map(function (m, k) {
      if (!(w[m.id] > 0)) return null;
      return { etiqueta: m.corto, clase: "s-m" + k, trazo: "discontinua", puntos: muestras.map(function (s) { var r = m.f(s.ctx, "pga"); return [Math.max(1, s.d), r ? Math.exp(r.ln) : NaN]; }) };
    }).filter(Boolean);
    var mz = muestras.map(function (s) { var r = ES.resumen(ES.evaluar(S.tipo, s.ctx, "pga", w)); return [Math.max(1, s.d), r.p50, r.p16, r.p84]; });
    series2.push({ etiqueta: "Mezcla", clase: "s-mez", puntos: mz.map(function (p) { return [p[0], p[1]]; }), banda: mz.map(function (p) { return [p[0], p[2], p[3]]; }) });
    var marcas = RES.map(function (r) { return { x: Math.max(1, S.tipo === "intraplaca" ? r.d.rhipo : r.d.rrup), y: r.imt.pga.res.p50, texto: r.sitio.nombre, clase: "s-mez" }; });
    GR.curvas($("g-atenuacion"), {
      titulo: "PGA con la distancia", etqX: (S.tipo === "intraplaca" ? "Distancia hipocentral" : "Distancia a la ruptura, Rrup") + " (km)", etqY: "PGA (g)",
      logX: true, logY: true, series: series2, marcas: marcas
    });
  }

  // ---------------------------------------------------------------- CSV
  function csv() {
    var filas = [["sitio", "lon", "lat", "vs30", "trasarco", "rjb_km", "rrup_km", "rhipo_km", "modelo", "peso", "pga_g", "sa02_g", "sa10_g", "pgv_cms", "sigma_ln_pga"]];
    RES.forEach(function (o) {
      o.imt.pga.comps.forEach(function (c) {
        function v(k) { var x = o.imt[k] && o.imt[k].comps.filter(function (y) { return y.id === c.id; })[0]; return x ? Math.exp(x.mu).toPrecision(4) : ""; }
        filas.push([o.sitio.nombre, o.sitio.lon, o.sitio.lat, o.sitio.vs30, o.ta, o.d.rjb.toFixed(2), o.d.rrup.toFixed(2), o.d.rhipo.toFixed(2), c.nombre, c.w.toFixed(3), v("pga"), v("0.2"), v("1"), v("pgv"), c.sigma.toFixed(3)]);
      });
      ["p16", "p50", "p84"].forEach(function (p) {
        function v(k) { return o.imt[k] ? o.imt[k].res[p].toPrecision(4) : ""; }
        filas.push([o.sitio.nombre, o.sitio.lon, o.sitio.lat, o.sitio.vs30, o.ta, o.d.rjb.toFixed(2), o.d.rrup.toFixed(2), o.d.rhipo.toFixed(2), "mezcla_" + p, "", v("pga"), v("0.2"), v("1"), v("pgv"), ""]);
      });
    });
    var txt = "# Escenario: " + S.tipo + ", Mw " + S.mw + (S.tipo === "cortical" ? ", falla " + S.falla : ", " + S.lon + " " + S.lat) + "\n" +
      filas.map(function (r) { return r.map(function (x) { var s = String(x); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(","); }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv" }));
    a.download = "escenario-sismico.csv"; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // ---------------------------------------------------------------- eventos
  function eventos() {
    $("f-tipo").addEventListener("change", function () {
      var antes = S.tipo;
      S.tipo = this.value;
      // Cada tipo de fuente arranca en un punto razonable propio (frente a Esmeraldas
      // para la interfase; bajo el nido de Puyo para la intraplaca).
      if (S.tipo === "interfase" && antes !== "interfase") {
        S.lon = -80.1; S.lat = 0.2; if (S.mw < 7) S.mw = 7.8;
      }
      if (S.tipo === "intraplaca" && antes !== "intraplaca") {
        S.lon = -77.9; S.lat = -1.6; if (S.mw > 7.5) S.mw = 7;
        var zs = GE.profundidadSlab(SLAB, S.lon, S.lat);
        S.prof = zs !== null ? Math.round(zs + 10) : 150;
      }
      llenarFormulario(); calcular(); encuadrar();
    });
    $("f-falla").addEventListener("change", function () { aplicarFalla(this.value); llenarFormulario(); calcular(); encuadrar(); });
    ["f-mw", "f-mec", "f-buz", "f-lado", "f-ztop", "f-zbot", "f-lon", "f-lat", "f-prof", "f-itop", "f-ibot", "o-medida", "o-perc", "o-vs30", "o-medido"].forEach(function (id) {
      $(id).addEventListener("change", function () { leerFormulario(); calcular(); });
    });
    $("f-centro").addEventListener("input", function () { leerFormulario(); calcular(); });
    $("f-mw").addEventListener("input", function () { var v = num("f-mw"); if (isFinite(v) && v >= 4 && v <= 9.5) { leerFormulario(); calcular(); } });
    $("o-pesos").addEventListener("change", function (e) {
      var id = e.target.dataset.peso; if (!id) return;
      var v = parseFloat(e.target.value); S.pesos[id] = isFinite(v) && v >= 0 ? v : 1; calcular();
    });
    $("s-lista").addEventListener("change", function (e) {
      var caja = e.target.closest(".sitio"); if (!caja) return;
      var s = S.sitios[+caja.dataset.i];
      if (e.target.dataset.clase !== undefined) {
        if (e.target.value) { s.vs30 = +e.target.value; caja.querySelector("[data-k=vs30]").value = s.vs30; }
      } else {
        var k = e.target.dataset.k;
        if (k === "nombre" || k === "trasarco") s[k] = e.target.value || s[k];
        else { var v = parseFloat(e.target.value); if (isFinite(v)) s[k] = k === "vs30" ? Math.max(150, Math.min(1500, v)) : v; }
      }
      calcular();
    });
    $("s-lista").addEventListener("click", function (e) {
      var i = e.target.dataset.quitar; if (i === undefined) return;
      S.sitios.splice(+i, 1); pintarSitios(); calcular();
    });
    $("s-agregar").addEventListener("click", function () {
      modoSitio = !modoSitio; this.classList.toggle("modo-activo", modoSitio);
      nota(modoSitio ? "Toca el mapa donde quieres el nuevo sitio." : "");
      if (modoSitio) abrir("escenario");
    });
    $("e-sitio").addEventListener("change", graficos);
    $("i-enlace").addEventListener("click", function () {
      var u = enlace();
      (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { nota("Enlace copiado."); }, function () { prompt("Copia el enlace:", u); });
    });
    $("i-csv").addEventListener("click", csv);
    $("i-borrar").addEventListener("click", function () {
      S = JSON.parse(JSON.stringify(INICIAL));
      try { localStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
      if (history.replaceState) history.replaceState(null, "", location.pathname + location.hash);
      aplicarFalla(S.falla); llenarFormulario(); calcular(); encuadrar(); nota("Valores iniciales restaurados.");
    });
  }

  function notaMw() {
    $("f-mw-nota").innerHTML = "¿Tienes la magnitud de una ruptura medida en campo? Calcúlala en la <a href='https://henryconteron.github.io/calculadora-paleosismica/'>calculadora paleosísmica</a> y escríbela aquí.";
  }

  // ---------------------------------------------------------------- inicio
  cargarDatos().then(function () {
    var opts = FALLAS.slice().sort(function (a, b) { return a.properties._nombre.localeCompare(b.properties._nombre, "es"); });
    $("f-falla").innerHTML = opts.filter(function (ft) { return ft.properties.slip_type !== "Subduction_Thrust"; })
      .map(function (ft) { return "<option value='" + esc(ft.properties.catalog_id) + "'>" + esc(etiquetaFalla(ft)) + "</option>"; }).join("");
    var guardado = false;
    try { guardado = !!localStorage.getItem(CLAVE); } catch (e) { /* nada */ }
    var q = new URLSearchParams(location.search);
    leerGuardado();
    if (!guardado && !q.has("buz")) aplicarFalla(S.falla);
    if (q.has("mw")) S.mw = Math.max(4, Math.min(9.5, parseFloat(q.get("mw"))));
    iniciarMapa();
    llenarFormulario(); notaMw(); eventos(); calcular(); encuadrar();
    var h = location.hash.slice(1);
    if (h && document.getElementById(h) && document.getElementById(h).classList.contains("panel")) abrir(h);
  }).catch(function (e) {
    $("r-sitios").innerHTML = "<p class='error'>No se pudieron cargar los datos (" + esc(e.message) + "). Si abriste el archivo directamente, usa un servidor local.</p>";
  });
})();
