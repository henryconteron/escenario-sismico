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
    "<tr><td rowspan='3'>Cortical</td><td>Akkar, Sandikkaya y Bommer (2014)</td><td>" + i("R_{JB}") + "</td><td>PGA, PGV, SA 0.01–4 s</td></tr>",
    "<tr><td>Chiou y Youngs (2014)</td><td>" + i("R_{rup},\\,R_{JB},\\,R_x") + "</td><td>PGA, PGV, SA 0.01–10 s</td></tr>",
    "<tr><td>Zhao et al. (2006), cortical</td><td>" + i("R_{rup}") + "</td><td>PGA, SA 0.05–5 s</td></tr>",
    "<tr><td rowspan='3'>Interfase</td><td>Abrahamson, Gregor y Addo (2016), BC Hydro</td><td>" + i("R_{rup}") + "</td><td>PGA, SA 0.01–10 s</td></tr>",
    "<tr><td>Montalva, Bastías y Rodríguez-Marek (2017)</td><td>" + i("R_{rup}") + "</td><td>PGA, SA 0.01–10 s</td></tr>",
    "<tr><td>Zhao et al. (2006), interfase</td><td>" + i("R_{rup}") + "</td><td>PGA, SA 0.05–5 s</td></tr>",
    "<tr><td rowspan='3'>Intraplaca</td><td>Abrahamson et al. (2016), BC Hydro</td><td>" + i("R_{hipo}") + "</td><td>PGA, SA 0.01–10 s</td></tr>",
    "<tr><td>Montalva et al. (2017)</td><td>" + i("R_{hipo}") + "</td><td>PGA, SA 0.01–10 s</td></tr>",
    "<tr><td>Zhao et al. (2006), intraplaca</td><td>" + i("R_{rup}\\approx R_{hipo}") + "</td><td>PGA, SA 0.05–5 s</td></tr>",
    "</tbody></table></div>",
    "<p>Cada modelo da la mediana y la desviación estándar del logaritmo natural de la medida:</p>",
    ec("\\ln Y_i = \\mu_i(M_w,\\,R,\\,V_{S30},\\,\\ldots), \\qquad \\sigma_i = \\sqrt{\\tau_i^2 + \\phi_i^2}"),
    "<p>donde " + i("\\tau") + " es la variabilidad entre sismos y " + i("\\phi") + " la variabilidad dentro de un sismo. Para BC Hydro y Montalva se usa el modelo central (ajuste " + i("\\Delta C_1") + " de cada artículo). Para Zhao et al. (2006) el suelo se asigna por clases de " + i("V_{S30}") + " (roca dura > 1100, roca > 600, suelo duro > 300, suelo medio > 200 m/s y suelo blando por debajo), igual que en OpenQuake. En Chiou y Youngs (2014) no se aplica el término de cuenca (profundidad " + i("Z_{1.0}") + ") porque no hay datos de cuencas para Ecuador; el modelo usa su valor medio para el " + i("V_{S30}") + " dado.</p>",
    "<p><b>Coeficientes.</b> Se transcribieron desde la implementación de OpenQuake Engine (GEM), que cita las tablas de cada artículo, y se interpolan en " + i("\\ln T") + " entre períodos tabulados como hace OpenQuake. Las pruebas del repositorio comparan esta implementación con las 23 tablas de verificación de OpenQuake para estos modelos (" + i("M_w") + ", distancias, " + i("V_{S30}") + ", mecanismo y trasarco variados): ASB14, CY14, BC Hydro y Montalva coinciden con diferencias de 0.005 % o menos, y Zhao (2006) con 0.4 % o menos, que es la tolerancia que usa el propio OpenQuake para ese modelo. Esas tablas comprueban la programación; las tablas de los artículos solo se revisaron a mano en algunos coeficientes.</p>",

    "<h3>2. Árbol lógico e incertidumbre</h3>",
    "<p>Con pesos " + i("w_i") + " (iguales por defecto, editables), la sacudida en el sitio es una mezcla de distribuciones lognormales:</p>",
    ec("F(y) = P(Y \\le y) = \\sum_i w_i\\, \\Phi\\!\\left(\\frac{\\ln y - \\mu_i}{\\sigma_i}\\right), \\qquad \\sum_i w_i = 1"),
    "<p>La mediana y los percentiles 16 y 84 son los valores " + i("y_q") + " con " + i("F(y_q) = q") + " (se resuelve por bisección). Así la franja 16–84 incluye a la vez la variabilidad aleatoria de cada modelo y la diferencia entre modelos. La probabilidad de superar un umbral, dado que ocurre ese sismo, es " + i("P(Y > y) = 1 - F(y)") + ".</p>",
    "<p>Beauval et al. (2018) dan los pesos de su árbol lógico en una figura y no en el texto; por eso aquí los pesos iniciales son iguales y se pueden cambiar.</p>",

    "<h3>3. Geometría de la ruptura</h3>",
    "<p><b>Fallas corticales.</b> La traza y, cuando existen, el buzamiento, la dirección de buzamiento y el espesor sismogénico vienen de la GEM Global Active Faults Database (Styron y Pagani, 2020). Si faltan, se usa 45° para fallas inversas, 60° para normales, 90° para las de rumbo y una capa sismogénica de 0 a 20 km. El tamaño de la ruptura sale de Thingbaijam, Mai y Goda (2017), las mismas relaciones de la calculadora paleosísmica:</p>",
    ec("\\log_{10} L = a_L + b_L M_w, \\quad \\log_{10} W = a_W + b_W M_w, \\quad \\log_{10} A = a_A + b_A M_w"),
    "<p>Si el ancho no cabe en la capa sismogénica, se limita y se alarga la ruptura para conservar el área:</p>",
    ec("W \\le W_{\\max} = \\frac{z_{base} - z_{techo}}{\\sin\\delta}, \\qquad L = \\max\\!\\left(L,\\ \\frac{A}{W}\\right)"),
    "<p>La ruptura no puede ser más larga que la traza mapeada. Se ubica a lo largo de la traza con el control de posición y se extiende desde la base de la capa sismogénica hacia arriba:</p>",
    ec("Z_{TOR} = \\max(z_{techo},\\ z_{base} - W\\sin\\delta)"),
    "<p>El plano se arma con un rectángulo inclinado por cada tramo recto de la traza, todos con la misma dirección de buzamiento (perpendicular al rumbo medio). El hipocentro se pone en el centro de la ruptura.</p>",
    "<p><b>Interfase.</b> La superficie de ruptura sigue el techo de la placa de Nazca del modelo Slab2 (Hayes et al., 2018), recortado en una grilla de 0.1° e interpolado de forma bilineal. El tamaño viene de Thingbaijam et al. (2017) para subducción; la ruptura se centra en el punto elegido, se extiende " + i("L/2") + " a cada lado a lo largo del rumbo de la placa y cubre un ancho " + i("W") + " medido sobre la placa dentro de la franja sismogénica (5–45 km por defecto). Las distancias se miden a una malla de puntos de 1 a 3 km sobre esa superficie.</p>",
    "<p><b>Intraplaca.</b> Se trata como fuente puntual en el hipocentro dado (por defecto, 10 km por debajo del techo de la placa).</p>",
    "<p><b>Distancias.</b> " + i("R_{rup}") + " es la distancia más corta al plano de ruptura; " + i("R_{JB}") + " la distancia más corta a su proyección en superficie; " + i("R_x") + " la distancia horizontal perpendicular al borde superior, positiva del lado del bloque colgante; " + i("R_{hipo}") + " la distancia al hipocentro. Se calculan en una proyección local equirectangular, con error menor que 1 % hasta unos 300 km.</p>",
    "<p><b>Antearco y trasarco.</b> BC Hydro y Montalva atenúan más rápido en el trasarco (al oriente del frente volcánico). Se considera trasarco un sitio donde el techo de la placa está a más de 120 km de profundidad; el frente volcánico (Chimborazo, Cotopaxi, Pichincha) está sobre 105–117 km de profundidad de la placa según Slab2. Tena y Archidona quedan en el trasarco. Cada sitio permite cambiarlo a mano.</p>",

    "<h3>4. Intensidad de Mercalli modificada</h3>",
    "<p>Se convierte con Worden et al. (2012), ecuaciones bilineales en " + i("\\log_{10}") + " de la PGA (cm/s²) o la PGV (cm/s):</p>",
    ec("\\mathrm{IMM} = \\begin{cases} c_1 + c_2 \\log_{10} Y & \\log_{10} Y \\le t_1 \\\\ c_3 + c_4 \\log_{10} Y & \\log_{10} Y > t_1 \\end{cases}"),
    "<p>Con PGA: " + i("c_1=1.78,\\ c_2=1.55,\\ c_3=-1.60,\\ c_4=3.70,\\ t_1=1.57") + ". Con PGV: " + i("c_1=3.78,\\ c_2=1.47,\\ c_3=2.89,\\ c_4=3.16,\\ t_1=0.53") + ". Para intensidades muy bajas se usa la extensión de la implementación de USGS ShakeLib. La desviación de la conversión es de unas 0.6–0.7 unidades de intensidad, y la relación se ajustó con datos de California, así que en Ecuador es una aproximación. El rango 16–84 de la IMM que muestra la herramienta solo refleja la incertidumbre de la PGA.</p>",

    "<h3>5. Suelo</h3>",
    "<p>Todos los modelos usan " + i("V_{S30}") + ". Las clases de la NEC-15 se traducen a un valor representativo: A 1500, B 1000, C 560, D 270 y E 165 m/s. Si el " + i("V_{S30}") + " de un sitio se midió (por ejemplo con refracción sísmica o MASW), se puede marcar para que Chiou y Youngs (2014) use su σ menor. No se modelan efectos topográficos, de cuenca ni de directividad.</p>",

    "<h3>6. Límites</h3>",
    "<ul>",
    "<li>Es un sismo a la vez. La probabilidad de superar un valor está condicionada a que ese sismo ocurra.</li>",
    "<li>Las fallas de la base GEM son trazas regionales; su geometría en profundidad tiene mucha incertidumbre y el resultado cambia con el buzamiento y el lado al que buza.</li>",
    "<li>Para sismos intraplaca grandes la fuente puntual sobrestima la distancia cerca del epicentro.</li>",
    "<li>Por encima de su magnitud de quiebre (" + i("M_w") + " 7.2 en Montalva et al. 2017; 7.8 en BC Hydro) los modelos de subducción saturan: cerca de la fuente la PGA casi no crece con la magnitud, y en Montalva et al. (2017) incluso baja levemente. Es una propiedad del modelo publicado, no un error del cálculo.</li>",
    "<li>Fuera del rango de magnitud, distancia o " + i("V_{S30}") + " de los datos de cada modelo, la herramienta avisa pero sigue calculando (extrapolación).</li>",
    "</ul>",

    "<h3>Referencias</h3>",
    "<ol class='referencias'>",
    "<li>Abrahamson, N., Gregor, N. y Addo, K. (2016). BC Hydro ground motion prediction equations for subduction earthquakes. <i>Earthquake Spectra</i>, 32(1), 23–44. " + doi("10.1193/051712EQS188MR") + "</li>",
    "<li>Akkar, S., Sandikkaya, M. A. y Bommer, J. J. (2014). Empirical ground-motion models for point- and extended-source crustal earthquake scenarios in Europe and the Middle East. <i>Bulletin of Earthquake Engineering</i>, 12(1), 359–387. " + doi("10.1007/s10518-013-9461-4") + "</li>",
    "<li>Beauval, C., Marinière, J., Yepes, H., Audin, L., Nocquet, J.-M., Alvarado, A., et al. (2018). A new seismic hazard model for Ecuador. <i>Bulletin of the Seismological Society of America</i>, 108(3A), 1443–1464. " + doi("10.1785/0120170259") + "</li>",
    "<li>Chiou, B. S.-J. y Youngs, R. R. (2014). Update of the Chiou and Youngs NGA model for the average horizontal component of peak ground motion and response spectra. <i>Earthquake Spectra</i>, 30(3), 1117–1153. " + doi("10.1193/072813EQS219M") + "</li>",
    "<li>Hayes, G. P., Moore, G. L., Portner, D. E., et al. (2018). Slab2, a comprehensive subduction zone geometry model. <i>Science</i>, 362(6410), 58–61. " + doi("10.1126/science.aat4723") + "</li>",
    "<li>Montalva, G. A., Bastías, N. y Rodríguez-Marek, A. (2017). Ground-motion prediction equation for the Chilean subduction zone. <i>Bulletin of the Seismological Society of America</i>, 107(2), 901–911. " + doi("10.1785/0120160221") + "</li>",
    "<li>Pagani, M., Monelli, D., Weatherill, G., et al. (2014). OpenQuake Engine: an open hazard (and risk) software for the Global Earthquake Model. <i>Seismological Research Letters</i>, 85(3), 692–702. " + doi("10.1785/0220130087") + "</li>",
    "<li>Styron, R. y Pagani, M. (2020). The GEM Global Active Faults Database. <i>Earthquake Spectra</i>, 36(1_suppl), 160–180. " + doi("10.1177/8755293020944182") + "</li>",
    "<li>Thingbaijam, K. K. S., Mai, P. M. y Goda, K. (2017). New empirical earthquake source-scaling laws. <i>Bulletin of the Seismological Society of America</i>, 107(5), 2225–2246. " + doi("10.1785/0120170017") + "</li>",
    "<li>Worden, C. B., Gerstenberger, M. C., Rhoades, D. A. y Wald, D. J. (2012). Probabilistic relationships between ground-motion parameters and modified Mercalli intensity in California. <i>Bulletin of the Seismological Society of America</i>, 102(1), 204–221. " + doi("10.1785/0120110156") + "</li>",
    "<li>Zhao, J. X., Zhang, J., Asano, A., et al. (2006). Attenuation relations of strong ground motion in Japan using site classification based on predominant period. <i>Bulletin of the Seismological Society of America</i>, 96(3), 898–913. " + doi("10.1785/0120050122") + "</li>",
    "</ol>"
  ].join("\n");

  function render(cont) {
    cont.innerHTML = HTML;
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
