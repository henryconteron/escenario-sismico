// Ejecutar con node --test tests/limites.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const GE = require("../js/geometria");
const ES = require("../js/escenario");
const GM = require("../js/gmpe");
const grilla = require("../data/slab2_ecuador.json").grilla;
const base = { lon: -80.1, lat: 0, mw: 7.8, ztop: 36, zbot: 45 };

test("Perfil de un punto termina con diagnóstico en menos de 2 s", () => {
  const code = `const ge=require('./js/geometria'), grilla=require('./data/slab2_ecuador.json').grilla;
    if(!ge.rupturaInterfase({... ${JSON.stringify(base)},grilla,zbot:37}).error) process.exit(1);`;
  const p = spawnSync(process.execPath, ["-e", code], { cwd: __dirname + "/..", timeout: 2000 });
  assert.ifError(p.error);
  assert.equal(p.status, 0, String(p.stderr));
});
test("Perfil finito, vacío, sin datos o invertido", () => {
  const calcular = op => GE.rupturaInterfase({ ...base, grilla, ...op });
  const r = calcular({});
  assert.ok(Number.isFinite(r.L) && r.W > 0 && r.malla.length);
  for (const op of [{ zbot: 35 }, { zbot: 36 }, { lon: 0 }, {ztop: 0, zbot: 0.001}])
    assert.ok(calcular(op).error);
});
test("Ramas activas, 27 configuraciones, pesos efectivos por medida", () => {
  const ctx = {mag: 6.5, rake: 90, dip: 40, ztor: 5, hipo: 20, rjb: 10,
    rrup: 12, rx: 2, rhipo: 25, vs30: 360, trasarco: false};
  for (const [tipo, modelos] of Object.entries(GM.MODELOS)) {
    for (let mask=0; mask<=8; mask++) {
      const w = Object.fromEntries(modelos.map((m,i) => [m.id, mask===8 ? i+1 : (mask >> i) & 1]));
      for (const k of ["pga", 0.2, 1, "pgv"]) {
        const c = ES.evaluar(tipo,ctx,k,w);
        const activos = modelos.filter((m,i) => w[m.id] && (k!=="pgv" || (tipo==="cortical" && i<2)));
        assert.deepEqual(c.map(x => x.id), activos.map(m => m.id));
        const sw = activos.reduce((s,m) => s + w[m.id],0);
        for (const x of c) assert.equal(x.w, w[x.id]/sw);
        assert.equal(ES.resumen(c) === null, !sw);
      }
    }
  }
});
test("El catálogo descarta una clave ambigua incluso entre dos corticales", () => {
  const estado=require("../js/estado");
  const datos=JSON.parse(require("node:fs").readFileSync(__dirname+"/../data/fallas_gem_ecuador.geojson")).features;
  assert.equal(datos.length,196);
  const validas=estado.catalogo(datos);
  assert.equal(validas.length,193);
  assert.equal(estado.catalogo([...datos,validas[0]]).length,192);
});
test("No se intenta construir una malla desproporcionada", () => {
  const r=GE.rupturaInterfase({...base,grilla,mw:9.5,zbot:38});
  assert.match(r.error || "",/malla/);
});
