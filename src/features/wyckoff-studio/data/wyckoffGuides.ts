import { WYCKOFF_EVENTS } from '../engine/constants';

export interface WyckoffGuideExample {
  title: string;
  scenario: string;
  reading: string;
  outcome: string;
}

export interface WyckoffGuideSection {
  id: string;
  title: string;
  shortTitle: string;
  categoryLabel: string;
  code: string;
  source: string;
  hoverSummary: string;
  hoverQuickRule: string;
  readingKeys: {
    alcista: string;
    neutral: string;
    alerta: string;
  };
  whatIsIt: string[];
  howItWorks: string[];
  formulaAndRules: string;
  howToUseInTrading: string[];
  examples: WyckoffGuideExample[];
  synergies: string;
}

export interface WyckoffHoverDescriptor {
  guideId: string;
  title: string;
  categoryLabel: string;
  badge: string;
  summary: string;
  quickRule: string;
  source: string;
}

export const WYCKOFF_GUIDES: Record<string, WyckoffGuideSection> = {
  leyes_wyckoff: {
    id: 'leyes_wyckoff',
    title: 'Las 3 Leyes Fundamentales de la Metodología Wyckoff',
    shortTitle: '3 Leyes Wyckoff',
    categoryLabel: 'Fundamentos Metodológicos',
    code: 'LEYES 1–3',
    source: 'Metodología Wyckoff en Profundidad',
    hoverSummary:
      'El armazón lógico de todo el análisis institucional: Ley de Oferta y Demanda, Ley de Causa y Efecto y Ley de Esfuerzo y Resultado.',
    hoverQuickRule:
      'Nunca interpretes un patrón de precio aislado: valida siempre volumen (esfuerzo) y tamaño del rango previo (causa).',
    readingKeys: {
      alcista: 'Demanda superando oferta con causa acumulada suficiente y armonía de volumen en los impulsos.',
      neutral: 'Equilibrio temporal dentro de rango (Fase B) sin desequilibrio todavía resuelto.',
      alerta: 'Divergencia clara Esfuerzo/Resultado contra niveles clave o causa distributiva completa.',
    },
    whatIsIt: [
      'Richard D. Wyckoff formuló a principios del siglo XX un enfoque completamente atemporal para leer las huellas del dinero profesional (el «Hombre Compuesto» u operadores institucionales) a través únicamente del precio, el volumen y el tiempo. Lejos de depender de indicadores rezagados, el método se sostiene sobre tres leyes universales aplicables a acciones, futuros, índices y criptomonedas en cualquier marco temporal.',
      'La primera ley —Oferta y Demanda— establece que el precio solo sube cuando la demanda agresiva absorbe toda la oferta disponible a cada nivel, y cae cuando la oferta supera a la demanda. La segunda ley —Causa y Efecto— enseña que todo movimiento tendencial relevante (efecto) requiere un periodo previo de preparación o rango lateral (causa) proporcional a la distancia que luego recorrerá el precio. La tercera ley —Esfuerzo y Resultado— compara el volumen negociado (esfuerzo) con el desplazamiento real del precio (resultado) para detectar si existe armonía (continuación) o divergencia (absorción/giro).',
    ],
    howItWorks: [
      'En Wyckoff Studio estas tres leyes no son teoría abstracta: cada herramienta del gráfico mide directamente una de ellas. Las velas SOSbar/SOWbar, el panel de Volumen y el Weis Wave cuantifican la Ley de Oferta y Demanda y la Ley de Esfuerzo y Resultado; el Rango Horizontal y el Gráfico de Punto y Figura (P&F) cuantifican la Ley de Causa y Efecto.',
      'El operador institucional no puede entrar ni salir de golpe con miles de millones sin mover el precio en su contra. Por ello necesita construir campañas largas (acumulación o distribución) comprando en caídas de pánico y vendiendo en subidas de euforia. Leer las tres leyes en conjunto permite posicionarse justo cuando el desequilibrio institucional ya está listo para desplegarse.',
    ],
    formulaAndRules:
      'Ley 1: Demanda > Oferta ⇒ Tendencia alcista. Ley 2: Causa (anchura horizontal del rango / columnas P&F) ∝ Efecto (objetivo vertical). Ley 3: Armonía (volumen alto + gran desplazamiento) = continuación; Divergencia (volumen alto + poco progreso) = absorción/giro.',
    howToUseInTrading: [
      'Antes de pulsar comprar o vender, pregúntate qué dice cada una de las 3 leyes: ¿quién controla la oferta/demanda?, ¿hay suficiente causa construida?, ¿el volumen apoya o contradice el último movimiento?',
      'Desconfía de roturas rápidas sin causa previa: suelen convertirse en trampas de liquidez que regresan al interior del rango.',
      'Usa siempre el análisis de arriba hacia abajo (marco superior HTF → marco operativo) para operar a favor de la causa dominante.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Armonía vs. Divergencia en resistencia',
        scenario:
          'Un valor se acerca a su resistencia (Creek) tras 40 velas de consolidación. En el primer intento llega con volumen muy alto pero cierra con mecha superior larga y cuerpo pequeño.',
        reading:
          'Divergencia de la 3ª Ley (mucho esfuerzo, poco resultado): indica absorción de compras por oferta institucional; no se persigue la rotura.',
        outcome:
          'El precio retrocede, realiza una sacudida limpia y semanas después rompe el Creek con vela amplia y volumen expansivo (armonía), iniciando el tramo alcista.',
      },
      {
        title: 'Ejemplo 2 — Proporcionalidad Causa/Efecto',
        scenario:
          'Un rango de reacumulación dura apenas 12 velas frente a una acumulación primaria previa de 85 velas.',
        reading:
          'La 2ª Ley advierte de que el efecto esperado de la reacumulación menor será un tramo intermedio más corto que el objetivo principal del rango grande.',
        outcome:
          'El trader fija TP1 de forma realista en la proyección P&F del rango menor en lugar de esperar un objetivo desproporcionado.',
      },
    ],
    synergies:
      'Las 3 Leyes dan sentido a las 5 Fases (A–E), a las 6 Huellas del panel derecho y a las proyecciones de Punto y Figura.',
  },

  fase_a: {
    id: 'fase_a',
    title: 'Fase A — Parada de la Tendencia Previa (PS, PSY, SC, BC, AR, ST)',
    shortTitle: 'Fase A (Parada)',
    categoryLabel: 'Fases y Eventos Wyckoff',
    code: 'FASE A',
    source: 'Estructura Wyckoff (PS/SC/AR/ST)',
    hoverSummary:
      'Marca el freno de la tendencia anterior y el paso de tendencia a rango (1er CHoCH). Se compone de PS/PSY, Clímax (SC/BC o Agotamiento), Reacción Automática (AR) y Test Secundario (ST).',
    hoverQuickRule:
      'Zona ideal para recoger beneficios de la tendencia anterior, pero todavía prematura para nuevas entradas tendenciales.',
    readingKeys: {
      alcista: 'SC con absorción evidente, AR contundente y ST que frena en la zona media/alta con volumen seco.',
      neutral: 'Parada confirmada (1er CHoCH completo), pero falta construir causa en Fase B para saber el sesgo.',
      alerta: 'BC climático en máximos tras euforia, AR bajista agresivo y ST débil bajo la resistencia.',
    },
    whatIsIt: [
      'La Fase A representa la transición crítica desde un mercado en tendencia (alcista o bajista) hacia un rango lateral de equilibrio. Su función es frenar la inercia previa gracias a la aparición de contrapartida profesional que absorbe las órdenes del público minorista.',
      'En una parada bajista los cuatro eventos clásicos son: PS (Preliminary Support, primer aviso de compras), SC (Selling Climax, clímax vendedor con pánico y gran volumen o bien Selling Exhaustion si frena por agotamiento sin volumen), AR (Automatic Rally, rebote brusco que fija el techo inicial del rango y constituye el primer CHoCH) y ST (Secondary Test, visita de comprobación a la zona del clímax con menor rango y menor volumen que confirma la parada). En una parada alcista la secuencia especular es PSY → BC (o Buying Exhaustion) → AR bajista → ST.',
    ],
    howItWorks: [
      'Los extremos fijados por el SC y el AR (en acumulación) o por el BC y el AR (en distribución) establecen las fronteras iniciales del rango de negociación: el soporte (Ice) y la resistencia (Creek).',
      'El Test Secundario (ST) es la clave que certifica el cierre de la Fase A y el comienzo de la Fase B: si el ST visita la zona del clímax con un volumen notablemente inferior al del SC/BC y sin continuar la tendencia anterior, demuestra que la presión original se ha agotado.',
      'Fíjate en la altura a la que frena el ST (Huella #1): en acumulación, un ST que ni siquiera llega al mínimo del SC muestra urgencia compradora; si perfora ligeramente el SC con cierre débil advierte de que todavía queda oferta pendiente.',
    ],
    formulaAndRules:
      'Secuencia Fase A Alcista: PS → SC (o Selling Exhaustion) → AR → ST. Secuencia Fase A Bajista: PSY → BC (o Buying Exhaustion) → AR → ST. Confirmación: el ST reduce significativamente el volumen y el rango frente al clímax.',
    howToUseInTrading: [
      'Si venías posicionado en la tendencia previa (corto en caída o largo en subida), el clímax (SC/BC) y el AR son la señal clásica para cerrar parciales o tomar beneficios.',
      'Evita anticipar el giro definitivo durante el SC o el primer AR: una parada bajista puede derivar tanto en acumulación como en redistribución antes de seguir cayendo.',
      'Espera siempre al cierre del ST para trazar el rango horizontal y anclar el Volume Profile.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Parada climática alcista en mínimos',
        scenario:
          'Tras caer un −18%, un activo imprime una vela larga con mecha inferior pronunciada y volumen 3× superior a la MA20 (SC), seguida de un rebote vertical del +7% (AR).',
        reading:
          'Días después regresa cerca del mínimo del SC con velas pequeñas y volumen a la mitad de la media (ST). Se confirma el 1er CHoCH y se trazan Ice y Creek.',
        outcome:
          'La caída queda oficialmente frenada; el trader cierra sus cortos y pasa a observar el desarrollo de la Fase B sin precipitar compras.',
      },
      {
        title: 'Ejemplo 2 — Buying Climax y techo en euforia',
        scenario:
          'Tras una subida vertical, una noticia positiva dispara el volumen récord pero la vela cierra en la mitad inferior (BC) y en dos sesiones pierde el −6% (AR).',
        reading:
          'El ST posterior no logra superar el máximo del BC y entra con volumen decreciente, confirmando el inicio de una estructura potencial de distribución.',
        outcome:
          'Protege las ganancias del tramo alcista previo y prepara el seguimiento para buscar UTAD/LPSY más adelante.',
      },
    ],
    synergies:
      'El rango nacido entre SC/BC y AR alimenta el Volume Profile anclado y abre la evaluación de la Huella #1 del panel derecho.',
  },

  fase_b: {
    id: 'fase_b',
    title: 'Fase B — Construcción de la Causa (ST in B, UA, UT, ST as SOW, mSOS, mSOW)',
    shortTitle: 'Fase B (Causa)',
    categoryLabel: 'Fases y Eventos Wyckoff',
    code: 'FASE B',
    source: 'Estructura Wyckoff (Fase B)',
    hoverSummary:
      'Etapa de consolidación en la que los grandes operadores absorben o distribuyen stock. Suele ser la fase más larga de la estructura y define la magnitud de la tendencia futura.',
    hoverQuickRule:
      'Observa las pistas internas: tests sobre resistencia (UA/mSOS) con volumen decreciente sugieren acumulación; picos de volumen y tests bajo soporte (mSOW) sugieren distribución.',
    readingKeys: {
      alcista: 'Volumen general decreciente durante el rango, aparición de UA/mSOS y ondas Weis alcistas dominantes.',
      neutral: 'Rango en equilibrio con ST in B simétricos; esperar a que el precio alcance los extremos para Fase C.',
      alerta: 'Volumen alto e irregular con picos, aparición de UT y mSOW/ST as SOW perforando el soporte.',
    },
    whatIsIt: [
      'La Fase B es el corazón temporal de toda estructura Wyckoff: el periodo de «construcción de la causa». Durante esta fase el precio oscila entre el soporte (Ice) y la resistencia (Creek) mientras los operadores institucionales acumulan grandes posiciones sin disparar el precio o descargan sus tenencias aprovechando los rebotes del público.',
      'Por regla general, la Fase B dura más tiempo que la Fase A y la Fase C. Cuanto más extensa y ordenada es esta fase, mayor es la energía (causa) acumulada para el posterior movimiento tendencial (efecto).',
    ],
    howItWorks: [
      'Dentro de la Fase B aparecen pruebas a ambos extremos del rango que revelan quién está ganando la partida silenciosamente. Los eventos clave son: ST in B (test neutral dentro de los límites), UA (Upthrust Action: superación breve de la resistencia en acumulación que denota fortaleza de fondo), mSOS (minor Sign of Strength), UT (Upthrust: barrido de máximos en distribución para captar liquidez compradora), ST as SOW y mSOW (minor Sign of Weakness: perforaciones débiles del soporte que avisan de oferta activa).',
      'La lectura del volumen general en Fase B (Huella #5) es reveladora: en una acumulación sana el volumen tiende a disminuir progresivamente conforme el profesional seca la oferta flotante; en una distribución el volumen suele mantenerse elevado e irregular porque el dinero inteligente transfiere papel activamente a manos débiles.',
    ],
    formulaAndRules:
      'Regla de duración: Fase B > Fase A y Fase B > Fase C. Huella #2: UA/mSOS = +1 (fortaleza); mSOW/ST as SOW = −1 (debilidad). Huella #5: Volumen decreciente en rango = sesgo acumulador.',
    howToUseInTrading: [
      'No operes en el centro del rango durante la Fase B: es la zona de menor relación riesgo/beneficio y mayor ruido de barridos.',
      'Usa la Fase B para recoger evidencia objetiva con las 6 Huellas y preparar los escenarios de Fase C (¿espero un Spring abajo o un UTAD arriba?).',
      'Comprueba dónde migra el VPOC dentro del rango anclado: si el volumen se concentra en la parte baja, favorece acumulación; si se concentra arriba, alerta de distribución.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Fase B con absorción limpia (UA + volumen seco)',
        scenario:
          'Durante 50 velas el activo oscila entre 100 y 112. En la vela 32 supera brevemente 112 (UA) y al retroceder hacia 102 el volumen cae al 45% de la MA20.',
        reading:
          'UA (+1) + volumen decreciente (+1) + Weis Wave con ondas alcistas mayores (+1) apuntan claramente a acumulación.',
        outcome:
          'El trader marca el nivel 100 como zona de vigilancia para detectar el Spring de Fase C y evita abrir cortos en mitad del rango.',
      },
      {
        title: 'Ejemplo 2 — Fase B distributiva con mSOW',
        scenario:
          'El precio oscila entre 50 y 58 con fuertes picos de volumen en las velas rojas y una perforación hasta 48,8 (mSOW) seguida de un rebote débil.',
        reading:
          'mSOW (−1) + volumen alto e irregular (−1) alertan de distribución en curso.',
        outcome:
          'El trader descarta comprar el soporte 50 y espera un posible UTAD arriba o la rotura definitiva (MSOW) para posicionarse corto.',
      },
    ],
    synergies:
      'Se evalúa directamente mediante las Huellas #2, #5 y #6, el Volume Profile anclado al rango y el Weis Wave.',
  },

  fase_c: {
    id: 'fase_c',
    title: 'Fase C — Test / Sacudida (Spring #1/#2/#3, minor Spring, UTAD, Test)',
    shortTitle: 'Fase C (Sacudida)',
    categoryLabel: 'Fases y Eventos Wyckoff',
    code: 'FASE C',
    source: 'Estructura Wyckoff (Spring / UTAD)',
    hoverSummary:
      'La prueba definitiva del mercado antes de iniciar la tendencia: barre stops fuera del extremo del rango (Spring en acumulación o UTAD en distribución) o realiza un test interno (LPS/LPSY) para verificar si queda contrapartida.',
    hoverQuickRule:
      'Ofrece el mejor ratio Riesgo:Beneficio de toda la metodología. Solo Spring #3 / UT seco se opera directo; Spring #1 y #2 exigen esperar el Test.',
    readingKeys: {
      alcista: 'Spring limpio con recuperación rápida del rango y Test posterior sin nuevo mínimo y con volumen bajo (No Supply).',
      neutral: 'Perforación del extremo aún sin recuperar el rango o sin confirmación de Test/SOSbar.',
      alerta: 'UTAD barriendo máximos sobre el Creek con rechazo agresivo y Test con volumen débil (No Demand).',
    },
    whatIsIt: [
      'La Fase C es el momento de la verdad dentro de una campaña Wyckoff. Antes de comprometer capital para lanzar el precio en tendencia, los grandes operadores realizan una prueba final para comprobar cuánta oferta o demanda queda dispuesta a cruzarse en su camino y, al mismo tiempo, barrer los stops situados justo fuera de los límites del rango.',
      'En acumulación, esa maniobra se llama Spring (o Shakeout / Terminal Shakeout): el precio perfora el soporte (Ice), activa stops de compradores y atrae vendedores tardíos, pero el dinero profesional absorbe toda esa liquidez y devuelve el precio al interior del rango. En distribución, el movimiento opuesto es el UTAD (Upthrust After Distribution): el precio rompe falsamente la resistencia (Creek), atrapa compradores de roturas y regresa rápidamente bajo el techo del rango.',
    ],
    howItWorks: [
      'Wyckoff clasifica el Spring en tres grados según su profundidad y volumen: Spring #1 (TSO — Terminal Shakeout) es una caída profunda con volumen muy alto que exige obligatoriamente un Test exitoso; Spring #2 presenta penetración y volumen moderados y también requiere Test de confirmación; Spring #3 es una penetración leve con volumen muy bajo (agotamiento total de la oferta) que puede operarse de forma directa. Si el barrido ocurre sobre un mínimo interno sin llegar al Ice principal se etiqueta como minor Spring (o minor UTAD en máximos internos).',
      'El Test de la sacudida es una visita secundaria hacia la zona del Spring/UTAD caracterizada por velas de rango estrecho, menor volumen y la condición clave de NO marcar un nuevo extremo más profundo. Su validación definitiva llega con una respuesta impulsiva (SOSbar o SOWbar) apuntando al lado opuesto del rango.',
      'En los Esquemas #2 (sin sacudida exterior), la Fase C se completa con un LPS (en acumulación) o LPSY (en distribución) dentro del rango sin perforar el extremo.',
    ],
    formulaAndRules:
      'Spring #3 / UT seco ⇒ entrada directa con SL tras el extremo. Spring #1 / #2 / UTAD con volumen ⇒ esperar Test (sin nuevo extremo + volumen decreciente) + gatillo SOSbar/SOWbar.',
    howToUseInTrading: [
      'Entrada en el Test de Fase C: ofrece la mejor relación Riesgo/Beneficio (a menudo 1:4 o superior) porque el Stop Loss queda muy cerca, justo detrás del extremo del Spring/UTAD.',
      'Exige siempre confirmación de carácter: tras un buen Spring, el precio debe dirigirse con decisión hacia el Creek; si languidece pegado al soporte, extrema la cautela.',
      'Combina la Fase C con el VSA: una vela No Supply (NS) en el Test de un Spring o No Demand (ND) en el Test de un UTAD eleva drásticamente la fiabilidad.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Spring #2 + Test con No Supply',
        scenario:
          'Soporte del rango en 100. El precio cae a 97,5 con volumen medio-alto y cierra en 100,8 (Spring #2). Tres velas después retrocede a 99,1 con rango estrecho y volumen muy bajo (Test / NS).',
        reading:
          'No hace nuevo mínimo bajo 97,5, aparece punto azul NS y la vela siguiente cierra fuerte arriba (SOSbar).',
        outcome:
          'Entrada en 101,5 con SL en 97,2 (riesgo 4,3) y objetivo al Creek en 115 y extensión P&F en 126 (ratio > 1:5).',
      },
      {
        title: 'Ejemplo 2 — UTAD atrapando compradores de rotura',
        scenario:
          'Resistencia del rango en 250. El activo rompe hasta 257 en apertura con euforia y cierra el día en 248,5 con volumen elevado (UTAD).',
        reading:
          'Un rebote de dos velas hasta 253 con volumen seco (Test / ND) confirma ausencia de demanda compradora.',
        outcome:
          'Entrada corta en pérdida de la vela de Test con SL sobre 257,5; el precio cae con violencia hacia el soporte 225 y lo rompe en MSOW.',
      },
    ],
    synergies:
      'Es la Huella #3 (mayor peso: ±2 puntos en el diagnóstico). Se confirma mediante Zonas de Liquidez barridas, VSA (NS/ND/SOSbar/SOWbar) y el Copiloto Wyckoff.',
  },

  fase_d: {
    id: 'fase_d',
    title: 'Fase D — Tendencia dentro del Rango y Rotura (JAC/SOS, MSOW, BUEC, FTI, LPS, LPSY)',
    shortTitle: 'Fase D (Rotura)',
    categoryLabel: 'Fases y Eventos Wyckoff',
    code: 'FASE D',
    source: 'Estructura Wyckoff (JAC / BUEC / MSOW)',
    hoverSummary:
      'El lado ganador toma el control definitivo dentro del rango, rompe el límite estructural (2º CHoCH: JAC o MSOW) y realiza el test de confirmación exterior (BUEC o FTI/LPSY) antes de la tendencia plena.',
    hoverQuickRule:
      'Regla clásica del libro: no persigas la vela de rotura; espera el BUEC / LPSY de confirmación con bajo volumen y sin reingreso al rango.',
    readingKeys: {
      alcista: 'Rotura del Creek (SOS/JAC) con velas amplias y volumen + retroceso ordenado al borde (BU/BUEC o LPS) con bajo volumen.',
      neutral: 'Precio acercándose al Creek/Ice sin lograr todavía un cierre limpio fuera de la estructura.',
      alerta: 'Rotura bajista del Ice (MSOW) con momentum vendedor + rebote débil al Ice roto (FTI/LPSY) con falta de demanda.',
    },
    whatIsIt: [
      'La Fase D marca el cambio de equilibrio definitivo dentro de la estructura. Una vez superado el test de Fase C, la fuerza dominante (demanda en acumulación, oferta en distribución) impulsa el precio con decisión hacia el extremo contrario y consigue perforarlo de manera efectiva, completando el segundo CHoCH (paso de rango a tendencia).',
      'En acumulación destacan tres eventos: SOS / JAC (Sign of Strength / Jump Across the Creek: rotura limpia por encima de la resistencia con amplitud y volumen), BU / BUEC (Back Up to the Edge of the Creek: retroceso ordenado sobre la antigua resistencia ahora convertida en soporte) y LPS (Last Point of Support: último apoyo creciente de la demanda). En distribución sus equivalentes exactos son MSOW (Major Sign of Weakness), FTI (Fall Through the Ice) y LPSY (Last Point of Supply).',
    ],
    howItWorks: [
      'Una rotura válida de Fase D debe exhibir armonía de la 3ª Ley: velas de cuerpo amplio (SOSbar / SOWbar), cierres cerca de extremos y expansión de volumen que absorba todas las órdenes pasivas situadas en el límite del rango.',
      'El BUEC (o LPSY tras MSOW) es la posición favorita de la metodología Wyckoff porque combina confirmación estructural (la rotura ya ocurrió) con excelente relación riesgo/beneficio. Un buen BUEC retrocede con velas estrechas y volumen decreciente, NO vuelve a cerrar profundamente dentro del rango antiguo y encuentra apoyo en confluencia con el Creek roto, el VPOC o el VWAP.',
    ],
    formulaAndRules:
      'Acumulación Fase D: SOS/JAC (rotura con volumen) → BU/BUEC o LPS (retroceso seco sin reingreso). Distribución Fase D: MSOW → FTI/LPSY (rebote sin demanda).',
    howToUseInTrading: [
      'Posición favorita del libro: entra en el BUEC / LPSY cuando una vela gatillo (SOSbar/SOWbar o giro tras No Supply/No Demand) confirme el rechazo del antiguo límite del rango.',
      'Sitúa el Stop Loss detrás del nivel Creek/Ice roto y de la vela gatillo (o en la zona media del rango si buscas margen amplio).',
      'Si el precio reingresa de lleno en el rango tras la rotura con volumen alto, desconfía: el supuesto JAC podría ser en realidad un UTAD de Fase C.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — JAC + BUEC sobre el Creek en confluencia con VWAP',
        scenario:
          'El rango tiene su Creek en 150. Una secuencia de tres velas alcistas rompe hasta 159 con volumen 2× superior a la MA20 (JAC). Luego retrocede suavemente en 4 velas pequeñas hasta 151, donde coincide el Creek con el VWAP semanal.',
        reading:
          'Retroceso sin volumen, sin reingresar bajo 150 y seguido de vela SOSbar cerrando en 153,8 (BUEC confirmado).',
        outcome:
          'Entrada en 154 con SL en 148,5; el precio arranca en Fase E sin volver a amenazar el stop.',
      },
      {
        title: 'Ejemplo 2 — MSOW + LPSY bajo el Ice',
        scenario:
          'El soporte (Ice) en 80 se rompe con una gran vela bajista hasta 75,5 (MSOW). El rebote posterior apenas llega a 79,4 con velas doji y volumen decreciente (LPSY).',
        reading:
          'Falta total de demanda bajo el Ice roto (confirmado con punto ND).',
        outcome:
          'Entrada corta en pérdida del mínimo de la vela ND con SL en 81,2, capturando todo el desplome posterior de Fase E.',
      },
    ],
    synergies:
      'Huella #4 (±2 puntos en el panel derecho). Las mejores entradas BUEC/LPSY confluyen con el Creek/Ice del Rango, el VAH/VAL del Volume Profile y el VWAP.',
  },

  fase_e: {
    id: 'fase_e',
    title: 'Fase E — Tendencia fuera del Rango (SOS, SOW, Ordinary Shakeout / Upthrust)',
    shortTitle: 'Fase E (Tendencia)',
    categoryLabel: 'Fases y Eventos Wyckoff',
    code: 'FASE E',
    source: 'Estructura Wyckoff (Fase E)',
    hoverSummary:
      'Despliegue de la tendencia confirmada fuera de la estructura principal. Se opera exclusivamente a favor del sesgo ganador mediante velas SOS/SOW, estructuras menores o sacudidas ordinarias.',
    hoverQuickRule:
      'Opera solo a favor de la última acumulación o distribución; gestiona salidas cuando aparezcan objetivos P&F, zonas de liquidez HTF o una nueva Fase A.',
    readingKeys: {
      alcista: 'Impulsos SOS con ondas Weis crecientes y retrocesos cortos (Ordinary Shakeout / reacumulación menor).',
      neutral: 'Pausa lateral en mitad de tendencia (reacumulación/redistribución) construyendo causa intermedia.',
      alerta: 'Impulsos SOW dominantes con Ordinary Upthrusts, o aparición de SOT / clímax indicando fin de tendencia.',
    },
    whatIsIt: [
      'La Fase E es la fase en la que se materializa el «Efecto» de toda la «Causa» construida durante el rango anterior. El precio abandona definitivamente la estructura y desarrolla una tendencia limpia (alcista tras acumulación o bajista tras distribución) en la que la dirección institucional ya es visible para todo el mercado.',
      'Durante la Fase E, el precio rara vez se mueve en línea recta: alterna impulsos direccionales (SOS en tendencias alcistas, SOW en bajistas) con pausas o sacudidas rápidas como el Ordinary Shakeout (caída breve y brusca que expulsa manos débiles en mitad de una tendencia alcista) o el Ordinary Upthrust (rebote violento para limpiar stops de cortos en tendencia bajista).',
    ],
    howItWorks: [
      'En esta fase el control del mercado está confirmado, por lo que intentar operar en contra-tendencia buscando techos o suelos prematuros es estadísticamente perdedor. El trader busca incorporarse o añadir posición únicamente a favor de la estructura mayor.',
      'Las señales de fatiga al final de la Fase E se detectan vigilando cuatro pistas: llegada al objetivo de Punto y Figura (P&F), alcance de una Zona de Liquidez de marco superior, aparición de SOT (acortamiento progresivo de los empujes) o estallido de un evento climático (BC/SC) que inaugura una nueva Fase A.',
    ],
    formulaAndRules:
      'Control confirmado fuera del rango: operar solo en la dirección de la última acumulación/distribución. Gatillos válidos: SOSbar/SOWbar, reacumulación/redistribución menor, Ordinary Shakeout/Upthrust.',
    howToUseInTrading: [
      'Si entraste en Fase C o Fase D, la Fase E es el terreno para dejar correr el 50% restante tras haber tomado TP1 y movido el Stop Loss a Breakeven.',
      'Si te perdiste el rango principal, espera una estructura menor de reacumulación/redistribución o un Ordinary Shakeout sobre el VWAP para subirte con riesgo acotado.',
      'Ajusta el trailing stop por debajo de los sucesivos mínimos crecientes (o máximos decrecientes en corto) conforme se completen ondas de Weis.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Incorporación en Ordinary Shakeout durante Fase E',
        scenario:
          'Tras romper una acumulación en 100, el precio sube a 122 y de pronto sufre un barrido de dos velas hasta 115 perforando el mínimo anterior, pero cierra rápidamente en 119 con mecha larga.',
        reading:
          'Ordinary Shakeout en tendencia alcista confirmada, sin señal de distribución mayor y apoyado en el VWAP.',
        outcome:
          'Permite una entrada de continuación en 120 con SL bajo 114,5 hasta el objetivo P&F principal en 138.',
      },
      {
        title: 'Ejemplo 2 — Toma de beneficios al detectar agotamiento en objetivo P&F',
        scenario:
          'Tras tres impulsos alcistas en Fase E, el tercero apenas supera el máximo anterior (SOT) justo al tocar la línea morada P&F Objetivo Clásico.',
        reading:
          'Confluencia de objetivo Causa/Efecto + SOT + volumen climático en resistencia HTF.',
        outcome:
          'Cierre completo de posiciones largas justo antes de que se inicie una distribución prolongada.',
      },
    ],
    synergies:
      'Se gestiona apoyándose en los objetivos de Punto y Figura (P&F), las Zonas de Liquidez HTF, el SOT y el VWAP institucional.',
  },

  rango_creek_ice: {
    id: 'rango_creek_ice',
    title: 'Rango Horizontal: Creek (Resistencia), Ice (Soporte) y Equilibrio (50%)',
    shortTitle: 'Rango (Creek / Ice)',
    categoryLabel: 'Estructuras del Gráfico',
    code: 'RANGO / CREEK / ICE',
    source: 'Herramienta Rango Horizontal (▭)',
    hoverSummary:
      'Delimita la caja donde el dinero institucional construye la causa. El límite superior es el Creek (Resistencia), el inferior es el Ice (Soporte), la línea media marca el 50% y además ancla el Volume Profile.',
    hoverQuickRule:
      'Los extremos (Creek e Ice) son las zonas de mayor valor operativo para Springs, UTADs, BUECs y LPSYs; el centro del rango (50%) es zona de ruido.',
    readingKeys: {
      alcista: 'El precio respeta el Ice, realiza Spring bajo el soporte y rompe el Creek con volumen (JAC) apoyándose luego encima.',
      neutral: 'Cotización oscilando en torno al 50% (línea discontinua central) en plena Fase B.',
      alerta: 'Rechazos repetidos en el Creek (UT/UTAD) seguidos de ruptura del Ice (MSOW) sin recuperación.',
    },
    whatIsIt: [
      'En la terminología clásica de Wyckoff, un rango lateral no es una simple caja geométrica: es el campo de batalla donde se transfiere la propiedad del activo entre manos débiles y manos fuertes. La frontera superior se denomina Creek («arroyo» serpenteante de oferta que la demanda debe saltar de un impulso limpio, el Jump Across the Creek), y la frontera inferior se denomina Ice («hielo» de soporte que, una vez resquebrajado por la oferta, hace caer el precio al agua: Fall Through the Ice).',
      'En Wyckoff Studio, dibujar un Rango Horizontal (▭) o generarlo con Auto-Analizar tiene además un efecto analítico inmediato: ancla automáticamente el Volume Profile exactamente al bloque de velas del rango y activa el cálculo de las Huellas #5 (volumen del rango) y #6 (Weis Wave del rango).',
    ],
    howItWorks: [
      'El límite superior rojo («Creek / Resistencia») suele trazarse uniendo los máximos relevantes del AR/BC y los rechazos de Fase B. El límite inferior verde («Ice / Soporte») une los mínimos del SC/AR y los apoyos de Fase B. La línea discontinua central marca el 50% (punto de equilibrio del rango), que suele actuar como pivote intrarango y nivel de invalidación en tests post-rotura.',
      'Recuerda que tanto el Creek como el Ice son zonas dinámicas, no líneas milimétricas: pequeñas dilataciones temporales sirven precisamente para barrer liquidez (UA, UT, Spring, UTAD) antes del movimiento verdadero.',
    ],
    formulaAndRules:
      'Creek = techo del rango (resistencia); Ice = suelo del rango (soporte); Equilibrio = (Creek + Ice) / 2. Al dibujar el rango, el Volume Profile pasa automáticamente a modo «VP: Rango Anclado».',
    howToUseInTrading: [
      'Traza el rango desde la parada de Fase A (SC/BC) hasta la vela actual para aislar el Volume Profile únicamente sobre la campaña institucional activa.',
      'Planifica operaciones únicamente en los extremos del rango (Spring/Test bajo Ice, UTAD/Test sobre Creek, o BUEC/LPSY tras la rotura), evitando entradas en el 50% central.',
      'Observa si la línea media del 50% actúa como soporte o resistencia en los retrocesos internos: si el precio no logra bajar del 50% tras un test alcista, denota gran fortaleza de fondo.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Anclaje del VP en un rango de acumulación',
        scenario:
          'Al trazar el rango horizontal entre 42.000 (Ice) y 46.500 (Creek) sobre 70 velas, la etiqueta superior cambia a «VP: Rango Anclado» y revela el VPOC en 43.100.',
        reading:
          'El mayor volumen de la campaña está concentrado en el tercio inferior del rango, cerca del Ice, señal típica de absorción institucional.',
        outcome:
          'Confirma sesgo acumulador y da confianza para operar el BUEC sobre 46.500.',
      },
      {
        title: 'Ejemplo 2 — Invalidación al perder el 50% tras un supuesto BUEC',
        scenario:
          'El precio rompe el Creek en 100 pero en el retroceso no frena en 100 y cae con fuerza por debajo de la línea central del 50% (95).',
        reading:
          'Un retroceso que perfora el 50% del rango invalida el escenario de BUEC saludable y avisa de falsa rotura.',
        outcome:
          'Permite cortar la pérdida rápido o cancelar la orden pendiente antes de una caída hasta el Ice (90).',
      },
    ],
    synergies:
      'Es la pieza estructural que ancla el Volume Profile, alimenta las Huellas #5 y #6 y sirve de referencia para el conteo de Punto y Figura.',
  },

  canal_pendiente: {
    id: 'canal_pendiente',
    title: 'Estructuras con Pendiente (Canales) y Líneas de Tendencia',
    shortTitle: 'Canales y Tendencia',
    categoryLabel: 'Estructuras del Gráfico',
    code: 'CANAL / LÍNEA',
    source: 'Herramientas Canal (▱) y Línea (╱)',
    hoverSummary:
      'Representan estructuras de acumulación/distribución inclinadas (cuando un bando presiona mientras construye causa) y líneas de demanda/oferta o sobrecompra/sobreventa.',
    hoverQuickRule:
      'Un canal con pendiente alcista muestra urgencia compradora (acumulación fuerte o distribución que exige SOT); un canal bajista muestra presión vendedora.',
    readingKeys: {
      alcista: 'Canal alcista respetando su línea de demanda (verde) o rotura alcista de un canal bajista tras SOT y fallo estructural.',
      neutral: 'Precio moviéndose ordenadamente dentro de las dos paralelas del canal sin aceleración ni pérdida de límite.',
      alerta: 'Pérdida con volumen de la línea de demanda de un canal alcista, o canal bajista con aceleración hacia el suelo.',
    },
    whatIsIt: [
      'Aunque los esquemas didácticos clásicos muestran rangos perfectamente horizontales, en los mercados reales una parte importante de las estructuras se desarrolla con pendiente (canales ascendentes o descendentes). La herramienta Canal (▱) traza la paralela superior (oferta/sobrecompra en rojo) y la paralela inferior (demanda/sobreventa en verde), mientras que la Línea de Tendencia (╱) permite marcar directrices directas o líneas de acortamiento del empuje (SOT).',
      'Comprender la inclinación de la estructura es fundamental porque revela la asimetría de urgencia entre compradores y vendedores mientras se construye la causa.',
    ],
    howItWorks: [
      'En una estructura con pendiente alcista, cada mínimo es ligeramente superior al anterior: si se trata de una reacumulación, indica gran fortaleza (los compradores no dejan caer el precio); si se trata de una distribución (cuña ascendente), suele mostrar acortamiento progresivo de los impulsos (SOT) y divergencias de volumen antes de romperse a la baja.',
      'En una estructura con pendiente bajista, los vendedores presionan constantemente: para confirmar que es una acumulación (bandera o canal correctivo alcista en formación), el trader debe buscar SOT en los mínimos, agotamiento de oferta y un Fallo Estructural (el precio deja de llegar al suelo del canal) antes de romper la directriz superior.',
      'Las líneas de tendencia también sirven para detectar situaciones de sobrecompra (cuando el precio se separa y perfora la paralela superior de un canal alcista) o sobreventa (perforación de la paralela inferior de un canal bajista), zonas frecuentes de giro o corrección técnica.',
    ],
    formulaAndRules:
      'Canal Alcista: Línea de demanda (une mínimos crecientes) + Línea de sobrecompra (paralela por máximos). Canal Bajista: Línea de oferta (une máximos decrecientes) + Línea de sobreventa (paralela por mínimos).',
    howToUseInTrading: [
      'Usa la línea de demanda (borde inferior de canal alcista) para localizar apoyos en tendencia y detectar el primer aviso de cambio de carácter cuando se rompe con volumen.',
      'En un canal bajista correctivo, espera a que aparezca un Fallo Estructural (el precio no consigue tocar la línea inferior) + SOSbar rompiendo la directriz superior.',
      'No operes en contra de la inclinación del canal hasta que la directriz haya sido claramente perforada y testeada.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Reacumulación en canal bajista (bandera Wyckoff)',
        scenario:
          'Tras una fuerte tendencia alcista, el precio retrocede lentamente en un canal bajista con volumen decreciente durante 3 semanas.',
        reading:
          'En el tercer descenso el precio frena muy por encima de la línea verde inferior (Fallo Estructural de fortaleza) y rompe la línea roja superior con SOSbar.',
        outcome:
          'Confirma continuación de la tendencia alcista mayor con un punto de entrada muy preciso en el test a la directriz rota.',
      },
      {
        title: 'Ejemplo 2 — Distribución en canal alcista con SOT',
        scenario:
          'El activo marca tres máximos crecientes dentro de un canal alcista, pero cada nuevo máximo avanza menos distancia que el anterior y con ondas Weis cada vez menores.',
        reading:
          'Pendiente alcista con SOT + divergencia de volumen: agotamiento de demanda disfrazado de tendencia.',
        outcome:
          'La pérdida violenta de la línea de demanda inferior inicia una caída rápida hacia el origen del canal.',
      },
    ],
    synergies:
      'Combínalos con SOT (acortamiento del empuje), Fallo Estructural y el panel Weis Wave para distinguir una bandera de continuación de una cuña de giro.',
  },

  choch: {
    id: 'choch',
    title: 'CHoCH (Cambio de Carácter) y Fallos Estructurales',
    shortTitle: 'CHoCH y Fallos',
    categoryLabel: 'Contexto Estructural',
    code: 'CHoCH',
    source: 'Caja CHoCH (⬚) y Etiquetas CTX',
    hoverSummary:
      'Señala el cambio de comportamiento del mercado: de tendencia a rango (1er CHoCH en Fase A) o de rango a nueva tendencia (2º CHoCH en Fase D). Es la señal visual más clara de giro de entorno.',
    hoverQuickRule:
      'Un CHoCH real rompe el ritmo de los impulsos y retrocesos previos con mayor desplazamiento y volumen que las correcciones anteriores.',
    readingKeys: {
      alcista: 'CHoCH alcista (AR vigoroso tras caída o JAC rompiendo el Creek) o Fallo Estructural (+) sin alcanzar el soporte.',
      neutral: '1er CHoCH completado: avisa del fin de la tendencia previa pero inicia una fase lateral de incertidumbre.',
      alerta: 'CHoCH bajista (AR violento tras máximos o MSOW rompiendo el Ice) o Fallo Estructural (−) sin llegar al techo.',
    },
    whatIsIt: [
      'El Change of Character (CHoCH) es el concepto operativo que permite identificar cuándo cambia la «personalidad» de un activo. En toda campaña Wyckoff existen dos CHoCH decisivos: el primero ocurre en la Fase A (SC → AR o BC → AR) y transforma un mercado tendencial en un rango lateral; el segundo ocurre en la Fase D (JAC o MSOW) y transforma el rango lateral en una nueva tendencia direccional.',
      'Complementariamente, el Fallo Estructural se produce cuando el bando que debería llevar el precio al extremo opuesto del rango fracasa y se queda corto: si el precio no logra bajar al soporte (Ice), es un Fallo Estructural de Fortaleza (+); si no logra subir a la resistencia (Creek), es un Fallo Estructural de Debilidad (−).',
    ],
    howItWorks: [
      'La caja amarilla CHoCH en el gráfico enmarca visualmente ese movimiento de ruptura de ritmo. Para que un CHoCH sea genuino debe superar claramente el tamaño y la agresividad de los retrocesos previos de la tendencia anterior.',
      'Detectar el primer CHoCH te impide seguir operando ciegamente a favor de una tendencia que acaba de agotarse. Detectar el segundo CHoCH te da luz verde para buscar el test de confirmación (BUEC o LPSY) y sumarte a la nueva tendencia.',
    ],
    formulaAndRules:
      '1er CHoCH (Fase A): Tendencia ⇒ Rango (SC→AR o BC→AR). 2º CHoCH (Fase D): Rango ⇒ Tendencia (JAC/SOS o MSOW). Fallo Estructural: incapacidad de alcanzar el límite opuesto del rango.',
    howToUseInTrading: [
      'Enmarca siempre el 1er CHoCH cuando una tendencia frene bruscamente: te recordará visualmente que has pasado a modo rango y debes cambiar de tácticas tendenciales a tácticas de extremos.',
      'Si observas un Fallo Estructural de Fortaleza tras un Spring (el retroceso apenas baja), prepárate para una rotura rápida del Creek sin dar una segunda oportunidad barata.',
      'Nunca confundas una sola vela aislada con un CHoCH: exige desplazamiento estructural que supere el último máximo o mínimo relevante.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — 1er CHoCH que frena una caída de semanas',
        scenario:
          'Durante un mes cada rebote bajista apenas duraba 2 velas y subía un +2%. De repente, tras un SC, el activo sube un +8% en 4 velas consecutivas rompiendo el último máximo decreciente.',
        reading:
          'Caja CHoCH clara: cambia el carácter de tendencia bajista a rango lateral (Fase A).',
        outcome:
          'El trader deja de vender rebotes y espera el desarrollo del rango para analizar si se acumula o redistribuye.',
      },
      {
        title: 'Ejemplo 2 — Fallo Estructural de Debilidad antes del desplome',
        scenario:
          'En un rango entre 60 y 70, tras el UTAD el rebote solo logra subir hasta 65,5 (ni siquiera alcanza el Creek en 70) y gira con velas SOWbar.',
        reading:
          'Fallo Estructural (−) + LPSY: la demanda ha desaparecido por completo.',
        outcome:
          'El precio perfora el Ice en 60 al primer intento y cae con rapidez hasta 49.',
      },
    ],
    synergies:
      'Trabaja mano a mano con el Rango Horizontal, el Weis Wave (la onda del CHoCH suele sobresalir claramente en volumen) y las Zonas de Liquidez.',
  },

  zona_liquidez: {
    id: 'zona_liquidez',
    title: 'Zonas de Liquidez Institucional (+ Pendiente / × Alcanzada)',
    shortTitle: 'Zonas de Liquidez',
    categoryLabel: 'Liquidez y Gestión de Objetivos',
    code: '+ LIQ / × LIQ',
    source: 'Herramienta Zona de Liquidez (▤)',
    hoverSummary:
      'Enmarca áreas sobre máximos o bajo mínimos relevantes donde se acumulan órdenes stop-loss y órdenes pendientes. Actúan como imanes para el precio y como objetivos naturales de salida.',
    hoverQuickRule:
      'Haz clic con el Cursor sobre la caja para alternar entre «+ Zona de Liquidez» (pendiente, roja) y «× Liquidez Alcanzada» (barrida, gris).',
    readingKeys: {
      alcista: 'Barrido de una zona de liquidez bajo soportes seguido de recuperación rápida (combustible para Spring).',
      neutral: 'Zona de liquidez todavía intacta (+): actúa como objetivo magnético para proyectar TP1 / TP2.',
      alerta: 'Barrido de liquidez sobre máximos relevantes seguido de rechazo violento (combustible para UTAD / giro).',
    },
    whatIsIt: [
      'Los operadores institucionales necesitan grandes bolsas de liquidez contraria para ejecutar sus órdenes sin deslizamiento excesivo. ¿Dónde se concentra esa liquidez? Precisamente por encima de máximos antiguos evidentes (stops de cortos + órdenes buy-stop de compradores de roturas) y por debajo de mínimos antiguos claros (stops de largos + órdenes sell-stop de vendedores de roturas).',
      'La herramienta Zona de Liquidez (▤) permite marcar esas áreas críticas sobre el gráfico y llevar su control visual: en rojo («+ Zona de Liquidez») cuando aún no ha sido barrida y en gris («× Liquidez Alcanzada») una vez el precio la ha consumido.',
    ],
    howItWorks: [
      'Una zona de liquidez sin alcanzar funciona como un imán estructural: el mercado tiende a desplazarse desde una bolsa de liquidez ya consumida hacia la siguiente bolsa disponible.',
      'Por eso cumple dos funciones clave en Wyckoff Studio: primero, explica por qué ocurren las sacudidas de Fase C (el Spring busca una zona de liquidez inferior y el UTAD una superior); segundo, señala exactamente dónde colocar tomas de beneficios parciales o totales (TP1/TP2) antes de que el dinero inteligente aproveche esa misma liquidez para girar el precio.',
    ],
    formulaAndRules:
      '+ Zona de Liquidez (roja) = liquidez intacta / imán y objetivo potencial. × Liquidez Alcanzada (gris) = stops ya barridos (clic en Cursor para alternar el estado).',
    howToUseInTrading: [
      'Antes de entrar en una operación, marca la siguiente Zona de Liquidez en tu dirección para comprobar si el ratio Riesgo:Beneficio hasta allí es al menos 1:2 o 1:3.',
      'Cuando el precio alcanza una Zona de Liquidez de marco superior, toma beneficios parciales y vigila posibles señales de rechazo (clímax, Div. E/R o SOWbar/SOSbar contraria).',
      'Si el precio barre una Zona de Liquidez y regresa inmediatamente dentro del rango, tienes un candidato de máxima calidad para Spring o UTAD.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Barrido de liquidez inferior que origina un Spring',
        scenario:
          'Había tres mínimos iguales en 50,00 formando una evidente «+ Zona de Liquidez» bajo 49,80.',
        reading:
          'El precio cae a 49,10 (marca la caja como «× Liquidez Alcanzada»), dispara un pico de volumen y cierra la misma vela en 50,40.',
        outcome:
          'La liquidez recogida financia el giro institucional y el activo sube limpiamente hacia la liquidez superior en 58,00.',
      },
      {
        title: 'Ejemplo 2 — Uso de liquidez superior como TP1',
        scenario:
          'Compraste un BUEC en 102 y marcas una «+ Zona de Liquidez» sobre unos máximos antiguos en 114.',
        reading:
          'Fijas TP1 en 113,5 (justo antes de la zona) para asegurar el 50% de la posición y mover el SL a Breakeven.',
        outcome:
          'El precio barre 114,5 y sufre una fuerte toma de beneficios, pero tu operación ya tiene ganancias aseguradas y riesgo cero.',
      },
    ],
    synergies:
      'Se integra con las fases C y E, los niveles de TP1/TP2 del Plan de Trading y los objetivos de Punto y Figura.',
  },

  volume_profile: {
    id: 'volume_profile',
    title: 'Volume Profile (VPOC, VAH, VAL y Rango Anclado)',
    shortTitle: 'Volume Profile',
    categoryLabel: 'Indicador Institucional',
    code: 'VP / VPOC / VAH / VAL',
    source: 'Histograma Horizontal de Volumen',
    hoverSummary:
      'Muestra cuánto volumen se ha negociado en cada nivel de precio (histograma lateral). Identifica el VPOC (precio de mayor volumen, línea roja) y el Área de Valor del 70% entre VAH y VAL.',
    hoverQuickRule:
      'El VPOC actúa como imán y pivote clave; VAH y VAL delimitan la zona de aceptación (70% del volumen) donde los tests de BUEC/LPSY suelen encontrar apoyo o rechazo.',
    readingKeys: {
      alcista: 'Precio aceptado por encima del VPOC y del VAH (especialmente con VPOC situado en la parte baja del rango).',
      neutral: 'Precio rotando alrededor del VPOC dentro del Área de Valor (entre VAL y VAH) en equilibrio.',
      alerta: 'Precio rechazado bajo el VPOC y perdiendo el VAL (especialmente con VPOC alto típico de distribución).',
    },
    whatIsIt: [
      'A diferencia del volumen tradicional (que mide volumen por unidad de tiempo en el eje inferior), el Volume Profile proyecta el volumen negociado en cada nivel de precio en el lateral derecho del gráfico. Revela exactamente en qué precios se han puesto de acuerdo compradores y vendedores institucionales.',
      'Sus tres referencias principales aparecen etiquetadas directamente sobre el lienzo: VPOC (Volume Point of Control, línea roja continua: el nivel de precio con mayor volumen acumulado), VAH (Value Area High, línea discontinua azul superior) y VAL (Value Area Low, línea discontinua azul inferior), que encierran el 70% del volumen total negociado.',
    ],
    howItWorks: [
      'En Wyckoff Studio el Volume Profile es inteligente: si no has dibujado ningún rango, se calcula sobre las velas visibles («VP: Rango Visible»); en cuanto dibujas un Rango Horizontal o ejecutas Auto-Analizar, se ancla automáticamente a ese rango («VP: Rango Anclado») para radiografiar la campaña institucional exacta.',
      'Los nodos de alto volumen (alrededor del VPOC) funcionan como zonas de aceptación/equilibrio que atraen el precio y actúan como soportes o resistencias muy sólidos. Los nodos de bajo volumen (huecos en el histograma) indican rechazo: el precio suele atravesarlos a gran velocidad.',
      'Posición del VPOC dentro de un rango Wyckoff: si el VPOC se forma en la mitad inferior y el precio cotiza encima, sugiere acumulación profesional abajo; si se concentra en la mitad superior y el precio pierde ese nivel, delata distribución arriba.',
    ],
    formulaAndRules:
      '38 niveles de precio (bins). VPOC = nivel con volumen máximo. Área de Valor (VAH–VAL) = banda centrada en el VPOC que acumula el 70% del volumen del rango activo.',
    howToUseInTrading: [
      'Confluencia de oro en BUEC/LPSY: cuando el Creek roto coincide con el VAH o el VPOC, el nivel de apoyo gana enorme fiabilidad estadística.',
      'No compres justo debajo de un VPOC grueso ni vendas justo encima: deja primero que el precio lo supere y lo utilice como soporte/resistencia.',
      'Usa el VAL y el VAH como referencias de gestión de stop-loss: un cierre claro de vuelta al otro lado del VPOC suele invalidar el impulso inmediato.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Migración del VPOC a la parte baja en acumulación',
        scenario:
          'Rango entre 80 y 92. Al anclar el rango, el histograma muestra un enorme nodo en 82,5 (VPOC) y VAH en 88,5.',
        reading:
          'Los grandes operadores absorbieron casi todo el volumen en la base (82,5); al superar 88,5 (VAH) apenas hay resistencia volumétrica hasta 92.',
        outcome:
          'El precio rompe el Creek en 92 y el retroceso BUEC frena con precisión milimétrica en el VAH/Creek.',
      },
      {
        title: 'Ejemplo 2 — Rechazo en el VPOC durante distribución',
        scenario:
          'Tras perder el soporte en 150, el precio rebota buscando el Ice roto y choca simultáneamente contra el VPOC rojo en 151.',
        reading:
          'El volumen atrapado en 151 actúa como muro de oferta institucional (LPSY).',
        outcome:
          'Rechazo inmediato con SOWbar que dispara la aceleración bajista de Fase E.',
      },
    ],
    synergies:
      'Potencia al máximo el Rango Horizontal (anclaje automático), las entradas BUEC/LPSY de Fase D y la confluencia con el VWAP.',
  },

  vwap: {
    id: 'vwap',
    title: 'VWAP Institucional (Volume Weighted Average Price)',
    shortTitle: 'VWAP Institucional',
    categoryLabel: 'Indicador Institucional',
    code: 'VWAP',
    source: 'Línea Ámbar (Sem. / Men. / Ses. / Ancl.)',
    hoverSummary:
      'Precio medio ponderado por volumen desde el inicio del periodo elegido (semanal, mensual, sesión o anclado). Es la referencia que usan algoritmos e instituciones para evaluar si compran barato o caro.',
    hoverQuickRule:
      'Precio encima del VWAP = sesgo comprador institucional; precio debajo = sesgo vendedor. Excelente soporte/resistencia dinámico en tests.',
    readingKeys: {
      alcista: 'Precio cotizando y apoyándose por encima de un VWAP con pendiente ascendente.',
      neutral: 'Precio cruzando repetidamente un VWAP plano (típico de rangos en Fase B).',
      alerta: 'Precio rechazado por debajo de un VWAP con pendiente descendente.',
    },
    whatIsIt: [
      'El VWAP (Volume Weighted Average Price) calcula el precio promedio al que se ha negociado un activo ponderando cada vela por su volumen real. A diferencia de una media móvil simple (que da igual peso a una vela sin volumen que a una vela institucional), el VWAP refleja el precio medio real pagado por el dinero grande durante el periodo seleccionado.',
      'En Wyckoff Studio aparece como una línea continua de color ámbar/naranja y puede configurarse desde la barra superior en cuatro modos: Semanal (ideal para swing/intradía 1H–4H), Mensual (ideal para 4H–1D), Sesión (intradía corto) o Anclado (desde el inicio del histórico visible).',
    ],
    howItWorks: [
      'Los desks institucionales y algoritmos de ejecución (VWAP/TWAP algos) miden su rendimiento frente a esta línea: los compradores buscan acumular cerca o por debajo del VWAP, y los vendedores buscan descargar cerca o por encima.',
      'Por esa razón, en tendencias de Fase D y Fase E el VWAP actúa como soporte o resistencia dinámico de altísima precisión. Cuando el precio se separa demasiado del VWAP tiende a hacer una reversión a la media antes de continuar; cuando el VWAP permanece plano en mitad de un rango, confirma equilibrio de Fase B.',
    ],
    formulaAndRules:
      'VWAP = Σ(Precio Típico × Volumen) / Σ(Volumen), donde Precio Típico = (High + Low + Close) / 3, reiniciado según el modo seleccionado (semanal, mensual, sesión o anclado).',
    howToUseInTrading: [
      'En Fase D (BUEC/LPSY): busca la triple confluencia Creek/Ice + VWAP + VAH/VAL para obtener entradas de máxima precisión.',
      'En Fase E (Tendencia): evita comprar muy extendido lejos del VWAP; espera un retroceso hacia la línea ámbar acompañado de bajo volumen (No Supply / No Demand).',
      'Cambia el periodo del VWAP según tu temporalidad: usa VWAP Semanal en 15m–4H y VWAP Mensual en gráficos diarios (1D).',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Retroceso al VWAP Semanal en Fase E alcista',
        scenario:
          'Bitcoin en 4H rompe una acumulación y sube con fuerza. En cada pausa de 2 días, el precio retrocede exactamente hasta tocar la línea ámbar del VWAP semanal con volumen decreciente.',
        reading:
          'Los algoritmos institucionales defienden su precio medio de compra sobre el VWAP.',
        outcome:
          'Cada toque al VWAP con vela de rechazo ofrece re-entradas limpias con stop ajustado bajo la línea.',
      },
      {
        title: 'Ejemplo 2 — VWAP como resistencia en tendencia bajista',
        scenario:
          'Tras un MSOW, un valor intenta rebotar durante 4 sesiones hasta chocar contra el VWAP mensual descendente.',
        reading:
          'Aparece una vela ND (No Demand) seguida de SOWbar justo en el VWAP.',
        outcome:
          'Marca el LPSY ideal para entrar corto a favor de la distribución.',
      },
    ],
    synergies:
      'Complemento directo del Volume Profile (VPOC) y filtro táctico para decidir el punto exacto de entrada en BUEC, LPSY y Fase E.',
  },

  vsa_signals: {
    id: 'vsa_signals',
    title: 'Señales VSA de Velas (SOSbar, SOWbar, No Supply, No Demand y Div. E/R)',
    shortTitle: 'Señales VSA',
    categoryLabel: 'Lectura Vela a Vela (VSA)',
    code: 'SOSb · SOWb · NS · ND · E/R',
    source: 'Motor Cuantitativo VSA',
    hoverSummary:
      'Etiqueta automáticamente velas institucionales clave según Precio y Volumen: SOSbar (▲ fortaleza), SOWbar (▼ debilidad), No Supply (● azul), No Demand (● naranja) y Divergencia Esfuerzo/Resultado (● morado).',
    hoverQuickRule:
      'Una señal VSA nunca se opera aislada: su poder nace de aparecer en la zona estructural correcta (tras Spring/UTAD o en BUEC/LPSY).',
    readingKeys: {
      alcista: 'No Supply (● NS) en un test de soporte seguido de vela SOSbar (▲ SOSb) con borde resaltado y volumen alto.',
      neutral: 'Señales VSA aisladas en medio del rango (Fase B) sin confluencia de niveles clave.',
      alerta: 'No Demand (● ND) en resistencia seguido de SOWbar (▼ SOWb), o punto morado Div. E/R en extremos.',
    },
    whatIsIt: [
      'El Volume Spread Analysis (VSA) aplica la 3ª Ley de Wyckoff (Esfuerzo y Resultado) vela a vela analizando tres variables simultáneas: el rango de la vela (spread High−Low), la posición del cierre (en el tercio superior, medio o inferior) y el volumen relativo frente a la media móvil de 20 sesiones.',
      'Wyckoff Studio detecta y dibuja automáticamente las cinco huellas VSA más útiles: SOSbar (triángulo verde ▲ SOSb con borde resaltado en la vela), SOWbar (triángulo rojo ▼ SOWb con borde resaltado), No Supply (punto azul ● NS bajo la vela), No Demand (punto naranja ● ND sobre la vela) y Divergencia Esfuerzo/Resultado (punto morado ● sobre la vela).',
    ],
    howItWorks: [
      '• SOSbar (Sign of Strength bar): vela alcista de rango amplio (superior al ATR), cierre en el tercio superior y volumen elevado por encima de la media. Demuestra entrada agresiva de demanda institucional (armonía alcista).',
      '• SOWbar (Sign of Weakness bar): vela bajista de rango amplio, cierre en el tercio inferior y volumen elevado. Demuestra presión vendedora profesional decidida (armonía bajista).',
      '• No Supply (NS): vela bajista de rango estrecho con volumen inferior a las dos velas previas y por debajo de la media. Indica que nadie quiere vender a esos precios (se seca la oferta); es la vela reina para confirmar un Test de Spring o un BUEC.',
      '• No Demand (ND): vela alcista de rango estrecho con volumen bajo e inferior a las dos velas anteriores. Revela falta total de interés comprador en máximos; ideal para confirmar un Test de UTAD o un LPSY.',
      '• Divergencia Esfuerzo/Resultado (punto morado Div. E/R): volumen anormalmente alto acompañado de un cuerpo/progreso muy reducido. Delata absorción oculta: alguien está poniendo una barrera de órdenes limitadas contra el movimiento actual.',
    ],
    formulaAndRules:
      'SOSb/SOWb: Rango > ATR + cierre en extremo + Vol > MA20. NS/ND: Rango estrecho + Vol < Vol(t−1) y Vol < Vol(t−2). Div. E/R: Vol ≥ 1.6×MA20 con cuerpo/rango muy comprimido.',
    howToUseInTrading: [
      'Gatillo alcista de manual: espera un punto azul NS sobre el Test de un Spring o sobre el BUEC, y entra cuando la siguiente vela supere su máximo (mejor aún si imprime una SOSbar).',
      'Gatillo bajista de manual: espera un punto naranja ND sobre el Test de un UTAD o en un LPSY bajo el Ice, y entra en la pérdida de su mínimo (confirmado por SOWbar).',
      'Cuando veas varios puntos morados (Div. E/R) acumulados contra el Creek o el Ice, prepárate para un giro: hay absorción institucional masiva en marcha.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Combo NS + SOSbar en BUEC',
        scenario:
          'Tras romper la resistencia en 50, el precio retrocede dos velas hasta 50,2. La segunda vela marca un punto azul ● NS.',
        reading:
          'La oferta se ha secado por completo sobre el Creek roto. La vela siguiente rompe arriba con ▲ SOSb.',
        outcome:
          'Entrada alcista confirmada con mínima exposición de stop justo debajo de la vela NS.',
      },
      {
        title: 'Ejemplo 2 — Absorción revelada por punto morado Div. E/R',
        scenario:
          'En un techo tras fuerte subida, aparecen dos puntos morados consecutivos sobre velas con volumen 2,5× MA20 que no logran avanzar ni un +0,3%.',
        reading:
          'Divergencia severa de Esfuerzo/Resultado: la oferta profesional está absorbiendo todas las compras minoristas.',
        outcome:
          'Dos velas después aparece una ▼ SOWbar que inicia la corrección del −12%.',
      },
    ],
    synergies:
      'Son el gatillo táctico perfecto para ejecutar las oportunidades de Fase C, Fase D y Fase E identificadas en el gráfico y el Copiloto.',
  },

  bogomazov: {
    id: 'bogomazov',
    title: 'Giros de Control de Bogomazov (Giro ↑ / Giro ↓)',
    shortTitle: 'Giros Bogomazov',
    categoryLabel: 'Indicador de Cambio de Control',
    code: 'GIRO ↑ / GIRO ↓',
    source: 'Chip «Giro» (Bogomazov)',
    hoverSummary:
      'Detecta el instante exacto en el que el control de corto plazo cambia de manos entre vendedores y compradores (etiquetas «Giro ↑» en verde o «Giro ↓» en rojo) mediante volumen y cierre expansivo.',
    hoverQuickRule:
      'Activa el chip «Giro» para confirmar cambios de dominio en los extremos del rango (tras Spring/UTAD o al final de un retroceso).',
    readingKeys: {
      alcista: 'Etiqueta «Giro ↑» apareciendo tras un test en soporte (Ice), Spring o BUEC.',
      neutral: 'Giros alternos frecuentes dentro de Fase B sin seguimiento direccional.',
      alerta: 'Etiqueta «Giro ↓» apareciendo tras un UTAD, resistencia (Creek) o en objetivo de Fase E.',
    },
    whatIsIt: [
      'Inspirado en la enseñanza práctica de Roman Bogomazov (referente moderno de la metodología Wyckoff), este indicador señala las velas de «Cambio de Control» inmediato donde el bando hasta entonces pasivo absorbe a la fuerza dominante y logra cerrar decisivamente en sentido contrario.',
      'Sobre el gráfico aparece como una etiqueta verde («Giro ↑») bajo mínimos cuando la demanda arrebata el control a la oferta, o una etiqueta roja («Giro ↓») sobre máximos cuando la oferta arrebata el control a la demanda.',
    ],
    howItWorks: [
      'El motor combina el cambio direccional del cierre (superación del rango de la barra previa o absorción intrabarra) con un aumento significativo de participación (volumen) respecto a las barras inmediatamente anteriores.',
      'Su mayor utilidad reside en el timing: muchos traders identifican correctamente la estructura Wyckoff pero entran demasiado pronto (cuando aún cae el precio) o demasiado tarde. Un «Giro ↑» tras una sacudida o un retroceso a VPOC/VWAP aporta una señal objetiva de que el control acaba de rotar.',
    ],
    formulaAndRules:
      'Giro ↑: tras presión bajista, vela alcista con cierre dominante y expansión de volumen que revierte el control inmediato. Giro ↓: patrón simétrico bajista tras presión alcista.',
    howToUseInTrading: [
      'Utiliza «Giro ↑» como confirmación adicional para validar el fin de un Spring o de un retroceso BUEC antes de pulsar comprar.',
      'Si estás largo en Fase E y surge un «Giro ↓» justo sobre una Zona de Liquidez o un objetivo P&F, úsalo como señal para ajustar el stop o tomar beneficios.',
      'Ignora los giros en medio de un rango estrecho sin volumen; prioriza exclusivamente los que aparecen en bordes estructurales.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — «Giro ↑» validando el suelo del Spring',
        scenario:
          'El precio cae durante 5 velas rojas bajo el soporte en 200 hasta 196,5. La sexta vela absorbe todo el rango anterior y cierra en 201,5 con etiqueta verde «Giro ↑».',
        reading:
          'Confirmación clara de cambio de control comprador justo al recuperar el Ice.',
        outcome:
          'Señala el inicio de la pierna alcista de Fase D hacia el Creek en 220.',
      },
      {
        title: 'Ejemplo 2 — «Giro ↓» en techo tras Buying Climax',
        scenario:
          'Tras una racha de 8 velas verdes, el precio marca un máximo con mecha superior larga y la vela siguiente envuelve a la baja imprimiendo «Giro ↓».',
        reading:
          'La oferta institucional acaba de tomar el mando en máximos.',
        outcome:
          'Permite asegurar ganancias antes del AR bajista que inaugura la Fase A.',
      },
    ],
    synergies:
      'Excelente aliado de las señales VSA (SOSbar/SOWbar), del SOT y de los niveles clave de Volume Profile.',
  },

  sot: {
    id: 'sot',
    title: 'SOT — Shortening of the Thrust (Acortamiento del Empuje)',
    shortTitle: 'SOT (Empuje)',
    categoryLabel: 'Agotamiento de Tendencia',
    code: 'SOT',
    source: 'Chip «SOT» (Ondas de Precio)',
    hoverSummary:
      'Detecta el agotamiento progresivo de una tendencia cuando 3 o más impulsos consecutivos logran cada vez menor avance neto de precio (línea punteada + etiqueta SOT verde o roja).',
    hoverQuickRule:
      'SOT verde bajo mínimos = se agota la fuerza vendedora (posible giro alcista). SOT rojo sobre máximos = se agota la fuerza compradora (posible giro bajista).',
    readingKeys: {
      alcista: 'SOT alcista (verde) tras 3 mínimos decrecientes cada vez más próximos entre sí, especialmente con divergencia en Weis Wave.',
      neutral: 'Acortamiento detectado pero aún sin ruptura de directriz ni CHoCH que confirme el giro.',
      alerta: 'SOT bajista (rojo) tras 3 máximos crecientes con progreso cada vez más pobre sobre resistencias.',
    },
    whatIsIt: [
      'El Shortening of the Thrust (SOT) o «Acortamiento del Empuje» es una de las herramientas más refinadas del método Wyckoff para anticipar que una tendencia o una pierna dentro de un rango está perdiendo combustible antes de que se produzca el giro visible.',
      'Se manifiesta cuando el precio realiza al menos tres impulsos consecutivos en la misma dirección, pero la distancia vertical ganada por el último empuje respecto al extremo anterior es significativamente menor que la ganada en los impulsos precedentes.',
    ],
    howItWorks: [
      'En Wyckoff Studio, cuando activas el chip «SOT», el motor analiza automáticamente los pivotes de las ondas del Weis Wave y traza una línea punteada conectando los extremos que pierden tracción, coronada por la etiqueta «SOT» (verde bajo mínimos para agotamiento bajista, roja sobre máximos para agotamiento alcista).',
      '¿Qué explica el SOT desde la lectura institucional? Si el mercado sigue haciendo nuevos máximos marginales pero con muy poco progreso y alto esfuerzo (o volumen menguante), significa que a ese nivel aparece una barrera creciente de oferta pasiva que absorbe la demanda — o viceversa en mínimos.',
    ],
    formulaAndRules:
      '3+ ondas consecutivas en la misma dirección donde el avance neto del último empuje (|Extremo_3 − Extremo_2|) es notablemente inferior al avance previo (|Extremo_2 − Extremo_1|).',
    howToUseInTrading: [
      'Un SOT es una señal de ALERTA TEMPRANA, no un gatillo ciego: espera siempre un CHoCH, una vela SOSbar/SOWbar o un «Giro ↑/↓» que confirme que el otro bando ha entrado.',
      'Si aparece SOT bajista mientras tienes una posición larga ganadora en Fase E, es una razón excelente para recoger parciales o estrechar el trailing stop.',
      'En canales con pendiente (ej. canal bajista de reacumulación), la aparición de un SOT en el suelo del canal suele ser el preludio inmediato de la rotura alcista.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — SOT bajista al final de una tendencia alcista',
        scenario:
          'El activo marca máximos en 100, luego 112 (+12), luego 119 (+7) y finalmente 121 (+2) con la etiqueta roja SOT.',
        reading:
          'Cada nuevo empuje avanza drásticamente menos pese al esfuerzo, mostrando absorción en techo.',
        outcome:
          'Al perder el último mínimo intermedio (CHoCH) se desencadena una caída rápida hasta 106.',
      },
      {
        title: 'Ejemplo 2 — SOT alcista preparando un giro desde soporte',
        scenario:
          'En caída, los mínimos pasan de 50 a 43 (−7), luego a 39 (−4) y finalmente a 38,2 (−0,8) imprimiendo etiqueta verde SOT.',
        reading:
          'La presión vendedora está exhausta; la siguiente onda alcista del Weis Wave supera en volumen a la bajista previa.',
        outcome:
          'Se forma un suelo sólido con cambio de carácter alcista.',
      },
    ],
    synergies:
      'Se calcula directamente sobre las ondas del Weis Wave y brilla especialmente junto a Canales con pendiente, CHoCH y Divergencias Esfuerzo/Resultado.',
  },

  volumen_climax: {
    id: 'volumen_climax',
    title: 'Panel de Volumen, Media Móvil 20 (MA20) y Barras de Clímax',
    shortTitle: 'Volumen y Clímax',
    categoryLabel: 'Subpanel de Esfuerzo',
    code: 'VOLUMEN · MA20',
    source: 'Subpanel Inferior #1',
    hoverSummary:
      'Representa el esfuerzo institucional en cada vela junto a su media móvil de 20 sesiones (línea gris). Las barras en color vivo brillante resaltan picos de Volumen Climático (≥ 1.8× MA20).',
    hoverQuickRule:
      'Volumen brillante (Clímax) = intervención masiva profesional (paradas SC/BC o roturas JAC/MSOW); volumen muy bajo bajo MA20 = falta de interés (ideal en Tests y BUEC).',
    readingKeys: {
      alcista: 'Volumen expansivo en impulsos alcistas/roturas del Creek y volumen seco (muy bajo MA20) en los retrocesos.',
      neutral: 'Volumen estable en torno a la MA20 sin extremos climáticos ni sequía clara.',
      alerta: 'Picos climáticos en máximos tras tendencia prolongada (BC) o volumen creciente en caídas perforando soportes.',
    },
    whatIsIt: [
      'El volumen es el combustible del análisis Wyckoff: representa el «Esfuerzo» en la 3ª Ley. Sin el volumen, una vela alcista de +3% no te dice si detrás hay una campaña institucional de millones o un rebote vacío de pocos participantes.',
      'El subpanel de Volumen muestra cada barra coloreada según el cierre de su vela, superpuesta con la Media Móvil de 20 sesiones (MA20, línea gris continua). Para facilitar la lectura visual inmediata, las velas con volumen normal aparecen semitransparentes, mientras que las barras de Clímax (volumen muy superior a la MA20) se iluminan en verde o rojo sólido.',
    ],
    howItWorks: [
      'La lectura del volumen depende radicalmente del contexto donde aparece:',
      '• En extremos tras una tendencia larga: un Clímax (barra brillante) suele indicar transferencia masiva de manos débiles a manos fuertes (SC en mínimos o BC en máximos), anticipando la parada de la tendencia (Fase A).',
      '• En roturas de límites del rango (Creek/Ice): volumen alto confirma intención real y absorción de órdenes contrarias (JAC / MSOW).',
      '• En retrocesos y tests (ST, Test de Spring/UTAD, BUEC, LPSY): queremos ver el volumen colapsando muy por debajo de la MA20, demostrando ausencia de contrapartida antes del despegue.',
    ],
    formulaAndRules:
      'MA20 = Media móvil simple del volumen de las últimas 20 velas. Clímax resaltado = volumen de la vela significativamente superior a MA20 (≥ 1.8×).',
    howToUseInTrading: [
      'Aplica la regla de oro de la Huella #5: compara el volumen promedio de la primera mitad del rango con la segunda; si cae progresivamente, favorece acumulación.',
      'En cada retroceso hacia un soporte o BUEC, comprueba que las barras de volumen queden claramente por debajo de la línea gris MA20.',
      'Si una rotura del Creek se produce con volumen por debajo de la MA20, desconfía: suele fallar y regresar al rango.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Barra roja brillante de Selling Climax seguida de Test seco',
        scenario:
          'Tras semanas cayendo, surge una barra roja brillante (3,2× MA20) con gran mecha inferior. Diez velas después, el precio vuelve a esa zona pero las barras de volumen quedan a la mitad de la MA20.',
        reading:
          'El clímax absorbió el pánico vendedor y el test seco confirma que ya no queda oferta dispuesta a vender abajo.',
        outcome:
          'Inicia la construcción de una acumulación con sesgo comprador.',
      },
      {
        title: 'Ejemplo 2 — Rotura fallida sin esfuerzo',
        scenario:
          'Un valor supera la resistencia de 120 pero la barra de volumen apenas alcanza el 65% de la MA20.',
        reading:
          'Divergencia de volumen en nivel clave: sin esfuerzo institucional real detrás de la rotura.',
        outcome:
          'Al día siguiente el precio reingresa bajo 120 atrapando a los compradores de roturas.',
      },
    ],
    synergies:
      'Es la base sobre la que se calculan las señales VSA, el Volume Profile, la Huella #5 y las ondas acumuladas del Weis Wave.',
  },

  weis_wave: {
    id: 'weis_wave',
    title: 'Indicador Weis Wave Volume (Volumen Acumulado por Ondas)',
    shortTitle: 'Weis Wave Volume',
    categoryLabel: 'Subpanel de Ondas',
    code: 'WEIS WAVE',
    source: 'Subpanel Inferior #2 (David Weis)',
    hoverSummary:
      'Agrupa las velas en ondas alcistas (verde) y bajistas (rojo) según el umbral de sensibilidad ATR, sumando el volumen total de cada onda y mostrando la cifra acumulada en cada pico.',
    hoverQuickRule:
      'Compara ondas sucesivas: impulsos con volumen acumulado creciente y retrocesos con volumen acumulado decreciente confirman salud tendencial; lo opuesto avisa de giro.',
    readingKeys: {
      alcista: 'Ondas verdes (alcistas) claramente mayores en volumen acumulado que las ondas rojas (retrocesos) dentro del rango o tendencia.',
      neutral: 'Ondas verdes y rojas con tamaños acumulados equilibrados sin dominio claro.',
      alerta: 'Ondas rojas dominando en volumen o gran onda verde que apenas consigue hacer avanzar el precio (absorción).',
    },
    whatIsIt: [
      'Desarrollado por David Weis (uno de los discípulos más célebres de la tradición Wyckoff), el Weis Wave resuelve la principal limitación del volumen barra a barra: en lugar de mirar velas sueltas con ruido, suma todo el volumen negociado durante cada impulso u onda completa de precio.',
      'El subpanel inferior dibuja histogramas crecientes en verde mientras dura una onda alcista y en rojo mientras dura una onda bajista, imprimiendo el volumen total acumulado encima de cada pico para que puedas comparar el esfuerzo de una onda frente a la anterior de un solo vistazo.',
    ],
    howItWorks: [
      'El control deslizante «Weis» de la barra superior ajusta la sensibilidad (múltiplo de ATR necesario para confirmar que una onda ha girado). Valores más bajos (0.8–1.3) detectan micro-ondas tácticas; valores intermedios/altos (1.6–2.8) filtran el ruido y muestran las ondas estructurales limpias.',
      'La aplicación de la 3ª Ley por ondas es extraordinariamente intuitiva:',
      '• Armonía alcista: onda verde grande que avanza mucho + siguiente onda roja pequeña que retrocede poco.',
      '• Divergencia bajista (absorción): onda verde ENORME en volumen acumulado que apenas logra superar el máximo de la onda anterior (mucho esfuerzo, poco resultado).',
      '• Secado de oferta (preparando despegue): sucesivas ondas rojas cada vez con menor volumen acumulado en la parte baja del rango.',
    ],
    formulaAndRules:
      'Giro de onda cuando el retroceso desde el extremo supera (Sensibilidad × ATR). Cada barra muestra el volumen acumulado desde el inicio de la onda activa. Alimenta automáticamente la Huella #6.',
    howToUseInTrading: [
      'Compara siempre las ondas dentro de un rango (Huella #6): si las ondas verdes superan en volumen a las rojas mientras el precio consolida, el dinero inteligente está acumulando.',
      'Al evaluar un BUEC o un Test de Spring, busca que la onda roja del retroceso tenga un volumen acumulado drásticamente menor que la onda verde del impulso anterior.',
      'Cuando veas una onda con volumen récord que no consigue romper el Creek o el Ice, prepárate para un giro en sentido contrario.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Secado progresivo de ondas bajistas antes del despegue',
        scenario:
          'Dentro de un rango de acumulación, tres ondas bajistas consecutivas acumulan 18M, 11M y finalmente solo 4,8M de volumen en el Test del Spring.',
        reading:
          'Reducción drástica de la presión vendedora onda tras onda, seguida de una onda verde expansiva de 24M rompiendo el Creek.',
        outcome:
          'Confirmación impecable de acumulación (Huella #6 = +1) que dispara una tendencia sostenida.',
      },
      {
        title: 'Ejemplo 2 — Esfuerzo enorme sin resultado en resistencia',
        scenario:
          'Una onda verde acumula 32M de volumen (la mayor del mes) pero solo logra avanzar un +1,2% sobre el techo previo y la siguiente onda roja de 28M devuelve todo el movimiento.',
        reading:
          'Absorción institucional clara en techo: mucho esfuerzo comprador frenado en seco por oferta oculta.',
        outcome:
          'Activa señal de distribución y precede a la ruptura del soporte.',
      },
    ],
    synergies:
      'Alimenta automáticamente la Huella #6 del panel derecho y sirve de motor base para detectar el SOT (Shortening of the Thrust).',
  },

  pnf_y_plan: {
    id: 'pnf_y_plan',
    title: 'Punto y Figura (P&F), Escenarios y Plan de Trading (Entrada / SL / TP1 / TP2)',
    shortTitle: 'P&F y Plan Trade',
    categoryLabel: 'Objetivos y Gestión de Riesgo',
    code: 'P&F · ESCENARIO · TRADE',
    source: 'Proyección P&F, Flechas y Overlay Trade',
    hoverSummary:
      'Proyecta objetivos de precio según la Ley de Causa y Efecto (líneas moradas P&F), dibuja la hipótesis del siguiente movimiento (Flecha de Escenario) y visualiza las zonas de Riesgo/Beneficio (Entrada, Stop Loss, TP1 y TP2).',
    hoverQuickRule:
      'Usa P&F para estimar el potencial del movimiento (objetivos Clásico y Moderado) y exige siempre al menos un ratio R:R ≥ 1:2 en el overlay de Trade.',
    readingKeys: {
      alcista: 'Proyección P&F alcista holgada con TP1 antes de la primera resistencia/liquidez y TP2 hacia el objetivo clásico.',
      neutral: 'Flecha de escenario trazada a la espera de gatillo: todavía sin confirmación de entrada.',
      alerta: 'Operación con Stop Loss mal ubicado (dentro del ruido del rango) o relación Riesgo:Beneficio inferior a 1:2.',
    },
    whatIsIt: [
      'Este bloque reúne las herramientas de ejecución y gestión monetaria del gráfico en Wyckoff Studio: las líneas moradas discontinuas de proyección de Punto y Figura (P&F), las Flechas de Escenario (⇢) y el Overlay visual de Trade (caja roja de riesgo entre ENTRADA y STOP LOSS, caja verde de beneficio hacia TP1 y TP2).',
      'El gráfico de Punto y Figura (accesible desde el botón «P&F») es el método original que usaba Richard Wyckoff para aplicar matemáticamente la 2ª Ley (Causa y Efecto): cuenta las columnas horizontales construidas dentro de una fase de acumulación o distribución para proyectar hasta dónde debería llegar la tendencia posterior.',
    ],
    howItWorks: [
      '• Líneas moradas P&F: muestran el Objetivo Moderado (conteo desde el punto de giro de Fase C) y el Objetivo Clásico (conteo completo desde la parada de Fase A). Son guías probabilísticas de recorrido, no garantías rígidas.',
      '• Flecha de Escenario (⇢): siguiendo la Parte 7 de la metodología («solo podemos plantear el siguiente movimiento, nunca más allá»), sirve para dejar trazada la hipótesis principal que esperas que haga el precio antes de actuar.',
      '• Overlay de Trade (ENTRADA, STOP LOSS, TP1, TP2): calcula automáticamente el tamaño exacto de posición según tu capital y porcentaje de riesgo (ej. 1%). La gestión recomendada en el estudio cierra el 50% en TP1 (Parcial + mover SL a Breakeven) y deja correr el resto hasta TP2 (Objetivo Final / P&F / Liquidez).',
    ],
    formulaAndRules:
      'Objetivo P&F = Precio base ± (Nº Columnas de Causa × Tamaño de Caja × Reversión). Tamaño de posición = (Capital × % Riesgo) / |Entrada − Stop Loss|.',
    howToUseInTrading: [
      'Antes de entrar en cualquier setup, proyecta el conteo P&F y activa el Overlay de Trade para comprobar visualmente si tu TP1 y TP2 justifican el riesgo asumido.',
      'Coloca siempre el Stop Loss en el punto técnico donde tu lectura Wyckoff quedaría invalidada (detrás del Spring/UTAD o detrás del Creek/Ice roto), nunca a una distancia arbitraria.',
      'Al alcanzar TP1, recoge el parcial (p. ej. 50%) y pasa el Stop Loss a Breakeven: eliminas el riesgo emocional y permites capturar las grandes tendencias de Fase E.',
    ],
    examples: [
      {
        title: 'Ejemplo 1 — Proyección P&F + Gestión en dos objetivos (TP1 / TP2)',
        scenario:
          'Tras una acumulación de 18 columnas en P&F (caja 0,50, reversión 3), el conteo proyecta un objetivo clásico +27 USD desde la base de 100 (TP2 ≈ 127).',
        reading:
          'Entrada en BUEC en 106, SL bajo el Creek en 102 (riesgo 4 USD), TP1 en zona de liquidez intermedia en 114 (R:R 1:2) y TP2 en 126 (R:R 1:5).',
        outcome:
          'Al tocar 114 se asegura el 50% con +2R y se sube SL a 106; el resto captura el tramo completo hasta 126.',
      },
      {
        title: 'Ejemplo 2 — Descartar una operación por falta de Causa',
        scenario:
          'Un setup de Fase D tiene buen aspecto técnico pero el conteo P&F y la siguiente Zona de Liquidez quedan a solo 1,1× la distancia del Stop Loss.',
        reading:
          'El Overlay de Trade muestra una caja verde apenas igual a la caja roja (R:R insuficiente).',
        outcome:
          'El trader descarta la entrada disciplinadamente y espera un activo con mayor causa acumulada.',
      },
    ],
    synergies:
      'Cierra el ciclo completo de Wyckoff Studio conectando el análisis de Fases, las Zonas de Liquidez, el Copiloto y el Diario de Operaciones.',
  },
};

