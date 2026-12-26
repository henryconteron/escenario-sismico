// node --test tests/fuentes.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const directorio = path.join(__dirname, "..");
const leer = nombre => fs.readFileSync(path.join(directorio, nombre));
const manifiesto = () => JSON.parse(leer("data/fuentes.json"));
function huella(nombre) {
  const bytes = leer(nombre);
  const datos = /\.(png|woff2)$/.test(nombre) ? bytes : bytes.toString("utf8").replace(/\r\n/g,"\n");
  return crypto.createHash("sha256").update(datos).digest("hex");
}

test("Fuentes · cobertura y huellas de insumos y bibliotecas locales",()=>{
  const m=manifiesto(), rutas=Object.keys(m.sha256);
  const archivos=["data/fallas_gem_ecuador.geojson","data/slab2_ecuador.json","data/contorno.json","js/geometria.js",
    "js/coeficientes.js","tests/tablas.json","LICENSE"];
  for(const f of fs.readdirSync(path.join(directorio,"vendor"),{recursive:true,withFileTypes:true})){
    if(f.isFile()) archivos.push(path.relative(directorio,path.join(f.parentPath,f.name)).split(path.sep).join("/"));
  }
  assert.deepEqual(rutas.sort(),archivos.sort());
  for (const f of rutas) assert.equal(huella(f),m.sha256[f],f);
  for (const [ext,hash] of [["css","p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="],
    ["js","20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="]]) {
    // El paquete de Leaflet 1.9.4 se distribuye con finales CRLF en CSS y LF en JS.
    const texto=leer("vendor/leaflet/leaflet."+ext).toString("utf8").replace(/\r?\n/g, ext==="css"?"\r\n":"\n");
    assert.equal(crypto.createHash("sha256").update(texto).digest("base64"),hash);
  }
});

test("Fuentes · dimensiones, elegibilidad y versiones",()=>{
  const m=manifiesto().fuentes;
  const fallas=JSON.parse(leer("data/fallas_gem_ecuador.geojson")).features;
  assert.equal(fallas.length,m.gem.trazas);
  assert.equal(require("../js/estado").catalogo(fallas).length,m.gem.elegibles);
  const slab=JSON.parse(leer("data/slab2_ecuador.json")), g=slab.grilla;
  assert.ok(slab.fuente.includes(m.slab2.version));
  assert.equal(slab.contornos.features.length,m.slab2.contornos);
  assert.deepEqual([g.lon0,g.lat0,g.dlon,g.dlat,g.nlon,g.nlat],m.slab2.malla);
  assert.equal(g.prof.length,g.nlon*g.nlat);
  assert.equal(g.prof.filter(v=>v===null).length,m.slab2.nulos);
  assert.equal(require("../js/geometria").FRENTE.length,m.frente.vertices);
  assert.equal(require("./tablas.json").sha,m.coeficientes.contraste);
  assert.equal(require("../vendor/katex/katex.min.js").version,m.katex.version);
  const c=JSON.parse(leer("data/contorno.json"));
  assert.equal(c.ciudades.length,m.contorno.ciudades);
  assert.equal(c.paises.ecuador.length,m.contorno.anillos_ecuador);
  for(const r of [...c.paises.ecuador,...c.paises.vecinos]){assert.ok(r.length>=4);assert.deepEqual(r[0],r[r.length-1]);}
  for(const [n,lon,lat] of c.ciudades) assert.ok(n && lon>-81.1 && lon<-75 && lat>-5.1 && lat<1.5,n);
  for (const k of ["contorno","letras","gem","slab2","frente","coeficientes","katex","leaflet","osm","topo","esri"]) {
    for(const campo of ["version","origen","atribucion","condiciones","transformacion","reproduccion"])
      assert.ok(m[k][campo]?.length,k+" "+campo);
  }
});
