/* Interfaz del escenario de sacudida sísmica. Cálculos en gmpe.js, geometria.js y escenario.js. */
(function () {
  "use strict";
  var GM = window.GMPE, GE = window.GEOM, ES = window.ESC, GR = window.Graficos;
  var CLAVE = "escenario-sismico-v1", CLAVE_FICHAS = "escenario-sismico-fichas-v1";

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
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function nota(txt) {
    var n = $("i-nota");
    n.textContent = txt; n.classList.toggle("oculta", !txt);
    if (txt) setTimeout(function () { if (n.textContent === txt) { n.textContent = ""; n.classList.add("oculta"); } }, 4000);
  }
  var PUNTO_ES = { N: "norte", NE: "noreste", E: "este", SE: "sureste", S: "sur", SO: "suroeste", O: "oeste", NO: "noroeste" };
  var RUMBO_ES = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
  function brujula(az) { return RUMBO_ES[Math.round(((az % 360) + 360) % 360 / 45) % 8]; }

  // ---------------------------------------------------------------- vistas: inicio, fichas, informe y secciones completas
  var CON_MAPA = ["sismo", "magnitud", "lugar", "suelo", "sacudida"];
  var ANTES = { escenario: "sismo", espectro: "edificio" }; // anclas de la versión anterior
  function vista(cual, ancla, sinPaso) {
    var igual = document.body.dataset.vista === cual && cual !== "ficha";
    document.body.dataset.vista = cual;
    document.dispatchEvent(new CustomEvent("vista", { detail: cual }));
    if (sinPaso) return;
    if (igual || location.hash === "#" + ancla) history.replaceState(null, "", "#" + ancla);
    else history.pushState(null, "", "#" + ancla);
    window.scrollTo(0, 0);
  }
  function esPanel(id) { var e = document.getElementById(id); return !!(e && e.classList.contains("panel")); }
  function abrirPanel(panel, sinPaso) {
    document.querySelectorAll(".pestanas button").forEach(function (x) {
      var activo = x.dataset.panel === panel;
      x.tabIndex = activo ? 0 : -1;
      x.classList.toggle("activa", activo);
      x.setAttribute("aria-selected", activo ? "true" : "false");
      if (activo) { var c = x.parentElement; c.scrollLeft = x.offsetLeft - (c.clientWidth - x.offsetWidth) / 2; }
    });
    document.querySelectorAll(".panel").forEach(function (x) { x.classList.toggle("activo", x.id === panel); });
    $("mesa-mapa").hidden = CON_MAPA.indexOf(panel) < 0;
    vista("detalle", panel, sinPaso);
    if (CON_MAPA.indexOf(panel) >= 0) mostrarMapa();
    if (panel === "magnitud") pintarCara();
    if (panel === "edificio") graficos();
    if (panel === "metodologia" && window.METODO && !$("metodo").dataset.listo) {
      window.METODO.render($("metodo")); $("metodo").dataset.listo = "1";
    }
  }
  function ruta() {
    var h = location.hash.slice(1); h = ANTES[h] || h;
    if (h.indexOf("ficha-") === 0 && window.Fichas.existe(h.slice(6))) window.Fichas.abrir(h.slice(6), true);
    else if (h === "informe") window.Informe.abrir(true);
    else if (esPanel(h)) abrirPanel(h, true);
    else vista("inicio", "inicio", true);
  }
  var tabs = Array.from(document.querySelectorAll(".pestanas button"));
  tabs.forEach(function (b, i) {
    b.addEventListener("keydown", function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var indices = {Home: 0, End: tabs.length - 1, ArrowRight: (i + 1) % tabs.length,
        ArrowLeft: (i + tabs.length - 1) % tabs.length};
      if (!Object.hasOwn(indices, e.key)) return;
      e.preventDefault();
      var destino = tabs[indices[e.key]];
      abrirPanel(destino.dataset.panel);
      destino.focus();
    });
    b.addEventListener("click", function () { abrirPanel(b.dataset.panel); });
  });

  // ---------------------------------------------------------------- estado
  var INICIAL = {
    tipo: "cortical", mw: 6.5, falla: "ATA_148", mec: "R", buz: 40, lado: "d", ztop: 0, zbot: 20, centro: 50,
    lon: -80.1, lat: 0.2, prof: 150, itop: 5, ibot: 45,
    sitios: [
      { nombre: "Tena", lon: -77.8129, lat: -0.9938, vs30: 360, trasarco: "auto", medido: false },
      { nombre: "Archidona", lon: -77.8081, lat: -0.9101, vs30: 360, trasarco: "auto", medido: false }
    ],
    pesos: {}, medida: "pga", perc: "0.5", vs30mapa: 360
  };
  var S = JSON.parse(JSON.stringify(INICIAL));

  // Qué puso la persona. Lo demás son los valores de ejemplo con que abre la página, y se dice.
  var toc = {}, extra = { pisos: 0, ejemplo: false, estudio: {} };
  function marcar(k) { toc[k] = true; }
  var DE_SISMO = ["tipo", "falla", "mec", "buz", "lado", "ztop", "zbot", "centro", "lon", "lat", "prof", "itop", "ibot"];
  var base = null; // el escenario de ejemplo, ya con los parámetros de su falla
  function distinto(a, b, claves) { return claves.some(function (k) { return a[k] !== b[k]; }); }
  // Lo guardado por la versión anterior no decía qué era de la persona: se compara con el ejemplo.
  function deducir(s) {
    function lugares(z) { return JSON.stringify(z.sitios.map(function (p) { return [p.nombre, p.lon, p.lat, p.trasarco]; })); }
    function suelos(z) { return JSON.stringify(z.sitios.map(function (p) { return [p.vs30, p.medido]; })); }
    var o = {};
    if (distinto(s, base, DE_SISMO)) o.sismo = true;
    if (s.mw !== base.mw) o.magnitud = true;
    if (lugares(s) !== lugares(base)) o.lugar = true;
    if (suelos(s) !== suelos(base)) o.suelo = true;
    return o;
  }
  function esEjemplo() {
    var d = deducir(S);
    return extra.ejemplo && !d.sismo && !d.magnitud && !d.lugar && !d.suelo;
  }

  var importacion = false, soloFuente = false;
  var PAUSA = CLAVE + "-pausa";
  function preferencia(activa) {
    $("i-guardar").checked = activa;
    $("i-error").textContent = "";
    try {
      if (activa) localStorage.removeItem(PAUSA);
      else {
        localStorage.removeItem(CLAVE);
        localStorage.removeItem(CLAVE_FICHAS);
        localStorage.setItem(PAUSA, "1");
      }
    } catch (e) {
      $("i-guardar").checked = false;
      $("i-error").textContent = "Almacenamiento no disponible. No se pudo confirmar el borrado o la preferencia.";
    }
  }
  var ultimoValido = JSON.parse(JSON.stringify(INICIAL));
  // Al cambiar de fuente, un borrador incompleto no debe contaminar las otras ramas.
  function descartarBorrador() {
    if (!Estado.validar(S, FALLA_ID)) return;
    var campos = S.tipo === "cortical" ? ["buz", "ztop", "zbot", "centro"] :
      S.tipo === "interfase" ? ["lon", "lat", "itop", "ibot"] : ["lon", "lat", "prof"];
    campos.forEach(function (k) {
      if (!Number.isFinite(S[k])) S[k] = ultimoValido.falla === S.falla ? ultimoValido[k] : INICIAL[k];
    });
    GM.MODELOS[S.tipo].forEach(function (m) {
      var w = S.pesos[m.id];
      if (w !== undefined && !(w >= 0 && w <= 10)) {
        if (ultimoValido.pesos[m.id] === undefined) delete S.pesos[m.id];
        else S.pesos[m.id] = ultimoValido.pesos[m.id];
      }
    });
  }
  function guardar() {
    if (importacion || soloFuente || !$("i-guardar").checked) return;
    try {
      if (localStorage.getItem(PAUSA) === "1") {
        $("i-guardar").checked = false;
        return;
      }
      localStorage.setItem(CLAVE, JSON.stringify(S));
      localStorage.setItem(CLAVE_FICHAS, JSON.stringify({ toc: toc, pisos: extra.pisos, ejemplo: extra.ejemplo, estudio: extra.estudio }));
      $("i-error").textContent = "";
    } catch (e) {
      $("i-error").textContent = "No se pudo guardar en este navegador.";
      nota($("i-error").textContent);
    }
  }
  function enlace(sinSitios) {
    return location.origin + location.pathname + "?" + (sinSitios ? Estado.consultaFuente(S) : Estado.consulta(S));
  }

  // ---------------------------------------------------------------- datos
  var FALLAS = [], FALLA_ID = Object.create(null), SLAB = null, CONTORNO = null;
  // La base GEM mezcla mayúsculas, guiones bajos e inglés: «EL_TAMBO_FAULT» se muestra «El Tambo».
  function nombreFalla(texto) {
    var s = String(texto || "").replace(/_/g, " ").replace(/\s+FAULT SYSTEM$/i, "").replace(/\bFAULT\b/i, "").trim();
    if (!s) return "Sin nombre";
    if (s !== s.toUpperCase()) return s;
    return s.toLowerCase().replace(/(^|[\s-])([^\s-])/g, function (_, a, b) { return a + b.toUpperCase(); });
  }

  function cargarDatos() {
    return Promise.all([
      fetch("data/fallas_gem_ecuador.geojson").then(function (r) { return r.json(); }),
      fetch("data/slab2_ecuador.json").then(function (r) { return r.json(); }),
      // Solo sirve para dibujar: si falta, el cálculo sigue.
      fetch("data/contorno.json").then(function (r) { return r.json(); }).catch(function () { return null; })
    ]).then(function (res) {
      FALLAS = Estado.catalogo(res[0].features);
      FALLAS.forEach(function (ft) {
        var p = ft.properties;
        p._nombre = nombreFalla(p.name);
        FALLA_ID[p.catalog_id] = ft;
      });
      SLAB = res[1].grilla;
      CONTORNO = res[2];
    });
  }

  function largoFalla(ft) {
    var c = ft.geometry.coordinates, pr = GE.proyeccion(c[0][0], c[0][1]);
    return GE.largoPolilinea(c.map(function (q) { return pr.xy(q[0], q[1]); })).L;
  }
  function etiquetaFalla(ft) {
    var p = ft.properties;
    return p._nombre + " (" + p.catalog_id + ", " + largoFalla(ft).toFixed(0) + " km)";
  }
  // Distancia en planta de un punto a la traza dibujada en el mapa, en km.
  function distanciaTraza(ft, lon, lat) {
    var pr = GE.proyeccion(lon, lat), p = ft.geometry.coordinates.map(function (c) { return pr.xy(c[0], c[1]); }), m = Infinity;
    for (var i = 1; i < p.length; i++) {
      var a = p[i - 1], dx = p[i][0] - a[0], dy = p[i][1] - a[1], l2 = dx * dx + dy * dy;
      var t = l2 ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / l2)) : 0;
      m = Math.min(m, Math.hypot(a[0] + t * dx, a[1] + t * dy));
    }
    return m;
  }

  /* ¿Cabe la ruptura en la falla? Es la misma cuenta que hace GEOM.rupturaCortical: si el ancho pasa del
     espesor sismogénico se alarga para conservar el área, y si el largo pasa del de la traza, se recorta. */
  function cabida(mw) {
    var ft = FALLA_ID[S.falla];
    if (S.tipo !== "cortical" || !ft) return null;
    var c = ft.geometry.coordinates, mlon = 0, mlat = 0;
    c.forEach(function (p) { mlon += p[0]; mlat += p[1]; });
    var pr = GE.proyeccion(mlon / c.length, mlat / c.length);
    var largo = GE.largoPolilinea(c.map(function (q) { return pr.xy(q[0], q[1]); })).L;
    var t = GE.tamano(mw, S.mec), ancho = (S.zbot - S.ztop) / Math.sin(S.buz * Math.PI / 180);
    var W = Math.min(t.W, ancho), L = t.W > ancho ? Math.max(t.L, t.A / W) : t.L;
    return { largo: largo, ancho: ancho, W: W, L: L, cabe: L <= largo, falta: Math.max(0, 1 - Math.min(L, largo) * W / t.A) };
  }
  // Mayor magnitud, de décima en décima, cuya ruptura cabe entera.
  var memoria = {};
  function mayorQueCabe() {
    var k = S.tipo === "cortical" ? [S.falla, S.mec, S.buz, S.ztop, S.zbot] : [S.tipo, S.lon, S.lat, S.itop, S.ibot];
    k = k.join();
    if (memoria.k === k) return memoria.v;
    var v = null;
    for (var m = 95; m >= 40 && v === null; m--) {
      if (S.tipo === "cortical") { if (cabida(m / 10).cabe) v = m / 10; }
      else if (S.tipo === "interfase") { if (!GE.rupturaInterfase({ lon: S.lon, lat: S.lat, mw: m / 10, ztop: S.itop, zbot: S.ibot, grilla: SLAB }).error) v = m / 10; }
      else break;
    }
    memoria = { k: k, v: v };
    return v;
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
    $("o-perc").value = S.perc; $("o-vs30").value = S.vs30mapa;
    visibilidad(); pintarPesos(); pintarSitios(); etiquetasLado();
  }

  function visibilidad() {
    var c = S.tipo === "cortical";
    $("b-cortical").classList.toggle("oculto", !c);
    $("b-centro").classList.toggle("oculto", !c);
    $("m-cara").classList.toggle("oculto", !c);
    $("b-punto").classList.toggle("oculto", c);
    $("c-prof").classList.toggle("oculto", S.tipo !== "intraplaca");
    $("b-franja").classList.toggle("oculto", S.tipo !== "interfase");
    $("f-punto-nota").textContent = S.tipo === "interfase"
      ? "Toca el mapa y usa «Mover la fuente aquí» para cambiar el centro de la ruptura sobre la placa."
      : "Toca el mapa y usa «Mover la fuente aquí» para cambiar el epicentro. La profundidad se propone 10 km por debajo del techo de la placa.";
    opcionesMedida();
  }

  function opcionesMedida() {
    var sel = $("o-medida"), op = sel.querySelector("option[value=pgv]");
    var disponible = S.tipo === "cortical" && (S.pesos.ASB14 !== 0 || S.pesos.CY14 !== 0);
    if (disponible && !op) sel.add(new Option("PGV", "pgv"));
    if (!disponible) {
      if (op) op.remove();
      if (S.medida === "pgv") S.medida = "pga";
    }
    sel.value = S.medida;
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
      return "<div class='sitio' role='group' aria-label='Sitio " + (i + 1) + "' data-i='" + i + "'>" +
        "<div class='sitio-cab'><input type='text' data-k='nombre' value='" + esc(s.nombre) + "' aria-label='Nombre del sitio'>" +
        (S.sitios.length > 1 ? "<button type='button' class='boton suave mini' data-quitar='" + i + "'>Quitar</button>" : "") + "</div>" +
        "<div class='fila'>" +
        "<label class='campo'>Longitud<input type='number' step='0.0001' data-k='lon' value='" + s.lon + "'></label>" +
        "<label class='campo'>Latitud<input type='number' step='0.0001' data-k='lat' value='" + s.lat + "'></label>" +
        "</div><div class='fila'>" +
        "<label class='campo'>Lado del arco volcánico<select data-k='trasarco'>" +
        "<option value='auto'" + (s.trasarco === "auto" ? " selected" : "") + ">Automático</option>" +
        "<option value='si'" + (s.trasarco === "si" ? " selected" : "") + ">Trasarco (oriente)</option>" +
        "<option value='no'" + (s.trasarco === "no" ? " selected" : "") + ">Antearco</option></select></label>" +
        "</div></div>";
    }).join("");
    var opciones = "<option value=''>Clase NEC-15…</option>" + CLASES_NEC.map(function (c) {
      return "<option value='" + c[1] + "'>" + c[2] + "</option>";
    }).join("");
    $("s-suelos").innerHTML = S.sitios.map(function (s, i) {
      return "<div class='suelo-sitio' role='group' aria-label='Suelo de " + esc(s.nombre) + "' data-i='" + i + "'><h3>" + esc(s.nombre) + "</h3>" +
        "<div class='fila'>" +
        "<label class='campo'>Vs30 (m/s)<input type='number' min='150' max='1500' step='10' data-k='vs30' value='" + s.vs30 + "'></label>" +
        "<label class='campo'>Clase de suelo<select data-clase='" + i + "'>" + opciones + "</select></label>" +
        "</div><div class='fila'>" +
        "<label class='check'><input type='checkbox' data-k='medido'" + (s.medido ? " checked" : "") +
        "> Vs30 medido en este sitio</label></div></div>";
    }).join("");
  }

  function leerFormulario() {
    S.tipo = $("f-tipo").value;
    S.mw = num("f-mw");
    S.mec = $("f-mec").value; S.lado = $("f-lado").value;
    ["buz", "ztop", "zbot", "centro", "lon", "lat", "prof", "itop", "ibot"].forEach(function (k) {
      S[k] = num("f-" + k);
    });
    S.medida = $("o-medida").value; S.perc = $("o-perc").value;
    S.vs30mapa = num("o-vs30");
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

  function contexto(r, d, vs30, ta, medido) {
    return {
      mag: S.mw, rake: r.rake, dip: r.buz, ztor: r.ztor, hipo: r.hipo.z,
      rjb: d.rjb, rrup: d.rrup, rx: d.rx, rhipo: d.rhipo,
      vs30: vs30, vs30medido: !!medido, trasarco: ta
    };
  }

  function pesos() {
    var p = {};
    GM.MODELOS[S.tipo].forEach(function (m) { p[m.id] = S.pesos[m.id] !== undefined ? +S.pesos[m.id] : 1; });
    return p;
  }

  function evaluarSitio(s) {
    var d = GE.distancias(R, s.lon, s.lat), ta = trasarco(s);
    var ctx = contexto(R, d, s.vs30, ta, s.medido), w = pesos();
    var o = { sitio: s, d: d, ctx: ctx, ta: ta, imt: {} };
    ["pga", "0.2", "1"].concat(S.tipo === "cortical" ? ["pgv"] : []).forEach(function (imt) {
      var comps = ES.evaluar(S.tipo, ctx, imt, w);
      if (imt === "pgv" && !comps.length) return;
      o.imt[imt] = { comps: comps, res: ES.resumen(comps) };
    });
    var pga = o.imt.pga;
    o.mmi = { p50: ES.mmi("pga", pga.res.p50), p16: ES.mmi("pga", pga.res.p16), p84: ES.mmi("pga", pga.res.p84) };
    if (o.imt.pgv) o.mmiPgv = ES.mmi("pgv", o.imt.pgv.res.p50);
    o.exc = [0.05, 0.1, 0.2, 0.4].map(function (x) { return [x, ES.excedencia(pga.comps, x)]; });
    o.avisos = [];
    GM.MODELOS[S.tipo].forEach(function (m) {
      if (!w[m.id]) return;
      var fr = ES.fueraDeRango(m.id, ctx);
      if (fr.length) o.avisos.push(m.corto + ": " + fr.join(", "));
    });
    return o;
  }

  function limpiarSalidas() {
    clearTimeout(temporizador);
    RES = [];
    R = null;
    $("i-sin-sitios").disabled = $("i-csv").disabled = $("i-enlace").disabled = true;
    ["r-sitios", "g-espectro", "g-atenuacion", "t-espectro", "t-atenuacion", "leyenda", "m-nota", "f-ruptura", "f-avisos", "r-breve", "m-cara"].forEach(function (id) {
      $(id).textContent = "";
    });
    if (!mapa) return;
    mapa.closePopup();
    capaMalla(null);
    capaRuptura.clearLayers();
    capaSitios.clearLayers();
  }

  function invalidar(mensaje) {
    limpiarSalidas();
    R = {error: mensaje};
    pintarRuptura();
    $("r-sitios").innerHTML = "<p class='error' role='alert'>" + esc(mensaje) + "</p>";
    $("r-breve").innerHTML = "<p class='aviso'>" + esc(mensaje) + "</p>";
    $("e-sitio").innerHTML = "";
    pintarCara();
    document.dispatchEvent(new Event("cambio"));
  }

  function calcular() {
    if (!SLAB) return;
    var aviso = $("aviso-importacion");
    aviso.hidden = !(importacion || soloFuente);
    $("i-guardar").disabled = !aviso.hidden;
    aviso.textContent = soloFuente ? "Enlace sin sitios. Vista temporal con Tena y Archidona de ejemplo. El escenario guardado se conserva." : importacion ? "Solo se importaron sitios. Revisa la fuente " + S.tipo +
      " y Mw " + S.mw + " antes de copiar las medianas. Vista temporal, se conserva la lista guardada. " +
      "Revisa la procedencia de Vs30 en cada sitio. " +
      "Copia el enlace para conservar estos cambios." : "";
    opcionesMedida();
    var error = Estado.validar(S, FALLA_ID);
    if (error) return invalidar(error);
    var ruptura = construirRuptura();
    if (ruptura.error) return invalidar(ruptura.error);
    limpiarSalidas();
    R = ruptura;
    pintarRuptura();
    RES = S.sitios.map(evaluarSitio);
    pintarResultados(); pintarCara();
    if (mapa) { pintarMapa(); programarMalla(); }
    if (document.body.dataset.vista === "detalle" && $("edificio").classList.contains("activo")) graficos();
    $("i-sin-sitios").disabled = $("i-csv").disabled = $("i-enlace").disabled = false;
    ultimoValido = JSON.parse(JSON.stringify(S));
    guardar();
    document.dispatchEvent(new Event("cambio"));
  }
  function deEjemplo() {
    if (esEjemplo()) return ["todo"];
    return [["sismo", "el sismo"], ["magnitud", "la magnitud"], ["lugar", "los lugares"]].filter(function (z) { return !toc[z[0]]; }).map(function (z) { return z[1]; });
  }
  function avisoEjemplo() {
    var l = deEjemplo(), a = $("aviso-ejemplo");
    a.hidden = !l.length;
    a.textContent = !l.length ? "" : l.length === 3 || l[0] === "todo" ? "Es un escenario de ejemplo. Cambia lo que necesites." :
      "Todavía " + (l.length === 1 && l[0] !== "los lugares" ? "es" : "son") + " de ejemplo " + l.join(" y ") + ".";
  }
  document.addEventListener("cambio", avisoEjemplo);

  // ---------------------------------------------------------------- resultados
  var COLORES_MMI = ["#ffffff", "#bfccff", "#a0e6ff", "#80ffff", "#7aff93", "#ffff00", "#ffc800", "#ff9100", "#ff0000", "#c80000"];
  function chipMmi(m) {
    var i = Math.max(1, Math.min(10, Math.round(m)));
    return "<span class='barra-mmi' style='color:" + (i === 10 ? "#fff" : "#000") + ";background:" + COLORES_MMI[i - 1] + "'>" + ES.romano(m) + "</span>";
  }

  // «Intensidad VIII, severa»: la misma escala de escenario.js en femenino.
  function intensidad(m) { return ES.descripcion(m).toLowerCase().replace(/sentido$/, "sentida").replace(/(moderad|sever|violent)o$/, "$1a").replace("extremo", "extrema"); }

  function pintarRuptura() {
    var c = $("f-ruptura"), av = $("f-avisos");
    if (R.error) { c.innerHTML = ""; av.innerHTML = "<p class='aviso'>" + esc(R.error) + "</p>"; return; }
    var h = "";
    if (R.tipo !== "intraplaca") {
      h += "<div class='cifra'><span>Área objetivo</span><b>" + f(R.areaObjetivo, 2) + " <small>km²</small></b></div>" +
        "<div class='cifra'><span>Área de las facetas</span><b>" + f(R.areaEfectiva, 2) +
        " <small>km²</small></b><small>" + f(100 * R.areaEfectiva / R.areaObjetivo, 2) + " % del objetivo</small></div>";
      if (R.tipo === "interfase") h += "<div class='cifra'><span>Cortes con datos</span><b>" +
        R.cortesConDatos + " de " + R.cortesPrevistos + "</b></div>";
      h += "<div class='cifra'><span>Largo × ancho nominal</span><b>" + f(R.L, 0) + " × " + f(R.W, 0) + " <small>km</small></b></div>";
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

  // La falla vista de frente, con lo que se rompe y lo que no cabe.
  function pintarCara() {
    var c = $("m-cara"), z = S.tipo === "cortical" && R && !R.error && window.Dibujos ? cabida(S.mw) : null;
    c.innerHTML = "";
    if (!z || document.body.dataset.vista !== "detalle" || !$("magnitud").classList.contains("activo")) return;
    var tope = mayorQueCabe();
    c.innerHTML = window.Dibujos.cara(datosCara(z, 640, 300, 17)) + "<p class='nota'>La falla vista de frente, a escala. " + (z.cabe ? "La ruptura cabe entera." :
      "Lo punteado es la parte de la ruptura que no cabe en la traza." + (tope ? " Hasta Mw " + tope.toFixed(1) + " cabe entera." : "")) + "</p>";
  }
  function datosCara(z, w, h, u) {
    var sd = Math.sin(S.buz * Math.PI / 180), c = S.centro / 100 * z.largo;
    return { w: w, h: h, letra: u, largo: z.largo, ancho: z.ancho, L: R.L, W: R.W, pedido: z.L, d0: Math.max(0, Math.min(z.largo - R.L, c - R.L / 2)),
      baja: (R.ztor - S.ztop) / sd, hipo: (R.hipo.z - S.ztop) / sd };
  }

  var ETQ_IMT = { pga: "PGA (g)", "0.2": "SA 0.2 s (g)", "1": "SA 1.0 s (g)", pgv: "PGV (cm/s)" };
  function pintarResultados() {
    $("r-breve").innerHTML = RES.map(function (o) {
      return "<span><b>" + esc(o.sitio.nombre) + "</b> " + chipMmi(o.mmi.p50) + " " + g3(o.imt.pga.res.p50) + " g</span>";
    }).join("");
    var dEtq = S.tipo === "intraplaca" ? "Rhipo" : "Rrup";
    $("r-sitios").innerHTML = RES.map(function (o) {
      var p = o.imt.pga.res, dUsada = S.tipo === "intraplaca" ? o.d.rhipo : o.d.rrup;
      var h = "<div class='res-sitio'><h3>" + esc(o.sitio.nombre) + "</h3>";
      h += "<div class='cifras'>" +
        "<div class='cifra destacada'><span>PGA (mediana)</span><b>" + g3(p.p50) + " <small>g</small></b><small>68 %: " + g3(p.p16) + " – " + g3(p.p84) + " g</small></div>" +
        "<div class='cifra'><span>Intensidad (IMM)</span><b>" + chipMmi(o.mmi.p50) + " <small>" + f(o.mmi.p50, 1) + "</small></b><small>" + ES.descripcion(o.mmi.p50) + "; 68 %: " + f(o.mmi.p16, 1) + "–" + f(o.mmi.p84, 1) + "</small></div>" +
        "<div class='cifra'><span>Distancia (" + dEtq + ")</span><b>" + f(dUsada, 0) + " <small>km</small></b><small>Rjb " + f(o.d.rjb, 0) + " km" + (S.tipo !== "cortical" ? (o.ta ? " · trasarco" : " · antearco") : "") + "</small></div>" +
        "</div>";
      h += "<p class='nota'>Vs30 " + (o.sitio.medido ? "medido" : "estimado") + " · " + o.sitio.vs30 +
        " m/s. El intervalo de IMM solo refleja la variación de PGA. No incluye el error de conversión.</p>";
      h += "<p class='nota prob'>Probabilidad de superar, con este sismo: " + o.exc.map(function (e) {
        return "<b>" + e[0] + " g</b> " + pct(e[1]);
      }).join(" · ") + "</p>";
      var imts = ["pga", "0.2", "1", "pgv"].filter(function (k) { return o.imt[k]; });
      h += "<div class='tabla' tabindex='0' role='region' aria-label='Resultados por modelo'><table><thead><tr><th>Modelo</th><th>Peso PGA y SA</th>" + imts.map(function (k) { return "<th>" + ETQ_IMT[k] + "</th>"; }).join("") + "<th>σ (ln PGA)</th></tr></thead><tbody>";
      o.imt.pga.comps.forEach(function (c, j) {
        h += "<tr><td>" + esc(c.nombre) + "<br><small>" + ES.componente(c.id) + "</small></td><td>" + f(c.w, 2) + "</td>" + imts.map(function (k) {
          var cc = o.imt[k].comps.filter(function (x) { return x.id === c.id; })[0];
          return "<td>" + (cc ? (k === "pgv" ? f(Math.exp(cc.mu), 1) : g3(Math.exp(cc.mu))) : "—") + "</td>";
        }).join("") + "<td>" + f(c.sigma, 2) + "</td></tr>";
      });
      h += "<tr><th>Mezcla, mediana (16–84)</th><th>1</th>" + imts.map(function (k) {
        var r = o.imt[k].res, fx = k === "pgv" ? function (x) { return f(x, 1); } : g3;
        return "<th>" + fx(r.p50) + " <small>(" + fx(r.p16) + "–" + fx(r.p84) + ")</small></th>";
      }).join("") + "<th></th></tr>";
      h += "</tbody></table></div>";
      if (convencion(o.imt.pga.comps).includes(" + "))
        h += "<p class='nota'>Se combinan dos convenciones horizontales sin convertirlas. La mezcla es aproximada.</p>";
      if (o.imt.pgv) {
        h += "<p class='nota'>Pesos de PGV: " + o.imt.pgv.comps.map(function (c) {
          return c.corto + " " + f(c.w, 3);
        }).join(" · ") + ". Intensidad a partir de la PGV: " + f(o.mmiPgv, 1) + " (" + ES.romano(o.mmiPgv) + ").</p>";
      } else h += "<p class='nota'>PGV no disponible para los modelos activos.</p>";
      if (o.avisos.length) h += "<p class='aviso'>Límites de los modelos activos. " + esc(o.avisos.join("; ")) + ".</p>";
      return h + "</div>";
    }).join("");
  }

  // ---------------------------------------------------------------- mapa
  // El mapa se arma la primera vez que se ve: así el inicio no pide nada a servicios externos.
  var intentado = false, porEncuadrar = true, porMalla = false, fondoElegido = "topo";
  function mapaVisible() { return document.body.dataset.vista === "detalle" && !$("mesa-mapa").hidden; }
  function mostrarMapa() {
    if (!SLAB) return;
    if (!intentado) {
      intentado = true;
      try { iniciarMapa(); if (R && !R.error) { pintarMapa(); programarMalla(); } }
      catch (e) {
        mapa = null;
        $("mapa").parentElement.hidden = true;
        $("m-base").disabled = $("s-agregar").disabled = true;
        $("m-estado").textContent = "Mapa no disponible. Usa coordenadas para agregar sitios. El cálculo y el CSV siguen disponibles.";
      }
    }
    if (!mapa) return;
    mapa.invalidateSize();
    if (porEncuadrar) encuadrar();
    if (porMalla) programarMalla();
  }

  var mapa = null, capaFallas = null, capaRuptura = null, capaSitios = null, capaImg = null, modoSitio = false;

  function iniciarMapa() {
    mapa = L.map("mapa", { zoomControl: true, preferCanvas: true, fadeAnimation: false }).setView([-1.2, -78.4], 7);
    var osm = '© <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>';
    var bases = {
      osm: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: osm }),
      topo: L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17,
        attribution: 'Datos ' + osm + ', SRTM · Mapa © <a href="https://services.opentopomap.org/about">OpenTopoMap (CC BY-SA)</a>' }),
      esri: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19, attribution: '© <a href="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer">Esri</a>, Vantor, Earthstar Geographics y comunidad de usuarios SIG' })
    };
    var fondo = null;
    Object.values(bases).forEach(function (capa) {
      capa.on("tileerror", function () {
        if (fondo === capa) $("m-estado").textContent = "No se cargaron algunas teselas del fondo. Las capas locales y los resultados siguen disponibles.";
      });
    });
    function ponerFondo() {
      if (fondo) mapa.removeLayer(fondo);
      $("m-estado").textContent = "";
      fondo = bases[$("m-base").value] || null;
      if (fondo) fondo.addTo(mapa);
    }
    $("m-base").value = fondoElegido;
    $("m-base").addEventListener("change", ponerFondo);
    ponerFondo();
    mapa.createPane("malla"); mapa.getPane("malla").style.zIndex = 350; mapa.getPane("malla").style.pointerEvents = "none";
    capaFallas = L.geoJSON({ type: "FeatureCollection", features: FALLAS }, {
      attribution: '<a href="https://github.com/GEMScienceTools/gem-global-active-faults">GEM (CC BY-SA 4.0)</a>',
      style: estiloFalla,
      onEachFeature: function (ft, capa) {
        capa.bindTooltip(esc(ft.properties._nombre), { sticky: true });
        capa.on("click", function (e) {
          L.DomEvent.stopPropagation(e);
          if (modoSitio) { agregarSitio(e.latlng); return; }
          if (S.tipo !== "cortical") { popupPunto(e.latlng); return; }
          marcar("sismo"); aplicarFalla(ft.properties.catalog_id); llenarFormulario(); calcular(); encuadrar();
        });
      }
    }).addTo(mapa);
    capaRuptura = L.layerGroup().addTo(mapa);
    capaSitios = L.layerGroup().addTo(mapa);
    L.control.layers({}, { "Fallas GEM": capaFallas }, { collapsed: true }).addTo(mapa);
    document.querySelector(".leaflet-control-layers-toggle").setAttribute("aria-label", "Capas locales");
    L.control.scale({ imperial: false }).addTo(mapa);
    mapa.on("resize", function () {
      if (R && !R.error) pintarSitiosMapa();
    });
    mapa.on("click", function (e) {
      if (modoSitio) { agregarSitio(e.latlng); return; }
      popupPunto(e.latlng);
    });
  }

  function estiloFalla(ft) {
    var sel = S.tipo === "cortical" && ft.properties.catalog_id === S.falla;
    return { color: sel ? "#9a4a17" : "#5b4636", weight: sel ? 3 : 1.4, opacity: sel ? 0.95 : 0.6 };
  }

  var CUANTILES = { "0.5": "mediana", "0.84134475": "percentil 84", "0.15865525": "percentil 16" };
  function medidaMapa(valor) {
    var etiqueta = S.medida === "mmi" ? "IMM" : ETQ_IMT[S.medida].split(" (")[0];
    var unidad = S.medida === "pgv" ? " cm/s" : S.medida === "mmi" ? "" : " g";
    return etiqueta + ", " + CUANTILES[S.perc] + " · " + (S.medida === "mmi" ? f(valor, 1) : g3(valor)) + unidad;
  }
  function ladoMapa(ta) {
    return S.tipo === "cortical" ? "" : (ta ? " · trasarco" : " · antearco");
  }

  function pintarMapa() {
    capaFallas.setStyle(estiloFalla);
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
    pintarSitiosMapa();
  }

  function pintarSitiosMapa() {
    capaSitios.clearLayers();
    var estrecho = mapa.getSize().x < 500;
    RES.forEach(function (o, i) {
      var medida = S.medida === "mmi" ? o.mmi : o.imt[S.medida].res;
      var valor = medida[S.perc === "0.5" ? "p50" : +S.perc < 0.5 ? "p16" : "p84"];
      var etiqueta = "<b>" + esc(o.sitio.nombre) + "</b> · " + medidaMapa(valor) + "<br>Sitio · Vs30 " + o.sitio.vs30 + " m/s" + ladoMapa(o.ta);
      var marcador = L.circleMarker([o.sitio.lat, o.sitio.lon], { radius: 6, color: "#1f2328", weight: 2, fillColor: "#ffffff", fillOpacity: 1 })
        .addTo(capaSitios);
      marcador.bindPopup(etiqueta, { maxWidth: Math.max(160, mapa.getSize().x - 80) });
      if (!estrecho) marcador.bindTooltip(etiqueta, { permanent: i < 4, direction: "auto", className: "valor-sitio", offset: [8, 0] });
    });
  }

  function encuadrar() {
    if (!R || R.error) return;
    porEncuadrar = !mapa || !mapaVisible();
    if (porEncuadrar) return;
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
    var valor = valorPunto(lon, lat, S.vs30mapa, S.medida, +S.perc);
    var ta = S.tipo !== "cortical" && GE.esTrasarco(SLAB, lon, lat);
    var ctx = contexto(R, d, S.vs30mapa, ta);
    var avisos = ES.evaluar(S.tipo, ctx, S.medida === "mmi" ? "pga" : S.medida, pesos())
      .map(function (c) {
        var fr = ES.fueraDeRango(c.id, ctx);
        return fr.length ? c.corto + " · " + fr.join(", ") : "";
      }).filter(Boolean);
    var h = "<b>" + medidaMapa(valor) + "</b><br>Mapa · Vs30 " + S.vs30mapa + " m/s" + ladoMapa(ta) +
      (S.tipo === "intraplaca" ? " · Rhipo " + f(d.rhipo, 0) : " · Rrup " + f(d.rrup, 0)) + " km<br>" +
      (avisos.length ? "Límites de uso. " + esc(avisos.join(" / ")) + ".<br>" : "") +
      "<button type='button' class='boton mini' data-acc='sitio'>Agregar como sitio</button>" +
      (S.tipo !== "cortical" ? " <button type='button' class='boton suave mini' data-acc='fuente'>Mover la fuente aquí</button>" : "");
    var pop = L.popup({ maxHeight: 220, maxWidth: Math.max(160, mapa.getSize().x - 80) }).setLatLng(ll).setContent(h).openOn(mapa);
    var el = pop.getElement();
    el.querySelector("[data-acc=sitio]").addEventListener("click", function () { mapa.closePopup(); agregarSitio(ll); });
    var bf = el.querySelector("[data-acc=fuente]");
    if (bf) bf.addEventListener("click", function () {
      mapa.closePopup(); marcar("sismo");
      S.lon = +lon.toFixed(3); S.lat = +lat.toFixed(3);
      if (S.tipo === "intraplaca") {
        var zs = GE.profundidadSlab(SLAB, S.lon, S.lat);
        if (zs !== null) S.prof = Math.round(zs + 10);
      }
      llenarFormulario(); calcular();
    });
  }

  function agregarSitio(ll) {
    modoSitio = false; $("s-agregar").classList.remove("modo-activo"); marcar("lugar");
    S.sitios.push({ nombre: "Sitio " + (S.sitios.length + 1), lon: +ll.lng.toFixed(4), lat: +ll.lat.toFixed(4), vs30: S.vs30mapa, trasarco: "auto", medido: false });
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
    porMalla = !mapaVisible();
    if (porMalla) return;
    var semi = S.tipo === "cortical" ? Math.max(90, Math.min(220, 2.5 * (R.L || 40))) : (S.tipo === "interfase" ? 420 : 260);
    var c = R.hipo.ll, k = Math.cos(c[1] * Math.PI / 180) * 111.195;
    var dlon = semi / k, dlat = semi / 111.195;
    var lon0 = c[0] - dlon, lon1 = c[0] + dlon, lat0 = c[1] - dlat, lat1 = c[1] + dlat;
    var N = S.tipo === "interfase" ? 64 : 72, q = +S.perc;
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
    var pe = CUANTILES[S.perc];
    var h = "<b>" + tit + ", " + pe + "</b>";
    if (S.medida === "mmi" || S.medida === "pgv") {
      if (S.medida === "pgv") h += "<div class='aclaracion'>Colores según la IMM</div>";
      for (var m = 10; m >= 2; m--) h += "<div><i style='background:" + COLORES_MMI[m - 1] + "'></i>" + ES.romano(m) + "</div>";
    } else {
      for (var i = CORTES.length - 1; i >= 0; i--) h += "<div><i style='background:" + PALETA[i] + "'></i>" + (i === CORTES.length - 1 ? "≥ " + CORTES[i] : CORTES[i] + "–" + CORTES[i + 1]) + "</div>";
    }
    d.innerHTML = h;
    $("m-nota").textContent = "Colores: " + tit.replace(/ \(.*\)/, "") + " de la mezcla de modelos (" + pe + ") con Vs30 = " + S.vs30mapa + " m/s en todo el mapa. Toca un punto para calcular el valor en esas coordenadas. Toca un marcador para ver el valor con los datos del sitio.";
  }
  // ---------------------------------------------------------------- gráficos
  var PERIODOS = [0.01, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3, 4];
  function tablaCurva(id, titulo, eje, mezcla, series, marcas) {
    function valor(v) { return Number.isFinite(v) ? v.toPrecision(5) : "—"; }
    var html = "<table><caption>" + esc(titulo) + "</caption><thead><tr>";
    var columnas = [eje, "Mezcla P16", "Mezcla P50", "Mezcla P84"].concat(series.map(function (m) { return m.etiqueta; }));
    columnas.forEach(function (c) { html += "<th scope='col'>" + esc(c) + "</th>"; });
    html += "</tr></thead><tbody>";
    mezcla.forEach(function (p, i) {
      html += "<tr><th scope='row'>" + Number(p[0].toPrecision(6)) + "</th>";
      [p[2], p[1], p[3]].concat(series.map(function (m) { return m.puntos[i][1]; })).forEach(function (v) {
        html += "<td>" + valor(v) + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table>";
    if (marcas) {
      html += "<table><caption>Marcadores de los sitios</caption><thead><tr><th>Sitio</th><th>" + eje + "</th><th>PGA P50 (g)</th></tr></thead><tbody>";
      marcas.forEach(function (m) {
        html += "<tr><th scope='row'>" + esc(m.texto) + "</th><td>" + valor(m.x) + "</td><td>" + valor(m.y) + "</td></tr>";
      });
      html += "</tbody></table>";
    }
    $(id).innerHTML = html;
  }

  function graficos() {
    var sel = $("e-sitio");
    var prev = sel.value;
    sel.innerHTML = S.sitios.map(function (s, i) { return "<option value='" + i + "'>" + esc(s.nombre) + "</option>"; }).join("");
    if (prev && +prev < S.sitios.length) sel.value = prev;
    if (!R || R.error || !RES.length) { $("g-espectro").innerHTML = ""; $("g-atenuacion").innerHTML = ""; return; }
    dibujarCurvas($("g-espectro"), +sel.value || 0, "espectro");
    dibujarCurvas($("g-atenuacion"), +sel.value || 0, "atenuacion");
  }
  // cual: "espectro" o "atenuacion". Con ancho, el dibujo es para el informe y no toca las tablas.
  function dibujarCurvas(cont, i, cual, ancho, alto) {
    var o = RES[i];
    if (cual === "atenuacion") return atenuacion(cont, o, ancho, alto);
    var w = pesos(), modelos = GM.MODELOS[S.tipo];
    var series = modelos.map(function (m, k) {
      if (!(w[m.id] > 0)) return null;
      var pts = PERIODOS.map(function (T) { var r = m.f(o.ctx, T); return [T, r ? Math.exp(r.ln) : NaN]; });
      return { etiqueta: m.corto, clase: "s-m" + k, trazo: "discontinua", puntos: pts };
    }).filter(Boolean);
    var mez = PERIODOS.map(function (T) { var c = ES.evaluar(S.tipo, o.ctx, T, w); var r = ES.resumen(c); return [T, r.p50, r.p16, r.p84]; });
    if (!ancho) tablaCurva("t-espectro", o.sitio.nombre + " · SA (g), 5 % de amortiguamiento", "Período (s)", mez, series);
    series.push({ etiqueta: "Mezcla", clase: "s-mez", puntos: mez.map(function (p) { return [p[0], p[1]]; }), banda: mez.map(function (p) { return [p[0], p[2], p[3]]; }) });
    GR.curvas(cont, { ancho: ancho, alto: alto, titulo: "Espectro en " + o.sitio.nombre, guias: toc.edificio && extra.pisos ? [{ x: periodo(extra.pisos), texto: extra.pisos === 1 ? "1 piso" : extra.pisos + " pisos" }] : [], etqX: "Período (s)", etqY: "SA (g)", logX: true, logY: true, series: series });
  }
  // Período aproximado de un edificio de hormigón armado sin muros: T = 0.055·h^0.9 (NEC-SE-DS), con 3 m por piso.
  function periodo(pisos) { return 0.055 * Math.pow(3 * pisos, 0.9); }

  // Atenuación a lo largo de la línea epicentro → sitio.
  function atenuacion(cont, o, ancho, alto) {
    var w = pesos(), modelos = GM.MODELOS[S.tipo];
    var h = R.hipo.ll, pr = GE.proyeccion(h[0], h[1]), ps = pr.xy(o.sitio.lon, o.sitio.lat);
    var dd = Math.hypot(ps[0], ps[1]), ux = dd > 0.5 ? ps[0] / dd : 1, uy = dd > 0.5 ? ps[1] / dd : 0;
    var xmax = Math.max(300, dd * 1.3), muestras = [];
    for (var t = 0; t <= xmax; t += xmax / 120) {
      var ll = pr.ll(ux * t, uy * t), d = GE.distancias(R, ll[0], ll[1]);
      var ta = S.tipo === "cortical" ? false : GE.esTrasarco(SLAB, ll[0], ll[1]);
      muestras.push({ d: S.tipo === "intraplaca" ? d.rhipo : d.rrup, ctx: contexto(R, d, o.sitio.vs30, ta, o.sitio.medido) });
    }
    muestras.sort(function (a, b) { return a.d - b.d; });
    var series2 = modelos.map(function (m, k) {
      if (!(w[m.id] > 0)) return null;
      return { etiqueta: m.corto, clase: "s-m" + k, trazo: "discontinua", puntos: muestras.map(function (s) { var r = m.f(s.ctx, "pga"); return [Math.max(1, s.d), r ? Math.exp(r.ln) : NaN]; }) };
    }).filter(Boolean);
    var mz = muestras.map(function (s) { var r = ES.resumen(ES.evaluar(S.tipo, s.ctx, "pga", w)); return [Math.max(1, s.d), r.p50, r.p16, r.p84]; });
    series2.push({ etiqueta: "Mezcla", clase: "s-mez", puntos: mz.map(function (p) { return [p[0], p[1]]; }), banda: mz.map(function (p) { return [p[0], p[2], p[3]]; }) });
    var marcas = RES.map(function (r) { return { x: Math.max(1, S.tipo === "intraplaca" ? r.d.rhipo : r.d.rrup), y: r.imt.pga.res.p50, texto: r.sitio.nombre, clase: "s-mez" }; });
    if (!ancho) tablaCurva("t-atenuacion", o.sitio.nombre + " · PGA (g), distancias del gráfico con mínimo de 1 km",
      (S.tipo === "intraplaca" ? "Rhipo" : "Rrup") + " (km)", mz, series2.slice(0, -1), marcas);
    GR.curvas(cont, { ancho: ancho, alto: alto,
      titulo: "PGA con la distancia", etqX: (S.tipo === "intraplaca" ? "Distancia hipocentral" : "Distancia a la ruptura, Rrup") + " (km)", etqY: "PGA (g)",
      logX: true, logY: true, series: series2, marcas: marcas
    });
  }

  // ---------------------------------------------------------------- CSV
  function convencion(comps) {
    return Array.from(new Set(comps.map(function (c) { return ES.componente(c.id); }))).join(" + ");
  }

  function csv() {
    var filas = [["sitio", "lon", "lat", "vs30", "trasarco", "rjb_km", "rrup_km", "rhipo_km", "modelo", "peso", "pga_g", "sa02_g", "sa10_g", "pgv_cms", "sigma_ln_pga", "peso_pgv",
      "vs30_origen", "componente", "componente_pgv", "avisos", "mw", "h_km", "area_objetivo_km2",
      "area_efectiva_km2", "cortes_con_datos", "cortes_previstos", "imm_pga", "alcance_imm", "sa_amortiguamiento_pct"]];
    RES.forEach(function (o) {
      function metadatos(rama, velocidad, imm) {
        var limites = rama ? ES.fueraDeRango(rama.id, o.ctx) : o.avisos;
        return [o.sitio.medido ? "medido" : "estimado", rama ? ES.componente(rama.id) : convencion(o.imt.pga.comps),
          velocidad ? convencion(velocidad) : "", R.avisos.concat(limites).join(" / "), S.mw, R.hipo.z,
          R.areaObjetivo ?? "", R.areaEfectiva ?? "", R.cortesConDatos ?? "", R.cortesPrevistos ?? "",
          imm.toFixed(3), "Worden 2012 solo PGA sin dispersión de conversión", 5];
      }
      o.imt.pga.comps.forEach(function (c) {
        function v(k) { var x = o.imt[k] && o.imt[k].comps.filter(function (y) { return y.id === c.id; })[0]; return x ? Math.exp(x.mu).toPrecision(4) : ""; }
        var velocidad = o.imt.pgv && o.imt.pgv.comps.find(function (x) { return x.id === c.id; });
        filas.push([o.sitio.nombre, o.sitio.lon, o.sitio.lat, o.sitio.vs30, o.ta, o.d.rjb.toFixed(2), o.d.rrup.toFixed(2), o.d.rhipo.toFixed(2), c.nombre, c.w.toFixed(3), v("pga"), v("0.2"), v("1"), v("pgv"), c.sigma.toFixed(3), velocidad ? velocidad.w.toFixed(6) : ""].concat(
          metadatos(c, velocidad && [velocidad], ES.mmi("pga", Math.exp(c.mu)))));
      });
      ["p16", "p50", "p84"].forEach(function (p) {
        function v(k) { return o.imt[k] ? o.imt[k].res[p].toPrecision(4) : ""; }
        filas.push([o.sitio.nombre, o.sitio.lon, o.sitio.lat, o.sitio.vs30, o.ta, o.d.rjb.toFixed(2), o.d.rrup.toFixed(2), o.d.rhipo.toFixed(2), "mezcla_" + p, "", v("pga"), v("0.2"), v("1"), v("pgv"), "", ""].concat(
          metadatos(null, o.imt.pgv && o.imt.pgv.comps, o.mmi[p])));
      });
    });
    var ej = deEjemplo();
    var txt = "# Escenario" + (ej[0] === "todo" || ej.length === 3 ? " de ejemplo" : ej.length ? " (de ejemplo: " + ej.join(" y ") + ")" : "") + ": " + S.tipo + ", Mw " + S.mw + (S.tipo === "cortical" ? ", falla " + S.falla : ", " + S.lon + " " + S.lat) + "\n" +
      filas.map(function (r) { return r.map(function (x) { var s = String(x); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(","); }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv" }));
    a.download = "escenario-sismico.csv"; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // ---------------------------------------------------------------- eventos
  // Cada tipo de fuente arranca en un punto razonable propio (frente a Esmeraldas
  // para la interfase; bajo el nido de Puyo para la intraplaca).
  function cambiarTipo(tipo) {
    descartarBorrador();
    var antes = S.tipo;
    S.tipo = tipo;
    if (S.tipo === "interfase" && antes !== "interfase") {
      S.lon = -80.1; S.lat = 0.2; if (S.mw < 7) S.mw = 7.8;
    }
    if (S.tipo === "intraplaca" && antes !== "intraplaca") {
      S.lon = -77.9; S.lat = -1.6; if (S.mw > 7.5) S.mw = 7;
      var zs = GE.profundidadSlab(SLAB, S.lon, S.lat);
      S.prof = zs !== null ? Math.round(zs + 10) : 150;
    }
  }
  function eventos() {
    $("f-tipo").addEventListener("change", function () { marcar("sismo"); cambiarTipo(this.value); llenarFormulario(); calcular(); encuadrar(); });
    $("f-falla").addEventListener("change", function () { marcar("sismo"); aplicarFalla(this.value); llenarFormulario(); calcular(); encuadrar(); });
    ["f-mw", "f-mec", "f-buz", "f-lado", "f-ztop", "f-zbot", "f-lon", "f-lat", "f-prof", "f-itop", "f-ibot", "o-medida", "o-perc", "o-vs30"].forEach(function (id) {
      $(id).addEventListener("change", function () { if (id === "f-mw") marcar("magnitud"); else if (id[0] === "f") marcar("sismo"); leerFormulario(); calcular(); });
    });
    $("f-centro").addEventListener("input", function () { marcar("sismo"); leerFormulario(); calcular(); });
    $("f-mw").addEventListener("input", function () { marcar("magnitud"); leerFormulario(); calcular(); });
    $("o-pesos").addEventListener("change", function (e) {
      var id = e.target.dataset.peso; if (!id) return;
      S.pesos[id] = e.target.valueAsNumber; calcular();
    });
    function cambioSitio(e) {
      var caja = e.target.closest("[data-i]"); if (!caja) return;
      var s = S.sitios[+caja.dataset.i];
      marcar(caja.classList.contains("sitio") ? "lugar" : "suelo");
      if (e.target.dataset.clase !== undefined || ["lon", "lat", "vs30"].includes(e.target.dataset.k)) {
        s.medido = false;
        document.querySelector(".suelo-sitio[data-i='" + caja.dataset.i + "'] [data-k=medido]").checked = false;
      }
      if (e.target.dataset.clase !== undefined) {
        if (e.target.value) { s.vs30 = +e.target.value; caja.querySelector("[data-k=vs30]").value = s.vs30; }
      } else {
        var k = e.target.dataset.k;
        if (k === "medido") s.medido = e.target.checked;
        else if (k === "nombre" || k === "trasarco") s[k] = e.target.value;
        else {
          s[k] = e.target.valueAsNumber;
          if (k === "vs30") caja.querySelector("[data-clase]").value = "";
        }
        if (k === "nombre") document.querySelector(".suelo-sitio[data-i='" + caja.dataset.i + "'] h3").textContent = s.nombre;
      }
      calcular();
    }
    $("s-lista").addEventListener("change", cambioSitio);
    $("s-suelos").addEventListener("change", cambioSitio);
    $("s-lista").addEventListener("click", function (e) {
      var i = e.target.dataset.quitar; if (i === undefined) return;
      marcar("lugar"); S.sitios.splice(+i, 1); pintarSitios(); calcular();
      document.querySelectorAll(".sitio [data-k=nombre]")[Math.min(+i, S.sitios.length - 1)].focus();
    });
    $("s-lat").addEventListener("input", function () { this.setCustomValidity(""); });
    $("s-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var lat = $("s-lat"), lon = $("s-lon");
      if (Math.abs(lat.valueAsNumber) >= 90) {
        lat.setCustomValidity("La latitud debe estar entre −90 y 90 grados, sin los polos.");
        lat.reportValidity();
        return;
      }
      marcar("lugar");
      S.sitios.push({ nombre: "Sitio " + (S.sitios.length + 1), lon: lon.valueAsNumber, lat: lat.valueAsNumber,
        vs30: S.vs30mapa, trasarco: "auto", medido: false });
      modoSitio = false;
      $("s-agregar").classList.remove("modo-activo");
      this.reset();
      $("s-nuevo").open = false;
      pintarSitios(); calcular(); encuadrar();
      document.querySelector(".sitio:last-child [data-k=nombre]").focus();
    });
    $("s-agregar").addEventListener("click", function () {
      modoSitio = !modoSitio; this.classList.toggle("modo-activo", modoSitio);
      nota(modoSitio ? "Toca el mapa donde quieres el nuevo sitio." : "");
    });
    $("e-sitio").addEventListener("change", graficos);
  }

  function eventosDatos() {
    function copiar(sinSitios) {
      var u = enlace(sinSitios);
      (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () {
        nota(sinSitios ? "Enlace sin sitios copiado." : "Enlace completo copiado.");
      }, function () { prompt("Copia el enlace", u); });
    }
    $("i-enlace").addEventListener("click", function () { copiar(false); });
    $("i-sin-sitios").addEventListener("click", function () { copiar(true); });
    $("i-guardar").addEventListener("change", function () {
      preferencia(this.checked);
      if (this.checked && RES.length) guardar();
    });
    var menu = document.querySelector(".menu-informe");
    menu.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { menu.open = false; menu.querySelector("summary").focus(); }
    });
    menu.addEventListener("focusout", function (e) {
      if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
    });
    $("i-csv").addEventListener("click", csv);
    $("i-borrar").addEventListener("click", function () {
      importacion = soloFuente = false;
      S = JSON.parse(JSON.stringify(INICIAL));
      toc = {}; extra.pisos = 0; extra.ejemplo = false; extra.estudio = {};
      preferencia(false);
      $("s-form").reset();
      $("s-lat").setCustomValidity("");
      modoSitio = false;
      $("s-agregar").classList.remove("modo-activo");
      $("m-base").value = fondoElegido = "local";
      $("m-base").dispatchEvent(new Event("change"));
      ultimoValido = JSON.parse(JSON.stringify(INICIAL));
      if (history.replaceState) history.replaceState(null, "", location.pathname + location.hash);
      if (SLAB) {
        aplicarFalla(S.falla); llenarFormulario(); calcular(); encuadrar();
      }
      menu.open = !!$("i-error").textContent; // si no se pudo borrar, el aviso queda a la vista
      document.dispatchEvent(new Event("borrado"));
      if (document.body.dataset.vista !== "detalle") vista("inicio", "inicio");
      nota($("i-error").textContent || "Escenario local borrado. Guardado desactivado.");
    });
  }

  function notaMw() {
    $("f-mw-nota").innerHTML = "¿Tienes la magnitud de una ruptura medida en campo? Calcúlala en la <a href='https://henryconteron.github.io/calculadora-paleosismica/'>calculadora paleosísmica</a> y escríbela aquí.";
  }

  // ---------------------------------------------------------------- lo que usan las fichas y el informe
  window.Escena = {
    $: $, esc: esc, f: f, g3: g3, pct: pct, chip: chipMmi, aviso: nota, vista: vista, abrirPanel: abrirPanel, marcar: marcar, guardar: guardar,
    S: function () { return S; }, R: function () { return R; }, RES: function () { return RES; }, toc: function () { return toc; }, extra: extra,
    fallas: function () { return FALLAS; }, falla: function (id) { return FALLA_ID[id === undefined ? S.falla : id]; }, slab: function () { return SLAB; }, contorno: function () { return CONTORNO; },
    largo: largoFalla, distanciaTraza: distanciaTraza, cabida: cabida, mayorQueCabe: mayorQueCabe, datosCara: datosCara, hacia: function (az) { return PUNTO_ES[brujula(az)]; }, intensidad: intensidad, aplicarFalla: aplicarFalla, cambiarTipo: cambiarTipo,
    valorPunto: valorPunto, evaluar: evaluarSitio, colores: COLORES_MMI, periodo: periodo, clases: CLASES_NEC, deEjemplo: deEjemplo, esEjemplo: esEjemplo,
    espectral: function (o, T) { return ES.resumen(ES.evaluar(S.tipo, o.ctx, T, pesos())); }, pesos: pesos,
    curvas: function (cont, i, cual, ancho, alto) { dibujarCurvas(cont, i, cual, ancho, alto); },
    // Un cambio hecho desde una ficha: escribe en los mismos campos que las secciones completas.
    cambiar: function (k, hacer) { if (k) marcar(k); hacer(S); llenarFormulario(); calcular(); encuadrar(); },
    ejemplo: function () {
      importacion = soloFuente = false;
      S = JSON.parse(JSON.stringify(base)); toc = { sismo: true, magnitud: true, lugar: true, suelo: true }; extra.ejemplo = true;
      llenarFormulario(); calcular(); encuadrar();
    }
  };

  // ---------------------------------------------------------------- inicio
  eventosDatos();
  // Los datos pueden llegar antes de que cargue js/fichas.js: se espera a los dos.
  var pagina = new Promise(function (ok) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ok); else ok(); });
  Promise.all([cargarDatos(), pagina]).then(function () {
    var opts = FALLAS.slice().sort(function (a, b) { return a.properties._nombre.localeCompare(b.properties._nombre, "es"); });
    $("f-falla").innerHTML = opts
      .map(function (ft) { return "<option value='" + esc(ft.properties.catalog_id) + "'>" + esc(etiquetaFalla(ft)) + "</option>"; }).join("");
    var guardado = null, problema = "";
    try {
      $("i-guardar").checked = localStorage.getItem(PAUSA) !== "1";
      if ($("i-guardar").checked) guardado = localStorage.getItem(CLAVE);
    } catch (e) {
      $("i-guardar").checked = false;
      $("i-error").textContent = "Almacenamiento bloqueado. Cambios solo en memoria.";
    }
    aplicarFalla(S.falla); base = JSON.parse(JSON.stringify(S)); S = JSON.parse(JSON.stringify(INICIAL));
    try {
      var lectura = Estado.leer(INICIAL, location.search, guardado, FALLA_ID), q = new URLSearchParams(location.search);
      S = lectura.estado;
      importacion = lectura.parcial;
      soloFuente = lectura.soloFuente;
      if (lectura.usarGem || (!guardado && (!location.search || importacion))) aplicarFalla(S.falla);
      var previo = null;
      if (guardado) { try { previo = JSON.parse(localStorage.getItem(CLAVE_FICHAS)); } catch (e) { previo = null; } }
      if (previo && previo.toc && typeof previo.toc === "object") {
        ["sismo", "magnitud", "lugar", "suelo", "edificio"].forEach(function (k) { if (previo.toc[k] === true) toc[k] = true; });
        if (previo.pisos >= 1 && previo.pisos <= 20) extra.pisos = Math.round(previo.pisos);
        extra.ejemplo = previo.ejemplo === true;
        ["e-nombre", "e-autor", "e-curso", "e-notas"].forEach(function (k) { if (previo.estudio && typeof previo.estudio[k] === "string") extra.estudio[k] = previo.estudio[k]; });
      } else if (guardado) toc = deducir(S);
      if (q.has("v")) toc = { sismo: true, magnitud: true, lugar: !soloFuente, suelo: !soloFuente };
      else if (importacion) toc.lugar = toc.suelo = true;
      else if (location.search) toc = { sismo: DE_SISMO.some(function (k) { return q.has(k); }), magnitud: q.has("mw"), lugar: q.has("sitios"), suelo: q.has("sitios") };
    } catch (e) {
      problema = "No se pudo abrir el escenario. " + e.message + " Revisa el enlace o vuelve a los valores iniciales.";
    }
    $("i-guardar").disabled = false;
    $("s-form").querySelector("button").disabled = false;
    llenarFormulario(); notaMw(); eventos();
    if (problema) { invalidar(problema); $("aviso-importacion").hidden = false; $("aviso-importacion").textContent = problema; }
    else { calcular(); encuadrar(); }
    document.dispatchEvent(new Event("borrado")); // escribe en el inicio los datos del estudio
    ruta();
    window.addEventListener("popstate", ruta);
  }, function (e) {
    $("s-agregar").disabled = $("m-base").disabled = true;
    $("m-estado").textContent = "No se pudieron cargar los datos. El mapa y el cálculo no están disponibles.";
    document.dispatchEvent(new CustomEvent("sindatos", { detail: e.message }));
    abrirPanel("sacudida", true);
    $("r-sitios").innerHTML = "<p class='error' role='alert'>No se pudieron cargar los datos (" + esc(e.message) + "). Si abriste el archivo directamente, usa un servidor local.</p>";
  });
})();
