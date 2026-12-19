# Escenario sísmico

Herramienta web para estimar la sacudida del suelo que produciría un sismo dado en sitios del Ecuador: eliges la fuente (una falla de la base GEM, un sismo de interfase de subducción o uno intraplaca profundo) y su magnitud, y la página calcula la aceleración máxima (PGA), la velocidad máxima (PGV), las ordenadas espectrales de 0.2 s y 1.0 s y la intensidad de Mercalli modificada en cada sitio, con su incertidumbre.

Página: https://henryconteron.github.io/escenario-sismico/

## Qué hace

- Construye la ruptura con las relaciones de Thingbaijam, Mai y Goda (2017), sobre la traza GEM de la falla (corticales), sobre la superficie Slab2 (interfase) o como fuente puntual (intraplaca).
- Calcula Rrup, Rjb, Rx y la distancia hipocentral de forma exacta para cada sitio.
- Evalúa los mismos modelos de atenuación que usa el modelo de peligro sísmico del Ecuador de Beauval et al. (2018), tres por tipo de fuente, y los combina como árbol lógico (mezcla de lognormales con pesos editables).
- Muestra la mediana, el intervalo de 68 %, la probabilidad de superar 0.05, 0.1, 0.2 y 0.4 g, un mapa de sacudida, el espectro de respuesta y la atenuación con la distancia.
- Convierte a intensidad con Worden et al. (2012).
- Guarda el escenario en el navegador y en el enlace, y exporta CSV.

La pestaña **Metodología** tiene todas las ecuaciones y las referencias con DOI.

| Fuente | Modelos |
|---|---|
| Cortical | Akkar, Sandikkaya y Bommer (2014); Chiou y Youngs (2014); Zhao et al. (2006) |
| Interfase | Abrahamson et al. (2016, BC Hydro); Montalva et al. (2017); Zhao et al. (2006) |
| Intraplaca | Abrahamson et al. (2016, BC Hydro); Montalva et al. (2017); Zhao et al. (2006) |

## Verificación

Los coeficientes se transcribieron de la implementación de OpenQuake (GEM) y el código es propio en JavaScript. Dos conjuntos de pruebas:

```
node tests/verificar-openquake.js
```

Descarga las 23 tablas de verificación de OpenQuake para estos seis modelos (unos 425 000 valores de media y desviación) y las compara con este código. Diferencias máximas: ASB14, CY14, BC Hydro y Montalva por debajo de 0.005 %; Zhao et al. (2006) por debajo de 0.4 % en la media, por el redondeo de sus tablas.

```
node tests/pruebas.js
```

135 pruebas de la geometría (distancias contra un corte 2D independiente), la mezcla (contra integración numérica), Thingbaijam et al. (2017), Worden et al. (2012), Slab2 y la regla de trasarco. Ambas necesitan Node 18 o más nuevo.

## Archivos

```
index.html               página
js/gmpe.js               modelos de atenuación
js/coeficientes.js       coeficientes (de OpenQuake)
js/geometria.js          ruptura y distancias
js/escenario.js          árbol lógico e intensidad
js/app.js                interfaz y mapa
js/metodologia.js        pestaña de metodología
js/graficos.js           gráficos SVG
data/                    fallas GEM y Slab2 recortados al Ecuador
vendor/katex/            KaTeX para las ecuaciones (MIT)
tests/                   pruebas
```

## Datos y licencias

- Código bajo licencia [MIT](LICENSE).
- `data/fallas_gem_ecuador.geojson`: GEM Global Active Faults Database (Styron y Pagani, 2020), bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), no bajo la licencia MIT.
- `data/slab2_ecuador.json`: Slab2 (Hayes et al., 2018), USGS, dominio público.
- Mapas base de OpenStreetMap, OpenTopoMap y Esri, con sus atribuciones en el mapa. Leaflet (BSD-2) se carga desde unpkg.

## Límites

Es un escenario determinista: la probabilidad de superar un valor supone que el sismo ocurre. No reemplaza el espectro de diseño de la NEC-15 ni un estudio de peligro sísmico del sitio. No modela efectos de cuenca, topografía ni directividad.

## Ver también

- [Calculadora paleosísmica](https://henryconteron.github.io/calculadora-paleosismica/)
- [Mapa de sismos](https://henryconteron.github.io/mapa-sismos/)
