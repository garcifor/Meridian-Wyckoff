import type {
  WyckoffBias,
  WyckoffDrawingTool,
  WyckoffEventMeta,
  WyckoffPhaseLetter,
  WyckoffStructureType,
} from '../types';

export const WYCKOFF_EVENTS: WyckoffEventMeta[] = [
  // Fase A: Parada de la tendencia previa
  { tag: 'PS', name: 'Preliminary Support', phase: 'A', side: 'bull', desc: 'Primer intento de frenar la caída; alerta temprana de parada.' },
  { tag: 'PSY', name: 'Preliminary Supply', phase: 'A', side: 'bear', desc: 'Primer intento de frenar la subida; alerta temprana de techo.' },
  { tag: 'SC', name: 'Selling Climax', phase: 'A', side: 'bull', desc: 'Acción climática de ventas que detiene la caída y marca el soporte.' },
  { tag: 'BC', name: 'Buying Climax', phase: 'A', side: 'bear', desc: 'Acción climática de compras que detiene la subida y marca la resistencia.' },
  { tag: 'Selling Exhaustion', name: 'Selling Exhaustion', phase: 'A', side: 'bull', desc: 'Parada bajista por agotamiento sin volumen climático.' },
  { tag: 'Buying Exhaustion', name: 'Buying Exhaustion', phase: 'A', side: 'bear', desc: 'Parada alcista por agotamiento sin volumen climático.' },
  { tag: 'AR', name: 'Automatic Rally / Reaction', phase: 'A', side: 'neutral', desc: 'Primer CHoCH: reacción opuesta que delimita el extremo contrario del rango.' },
  { tag: 'ST', name: 'Secondary Test', phase: 'A', side: 'neutral', desc: 'Test al clímax con menor volumen y rango; cierra Fase A e inicia Fase B.' },

  // Fase B: Construcción de la causa
  { tag: 'ST in B', name: 'Secondary Test in B', phase: 'B', side: 'neutral', desc: 'Test neutral en Fase B durante la construcción de la causa.' },
  { tag: 'UA', name: 'Upthrust Action', phase: 'B', side: 'bull', desc: 'Test sobre resistencia en acumulación; sugiere fortaleza de fondo.' },
  { tag: 'UT', name: 'Upthrust', phase: 'B', side: 'bear', desc: 'Test sobre resistencia en distribución; captura liquidez arriba.' },
  { tag: 'ST as SOW', name: 'ST as Sign of Weakness', phase: 'B', side: 'bear', desc: 'Test bajo el soporte en acumulación; debilidad momentánea.' },
  { tag: 'mSOW', name: 'minor Sign of Weakness', phase: 'B', side: 'bear', desc: 'Muestra de debilidad menor en rango distributivo.' },
  { tag: 'mSOS', name: 'minor Sign of Strength', phase: 'B', side: 'bull', desc: 'Muestra de fortaleza menor sin romper definitivamente el Creek.' },

  // Fase C: Test / Sacudida
  { tag: 'Spring #1 (TSO)', name: 'Terminal Shakeout', phase: 'C', side: 'bull', desc: 'Sacudida bajista profunda con alto volumen; requiere test exitoso.' },
  { tag: 'Spring #2', name: 'Spring #2', phase: 'C', side: 'bull', desc: 'Penetración moderada con volumen moderado; requiere test de confirmación.' },
  { tag: 'Spring #3', name: 'Spring #3', phase: 'C', side: 'bull', desc: 'Penetración leve y volumen seco (agotamiento de oferta); operable directo.' },
  { tag: 'minor Spring', name: 'minor Spring', phase: 'C', side: 'bull', desc: 'Sacudida a mínimos internos del rango; denota gran fortaleza.' },
  { tag: 'UTAD', name: 'Upthrust After Distribution', phase: 'C', side: 'bear', desc: 'Sacudida alcista terminal en Fase C que origina la rotura bajista.' },
  { tag: 'minor UTAD', name: 'minor UTAD', phase: 'C', side: 'bear', desc: 'Sacudida a máximos internos; denota fuerte control vendedor.' },
  { tag: 'Test', name: 'Test de Sacudida', phase: 'C', side: 'neutral', desc: 'Visita con rango estrecho y bajo volumen tras Spring/UTAD sin nuevo extremo.' },

  // Fase D: Tendencia dentro del rango
  { tag: 'SOS / JAC', name: 'Jump Across the Creek', phase: 'D', side: 'bull', desc: 'Rotura alcista efectiva del Creek con rango amplio y volumen.' },
  { tag: 'MSOW', name: 'Major Sign of Weakness', phase: 'D', side: 'bear', desc: 'Rotura bajista efectiva del ICE con fuerte momentum vendedor.' },
  { tag: 'BU / BUEC', name: 'Back Up to Edge of Creek', phase: 'D', side: 'bull', desc: 'Confirmación tras rotura alcista sin reingreso y con bajo volumen.' },
  { tag: 'FTI / LPSY', name: 'Fall Through the Ice / LPSY', phase: 'D', side: 'bear', desc: 'Confirmación tras rotura bajista al ICE roto con falta de demanda.' },
  { tag: 'LPS', name: 'Last Point of Support', phase: 'D', side: 'bull', desc: 'Último punto de apoyo de la demanda (mínimo creciente).' },
  { tag: 'LPSY', name: 'Last Point of Supply', phase: 'D', side: 'bear', desc: 'Último punto de apoyo de la oferta (máximo decreciente).' },

  // Fase E y Contexto Avanzado
  { tag: 'SOS', name: 'Sign of Strength (Fase E)', phase: 'E', side: 'bull', desc: 'Impulso alcista en tendencia fuera del rango.' },
  { tag: 'SOW', name: 'Sign of Weakness (Fase E)', phase: 'E', side: 'bear', desc: 'Impulso bajista en tendencia fuera del rango.' },
  { tag: 'Ordinary Shakeout', name: 'Ordinary Shakeout', phase: 'E', side: 'bull', desc: 'Sacudida rápida en mitad de tendencia alcista (reacumulación).' },
  { tag: 'Ordinary Upthrust', name: 'Ordinary Upthrust', phase: 'E', side: 'bear', desc: 'Sacudida rápida en mitad de tendencia bajista (redistribución).' },
  { tag: 'CHoCH', name: 'Change of Character', phase: 'CTX', side: 'neutral', desc: 'Cambio de carácter: tendencia ↔ rango.' },
  { tag: 'SOT', name: 'Shortening of the Thrust', phase: 'CTX', side: 'neutral', desc: 'Acortamiento del empuje (3+ impulsos perdiendo progreso).' },
  { tag: 'Fallo Estructural (Fortaleza)', name: 'Fallo Estructural (+)', phase: 'CTX', side: 'bull', desc: 'El precio no logra alcanzar la parte baja de la estructura.' },
  { tag: 'Fallo Estructural (Debilidad)', name: 'Fallo Estructural (-)', phase: 'CTX', side: 'bear', desc: 'El precio no logra alcanzar la parte alta de la estructura.' },
];

