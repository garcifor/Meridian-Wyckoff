import type { WyckoffEventCode, WyckoffPhase } from './types';

export const WYCKOFF_SECTION_HELP = {
  overview: {
    title: '¿Qué indica la estructura y la confianza?',
    body: 'Wyckoff clasifica el mercado en 4 grandes estados: Acumulación (manos fuertes comprando en suelo), Tendencia alcista o Markup (subida), Distribución (manos fuertes vendiendo en techo) y Tendencia bajista o Markdown (caída). La confianza (%) mide cuántas señales coinciden (contexto previo, rango claro, eventos y volumen). Por debajo de 55 % conviene ser más prudente.',
  },
  phases: {
    title: '¿Qué ocurre en cada una de las 5 Fases (A → E)?',
    items: [
      {
        code: 'Fase A',
        text: 'Frenazo de la tendencia anterior (Clímax SC/BC y primer rebote AR). Solo sirve para detectar que algo está cambiando; aún no se opera.',
      },
      {
        code: 'Fase B',
        text: 'Movimiento lateral donde las instituciones acumulan o distribuyen posiciones (construyen la «causa»). Suele haber trampas y ruido; es fase de observación.',
      },
      {
        code: 'Fase C',
        text: 'Prueba decisiva o sacudida (Spring en suelo o UTAD en techo) para expulsar a los débiles. Es la primera zona clásica de entrada/salida con mejor relación riesgo/beneficio.',
      },
      {
        code: 'Fase D',
        text: 'El precio rompe el rango con fuerza (SOS alcista o SOW bajista) y suele hacer un apoyo ordenado (LPS o LPSY). Es la segunda zona operativa, más confirmada.',
      },
      {
        code: 'Fase E',
        text: 'Tendencia ya desatada fuera del rango. Conviene dejar correr ganancias y evitar entrar tarde persiguiendo el precio.',
      },
    ],
  },
  lawSupplyDemand: {
    title: '¿Cómo leer la Ley de Oferta y Demanda?',
    body: 'Compara el volumen movido en las velas alcistas frente a las bajistas en las últimas 15 sesiones. Un ratio superior a 1,25x indica que entra más dinero cuando sube (demanda dominante); por debajo de 0,80x indica mayor presión vendedora (oferta dominante).',
  },
  lawCauseEffect: {
    title: '¿Cómo leer la Ley de Causa y Efecto?',
    body: 'Todo gran movimiento (efecto) necesita antes una preparación lateral (causa). Cuantas más velas dure el rango y más amplio sea, mayor suele ser el recorrido potencial cuando rompa. La proyección orientativa suma la altura del rango desde el nivel de ruptura.',
  },
  lawEffortResult: {
    title: '¿Cómo leer la Ley de Esfuerzo y Resultado?',
    body: 'El volumen es el «esfuerzo» y el desplazamiento de la vela es el «resultado». Si hay mucho volumen pero la vela apenas avanza o deja mecha larga, hay absorción institucional (alguien grande está frenando el movimiento). Si el volumen se seca en un retroceso, suele indicar que ya no queda presión contraria.',
  },
  operatingZones: {
    title: '¿Qué son estas zonas de gestión del riesgo?',
    body: 'La Zona de vigilancia marca dónde el método Wyckoff busca mejor precio (cerca del soporte/Spring o del apoyo LPS en el techo roto). La Invalidación estructural es el precio que demostraría que el análisis falló (referencia para Stop Loss). El Ratio R/B indica cuánto podrías ganar por cada 1 € arriesgado (lo ideal es ≥ 1 : 2).',
  },
  eventsGuide: {
    title: 'Diccionario rápido de siglas Wyckoff',
    body: 'Cada etiqueta sobre el gráfico señala un hito concreto de la estructura institucional:',
  },
  recommendation: {
    title: '¿Cómo se calcula esta recomendación?',
    body: 'Combina la estructura detectada, la fase actual (A–E), la distancia del precio actual a la zona operativa (Fase C/D), el balance de volumen y el ratio Riesgo/Beneficio. Prioriza entradas en Fase C/D cerca de soporte o LPS y salidas/protección en distribución o pérdida de soporte.',
  },
} as const;

export const WYCKOFF_EVENT_GLOSSARY: Record<
  WyckoffEventCode,
  { name: string; meaning: string }
> = {
  PS: {
    name: 'Soporte Preliminar',
    meaning: 'Primeras compras fuertes intentando frenar una caída (antes del mínimo definitivo).',
  },
  SC: {
    name: 'Clímax de Venta',
    meaning: 'Caída brusca con pánico y volumen muy alto donde las instituciones absorben ventas.',
  },
  PSY: {
    name: 'Oferta Preliminar',
    meaning: 'Primeras ventas institucionales frenando una subida prolongada.',
  },
  BC: {
    name: 'Clímax de Compra',
    meaning: 'Subida eufórica con gran volumen donde las manos fuertes aprovechan para vender.',
  },
  AR: {
    name: 'Rally / Reacción Automática',
    meaning: 'Movimiento brusco contrario al clímax que fija el otro extremo del rango lateral.',
  },
  ST: {
    name: 'Test Secundario',
    meaning: 'Vuelta al extremo del clímax con menos volumen, confirmando el inicio del rango (Fase B).',
  },
  Spring: {
    name: 'Spring / Sacudida',
    meaning: 'Falsa ruptura por debajo del soporte que recupera rápido: clásica señal alcista de Fase C.',
  },
  UTAD: {
    name: 'Trampa Alcista (UTAD)',
    meaning: 'Falsa ruptura por encima de la resistencia seguida de rechazo: clásica señal bajista de Fase C.',
  },
  Test: {
    name: 'Test de confirmación',
    meaning: 'Prueba posterior al Spring o UTAD con volumen bajo confirmando el giro.',
  },
  SOS: {
    name: 'Señal de Fortaleza (SOS)',
    meaning: 'Ruptura decidida por encima de la resistencia (Creek) con fuerza compradora (Fase D).',
  },
  SOW: {
    name: 'Señal de Debilidad (SOW)',
    meaning: 'Ruptura decidida por debajo del soporte con fuerza vendedora (Fase D).',
  },
  LPS: {
    name: 'Último Punto de Soporte',
    meaning: 'Retroceso ordenado sobre el techo roto (ahora soporte); zona habitual de entrada alcista.',
  },
  LPSY: {
    name: 'Último Punto de Oferta',
    meaning: 'Rebote débil que choca contra el soporte perdido; zona habitual de salida o venta.',
  },
};

export const WYCKOFF_PHASE_DESCRIPTIONS: Record<WyckoffPhase, string> = {
  A: 'Parada de la tendencia previa (aún sin confirmación para entrar).',
  B: 'Construcción lateral de la causa (fase de observación paciente).',
  C: 'Sacudida / Test decisivo (primera oportunidad operativa).',
  D: 'Ruptura confirmada del rango y apoyo (segunda oportunidad operativa).',
  E: 'Tendencia activa fuera del rango (gestionar posición, no perseguir).',
  'N/A': 'Sin estructura Wyckoff definida en este marco temporal.',
};
