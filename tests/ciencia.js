const test = require("node:test");
const assert = require("node:assert/strict");
const GE = require("../js/geometria");
const ES = require("../js/escenario");
const GM = require("../js/gmpe");
const grilla = require("../data/slab2_ecuador.json").grilla;
const fallas = JSON.parse(require("node:fs").readFileSync(__dirname+"/../data/fallas_gem_ecuador.geojson")).features;
const ctx={mag:7,rrup:160,rhipo:160,rjb:68,rx:12,hipo:80,ztor:5,dip:40,vs30:360,rake:90};
const avisos=(id,c)=>ES.fueraDeRango(id,{...ctx,...c}).join(" ");
const eps=1e-5;
test("Mw de BC Hydro por fuente y quiebre independiente",()=>{
  assert.match(avisos("BCH",{mag:5.5}),/6.*8.4/);
  assert.match(avisos("BCHs",{mag:8}),/5.*7.9/);
  assert.match(avisos("BCH",{mag:8.1}),/escalamiento/);
  assert.doesNotMatch(avisos("BCH",{mag:8.1}),/fuera/);
});
test("Fronteras inclusivas por rama y mecanismo",()=>{
  for(const [id,r] of Object.entries(ES.RANGOS)){
    const rangos=[["mag",r.M,"Mw fuera"],[r.d,r.R,"distancia"],["vs30",r.Vs,"Vs30"]];
    for (const [key,par,et] of rangos){
      if(!par)continue;
      for (const i of [0,1]) {
        const dir=i?1:-1;
        for (const n of [-1,0,1]) {
          const a=avisos(id,{[key]:par[i]+eps*n*dir,rake:0});
          assert.equal(a.includes(et),n===1,id+" "+key+" "+a);
        }
      }
    }
  }
  for (const n of [-1,0,1]){
    assert.equal(avisos("CY14",{mag:8+n*eps}).includes("Mw fuera"),n===1);
    assert.equal(avisos("CY14",{ztor:20+n*eps}).includes("Ztor"),n===1);
    assert.equal(avisos("BCH",{mag:8+n*eps}).includes("escalamiento"),n===1);
  }
});
test("Puyo distingue el término de profundidad y la cobertura de datos",()=>{
  for (const [id,tope,datos] of [["BCHs",120,120],["M17s",120,180],["Z06s",125,125]]){
    for(const n of [-1,0,1]){
      assert.equal(avisos(id,{hipo:tope+eps*n}).includes("término"),n===1);
      assert.equal(avisos(id,{hipo:datos+eps*n}).includes("extrapolación"),n===1);
    }
    const m=GM.MODELOS.intraplaca.find(m=>m.id===id);
    const caso={...ctx,hipo:145};
    const antes=m.f(caso,"pga");
    ES.fueraDeRango(id,caso);
    assert.deepEqual(antes,m.f(caso,"pga"));
    assert.equal(antes.ln,m.f({...caso,hipo:tope},"pga").ln);
  }
});
test("Intervalos de escalamiento por mecanismo",()=>{
  for(const [m,lo,hi] of [["R",5.59,7.69],["N",5.86,8.39],["SS",5.38,8.70],["SZ",6.68,9.19]]){
    for(const x of [lo-eps,lo,lo+eps,hi-eps,hi,hi+eps])
      assert.equal(!!GE.avisoEscala(x,m),x<lo||x>hi);
  }
});
const cortical=(id,mw)=>GE.rupturaCortical({traza:fallas.find(f=>f.properties.catalog_id===id).geometry.coordinates,
  mw,mec:"R",buz:40,ztop:0,zbot:20,centro:.5});