export const TOOL_HINTS: Record<WyckoffDrawingTool, string> = {
  cursor: '',
  range: 'Rango Horizontal: haz clic en un extremo (Creek/Ice) y arrastra hasta el extremo opuesto.',
  channel: 'Estructura con Pendiente: marca dos puntos para definir la inclinación del canal.',
  phase: 'Separador de Fase: haz clic sobre la vela donde comienza la fase seleccionada.',
  event: 'Etiquetar Evento: haz clic en una vela para estampar el evento Wyckoff elegido.',
  choch: 'Caja CHoCH: arrastra para enmarcar el cambio de carácter (Tendencia ↔ Rango).',
  liquidity: 'Zona de Liquidez: arrastra sobre máximos/mínimos relevantes. Haz clic luego en Cursor para alternar + / ×.',
  hline: 'Nivel Horizontal: haz clic en el precio donde quieres trazar el nivel.',
  trendline: 'Línea de Tendencia / SOT: marca punto inicial y punto final.',
  scenario: 'Flecha de Escenario: dibuja el siguiente movimiento más probable (Parte 7).',
};

export const PHASE_ROADMAPS: Record<WyckoffPhaseLetter, { title: string; steps: Array<{ label: string; text: string }> }> = {
  A: {
    title: 'Fase A — Parada de la Tendencia Previa',
    steps: [
      { label: 'Objetivo:', text: 'Confirmar el 1er CHoCH (PS/PSY → SC/BC → AR → ST) que pasa de tendencia a rango.' },
      { label: 'Gestión:', text: 'Excelente zona para tomar beneficios de posiciones previas.' },
      { label: 'Precaución:', text: 'No buscar nuevas entradas tendenciales todavía; la incertidumbre es total hasta ver desarrollo de Fase B.' },
    ],
  },
  B: {
    title: 'Fase B — Construcción de la Causa',
    steps: [
      { label: 'Objetivo:', text: 'Acumulación o distribución de stock. Generalmente debe durar más que Fase A y C.' },
      { label: 'Qué observar:', text: 'Volumen decreciente (absorción) vs volumen alto/picos (distribución), tests UA/UT o ST as SOW/mSOW.' },
      { label: 'Siguiente paso:', text: 'Esperar al precio en los extremos de la estructura para evaluar potencial sacudida en Fase C.' },
    ],
  },
  C: {
    title: 'Fase C — Test / Sacudida (Mejor R:R)',
    steps: [
      { label: 'Evento Dominante:', text: 'Spring/Shakeout (alcista) o UTAD (bajista), o bien LPS/LPSY si no alcanza el extremo.' },
      { label: 'Posición Primaria #1:', text: 'Directa solo en Spring #3 / UT sin volumen; ideal esperar Test de la sacudida sin nuevo extremo y bajo volumen.' },
      { label: 'Confirmación:', text: 'Exigir respuesta impulsiva (SOSbar/SOWbar) hacia el extremo opuesto del rango.' },
    ],
  },
  D: {
    title: 'Fase D — Tendencia dentro del Rango y Rotura',
    steps: [
      { label: 'Evento clave:', text: 'Rotura efectiva del Creek (JAC/MSOS) o del ICE (MSOW) con rango amplio y volumen (2º CHoCH).' },
      { label: 'Regla del libro:', text: 'No operar la rotura; esperar el Test de Confirmación (BUEC / FTI-LPSY) con bajo volumen y sin reingreso al rango.' },
      { label: 'Posición favorita:', text: 'Entrada en BUEC/LPSY en confluencia con VPOC/VWAP.' },
    ],
  },
  E: {
    title: 'Fase E — Tendencia Fuera del Rango',
    steps: [
      { label: 'Control confirmado:', text: 'Operar exclusivamente a favor de la última acumulación o distribución.' },
      { label: 'Posiciones Primarias:', text: 'Velas SOSbar/SOWbar, estructuras menores de reacumulación/redistribución, o sacudidas Ordinary Shakeout/Upthrust.' },
      { label: 'Salida:', text: 'Vigilar eventos climáticos, zonas de liquidez de marco superior o inicio de nueva Fase A.' },
    ],
  },
};

