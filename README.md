# Escenario sísmico

Herramienta web para estimar la sacudida del suelo que produciría un sismo dado en sitios del Ecuador: eliges la fuente (una falla de la base GEM, un sismo de interfase de subducción o uno intraplaca profundo) y su magnitud, y la página calcula la aceleración máxima (PGA), la velocidad máxima (PGV, solo en escenarios corticales con ASB14 o CY14 activos), las ordenadas espectrales de 0.2 s y 1.0 s y la intensidad de Mercalli modificada en cada sitio, con su incertidumbre.

Página: https://henryconteron.github.io/escenario-sismico/

## Qué hace

- Construye la ruptura con las relaciones de Thingbaijam, Mai y Goda (2017), sobre la traza GEM de la falla (corticales), sobre la superficie Slab2 (interfase) o como fuente puntual (intraplaca).
- Ubica la ruptura en profundidad con Kaklamanos, Baise y Boore (2011) y calcula Rrup, Rjb, Rx y la distancia hipocentral para cada sitio.
- Separa antearco y trasarco por el frente volcánico, como Beauval et al. (2017).
- Evalúa los mismos modelos de atenuación que usa el modelo de peligro sísmico del Ecuador de Beauval et al. (2018), tres por tipo de fuente, y los combina como árbol lógico (mezcla de lognormales con pesos editables).
- Muestra la mediana, el intervalo de 68 %, la probabilidad de superar 0.05, 0.1, 0.2 y 0.4 g, un mapa de sacudida, el espectro de respuesta y la atenuación con la distancia.
- Convierte a intensidad con Worden et al. (2012).
- Permite guardar el escenario en el navegador, copiar un enlace completo o sin sitios y exportar los resultados en CSV.

## Fichas, informe y secciones completas

El inicio tiene seis fichas: el sismo, la magnitud, el lugar, el suelo, la sacudida y el edificio. Cada una hace una pregunta y responde al momento con un dibujo que sale del cálculo. **Más detalle** abre la misma parte en las secciones completas, que siguen el mismo orden y colores, y **Menos detalle** regresa.

- La ficha del sismo busca entre las fallas GEM por nombre o tocando el mapa, y dice qué no trae la base (inclinación, dirección) y se está suponiendo.
- La ficha de la magnitud muestra la falla de frente, a escala, con la ruptura encima. Si no cabe, dibuja lo que sobra, dice qué parte del área falta y ofrece la mayor magnitud que cabe entera. El cálculo rompe la traza entera y mantiene la magnitud.
- El informe se arma con lo que haya, incluso un solo dato, y separa lo que se supuso, lo que no cuadra y lo que falta. Se guarda en PDF o se copia como texto.
- Al abrir, la página trae un escenario de ejemplo. Mientras no se cambie, se marca como ejemplo en las secciones completas y en el CSV, y no entra en el informe.

## Consulta local, mapa y teclado

Sirve la carpeta por HTTP, por ejemplo con `python -m http.server 8000 --bind 127.0.0.1` y abre `http://127.0.0.1:8000/`. La aplicación necesita los archivos de la carpeta, incluidos los conjuntos de datos. Abrir directamente el HTML con `file:` puede impedir su lectura. No se instala un servicio de caché para volver a abrir una página remota sin conexión.

Leaflet y KaTeX se sirven localmente. El inicio, las fichas y el informe usan un mapa dibujado por la página y no piden nada a otros sitios. El mapa de las secciones completas se carga al abrirlas, con el fondo de OpenTopoMap. Un fondo externo comunica al proveedor la IP, el origen de la página y las teselas de la zona consultada. Vuelve a **Solo capas locales** para detener nuevas peticiones. La selección de fondo no se guarda ni se transmite por enlace. Los mapas externos pueden faltar sin afectar el cálculo. Si Leaflet no carga, se conservan las entradas, los resultados y el CSV.