test("Área nominal, recorte y superficie oblicua se distinguen",()=>{
  for(const mw of [6.5,7,9.5]){
    const r=cortical("ATA_148",mw);
    assert.equal(r.areaObjetivo,GE.tamano(mw,"R").A);
    assert.ok(r.areaEfectiva>0 && r.areaEfectiva<=r.area*(1+1e-8));
    if(mw>=7)assert.match(r.avisos.join(" "),/recorte/);
    if(mw===9.5)assert.ok(r.areaEfectiva/r.areaObjetivo<.003);
  }
  const r=cortical("ATA_488",7);
  const independiente=r.quads.reduce((a,{u,v})=>a+Math.sqrt(u.reduce((s,x)=>s+x*x,0)*
    v.reduce((s,x)=>s+x*x,0)-u.reduce((s,x,i)=>s+x*v[i],0)**2),0);
  assert.ok(Math.abs(r.areaEfectiva/independiente-1)<1e-8);
  assert.ok(r.areaEfectiva<r.area*.95);
});
const inter=(mw,extra={})=>GE.rupturaInterfase({lon:-80.1,lat:.2,ztop:5,zbot:45,mw,grilla,...extra});
test("La extensión incompleta de Slab2 no produce sacudida",()=>{
  for(const [mw,n,esperados] of [[7.8,46,46],[8.8,324,392],[9.2,393,940]]){
    const r=inter(mw);
    assert.equal(r.cortesConDatos,n);
    assert.equal(r.cortesPrevistos,esperados);
    assert.ok(r.areaEfectiva>0);
    if(n<esperados)assert.match(r.error,/cortes/);
    else assert.ok(!r.error);
  }
});
test("Plano sintético y refinamiento independiente de las distancias",()=>{
  const km=Math.PI*6371/180;
  const plano={lon0:-5,lat0:-5,dlon:.1,dlat:.1,nlon:101,nlat:101,
    prof:Array.from({length:10201},(_,i)=>25+((i%101)*.1-5)*km*.2)};
  let previo=Infinity;
  for(const pasoMax of [3,1.5,.75]){
    const r=inter(7.8,{grilla:plano,lat:0,lon:0,pasoMax});
    assert.ok(!r.error);
    const ancho=Math.max(...r.malla.map(p=>p[0]))-Math.min(...r.malla.map(p=>p[0]));
    const largo=Math.max(...r.malla.map(p=>p[1]))-Math.min(...r.malla.map(p=>p[1]));
    assert.ok(Math.abs(r.areaEfectiva/(largo*ancho*Math.hypot(1,.2))-1)<1e-8);
    const d=GE.distancias(r,0,0);
    const error=d.rrup-25/Math.hypot(1,.2);
    assert.ok(error>=-1e-8 && error<=Math.SQRT2*pasoMax && error<=previo+1e-8);
    assert.ok(d.rjb<=Math.SQRT2*pasoMax);
    previo=error;
  }
});
test("Un hueco interno no se rellena con triángulos",()=>{
  const g={lon0:-5,lat0:-5,dlon:.1,dlat:.1,nlon:101,nlat:101,
    prof:Array.from({length:10201},(_,i)=>i%101===52?null:25)};
  assert.match(inter(7.8,{lon:0,lat:0,grilla:g}).error,/discontin|hueco/);
});
test("Vs30 medido reduce σ de CY14 y conserva las medianas de cada rama",()=>{
  const ramas = medido => ES.evaluar("cortical",{...ctx,vs30medido:medido},"pga",{});
  const a=ramas(false),b=ramas(true);
  for(let i=0;i<a.length;i++){
    assert.equal(a[i].mu,b[i].mu);
    if(a[i].id==="CY14") assert.ok(b[i].sigma<a[i].sigma);
    else assert.equal(b[i].sigma,a[i].sigma);
  }
  for(const r of [a,b]){
    const p=ES.resumen(r);
    assert.ok(p.p16<p.p50 && p.p50<p.p84);
    for(const [k,q] of [["p16",.15865525],["p50",.5],["p84",.84134475]]){
      assert.ok(Math.abs(ES.excedencia(r,p[k])-(1-q))<1e-6);
      const imm=ES.mmi("pga",p[k]);
      const lx=Math.log10(p[k]*980.665);
      assert.ok(Math.abs(imm-(lx<1.57?1.78+1.55*lx:-1.60+3.7*lx))<1e-8);
    }
  }
  for(const medido of [false,true]){
    const c=ES.evaluar("cortical",{...ctx,vs30medido:medido},"pgv",{});
    assert.deepEqual(c.map(x=>x.id),["ASB14","CY14"]);
    assert.ok(ES.resumen(c).p50>0);
  }
});
test("Malla independiente de un plano inclinado, dentro y fuera de la ruptura",()=>{
  const km=Math.PI*6371/180;
  const lon=-78;
  const g={lon0:lon-5,lat0:-5,dlon:.1,dlat:.1,nlon:101,nlat:101,
    prof:Array.from({length:10201},(_,i)=>25+((i%101)*.1-5)*km*.2)};
  const r=inter(7.8,{lon,lat:0,grilla:g});
  // Cuadrícula cartesiana independiente de 0.25 km sobre la extensión muestreada.
  const extremos=[0,1].map(k=>[Math.min(...r.malla.map(p=>p[k])),Math.max(...r.malla.map(p=>p[k]))]);
  for(const [sx,sy] of [[0,0],[20,-10],[100,95],[-85,0]]){
    let rr=Infinity,jb=Infinity;
    const [[x0,x1],[y0,y1]]=extremos;
    for(let i=0;i<=Math.ceil((x1-x0)*4);i++)for(let j=0;j<=Math.ceil((y1-y0)*4);j++){
      const x=Math.min(x1,x0+i/4),y=Math.min(y1,y0+j/4);
      const d2=(x-sx)**2+(y-sy)**2;
      rr=Math.min(rr,d2+(25+.2*x)**2);
      jb=Math.min(jb,d2);
    }
    const d=GE.distancias(r,lon+sx/km,sy/km);
    assert.ok(Math.abs(d.rrup-Math.sqrt(rr))<Math.SQRT2*r.paso);
    assert.ok(Math.abs(d.rjb-Math.sqrt(jb))<Math.SQRT2*r.paso);
  }
});
