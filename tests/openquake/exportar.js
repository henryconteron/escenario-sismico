// Exporta seis escenarios armados con el código de la herramienta (rupturas, distancias y medianas)
// a escenarios.json, para que comparar.py los recalcule con OpenQuake.
var fs = require("fs"), path = require("path");
var E = path.join(__dirname, "..", "..") + "/";
var GE = require(E + "js/geometria.js"), ES = require(E + "js/escenario.js"), GM = require(E + "js/gmpe.js");
var SLAB = JSON.parse(fs.readFileSync(E + "data/slab2_ecuador.json", "utf8")).grilla;
var FALLAS = JSON.parse(fs.readFileSync(E + "data/fallas_gem_ecuador.geojson", "utf8")).features;
function falla(id) { return FALLAS.filter(function (f) { return f.properties.catalog_id === id; })[0]; }
var SITIOS = [["Tena", -77.8129, -0.9938], ["Archidona", -77.8081, -0.9101], ["Puyo", -77.99, -1.49], ["Baeza", -77.885, -0.46],
  ["Quito", -78.5, -0.2], ["Ambato", -78.62, -1.24], ["Latacunga", -78.61, -0.93], ["Riobamba", -78.65, -1.67],
  ["Pedernales", -80.05, 0.07], ["Esmeraldas", -79.65, 0.97], ["Manta", -80.73, -0.95], ["Portoviejo", -80.45, -1.05],
  ["Guayaquil", -79.9, -2.18], ["Cuenca", -79.0, -2.9]];
var IMTS = ["pga", 0.2, 1, "pgv"];
var out = [];
function agregar(nombre, tipo, r, mw, extra) {
  var g = { nombre: nombre, tipo: tipo, mw: mw, rake: r.rake, dip: r.buz, ztor: r.ztor, hipo: { lon: r.hipo.ll[0], lat: r.hipo.ll[1], z: r.hipo.z }, sitios: [] };
  if (tipo === "cortical") g.quads = r.quads.map(function (q) {
    function ll(p) { var a = r.pr.ll(p[0], p[1]); return [a[0], a[1], p[2]]; }
    var o = q.o, a = [o[0] + q.u[0], o[1] + q.u[1], o[2] + q.u[2]], b = [a[0] + q.v[0], a[1] + q.v[1], a[2] + q.v[2]], c = [o[0] + q.v[0], o[1] + q.v[1], o[2] + q.v[2]];
    return [ll(o), ll(a), ll(b), ll(c)];
  });
  if (tipo === "interfase") g.malla = r.malla.map(function (m) { var a = r.pr.ll(m[0], m[1]); return [a[0], a[1], m[2]]; });
  SITIOS.forEach(function (s) {
    var d = GE.distancias(r, s[1], s[2]);
    var ta = tipo === "cortical" ? false : GE.esTrasarco(SLAB, s[1], s[2]);
    var ctx = { mag: mw, rake: r.rake, dip: r.buz, ztor: r.ztor, hipo: r.hipo.z, rjb: d.rjb, rrup: d.rrup, rx: d.rx, rhipo: d.rhipo, vs30: 400, vs30medido: false, trasarco: ta };
    var res = {};
    IMTS.forEach(function (imt) {
      GM.MODELOS[tipo].forEach(function (m) { var v = m.f(ctx, imt); if (v) res[m.id + "|" + imt] = v.ln; });
    });
    // Controles con el mismo contexto, sin mezclar el error de la distancia.
    var controles = [];
    var modelo = GM.MODELOS[tipo][tipo === "cortical" ? 1 : 0];
    [false, true].forEach(function (lado) {
      [false, true].forEach(function (medido) {
        var prueba = Object.assign({}, ctx, { vs30medido: medido,
          rx: (lado ? 1 : -1) * Math.abs(d.rx), trasarco: lado });
        var valor = modelo.f(prueba, "pga");
        controles.push({ id: modelo.id, lado: lado, medido: medido, ln: valor.ln, sigma: valor.sigma });
      });
    });
    g.sitios.push({ controles: controles, nombre: s[0], lon: s[1], lat: s[2], d: d, trasarco: ta, ln: res });
  });
  out.push(g);
}
// Corticales: tres fallas GEM con su geometría por defecto en la herramienta
[["ATA_148", 6.5], ["ATA_148", 7.0]].forEach(function (c) {
  var f = falla(c[0]), p = f.properties, mec = GE.mecanismoGem(p.slip_type);
  var buz = GE.numeroGem(p.average_dip) || GE.BUZ_DEFECTO[mec];
  var r = GE.rupturaCortical({ traza: f.geometry.coordinates, mw: c[1], mec: mec, buz: buz, buzaDerecha: true, ztop: GE.numeroGem(p.upper_seis_depth) || 0, zbot: GE.numeroGem(p.lower_seis_depth) || 20, centro: 0.5 });
  agregar(c[0] + " Mw" + c[1], "cortical", r, c[1]);
});
// Fallas largas cerca de Quito y Pallatanga (si existen en la base)
FALLAS.filter(function (f) { return /Quito|Pallatanga/i.test(f.properties.name || ""); }).slice(0, 2).forEach(function (f) {
  var p = f.properties, mec = GE.mecanismoGem(p.slip_type), buz = GE.numeroGem(p.average_dip) || GE.BUZ_DEFECTO[mec];
  var r = GE.rupturaCortical({ traza: f.geometry.coordinates, mw: 7.0, mec: mec, buz: buz, buzaDerecha: true, ztop: 0, zbot: 20, centro: 0.5 });
  agregar(p.name + " Mw7.0", "cortical", r, 7.0);
});
var ri = GE.rupturaInterfase({ lon: -80.1, lat: 0.2, mw: 7.8, ztop: 5, zbot: 45, grilla: SLAB });
agregar("Interfase Mw7.8 (-80.1, 0.2)", "interfase", ri, 7.8);
var zs = GE.profundidadSlab(SLAB, -77.9, -1.6);
agregar("Intraplaca Mw7.0 bajo Puyo", "intraplaca", GE.fuentePuntual({ lon: -77.9, lat: -1.6, z: Math.round(zs + 10) }), 7.0);
fs.writeFileSync(path.join(__dirname, "escenarios.json"), JSON.stringify(out));
console.log(out.map(function (g) { return g.nombre + " (" + g.tipo + ", dip " + g.dip.toFixed(0) + ", ztor " + g.ztor.toFixed(1) + ")"; }).join("\n"));
