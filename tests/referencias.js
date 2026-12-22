// node --test tests/referencias.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const base = path.join(__dirname, "verificar-openquake.js");
const ruta = "AKKAR14/AKKAR_2014_RJB_MEAN.csv";
const real = require("../js/gmpe");
const datos = fs.readFileSync(path.join(__dirname,".cache",path.basename(ruta)), "utf8");
function ensayo(f, tabla=datos) {
  // Ejecutar el verificador con una copia de la tabla en memoria y sin red.
  const src = fs.readFileSync(base,"utf8").split("async function descargar")[0];
  const mod = require("node:module").createRequire(base);
  const req = id => id === "fs" ? {...fs, readFileSync: (_,encoding) => encoding ? tabla : Buffer.from(tabla)} : mod(id);
  const ctx = { require:req, __dirname, console, Buffer };
  vm.runInNewContext(src,ctx);
  return ctx.probar("ASB14",f,ruta,"media",0.1);
}
test("Una celda ausente o alterada invalida la tabla antes del cálculo",()=>{
  for (const valor of ["","NaN","0.12345"]) {
    const filas = datos.split(/\r?\n/);
    const cols = filas[1].split(",");
    cols[cols.length-1]=valor;
    filas[1]=cols.join(",");
    assert.throws(()=>ensayo(real.ASB14,filas.join("\n")),/huella|integridad/i);
  }
});
test("Una rama ausente o no finita detiene la comparación",()=>{
  for(const v of [null,{ln:NaN},{ln:Infinity}])
    assert.throws(()=>ensayo(()=>v),/ausente|finito/);
});
test("Un desplazamiento de 1 % debe fallar",()=>{
  assert.equal(ensayo((c,k)=>({ln:real.ASB14(c,k).ln+Math.log(1.01)})),false);
});
test("Conservar las 23 referencias y el número de comparaciones",()=>{
  const {archivos,sha} = require("./tablas.json");
  assert.match(sha,/^[a-f0-9]{40}$/);
  assert.equal(Object.keys(archivos).length,23);
  assert.equal(Object.values(archivos).reduce((s,t)=>s+t.n,0),425568);
});