export const SETUP_OPTIONS = [
  'Fase C - En la sacudida (Spring #3 / UT sin vol)',
  'Fase C - En el test de la sacudida',
  'Fase D - Movimiento tendencial en rango',
  'Fase D - Test tras la rotura (BUEC / LPSY)',
  'Fase E - Test / Estructura menor / Ordinary',
] as const;

export const SETUP_RULES: Record<string, string> = {
  'Fase C - En la sacudida (Spring #3 / UT sin vol)':
    'Gatillo: Solo si la sacudida ocurre con volumen bajo (Spring #3 / UT seco). Stop Loss: Al otro lado del extremo del Spring/UTAD. Máximo R:R, menor confirmación.',
  'Fase C - En el test de la sacudida':
    'Gatillo: Vela de test (No Supply/No Demand) que NO hace nuevo extremo + SOSbar/SOWbar. Stop Loss: Bajo la SOSbar o bajo el mínimo del Spring (inverso en cortos).',
  'Fase D - Movimiento tendencial en rango':
    'Gatillo: SOSbar/SOWbar, estructura menor en temporalidad inferior o sacudida menor (LPS/LPSY). Stop Loss: Al extremo de la estructura menor o de la vela gatillo.',
  'Fase D - Test tras la rotura (BUEC / LPSY)':
    'Posición favorita de Wyckoff: Esperar retroceso con bajo volumen sin reingreso al rango + SOSbar/SOWbar. Stop Loss: Tras la vela gatillo y el Creek/ICE roto (o mitad del rango).',
  'Fase E - Test / Estructura menor / Ordinary':
    'Gatillo: A favor de la estructura mayor ya confirmada: reacumulación/redistribución menor o Ordinary Shakeout/Upthrust. Stop Loss: Al extremo de la estructura menor.',
};