Usa Tab para ir a las pestañas y las flechas izquierda y derecha, Inicio o Fin para recorrerlas. En **El lugar**, despliega **Agregar sitio por coordenadas**. Escribe longitud y latitud decimales y pulsa Enter. Ajusta el nombre, Vs30 y su procedencia en el sitio creado. En **El edificio**, las dos curvas tienen tablas con medianas por modelo y percentiles de la mezcla. Las distancias de atenuación y los marcadores reproducen el mínimo gráfico de 1 km. En pantalla estrecha también se pueden ampliar las curvas y desplazar su contenido con el teclado.

## Compartir y consultar resultados

El enlace de versión 3 incluye los sitios con sus nombres y coordenadas, los parámetros de la fuente, los pesos y las opciones del mapa. Quien reciba el enlace podrá leer esos datos. Comprueba que puedas compartirlos. Los enlaces completos se leen con independencia de los ajustes anteriores del navegador. Las versiones antiguas del programa no interpretan el formato nuevo.

Los enlaces llevan los datos en la consulta de la URL. Al abrirlos pueden aparecer en el historial y en registros del servidor. El CSV incluye los sitios. **Copiar enlace sin sitios** usa `v=fuente1` y excluye la lista completa, incluidos nombres, coordenadas y propiedades de suelo. Conserva los parámetros activos de la fuente, su ubicación o falla, Mw, pesos, medida, percentil y Vs30 del mapa. La ubicación de la fuente puede ser sensible. Esta vista temporal comienza con Tena y Archidona de ejemplo y deja intacto el escenario guardado.

El guardado automático está activo inicialmente. Los escenarios válidos, incluidos los enlaces completos, actualizan `escenario-sismico-v1` en el almacenamiento local del origen, y `escenario-sismico-fichas-v1` guarda qué puso la persona, los pisos del edificio y los datos del informe (nombre, autor, notas), que no van en los enlaces ni en el CSV. Desmarcar **Guardar escenario en este navegador** borra esas claves y mantiene la vista en memoria. **Borrar y volver a los valores iniciales** también limpia la consulta de la dirección actual y restablece los datos. Ambas acciones mantienen solo la preferencia `escenario-sismico-v1-pausa` hasta reactivar el guardado. El historial previo, los enlaces compartidos y los CSV descargados se administran aparte.

Se siguen admitiendo los enlaces anteriores. La marca global de Vs30 medido de la versión 2 se asigna a los sitios que no tuvieran una marca individual. El mapa utiliza Vs30 estimado. Un enlace que solo trae sitios, como el de Suelo y licuefacción, abre una vista temporal con la fuente guardada o la inicial. La lista anterior permanece en el navegador. Revisa la fuente, Mw y Vs30. Copia de vuelta la mediana de PGA en g y, si está disponible, la de PGV en cm/s. Si la otra aplicación estima PGV a partir de PGA, esa estimación es una conversión independiente.

El mapa usa un Vs30 uniforme y determina el lado del arco por ubicación. Toca el mapa para consultar la medida y el percentil seleccionados. Los marcadores usan los datos de cada sitio. En pantallas estrechas toca el marcador para abrir su valor.

En el CSV, `peso` corresponde a PGA y SA, y `peso_pgv` recoge el peso normalizado entre las ramas que aportan PGV. Una celda vacía indica que esa medida o peso no corresponde. Si todos los pesos son cero, primero activa una rama para poder calcular o exportar.


La sección **Cómo se calcula** tiene todas las ecuaciones y las referencias con DOI.

| Fuente | Modelos |
|---|---|
| Cortical | Akkar, Sandıkkaya y Bommer (2014); Chiou y Youngs (2014); Zhao et al. (2006) |
| Interfase | Abrahamson et al. (2016, BC Hydro); Montalva et al. (2017); Zhao et al. (2006) |
| Intraplaca | Abrahamson et al. (2016, BC Hydro); Montalva et al. (2017); Zhao et al. (2006) |

El CSV incluye la procedencia de Vs30, las convenciones horizontales, los avisos de las ramas activas, la profundidad, las áreas y los cortes de interfase. La IMM se obtiene transformando la PGA. Su intervalo omite el error de conversión. Las áreas se expresan en km² y las distancias en km.

## Verificación

Los coeficientes se transcribieron de la implementación de OpenQuake (GEM) y el código es propio en JavaScript. Las comprobaciones del cálculo se ejecutan desde la raíz del proyecto.