export const WYCKOFF_GUIDE_ORDER: string[] = [
  'leyes_wyckoff',
  'fase_a',
  'fase_b',
  'fase_c',
  'fase_d',
  'fase_e',
  'rango_creek_ice',
  'canal_pendiente',
  'choch',
  'zona_liquidez',
  'volume_profile',
  'vwap',
  'vsa_signals',
  'bogomazov',
  'sot',
  'volumen_climax',
  'weis_wave',
  'pnf_y_plan',
];

export function getWyckoffGuideById(id: string): WyckoffGuideSection | undefined {
  return WYCKOFF_GUIDES[id];
}

/**
 * Resuelve cualquier etiqueta específica del gráfico Canvas o de la barra/leyenda
 * hacia una descripción exacta para la ventana hover + el ID del capítulo extenso.
 */
export function resolveWyckoffHoverHelp(
  kind: string,
  rawTag?: string
): WyckoffHoverDescriptor {
  const tag = (rawTag || '').trim();

  // 1. Eventos Wyckoff (35 etiquetas oficiales + alias generados por el Copiloto)
  if (kind === 'event') {
    const exactCase = WYCKOFF_EVENTS.find(
      (ev) => ev.tag === tag || ev.name === tag
    );
    const exact =
      exactCase ||
      WYCKOFF_EVENTS.find(
        (ev) =>
          ev.tag.toLowerCase() === tag.toLowerCase() ||
          ev.name.toLowerCase() === tag.toLowerCase()
      );
    const fuzzy =
      exact ||
      WYCKOFF_EVENTS.find(
        (ev) =>
          tag.toLowerCase().includes(ev.tag.toLowerCase()) ||
          ev.tag.toLowerCase().includes(tag.toLowerCase())
      );

    let guideId = 'fase_c';
    if (fuzzy) {
      if (fuzzy.phase === 'A') guideId = 'fase_a';
      else if (fuzzy.phase === 'B') guideId = 'fase_b';
      else if (fuzzy.phase === 'C') guideId = 'fase_c';
      else if (fuzzy.phase === 'D') guideId = 'fase_d';
      else if (fuzzy.phase === 'E') guideId = 'fase_e';
      else if (/sot/i.test(fuzzy.tag)) guideId = 'sot';
      else guideId = 'choch';
    } else if (/(ps|psy|sc|bc|ar|st|exhaustion)/i.test(tag)) {
      guideId = 'fase_a';
    } else if (/(ua|ut\b|msow|msos|in b)/i.test(tag)) {
      guideId = 'fase_b';
    } else if (/(spring|shakeout|utad|test)/i.test(tag)) {
      guideId = 'fase_c';
    } else if (/(jac|buec|bu\b|fti|lps|lpsy|msow|sos)/i.test(tag)) {
      guideId = 'fase_d';
    } else if (/sot/i.test(tag)) {
      guideId = 'sot';
    } else if (/(choch|fallo)/i.test(tag)) {
      guideId = 'choch';
    }

    const parentGuide = WYCKOFF_GUIDES[guideId] || WYCKOFF_GUIDES.fase_c;
    const title = fuzzy ? `${fuzzy.tag} — ${fuzzy.name}` : `Evento Wyckoff: ${tag || 'Etiqueta'}`;
    const summary = fuzzy
      ? `${fuzzy.desc} Forma parte de ${parentGuide.shortTitle} dentro de la secuencia institucional de Wyckoff.`
      : parentGuide.hoverSummary;

    return {
      guideId,
      title,
      categoryLabel: fuzzy ? `Evento Wyckoff · Fase ${fuzzy.phase}` : 'Evento Wyckoff',
      badge: tag || fuzzy?.tag || 'EVENTO',
      summary,
      quickRule: parentGuide.hoverQuickRule,
      source: parentGuide.source,
    };
  }

  // 2. Separadores de Fase (Fase A..E)
  if (kind === 'phase') {
    const upper = tag.toUpperCase();
    const guideId = upper.includes('A')
      ? 'fase_a'
      : upper.includes('B')
      ? 'fase_b'
      : upper.includes('C')
      ? 'fase_c'
      : upper.includes('D')
      ? 'fase_d'
      : 'fase_e';
    const g = WYCKOFF_GUIDES[guideId];
    return {
      guideId,
      title: g.title,
      categoryLabel: 'Separador de Fase',
      badge: tag || g.code,
      summary: g.hoverSummary,
      quickRule: g.hoverQuickRule,
      source: g.source,
    };
  }

  // 3. Elementos específicos del Volume Profile
  if (kind === 'vpoc') {
    const g = WYCKOFF_GUIDES.volume_profile;
    return {
      guideId: g.id,
      title: 'VPOC — Volume Point of Control',
      categoryLabel: 'Volume Profile',
      badge: 'VPOC',
      summary:
        'Nivel de precio con mayor volumen acumulado dentro del rango activo (línea roja). Es el precio de máximo consenso institucional y actúa como imán, soporte o resistencia principal.',
      quickRule:
        'Precio aceptado encima del VPOC favorece compras; rechazado debajo favorece ventas. Fíjate si el VPOC se sitúa en la parte baja (acumulación) o alta (distribución) del rango.',
      source: g.source,
    };
  }
  if (kind === 'vah' || kind === 'val') {
    const g = WYCKOFF_GUIDES.volume_profile;
    const isVah = kind === 'vah';
    return {
      guideId: g.id,
      title: isVah ? 'VAH — Value Area High' : 'VAL — Value Area Low',
      categoryLabel: 'Volume Profile (70% Área de Valor)',
      badge: isVah ? 'VAH' : 'VAL',
      summary: isVah
        ? 'Límite superior del Área de Valor que concentra el 70% del volumen negociado. Suele confluir con el Creek y funcionar como resistencia o soporte tras rotura (BUEC).'
        : 'Límite inferior del Área de Valor que concentra el 70% del volumen negociado. Suele confluir con el Ice y servir como zona de soporte o referencia en tests de caída (LPSY).',
      quickRule: g.hoverQuickRule,
      source: g.source,
    };
  }
  if (kind === 'volume_profile') {
    const g = WYCKOFF_GUIDES.volume_profile;
    return {
      guideId: g.id,
      title: tag || g.title,
      categoryLabel: g.categoryLabel,
      badge: 'VP',
      summary: g.hoverSummary,
      quickRule: g.hoverQuickRule,
      source: g.source,
    };
  }

  // 4. Rango / Creek / Ice / Equilibrio
  if (kind === 'creek' || kind === 'ice' || kind === 'range_mid' || kind === 'range') {
    const g = WYCKOFF_GUIDES.rango_creek_ice;
    if (kind === 'creek') {
      return {
        guideId: g.id,
        title: 'Creek / Resistencia del Rango',
        categoryLabel: 'Estructura de Rango',
        badge: 'CREEK',
        summary:
          'Límite superior del rango Wyckoff (zona de oferta). En acumulación debe ser superado con impulso y volumen (Jump Across the Creek) y luego testeado desde arriba (BUEC); en distribución suele sufrir barridos (UT/UTAD).',
        quickRule:
          'No compres justo contra el Creek; espera la rotura limpia (JAC) + retroceso seco (BUEC) o un UTAD para escenarios cortos.',
        source: g.source,
      };
    }
    if (kind === 'ice') {
      return {
        guideId: g.id,
        title: 'Ice / Soporte del Rango',
        categoryLabel: 'Estructura de Rango',
        badge: 'ICE',
        summary:
          'Límite inferior del rango Wyckoff (zona de demanda). En acumulación es el nivel que se perfora brevemente en el Spring para barrer stops antes de girar al alza; en distribución su rotura (MSOW / Fall Through the Ice) inicia la caída.',
        quickRule:
          'Observa la reacción al perder el Ice: recuperación rápida con cierre dentro sugiere Spring; cierre débil y rebote sin volumen sugiere MSOW + LPSY.',
        source: g.source,
      };
    }
    return {
      guideId: g.id,
      title: kind === 'range_mid' ? 'Línea Media del Rango (50% Equilibrio)' : g.title,
      categoryLabel: g.categoryLabel,
      badge: kind === 'range_mid' ? '50%' : 'RANGO',
      summary:
        kind === 'range_mid'
          ? 'Punto de equilibrio central del rango horizontal. Divide la mitad compradora de la vendedora y sirve como nivel de invalidación cuando un retroceso post-rotura profundiza demasiado.'
          : g.hoverSummary,
      quickRule: g.hoverQuickRule,
      source: g.source,
    };
  }

  // 5. Señales VSA específicas
  if (kind === 'sosbar') {
    const g = WYCKOFF_GUIDES.vsa_signals;
    return {
      guideId: g.id,
      title: 'SOSbar (▲ SOSb) — Vela de Signo de Fortaleza',
      categoryLabel: 'Señal VSA · Demanda',
      badge: '▲ SOSb',
      summary:
        'Vela alcista de rango amplio, cierre cerca del máximo y volumen superior a la media (resaltada con borde blanco). Confirma entrada agresiva de demanda institucional en armonía Esfuerzo/Resultado.',
      quickRule:
        'Gatillo alcista de alta calidad cuando aparece tras un Spring, un Test con No Supply o sobre el borde del Creek (BUEC).',
      source: g.source,
    };
  }
  if (kind === 'sowbar') {
    const g = WYCKOFF_GUIDES.vsa_signals;
    return {
      guideId: g.id,
      title: 'SOWbar (▼ SOWb) — Vela de Signo de Debilidad',
      categoryLabel: 'Señal VSA · Oferta',
      badge: '▼ SOWb',
      summary:
        'Vela bajista de rango amplio, cierre cerca del mínimo y volumen superior a la media (resaltada con borde blanco). Confirma presión vendedora profesional decidida en armonía bajista.',
      quickRule:
        'Gatillo bajista sólido tras un UTAD, un Test con No Demand o al romper el Ice hacia la Fase D/E.',
      source: g.source,
    };
  }
  if (kind === 'no_supply') {
    const g = WYCKOFF_GUIDES.vsa_signals;
    return {
      guideId: g.id,
      title: 'No Supply (● NS) — Falta de Oferta',
      categoryLabel: 'Señal VSA · Test Alcista',
      badge: '● NS',
      summary:
        'Vela bajista de rango estrecho con volumen inferior a las dos velas previas y a la MA20. Indica que los vendedores se han retirado en esa zona de soporte.',
      quickRule:
        'Requiere confirmación de la vela siguiente cerrando por encima de su máximo; señal estrella en el Test del Spring y en el BUEC.',
      source: g.source,
    };
  }
  if (kind === 'no_demand') {
    const g = WYCKOFF_GUIDES.vsa_signals;
    return {
      guideId: g.id,
      title: 'No Demand (● ND) — Falta de Demanda',
      categoryLabel: 'Señal VSA · Test Bajista',
      badge: '● ND',
      summary:
        'Vela alcista de rango estrecho con volumen decreciente inferior a las dos velas anteriores. Delata ausencia de interés comprador en una zona de resistencia.',
      quickRule:
        'Se confirma si la siguiente vela rompe a la baja su mínimo; muy fiable en el Test del UTAD y en el LPSY.',
      source: g.source,
    };
  }
  if (kind === 'effort_divergence') {
    const g = WYCKOFF_GUIDES.vsa_signals;
    return {
      guideId: g.id,
      title: 'Divergencia Esfuerzo / Resultado (● Div. E/R)',
      categoryLabel: 'Señal VSA · 3ª Ley Wyckoff',
      badge: '● Div. E/R',
      summary:
        'Punto morado que marca una vela con volumen anormalmente alto pero muy poco desplazamiento neto del precio. Revela absorción institucional oculta frenando el movimiento actual.',
      quickRule:
        'Cuando aparece contra un soporte o resistencia clave, alerta de que la tendencia inmediata está chocando contra una barrera profesional.',
      source: g.source,
    };
  }

  // 6. Bogomazov, SOT, VWAP, Volumen, Weis Wave, P&F, Trade Overlay, Dibujos
  const directMap: Record<string, { guideId: string; title?: string; badge?: string; summary?: string }> = {
    vsa_signals: { guideId: 'vsa_signals' },
    bogomazov: {
      guideId: 'bogomazov',
      title: tag ? `Giro de Control Bogomazov (${tag})` : undefined,
      badge: tag || 'GIRO',
    },
    sot: { guideId: 'sot', badge: 'SOT' },
    vwap: { guideId: 'vwap', badge: 'VWAP' },
    channel: { guideId: 'canal_pendiente', badge: 'CANAL' },
    trendline: {
      guideId: 'canal_pendiente',
      title: 'Línea de Tendencia / Directriz',
      badge: 'LÍNEA',
    },
    hline: {
      guideId: 'rango_creek_ice',
      title: tag ? `Nivel Horizontal: ${tag}` : 'Nivel Horizontal Clave',
      badge: 'NIVEL',
      summary:
        'Referencia horizontal trazada manualmente sobre un nivel estructural relevante (Creek, Ice, VPOC, soporte o resistencia de marco superior).',
    },
    choch: { guideId: 'choch', badge: 'CHoCH' },
    liquidity: {
      guideId: 'zona_liquidez',
      title: tag || 'Zona de Liquidez Institucional',
      badge: tag.startsWith('×') ? '× LIQ' : '+ LIQ',
    },
    scenario: {
      guideId: 'pnf_y_plan',
      title: 'Flecha de Escenario Probable',
      badge: 'ESCENARIO',
      summary:
        'Proyección visual del siguiente movimiento más probable según tu lectura actual de fase y contexto (Parte 7 de la metodología Wyckoff).',
    },
    pnf: {
      guideId: 'pnf_y_plan',
      title: tag ? `Proyección Punto y Figura (${tag})` : 'Objetivo de Punto y Figura (P&F)',
      badge: 'P&F',
      summary:
        'Objetivo de precio calculado mediante el conteo horizontal de columnas de Punto y Figura (2ª Ley de Wyckoff: Causa y Efecto).',
    },
    trade_overlay: {
      guideId: 'pnf_y_plan',
      title: tag ? `Plan de Trading — ${tag}` : 'Overlay de Plan de Trading (Entrada / SL / TP)',
      badge: 'TRADE',
      summary:
        'Visualiza tu zona de riesgo (roja, entre Entrada y Stop Loss) frente a la zona de objetivo (verde, hacia TP1 parcial + Breakeven y TP2 objetivo final).',
    },
    volume_pane: { guideId: 'volumen_climax', badge: 'VOLUMEN' },
    weis_wave: { guideId: 'weis_wave', badge: 'WEIS WAVE' },
    clean_levels: {
      guideId: 'rango_creek_ice',
      title: 'Modo «Solo Niveles»',
      badge: 'LIMPIO',
      summary:
        'Oculta temporalmente etiquetas VSA, eventos y cajas secundarias para dejar únicamente la acción del precio y los niveles estructurales clave (Rango, Canal y Niveles horizontales).',
    },
  };

  const mapped = directMap[kind];
  const g = WYCKOFF_GUIDES[mapped?.guideId || 'leyes_wyckoff'] || WYCKOFF_GUIDES.leyes_wyckoff;
  return {
    guideId: g.id,
    title: mapped?.title || g.title,
    categoryLabel: g.categoryLabel,
    badge: mapped?.badge || g.code,
    summary: mapped?.summary || g.hoverSummary,
    quickRule: g.hoverQuickRule,
    source: g.source,
  };
}

