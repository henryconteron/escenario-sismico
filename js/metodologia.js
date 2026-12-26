/* Pestaña de metodología: texto con ecuaciones (KaTeX) y referencias. */
(function (root) {
  "use strict";

  function ec(tex) { return "<div class='ecuacion' data-tex='" + tex.replace(/'/g, "&#39;") + "'></div>"; }
  function i(tex) { return "<span data-texi='" + tex.replace(/'/g, "&#39;") + "'></span>"; }
  function doi(d) { return "<a href='https://doi.org/" + d + "'>doi:" + d + "</a>"; }

  var HTML = [
    "<h2>Metodología</h2>",
    "<p>La herramienta calcula un <b>escenario determinista</b>: para un sismo dado (fuente, magnitud y geometría) estima la distribución de la sacudida en cada sitio con varios modelos de atenuación publicados y los combina como un árbol lógico. No es un cálculo probabilista de peligro (no suma todos los sismos posibles con sus tasas), así que no reemplaza el mapa de peligro de la NEC-15.</p>",

    "<h3>1. Modelos de atenuación</h3>",
    "<p>Se usan los mismos modelos que eligieron Beauval et al. (2018) para el modelo de peligro sísmico de Ecuador, tres por cada tipo de fuente:</p>",
    "<div class='tabla'><table><thead><tr><th>Fuente</th><th>Modelo</th><th>Distancia</th><th>Medidas</th></tr></thead><tbody>",
    "<tr><td rowspan='3'>Cortical</td><td>Akkar, Sandıkkaya y Bommer (2014)</td><td>" + i("R_{\\mathrm{JB}}") + "</td><td>PGA, PGV, SA 0.01–4 s</td></tr>",
    "<tr><td>Chiou y Youngs (2014)</td><td>" + i("R_{\\mathrm{rup}},\\,R_{\\mathrm{JB}},\\,R_x") + "</td><td>PGA, PGV, SA 0.01–10 s</td></tr>",
    "<tr><td>Zhao et al. (2006), cortical</td><td>" + i("R_{\\mathrm{rup}}") + "</td><td>PGA, SA 0.05–5 s</td></tr>",
    "<tr><td rowspan='3'>Interfase</td><td>Abrahamson, Gregor y Addo (2016), BC Hydro</td><td>" + i("R_{\\mathrm{rup}}") + "</td><td>PGA, SA 0.01–10 s</td></tr>",
    "<tr><td>Montalva, Bastías y Rodriguez-Marek (2017)</td><td>" + i("R_{\\mathrm{rup}}") + "</td><td>PGA, SA 0.01–10 s</td></tr>",
    "<tr><td>Zhao et al. (2006), interfase</td><td>" + i("R_{\\mathrm{rup}}") + "</td><td>PGA, SA 0.05–5 s</td></tr>",
    "<tr><td rowspan='3'>Intraplaca</td><td>Abrahamson et al. (2016), BC Hydro</td><td>" + i("R_{\\mathrm{hipo}}") + "</td><td>PGA, SA 0.01–10 s</td></tr>",
    "<tr><td>Montalva et al. (2017)</td><td>" + i("R_{\\mathrm{hipo}}") + "</td><td>PGA, SA 0.01–10 s</td></tr>",
    "<tr><td>Zhao et al. (2006), intraplaca</td><td>" + i("R_{\\mathrm{rup}}\\approx R_{\\mathrm{hipo}}") + "</td><td>PGA, SA 0.05–5 s</td></tr>",
    "</tbody></table></div>",
    "<p>Cada modelo da la mediana y la desviación estándar del logaritmo natural de la medida:</p>",
    ec("\\ln Y_i = \\mu_i(M_w,\\,R,\\,V_{\\mathrm{S30}},\\,\\ldots), \\qquad \\sigma_i = \\sqrt{\\tau_i^2 + \\phi_i^2}"),
    "<p>donde " + i("\\tau") + " es la variabilidad entre sismos y " + i("\\phi") + " la variabilidad dentro de un sismo. Para BC Hydro y Montalva se usa el modelo central (ajuste " + i("\\Delta C_1") + " de cada artículo). Para Zhao et al. (2006) el suelo se asigna por clases de " + i("V_{\\mathrm{S30}}") + " (roca dura > 1100, roca > 600, suelo duro > 300, suelo medio > 200 m/s y suelo blando por debajo), igual que en OpenQuake. En Chiou y Youngs (2014) no se aplica el término de cuenca (profundidad " + i("Z_{1.0}") + ") porque no hay datos de cuencas para Ecuador; el modelo usa su valor medio para el " + i("V_{\\mathrm{S30}}") + " dado.</p>",
    "<p><b>Coeficientes.</b> Se transcribieron desde la implementación de OpenQuake Engine (GEM), que cita las tablas de cada artículo, y se interpolan en " + i("\\ln T") + " entre períodos tabulados como hace OpenQuake. Las pruebas del repositorio comparan esta implementación con las 23 tablas de verificación de OpenQuake para estos modelos (" + i("M_w") + ", distancias, " + i("V_{\\mathrm{S30}}") + ", mecanismo y trasarco variados): ASB14, CY14, BC Hydro y Montalva coinciden con diferencias de 0.005 % o menos, y Zhao (2006) con 0.4 % o menos, que es la tolerancia que usa el propio OpenQuake para ese modelo. Zhao et al. (2006) no da coeficientes entre 0.01 y 0.05 s; para dibujar el espectro en ese tramo se interpola entre su PGA, asignada a 0.01 s, y su SA de 0.05 s. Es una convención de esta herramienta, no del artículo, y no afecta a la PGA ni a las SA de 0.2 y 1.0 s. Esas tablas comprueban la programación; las tablas de los artículos solo se revisaron a mano en algunos coeficientes.</p>",

    "<h3>2. Árbol lógico e incertidumbre</h3>",
    "<p>Con pesos " + i("w_i") + " (iguales por defecto, editables), la sacudida en el sitio es una mezcla de distribuciones lognormales:</p>",
    ec("F(y) = P(Y \\le y) = \\sum_i w_i\\, \\Phi\\!\\left(\\frac{\\ln y - \\mu_i}{\\sigma_i}\\right), \\qquad \\sum_i w_i = 1"),
    "<p>La mediana y los percentiles 16 y 84 son los valores " + i("y_q") + " con " + i("F(y_q) = q") + " (se resuelve por bisección). Así la franja 16–84 incluye a la vez la variabilidad aleatoria de cada modelo y la diferencia entre modelos. La probabilidad de superar un umbral, dado que ocurre ese sismo, es " + i("P(Y > y) = 1 - F(y)") + ".</p>",
    "<p>Beauval et al. (2018) dan los pesos de su árbol lógico en una figura y no en el texto; por eso aquí los pesos iniciales son iguales y se pueden cambiar. En su modelo de peligro truncan la distribución de cada modelo en 4 σ; aquí no se trunca, lo que cambia las probabilidades mostradas en menos de 0.01 %.</p>",

    "<h3>3. Geometría de la ruptura</h3>",
    "<p><b>Fallas corticales.</b> La traza y, cuando existen, el buzamiento, la dirección de buzamiento y el espesor sismogénico vienen de la GEM Global Active Faults Database (Styron y Pagani, 2020). Si faltan, se usan los buzamientos por defecto de Kaklamanos, Baise y Boore (2011): 40° para fallas inversas, 50° para normales y 90° para las de rumbo, con una capa sismogénica de 0 a 20 km. El tamaño de la ruptura sale de Thingbaijam, Mai y Goda (2017), las mismas relaciones de la calculadora paleosísmica:</p>",
    ec("\\log_{10} L = a_L + b_L M_w, \\quad \\log_{10} W = a_W + b_W M_w, \\quad \\log_{10} A = a_A + b_A M_w"),
    "<p>Si el ancho no cabe en la capa sismogénica, se limita y se alarga la ruptura para conservar el área:</p>",
    ec("W \\le W_{\\max} = \\frac{z_{\\mathrm{base}} - z_{\\mathrm{techo}}}{\\sin\\delta}, \\qquad L = \\max\\!\\left(L,\\ \\frac{A}{W}\\right)"),
    "<p>La ruptura no puede ser más larga que la traza mapeada y se ubica a lo largo de la traza con el control de posición. Su profundidad sigue las recomendaciones de Kaklamanos, Baise y Boore (2011) para usar los modelos NGA cuando no se conoce la geometría: el hipocentro va a la profundidad típica para el mecanismo (su ecuación 4, tomada de Scherbaum et al., 2004) y el techo de la ruptura se pone de modo que el hipocentro quede al 60 % del ancho (su ecuación 3):</p>",
    ec("Z_{\\mathrm{hip}} = \\begin{cases} 5.63 + 0.68\\,M_w & \\text{rumbo} \\\\ 11.24 - 0.2\\,M_w & \\text{inversa y normal} \\end{cases}, \\qquad Z_{\\mathrm{TOR}} = \\max\\left(z_{\\mathrm{techo}},\\ Z_{\\mathrm{hip}} - 0.6\\,W\\sin\\delta\\right)"),
    "<p>Si así la ruptura bajara de la base de la capa sismogénica, se sube hasta que su borde inferior quede en " + i("z_{\\mathrm{base}}") + ".</p>",
    "<p>Cada tramo se representa mediante un paralelogramo inclinado con dirección de buzamiento perpendicular al rumbo medio. En trazas curvas se suma el área de las facetas por producto vectorial. Puede diferir del largo por el ancho. Se cuentan facetas sin descontar posibles solapamientos. El hipocentro queda a mitad del largo, a la profundidad " + i("Z_{\\mathrm{hip}}") + ".</p>",
    "<p><b>Interfase.</b> La superficie de ruptura sigue el techo de la placa de Nazca del modelo Slab2 (Hayes et al., 2018), recortado en una grilla de 0.1° construida a partir de sus curvas de nivel cada 20 km e interpolada de forma bilineal. Sobre las propias curvas, la grilla reproduce la profundidad de Slab2 con error medio de 0.2–1.2 km y máximo de 3.7 km; entre curvas el error puede ser algo mayor. El tamaño viene de Thingbaijam et al. (2017) para subducción; la ruptura se centra en el punto elegido, se extiende " + i("L/2") + " a cada lado a lo largo del rumbo de la placa y cubre un ancho " + i("W") + " medido sobre la placa dentro de la franja sismogénica (5–45 km por defecto). La herramienta comprueba los cortes transversales dentro de la franja. Si faltan cortes, hay discontinuidades detectadas o no se obtiene una superficie de ancho positivo, se detiene. El área estimada suma triángulos entre cortes consecutivos de la malla. Las distancias se calculan a sus nodos, con separación habitual de 1 a 3 km. La discretización puede omitir el último tramo de un borde.</p>",
    "<p>El área objetivo procede del escalamiento y puede superar la superficie representada. Si se recorta una traza se mantiene la magnitud solicitada. La comparación es exploratoria y no garantiza que la falla pueda producir ese evento. En la tabla 1 de Thingbaijam et al. (2017) las muestras de Mw abarcan 5.59–7.69 en inversas, 5.86–8.39 en normales, 5.38–8.70 en rumbo y 6.68–9.19 en interfase.</p>",
    "<p><b>¿Cabe la ruptura en la falla?</b> Se compara el largo que pide la magnitud, ya con el ancho limitado, con el largo de la traza mapeada. Si no cabe, se rompe la traza entera, se mantiene la magnitud y se dice qué parte del área falta: " + i("1 - L_{\\mathrm{traza}}\\,W/A") + ". También se busca, de décima en décima, la mayor magnitud que cabe entera. Es un valor geométrico con el tamaño medio de las rupturas y el largo mapeado; no es la magnitud máxima de la falla, que además depende de si se rompe junto con otras. En la interfase no se recorta: si la superficie no está completa, no hay resultado.</p>",
    "<p><b>Intraplaca.</b> Se trata como fuente puntual en el hipocentro dado (por defecto, 10 km por debajo del techo de la placa).</p>",
    "<p><b>Distancias.</b> " + i("R_{\\mathrm{rup}}") + " es la distancia más corta al plano de ruptura; " + i("R_{\\mathrm{JB}}") + " la distancia más corta a su proyección en superficie; " + i("R_x") + " la distancia horizontal perpendicular al borde superior, positiva del lado del bloque colgante; " + i("R_{\\mathrm{hipo}}") + " la distancia al hipocentro. Se calculan en una proyección local equirectangular, con error menor que 1 % hasta unos 300 km.</p>",
    "<p><b>Antearco y trasarco.</b> BC Hydro y Montalva atenúan más rápido en el trasarco (al oriente del frente volcánico). Se sigue la definición de Beauval et al. (2017) para el sismo de Pedernales: el antearco va de la fosa al eje del frente volcánico y el trasarco queda detrás de él. El frente se traza por los volcanes más occidentales del arco según el Global Volcanism Program (Cumbal, Chiles, Cuicocha, Pululahua, Guagua Pichincha, Atacazo, Iliniza, Quilotoa y Chimborazo) y se prolonga con el mismo rumbo hasta 2.5° S; más al sur no hay arco volcánico y el sitio se toma como antearco. Con esta regla Quito, el callejón interandino, Tena y Archidona quedan en el trasarco. Cada sitio permite cambiarlo a mano.</p>",
    "<p>Solo BC Hydro y Montalva et al. (2017), que conserva los términos de antearco y trasarco de BC Hydro, usan esta distinción; Zhao et al. (2006) no la tiene. Como esos modelos tratan antearco y trasarco como dos casos separados, el mapa muestra un salto de color sobre el frente volcánico. Beauval et al. (2017) encontraron que, con la opción de trasarco, BC Hydro reproduce mejor la atenuación observada del sismo de Pedernales a más de 130 km.</p>",

    "<h3>4. Intensidad de Mercalli modificada</h3>",
    "<p>Se convierte con Worden et al. (2012), ecuaciones bilineales en " + i("\\log_{10}") + " de la PGA (cm/s²) o la PGV (cm/s):</p>",
    ec("\\mathrm{IMM} = \\begin{cases} c_1 + c_2 \\log_{10} Y & \\log_{10} Y \\le t_1 \\\\ c_3 + c_4 \\log_{10} Y & \\log_{10} Y > t_1 \\end{cases}"),
    "<p>Con PGA: " + i("c_1=1.78,\\ c_2=1.55,\\ c_3=-1.60,\\ c_4=3.70,\\ t_1=1.57") + ". Con PGV: " + i("c_1=3.78,\\ c_2=1.47,\\ c_3=2.89,\\ c_4=3.16,\\ t_1=0.53") + ". Los coeficientes coinciden con la tabla 1 del artículo y con la implementación de USGS (paquete esi-utils-gmice, usado por ShakeMap), de la que se toma también su tramo para intensidades por debajo de II. Se usa la forma sin la corrección por distancia y magnitud. La desviación de la conversión es de unas 0.6–0.7 unidades de intensidad, y la relación se ajustó con datos de California, así que en Ecuador es una aproximación. El rango 16–84 de la IMM que muestra la herramienta solo refleja la incertidumbre de la PGA.</p>",

    "<h3>5. Suelo</h3>",
    "<p>Todos los modelos usan " + i("V_{\\mathrm{S30}}") + ". Las clases de suelo de la NEC-15 (NEC-SE-DS, tabla 2) se traducen a un valor representativo: el límite inferior para A (1500 m/s), el punto medio del intervalo para B (1130), C (560) y D (270), y 150 m/s para E, que no tiene límite inferior. La clase F exige un estudio del sitio y no se ofrece. Tena y Archidona arrancan con 360 m/s, el límite entre C y D, porque la herramienta no tiene un " + i("V_{\\mathrm{S30}}") + " medido de esos sitios; conviene cambiarlo si se conoce. Si el " + i("V_{\\mathrm{S30}}") + " de un sitio se midió (por ejemplo con refracción sísmica o MASW), se puede marcar para que Chiou y Youngs (2014) ajuste su dispersión. Esta marca es individual. Cambiar la ubicación, la clase o el valor de Vs30 la desactiva. El mapa usa Vs30 estimado. Los cálculos tratan Vs30 como un valor fijo, sin propagar una distribución de velocidades de la clase. No se modelan efectos topográficos, de cuenca ni de directividad.</p>",

    "<p><b>Edificio.</b> La ficha del edificio toma la aceleración espectral (5 % de amortiguamiento) en un período aproximado, " + i("T = C_t\\,h_n^{\\alpha}") + " con " + i("C_t = 0.055") + " y " + i("\\alpha = 0.9") + ", los valores de la NEC-SE-DS para pórticos de hormigón armado sin muros, y 3 m por piso. Es la respuesta elástica de los modelos, no la fuerza de diseño, que lleva otros factores.</p>",

    "<h3>6. Validación</h3>",
    "<p><b>Modelos, uno por uno.</b> Las 23 tablas de verificación de OpenQuake para estos seis modelos (unos 425 000 valores de media y desviación) coinciden con esta implementación: diferencia máxima menor que 0.005 % en Akkar et al., Chiou y Youngs, BC Hydro y Montalva, y menor que 0.4 % en la media de Zhao et al. (2006).</p>",
    "<p><b>Cálculo completo contra OpenQuake.</b> Se pasaron a OpenQuake (hazardlib) las rupturas que arma la herramienta para seis escenarios (falla de Tena con " + i("M_w") + " 6.5 y 7.0, falla de Quito, Pallatanga, interfase " + i("M_w") + " 7.8 frente a Esmeraldas e intraplaca " + i("M_w") + " 7.0 bajo Puyo) y 14 ciudades. OpenQuake calculó sus propias distancias y medianas. Para los seis escenarios con OpenQuake 3.25.1 la diferencia máxima entre las 868 medianas comparadas fue 1.72 % redondeando hacia arriba. Las diferencias máximas fueron 1.325 km en " + i("R_{\\mathrm{rup}}") + " y 0.46 km en " + i("R_{\\mathrm{JB}}") + " sin incluir la interfase en esta última. Al incluir la comparación con el nodo de interfase más cercano, la diferencia en " + i("R_{\\mathrm{JB}}") + " llega a 1.369 km. Las ramas de interfase utilizan " + i("R_{\\mathrm{rup}}") + ". La diferencia en " + i("R_x") + " alcanza 67.63 km en trazas de varios tramos. La herramienta utiliza el tramo más próximo y OpenQuake usa las coordenadas GC2 de Spudich y Chiou (2015). Estas pruebas reutilizan la geometría exportada y no comprueban su adecuación geológica.</p>",
    "<p><b>Sismo de Pedernales de 2016.</b> Interfase " + i("M_w") + " 7.8 centrada en el plano de Beauval et al. (2017) (80.2° O, 0.1° S), franja de 5–45 km y " + i("V_{\\mathrm{S30}}") + " = 400 m/s, como en ese estudio:</p>",
    "<div class='tabla'><table><thead><tr><th>Sitio</th><th>" + i("R_{\\mathrm{rup}}") + "</th><th>PGA calculada, mediana (68 %)</th><th>PGA registrada</th></tr></thead><tbody>",
    "<tr><td>Quito (trasarco)</td><td>159 km</td><td>0.05 g (0.02–0.11)</td><td>0.017–0.081 g (Beauval et al., 2017)</td></tr>",
    "<tr><td>Manta</td><td>48 km</td><td>0.27 g (0.13–0.58)</td><td>más de 0.3 g (IG-EPN, 2016)</td></tr>",
    "<tr><td>Portoviejo</td><td>54 km</td><td>0.24 g (0.11–0.52)</td><td>más de 0.3 g (IG-EPN, 2016)</td></tr>",
    "<tr><td>Pedernales (APED)</td><td>33 km</td><td>0.37 g (0.17–0.80)</td><td>1.41 g, componente E-O (IG-EPN, 2016; Pinzón et al., 2021)</td></tr>",
    "</tbody></table></div>",
    "<p>Quito, Manta y Portoviejo caen dentro del rango de 68 %. En Pedernales, 1.41 g corresponde a la componente E–O registrada en APED. El valor calculado combina predicciones de la media geométrica horizontal. La comparación es aproximada y no constituye una validación regional. Parte de la diferencia es geométrica: con la superficie de Slab2 la herramienta pone la ruptura a 33 km de la estación, mientras que Pinzón et al. (2021) usan " + i("R_{\\mathrm{rup}}") + " = 20 km; con 20 km la mediana sube a 0.50 g (0.23–1.10), y el registro sigue por encima. En la zona epicentral el escenario puede quedarse corto. Esta comparación es gruesa: usa pocas estaciones y no corrige por el suelo de cada una. No se consiguió la tabla completa de estaciones (los registros de la RENAC no son de acceso libre desde esta herramienta).</p>",

    "<h3>7. Límites</h3>",
    "<ul>",
    "<li>Es un sismo a la vez. La probabilidad de superar un valor está condicionada a que ese sismo ocurra.</li>",
    "<li>Las fallas de la base GEM son trazas regionales; su geometría en profundidad tiene mucha incertidumbre y el resultado cambia con el buzamiento y el lado al que buza.</li>",
    "<li>Para sismos intraplaca grandes la fuente puntual sobrestima la distancia cerca del epicentro.</li>",
    "<li>Por encima de su magnitud de quiebre (" + i("C_1 + \\Delta C_1") + "; para la PGA de interfase, 7.4 en Montalva et al. 2017 y 8.0 en BC Hydro) los modelos de subducción saturan: cerca de la fuente la PGA casi no crece con la magnitud, y en Montalva et al. (2017) incluso baja levemente. Es una propiedad del modelo publicado, no un error del cálculo.</li>",
    "<li>Las alertas se evalúan solo para las ramas activas. Una extrapolación conserva su peso. La ausencia de avisos no garantiza aplicabilidad local.</li>",
    "</ul>",
    "<h4>Dominios y condiciones de uso</h4>",
    "<div class='tabla'><table><thead><tr><th>Modelo</th><th>Magnitud y distancia</th><th>Alcance del aviso</th></tr></thead><tbody>",
    "<tr><td>Akkar et al. 2014</td><td>Mw 4–8, Rjb ≤ 200 km</td><td>Máximo de Mw y Vs30 de 150–1200 m/s orientativos.</td></tr>",
    "<tr><td>Chiou y Youngs, PEER 2013/07 §6</td><td>Mw desde 3.5 hasta 8.5 en rumbo y 8 en inversas y normales, Rrup ≤ 300 km</td><td>Aplicabilidad propuesta para Vs30 de 180–1500 m/s y Ztor ≤ 20 km.</td></tr>",
    "<tr><td>BC Hydro 2016</td><td>Datos de interfase Mw 6–8.4 y Rrup ≤ 300 km. Intraplaca Mw 5–7.9 y Rhipo ≤ 300 km.</td><td>El cambio de escalamiento sobre Mw 8 en interfase difiere del máximo observado. En intraplaca se limita el término de profundidad a 120 km.</td></tr>",
    "<tr><td>Montalva et al. 2017</td><td>Umbrales de aviso provisionales Mw 5–8.8 y 300 km, con las distancias de BC Hydro.</td><td>El evento de Maule no fija el máximo intraplaca. En intraplaca el término se limita a 120 km. La muestra llega aproximadamente a 180 km según Beauval et al. 2018.</td></tr>",
    "<tr><td>Zhao et al. 2006</td><td>Mw 5–8.3 y Rrup ≤ 300 km como guía común.</td><td>La selección de datos depende de magnitud y fuente. En intraplaca se aproxima Rrup por Rhipo y se avisa al superar 125 km de profundidad.</td></tr>",
    "</tbody></table></div>",
    "<p>En BC Hydro y Montalva, 150–1000 m/s son umbrales orientativos de Vs30. Los límites aplicados al término de profundidad no recortan la distancia hipocentral. Para Puyo a 145 km se excede la referencia de BC Hydro y Zhao. Véase Beauval et al. (2018), pp. 1452–1453.</p>",
    "<p>Según las definiciones de OpenQuake 3.25.1, CY14 usa RotD50, la mediana entre orientaciones horizontales. Las otras ramas usan la media geométrica horizontal. La mezcla cortical conserva las convenciones originales sin conversión. Los pesos describen la selección de modelos y la incertidumbre de la mezcla no incluye una corrección de componente.</p>",

    "<h3>Referencias</h3>",
    "<ol class='referencias'>",
    "<li>Abrahamson, N., Gregor, N. y Addo, K. (2016). BC Hydro ground motion prediction equations for subduction earthquakes. <i>Earthquake Spectra</i>, 32(1), 23–44. " + doi("10.1193/051712EQS188MR") + "</li>",
    "<li>Akkar, S., Sandıkkaya, M. A. y Bommer, J. J. (2014). Empirical ground-motion models for point- and extended-source crustal earthquake scenarios in Europe and the Middle East. <i>Bulletin of Earthquake Engineering</i>, 12(1), 359–387. " + doi("10.1007/s10518-013-9461-4") + "</li>",
    "<li>Beauval, C., Marinière, J., Yepes, H., Audin, L., Nocquet, J.-M., Alvarado, A., et al. (2018). A new seismic hazard model for Ecuador. <i>Bulletin of the Seismological Society of America</i>, 108(3A), 1443–1464. " + doi("10.1785/0120170259") + "</li>",
    "<li>Beauval, C., Marinière, J., Laurendeau, A., Singaucho, J.-C., Viracucha, C., Vallée, M., et al. (2017). Comparison of observed ground-motion attenuation for the 16 April 2016 Mw 7.8 Ecuador megathrust earthquake and its two largest aftershocks with existing ground-motion prediction equations. <i>Seismological Research Letters</i>, 88(2A), 287–299. " + doi("10.1785/0220160150") + "</li>",
    "<li>Chiou, B. S.-J. y Youngs, R. R. (2013). Update of the Chiou and Youngs NGA ground motion model for average horizontal component of peak ground motion and response spectra. PEER Report 2013/07. Pacific Earthquake Engineering Research Center, Berkeley.</li>",
    "<li>Chiou, B. S.-J. y Youngs, R. R. (2014). Update of the Chiou and Youngs NGA model for the average horizontal component of peak ground motion and response spectra. <i>Earthquake Spectra</i>, 30(3), 1117–1153. " + doi("10.1193/072813EQS219M") + "</li>",
    "<li>Global Volcanism Program. Volcanoes of the World. Smithsonian Institution. https://volcano.si.edu</li>",
    "<li>Hayes, G. P., Moore, G. L., Portner, D. E., et al. (2018). Slab2, a comprehensive subduction zone geometry model. <i>Science</i>, 362(6410), 58–61. " + doi("10.1126/science.aat4723") + "</li>",
    "<li>Instituto Geofísico, Escuela Politécnica Nacional (2016). Informe sísmico especial n.º 18 – 2016. Quito.</li>",
    "<li>Kaklamanos, J., Baise, L. G. y Boore, D. M. (2011). Estimating unknown input parameters when implementing the NGA ground-motion prediction equations in engineering practice. <i>Earthquake Spectra</i>, 27(4), 1219–1235. " + doi("10.1193/1.3650372") + "</li>",
    "<li>Ministerio de Desarrollo Urbano y Vivienda, MIDUVI (2014). NEC-SE-DS: Peligro sísmico, diseño sismo resistente. Norma Ecuatoriana de la Construcción (NEC-15). Quito.</li>",
    "<li>Montalva, G. A., Bastías, N. y Rodriguez-Marek, A. (2017). Ground-motion prediction equation for the Chilean subduction zone. <i>Bulletin of the Seismological Society of America</i>, 107(2), 901–911. " + doi("10.1785/0120160221") + "</li>",
    "<li>Pagani, M., Monelli, D., Weatherill, G., et al. (2014). OpenQuake Engine: an open hazard (and risk) software for the Global Earthquake Model. <i>Seismological Research Letters</i>, 85(3), 692–702. " + doi("10.1785/0220130087") + "</li>",
    "<li>Pinzón, L. A., Pujades, L. G., Medranda, I. y Alva, R. E. (2021). Case study of a heavily damaged building during the 2016 MW 7.8 Ecuador earthquake: directionality effects in seismic actions and damage assessment. <i>Geosciences</i>, 11(2), 74. " + doi("10.3390/geosciences11020074") + "</li>",
    "<li>Scherbaum, F., Schmedes, J. y Cotton, F. (2004). On the conversion of source-to-site distance measures for extended earthquake source models. <i>Bulletin of the Seismological Society of America</i>, 94(3), 1053–1069. " + doi("10.1785/0120030055") + "</li>",
    "<li>Spudich, P. y Chiou, B. S.-J. (2015). Strike-parallel and strike-normal coordinate system around geometrically complicated rupture traces: use by NGA-West2 and further improvements. U.S. Geological Survey Open-File Report 2015-1028. " + doi("10.3133/ofr20151028") + "</li>",
    "<li>Styron, R. y Pagani, M. (2020). The GEM Global Active Faults Database. <i>Earthquake Spectra</i>, 36(1_suppl), 160–180. " + doi("10.1177/8755293020944182") + "</li>",
    "<li>Thingbaijam, K. K. S., Mai, P. M. y Goda, K. (2017). New empirical earthquake source-scaling laws. <i>Bulletin of the Seismological Society of America</i>, 107(5), 2225–2246. " + doi("10.1785/0120170017") + "</li>",
    "<li>Worden, C. B., Gerstenberger, M. C., Rhoades, D. A. y Wald, D. J. (2012). Probabilistic relationships between ground-motion parameters and modified Mercalli intensity in California. <i>Bulletin of the Seismological Society of America</i>, 102(1), 204–221. " + doi("10.1785/0120110156") + "</li>",
    "<li>Zhao, J. X., Zhang, J., Asano, A., et al. (2006). Attenuation relations of strong ground motion in Japan using site classification based on predominant period. <i>Bulletin of the Seismological Society of America</i>, 96(3), 898–913. " + doi("10.1785/0120050122") + "</li>",
    "</ol>"
  ].join("\n");

  function render(cont) {
    cont.innerHTML = HTML;
    cont.querySelectorAll(".tabla, .ecuacion").forEach(function (el) {
      el.tabIndex = 0;
    });
    if (!root.katex) return;
    cont.querySelectorAll("[data-tex]").forEach(function (e) {
      root.katex.render(e.getAttribute("data-tex"), e, { displayMode: true, throwOnError: false });
    });
    cont.querySelectorAll("[data-texi]").forEach(function (e) {
      root.katex.render(e.getAttribute("data-texi"), e, { displayMode: false, throwOnError: false });
    });
  }

  root.METODO = { render: render, HTML: HTML };
})(typeof window !== "undefined" ? window : this);
