import React, { useState } from 'react';
import { X } from 'lucide-react';

interface ReferenceGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type RefTab = 'effort' | 'opportunities' | 'schematics' | 'fast';

export const ReferenceGuideModal: React.FC<ReferenceGuideModalProps> = ({ isOpen, onClose }) => {
  const [tab, setTab] = useState<RefTab>('effort');

  if (!isOpen) return null;

  const tabs: Array<{ id: RefTab; label: string }> = [
    { id: 'effort', label: 'Ley Esfuerzo / Resultado' },
    { id: 'opportunities', label: 'Oportunidades Operativas' },
    { id: 'schematics', label: 'Esquemas & Estructuras' },
    { id: 'fast', label: 'Esquemas Rápidos' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-xl border border-slate-700 bg-[#0F1523] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-display font-bold text-slate-50">
              Guía de Referencia — La Metodología Wyckoff en Profundidad
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Resumen operativo de leyes, tablas, esquemas y oportunidades del libro (Rubén Villahermosa, 2ª ed.).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#0B101B] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'effort' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                Tabla completa de la <strong>Ley de Esfuerzo y Resultado</strong> (Parte 2, p. 38). El volumen es el esfuerzo; el desplazamiento del precio es el resultado.
              </p>
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-900/90 text-slate-300">
                    <tr>
                      <th className="p-2.5 border-b border-slate-800">Sugerencia</th>
                      <th className="p-2.5 border-b border-slate-800">En una vela</th>
                      <th className="p-2.5 border-b border-slate-800">Siguiente desplazamiento</th>
                      <th className="p-2.5 border-b border-slate-800">En movimientos</th>
                      <th className="p-2.5 border-b border-slate-800">Por ondas (Weis Wave)</th>
                      <th className="p-2.5 border-b border-slate-800">En niveles clave</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-300">
                    <tr>
                      <td rowSpan={2} className="p-2.5 font-bold text-emerald-400 bg-emerald-500/5">
                        Armonía
                        <div className="text-[10px] font-normal text-slate-400">
                          Fortaleza / Continuación
                        </div>
                      </td>
                      <td className="p-2.5">Volumen alto que desarrolla un rango ancho</td>
                      <td className="p-2.5">Volumen alto en vela alcista que hace subir al precio</td>
                      <td className="p-2.5">Volumen alto en un impulso</td>
                      <td className="p-2.5">Onda creciente en un impulso</td>
                      <td className="p-2.5">Volumen alto que rompe el nivel</td>
                    </tr>
                    <tr>
                      <td className="p-2.5">Volumen bajo que desarrolla un rango estrecho</td>
                      <td className="p-2.5">Volumen alto en vela bajista que hace bajar al precio</td>
                      <td className="p-2.5">Volumen bajo en un retroceso</td>
                      <td className="p-2.5">Onda decreciente en un retroceso</td>
                      <td className="p-2.5">Volumen bajo que no rompe el nivel</td>
                    </tr>
                    <tr>
                      <td rowSpan={2} className="p-2.5 font-bold text-rose-400 bg-rose-500/5">
                        Divergencia
                        <div className="text-[10px] font-normal text-slate-400">
                          Debilidad / Reversión
                        </div>
                      </td>
                      <td className="p-2.5">Volumen alto que desarrolla un rango estrecho (Absorción)</td>
                      <td className="p-2.5">Volumen alto en vela alcista que NO hace subir al precio</td>
                      <td className="p-2.5">Volumen bajo en un impulso</td>
                      <td className="p-2.5">Onda decreciente en un impulso</td>
                      <td className="p-2.5">Volumen alto que NO rompe el nivel (Falsa rotura)</td>
                    </tr>
                    <tr>
                      <td className="p-2.5">Volumen bajo que desarrolla un rango ancho</td>
                      <td className="p-2.5">Volumen alto en vela bajista que NO hace bajar al precio</td>
                      <td className="p-2.5">Volumen alto en un retroceso</td>
                      <td className="p-2.5">Onda creciente en un retroceso</td>
                      <td className="p-2.5">Volumen bajo que rompe el nivel</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'opportunities' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                <strong>Tabla Resumen de Oportunidades Operativas</strong> (Parte 8, p. 264). Cuanto antes entramos (Fase C), mayor R:R y menor confirmación; cuanto más tarde (Fase D/E), mayor fiabilidad.
              </p>
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-900/90 text-slate-300">
                    <tr>
                      <th className="p-2.5 border-b border-slate-800">Sentido</th>
                      <th className="p-2.5 border-b border-slate-800">Fase C — Sacudida</th>
                      <th className="p-2.5 border-b border-slate-800">Fase C — Test</th>
                      <th className="p-2.5 border-b border-slate-800">Fase C — Último apoyo</th>
                      <th className="p-2.5 border-b border-slate-800">Fase D — En rango</th>
                      <th className="p-2.5 border-b border-slate-800">Fase D — Tras rotura</th>
                      <th className="p-2.5 border-b border-slate-800">Fase E — Tendencia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    <tr>
                      <td className="p-2.5 font-bold text-emerald-400">COMPRA (Acum.)</td>
                      <td className="p-2.5">Spring #3 (volumen seco)</td>
                      <td className="p-2.5">Test del Spring #1 y #2</td>
                      <td className="p-2.5">Last Point of Support (LPS)</td>
                      <td className="p-2.5">• SOSbar<br />• Reacumulación menor<br />• Spring menor</td>
                      <td className="p-2.5">• BUEC / LPS<br />• Vela test No Supply</td>
                      <td className="p-2.5">• SOSbar<br />• Reacumulación menor<br />• Ordinary Shakeout</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 font-bold text-rose-400">VENTA (Dist.)</td>
                      <td className="p-2.5">Upthrust sin volumen</td>
                      <td className="p-2.5">Test del Upthrust (UTAD)</td>
                      <td className="p-2.5">Last Point of Supply (LPSY)</td>
                      <td className="p-2.5">• SOWbar<br />• Redistribución menor<br />• Upthrust menor</td>
                      <td className="p-2.5">• FTI / LPSY<br />• Vela test No Demand</td>
                      <td className="p-2.5">• SOWbar<br />• Redistribución menor<br />• Ordinary Upthrust</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'schematics' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-[#0B101B] border border-slate-800 space-y-2">
                <h4 className="text-xs font-bold text-emerald-400">
                  Esquema Básico de Acumulación #1 (con Spring)
                </h4>
                <svg viewBox="0 0 360 140" className="w-full h-auto bg-slate-950/60 rounded">
                  <line x1="70" y1="45" x2="310" y2="45" stroke="#ef4444" strokeWidth="1.5" />
                  <line x1="70" y1="105" x2="275" y2="105" stroke="#22c55e" strokeWidth="1.5" />
                  <polyline
                    fill="none"
                    stroke="#60a5fa"
                    strokeWidth="2"
                    points="10,15 45,75 60,55 82,105 112,45 135,98 165,36 198,112 225,52 248,122 260,96 268,108 295,28 310,48 345,10"
                  />
                  <text x="45" y="90" fill="#94a3b8" fontSize="9">PS</text>
                  <text x="76" y="120" fill="#22c55e" fontSize="9">SC</text>
                  <text x="108" y="38" fill="#ef4444" fontSize="9">AR</text>
                  <text x="130" y="114" fill="#94a3b8" fontSize="9">ST</text>
                  <text x="160" y="29" fill="#f59e0b" fontSize="9">UA</text>
                  <text x="236" y="135" fill="#22c55e" fontSize="9" fontWeight="bold">Spring</text>
                  <text x="284" y="22" fill="#22c55e" fontSize="9">JAC</text>
                  <text x="305" y="62" fill="#22c55e" fontSize="9">BUEC</text>
                </svg>
                <p className="text-[11px] text-slate-400">
                  Fase A (PS-SC-AR-ST) → Fase B (UA, ST as SOW, volumen decreciente) → Fase C (Spring + Test) → Fase D (JAC + BUEC) → Fase E.
                </p>
              </div>

              <div className="p-4 rounded-lg bg-[#0B101B] border border-slate-800 space-y-2">
                <h4 className="text-xs font-bold text-rose-400">
                  Esquema Básico de Distribución #1 (con UTAD)
                </h4>
                <svg viewBox="0 0 360 140" className="w-full h-auto bg-slate-950/60 rounded">
                  <line x1="70" y1="35" x2="290" y2="35" stroke="#ef4444" strokeWidth="1.5" />
                  <line x1="70" y1="95" x2="310" y2="95" stroke="#22c55e" strokeWidth="1.5" />
                  <polyline
                    fill="none"
                    stroke="#60a5fa"
                    strokeWidth="2"
                    points="10,125 45,65 60,85 82,35 112,95 135,44 165,104 205,28 232,88 250,18 264,45 274,30 296,112 310,92 345,132"
                  />
                  <text x="38" y="58" fill="#94a3b8" fontSize="9">PSY</text>
                  <text x="76" y="26" fill="#ef4444" fontSize="9">BC</text>
                  <text x="106" y="110" fill="#22c55e" fontSize="9">AR (ICE)</text>
                  <text x="160" y="118" fill="#ef4444" fontSize="9">mSOW</text>
                  <text x="200" y="22" fill="#f59e0b" fontSize="9">UT</text>
                  <text x="238" y="13" fill="#ef4444" fontSize="9" fontWeight="bold">UTAD</text>
                  <text x="285" y="126" fill="#ef4444" fontSize="9">MSOW</text>
                  <text x="308" y="86" fill="#ef4444" fontSize="9">LPSY</text>
                </svg>
                <p className="text-[11px] text-slate-400">
                  Fase A (PSY-BC-AR-ST) → Fase B (mSOW, UT, volumen alto/picos) → Fase C (UTAD + Test) → Fase D (MSOW + LPSY/FTI) → Fase E.
                </p>
              </div>

              <div className="p-4 rounded-lg bg-[#0B101B] border border-slate-800 space-y-1.5">
                <h4 className="text-xs font-bold text-slate-100">
                  Esquemas #2 (Sin Sacudida en Extremos)
                </h4>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  En Acumulación #2 el test en Fase C es un <strong className="text-slate-200">LPS</strong> dentro del rango (gran fortaleza de fondo; la oportunidad más segura pasa al <strong className="text-emerald-400">BUEC</strong>). En Distribución #2 el test en Fase C es un <strong className="text-slate-200">LPSY</strong> sin superar máximos (gran debilidad; operar tras rotura del ICE en el <strong className="text-rose-400">LPSY</strong>).
                </p>
              </div>

              <div className="p-4 rounded-lg bg-[#0B101B] border border-slate-800 space-y-1.5">
                <h4 className="text-xs font-bold text-slate-100">
                  Estructuras con Pendiente (Parte 6)
                </h4>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  • <strong className="text-emerald-400">Pendiente Alcista:</strong> mayor control comprador (acumulación fuerte o distribución con SOT).<br />
                  • <strong className="text-rose-400">Pendiente Bajista:</strong> mayor control vendedor (distribución agresiva o acumulación que requiere SOT + Fallo Estructural de fortaleza).
                </p>
              </div>
            </div>
          )}

          {tab === 'fast' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                <strong>Esquemas Rápidos de Giro</strong> (Parte 2, pp. 30–31): Cuando el mercado tiene urgencia por girar sin desarrollar una campaña lenta completa, suele adoptar uno de estos 4 modelos fractales:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  {
                    t: '1. Clímax (En V)',
                    d: 'El movimiento posterior al último impulso revierte por completo y con fuerza dicho impulso previo con gran volumen.',
                  },
                  {
                    t: '2. Doble Techo / Doble Suelo',
                    d: 'El intento de generar un nuevo extremo se frena exactamente al nivel del máximo/mínimo previo antes de revertir.',
                  },
                  {
                    t: '3. Falla (Fallo Estructural)',
                    d: 'El movimiento encargado de hacer un nuevo extremo no logra alcanzar el nivel previo antes de girar con fuerza.',
                  },
                  {
                    t: '4. Trampa (Sacudida rápida)',
                    d: 'Sobrepasa levemente (hasta +20%) el extremo previo para barrer stops y liquidez antes de revertir violentamente.',
                  },
                ].map((item) => (
                  <div
                    key={item.t}
                    className="p-4 rounded-lg bg-[#0B101B] border border-slate-800 space-y-1"
                  >
                    <h4 className="text-xs font-bold text-blue-300">{item.t}</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{item.d}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
