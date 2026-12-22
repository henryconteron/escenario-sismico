// node --test tests/interfaz.js. Requiere Playwright.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const path = require("node:path"), fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const origen = "https://ensayo.invalid/", clave = "escenario-sismico-v1";
let browser;
before(async () => {
  browser = await chromium.launch({channel: process.env.CANAL_BROWSER || "msedge", headless: true});
});
after(async () => { if (browser) await browser.close(); });

async function abrir(t, query="", previo=null, opciones={}) {
  const p = await browser.newPage({ viewport: {width:1366,height:800} });
  const errores=[];
  p.on("pageerror", e => errores.push(e.message));
  t.after(async () => { await p.close(); assert.deepEqual(errores, []); });
  p.setDefaultTimeout(12000);
  await p.route("**/*", r => {
    const u = new URL(r.request().url()), nombre = u.pathname.slice(1) || "index.html";
    if (u.origin + "/" !== origen) opciones.externas?.push(u.href);
    if (opciones.sinDatos && nombre.startsWith("data/")) return r.abort();
    if (opciones.sinMapa && (u.origin + "/" !== origen || nombre.includes("leaflet"))) return r.abort();
    if (u.origin + "/" === origen && /^(index\.html|(?:data|js|css|vendor)\/)/.test(nombre))
      return r.fulfill({path:path.join(root,nombre)});
    return r.abort();
  });
  await p.addInitScript(({clave,previo,bloqueado}) => {
    if (bloqueado) Object.defineProperty(window,"localStorage",{get(){throw Error("bloqueado");}});
    if (previo) localStorage.setItem(clave,JSON.stringify(previo));
    Object.defineProperty(navigator,"clipboard",{value:{writeText:async u=>{window.copia=u;}}});
  }, {clave,previo,bloqueado:opciones.bloqueado});
  await p.goto(origen+query);
  await p.waitForSelector("#r-sitios h3,#r-sitios .error");
  return p;
}
async function cambiar(p,selector,valor) {
  await p.locator(selector).first().evaluate((el,v)=>{
    el.value=v;
    el.dispatchEvent(new Event("change",{bubbles:true}));
  },valor);
}
const leer = p => p.evaluate(key => JSON.parse(localStorage.getItem(key)),clave);
const tabla = p => p.locator(".res-sitio tbody tr:last-child").first().innerText();
async function invalido(p) {
  assert.equal(await p.locator("#r-sitios .error").count(),1);
  assert.equal(await p.locator(".res-sitio,.malla-img,.leaflet-tooltip,#g-espectro svg,#g-atenuacion svg").count(),0);
  for (const id of ["i-csv","i-enlace","i-sin-sitios"]) assert.ok(await p.locator("#"+id).isDisabled());
}
test("La fuente cortical es la misma en mapa, selector y enlaces",async t=>{
  const p=await abrir(t);
  const datos=JSON.parse(fs.readFileSync(path.join(root,"data/fallas_gem_ecuador.geojson"))).features;
  const ids=datos.filter(f=>f.properties.slip_type!=="Subduction_Thrust").map(f=>f.properties.catalog_id).sort();
  assert.deepEqual(await p.locator("#f-falla option").evaluateAll(op=>op.map(o=>o.value).sort()),ids);
  for(const falla of ["ATA_10","ATA_11","inexistente"]) await invalido(await abrir(t,"?falla="+falla));
});
test("Datos fuera de límites y recuperación desde el formulario",async t=>{
  const p=await abrir(t);
  for(const [sel,bad,ok] of [["#f-mw",10,6.5],["#f-mw","",6.5],["[data-k=vs30]",10,360],
    ["[data-k=lat]",91,-1],["[data-k=lon]",190,-78],["#f-ztop",21,0],["#f-buz",1,40],["#o-vs30",1800,360]]){
    await cambiar(p,sel,bad);await invalido(p);await cambiar(p,sel,ok);assert.ok(await tabla(p));
  }
  await cambiar(p,"#f-tipo","intraplaca");await cambiar(p,"#f-prof",-1);await invalido(p);
  await cambiar(p,"#f-prof",145);assert.ok(await tabla(p));
});
test("Enlaces y estado local inválidos no generan resultados",async t=>{
  for(const q of ["?mw=10","?mw=abc","?tipo=intraplaca&prof=-3","?sitios=X,0,91,360,auto","?sitios=X,-77,0,2,auto","?tipo=interfase&itop=40&ibot=39"])
    await invalido(await abrir(t,q));
  for(const previo of [{mw:20},{sitios:[null]},{falla:"ATA_10"}]) await invalido(await abrir(t,"",previo));
});
test("Solo Zhao conserva PGA y SA, sin PGV, cero invalida y se recupera",async t=>{
  const p=await abrir(t);
  await p.click("[data-panel=espectro]");await p.click("[data-panel=escenario]");
  await cambiar(p,"#o-medida","pgv");
  await cambiar(p,"[data-peso=ASB14]",0);await cambiar(p,"[data-peso=CY14]",0);
  assert.match(await p.locator("#r-sitios").innerText(),/PGV no disponible/);
  assert.equal(await p.locator("#o-medida").inputValue(),"pga");
  assert.ok(await tabla(p));
  for(const tipo of ["cortical","interfase","intraplaca"]){
    if(tipo!=="cortical") await cambiar(p,"#f-tipo",tipo);
    const ids=await p.locator("[data-peso]").evaluateAll(es=>es.map(el=>el.dataset.peso));
    for(const id of ids) await cambiar(p,"[data-peso="+id+"]",0);
    await invalido(p);
    await cambiar(p,"[data-peso="+ids[0]+"]",1);
    assert.ok(await tabla(p));
  }
});
test("Enlace completo independiente del perfil y CSV de Tena",async t=>{
  const p=await abrir(t);
  await p.click("summary");
  const dl=p.waitForEvent("download");await p.click("#i-csv");
  const txt=fs.readFileSync(await (await dl).path(),"utf8");
  assert.match(txt,/mezcla_p50,,0.5018,1.109,0.3852,41.33/);
  assert.match(txt,/peso_pgv/);
  const ramas=txt.split("\n").filter(l=>l.startsWith("Tena,")&&!l.includes("mezcla_"));
  assert.deepEqual(ramas.map(l=>l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)[15]),["0.500000","0.500000",""]);
  await cambiar(p,"[data-peso=CY14]",0);await cambiar(p,"#o-medida","pgv");
  await cambiar(p,"#o-perc","0.84134475");await cambiar(p,"#o-vs30",560);
  await cambiar(p,"[data-k=nombre]","A, B; Ñ");await cambiar(p,"[data-k=lon]",-77.812987);
  await p.locator("[data-k=medido]").first().evaluate(el=>el.click());
  await p.locator("#i-enlace").evaluate(el=>el.click());
  const url=await p.evaluate(()=>window.copia);
  for(const previo of [null,{tipo:"intraplaca",mw:7,pesos:{ASB14:0}}]){
    const q=await abrir(t,new URL(url).search,previo);
    assert.equal(await tabla(q),await tabla(p));
    assert.deepEqual(await leer(q),await leer(p));
    assert.equal(await q.locator("#o-medida").inputValue(),"pgv");
  }
});
test("Enlace antiguo y sitio importado sin sobrescribir estado local",async t=>{
  const p=await abrir(t,"?tipo=cortical&mw=6.5&falla=ATA_148&sitios=Tena,-77.8129,-0.9938,360,auto");
  assert.match(await tabla(p),/41.3/);
  const anterior={tipo:"interfase",mw:7.8,medido:true,sitios:[{nombre:"Quito",lon:-78.5,lat:-.2,vs30:400,trasarco:"auto"}]};
  const q=await abrir(t,"?sitios=Tena,-77.8129,-0.9938,360,auto",anterior);
  assert.equal(await q.locator(".res-sitio h3").first().innerText(),"Tena");
  assert.deepEqual(await leer(q),anterior);
  assert.equal(await q.locator("[data-k=medido]").first().isChecked(),false);
  assert.match(await q.locator("#aviso-importacion").innerText(),/interfase.*7\.8/i);
});
test("Mapa y marcador describen la misma medida y cuantil",async t=>{
  const p=await abrir(t);
  for(const [k,label] of [["pga","PGA"],["0.2","SA 0.2"],["1","SA 1.0"],["mmi","IMM"],["pgv","PGV"]]){
    await cambiar(p,"#o-medida",k);
    for(const [q,et] of [["0.5","mediana"],["0.15865525","percentil 16"],["0.84134475","percentil 84"]]){
      await cambiar(p,"#o-perc",q);
      const marca=await p.locator(".leaflet-tooltip").first().innerText();
      assert.ok(marca.includes(label) && marca.includes(et),marca);
      if(k==="1" && q==="0.84134475") assert.match(marca,/0\.83 g/);
    }
  }
  await cambiar(p,"#o-vs30",560);
  await p.locator("#mapa").click({position:{x:105,y:150}});
  assert.match(await p.locator(".leaflet-popup-content").innerText(),/PGV.*percentil 84.*cm\/s/s);
  assert.match(await p.locator(".leaflet-tooltip").first().innerText(),/360/);
});
test("Interfase con una sola muestra rechaza el cálculo y permite corregir",async t=>{
  const p=await abrir(t,"?tipo=interfase&lon=-80.1&lat=0&itop=36&ibot=37&mw=7.8");
  await invalido(p);
  assert.match(await p.locator("#f-avisos").innerText(),/solo punto/);
  await cambiar(p,"#f-ibot",45);assert.ok(await tabla(p));
});
test("Cambiar de fuente con campos vacíos nunca guarda un enlace ilegible",async t=>{
  const p=await abrir(t);
  await cambiar(p,"#f-buz","");await invalido(p);
  await cambiar(p,"#f-tipo","interfase");
  assert.ok(await tabla(p));
  const q=await abrir(t,"",await leer(p));
  assert.equal(await tabla(q),await tabla(p));
});
test("Un peso inválido no bloquea las otras fuentes",async t=>{
  const p=await abrir(t);
  await cambiar(p,"[data-peso=ASB14]",-1);await invalido(p);
  await cambiar(p,"#f-tipo","intraplaca");
  assert.equal(await p.locator(".res-sitio").count(),2);
});
test("Cambiar la clase de suelo no deja la etiqueta anterior al editar Vs30",async t=>{
  const p=await abrir(t);
  await cambiar(p,"[data-clase]",560);
  await cambiar(p,"[data-k=vs30]",300);
  assert.equal(await p.locator("[data-clase]").first().inputValue(),"");
});
test("Mapa estrecho, sitio consultable sin etiquetas bajo la leyenda",async t=>{
  const p=await abrir(t);
  for(const width of [320,360,390,412]){
    await p.setViewportSize({width,height:800});
    await p.waitForTimeout(350);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.equal(await p.locator(".leaflet-tooltip").count(),0);
  }
  await p.setViewportSize({width:320,height:800});
  await p.waitForTimeout(350);
  await p.locator("#mapa").scrollIntoViewIfNeeded();
  // Marcador inicial de Tena en el encuadre a 320 px.
  await p.locator("#mapa").click({position:{x:105,y:234}});
  assert.match(await p.locator(".leaflet-popup-content").innerText(),/Tena.*PGA.*mediana.*0\.50 g.*360/s);
  await p.keyboard.press("Escape");
  await p.locator("#mapa").click({position:{x:20,y:120}});
  assert.match(await p.locator(".leaflet-popup-content").innerText(),/PGA.*mediana/s);
});
test("Datos vacíos de la fuente al volver a cortical",async t=>{
  const p=await abrir(t,"?tipo=interfase&mw=7.8");
  await cambiar(p,"#f-lon","");await invalido(p);await cambiar(p,"#f-tipo","cortical");
  assert.ok(Number.isFinite((await leer(p)).lon));
});
test("Metodología distingue el máximo de Rjb para la interfase",async t=>{
  const p=await abrir(t);
  await p.click("[data-panel=metodologia]");
  const texto=await p.locator("#metodo").innerText();
  for(const termino of ["868 medianas","1.369 km","67.63 km"]) assert.ok(texto.includes(termino));
  assert.equal(await p.locator("#metodo .katex-error").count(),0);
});
test("Puyo avisa por rama activa y distingue las profundidades",async t=>{
  const p=await abrir(t,"?tipo=intraplaca&lon=-77.9&lat=-1.6&prof=145&mw=7");
  const mensaje=()=>p.locator(".res-sitio .aviso").first().innerText();
  assert.match(await mensaje(),/BCH16.*120.*M17.*120.*Z06.*125/s);
  await cambiar(p,"[data-peso=BCHs]",0);
  assert.doesNotMatch(await mensaje(),/BCH16/);
  await cambiar(p,"[data-peso=Z06s]",0);
  assert.doesNotMatch(await mensaje(),/extrapolación.*profundidad/);
  await cambiar(p,"#f-prof",181);
  assert.match(await mensaje(),/180/);
});
test("Superficie incompleta se explica sin dejar resultados previos",async t=>{
  const p=await abrir(t,"?tipo=interfase&mw=7.8&lon=-80.1&lat=0.2");
  assert.match(await p.locator("#f-ruptura").innerText(),/46.*46/);
  await cambiar(p,"#f-mw",8.8);await invalido(p);
  assert.match(await p.locator("#f-avisos").innerText(),/324.*392/);
  await cambiar(p,"#f-mw",9.2);await invalido(p);
  assert.match(await p.locator("#f-avisos").innerText(),/393.*940/);
});
test("Dos sitios, σ de CY14 individual, clase, enlace y metadatos",async t=>{
  const p=await abrir(t,"?tipo=cortical&sitios=A,-77.8129,-0.9938,360,auto;B,-77.8129,-0.9938,360,auto");
  const control=p.locator("[data-k=medido]");
  assert.equal(await control.count(),2);
  const resultados=()=>p.locator(".res-sitio tbody").allInnerTexts();
  const antes=await resultados();
  await control.first().check();
  const despues=await resultados();
  assert.equal(antes[1],despues[1]);
  assert.notEqual(antes[0],despues[0]);
  assert.match(despues[0],/RotD50/);
  assert.match(despues[0],/geométrica/);
  assert.match(await p.locator(".res-sitio").first().innerText(),/solo.*PGA/i);
  await p.click("summary");
  const dl=p.waitForEvent("download");await p.click("#i-csv");
  const txt=fs.readFileSync(await (await dl).path(),"utf8");
  for(const k of ["vs30_origen","componente","avisos","area_efectiva_km2","imm_pga","RotD50","medido","estimado"])assert.ok(txt.includes(k),k);
  await p.locator("#i-enlace").evaluate(el=>el.click());
  const q=await abrir(t,new URL(await p.evaluate(()=>window.copia)).search);
  assert.deepEqual(await q.locator("[data-k=medido]").evaluateAll(cs=>cs.map(c=>c.checked)),[true,false]);
  await cambiar(q,"[data-clase]",560);
  assert.equal(await q.locator("[data-k=medido]").first().isChecked(),false);
});
test("Enlace v2 con marca global se migra a sitios v3 sin marcar el mapa",async t=>{
  const p=await abrir(t);
  const viejo=await leer(p);
  for(const s of viejo.sitios)delete s.medido;
  viejo.medido=true;
  const q=await abrir(t,"?v=2&estado="+encodeURIComponent(JSON.stringify(viejo)));
  assert.deepEqual((await leer(q)).sitios.map(s=>s.medido),[true,true]);
  await cambiar(q,"[data-k=lon]",-77.8);
  assert.deepEqual((await leer(q)).sitios.map(s=>s.medido),[false,true]);
  await q.locator("#i-enlace").evaluate(el=>el.click());
  assert.equal(new URL(await q.evaluate(()=>window.copia)).searchParams.get("v"),"3");
});
test("Avisos de recorte visibles y exportados",async t=>{
  const p=await abrir(t,"?falla=ATA_148&mw=7");
  assert.match(await p.locator("#f-avisos").innerText(),/12.43 %/);
  await cambiar(p,"#f-mw",9.5);
  assert.match(await p.locator("#f-avisos").innerText(),/extrapolado.*99.73 %/s);
  const dl=p.waitForEvent("download");
  await p.locator("#i-csv").evaluate(el=>el.click());
  const txt=fs.readFileSync(await (await dl).path(),"utf8");
  assert.match(txt,/99.73 %/);
  assert.match(txt,/401328\.49/);
});