export function buildWyckoffMarkdownDocument(): string {
  const lines: string[] = [
    '# Guía Completa de la Metodología Wyckoff — Wyckoff Studio',
    '',
    'Informe de referencia didáctico y operativo sobre las leyes, fases (A–E), eventos, estructuras, señales VSA e indicadores institucionales integrados en el módulo **Wyckoff Studio** de Meridian Wyckoff.',
    '',
    '---',
    '',
  ];

  for (const id of WYCKOFF_GUIDE_ORDER) {
    const guide = WYCKOFF_GUIDES[id];
    if (!guide) continue;

    lines.push(`## ${guide.title}`);
    lines.push(
      `**Categoría:** ${guide.categoryLabel} · **Referencia:** \`${guide.code}\` · **Fuente:** ${guide.source}`
    );
    lines.push('');
    lines.push('### Qué es y qué representa');
    for (const p of guide.whatIsIt) {
      lines.push(p);
      lines.push('');
    }
    lines.push('### Mecánica e interpretación en el gráfico');
    for (const p of guide.howItWorks) {
      lines.push(p);
      lines.push('');
    }
    lines.push(`**Regla / Fórmula clave:** ${guide.formulaAndRules}`);
    lines.push('');
    lines.push('### Claves de lectura rápida');
    lines.push(`- **ESCENARIO ALCISTA / CONFIRMACIÓN:** ${guide.readingKeys.alcista}`);
    lines.push(`- **TRANSICIÓN / EQUILIBRIO:** ${guide.readingKeys.neutral}`);
    lines.push(`- **ALERTA / ESCENARIO BAJISTA:** ${guide.readingKeys.alerta}`);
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
      lines.push(`- **Lectura en el gráfico:** ${ex.reading}`);
      lines.push(`- **Desenlace:** ${ex.outcome}`);
      lines.push('');
    }
    lines.push(`**Sinergias en Wyckoff Studio:** ${guide.synergies}`);
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