```
node tests/verificar-openquake.js
```

Descarga las 23 tablas de verificación de OpenQuake fijadas en [v3.25.1](https://github.com/gem/oq-engine/tree/e6e77c8c070d9170256d8c6fa486b6b00c182de1) con SHA-256 y conteos por archivo en `tests/tablas.json` para estos seis modelos (unos 425 000 valores de media y desviación) y las compara con este código. Diferencias máximas: ASB14, CY14, BC Hydro y Montalva por debajo de 0.005 %; Zhao et al. (2006) por debajo de 0.4 % en la media, por el redondeo de sus tablas.

```
node tests/pruebas.js
```

156 pruebas de la geometría (distancias contra un corte 2D independiente, profundidad de la ruptura según Kaklamanos et al., 2011), la mezcla (contra integración numérica), Thingbaijam et al. (2017), Worden et al. (2012), Slab2, la regla de trasarco y los valores del sismo de Pedernales que muestra la metodología. Ambas necesitan Node 18 o más nuevo.

```
node tests/openquake/exportar.js && python tests/openquake/comparar.py
```

Pasa a OpenQuake (hazardlib) las rupturas de seis escenarios y 14 ciudades para que calcule sus propias distancias y medianas. En los seis escenarios con OpenQuake 3.25.1, la diferencia máxima de las medianas fue 1.72 % redondeando hacia arriba y la de Rrup fue 1.325 km. El máximo impreso de Rjb (0.46 km) excluye la interfase. Si se incluye la distancia al nodo de interfase más cercano, llega a 1.369 km. En fallas de varios tramos la diferencia de Rx alcanzó 67.63 km. La prueba reutiliza las rupturas exportadas y compara distancias y predicciones. La comparación exige las 868 medianas y añade 336 controles de ln PGA y σ en contextos iguales, variando signo de Rx o lado del arco y medición de Vs30. Las tolerancias son límites de regresión específicos de estos casos. Requiere `openquake.engine==3.25.1` y sus dependencias geoespaciales, incluida Fiona en el entorno Windows ensayado.

Después de descargar las tablas, ejecuta `node --test tests/referencias.js tests/ciencia.js` para comprobar integridad, datos ausentes, límites de los modelos, geometría y refinamiento. En el ensayo de desviación intencional se espera que el verificador rechace un valor alterado.

### Regresión del formulario y del mapa

`node --test tests/limites.js` comprueba perfiles de interfase con límite de tiempo, catálogo de fallas y pesos por medida. El límite de 4096 cortes o 60000 puntos previstos es una protección de recursos del navegador. No representa una frontera de validez sismológica.

`node --test tests/interfaz.js` requiere Playwright para Node y Edge (o un canal compatible indicado en `CANAL_BROWSER`). La prueba intercepta las peticiones, bloquea las teselas y usa perfiles temporales y un portapapeles simulado. No requiere un servidor ni acceso al despliegue.

Con Node 22.14 o posterior, `node --test tests/fuentes.js` comprueba la cobertura y las huellas del [manifiesto](data/fuentes.json), los tamaños y versiones de los insumos y las integridades originales del JS y CSS de Leaflet. Para repetir la batería completa después de verificar las tablas, ejecuta `node --test tests/limites.js tests/ciencia.js tests/referencias.js tests/fuentes.js tests/interfaz.js`. Las pruebas de interfaz simulan fallos de red y del almacenamiento, activan las pestañas con teclado y comprueban el ancho del documento. El ancho de 683 px representa el espacio de diseño de 1366 px al 200 %. Conviene revisar aparte el zoom del navegador, los lectores de pantalla y los dispositivos reales.

## Validación con el sismo de Pedernales (2016)

Con la interfase Mw 7.8 centrada en el plano de Beauval et al. (2017) y Vs30 = 400 m/s, la PGA calculada en Quito (0.05 g), Manta (0.27 g) y Portoviejo (0.24 g) cae dentro del rango de 68 % de lo registrado. En la estación de Pedernales se registró 1.41 g, muy por encima de lo calculado (0.37 g, 68 %: 0.17–0.80): en la zona epicentral el escenario puede quedarse corto. Detalle en Cómo se calcula.

## Archivos

```
index.html               página
js/gmpe.js               modelos de atenuación
js/coeficientes.js       coeficientes (de OpenQuake)
js/geometria.js          ruptura y distancias
js/escenario.js          árbol lógico e intensidad
js/estado.js             validación, catálogo y lectura de enlaces
js/app.js                secciones completas, mapa y vistas
js/fichas.js             inicio y fichas
js/informe.js            informe, PDF y texto
js/dibujos.js            mapa, falla de frente, corte de la placa y demás dibujos
js/metodologia.js        pestaña de metodología
js/graficos.js           gráficos SVG
data/                    fallas GEM y Slab2 recortados al Ecuador, contorno para el dibujo
vendor/letras/           Fredoka y Nunito Sans (SIL OFL)
vendor/katex/            KaTeX para las ecuaciones (MIT)
tests/                   pruebas (tests/openquake: comparación con OpenQuake)
```

## Datos y licencias

- Código bajo licencia [MIT](LICENSE).
- `data/fallas_gem_ecuador.geojson`: GEM Global Active Faults Database (Styron y Pagani, 2020), bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), no bajo la licencia MIT.
- `data/slab2_ecuador.json`: Slab2 (Hayes et al., 2018), USGS, dominio público.
- `data/contorno.json`: contorno de países y ciudades de [Natural Earth](https://www.naturalearthdata.com/), dominio público. Solo sirve para dibujar.
- El frente volcánico se trazó con coordenadas del Global Volcanism Program (Smithsonian).
- [Leaflet 1.9.4](vendor/leaflet/LICENSE) bajo BSD-2-Clause y [KaTeX 0.19.1](vendor/katex/LICENSE) bajo MIT. Las tipografías WOFF2 conservan sus avisos [SIL OFL](https://openfontlicense.org/).
- Fondos opcionales de [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/), [OpenTopoMap](https://services.opentopomap.org/about) y [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer). Los créditos del servicio pueden cambiar según el proveedor, el lugar y la escala. Revisa los términos de uso y las atribuciones antes de desplegar.
- [Manifiesto de fuentes](data/fuentes.json) con condiciones, transformaciones, huellas y límites de reproducción. La versión de OpenQuake usada para contrastar los modelos no identifica la transcripción original. Faltan la revisión y receta completas del recorte GEM, los detalles de interpolación de Slab2 y la edición y selección de vértices del [Global Volcanism Program](https://volcano.si.edu/gvp_cite.cfm). Para actualizar una capa, conserva los archivos de origen, revisión, parámetros, script y atribución, revisa los cambios y recalcula las huellas con el método indicado en el manifiesto.

## Límites

Si la malla no cubre todos los cortes, tiene huecos detectados o carece de superficie utilizable, no se publican resultados de ese cálculo. La estimación del área usa las facetas representadas y no corrige solapamientos. El recorte de una falla mantiene la magnitud solicitada, por lo que el resultado es exploratorio. La sección Cómo se calcula detalla los rangos y distingue las muestras publicadas de los umbrales orientativos.

Es un escenario determinista: la probabilidad de superar un valor supone que el sismo ocurre. No reemplaza el espectro de diseño de la NEC-15 ni un estudio de peligro sísmico del sitio. No modela efectos de cuenca, topografía ni directividad.

## Ver también

- [Calculadora paleosísmica](https://henryconteron.github.io/calculadora-paleosismica/)
- [Mapa de sismos](https://henryconteron.github.io/mapa-sismos/)

## Citar y cambios

Los datos para citar están en [CITATION.cff](CITATION.cff) (GitHub los muestra en «Cite this repository») y los cambios, en [CHANGELOG.md](CHANGELOG.md). Cada cambio corre las pruebas de cálculo y `node tests/pagina.mjs`, que abre la página en Chrome y recorre pestañas, fichas e informe. Los archivos `.js` y `.css` se piden con `?v=` y una huella de su contenido: después de cambiarlos, `node tests/version.cjs --poner` (necesita Node 22, sin instalar nada más).