test("H3 · teclado, foco, tablas y cambios de sitio",async t=>{
  const p=await abrir(t);
  const tab=p.getByRole("tab",{name:"Escenario",exact:true});
  await tab.focus();
  await p.keyboard.press("ArrowRight");
  const foco=()=>p.evaluate(()=>document.activeElement.id);
  assert.equal(await foco(),"tab-espectro");
  assert.equal(await p.getByRole("tabpanel",{name:"Espectro y atenuación"}).count(),1);
  assert.equal(await p.locator("#t-espectro tbody tr").count(),18);
  assert.ok(await p.locator("#t-atenuacion tbody tr").count()>=120);
  await p.locator("#espectro summary").first().press("Enter");
  assert.match(await p.locator("#t-espectro caption").innerText(),/Tena.*SA.*g/);
  const fila=p.locator("#t-espectro tbody tr").nth(7);
  assert.equal(Number(await fila.locator("td").nth(1).textContent()).toFixed(3),"1.109");
  await cambiar(p,"#e-sitio",1);
  assert.match(await p.locator("#t-espectro caption").textContent(),/Archidona/);
  await p.locator("#tab-espectro").focus();
  for(const [k,id] of [["End","metodologia"],["ArrowRight","escenario"],["ArrowLeft","metodologia"],["Home","escenario"]]){
    await p.keyboard.press(k); assert.equal(await foco(),"tab-"+id);
  }
  await p.locator("#s-nuevo summary").focus();
  await p.keyboard.press("Enter");await p.keyboard.press("Tab");
  assert.equal(await foco(),"s-lon");
  await p.keyboard.type("-77.812987");await p.keyboard.press("Tab");
  await p.keyboard.type("90");await p.keyboard.press("Enter");
  assert.equal(await p.locator(".sitio").count(),2);
  await p.keyboard.press("Control+a");await p.keyboard.type("-0.9938");await p.keyboard.press("Enter");
  assert.equal(await p.locator(".res-sitio").count(),3);
  assert.equal(await p.getByRole("textbox",{name:/Nombre del sitio/}).last().evaluate(el=>el===document.activeElement),true);
  assert.equal((await leer(p)).sitios[2].lon,-77.812987);
  await cambiar(p,"#f-mw","");
  assert.equal(await p.locator("#t-espectro tr,#t-atenuacion tr").count(),0);
  await invalido(p);
});
test("un nombre de sitio con apóstrofo se muestra completo al recargar",async t=>{
  const p=await abrir(t);
  await cambiar(p,"[data-k='nombre']","Valle d'Aosta");
  await p.reload();
  assert.equal(await p.locator("[data-k='nombre']").first().inputValue(),"Valle d'Aosta");
});
test("H3 · ancho de página y paneles, incluido el equivalente de 200 %",async t=>{
  const p=await abrir(t);
  const fallos=[];
  for(const width of [320,360,390,412,1366,683]){
    await p.setViewportSize({width,height:width===683?384:800});
    for(const id of ["escenario","espectro","metodologia"]){
      await p.locator('[data-panel="'+id+'"]').click();
      const medidas=await p.evaluate(()=>{
        const menu=document.querySelector(".menu-informe");
        menu.open=true;
        document.querySelectorAll(".activo details").forEach(el=>el.open=true);
        const ampliar=document.querySelector("#e-ampliar");
        if(ampliar) ampliar.checked=true;
        const r=menu.querySelector(".menu").getBoundingClientRect();
        const pag=document.documentElement;
        const valor=[pag.scrollWidth-pag.clientWidth,Math.round(r.left),Math.round(r.right)];
        menu.open=false;
        return valor;
      });
      if(medidas[0]>0||medidas[1]<0||medidas[2]>width) fallos.push({width,id,medidas});
    }
  }
  assert.deepEqual(fallos,[]);
});
test("H3 · sin Leaflet ni CDN siguen disponibles el cálculo y CSV",async t=>{
  const p=await abrir(t,"",null,{sinMapa:true});
  assert.equal(await p.locator(".res-sitio").count(),2);
  assert.match(await p.locator("#m-estado").innerText(),/mapa.*disponible/i);
  assert.ok(await p.isDisabled("#s-agregar"));
  await cambiar(p,"#f-mw","");await invalido(p);
  await cambiar(p,"#f-mw",6.5);
  await p.click(".menu-informe summary");
  const descarga=p.waitForEvent("download");await p.click("#i-csv");
  assert.match(fs.readFileSync(await (await descarga).path(),"utf8"),/mezcla_p50,,0.5018/);
});
test("H3 · al abrir solo se pide el fondo topográfico, y fallo de teselas diferenciado",async t=>{
  const externas=[];
  const p=await abrir(t,"",null,{externas});
  assert.ok(externas.every(url=>/^https:\/\/[abc]\.tile\.opentopomap\.org\//.test(url)),"solo teselas del fondo");
  assert.equal(await p.locator("#mapa.leaflet-container").count(),1);
  const inicial=await tabla(p);
  await p.selectOption("#m-base","osm");
  await p.waitForFunction(()=>document.getElementById("m-estado").textContent.includes("teselas"));
  assert.ok(externas.some(url=>url.startsWith("https://tile.openstreetmap.org/")));
  assert.equal(await tabla(p),inicial);
  await p.selectOption("#m-base","local");
  assert.equal(await p.locator(".leaflet-tile").count(),0);
});
test("H3 · borrado persistente y reactivación explícita",async t=>{
  const p=await abrir(t,"?mw=6.6");
  await p.click(".menu-informe summary");await p.click("#i-borrar");
  assert.equal(await leer(p),null);
  assert.equal(new URL(p.url()).search,"");
  await cambiar(p,"#f-mw",6.7);await p.reload();
  await p.waitForSelector(".res-sitio");
  assert.equal(await leer(p),null);
  await p.locator(".menu-informe").evaluate(el=>el.open=true);
  await p.check("#i-guardar");
  assert.equal((await leer(p)).mw,6.5);
  await p.uncheck("#i-guardar");
  assert.equal(await leer(p),null);
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".menu-informe").evaluate(el=>el.open),false);
  assert.ok(await p.isHidden("#aviso-importacion"));
});
test("H3 · enlace sin sitios, temporal y sin coordenadas inactivas",async t=>{
  const p=await abrir(t,"?mw=6.7&lon=-80.123456&sitios=Privado,-77.812987,-0.99381,421,auto");
  await p.click(".menu-informe summary");
  assert.equal(await p.locator("#i-sin-sitios").count(),1);
  await p.click("#i-sin-sitios");
  const url=new URL(await p.evaluate(()=>window.copia));
  assert.doesNotMatch(decodeURIComponent(url.search),/Privado|sitios|77\.812987|0\.99381|421|80\.123456/);
  const previo={mw:6.9};
  const q=await abrir(t,url.search,previo);
  assert.deepEqual(await leer(q),previo);
  assert.equal(await q.locator("#f-mw").inputValue(),"6.7");
  assert.match(await q.locator("#aviso-importacion").innerText(),/sin sitios/i);
  assert.deepEqual(await q.locator(".res-sitio h3").allInnerTexts(),["Tena","Archidona"]);
});

