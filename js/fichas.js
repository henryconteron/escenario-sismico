/* El inicio y las fichas. Cada ficha pregunta una cosa y escribe en los mismos campos que las secciones completas,
   así que da igual por dónde se entre. Lo que la persona no ha puesto sigue siendo de ejemplo y no se da como resultado. */
/* global Escena, Informe, Dibujos, GEOM, ESC */
(function () {
  "use strict";
  var E = window.Escena, I = window.Informe, D = Dibujos, $ = E.$, esc = E.esc, g3 = E.g3, km = D.km;
  var sitio = 0, abierta = null, busca = "", propio = false, v = $("vista-ficha"), listo = false;
  function chip(attr, valor, texto, activa, extra) { return "<button type='button' " + attr + "='" + esc(valor) + "' aria-pressed='" + (activa ? "true" : "false") + "'" + (extra || "") + ">" + texto + "</button>"; }
  function S() { return E.S(); }
  function toc(k) { return !!E.toc()[k]; }
  function unir(l) { return I.unir(l); }

  // ---------------------------------------------------------------- número grande con deslizador
  var CONTROL = {
    mw: { et: "Magnitud", ayuda: "Mw", u: "", min: 4.5, max: 9.2, dec: 1, tope: [4, 9.5] },
    pisos: { et: "Pisos del edificio", u: "pisos", min: 1, max: 20, dec: 0, tope: [1, 20] }
  };
  function dePos(c, p) { return +(c.min + (c.max - c.min) * p / 1000).toFixed(c.dec); }
  function aPos(c, x) { return 1000 * (Math.max(c.min, Math.min(c.max, x)) - c.min) / (c.max - c.min); }
  function control(k, valor, base) {
    var c = CONTROL[k], pos = aPos(c, valor === null ? base : valor), t = valor === null ? "" : valor.toFixed(c.dec);
    return "<div class='f-control" + (valor === null ? " sin" : "") + "' data-control='" + k + "'><div class='f-linea'><label for='c-" + k + "'>" + c.et + (c.ayuda ? "<small>" + c.ayuda + "</small>" : "") + "</label><span class='f-num'><input id='c-" + k + "' inputmode='decimal' autocomplete='off' value='" + t + "' placeholder='?' size='3'>" + (c.u ? "<span class='f-u'>" + c.u + "</span>" : "") + "</span></div>" +
      "<input type='range' min='0' max='1000' step='any' value='" + pos.toFixed(1) + "' style='--p:" + (pos / 1000).toFixed(3) + "' aria-label='" + c.et + "' aria-valuetext='" + (t || "sin poner") + "'></div>";
  }
  function leer(t) { var x = parseFloat(String(t).trim().replace(",", ".").replace("−", "-")); return isFinite(x) ? x : NaN; }

  // ---------------------------------------------------------------- datos que se comparten entre fichas
  var TIPOS = [["cortical", "Una falla"], ["interfase", "Bajo la costa"], ["intraplaca", "Profundo"]];
  var MECANISMO = { R: "inversa", N: "normal", SS: "de rumbo" };
  function falla() { return E.falla(); }
  // Lo que la base GEM no dice de la falla y la página supone. «Lado» no importa si es vertical.
  function supuestoFalla() {
    var p = falla().properties, l = [];
    if (!GEOM.numeroGem(p.average_dip)) l.push("cuánto se inclina");
    if (!p.dip_dir && S().buz < 90) l.push("hacia dónde");
    return l;
  }
  function plano(s) { return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function lugarActual() { var l = S().sitios; sitio = Math.min(sitio, l.length - 1); return l[sitio]; }
  function cercanas(n) {
    var s = lugarActual();
    return E.fallas().map(function (ft) { return { ft: ft, d: E.distanciaTraza(ft, s.lon, s.lat) }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, n);
  }
  function sugeridas() {
    var t = plano(busca.trim()), l;
    if (t) {
      l = E.fallas().filter(function (ft) { return plano(ft.properties._nombre + " " + ft.properties.catalog_id).indexOf(t) >= 0; });
      l.sort(function (a, b) { return (plano(a.properties._nombre).indexOf(t) - plano(b.properties._nombre).indexOf(t)) || E.largo(b) - E.largo(a); });
      return { tit: l.length ? "" : "Ninguna falla de la base se llama así.", l: l.slice(0, 6).map(function (ft) { return [ft, E.largo(ft).toFixed(0) + " km de largo"]; }) };
    }
    if (toc("lugar")) return { tit: "Cerca de " + lugarActual().nombre, l: cercanas(4).map(function (z) { return [z.ft, "a " + km(z.d) + " km, mide " + E.largo(z.ft).toFixed(0)]; }) };
    l = ["Pallatanga", "Quito", "Tena"].map(function (n) { return E.fallas().filter(function (ft) { return ft.properties._nombre === n; }).sort(function (a, b) { return E.largo(b) - E.largo(a); })[0]; }).filter(Boolean);
    return { tit: "Por ejemplo", l: l.map(function (ft) { return [ft, E.largo(ft).toFixed(0) + " km de largo"]; }) };
  }
  function lista() {
    var s = sugeridas();
    return (s.tit ? "<p class='f-et'>" + esc(s.tit) + "</p>" : "") + "<div class='f-lista'>" + s.l.map(function (z) {
      return "<button type='button' data-elige='" + esc(z[0].properties.catalog_id) + "' aria-pressed='" + (toc("sismo") && S().tipo === "cortical" && z[0].properties.catalog_id === S().falla) + "'><b>" + esc(z[0].properties._nombre) + "</b><span>" + z[1] + "</span></button>";
    }).join("") + "</div>";
  }
  function dato(id, et, valor, u) { return "<label class='f-campo'>" + et + "<span class='f-num chico'><input data-dato='" + id + "' inputmode='" + (id === "nombre" ? "text" : "decimal") + "' autocomplete='off' value='" + esc(valor) + "' size='6'>" + (u ? "<span class='f-u'>" + u + "</span>" : "") + "</span></label>"; }
  function pestanasSitios(otro) {
    var l = S().sitios; if (!toc("lugar") || (l.length < 2 && !otro)) return "";
    return "<div class='f-tabs' role='group' aria-label='Lugares'>" + l.slice(0, 12).map(function (s, i) { return chip("data-sitio", i, esc(s.nombre), i === sitio); }).join("") + (otro ? "<button type='button' class='mas' data-otro>Otro lugar</button>" + (l.length > 1 ? "<button type='button' class='quita' data-quita>Quitar</button>" : "") : "") + "</div>";
  }
  function faltan() { return [["sismo", "elegir el sismo"], ["magnitud", "poner la magnitud"], ["lugar", "elegir el lugar"]].filter(function (z) { return !toc(z[0]); }).map(function (z) { return z[1]; }); }
  function resumenFalta(tit) {
    var l = faltan();
    if (l.length) return { tit: tit, vacio: "Falta " + unir(l), nota: "Con eso ya sale la sacudida." };
    if (E.R() && E.R().error) return { tit: tit, vacio: "No se puede calcular", aviso: E.R().error };
    return null;
  }
  function noCabe() { var z = E.cabida(S().mw); return z && !z.cabe ? z : null; }
  function botonTope() { var t = E.mayorQueCabe(); return t && Math.abs(t - S().mw) > 0.04 ? " <button type='button' data-tope='" + t + "'>Usar Mw " + t.toFixed(1) + ", la mayor que cabe</button>" : ""; }

  // ---------------------------------------------------------------- dibujos con el estado actual
  function trazas() { return E.fallas().map(function (ft) { return { id: ft.properties.catalog_id, c: ft.geometry.coordinates }; }); }
  function rupturaMapa() { var R = E.R(); return R && !R.error ? { traza: R.trazaRuptura, contorno: R.contorno, hipo: R.hipo.ll } : null; }
  function puntosSismo() { var R = E.R(), p = []; if (R && !R.error) p = p.concat(R.contorno || [], [R.hipo.ll]); if (S().tipo === "cortical") p = p.concat(falla().geometry.coordinates); else p.push([S().lon, S().lat]); return p; }
  var PAIS = [[-81.1, 1.5], [-75.2, -5]];
  function costaEn(lat) {
    // Cruce más occidental de la costa de Ecuador con esa latitud, para el corte.
    var c = E.contorno(), m = Infinity; if (!c) return -80;
    c.paises.ecuador.concat(c.paises.vecinos).forEach(function (r) { if (r[0][0] < -85) return; for (var i = 1; i < r.length; i++) { var a = r[i - 1], b = r[i]; if ((a[1] - lat) * (b[1] - lat) <= 0 && a[1] !== b[1]) m = Math.min(m, a[0] + (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1])); } });
    return isFinite(m) ? m : -80;
  }
  function escenaCorte(o) {
    var s = S(), R = E.R(), h = R && !R.error ? R.hipo : { ll: [s.lon, s.lat], z: s.tipo === "interfase" ? GEOM.profundidadSlab(E.slab(), s.lon, s.lat) || 20 : s.prof }, lat = h.ll[1];
    o.lat = lat; o.slab = function (l) { return GEOM.profundidadSlab(E.slab(), l, lat); }; o.costa = costaEn(lat); o.frente = GEOM.lonFrente(lat); o.hipo = { lon: h.ll[0], z: h.z };
    o.fondo = s.tipo === "interfase" ? 110 : Math.max(180, h.z + 50); if (s.tipo === "interfase" && R && !R.error) o.ruptura = { z0: R.ztor, z1: R.zbase };
    o.texto = "Corte de este a oeste: la placa de Nazca se hunde bajo el continente y el sismo empieza a " + Math.round(h.z) + " km de profundidad";
    return D.corte(o);
  }
  function escenaCara(o) {
    var z = E.cabida(S().mw), R = E.R();
    if (toc("sismo") && z && R && !R.error) return D.cara(Object.assign(E.datosCara(z, o.w, o.h, o.letra), { sinTexto: o.sinTexto }));
    // Sin falla elegida: el tamaño medio de una falla inversa, sin decir que es una falla concreta.
    var t = GEOM.tamano(S().mw, "R"); return D.cara(Object.assign(o, { largo: t.L * 1.7, ancho: t.W * 1.35, L: t.L, W: t.W, pedido: t.L, d0: t.L * 0.35, baja: t.W * 0.18, hipo: t.W * 0.75, sinTexto: true, texto: "Tamaño medio de la ruptura" }));
  }
  function imm(sit) { var vs = toc("suelo") ? sit.vs30 : S().vs30mapa; return function (lon, lat) { return E.valorPunto(lon, lat, vs, "mmi", 0.5); }; }

  var SUELOS = [[1500, "Roca muy dura", "A"], [1130, "Roca", "B"], [560, "Suelo muy firme o roca blanda", "C"], [270, "Suelo firme", "D"], [150, "Suelo blando: arcilla, relleno", "E"]];
  function claseDe(vs) { return vs >= 1500 ? "A" : vs >= 760 ? "B" : vs >= 360 ? "C" : vs >= 180 ? "D" : "E"; }

  var F = {
    sismo: {
      nombre: "El sismo", da: "Dónde se rompe", panel: "sismo", sigue: "Siguiente: la magnitud", va: "magnitud",
      estado: function () { var s = S(); return { hay: toc("sismo"), texto: s.tipo === "cortical" ? "Falla " + falla().properties._nombre : s.tipo === "interfase" ? "Bajo la costa" : "A " + s.prof + " km de profundidad" }; },
      datos: function () {
        var s = S(), c = s.tipo === "cortical";
        return "<h2 tabindex='-1'>¿Dónde se rompe?</h2><div class='f-chips' role='group' aria-label='Tipo de sismo'>" + TIPOS.map(function (t) { return chip("data-tipo", t[0], t[1], s.tipo === t[0]); }).join("") + "</div>" +
          (c ? "<label class='f-campo'>Busca la falla, o tócala en el mapa<input class='f-texto' data-busca type='search' autocomplete='off' value='" + esc(busca) + "' placeholder='Pallatanga, Quito, Tena…'></label><div data-lista>" + lista() + "</div>" :
            "<p class='f-et'>" + (s.tipo === "interfase" ? "La placa de Nazca se traba con el continente y se suelta, como en Pedernales en 2016. Toca el mapa para mover el centro." : "El sismo ocurre dentro de la placa que se hunde, muy abajo. Toca el mapa para moverlo.") + "</p><div class='f-dos'>" + dato("lon", "Longitud", s.lon, "°") + dato("lat", "Latitud", s.lat, "°") + "</div>" + (s.tipo === "intraplaca" ? dato("prof", "Profundidad", s.prof, "km") : ""));
      },
      escena: function (o) {
        var c = S().tipo === "cortical", si = toc("sismo") || !c, p = si ? puntosSismo() : toc("lugar") ? cercanas(6).reduce(function (a, z) { return a.concat(z.ft.geometry.coordinates); }, [[lugarActual().lon, lugarActual().lat]]) : PAIS;
        if (toc("lugar") && si) p = p.concat(S().sitios.map(function (s) { return [s.lon, s.lat]; }));
        return D.mapa(Object.assign(o, { puntos: p, minimo: c ? 70 : 280, contorno: E.contorno(), fallas: c ? trazas() : [], elegida: c && si ? S().falla : null, ruptura: si ? rupturaMapa() : null, sitios: toc("lugar") ? S().sitios : [], tocar: c, texto: "Mapa de fallas de Ecuador" }));
      },
      resultado: function () {
        var s = S(), R = E.R(), l;
        if (s.tipo === "cortical") {
          if (!toc("sismo")) return { tit: "La falla", vacio: "Elige una", nota: "Son las fallas activas de la base mundial GEM. No están todas." };
          l = supuestoFalla();
          return { tit: "Se rompe la falla", valor: esc(falla().properties._nombre), clase: "nombre", nota: "Falla " + MECANISMO[s.mec] + " de " + km(E.largo(falla())) + " km de largo. Se inclina " + s.buz + "°" + (R && R.azBuz !== undefined && s.buz < 90 ? " hacia el " + E.hacia(R.azBuz) : "") + ".",
            avisoHtml: l.length ? "La base no dice " + l.join(" ni ") + ": está supuesto. <button type='button' data-detalle>Cambiarlo</button>" : "" };
        }
        if (R && R.error) return { tit: "El sismo", vacio: "Ahí no se puede", aviso: R.error };
        return { tit: "El sismo empieza a", valor: Math.round(R.hipo.z), u: "km de profundidad", nota: s.tipo === "interfase" ? "La profundidad sale de la forma de la placa (Slab2)." : "Se propone 10 km por debajo del techo de la placa (Slab2).", aviso: (R.avisos || []).filter(function (t) { return !/Escalamiento|ancho|7\.3/.test(t); })[0] || "" };
      }
    },
    magnitud: {
      nombre: "La magnitud", da: "Cuánto se rompe, y si cabe", panel: "magnitud", sigue: "Siguiente: el lugar", va: "lugar",
      estado: function () { var z = noCabe(); return { hay: toc("magnitud"), texto: "Mw " + S().mw.toFixed(1) + (z && toc("sismo") ? ", no cabe en la falla" : "") }; },
      datos: function () {
        var t = toc("sismo") ? E.mayorQueCabe() : null;
        return "<h2 tabindex='-1'>¿De qué tamaño es el sismo?</h2>" + control("mw", toc("magnitud") ? S().mw : null, S().mw) +
          (t && S().tipo !== "intraplaca" ? "<p class='f-et'>" + (S().tipo === "cortical" ? "En la falla " + esc(falla().properties._nombre) : "En ese lugar") + " cabe entero hasta un <b>Mw " + t.toFixed(1) + "</b>.</p>" : "") +
          "<p class='f-pista'>Cada unidad libera unas 32 veces más energía. ¿Mediste una ruptura en campo? Saca su magnitud en la <a href='https://henryconteron.github.io/calculadora-paleosismica/'>calculadora paleosísmica</a>.</p>";
      },
      escena: function (o) { return S().tipo === "cortical" ? escenaCara(o) : escenaCorte(o); },
      resultado: function () {
        var s = S(), R = E.R(), z = noCabe();
        if (!toc("magnitud")) return { tit: "Se rompe", vacio: "Mueve el control", nota: "Un sismo más grande rompe un tramo más largo de falla." };
        if (R && R.error) { var t = E.mayorQueCabe(); return { tit: "Mw " + s.mw.toFixed(1), vacio: "No cabe aquí", nota: "La ruptura se sale de la zona donde se conoce la forma de la placa. Baja la magnitud o mueve el centro.", avisoHtml: t ? botonTope() : esc(R.error) }; }
        if (s.tipo === "intraplaca") return { tit: "Un sismo profundo de", valor: "Mw " + s.mw.toFixed(1), clase: "largo", nota: "La distancia se mide desde el punto donde empieza.", aviso: s.mw >= 7.3 ? "Es grande para tratarlo como un punto: la distancia real puede ser menor." : "" };
        if (s.tipo === "cortical" && !toc("sismo")) { var m = GEOM.tamano(s.mw, "R"); return { tit: "Se rompen, en promedio", filas: [["Largo", km(m.L), "km"], ["Ancho", km(m.W), "km"]], nota: "Es el tamaño medio en una falla inversa. Elige la falla para saber si cabe." }; }
        return { tit: "Se rompen", filas: [["Largo", km(R.L), "km"], ["Ancho", km(R.W), "km"]], nota: z ? "" : "Es el tamaño medio para esa magnitud (Thingbaijam y otros, 2017).",
          avisoHtml: z ? "Un Mw " + s.mw.toFixed(1) + " necesita " + km(z.L) + " km y la falla mide " + km(z.largo) + ". Se rompe entera y se mantiene la magnitud, aunque falta " + Math.max(1, Math.round(100 * z.falta)) + " % del área." + botonTope() : "" };
      }
    },
    lugar: {
      nombre: "El lugar", da: "A qué distancia queda", panel: "lugar", sigue: "Siguiente: el suelo", va: "suelo",
      estado: function () { var l = S().sitios; return { hay: toc("lugar"), texto: l.length > 2 ? l.length + " lugares" : unir(l.map(function (s) { return s.nombre; })) }; },
      datos: function () {
        var s = lugarActual(), si = toc("lugar"), c = E.contorno(), l = (c ? c.ciudades.map(function (z) { return z[0]; }) : []).concat("Archidona").sort(function (a, b) { return a.localeCompare(b, "es"); });
        return "<h2 tabindex='-1'>¿En qué lugar?</h2>" + pestanasSitios(true) +
          "<label class='f-campo'>Elige una ciudad, o toca el mapa<select data-ciudad><option value=''>" + (si && l.indexOf(s.nombre) < 0 ? "Otro punto" : "Ciudades de Ecuador") + "</option>" + l.map(function (n) { return "<option" + (si && s.nombre === n ? " selected" : "") + ">" + n + "</option>"; }).join("") + "</select></label>" +
          "<div class='f-dos'>" + dato("lon-s", "Longitud", si ? s.lon : "", "°") + dato("lat-s", "Latitud", si ? s.lat : "", "°") + "</div>" + (si ? "<label class='f-campo'>Nombre<input class='f-texto' data-dato='nombre' maxlength='60' autocomplete='off' value='" + esc(s.nombre) + "'></label>" : "");
      },
      escena: function (o) {
        var si = toc("lugar"), q = toc("sismo"), p = si ? S().sitios.map(function (s) { return [s.lon, s.lat]; }) : PAIS;
        if (si && q) p = p.concat(puntosSismo()); if (si && !q) cercanas(3).forEach(function (z) { p = p.concat(z.ft.geometry.coordinates); });
        return D.mapa(Object.assign(o, { puntos: p, minimo: 60, contorno: E.contorno(), fallas: S().tipo === "cortical" || !q ? trazas() : [], elegida: q && S().tipo === "cortical" ? S().falla : null, ruptura: q ? rupturaMapa() : null, sitios: si ? S().sitios : [], sitio: sitio, imm: si && q && toc("magnitud") && E.RES().length ? imm(lugarActual()) : null, colores: E.colores, texto: "Mapa con el lugar y las fallas" }));
      },
      resultado: function () {
        if (!toc("lugar")) return { tit: "El lugar", vacio: "Elige uno", nota: "Las ciudades van por su centro aproximado. Para un terreno, pon sus coordenadas." };
        var s = lugarActual(), o = E.RES()[sitio];
        if (!toc("sismo")) {
          var z = cercanas(1)[0];
          return { tit: "La falla mapeada más cercana", valor: esc(z.ft.properties._nombre), clase: "nombre", nota: "Pasa a " + km(z.d) + " km del punto y mide " + km(E.largo(z.ft)) + " km. Puede haber otras más cerca sin mapear.", avisoHtml: "<button type='button' data-elige='" + esc(z.ft.properties.catalog_id) + "'>Usar esta falla</button>" };
        }
        if (!o) return { tit: s.nombre, vacio: "No se puede calcular", aviso: E.R().error };
        var pr = S().tipo === "intraplaca", d = pr ? o.d.rhipo : o.d.rrup;
        return { tit: esc(s.nombre) + " está a", valor: km(d), u: "km " + (pr ? "del foco" : "de la ruptura"), nota: (pr ? "En línea recta hasta donde empieza, bajo tierra." : "En línea recta hasta la parte más cercana, bajo tierra." + (toc("magnitud") ? " Los colores del mapa son la intensidad." : "")) + (toc("magnitud") || pr ? "" : " Con la magnitud de ejemplo, Mw " + S().mw.toFixed(1) + "."),
          aviso: d > 300 ? "Está lejos: los modelos se hicieron con datos hasta unos 300 km." : "" };
      }
    },
    suelo: {
      nombre: "El suelo", da: "Cuánto cambia la sacudida", panel: "suelo", sigue: "Siguiente: la sacudida", va: "sacudida",
      estado: function () { var l = S().sitios; return { hay: toc("suelo"), texto: l.map(function (s) { return s.vs30; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 3).join(" y ") + " m/s" + (l.some(function (s) { return s.medido; }) ? ", medido" : "") }; },
      datos: function () {
        var s = lugarActual(), si = toc("suelo"), de = SUELOS.filter(function (z) { return z[0] === s.vs30; })[0], p = si && (propio || !de || s.medido);
        return "<h2 tabindex='-1'>¿Sobre qué está " + (toc("lugar") ? esc(s.nombre) : "el lugar") + "?</h2>" + pestanasSitios(false) + "<div class='f-opciones' role='group' aria-label='Suelo'>" + SUELOS.map(function (z) { return chip("data-suelo", z[0], z[1] + "<small>Clase " + z[2] + "</small>", si && !p && de === z); }).join("") + chip("data-suelo", "propio", "Tengo el Vs30<small>En m/s</small>", p) + "</div>" +
          (p ? dato("vs30", "Vs30", s.vs30, "m/s") + "<div class='f-chips'>" + chip("data-medido", "si", "Se midió ahí", s.medido) + chip("data-medido", "no", "Es una estimación", !s.medido) + "</div>" : "");
      },
      escena: function (o) {
        var s = lugarActual(), a = E.RES()[sitio]; if (!a) return D.suelo(Object.assign(o, { clase: claseDe(s.vs30), vs: s.vs30, pga: 1, pgaRoca: 1 }));
        return D.suelo(Object.assign(o, { clase: claseDe(s.vs30), vs: s.vs30, pga: a.imt.pga.res.p50, pgaRoca: enRoca(s).imt.pga.res.p50, texto: "La misma sacudida en roca y en ese suelo: el ancho de la onda es proporcional a la aceleración" }));
      },
      resultado: function () {
        var s = lugarActual(), si = toc("suelo"), a = E.RES()[sitio];
        if (!si) return { tit: "El suelo", vacio: "Elige el más parecido", nota: "Si no lo sabes, sigue: se usan " + s.vs30 + " m/s, entre firme y muy firme, y el informe lo dice." };
        if (faltan().length || !a) return { tit: "Las ondas lentas viajan ahí a", valor: String(s.vs30), u: "m/s", nota: "Es el Vs30, la velocidad en los primeros 30 m. Mientras más lento el suelo, más se mueve casi siempre." };
        var r = enRoca(s), x = a.imt.pga.res.p50 / r.imt.pga.res.p50, y = a.imt["1"].res.p50 / r.imt["1"].res.p50;
        return { tit: "El suelo " + (x >= 1 ? "aumenta" : "reduce") + " la aceleración a", valor: g3(a.imt.pga.res.p50), u: "g", nota: "En roca serían " + g3(r.imt.pga.res.p50) + " g. Para edificios altos, que vibran lento, la sacudida cambia " + (y >= 1 ? "×" : "×") + y.toFixed(1) + ".",
          aviso: s.medido ? "" : "El Vs30 es estimado. Uno medido en el sitio es mejor." };
      }
    },
    sacudida: {
      nombre: "La sacudida", da: "Qué tan fuerte se sentiría", panel: "sacudida", sigue: "Siguiente: el edificio", va: "edificio",
      estado: function () { var f = faltan(), l = E.RES(); return { hay: !f.length && l.length > 0, parcial: f.length > 0 && f.length < 3, texto: f.length ? "Falta " + unir(f) : l.slice(0, 2).map(function (o) { return o.sitio.nombre + ": " + ESC.romano(o.mmi.p50); }).join(", ") }; },
      datos: function () {
        function pieza(k, et) { var e = F[k].estado(); return "<button type='button' class='f-pieza' data-paso='" + k + "' style='--t2:" + I.COLOR[k] + "'><span>" + et + "</span>" + (e.hay ? "<b>" + esc(e.texto) + "</b>" : "<b class='falta'>" + (k === "suelo" ? "Supuesto: " + S().sitios[0].vs30 + " m/s" : "Elegir") + "</b>") + "</button>"; }
        return "<h2 tabindex='-1'>¿Qué tan fuerte se sentiría?</h2>" + pestanasSitios(false) + "<div class='f-piezas'>" + pieza("sismo", "El sismo") + pieza("magnitud", "La magnitud") + pieza("lugar", "El lugar") + pieza("suelo", "El suelo") + "</div>";
      },
      escena: function (o) {
        var a = !faltan().length && E.RES()[sitio], m = a ? a.mmi.p50 : 1;
        return D.pueblo(Object.assign(o, { imm: m, color: a ? E.colores[Math.max(1, Math.min(10, Math.round(m))) - 1] : null, texto: a ? "Un pueblo durante una sacudida " + E.intensidad(m) : "Un pueblo en calma" }));
      },
      resultado: function () {
        var x = resumenFalta("La sacudida"); if (x) return x;
        var o = E.RES()[lugarActual() && sitio], p = o.imt.pga.res, z = noCabe();
        return { tit: "En " + esc(o.sitio.nombre) + ", intensidad", valor: ESC.romano(o.mmi.p50), u: E.intensidad(o.mmi.p50), clase: "", filas2: [["Aceleración", g3(p.p50), "g"]],
          nota: "Lo más probable está entre " + g3(p.p16) + " y " + g3(p.p84) + " g (68\u00a0%). La intensidad sale de la aceleración, en escala de Mercalli.",
          avisoHtml: z ? "Ojo: un Mw " + S().mw.toFixed(1) + " no cabe en la falla. <button type='button' data-paso='magnitud'>Revisarlo</button>" : o.avisos.length ? "Está fuera de lo que cubre algún modelo. <button type='button' data-detalle>Ver cuál</button>" : "" };
      }
    },
    edificio: {
      nombre: "El edificio", da: "Cambia según los pisos", panel: "edificio", sigue: "Ver el informe", va: "informe",
      estado: function () { var n = E.extra.pisos, o = E.RES()[0], ok = toc("edificio") && n; return { hay: !!ok && !faltan().length && !!o, parcial: !!ok, texto: ok ? n + (n === 1 ? " piso" : " pisos") + (!faltan().length && o ? ": " + g3(E.espectral(o, E.periodo(n)).p50) + " g" : "") : "" }; },
      datos: function () { return "<h2 tabindex='-1'>¿Cuántos pisos tiene?</h2>" + pestanasSitios(false) + control("pisos", toc("edificio") && E.extra.pisos ? E.extra.pisos : null, 5) + "<p class='f-pista'>Los edificios bajos vibran rápido y los altos, lento. A cada uno le afecta una parte distinta del sismo.</p>"; },
      escena: function (o) {
        var n = toc("edificio") && E.extra.pisos || 5, a = E.RES()[sitio], T = E.periodo(n); if (!a) return D.pueblo(o);
        var c = []; for (var i = 1; i <= 20; i++) c.push([E.periodo(i), E.espectral(a, E.periodo(i)).p50]);
        return D.edificio(Object.assign(o, { pisos: n, T: T, sa: E.espectral(a, T).p50, curva: c, texto: "Edificio de " + n + " pisos y la sacudida según la altura" }));
      },
      resultado: function () {
        var x = resumenFalta("El edificio"); if (x) return x;
        if (!toc("edificio") || !E.extra.pisos) return { tit: "El edificio", vacio: "Mueve el control", nota: "Se supone hormigón armado sin muros y 3 m por piso." };
        var n = E.extra.pisos, a = E.RES()[lugarActual() && sitio], T = E.periodo(n), r = E.espectral(a, T), m = 1, q = 0;
        for (var i = 1; i <= 20; i++) { var y = E.espectral(a, E.periodo(i)).p50; if (y > q) { q = y; m = i; } }
        return { tit: "Un edificio de " + n + (n === 1 ? " piso" : " pisos") + " sentiría", valor: g3(r.p50), u: "g", nota: "Va y viene cada " + T.toFixed(T < 1 ? 2 : 1) + " s, más o menos. En el suelo serían " + g3(a.imt.pga.res.p50) + " g. Aquí los que más se sacuden son los de " + (m === 1 ? "un piso" : m + " pisos") + ".", aviso: "No sirve para diseñar: eso lo define la norma NEC." };
      }
    }
  };
  function enRoca(s) { return E.evaluar(Object.assign({}, s, { vs30: 760, medido: false })); }
  var ORDEN = ["sismo", "magnitud", "lugar", "suelo", "sacudida", "edificio"], DATOS = ["sismo", "magnitud", "lugar", "suelo"];

  // ---------------------------------------------------------------- ficha abierta
  function abrir(k, sinPaso) {
    if (k === "informe") return I.abrir();
    abierta = k; propio = false; if (k === "sismo") busca = "";
    E.vista("ficha", "ficha-" + k, sinPaso); armar();
    if (!sinPaso) { var h = v.querySelector("h2"); if (h) h.focus({ preventScroll: true }); }
  }
  function armar() {
    var x = F[abierta];
    v.innerHTML = "<nav class='f-ruta' aria-label='Fichas'>" + ORDEN.map(function (o) { return "<button type='button' data-paso='" + o + "' style='--tono:" + I.COLOR[o] + "'" + (o === abierta ? " aria-current='step'" : "") + " title='" + F[o].nombre + "'></button>"; }).join("") + "</nav>" +
      "<div class='f-caja' style='--tono:" + I.COLOR[abierta] + "'><div class='f-datos'>" + x.datos() + "</div><div class='f-corte'></div><div class='f-res' aria-live='polite'></div>" +
      "<div class='f-mas'><button type='button' class='boton claro' data-paso='" + x.va + "'>" + x.sigue + "</button><button type='button' class='boton contorno' data-detalle>Más detalle</button></div></div>";
    pintar();
  }
  function filas(l) { return "<ul class='f-filas'>" + l.map(function (z) { return "<li><span>" + z[0] + "</span><b>" + z[1] + "<small> " + z[2] + "</small></b></li>"; }).join("") + "</ul>"; }
  function pintar() {
    var x = F[abierta], r = x.resultado();
    v.querySelector(".f-res").innerHTML = "<p class='f-tit'>" + r.tit + "</p>" + (r.filas ? filas(r.filas) :
      "<p class='f-valor" + (r.vacio ? " vacio" : " " + (r.clase === undefined ? String(r.valor).length > 6 ? "largo" : "" : r.clase)) + "'>" + (r.vacio ? esc(r.vacio) : r.valor + (r.u ? "<small> " + r.u + "</small>" : "")) + "</p>") + (r.filas2 ? filas(r.filas2) : "") +
      (r.nota ? "<p class='f-nota'>" + esc(r.nota) + "</p>" : "") + (r.aviso ? "<p class='f-aviso'>" + esc(r.aviso) + "</p>" : "") + (r.avisoHtml ? "<p class='f-aviso'>" + r.avisoHtml + "</p>" : "");
    // Después del resultado, porque su alto define el espacio que le queda al dibujo.
    var caja = v.querySelector(".f-corte"), alto = caja.clientHeight || 330, W = Math.max(300, Math.min(1500, 330 * (caja.clientWidth || 480) / alto)), u = (alto < 250 ? 13.5 : 17) * 330 / alto;
    var ej = E.esEjemplo() || ((abierta === "suelo" || abierta === "edificio") && faltan().length) ? "Ejemplo" : "";
    caja.innerHTML = x.escena({ w: W, h: 330, letra: u }) + (ej ? "<span class='f-ej" + (["sismo", "magnitud", "lugar"].indexOf(abierta) >= 0 ? " arriba" : "") + "'>" + ej + "</span>" : "");
    v.querySelectorAll(".f-ruta [data-paso]").forEach(function (b) { var hay = F[b.dataset.paso].estado().hay; b.classList.toggle("lista", hay); b.setAttribute("aria-label", F[b.dataset.paso].nombre + (hay ? ", con datos" : "")); });
  }

  // ---------------------------------------------------------------- lo que hace la persona
  function nuevoSitio(s, nombre, lon, lat) { return { nombre: nombre, lon: lon, lat: lat, vs30: toc("suelo") && s ? s.vs30 : S().vs30mapa, trasarco: "auto", medido: false }; }
  // El primer lugar que elige la persona reemplaza a los de ejemplo.
  function ponerLugar(nombre, lon, lat) {
    var primero = !toc("lugar");
    E.cambiar("lugar", function (s) {
      if (primero) { s.sitios = [nuevoSitio(s.sitios[0], nombre || "Mi punto", lon, lat)]; sitio = 0; }
      else { var q = s.sitios[sitio]; q.lon = lon; q.lat = lat; q.medido = false; if (nombre) q.nombre = nombre; else if (esCiudad(q.nombre)) q.nombre = "Mi punto"; }
    });
  }
  function ciudad(n) { if (n === "Archidona") return [n, -77.8081, -0.9101]; if (n === "Tena") return [n, -77.8129, -0.9938]; return E.contorno().ciudades.filter(function (c) { return c[0] === n; })[0]; }
  function esCiudad(n) { return n === "Archidona" || !!(E.contorno() && E.contorno().ciudades.some(function (c) { return c[0] === n; })); }
  function elegirFalla(id) { E.cambiar("sismo", function () { if (S().tipo !== "cortical") E.cambiarTipo("cortical"); E.aplicarFalla(id); }); }
  function moverFuente(lon, lat) {
    E.cambiar("sismo", function (s) {
      s.lon = lon; s.lat = lat;
      if (s.tipo === "intraplaca") { var z = GEOM.profundidadSlab(E.slab(), lon, lat); if (z !== null) s.prof = Math.min(250, Math.max(20, Math.round(z + 10))); }
    });
  }
  function poner(k, x) {
    if (k === "mw") E.cambiar("magnitud", function (s) { s.mw = x; });
    else { E.marcar("edificio"); E.extra.pisos = Math.round(x); E.guardar(); }
  }
  var cuadro = 0;
  v.addEventListener("input", function (ev) {
    var t = ev.target, c = t.closest("[data-control]");
    if (t.type === "range") {
      var k = c.dataset.control, x = dePos(CONTROL[k], +t.value), otro = c.querySelector(".f-num input");
      t.style.setProperty("--p", (t.value / 1000).toFixed(3)); otro.value = x.toFixed(CONTROL[k].dec); t.setAttribute("aria-valuetext", otro.value); c.classList.remove("sin");
      if (!cuadro) cuadro = requestAnimationFrame(function () { cuadro = 0; poner(k, dePos(CONTROL[k], +t.value)); if (abierta) pintar(); });
    } else if ("busca" in t.dataset) { busca = t.value; v.querySelector("[data-lista]").innerHTML = lista(); }
  });
  v.addEventListener("change", function (ev) {
    var t = ev.target, c = t.closest("[data-control]"), d = t.dataset;
    if (t.type === "range") { poner(c.dataset.control, dePos(CONTROL[c.dataset.control], +t.value)); return pintar(); }
    if (c) {
      var k = c.dataset.control, z = CONTROL[k].tope, x = leer(t.value);
      if (!(x >= z[0] && x <= z[1])) { E.aviso("Escribe un número entre " + z[0] + " y " + z[1] + "."); return armar(); }
      poner(k, x); return armar();
    }
    if ("ciudad" in d) { var q = t.value && ciudad(t.value); if (q) { ponerLugar(q[0], q[1], q[2]); armar(); } return; }
    if (!d.dato) return;
    if (d.dato === "nombre") { if (t.value.trim()) E.cambiar("lugar", function (s) { s.sitios[sitio].nombre = t.value.trim(); }); return armar(); }
    var n = leer(t.value), LIM = { lon: [-180, 180, "La longitud va de −180 a 180. En Ecuador es negativa."], lat: [-89.9, 89.9, "La latitud va de −90 a 90. Al sur es negativa."], prof: [20, 250, "La profundidad va de 20 a 250 km."], vs30: [150, 1500, "El Vs30 va de 150 a 1500 m/s."] }[d.dato.replace("-s", "")];
    if (!(n >= LIM[0] && n <= LIM[1])) { E.aviso(LIM[2]); return armar(); }
    if (d.dato === "vs30") E.cambiar("suelo", function (s) { s.sitios[sitio].vs30 = n; });
    else if (d.dato === "prof") E.cambiar("sismo", function (s) { s.prof = n; });
    else if (d.dato === "lon") moverFuente(n, S().lat); else if (d.dato === "lat") moverFuente(S().lon, n);
    else {
      // Las dos coordenadas del lugar: con una sola todavía no hay punto.
      var a = leer(v.querySelector("[data-dato=lon-s]").value), b = leer(v.querySelector("[data-dato=lat-s]").value);
      if (isNaN(a) || isNaN(b)) return;
      ponerLugar("", a, b);
    }
    armar();
  });
  v.addEventListener("click", function (ev) {
    var m = ev.target.closest(".f-corte svg"), b = ev.target.closest("button"), d = b && b.dataset;
    if (m && abierta === "sismo" && S().tipo === "cortical") {
      // La más cercana al dedo, aunque se toque encima de un nombre o entre dos fallas; lejos de todas no pasa nada.
      var q = D.donde(m.parentElement, ev.clientX, ev.clientY), r = D.donde(m.parentElement, ev.clientX + 26, ev.clientY); if (!q) return;
      var z = E.fallas().map(function (ft) { return [E.distanciaTraza(ft, q[0], q[1]), ft.properties.catalog_id]; }).sort(function (a, b) { return a[0] - b[0]; })[0];
      if (z[0] > Math.abs(r[0] - q[0]) * 111.2) return;
      busca = ""; elegirFalla(z[1]); return armar();
    }
    if (m && (abierta === "lugar" || (abierta === "sismo" && S().tipo !== "cortical"))) {
      var p = D.donde(m.parentElement, ev.clientX, ev.clientY); if (!p || Math.abs(p[1]) > 85) return;
      if (abierta === "lugar") ponerLugar("", +p[0].toFixed(4), +p[1].toFixed(4)); else moverFuente(+p[0].toFixed(2), +p[1].toFixed(2));
      return armar();
    }
    if (!b) return;
    if (d.paso) abrir(d.paso);
    else if ("detalle" in d) E.abrirPanel(F[abierta].panel);
    else if (d.tipo) { if (d.tipo !== S().tipo || d.tipo !== "cortical") { E.cambiar("sismo", function () { E.cambiarTipo(d.tipo); }); } if (d.tipo === "cortical" && !toc("sismo")) busca = ""; armar(); }
    else if (d.elige) { elegirFalla(d.elige); armar(); }
    else if (d.tope) { poner("mw", +d.tope); armar(); }
    else if (d.sitio) { sitio = +d.sitio; propio = false; armar(); }
    else if ("otro" in d) { E.cambiar("lugar", function (s) { s.sitios.push(nuevoSitio(s.sitios[sitio], "Lugar " + (s.sitios.length + 1), s.sitios[sitio].lon, s.sitios[sitio].lat)); }); sitio = S().sitios.length - 1; armar(); E.aviso("Elige una ciudad o toca el mapa para el lugar nuevo."); }
    else if ("quita" in d) { E.cambiar("lugar", function (s) { s.sitios.splice(sitio, 1); }); sitio = 0; armar(); }
    else if (d.suelo) {
      if (d.suelo === "propio") { propio = true; E.cambiar("suelo", function () {}); armar(); var c = v.querySelector("[data-dato=vs30]"); if (c) { c.focus(); c.select(); } return; }
      propio = false; E.cambiar("suelo", function (s) { s.sitios[sitio].vs30 = +d.suelo; s.sitios[sitio].medido = false; }); armar();
    } else if (d.medido) { propio = true; E.cambiar("suelo", function (s) { s.sitios[sitio].medido = d.medido === "si"; }); armar(); }
  });
  window.addEventListener("resize", function () { if (document.body.dataset.vista === "ficha" && abierta) pintar(); });

  // ---------------------------------------------------------------- inicio
  function arte(k) {
    var o = { w: 380, h: 200, letra: 15, sinTexto: true, fijo: true }, s = "";
    if (k === "sismo") s = D.mapa(Object.assign(o, { puntos: [[-80.4, 0.6], [-77.2, -2.6]], contorno: E.contorno(), fallas: trazas(), elegida: S().tipo === "cortical" ? S().falla : null }));
    if (k === "magnitud") s = D.cara(Object.assign(o, { largo: 70, ancho: 26, L: 32, W: 17, pedido: 32, d0: 19, baja: 3, hipo: 13 }));
    if (k === "lugar") { var l = lugarActual(); s = D.mapa(Object.assign(o, { puntos: [[l.lon - 0.9, l.lat - 0.25], [l.lon + 0.9, l.lat + 0.6]], contorno: E.contorno(), fallas: trazas(), sitios: [l], letra: 34, trazo: 2 })); }
    if (k === "suelo") s = D.suelo(Object.assign(o, { clase: "D", vs: 270, pga: 1.6, pgaRoca: 1 }));
    if (k === "sacudida") s = D.pueblo(Object.assign(o, { imm: 7, color: E.colores[6] }));
    if (k === "edificio") s = D.edificio(Object.assign(o, { pisos: 6, T: 0.75, sa: 0.75, curva: [[0.05, 0.6], [0.12, 1], [0.2, 1.2], [0.35, 1.15], [0.5, 0.98], [0.75, 0.75], [1, 0.55], [1.5, 0.32], [2.2, 0.18]] }));
    return s.replace(/ role='img' aria-label='[^']*'/, " preserveAspectRatio='xMidYMid slice' aria-hidden='true'");
  }
  function inicio() {
    if (!listo) return;
    $("fichas").innerHTML = ORDEN.map(function (k) { var x = F[k], e = x.estado(); return "<button type='button' class='ficha" + (e.hay ? " lista" : e.parcial ? " parcial" : "") + "' data-ficha='" + k + "' style='--tono:" + I.COLOR[k] + "'><span class='ficha-nombre'>" + x.nombre + "</span><span class='ficha-da'>" + (e.hay || e.parcial ? esc(e.texto) : x.da) + "</span>" + arte(k) + "</button>"; }).join("");
    var n = ["e-curso", "e-notas"].filter(function (id) { return $(id).value.trim(); }).length; $("e-mas").querySelector("summary").textContent = "Más datos" + (n ? " (" + n + ")" : "");
    var c = DATOS.filter(function (k) { return F[k].estado().hay; }).length, b = $("ini-informe"), con = I.hayDatos();
    b.classList.toggle("con", con);
    b.innerHTML = con ? "<p><b>" + c + " de 4</b> con datos</p><button type='button' class='boton claro' data-informe>Ver el informe</button>" : "<p>Tu informe se arma con lo que pongas.</p>";
  }
  var ESTUDIO = ["e-nombre", "e-autor", "e-curso", "e-notas"];
  // Al cargar y al borrar se escriben aquí los datos del estudio.
  document.addEventListener("borrado", function () { listo = true; sitio = 0; ESTUDIO.forEach(function (id) { $(id).value = E.extra.estudio[id] || ""; }); if (document.body.dataset.vista === "inicio") inicio(); });
  $("estudio").addEventListener("input", function (ev) { if (ESTUDIO.indexOf(ev.target.id) >= 0) { E.extra.estudio[ev.target.id] = ev.target.value; E.guardar(); } });
  document.addEventListener("vista", function (ev) { if (ev.detail === "inicio") inicio(); });
  $("fichas").addEventListener("click", function (ev) { var b = ev.target.closest("[data-ficha]"); if (b) abrir(b.dataset.ficha); });
  $("ini-informe").addEventListener("click", function (ev) { if (ev.target.closest("[data-informe]")) I.abrir(); });
  $("v-inicio").addEventListener("click", function () { E.vista("inicio", "inicio"); });
  document.querySelectorAll("[data-menos]").forEach(function (b) { b.addEventListener("click", function () { if (listo) abrir(b.dataset.menos); }); });
  document.querySelector(".ini-pie").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-hacer]"); if (!b) return;
    if (b.dataset.hacer === "ejemplo") { sitio = 0; E.ejemplo(); inicio(); window.scrollTo(0, 0); } else E.abrirPanel(b.dataset.hacer === "metodo" ? "metodologia" : "sismo");
  });
  window.Fichas = { abrir: abrir, existe: function (k) { return F.hasOwnProperty(k); }, lista: ORDEN, datos: function (k) { return F[k]; }, supuestoFalla: supuestoFalla, cercanas: cercanas, corte: escenaCorte, trazas: trazas, ruptura: rupturaMapa, MECANISMO: MECANISMO };
})();
