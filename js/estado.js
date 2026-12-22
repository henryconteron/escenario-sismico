/* Lectura y validación del escenario, compartida por formulario, enlace y almacenamiento. */
(function (root, fabrica) {
  if (typeof module !== "undefined" && module.exports) module.exports = fabrica(require("./gmpe.js"));
  else root.Estado = fabrica(root.GMPE);
})(this, function (GM) {
  "use strict";
  var numericos = ["mw", "buz", "ztop", "zbot", "centro", "lon", "lat", "prof", "itop", "ibot"];
  var opciones = ["tipo", "falla", "mec", "lado", "medida", "perc"];
  var ramas = Object.values(GM.MODELOS).flat().map(function (m) { return m.id; });

  function catalogo(features) {
    var ids = new Map();
    features.forEach(function (ft) {
      var id = ft.properties.catalog_id;
      ids.set(id, (ids.get(id) || 0) + 1);
    });
    return features.filter(function (ft) {
      var p = ft.properties;
      return p.catalog_id && ids.get(p.catalog_id) === 1 && p.slip_type !== "Subduction_Thrust" &&
        ft.geometry && ft.geometry.type === "LineString" && ft.geometry.coordinates.length > 1;
    });
  }
  function entre(n, a, b) { return Number.isFinite(n) && a <= n && n <= b; }
  function ubicacion(s) {
    return entre(s.lon, -180, 180) && entre(s.lat, -90, 90) && Math.abs(s.lat) < 90;
  }
  function validar(s, fallas) {
    if (!Object.hasOwn(GM.MODELOS, s.tipo)) return "Tipo de fuente desconocido.";
    if (!entre(s.mw, 4, 9.5)) return "Introduce una magnitud Mw entre 4 y 9.5.";
    if (s.tipo === "cortical") {
      if (!Object.hasOwn(fallas, s.falla)) return "Selecciona una falla cortical válida del catálogo.";
      if (!["R","N","SS"].includes(s.mec) || !["i","d"].includes(s.lado)) return "Revisa mecanismo y lado.";
      if (!entre(s.buz, 10, 90)) return "El buzamiento debe estar entre 10° y 90°.";
      if (!entre(s.centro, 0, 100)) return "El centro debe estar entre 0 y 100 %.";
      if (!entre(s.ztop, 0, 30) || !entre(s.zbot, 5, 60) || s.zbot - s.ztop < 1)
        return "Revisa el techo (0–30 km) y la base (5–60 km). El espesor mínimo es 1 km.";
    } else {
      if (!ubicacion(s)) return "Revisa la longitud y latitud de la fuente.";
      if (s.tipo === "intraplaca" && !entre(s.prof, 20, 250)) return "La profundidad debe estar entre 20 y 250 km.";
      if (s.tipo === "interfase" && (!entre(s.itop, 0, 40) || !entre(s.ibot, 20, 80) || s.itop >= s.ibot))
        return "Revisa la franja de interfase. El techo (0–40 km) debe ser menos profundo que la base (20–80 km).";
    }
    if (!entre(s.vs30mapa, 150, 1500)) return "Vs30 del mapa debe estar entre 150 y 1500 m/s.";
    if (!Array.isArray(s.sitios) || !s.sitios.length) return "Se necesita al menos un sitio.";
    for (var i = 0; i < s.sitios.length; i++) {
      var p = s.sitios[i], prefijo = "Sitio " + (i + 1) + ". ";
      if (!p || typeof p.nombre !== "string" || !p.nombre.trim()) return prefijo + "Revisa el nombre.";
      if (typeof p.medido !== "boolean") return prefijo + "Revisa el origen de Vs30.";
      if (!ubicacion(p)) return prefijo + "Revisa la longitud y latitud.";
      if (!entre(p.vs30, 150, 1500)) return prefijo + "Vs30 debe estar entre 150 y 1500 m/s.";
      if (!["auto","si","no"].includes(p.trasarco)) return prefijo + "Revisa el lado del arco.";
    }
    if (!["pga","pgv","0.2","1","mmi"].includes(s.medida) ||
        !["0.5","0.15865525","0.84134475"].includes(s.perc))
      return "Revisa la medida, el percentil y el origen de Vs30.";
    if (!s.pesos || typeof s.pesos !== "object" || Array.isArray(s.pesos) ||
        Object.keys(s.pesos).some(function (id) { return !ramas.includes(id) || !entre(s.pesos[id], 0, 10); }))
      return "Cada peso debe estar entre 0 y 10.";
    if (GM.MODELOS[s.tipo].every(function (m) { return s.pesos[m.id] === 0; }))
      return "Asigna un peso positivo al menos a un modelo antes de calcular.";
    return "";
  }

  function numero(texto) { return texto && texto.trim() ? Number(texto) : NaN; }
  function sitiosAntiguos(texto) {
    return texto.split(";").map(function (linea) {
      var p = linea.split(",");
      if (p.length < 3 || p.length > 5) throw Error("Formato de sitio desconocido.");
      return {nombre: p[0] || "Sitio", lon: numero(p[1]), lat: numero(p[2]),
        vs30: numero(p[3] || "360"), trasarco: p[4] || "auto"};
    });
  }
  function camposFuente(tipo) {
    var geometria = tipo === "cortical" ? ["falla", "mec", "buz", "lado", "ztop", "zbot", "centro"] :
      tipo === "interfase" ? ["lon", "lat", "itop", "ibot"] : ["lon", "lat", "prof"];
    return ["tipo", "mw", "pesos", "medida", "perc", "vs30mapa"].concat(geometria);
  }
  function consultaFuente(s) {
    var datos = {};
    camposFuente(s.tipo).forEach(function (k) { datos[k] = s[k]; });
    return new URLSearchParams({v: "fuente1", estado: JSON.stringify(datos)}).toString();
  }
  function leer(inicial, consulta, guardado, fallas) {
    var q = new URLSearchParams(consulta);
    var claves = numericos.concat(opciones);
    var parcial = q.has("sitios") && !claves.some(function (k) { return q.has(k); }) && !q.has("v");
    var antiguo = claves.some(function (k) { return q.has(k); });
    var s = JSON.parse(JSON.stringify(inicial)), datos = {};
    var soloFuente = q.get("v") === "fuente1";
    if (soloFuente) {
      datos = JSON.parse(q.get("estado"));
      if (!datos || q.has("sitios") || JSON.stringify(Object.keys(datos).sort()) !== JSON.stringify(camposFuente(datos.tipo).sort()))
        throw Error("Campos inesperados o incompletos en el enlace de fuente.");
    } else if (q.has("v") || q.has("estado")) {
      if (!["2", "3"].includes(q.get("v")) || !q.has("estado")) throw Error("Versión de enlace desconocida.");
      datos = JSON.parse(q.get("estado"));
      if (!datos || Object.keys(s).some(function (k) { return !Object.hasOwn(datos, k); }))
        throw Error("El enlace está incompleto.");
    } else if (antiguo) {
      claves.forEach(function (k) {
        if (q.has(k)) datos[k] = numericos.includes(k) ? numero(q.get(k)) : q.get(k);
      });
    } else if (guardado) datos = JSON.parse(guardado);
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) throw Error("Estado no válido.");
    Object.keys(s).forEach(function (k) {
      if (Object.hasOwn(datos, k)) {
        if (typeof datos[k] !== typeof s[k]) throw Error("Dato no válido en " + k + ".");
        s[k] = datos[k];
      }
    });
    if (!q.has("v") && q.has("sitios")) s.sitios = sitiosAntiguos(q.get("sitios"));
    // El argumento de un enlace de solo sitio nunca decide la fuente.
    if (Array.isArray(s.sitios)) s.sitios.forEach(function (sitio) {
      if (!sitio || typeof sitio !== "object") throw Error("Sitio no válido.");
      if (parcial) sitio.medido = false;
      else if (sitio.medido === undefined && q.get("v") !== "3") sitio.medido = datos.medido === true;
    });
    var error = validar(s, fallas);
    if (error) throw Error(error);
    return {estado: s, soloFuente: soloFuente, parcial: parcial, usarGem: antiguo && !q.has("buz") && s.tipo === "cortical"};
  }
  function consulta(s) {
    return new URLSearchParams({v: "3", estado: JSON.stringify(s)}).toString();
  }
  return {catalogo: catalogo, validar: validar, leer: leer, consulta: consulta, consultaFuente: consultaFuente};
});