export const SIX_CLUES: Array<{
  id: 'clue1' | 'clue2' | 'clue3' | 'clue4' | 'clue5' | 'clue6';
  title: string;
  help: string;
  opts: Array<{ label: string; val: number; tone: 'bear' | 'neutral' | 'bull' }>;
}> = [
  {
    id: 'clue1',
    title: '1. Tipo de Test en Fase A (Secondary Test)',
    help: 'Si el ST frena en el tercio superior del rango muestra fortaleza compradora; si perfora el mínimo del SC muestra debilidad.',
    opts: [
      { label: 'Bajo mínimo (-1)', val: -1, tone: 'bear' },
      { label: 'Parte media (0)', val: 0, tone: 'neutral' },
      { label: 'Tercio superior (+1)', val: 1, tone: 'bull' },
    ],
  },
  {
    id: 'clue2',
    title: '2. Tipo de Test en Fase B y Reacción',
    help: 'Los tests sobre resistencia (UA) sin caídas profundas apuntan a acumulación; los tests bajo soporte (mSOW) a distribución.',
    opts: [
      { label: 'mSOW / Debilidad (-1)', val: -1, tone: 'bear' },
      { label: 'Equilibrio (0)', val: 0, tone: 'neutral' },
      { label: 'UA / Fortaleza (+1)', val: 1, tone: 'bull' },
    ],
  },
  {
    id: 'clue3',
    title: '3. Sacudida en Fase C (Evento Dominante)',
    help: 'Es la huella de mayor peso: un Spring/Shakeout limpio valida acumulación; un UTAD valida distribución.',
    opts: [
      { label: 'UTAD (-2)', val: -2, tone: 'bear' },
      { label: 'Sin sacudida (0)', val: 0, tone: 'neutral' },
      { label: 'Spring / Shakeout (+2)', val: 2, tone: 'bull' },
    ],
  },
  {
    id: 'clue4',
    title: '4. Acción Precio y Volumen en Fase D',
    help: 'Velas SOSbar con rango amplio y volumen hacia el Creek confirman demanda; SOWbar/MSOW hacia el Ice confirman oferta.',
    opts: [
      { label: 'SOWbar / MSOW (-2)', val: -2, tone: 'bear' },
      { label: 'Indefinido (0)', val: 0, tone: 'neutral' },
      { label: 'SOSbar / JAC (+2)', val: 2, tone: 'bull' },
    ],
  },
  {
    id: 'clue5',
    title: '5. Volumen General durante el Rango',
    help: 'En acumulación el volumen suele decrecer (se seca la oferta); en distribución suele mantenerse alto y con picos irregulares.',
    opts: [
      { label: 'Alto / Picos (-1)', val: -1, tone: 'bear' },
      { label: 'Constante (0)', val: 0, tone: 'neutral' },
      { label: 'Decreciente (+1)', val: 1, tone: 'bull' },
    ],
  },
  {
    id: 'clue6',
    title: '6. Indicador Weis Wave',
    help: 'Compara el volumen acumulado de las ondas alcistas frente a las bajistas dentro del rango activo.',
    opts: [
      { label: 'Ondas Bajistas (-1)', val: -1, tone: 'bear' },
      { label: 'Equilibradas (0)', val: 0, tone: 'neutral' },
      { label: 'Ondas Alcistas (+1)', val: 1, tone: 'bull' },
    ],
  },
];

export const STRUCT_LABELS: Record<WyckoffStructureType, string> = {
  acumulacion: 'Acumulación',
  reacumulacion: 'Reacumulación',
  distribucion: 'Distribución',
  redistribucion: 'Redistribución',
  tendencia_alcista: 'Tendencia Alcista',
  tendencia_bajista: 'Tendencia Bajista',
  aleatorio: 'Rango Aleatorio',
};

export const BIAS_LABELS: Record<WyckoffBias, string> = {
  comprador: 'Comprador (Acumulación / Alcista)',
  vendedor: 'Vendedor (Distribución / Bajista)',
  neutral: 'Neutral (Equilibrio)',
};

export const WYCKOFF_TIMEFRAMES = [
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '30m', label: '30m' },
  { value: '1h', label: '1H' },
  { value: '2h', label: '2H' },
  { value: '4h', label: '4H' },
  { value: '8h', label: '8H' },
  { value: '1d', label: '1D' },
  { value: '1w', label: '1S' },
];
