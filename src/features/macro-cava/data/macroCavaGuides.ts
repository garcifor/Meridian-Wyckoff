export interface MacroGuideExample {
  title: string;
  scenario: string;
  reading: string;
  outcome: string;
}

export interface MacroIndicatorGuide {
  id: string;
  title: string;
  shortTitle: string;
  categoryLabel: string;
  ticker: string;
  source: string;
  /** Breve descripción que aparece en la ventana emergente al pasar el ratón */
  hoverSummary: string;
  /** Clave rápida de lectura de 1 línea para la ventana emergente */
  hoverQuickRule: string;
  /** Qué significa la señal ALCISTA / NEUTRAL / ALERTA */
  signalRules: {
    alcista: string;
    neutral: string;
    alerta: string;
  };
  /** Explicación extensa (varios párrafos, >= media página por indicador) */
  whatIsIt: string[];
  howItWorks: string[];
  formulaAndData: string;
  howToUseInTrading: string[];
  /** Ejemplos prácticos e históricos con cifras concretas */
  examples: MacroGuideExample[];
  /** Interacción con el resto de indicadores del panel Cava */
  synergies: string;
}

export const MACRO_CAVA_GUIDES: Record<string, MacroIndicatorGuide> = {
  regime_banner: {
    id: 'regime_banner',
    title: 'Semáforo Global Macro (Régimen de Mercado)',
    shortTitle: 'Semáforo Global',
    categoryLabel: 'Síntesis del Sistema',
    ticker: '3 PILARES',
    source: 'FRED + Yahoo Finance',
    hoverSummary:
      'Sintetiza en una única lectura el entorno macroeconómico combinando los 3 pilares críticos de la metodología Cava: Liquidez Neta de la Fed, Volatilidad de Bonos (MOVE) y Diferencial High Yield (HY Spread).',
    hoverQuickRule:
      'Puntuación de −3 a +3 con regla de veto: si MOVE > 110, nunca puede activarse el régimen ALCISTA.',
    signalRules: {
      alcista:
        'Puntuación total ≥ +2 y MOVE ≤ 110. Entorno expansivo con viento de cola de liquidez y calma en bonos.',
      neutral:
        'Puntuación entre −1 y +1, o Liquidez Neta alcista vetada por MOVE > 110. Transición: exigir margen de seguridad.',
      alerta:
        'Puntuación ≤ −2, o combinación simultánea de Liquidez Neta en ALERTA y MOVE > 110. Entorno defensivo.',
    },
    whatIsIt: [
      'El Semáforo Global Macro es el panel de mando del enfoque cuantitativo inspirado en José Luis Cava. Su misión es evitar el error más frecuente del inversor particular: operar gráficos de precios de acciones o criptomonedas ignorando si la marea de liquidez y crédito del sistema financiero está subiendo o bajando.',
      'En lugar de mirar decenas de datos macroeconómicos contradictorios (como PIB atrasado o encuestas de opinión), el semáforo concentra la decisión en tres variables en tiempo real o frecuencia semanal que gobiernan los flujos institucionales: cuánta liquidez neta efectiva inyecta la Reserva Federal, cuánta tensión existe en el colateral soberano de Estados Unidos (Índice MOVE) y si el mercado de crédito corporativo de alto rendimiento (HY Spread) muestra apetito por el riesgo o miedo a impagos.',
    ],
    howItWorks: [
      'Cada uno de los tres pilares recibe una puntuación discreta: +1 si está en estado ALCISTA, 0 si está NEUTRAL y −1 si está en ALERTA. La suma aritmética se mueve siempre en un rango cerrado entre −3 y +3.',
      'Sin embargo, el modelo incorpora una regla de veto asimétrica fundamental para la gestión del riesgo: el Índice MOVE actúa como interruptor de seguridad. Cuando la volatilidad de los bonos del Tesoro supera 110 puntos, el valor del colateral que utilizan bancos y hedge funds se vuelve inestable y pueden producirse llamadas de margen forzadas. Por eso, aunque la Liquidez Neta sea positiva, si MOVE > 110 el sistema prohíbe pasar a régimen ALCISTA y degrada el semáforo a NEUTRAL (o a ALERTA si la Liquidez Neta también está drenando).',
      'Además, el banner expone tres banderas booleanas (macro_risk_on, liquidity_expanding y bond_stress_safe) diseñadas para filtrar estrategias sistemáticas o validar entradas técnicas de Wyckoff antes de comprometer capital.',
    ],
    formulaAndData:
      'Score = Puntos(Liquidez Neta) + Puntos(MOVE) + Puntos(HY Spread), donde ALCISTA = +1, NEUTRAL = 0, ALERTA = −1. Veto de riesgo: MOVE > 110 bloquea el estado ALCISTA.',
    howToUseInTrading: [
      'En RÉGIMEN ALCISTA (Verde): priorizar estrategias tendenciales alcistas, rupturas de acumulación Wyckoff (SOS / Back-up) y mantener posiciones ganadoras sin precipitar tomas de beneficios.',
      'En RÉGIMEN NEUTRAL (Ámbar): reducir el tamaño de posición, exigir mejores zonas de soporte o liquidez antes de comprar y ajustar stops de protección más ceñidos.',
      'En RÉGIMEN ALERTA (Rojo): priorizar la preservación de capital, elevar el porcentaje de liquidez o letras a corto plazo, evitar apalancamiento y desconfiar de rebotes técnicos mientras el drenaje de liquidez y el estrés en bonos sigan activos.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Alineación expansiva (finales de 2023)',
        scenario:
          'La Liquidez Neta subía más de +120B USD en 4 semanas por la caída acelerada del Reverse Repo (RRP), el MOVE retrocedía hacia 92 puntos y el HY Spread bajaba por debajo de 3.50%.',
        reading:
          'Liquidez (+1) + MOVE (+1) + HY Spread (+1) = +3 puntos sin veto. Semáforo en VERDE (ALCISTA) con los 3 flags en true.',
        outcome:
          'El S&P 500 encadenó un tramo alcista sostenido con retrocesos muy superficiales; cualquier corrección hacia la media móvil de 20 sesiones fue absorbida rápidamente por dinero institucional.',
      },
      {
        title: 'Ejemplo 2 — Veto del MOVE en plena crisis bancaria (marzo 2023)',
        scenario:
          'Tras la intervención de Silicon Valley Bank, la Fed abrió la ventanilla BTFP inyectando ~300B USD de liquidez en dos semanas, pero el índice MOVE se disparó por encima de 140 puntos.',
        reading:
          'Liquidez Neta (+1), pero MOVE en ALERTA (−1) y superando 110. La regla de veto impidió dar luz verde prematura y mantuvo el semáforo en cautela hasta que el estrés en bonos remitió.',
        outcome:
          'Evitó entrar en plena volatilidad errática de bancos regionales y dio señal limpia semanas después, cuando MOVE bajó de 110 mientras la liquidez permanecía alta.',
      },
    ],
    synergies:
      'Utiliza el Semáforo Global como filtro superior antes de bajar al Terminal o a Wyckoff Studio: una fase de acumulación Wyckoff con Semáforo Verde tiene una probabilidad de éxito muy superior a la misma figura con Semáforo Rojo.',
  },

  net_liquidity_chart: {
    id: 'net_liquidity_chart',
    title: 'Gráfico Dual: Liquidez Neta de la Fed vs. S&P 500',
    shortTitle: 'Liquidez Neta vs. S&P 500',
    categoryLabel: 'Gráfico Director (Doble Eje)',
    ticker: 'NET_LIQ vs ^GSPC',
    source: 'FRED (WALCL, WTREGEN, RRPONTSYD) + Yahoo (^GSPC)',
    hoverSummary:
      'Superpone en doble eje la Liquidez Neta efectiva disponible en el sistema financiero estadounidense (eje izquierdo, verde) frente a la cotización del S&P 500 (eje derecho, ámbar) junto con la media móvil de 20 sesiones.',
    hoverQuickRule:
      'Busca divergencias: cuando la línea verde (Liquidez) cae bajo su SMA 20 mientras el S&P 500 sigue subiendo, el rally suele perder gasolina en 2–6 semanas.',
    signalRules: {
      alcista:
        'Área verde por encima de la línea discontinua azul (SMA 20) y pendiente positiva a 4 semanas.',
      neutral:
        'Liquidez lateralizando en un rango de ±30B USD en 4 semanas o cruzando su SMA 20 sin confirmación.',
      alerta:
        'Liquidez cayendo por debajo de la SMA 20 con drenaje acumulado inferior a −30B USD en 4 semanas.',
    },
    whatIsIt: [
      'Este gráfico de doble eje es la pieza visual central del sistema Cava. Compara día a día la cantidad real de dólares líquidos que circulan por el sistema financiero estadounidense (eje izquierdo, área verde) frente al precio del índice S&P 500 (eje derecho, línea ámbar).',
      'Al alinear mediante forward-fill (ffill) las series semanales de la Reserva Federal (balance WALCL y cuenta del Tesoro WTREGEN) y la serie diaria del Reverse Repo (RRPONTSYD) con cada sesión hábil de Wall Street, el gráfico permite detectar visualmente si las bolsas suben respaldadas por dinero nuevo o si están subiendo «en vacío» mientras se vacía la piscina de liquidez.',
    ],
    howItWorks: [
      'La tira inferior del gráfico descompone en tiempo real los tres engranajes de la fórmula: el Balance de la Fed (WALCL) suma liquidez; la Cuenta General del Tesoro (TGA / WTREGEN) resta liquidez porque es dinero recaudado en impuestos o emisiones de deuda que queda aparcado en la Fed fuera del mercado; y el Reverse Repo (RRP / RRPONTSYD) también resta porque es liquidez que fondos monetarios estacionan en la Fed a un día en lugar de invertirla en activos privados.',
      'La línea azul discontinua representa la Media Móvil Simple de 20 sesiones (SMA 20, aproximadamente un mes bursátil) de la Liquidez Neta. Actúa como referencia dinámica de tendencia: mientras el área verde cotice por encima de esa media, los flujos netos están empujando al mercado; cuando la perfora a la baja con fuerza, el entorno se vuelve frágil.',
      'Los botones de rango temporal (3M, 6M, 1A, 2A, 5A y TODO) permiten alternar entre la micro-estructura de flujos trimestrales (por ejemplo, drenajes por pagos de impuestos en abril o septiembre) y el ciclo plurianual completo de expansión/contracción monetaria.',
    ],
    formulaAndData:
      'Liquidez Neta ($B) = ((WALCL − WTREGEN) / 1000) − RRPONTSYD. WALCL y WTREGEN se publican semanalmente en millones de USD; RRPONTSYD se publica diariamente en miles de millones de USD.',
    howToUseInTrading: [
      'Divergencia bajista de liquidez: si el S&P 500 marca nuevos máximos pero la curva verde de Liquidez Neta marca máximos decrecientes y cruza por debajo de la SMA 20, reduce riesgo o busca estructuras de distribución en Wyckoff Studio.',
      'Divergencia alcista de liquidez: si el S&P 500 corrige por miedo pero la Liquidez Neta gira al alza (por ejemplo, el Tesoro gasta su TGA o baja el RRP), las caídas suelen ser oportunidades de acumulación.',
      'Pasa el ratón por el gráfico para inspeccionar en la barra superior la fecha exacta y saber cuál de los tres componentes (WALCL, TGA o RRP) provocó cada giro brusco.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Drenaje por rellenado del TGA (verano-otoño 2023)',
        scenario:
          'Tras aprobarse la suspensión del techo de deuda en junio de 2023, el Tesoro de EE. UU. reconstruyó su cuenta TGA desde ~40B hasta más de 750B USD emitiendo bonos.',
        reading:
          'Al principio el drenaje del TGA fue compensado por la caída del RRP, manteniendo la curva verde estable. Entre agosto y octubre de 2023 el RRP se frenó temporalmente y la Liquidez Neta rompió bajo la SMA 20.',
        outcome:
          'El S&P 500 corrigió aproximadamente un −10% (de 4.600 a 4.115 puntos) hasta que el gasto del Tesoro y nuevas salidas del RRP volvieron a girar la Liquidez Neta al alza en noviembre.',
      },
      {
        title: 'Ejemplo 2 — Contracción QT sin amortiguador (2022)',
        scenario:
          'Durante 2022 la Fed inició la reducción de balance (QT) mientras el RRP subía por encima de 2.200B USD absorbiendo liquidez del mercado privado.',
        reading:
          'La curva verde cayó de forma persistente desde ~6.600B hasta ~5.500B USD, permaneciendo casi todo el año por debajo de su SMA 20.',
        outcome:
          'El S&P 500 sufrió un mercado bajista cercano al −25%, y todos los rebotes intermedios fracasaron al no estar acompañados por expansión de liquidez.',
      },
    ],
    synergies:
      'Este gráfico es la vista histórica del pilar 1 (Liquidez Neta). Contrasta sus giros con el Índice MOVE y el DXY: cuando la liquidez sube y el dólar cae, la tracción sobre el S&P 500, Oro y Bitcoin suele ser máxima.',
  },

  net_liquidity: {
    id: 'net_liquidity',
    title: 'Liquidez Neta de la Fed',
    shortTitle: 'Liquidez Neta',
    categoryLabel: 'Pilar Crítico #1',
    ticker: 'WALCL − TGA − RRP',
    source: 'FRED API',
    hoverSummary:
      'Indicador director del sistema. Mide en miles de millones de dólares la liquidez neta efectiva que permanece circulando en el sistema financiero tras descontar el dinero inmovilizado en el Tesoro (TGA) y en el Reverse Repo (RRP).',
    hoverQuickRule:
      'ALCISTA si supera su SMA 20 y sube a 4 semanas; ALERTA si cae bajo SMA 20 con drenaje > 30B USD en 4 semanas.',
    signalRules: {
      alcista: 'Liquidez Neta > SMA 20 y variación de 4 semanas (Δ 4S) > 0B USD.',
      neutral: 'Δ 4S entre −30B y +30B USD o cruce reciente sin confirmación tendencial.',
      alerta: 'Liquidez Neta < SMA 20 y Δ 4S < −30B USD (drenaje sostenido del sistema).',
    },
    whatIsIt: [
      'La Liquidez Neta de la Reserva Federal es el indicador director de toda la metodología de seguimiento macro de José Luis Cava. Parte de una premisa empírica sencilla: los mercados financieros modernos dependen tanto de los beneficios empresariales como de la cantidad de dinero disponible para comprar activos y refinanciar deuda.',
      'Mirar únicamente el Balance Total de la Fed (WALCL) resulta engañoso, porque una parte sustancial de ese dinero puede quedar esterilizada fuera de los mercados. Por ello, se restan dos grandes «sumideros» de liquidez: la Cuenta General del Tesoro (TGA, donde el Gobierno acumula recaudación fiscal y emisiones de bonos antes de gastarlos) y la facilidad Overnight Reverse Repo (RRP, donde los fondos monetarios aparcan efectivo en la propia Fed).',
    ],
    howItWorks: [
      'Cuando la Fed compra activos o abre líneas de liquidez, WALCL sube y la Liquidez Neta aumenta. Pero incluso con la Fed reduciendo balance (QT), la Liquidez Neta puede subir si el Tesoro gasta su cuenta TGA o si los fondos sacan dinero del RRP para comprar Letras del Tesoro (T-Bills) y activos privados.',
      'A la inversa, fechas fiscales clave en EE. UU. (como mediados de abril o septiembre) disparan el saldo de la TGA porque empresas y ciudadanos pagan impuestos; ese dinero sale de cuentas bancarias privadas hacia la cuenta del Tesoro en la Fed, drenando Liquidez Neta de forma inmediata.',
      'El sistema evalúa dos horizontes: la variación de 1 semana (Δ 1S, ruido táctico de la publicación del jueves de la Fed) y la variación de 4 semanas (Δ 4S, tendencia mensual real), comparando siempre el nivel actual frente a la media móvil de 20 sesiones (SMA 20).',
    ],
    formulaAndData:
      'Liquidez Neta ($B) = ((WALCL − WTREGEN) / 1000) − RRPONTSYD. Fuentes FRED: WALCL (semanal, millones USD), WTREGEN (semanal, millones USD), RRPONTSYD (diaria, miles de millones USD).',
    howToUseInTrading: [
      'Usa Δ 4S como brújula de tendencia de fondo: variaciones positivas sostenidas superiores a +50B USD suelen generar un suelo sólido en las bolsas.',
      'Desconfía de roturas alcistas si Δ 4S es inferior a −50B USD y el precio cotiza muy alejado de medias: el drenaje suele provocar «barridones» rápidos de stops.',
      'Cuando Δ 1S cambia de signo antes que Δ 4S, vigila si se trata de un vencimiento fiscal puntual o de un cambio de tendencia del TGA/RRP.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Inyección encubierta vía caída del RRP (2023–2024)',
        scenario:
          'Aunque la Fed reducía su balance (WALCL) a un ritmo de −60B a −95B USD al mes, el saldo del RRP cayó desde ~2.200B USD hasta menos de 300B USD.',
        reading:
          'Como −RRP disminuía más rápido que WALCL, la Liquidez Neta subió de ~5.700B a más de 6.200B USD, manteniendo el indicador en ALCISTA durante meses.',
        outcome:
          'Pese a tipos de interés altos (5,25%–5,50%), la renta variable estadounidense y Bitcoin registraron subidas muy fuertes, desconcertando a quienes solo miraban el QT nominal.',
      },
      {
        title: 'Ejemplo 2 — Bache fiscal de abril (pago de impuestos en EE. UU.)',
        scenario:
          'En la segunda quincena de abril, la recaudación del IRS eleva la cuenta TGA en +150B a +250B USD en apenas diez días.',
        reading:
          'La Liquidez Neta cae bruscamente por debajo de su SMA 20 con Δ 4S < −100B USD, pasando temporalmente a ALERTA.',
        outcome:
          'Históricamente coincide con correcciones técnicas o consolidaciones del S&P 500 que remiten en mayo cuando el Tesoro vuelve a gastar ese excedente de caja.',
      },
    ],
    synergies:
      'Aporta +1, 0 o −1 al Semáforo Global. Su señal se potencia enormemente si el Índice MOVE está por debajo de 95 y el dólar (DXY) cede.',
  },

  move: {
    id: 'move',
    title: 'Índice MOVE (Volatilidad de Bonos del Tesoro)',
    shortTitle: 'Índice MOVE',
    categoryLabel: 'Pilar Crítico #2 (Con Poder de Veto)',
    ticker: '^MOVE',
    source: 'Yahoo Finance',
    hoverSummary:
      'Es el «VIX del mercado de bonos». Mide la volatilidad implícita a 30 días de las opciones sobre bonos del Tesoro de EE. UU. Es el termómetro adelantado de estrés sistémico y riesgo de colateral.',
    hoverQuickRule:
      'Calma < 95 (ALCISTA) · Vigilancia 95–110 (NEUTRAL) · Estrés > 110 (ALERTA y veta el Semáforo Global).',
    signalRules: {
      alcista: 'MOVE < 95 puntos: mercado de deuda soberana ordenado y colateral estable.',
      neutral: 'MOVE entre 95 y 110 puntos: vigilancia elevada ante repuntes de volatilidad en tipos.',
      alerta:
        'MOVE > 110 puntos (peligro sistémico > 120). Aviso preventivo adicional si sube más de +10% en 5 sesiones.',
    },
    whatIsIt: [
      'El ICE BofA MOVE Index (Merrill Lynch Option Volatility Estimate) mide la volatilidad implícita de las opciones sobre bonos del Tesoro estadounidense en los tramos de 2, 5, 10 y 30 años. Dicho de forma sencilla, es el equivalente del VIX pero aplicado al mercado de renta fija soberana, que es mucho más grande e influyente que la bolsa.',
      '¿Por qué José Luis Cava le da tanta prioridad al MOVE? Porque los bonos del Tesoro de EE. UU. constituyen el colateral base sobre el que descansa todo el apalancamiento del sistema financiero mundial (bancos, cámaras de compensación, repos y hedge funds). Cuando los precios de los bonos oscilan violentamente, las cámaras de compensación exigen mayores garantías (haircuts), lo que obliga a los fondos a vender activos de riesgo de forma indiscriminada para conseguir efectivo.',
    ],
    howItWorks: [
      'A diferencia del VIX —que suele reaccionar cuando la bolsa ya está cayendo—, el MOVE suele dispararse antes de que el daño se note en el S&P 500. Actúa como un sismógrafo de la fontanería financiera.',
      'Por debajo de 95 puntos, la volatilidad de tipos es manejable y los algoritmos de paridad de riesgo y los market makers aportan liquidez con normalidad. Entre 95 y 110 puntos aparece fricción: cualquier dato de inflación o subasta de deuda débil genera sacudidas. Por encima de 110 puntos (y especialmente por encima de 120–140), el riesgo de «accidente financiero» (como quiebras bancarias o crisis de fondos de pensiones) se multiplica.',
      'Además de los niveles absolutos, el panel monitoriza la velocidad de subida: un salto superior al +10% en solo 5 sesiones activa un aviso preventivo amarillo aunque el índice siga por debajo de 110, porque indica un cambio súbito de régimen.',
    ],
    formulaAndData:
      'Índice ponderado de volatilidad implícita (en puntos básicos anualizados) de opciones a 1 mes sobre Treasuries (2Y, 5Y, 10Y, 30Y). Ticker Yahoo Finance: ^MOVE. Métricas: Δ 5D (%), Δ 20D (%) y SMA 20.',
    howToUseInTrading: [
      'Nunca sobreapalanques una cartera cuando MOVE > 110: incluso las mejores empresas o señales Wyckoff sufren latigazos violentos por desapalancamiento forzado.',
      'Cuando MOVE supera 120–140 y comienza a girar claramente a la baja tras intervención verbal o de liquidez de la Fed, suele señalar suelos importantes de medio plazo en renta variable.',
      'Si el VIX está tranquilo (< 15) pero el MOVE sube más de +10% en 5 sesiones, desconfía de la aparente calma bursátil: el mercado de bonos está avisando antes que el de acciones.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Crisis de los Gilts británicos y techo de tipos (octubre 2022)',
        scenario:
          'En septiembre–octubre de 2022 el MOVE trepó desde 115 hasta superar 156 puntos en medio de subidas agresivas de tipos y liquidaciones de fondos de pensiones.',
        reading:
          'MOVE en ALERTA extrema (> 120), vetando cualquier señal alcista y advirtiendo de estrés grave de colateral.',
        outcome:
          'El S&P 500 perforó mínimos del año en octubre de 2022; solo cuando el Banco de Inglaterra intervino y el MOVE empezó a ceder por debajo de 120 se construyó el suelo definitivo.',
      },
      {
        title: 'Ejemplo 2 — Calma en bonos durante la tendencia de 2024',
        scenario:
          'En mayo–julio de 2024, el MOVE descendió cómodamente a la zona de 85–94 puntos.',
        reading:
          'MOVE en ALCISTA (< 95), permitiendo que el Semáforo Global mantuviera luz verde sin vetos.',
        outcome:
          'Los spreads de liquidez se estrecharon y los índices estadounidenses encadenaron máximos históricos con volatilidad diaria muy contenida.',
      },
    ],
    synergies:
      'Es el pilar con poder de veto del Semáforo Global. Combínalo siempre con el Bono 10Y (^TNX) y el HY Spread: MOVE alto + HY Spread abriéndose es la combinación clásica de pánico financiero.',
  },

  hy_spread: {
    id: 'hy_spread',
    title: 'Diferencial de Crédito High Yield (HY Spread)',
    shortTitle: 'HY Spread',
    categoryLabel: 'Pilar Crítico #3',
    ticker: 'BAMLH0A0HYM2',
    source: 'FRED API',
    hoverSummary:
      'Mide la prima de rentabilidad adicional que exigen los inversores para prestar dinero a empresas estadounidenses de alto riesgo (bonos basura) frente a la deuda segura del Tesoro de EE. UU.',
    hoverQuickRule:
      'ALCISTA < 3.75% bajo SMA 20 · NEUTRAL 3.75%–4.50% · ALERTA > 4.50% o repunte > +40 pb en 10 sesiones.',
    signalRules: {
      alcista: 'HY Spread < 3.75% y cotizando por debajo de su SMA 20 (crédito fluido y apetito por riesgo).',
      neutral: 'HY Spread entre 3.75% y 4.50%, o por debajo de 3.75% pero repuntando sobre su SMA 20.',
      alerta: 'HY Spread > 4.50% o ampliación brusca superior a +40 puntos básicos en 10 sesiones.',
    },
    whatIsIt: [
      'El High Yield Option-Adjusted Spread (ICE BofA US High Yield OAS) mide cuántos puntos porcentuales de interés extra exige el mercado para comprar deuda corporativa especulativa (calificación BB o inferior) respecto a un bono del Tesoro estadounidense del mismo vencimiento.',
      'En el mercado financiero suele decirse que «el crédito siempre ve las grietas antes que la bolsa». Las empresas con mayor endeudamiento y menores márgenes son las primeras en sufrir cuando se encarece la financiación o se frena la economía. Por eso, si los inversores institucionales de renta fija empiezan a exigir primas mucho mayores, es una señal muy fiable de deterioro real en la economía.',
    ],
    howItWorks: [
      'Cuando el ciclo económico es saludable y el dinero fluye con facilidad, los gestores buscan rentabilidad en bonos High Yield y el diferencial se comprime por debajo del 3.75% (375 puntos básicos). Esto confirma que el refinanciamiento empresarial funciona sin atascos.',
      'Por el contrario, cuando el diferencial supera el 4.50% —o salta más de +40 puntos básicos (+0.40%) en apenas 10 sesiones bursátiles— significa que el grifo del crédito corporativo se está cerrando rápidamente. En ese contexto, las recompras de acciones se frenan y aumenta el riesgo de impagos.',
      'El indicador también controla la posición respecto a la media móvil de 20 sesiones: un HY Spread bajo (por ejemplo 3.40%) pero acelerando con fuerza sobre su SMA 20 pasa a estado NEUTRAL/aviso temprano, alertando de que la complacencia puede estar terminando.',
    ],
    formulaAndData:
      'Serie FRED BAMLH0A0HYM2 (frecuencia diaria, en porcentaje; 1% = 100 puntos básicos). Métricas clave: Δ 10D en puntos básicos (pb), SMA 20 y nivel actual.',
    howToUseInTrading: [
      'Confirmación de suelos: los mejores suelos de renta variable ocurren cuando el HY Spread deja de ampliarse y gira a la baja (divergencia positiva del crédito frente a mínimos en bolsa).',
      'Señal de peligro real: si el S&P 500 cae un −4% pero el HY Spread apenas se mueve (+5 pb), suele ser un susto técnico comprable. Si la caída viene acompañada de un salto de +50 pb o +80 pb en el HY Spread, el problema es estructural.',
      'Vigila los tramos de 4.50% y 5.50%: históricamente han separado correcciones ordenadas de episodios severos de aversión al riesgo.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Estrés de crédito en la primera mitad de 2022',
        scenario:
          'A inicios de 2022 el HY Spread cotizaba cerca del 3.10%, pero a medida que la Fed endureció su discurso, el diferencial escaló hasta superar el 5.80% en julio de 2022.',
        reading:
          'Al cruzar el 4.50% (y con ampliaciones de más de +50 pb en 10 sesiones), el indicador se mantuvo firmemente en ALERTA.',
        outcome:
          'Confirmó que no era una caída menor de valoración, sino un endurecimiento generalizado de condiciones financieras que castigó especialmente a small caps y tecnología sin beneficios.',
      },
      {
        title: 'Ejemplo 2 — Susto de agosto 2024 (carry trade del yen)',
        scenario:
          'En los primeros días de agosto de 2024 el VIX se disparó violentamente y el S&P 500 cayó con fuerza en 3 sesiones.',
        reading:
          'El HY Spread repuntó puntualmente unos +65 pb hasta ~3.90%, activando alerta de velocidad (+40 pb en 10D), pero nunca llegó a romper el umbral crítico del 4.50% y retrocedió enseguida bajo 3.30%.',
        outcome:
          'Indicó que el episodio era un desapalancamiento técnico de posiciones y no una crisis de solvencia corporativa, permitiendo una recuperación rápida de la bolsa.',
      },
    ],
    synergies:
      'Completa el trío de pilares del Semáforo Global junto a Liquidez Neta y MOVE. Si los tres están en verde, el crédito, los bonos soberanos y el banco central reman en la misma dirección.',
  },

  yield_curve: {
    id: 'yield_curve',
    title: 'Curva de Tipos (Diferencial 10Y − 2Y)',
    shortTitle: 'Curva 10Y − 2Y',
    categoryLabel: 'Entorno Macro',
    ticker: 'T10Y2Y',
    source: 'FRED API',
    hoverSummary:
      'Diferencia entre la rentabilidad del bono del Tesoro a 10 años y la del bono a 2 años. Refleja las expectativas del mercado sobre crecimiento económico, inflación y política monetaria de la Fed.',
    hoverQuickRule:
      'ALCISTA > 0% con bono 10Y estable · NEUTRAL −0.20% a 0% · ALERTA < −0.20% o desinversión brusca (bear steepening).',
    signalRules: {
      alcista: 'T10Y2Y > 0% con pendiente positiva saludable y sin repunte violento del bono a 10 años.',
      neutral: 'Curva plana entre −0.20% y 0.00%, o pendiente positiva acompañada de tensión moderada en tipos.',
      alerta:
        'Inversión profunda (T10Y2Y < −0.20%) O desinversión brusca (bear steepening) con ^TNX subiendo > +25 pb en 20 sesiones.',
    },
    whatIsIt: [
      'La Curva de Tipos 10Y − 2Y resta la rentabilidad del bono del Tesoro a 2 años (muy sensible a las decisiones inmediatas de tipos de la Reserva Federal) de la rentabilidad del bono a 10 años (que descuenta el crecimiento e inflación a largo plazo).',
      'En condiciones normales, prestar dinero al Estado durante 10 años exige más interés que prestarlo durante 2 años, por lo que el diferencial es positivo (> 0%). Cuando el diferencial se vuelve negativo (curva invertida), significa que la política monetaria está tan restrictiva que el mercado descuenta una futura desaceleración económica que obligará a recortar tipos.',
    ],
    howItWorks: [
      'Uno de los matices más importantes que recalca la metodología Cava —y que muchos manuales básicos pasan por alto— es el peligro de la «desinversión brusca». Históricamente, la recesión o la tensión bursátil no suele golpear el día en que la curva se invierte, sino cuando empieza a desinvertirse de golpe.',
      'Existen dos formas de desinversión: el «bull steepening» (el bono a 2 años cae rápido porque la Fed recorta tipos de emergencia ante una debilidad económica) y el «bear steepening» (la curva se empina porque el bono a 10 años se dispara al alza por miedo a déficit fiscal descontrolado o repunte inflacionista).',
      'Por eso este indicador no se evalúa aislado: si la curva se empina mientras el bono a 10 años (^TNX) sube más de +25 puntos básicos en 20 sesiones, el motor activa automáticamente una ALERTA por bear steepening, que suele castigar los múltiplos de la renta variable.',
    ],
    formulaAndData:
      'Serie FRED T10Y2Y = Rendimiento 10Y − Rendimiento 2Y (en puntos porcentuales). Cruzada con Δ 20D del Bono 10Y (^TNX / DGS10) para detectar bear steepening.',
    howToUseInTrading: [
      'Curva positiva (+0.15% a +1.00%) con 10Y estable: escenario ideal para banca, cíclicos y bolsas en tendencia.',
      'Curva profundamente invertida (< −0.20%): advierte de contracción de márgenes bancarios y condiciones monetarias tensas; favorece calidad (quality/large cap) frente a empresas muy endeudadas.',
      'Desinversión violenta con 10Y subiendo rápido (bear steepening): extrema precaución en acciones de crecimiento de larga duración (tecnología/growth) y bonos largos.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Bear steepening de otoño 2023',
        scenario:
          'Entre julio y octubre de 2023 la curva 10Y-2Y pasó de −1.05% a −0.15% en pocos meses, pero no porque la economía mejorara, sino porque el bono a 10 años saltó del 3.80% al 5.00%.',
        reading:
          'Aunque la curva se acercaba a 0%, el repunte del 10Y superó con creces +25 pb en 20 sesiones, activando ALERTA por bear steepening.',
        outcome:
          'Las bolsas sufrieron un ajuste brusco de múltiplos y los bonos largos cayeron con fuerza hasta que el Tesoro moderó las emisiones largas en noviembre.',
      },
      {
        title: 'Ejemplo 2 — Normalización constructiva de 2024',
        scenario:
          'En septiembre de 2024 la curva volvió a territorio positivo (+0.10% a +0.25%) de forma gradual tras el inicio de recortes ordenados de tipos con el bono 10Y contenido.',
        reading:
          'T10Y2Y > 0% con pendiente suave y sin shock en ^TNX → señal ALCISTA.',
        outcome:
          'Respaldó la rotación hacia sectores cíclicos, industriales y financieros sin provocar pánico en tecnología.',
      },
    ],
    synergies:
      'Léela siempre en pareja con la tarjeta del Bono 10Y (^TNX) y el Índice MOVE para saber si el movimiento de la curva es ordenado o destructivo.',
  },

  tnx: {
    id: 'tnx',
    title: 'Bono del Tesoro EE. UU. a 10 Años',
    shortTitle: 'Bono 10Y (^TNX)',
    categoryLabel: 'Entorno Macro',
    ticker: '^TNX',
    source: 'Yahoo Finance (fallback FRED DGS10)',
    hoverSummary:
      'Tipo de interés de referencia mundial libre de riesgo. Sirve de tasa de descuento para valorar acciones, hipotecas y deuda corporativa global.',
    hoverQuickRule:
      'Movimientos rápidos > +25 pb en 20 sesiones presionan a la baja las valoraciones bursátiles y activan alerta.',
    signalRules: {
      alcista: 'Rentabilidad bajando suavemente o estable sin presionar valoraciones (Δ 20D negativo moderado).',
      neutral: 'Cotización en rango estable (variación a 20 sesiones acotada entre −15 pb y +25 pb).',
      alerta: 'Repunte violento superior a +25 puntos básicos en 20 sesiones o nivel de tensión prolongada.',
    },
    whatIsIt: [
      'La rentabilidad del Bono del Tesoro de Estados Unidos a 10 años (Treasury 10Y Yield) es probablemente el precio más importante de todas las finanzas globales. Actúa como el tipo libre de riesgo de referencia con el que se descuentan los flujos de caja futuros de empresas, proyectos inmobiliarios y deuda soberana de todo el planeta.',
      'Más que un nivel numérico fijo en sí mismo, a los mercados financieros les importa la velocidad y el motivo por el que sube o baja. Un bono al 4.20% estable permite a las empresas planificar; un salto del 4.00% al 4.65% en tres semanas rompe modelos de valoración y dispara las hipotecas.',
    ],
    howItWorks: [
      'Recuerda la relación inversa fundamental de la renta fija: cuando la rentabilidad (^TNX) sube, el precio del bono cae. Si el bono a 10 años sube más de +25 puntos básicos (+0.25%) en 20 sesiones, el coste de financiación se encarece de golpe y los inversores exigen múltiplos (PER) más bajos a la bolsa.',
      'Además, un repunte desordenado del 10Y suele empujar al alza al Índice Dólar (DXY) y al Índice MOVE, apretando las condiciones financieras mundiales por tres frentes a la vez.',
      'Nuestro motor aplica protección automática de escala sobre Yahoo Finance (que publica ^TNX multiplicado por 10, p. ej. 42.5 para 4.25%) y cuenta con respaldo automático sobre la serie oficial DGS10 de FRED si Yahoo falla.',
    ],
    formulaAndData:
      'Yield anualizado del Treasury a 10 años en %. Ticker Yahoo: ^TNX (dividido por 10 si viene escalado) con fallback automático a FRED DGS10. Métricas: Δ 5D (pb), Δ 20D (pb) y SMA 20.',
    howToUseInTrading: [
      'Si el 10Y sube rápidamente (> +25 pb en 20D), evita perseguir rupturas en sectores muy sensibles a tipos (tecnología de alto múltiplo, REITs, utilities y renovables).',
      'Si el 10Y corrige con suavidad mientras la Liquidez Neta sube, suele desatar fuertes rallies en Nasdaq, Oro y renta fija de calidad.',
      'Ojo con caídas verticales del 10Y (−50 pb en pocos días): suelen indicar pánico recesivo («huida hacia la calidad»); confírmalo siempre mirando el HY Spread y el VIX.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Techo del 5.00% en octubre de 2023',
        scenario:
          'El bono 10Y escaló desde el 4.10% a finales de agosto hasta tocar el 5.00% el 19 de octubre de 2023 (+90 pb en menos de dos meses).',
        reading:
          'Δ 20D superó holgadamente los +25 pb, encendiendo la ALERTA tanto en ^TNX como por bear steepening en la curva 10Y-2Y.',
        outcome:
          'El S&P 500 y el Nasdaq corrigieron de forma continuada hasta el mismo día en que el 10Y rechazó el 5.00% y giró a la baja hacia el 3.85%.',
      },
      {
        title: 'Ejemplo 2 — Consolidación tranquila entre 4.10% y 4.35%',
        scenario:
          'Durante fases de lateralidad en las que Δ 20D oscila entre −10 pb y +10 pb, el bono deja de ser una fuente de estrés.',
        reading:
          'Señal NEUTRAL / ALCISTA con MOVE contenido: los beneficios empresariales y la liquidez toman el relevo.',
        outcome:
          'Las bolsas absorben sin problema tipos por encima del 4% siempre que no aceleren violentamente al alza.',
      },
    ],
    synergies:
      'Relación directa con Curva 10Y-2Y (detecta bear steepening), MOVE (mide la violencia de sus cambios) y Oro/DXY (un 10Y disparado suele fortalecer el DXY a corto plazo).',
  },

  m2_yoy: {
    id: 'm2_yoy',
    title: 'Masa Monetaria M2 EE. UU. (Variación Interanual YoY)',
    shortTitle: 'Masa Monetaria M2',
    categoryLabel: 'Entorno Macro',
    ticker: 'WM2NS',
    source: 'FRED API',
    hoverSummary:
      'Mide la variación interanual (52 semanas) de la oferta monetaria amplia en Estados Unidos (efectivo, depósitos a la vista, cuentas de ahorro y fondos monetarios minoristas).',
    hoverQuickRule:
      'ALCISTA > +2.0% y acelerando · NEUTRAL 0.0% a +2.0% · ALERTA < 0.0% (contracción monetaria interanual).',
    signalRules: {
      alcista: 'M2 YoY > +2.0% y tendencia ascendente respecto a hace 4 semanas.',
      neutral: 'M2 YoY entre 0.0% y +2.0%, o superior a +2.0% pero desacelerando frente a hace 4 semanas.',
      alerta: 'M2 YoY < 0.0%: contracción interanual de la masa monetaria (entorno históricamente deflacionista/restrictivo).',
    },
    whatIsIt: [
      'La Masa Monetaria M2 representa la cantidad total de dinero disponible en la economía estadounidense en sentido amplio: billetes y monedas en circulación, depósitos bancarios a la vista, cuentas de ahorro, depósitos a plazo pequeños y participaciones en fondos monetarios minoristas.',
      'Mientras la Liquidez Neta de la Fed mide la liquidez «de alta potencia» que impacta a los mercados en semanas, el crecimiento interanual de la M2 (M2 YoY) actúa como un ciclo monetario de fondo que influye en la inflación, el crecimiento nominal y los activos reales (acciones, oro, inmuebles y Bitcoin) con un horizonte de meses y trimestres.',
    ],
    howItWorks: [
      'Como la serie oficial WM2NS de FRED se publica con frecuencia semanal, el motor la normaliza sobre calendario semanal de lunes (W-MON) y calcula la tasa exacta a 52 semanas: ((M2_t / M2_{t-52}) − 1) × 100. Además compara el dato actual con el de hace 4 semanas para medir la segunda derivada (si el crecimiento del dinero se acelera o se frena).',
      'Una M2 YoY negativa (< 0%) es un fenómeno históricamente muy raro en EE. UU. (antes de 2022–2023 apenas se había visto desde la Gran Depresión) y señaliza que el sistema bancario y la Fed están destruyendo dinero neto.',
      'Cuando M2 YoY vuelve a cruzar por encima del +2.0% y acelera respecto al mes anterior, confirma que la expansión monetaria estructural ha regresado, aportando combustible de medio plazo tanto a activos financieros como a activos escasos (Oro y Bitcoin).',
    ],
    formulaAndData:
      'M2 YoY (%) = ((WM2NS_t / WM2NS_{t−52 semanas}) − 1) × 100. Fuente: FRED WM2NS (semanal, miles de millones USD). Métricas: Nivel M2 ($B), Δ YoY 4S (pp) y M2 YoY (%).',
    howToUseInTrading: [
      'No uses M2 para hacer trading intradía; úsalo como mapa de fondo para saber si el viento estructural de la moneda fiduciaria sopla a favor de activos reales o de la liquidez.',
      'La salida de M2 YoY desde terreno negativo hacia terreno positivo (> 0% y > 2%) suele coincidir con el inicio de fases expansivas plurianuales en Oro y Bitcoin.',
      'Si M2 YoY supera el +6%–8% sostenido, presta atención al riesgo de repunte de inflación 12 meses después y a la reacción del Bono 10Y.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Explosión monetaria post-COVID (2020–2021)',
        scenario:
          'Entre marzo de 2020 y febrero de 2021 la masa monetaria M2 de EE. UU. creció a un ritmo interanual superior al +26% por estímulos fiscales y QE ilimitado.',
        reading:
          'M2 YoY muy por encima del +2% y acelerando con fuerza → ALCISTA estructural.',
        outcome:
          'Impulsó un rally histórico en S&P 500, Nasdaq, Bitcoin y materias primas, seguido con un retardo de 12–18 meses por el repunte inflacionario de 2021–2022.',
      },
      {
        title: 'Ejemplo 2 — Contracción histórica de M2 (2022–2023) y giro en 2024',
        scenario:
          'Desde finales de 2022 hasta principios de 2024, M2 YoY permaneció en terreno negativo (llegando cerca de −4.5% interanual), para volver a cruzar a positivo en la primavera de 2024 y superar +2% posteriormente.',
        reading:
          'Pasó de ALERTA (< 0%) a NEUTRAL (0%–2%) y finalmente a ALCISTA (> 2% acelerando).',
        outcome:
          'La desaceleración de la inflación y el posterior regreso de M2 a expansión coincidieron con nuevos máximos históricos en Oro y renta variable estadounidense.',
      },
    ],
    synergies:
      'Complementa a la Liquidez Neta (que captura el corto/medio plazo) con la tendencia monetaria estructural, y tiene una correlación histórica notable con Oro (GC=F) y Bitcoin (BTC-USD).',
  },

  sp500: {
    id: 'sp500',
    title: 'S&P 500 (Índice Director de Renta Variable)',
    shortTitle: 'S&P 500',
    categoryLabel: 'Activo de Referencia',
    ticker: '^GSPC',
    source: 'Yahoo Finance',
    hoverSummary:
      'Índice de referencia de las 500 mayores empresas cotizadas de EE. UU. Sirve como calendario base del sistema y como contraste directo para validar si el precio acompaña a la Liquidez Neta.',
    hoverQuickRule:
      'ALCISTA sobre SMA 50 con retorno 20D positivo · NEUTRAL en consolidación · ALERTA bajo SMA 50 con momentum negativo.',
    signalRules: {
      alcista: 'Precio por encima de su SMA 50 y variación positiva en 20 sesiones.',
      neutral: 'Precio en transición o consolidación alrededor de su SMA 50.',
      alerta: 'Precio por debajo de su SMA 50 y momentum negativo a 20 sesiones.',
    },
    whatIsIt: [
      'El Standard & Poor’s 500 (^GSPC) agrupa a las 500 mayores compañías cotizadas de Estados Unidos ponderadas por capitalización bursátil. Es el barómetro universal de la renta variable global y, dentro de este módulo, actúa además como el calendario maestro sobre el que se alinean todas las series de FRED y Yahoo Finance.',
      'Su papel en Indicadores Cava no es solo informativo: sirve de prueba de realidad. Un sistema macro puede mostrar liquidez expansiva, pero es el precio del S&P 500 quien confirma si el dinero institucional está realmente entrando en riesgo o si está esperando.',
    ],
    howItWorks: [
      'La tarjeta evalúa la tendencia táctica del S&P 500 comparando el cierre actual frente a su Media Móvil Simple de 50 sesiones (SMA 50, referencia institucional de medio plazo) y midiendo la rentabilidad acumulada de las últimas 20 sesiones (Δ 20D, ~1 mes) y 5 sesiones (Δ 5D).',
      'Cuando el S&P 500 cotiza por encima de su SMA 50 con Δ 20D positivo, la estructura de precios confirma tendencia alcista. Si pierde la SMA 50 con momentum negativo, activa señal de ALERTA técnica que exige cautela aunque la liquidez aún no haya girado del todo.',
      'Además, desde esta tarjeta puedes pulsar «Analizar ↗» para abrir el S&P 500 directamente en el Terminal y en Wyckoff Studio y examinar volumen, soportes y estructura de velas.',
    ],
    formulaAndData:
      'Precio de cierre diario de ^GSPC (Yahoo Finance). Métricas: Δ 5D (%), Δ 20D (%) y distancia porcentual frente a SMA 50.',
    howToUseInTrading: [
      'Confirmación precio + liquidez: las tendencias más limpias se producen cuando S&P 500 está en ALCISTA (> SMA 50) y el Semáforo Global está en VERDE.',
      'Si el S&P 500 cae bajo SMA 50 (ALERTA) pero el Semáforo Global sigue en VERDE y el HY Spread no se abre, vigila posibles Springs / reacumulaciones Wyckoff cerca de soportes.',
      'Si tanto el S&P 500 como el Semáforo Global están en ALERTA, evita comprar caídas de forma prematura («coger cuchillos cayendo»).',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Recuperación de la SMA 50 con liquidez a favor (noviembre 2023)',
        scenario:
          'Tras corregir en octubre de 2023 por debajo de su SMA 50, el S&P 500 recuperó la media de 50 sesiones a inicios de noviembre justo cuando la Liquidez Neta y el MOVE pasaron a terreno favorable.',
        reading:
          'Cruce de S&P 500 sobre SMA 50 con Δ 20D positivo + Semáforo Global mejorando a ALCISTA.',
        outcome:
          'Dio paso a un rally de más del +20% en cinco meses sin perder prácticamente la SMA 50 hasta abril del año siguiente.',
      },
      {
        title: 'Ejemplo 2 — Pérdida de SMA 50 con drenaje de liquidez (abril 2022)',
        scenario:
          'El S&P 500 intentó un rebote en marzo de 2022 pero volvió a perder la SMA 50 en abril mientras la Liquidez Neta caía y el HY Spread se ampliaba.',
        reading:
          'Precio < SMA 50 (ALERTA) alineado con Semáforo Global en ROJO.',
        outcome:
          'Anticipó un nuevo tramo bajista de casi −20% hasta los mínimos de junio–octubre de 2022.',
      },
    ],
    synergies:
      'Se representa superpuesto en el Gráfico Dual con la Liquidez Neta y dialoga directamente con el VIX (volatilidad del propio S&P 500).',
  },

  dxy: {
    id: 'dxy',
    title: 'Índice Dólar (DXY)',
    shortTitle: 'Índice Dólar (DXY)',
    categoryLabel: 'Activo de Referencia',
    ticker: 'DX-Y.NYB',
    source: 'Yahoo Finance',
    hoverSummary:
      'Mide la fortaleza del dólar estadounidense frente a una cesta de seis divisas principales (euro, yen, libra, dólar canadiense, corona sueca y franco suizo). Actúa como válvula de liquidez global.',
    hoverQuickRule:
      'Para activos de riesgo: DXY < 103 o bajando es ALCISTA (relaja condiciones) · DXY > 106 acelerando es ALERTA.',
    signalRules: {
      alcista: 'DXY < 103 o en clara tendencia bajista (alivia la liquidez global en dólares).',
      neutral: 'DXY entre 103 y 106 en rango lateral sin ruptura violenta.',
      alerta: 'DXY > 106 (especialmente con ruptura alcista rápida): endurecimiento financiero global.',
    },
    whatIsIt: [
      'El US Dollar Index (DXY) refleja el valor relativo del dólar estadounidense frente a las principales divisas desarrolladas, con el Euro pesando más de la mitad del índice (~57,6%), seguido del Yen japonés (~13,6%) y la Libra esterlina (~11,9%).',
      'En el enfoque macro de liquidez global, el dólar no es una divisa más: es la moneda en la que está denominada la mayor parte de la deuda internacional y del comercio mundial. Cuando el DXY se dispara, el coste de pagar deuda en dólares fuera de EE. UU. sube de golpe, actuando como una «aspiradora» que estrecha la liquidez global.',
    ],
    howItWorks: [
      'Por eso la lectura de color en esta tarjeta está orientada a su impacto sobre los activos de riesgo (bolsas, emergentes, Oro y Bitcoin): un dólar más débil (< 103 o cayendo frente a su SMA 20/50) relaja las condiciones financieras y ayuda a subir a los activos de riesgo (ALCISTA).',
      'En cambio, cuando el DXY supera el nivel de 106 con impulso alcista sostenido, genera un efecto bola de nieve: presiona los beneficios internacionales de las multinacionales del S&P 500, castiga a las materias primas (que cotizan en dólares) y drena apetito por activos emergentes y cripto (ALERTA).',
      'Puedes pulsar «Analizar ↗» para revisar los niveles técnicos clave del dólar directamente en el Terminal.',
    ],
    formulaAndData:
      'Media geométrica ponderada del USD frente a EUR, JPY, GBP, CAD, SEK y CHF. Ticker Yahoo: DX-Y.NYB. Métricas: Δ 5D (%), Δ 20D (%) y SMA 50 (colores invertidos: subida de DXY en rojo, caída en verde).',
    howToUseInTrading: [
      'DXY rompiendo a la baja bajo 103: fuerte viento de cola para Oro, Bitcoin, bolsas emergentes y grandes tecnológicas exportadoras.',
      'DXY rompiendo al alza sobre 106: aumenta la prudencia en activos de riesgo y revisa si la subida viene acompañada de repunte en el Bono 10Y (^TNX).',
      'Vigila las falsas rupturas del DXY en resistencias de 106–107: cuando el dólar se gira a la baja desde esa zona, suelen producirse potentes rallies sincronizados en bolsas y metales preciosos.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — «Bola de demolición» del DXY en 2022',
        scenario:
          'Entre marzo y septiembre de 2022 el DXY pasó de 98 a superar los 114 puntos impulsado por las subidas agresivas de tipos de la Fed.',
        reading:
          'DXY firmemente por encima de 106 en ALERTA durante todo el tramo central de 2022.',
        outcome:
          'Prácticamente todos los activos de riesgo (S&P 500, Europa, emergentes, Oro y Bitcoin) sufrieron caídas simultáneas hasta que el DXY hizo techo en octubre de 2022.',
      },
      {
        title: 'Ejemplo 2 — Giro bajista del DXY desde 107 (noviembre 2023)',
        scenario:
          'Tras rondar 107 puntos en octubre de 2023, el DXY cayó rápidamente hacia la zona de 101–102 puntos en diciembre.',
        reading:
          'Pasó de ALERTA (> 106) a ALCISTA (< 103), relajando las condiciones financieras globales.',
        outcome:
          'Desató una subida sincronizada de S&P 500, Oro (rompiendo los 2.070 USD) y Bitcoin.',
      },
    ],
    synergies:
      'Relación estrecha con Bono 10Y (^TNX) y fuerte correlación inversa habitual con Oro (GC=F) y Bitcoin (BTC-USD).',
  },

  vix: {
    id: 'vix',
    title: 'Índice VIX (Volatilidad Implícita del S&P 500)',
    shortTitle: 'Índice VIX',
    categoryLabel: 'Activo de Referencia',
    ticker: '^VIX',
    source: 'Yahoo Finance',
    hoverSummary:
      'Conocido como el «índice del miedo». Mide la volatilidad anualizada esperada a 30 días en las opciones del S&P 500. Indica si el mercado está en calma tendencial o en modo pánico/cobertura.',
    hoverQuickRule:
      'ALCISTA < 16 (calma) · NEUTRAL 16–22 (nerviosismo moderado) · ALERTA > 22 (miedo / alta volatilidad).',
    signalRules: {
      alcista: 'VIX < 16 puntos: régimen de baja volatilidad favorable a tendencias alcistas ordenadas.',
      neutral: 'VIX entre 16 y 22 puntos: volatilidad moderada y barridos frecuentes intradía.',
      alerta: 'VIX > 22 puntos: régimen de miedo, fuerte demanda de opciones put y movimientos diarios amplios.',
    },
    whatIsIt: [
      'El CBOE Volatility Index (^VIX) calcula la volatilidad implícita esperada a 30 días a partir de una amplia cartera de opciones call y put sobre el S&P 500. A diferencia de la volatilidad histórica, el VIX refleja cuánto están dispuestos a pagar hoy los inversores institucionales para proteger sus carteras contra caídas inmediatas.',
      'Como regla práctica rápida, dividir el nivel del VIX entre 16 (aproximadamente √252 sesiones) indica el movimiento diario típico esperado por el mercado: un VIX en 16 implica variaciones diarias normales de ~1%, mientras que un VIX en 32 implica sacudidas diarias de ~2%.',
    ],
    howItWorks: [
      'En mercados alcistas sanos, el VIX suele permanecer por debajo de 16 puntos. No significa necesariamente complacencia inmediata; de hecho, las tendencias alcistas más rentables ocurren con un VIX persistentemente bajo (12–15) porque los fondos sistemáticos de control de volatilidad incrementan exposición automáticamente.',
      'Cuando el VIX cruza por encima de 22 puntos (ALERTA), los algoritmos de control de volatilidad reducen riesgo y las oscilaciones intradía se amplían, haciendo mucho más difícil mantener stops estrechos.',
      'A diferencia de un indicador tendencial clásico, el VIX revierte a la media: picos extremos (35–50+) suelen marcar episodios de capitulación que, una vez comienzan a desinflarse, preparan suelos relevantes.',
    ],
    formulaAndData:
      'Volatilidad implícita anualizada (%) de opciones del S&P 500 a 30 días (CBOE). Ticker Yahoo: ^VIX. Métricas: Δ 5D (%), Δ 20D (%) y SMA 20 (colores invertidos: subida del VIX en rojo).',
    howToUseInTrading: [
      'Con VIX < 16: trabaja con stops normales y deja correr tendencias respaldadas por Liquidez Neta.',
      'Con VIX > 22: reduce tamaño de posición (position sizing) proporcionalmente a la volatilidad para mantener constante el riesgo en euros/dólares por operación.',
      'Compara siempre VIX con MOVE: un VIX bajo mientras el MOVE ya sube advierte de riesgo oculto; un VIX disparado con MOVE y HY Spread tranquilos suele ser un pánico pasajero.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Régimen de baja volatilidad (primera mitad de 2024)',
        scenario:
          'Durante gran parte de enero a julio de 2024, el VIX cotizó entre 12 y 15 puntos.',
        reading:
          'VIX < 16 (ALCISTA), reflejando estabilidad en la estructura de opciones y compras sistemáticas de fondos vol-control.',
        outcome:
          'El S&P 500 subió de manera constante con caídas diarias raramente superiores al −1%.',
      },
      {
        title: 'Ejemplo 2 — Pico de capitulación de agosto de 2024',
        scenario:
          'El 5 de agosto de 2024 el VIX saltó desde 16 hasta superar intradía los 60 puntos (cerrando sobre 38) por el cierre masivo de operaciones en yenes.',
        reading:
          'VIX muy por encima de 22 (ALERTA extrema), pero el colapso posterior bajo 22 en apenas dos semanas señaló el fin de la liquidación forzada.',
        outcome:
          'Quien redujo apalancamiento durante el pico evitó ser barrido por la volatilidad y pudo reincorporarse cuando el VIX volvió a estabilizarse bajo 18.',
      },
    ],
    synergies:
      'Es la pareja bursátil del Índice MOVE (bonos). Junto al S&P 500 permite distinguir entre correcciones técnicas controladas y pánicos de liquidez.',
  },

  gold: {
    id: 'gold',
    title: 'Oro (Futuros COMEX — Termómetro Monetario)',
    shortTitle: 'Oro (GC=F)',
    categoryLabel: 'Activo de Referencia',
    ticker: 'GC=F',
    source: 'Yahoo Finance',
    hoverSummary:
      'Activo refugio milenario y termómetro de pérdida de poder adquisitivo de las divisas fiduciarias. Recoge tanto la expansión fiscal/monetaria como la demanda de reservas de bancos centrales.',
    hoverQuickRule:
      'ALCISTA sobre SMA 50 con tendencia positiva · Valida el ciclo de liquidez global y cobertura frente a deuda soberana.',
    signalRules: {
      alcista: 'Precio del Oro por encima de su SMA 50 y momentum positivo a 20 sesiones.',
      neutral: 'Fase de consolidación lateral alrededor de su SMA 50.',
      alerta: 'Precio por debajo de su SMA 50 con momentum negativo a 20 sesiones.',
    },
    whatIsIt: [
      'Los futuros del Oro (GC=F) representan el precio internacional de la onza troy en dólares. Dentro del cuadro de mando de José Luis Cava, el Oro cumple una doble función: es un activo de inversión/cobertura por derecho propio y, al mismo tiempo, un termómetro de desconfianza hacia el exceso de deuda pública y la degradación monetaria.',
      'A diferencia de las divisas fiduciarias, la oferta física de oro crece muy lentamente (~1,5%–2% anual) y no puede imprimirse por decreto. Cuando los bancos centrales del mundo diversifican reservas fuera del dólar o cuando los déficits fiscales obligan a anticipar más liquidez futura, el oro suele anticiparlo antes que muchos indicadores oficiales.',
    ],
    howItWorks: [
      'Tradicionalmente el oro se movía casi en espejo inverso a los tipos reales y al DXY. Sin embargo, en regímenes de dominancia fiscal (déficits públicos elevados), el oro puede subir incluso con tipos nominales altos si el mercado percibe que la deuda solo podrá sostenerse mediante liquidez futura o represión financiera.',
      'La tarjeta mide la fuerza tendencial del oro frente a su SMA 50 y sus variaciones a 5 y 20 sesiones. Cuando el oro cotiza en ALCISTA mientras la Liquidez Neta y la M2 se expanden, confirma una tendencia estructural de cobertura monetaria.',
      'Con el botón «Analizar ↗» puedes pasar directamente al Terminal o Wyckoff Studio para localizar zonas de reacumulación o tomas de beneficios.',
    ],
    formulaAndData:
      'Futuro continuo del Oro en USD por onza troy (Yahoo Finance: GC=F). Métricas: Δ 5D (%), Δ 20D (%) y distancia porcentual respecto a la SMA 50.',
    howToUseInTrading: [
      'En entornos de Semáforo AMBAR o ROJO por estrés fiscal o geopolítico, un Oro fuerte (> SMA 50) actúa como amortiguador defensivo en cartera.',
      'En Semáforo VERDE con DXY débil y M2 acelerando, el Oro suele ofrecer tendencias sostenidas muy limpias para estrategias de seguimiento de tendencia.',
      'Cuidado en pánicos agudos de liquidez (estilo marzo 2020): en los primeros días de un crash extremo el oro también puede venderse para cubrir márgenes, pero suele ser de los primeros activos en girar al alza en cuanto entra liquidez.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Ruptura estructural por encima de 2.075 USD (2024)',
        scenario:
          'Tras más de tres años consolidando bajo la resistencia de 2.075 USD, el oro rompió al alza en marzo de 2024 coincidiendo con compras récord de bancos centrales y el giro al alza de la M2.',
        reading:
          'GC=F firmemente por encima de su SMA 50 con Δ 20D positivo en ALCISTA durante casi todo el año.',
        outcome:
          'Encadenó una subida histórica por encima de 2.700 USD y más allá, demostrando su papel como termómetro de liquidez y déficit fiscal.',
      },
      {
        title: 'Ejemplo 2 — Presión durante el rally vertical del DXY (2022)',
        scenario:
          'Entre abril y septiembre de 2022, con DXY rumbo a 114 y tipos reales disparados, el oro perdió su SMA 50 cayendo desde ~2.000 hasta ~1.620 USD.',
        reading:
          'GC=F en ALERTA (< SMA 50) mientras Liquidez Neta y DXY marcaban endurecimiento severo.',
        outcome:
          'En cuanto el DXY giró a la baja en noviembre de 2022, el oro recuperó la SMA 50 y comenzó el gran ciclo alcista posterior.',
      },
    ],
    synergies:
      'Compáralo con M2 YoY, Índice Dólar (DXY) y Bitcoin: cuando Oro y Bitcoin suben juntos en ALCISTA, el mercado está descontando expansión global de liquidez.',
  },

  btc: {
    id: 'btc',
    title: 'Bitcoin (BTC-USD — Termómetro de Alta Beta de Liquidez)',
    shortTitle: 'Bitcoin (BTC)',
    categoryLabel: 'Activo de Referencia',
    ticker: 'BTC-USD',
    source: 'Yahoo Finance',
    hoverSummary:
      'El activo más sensible del mundo a los ciclos de liquidez global. Al cotizar 24/7 sin beneficios empresariales tradicionales, reacciona con gran elasticidad a las inyecciones y drenajes de dólares.',
    hoverQuickRule:
      'ALCISTA sobre SMA 50 con momentum positivo · Alta beta: suele amplificar y a veces adelantar los giros de la Liquidez Neta.',
    signalRules: {
      alcista: 'BTC-USD por encima de su SMA 50 y variación positiva en 20 sesiones.',
      neutral: 'Consolidación lateral en torno a la SMA 50 sin ruptura direccional clara.',
      alerta: 'BTC-USD por debajo de su SMA 50 con momentum negativo en 20 sesiones.',
    },
    whatIsIt: [
      'Bitcoin (BTC-USD) es el activo de referencia del ecosistema digital y uno de los termómetros favoritos de José Luis Cava para testar la liquidez global. Al tener una emisión estrictamente limitada y no depender de márgenes industriales ni de cadenas de suministro físicas, su precio responde con una sensibilidad extraordinaria a la cantidad de liquidez excedente en el sistema financiero.',
      'Por su elevada volatilidad (alta beta), Bitcoin funciona a menudo como un amplificador —y en ocasiones como un indicador adelantado— del apetito por riesgo: cuando sobra liquidez busca activos de alto potencial; cuando falta liquidez y suben los márgenes, es de los primeros activos que se venden para obtener efectivo.',
    ],
    howItWorks: [
      'Como Bitcoin cotiza los 365 días del año, el motor lo alinea al calendario hábil del S&P 500 para mantener coherencia en el panel, evaluando su posición frente a la SMA 50 y su rentabilidad en 5 y 20 sesiones.',
      'Las señales más fiables en Bitcoin rara vez se producen en contra de la Liquidez Neta y la M2: cuando ambos indicadores monetarios expanden y el DXY cede, Bitcoin suele protagonizar tramos impulsivos muy fuertes.',
      'Desde la tarjeta puedes pulsar «Analizar ↗» para abrir BTC-USD al instante en el Terminal y en Wyckoff Studio (donde los rangos de acumulación y distribución institucional en Bitcoin son especialmente nítidos).',
    ],
    formulaAndData:
      'Precio spot de referencia BTC-USD (Yahoo Finance). Métricas: Δ 5D (%), Δ 20D (%) y distancia porcentual respecto a la SMA 50.',
    howToUseInTrading: [
      'Úsalo como termómetro de riesgo extremo: si BTC rompe violentamente bajo su SMA 50 con MOVE subiendo, revisa el riesgo de tu cartera de renta variable tecnológica.',
      'Para operar el propio Bitcoin, busca confluencia de 3 factores: Semáforo Global en VERDE (o saliendo de cautela con Liquidez Neta al alza), DXY contenido y estructura Wyckoff alcista en el gráfico.',
      'Respeta su volatilidad: ajusta el tamaño de posición para que una oscilación normal del 5%–10% no comprometa tu gestión del riesgo.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Reacción explosiva a la liquidez del BTFP (marzo 2023)',
        scenario:
          'Cuando la Fed inyectó ~300B USD de liquidez de emergencia en marzo de 2023 tras la crisis de bancos regionales, Bitcoin pasó en cuestión de dos semanas de ~19.800 USD a más de 28.000 USD (+40%).',
        reading:
          'BTC-USD recuperó rápidamente su SMA 50 pasando a ALCISTA en paralelo al salto vertical de la Liquidez Neta.',
        outcome:
          'Demostró su altísima sensibilidad a las expansiones del balance de la Fed, adelantando el buen tono posterior del Nasdaq.',
      },
      {
        title: 'Ejemplo 2 — Mercado bajista de liquidez (2022)',
        scenario:
          'Con la Liquidez Neta drenando durante 2022, M2 cayendo hacia terreno negativo y el DXY disparado sobre 110, Bitcoin permaneció casi todo el año por debajo de su SMA 50.',
        reading:
          'BTC-USD en ALERTA persistente coincidiendo con Semáforo Global en ROJO.',
        outcome:
          'Cayó desde ~47.000 USD hasta ~16.000 USD y no inició una tendencia alcista duradera hasta que el ciclo de liquidez dejó de contraerse en enero de 2023.',
      },
    ],
    synergies:
      'Altísima afinidad con Liquidez Neta, Masa Monetaria M2 (con retardo de semanas) e inversa con el Índice Dólar (DXY).',
  },
};