test("H3 · datos locales ausentes y almacenamiento bloqueado",async t=>{
  const p=await abrir(t,"",null,{sinDatos:true});
  await invalido(p);
  assert.match(await p.locator("#r-sitios").innerText(),/cargar los datos/);
  await p.evaluate(key=>localStorage.setItem(key,"{}"),clave);
  await p.click(".menu-informe summary");
  await p.click("#i-borrar");
  assert.equal(await leer(p),null);
  const q=await abrir(t,"",null,{bloqueado:true});
  assert.match(await tabla(q),/41.3/);
  await q.click(".menu-informe summary");
  assert.match(await q.locator("#i-error").innerText(),/bloqueado/);
  await q.click("#i-borrar");
  assert.match(await q.locator("#i-error").innerText(),/confirmar el borrado/);
});
test("H3 · fuente profunda conserva hipocentro, excluye sitios y rechaza campos extra",async t=>{
  const p=await abrir(t,"?tipo=intraplaca&lon=-77.9&lat=-1.6&prof=145&mw=7");
  await p.click(".menu-informe summary");
  await p.click("#i-sin-sitios");
  const url=new URL(await p.evaluate(()=>window.copia));
  const estado=JSON.parse(url.searchParams.get("estado"));
  assert.deepEqual([estado.lon,estado.lat,estado.prof],[-77.9,-1.6,145]);
  assert.ok(!("sitios" in estado || "falla" in estado));
  const q=await abrir(t,url.search);
  assert.equal(await tabla(q),await tabla(p));
  assert.equal(await leer(q),null);
  estado.sitios=[];
  url.searchParams.set("estado",JSON.stringify(estado));
  await invalido(await abrir(t,url.search));
});
test("H3 · acceso por teclado a resultados, ampliación y fórmulas",async t=>{
  const p=await abrir(t);
  await p.setViewportSize({width:320,height:740});
  assert.equal(await p.locator(".res-sitio .tabla[tabindex='0']").count(),2);
  await p.click("#tab-espectro");
  await p.check("#e-ampliar");
  assert.ok(await p.locator("#g-espectro").evaluate(el=>el.scrollWidth>el.clientWidth && el.tabIndex===0));
  await p.click("#tab-metodologia");
  assert.equal(await p.locator("#metodo .tabla, #metodo .ecuacion").evaluateAll(els=>els.every(e=>e.scrollWidth<=e.clientWidth || e.tabIndex===0)),true);
});