export const MACRO_CAVA_GUIDE_ORDER: string[] = [
  'regime_banner',
  'net_liquidity_chart',
  'net_liquidity',
  'move',
  'hy_spread',
  'yield_curve',
  'tnx',
  'm2_yoy',
  'sp500',
  'dxy',
  'vix',
  'gold',
  'btc',
];

export function getMacroGuideById(id: string): MacroIndicatorGuide | undefined {
  return MACRO_CAVA_GUIDES[id];
}

export function buildMacroCavaMarkdownDocument(): string {
  const lines: string[] = [
    '# Guía Completa de Indicadores Cava — Macro & Liquidez',
    '',
    'Documento de referencia didáctico y operativo sobre cada uno de los gráficos e indicadores integrados en el módulo **Macro Cava** de Meridian Wyckoff (basado en la metodología de liquidez y estrés sistémico de José Luis Cava).',
    '',
    '---',
    '',
  ];

  for (const id of MACRO_CAVA_GUIDE_ORDER) {
    const guide = MACRO_CAVA_GUIDES[id];
    if (!guide) continue;

    lines.push(`## ${guide.title}`);
    lines.push(
      `**Categoría:** ${guide.categoryLabel} · **Ticker:** \`${guide.ticker}\` · **Fuente:** ${guide.source}`
    );
    lines.push('');
    lines.push('### Qué es y qué mide');
    for (const p of guide.whatIsIt) {
      lines.push(p);
      lines.push('');
    }
    lines.push('### Cómo funciona e interpretación en el gráfico');
    for (const p of guide.howItWorks) {
      lines.push(p);
      lines.push('');
    }
    lines.push(`**Fórmula y datos:** ${guide.formulaAndData}`);
    lines.push('');
    lines.push('### Reglas del semáforo');
    lines.push(`- **ALCISTA:** ${guide.signalRules.alcista}`);
    lines.push(`- **NEUTRAL:** ${guide.signalRules.neutral}`);
    lines.push(`- **ALERTA:** ${guide.signalRules.alerta}`);
    lines.push('');
    lines.push('### Aplicación práctica en tu operativa');
    for (const tip of guide.howToUseInTrading) {
      lines.push(`- ${tip}`);
    }
    lines.push('');
    lines.push('### Ejemplos prácticos e históricos');
    for (const ex of guide.examples) {
      lines.push(`#### ${ex.title}`);
      lines.push(`- **Escenario:** ${ex.scenario}`);
      lines.push(`- **Lectura en el panel:** ${ex.reading}`);
      lines.push(`- **Desenlace:** ${ex.outcome}`);
      lines.push('');
    }
    lines.push(`**Sinergias con el resto del panel:** ${guide.synergies}`);
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
