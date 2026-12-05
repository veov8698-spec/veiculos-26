import { useCallback, useEffect, useRef, useState } from 'react'
import { SPECS } from './three/specs'
import { ENVS, Viewer, type EnvId, type ViewId } from './three/viewer'
import type { BuiltCar } from './three/car'

const VIEWS: { id: ViewId; label: string; group: string }[] = [
  { id: 'front', label: 'Frontal', group: 'Externas' },
  { id: 'rear', label: 'Traseira', group: 'Externas' },
  { id: 'left', label: 'Lateral esq.', group: 'Externas' },
  { id: 'right', label: 'Lateral dir.', group: 'Externas' },
  { id: 'top', label: 'Superior', group: 'Externas' },
  { id: 'bottom', label: 'Inferior', group: 'Externas' },
  { id: 'front34', label: '3/4 dianteira', group: 'Externas' },
  { id: 'rear34', label: '3/4 traseira', group: 'Externas' },
  { id: 'interior', label: 'Interior (piloto)', group: 'Close-ups' },
  { id: 'interiorTop', label: 'Interior (corte)', group: 'Close-ups' },
  { id: 'headlight', label: 'Faróis', group: 'Close-ups' },
  { id: 'glass', label: 'Vidros / retrovisor', group: 'Close-ups' },
  { id: 'wheel', label: 'Pneus e rodas', group: 'Close-ups' },
  { id: 'exhaust', label: 'Escapamento', group: 'Close-ups' },
  { id: 'material', label: 'Pintura / acabamento', group: 'Close-ups' },
]

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition ${on ? 'bg-amber-400 text-black border-amber-300' : 'bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10'}`}
    >
      {children}
    </button>
  )
}

export default function App() {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer | null>(null)
  const [idx, setIdx] = useState(0)
  const [loading, setLoading] = useState(true)
  const [built, setBuilt] = useState<BuiltCar | null>(null)
  const [env, setEnv] = useState<EnvId>('studio')
  const [view, setView] = useState<ViewId>('front34')
  const [xray, setXray] = useState(false)
  const [cut, setCut] = useState(false)
  const [wet, setWet] = useState(false)
  const [spin, setSpin] = useState(false)
  const [wheelsSpin, setWheelsSpin] = useState(false)
  const [tab, setTab] = useState<'qc' | 'spec' | 'mat'>('qc')
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    const v = new Viewer(host.current!, { onLoading: setLoading, onBuilt: setBuilt })
    viewer.current = v
    ;(window as any).__viewer = v
    ;(window as any).__loadIdx = (i: number) => v.loadCar(SPECS[i])
    v.loadCar(SPECS[0])
    return () => v.dispose()
  }, [])

  const pick = useCallback((i: number) => {
    setIdx(i)
    setView('front34')
    setMenu(false)
    viewer.current?.loadCar(SPECS[i])
  }, [])

  const spec = SPECS[idx]

  const download = async () => {
    const blob = await viewer.current!.exportGLB()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `rally_${spec.id}.glb`
    a.click()
  }
  const shot = () => {
    const a = document.createElement('a')
    a.href = viewer.current!.snapshot()
    a.download = `rally_${spec.id}_${view}.png`
    a.click()
  }

  const setV = (id: ViewId) => {
    setView(id)
    viewer.current?.setView(id)
    setTimeout(() => setCut(viewer.current?.cutaway ?? false), 30)
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0c0e] text-zinc-200 overflow-hidden" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* header */}
      <header className="flex items-center gap-4 px-4 h-14 border-b border-white/10 bg-[#101114] shrink-0">
        <button className="lg:hidden px-2 py-1 border border-white/15 rounded text-sm" onClick={() => setMenu(!menu)}>
          ☰
        </button>
        <div className="flex items-baseline gap-3">
          <div className="text-lg font-black tracking-tight">
            <span className="text-amber-400">RALLY</span>·FORGE
          </div>
          <div className="hidden md:block text-xs text-zinc-500">Coleção AAA · 10 veículos 3D · PBR · UE5-ready</div>
        </div>
        <div className="ml-auto flex items-center gap-1 overflow-x-auto">
          {ENVS.map((e) => (
            <button
              key={e.id}
              onClick={() => {
                setEnv(e.id)
                viewer.current?.setEnv(e.id)
              }}
              className={`px-2.5 py-1.5 rounded-md text-xs whitespace-nowrap transition ${env === e.id ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:bg-white/10'}`}
            >
              {e.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex flex-1 min-h-0 relative">
        {/* vehicle list */}
        <aside className={`${menu ? 'absolute z-30 inset-y-0 left-0' : 'hidden'} lg:static lg:flex w-64 shrink-0 flex-col border-r border-white/10 bg-[#0e0f12] overflow-y-auto`}>
          <div className="px-4 py-3 text-[11px] uppercase tracking-widest text-zinc-500">Veículos (10)</div>
          {SPECS.map((s, i) => (
            <button
              key={s.id}
              onClick={() => pick(i)}
              className={`text-left px-4 py-3 border-l-2 transition ${i === idx ? 'border-amber-400 bg-white/5' : 'border-transparent hover:bg-white/[0.03]'}`}
            >
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full border border-white/30" style={{ background: s.livery.base }} />
                <span className="text-[11px] text-zinc-500 font-mono">{String(i + 1).padStart(2, '0')}</span>
                <span className={`text-sm font-semibold ${i === idx ? 'text-white' : 'text-zinc-300'}`}>{s.name.replace('Rally ', '')}</span>
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug pl-[18px]">{s.tag}</div>
            </button>
          ))}
        </aside>

        {/* viewport */}
        <main className="flex-1 min-w-0 flex flex-col">
          <div className="relative flex-1 min-h-0">
            <div ref={host} className="absolute inset-0" />
            <div className="absolute left-4 top-4 pointer-events-none">
              <div className="text-[11px] uppercase tracking-widest text-amber-400">Modelo {String(idx + 1).padStart(2, '0')} / 10</div>
              <div className="text-2xl font-black text-white drop-shadow">{spec.name}</div>
              <div className="text-xs text-zinc-200/80 max-w-sm drop-shadow">{spec.desc}</div>
            </div>
            <div className="absolute right-4 top-4 flex flex-col gap-1.5 items-end">
              <div className="flex gap-1.5 flex-wrap justify-end">
                <Toggle
                  on={xray}
                  onClick={() => {
                    setXray(!xray)
                    viewer.current?.setXray(!xray)
                  }}
                >
                  Raio-X mecânico
                </Toggle>
                <Toggle
                  on={cut}
                  onClick={() => {
                    setCut(!cut)
                    viewer.current!.autoCut = false
                    viewer.current?.setCutaway(!cut)
                  }}
                >
                  Cortar teto/vidros
                </Toggle>
                <Toggle
                  on={wet}
                  onClick={() => {
                    setWet(!wet)
                    viewer.current?.setWet(!wet)
                  }}
                >
                  Carroceria molhada
                </Toggle>
              </div>
              <div className="flex gap-1.5 flex-wrap justify-end">
                <Toggle
                  on={spin}
                  onClick={() => {
                    setSpin(!spin)
                    if (viewer.current) viewer.current.spin = !spin
                  }}
                >
                  Turntable
                </Toggle>
                <Toggle
                  on={wheelsSpin}
                  onClick={() => {
                    setWheelsSpin(!wheelsSpin)
                    if (viewer.current) viewer.current.spinWheels = !wheelsSpin
                  }}
                >
                  Girar rodas
                </Toggle>
                <button onClick={shot} className="px-3 py-1.5 rounded-md text-xs border border-white/10 bg-white/5 hover:bg-white/10">
                  PNG
                </button>
                <button onClick={download} className="px-3 py-1.5 rounded-md text-xs border border-white/10 bg-white/5 hover:bg-white/10">
                  Exportar GLB
                </button>
              </div>
            </div>
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-sm z-10">
                <div className="text-center">
                  <div className="w-10 h-10 mx-auto border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                  <div className="mt-3 text-sm text-zinc-200">Construindo geometria, recortes CSG e texturas 4K…</div>
                </div>
              </div>
            )}
          </div>
          {/* view bar */}
          <div className="border-t border-white/10 bg-[#101114] px-3 py-2 flex gap-4 overflow-x-auto shrink-0">
            {['Externas', 'Close-ups'].map((g) => (
              <div key={g} className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] uppercase tracking-widest text-zinc-600 mr-1">{g}</span>
                {VIEWS.filter((v) => v.group === g).map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setV(v.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs whitespace-nowrap transition ${view === v.id ? 'bg-amber-400 text-black font-semibold' : 'bg-white/5 text-zinc-300 hover:bg-white/10'}`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </main>

        {/* inspector */}
        <aside className="hidden xl:flex w-80 shrink-0 flex-col border-l border-white/10 bg-[#0e0f12] overflow-y-auto">
          <div className="flex border-b border-white/10 text-xs">
            {(
              [
                ['qc', 'Controle de qualidade'],
                ['spec', 'Ficha técnica'],
                ['mat', 'Materiais PBR'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`flex-1 py-3 ${tab === k ? 'text-white border-b-2 border-amber-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
                {l}
              </button>
            ))}
          </div>
          {built && tab === 'qc' && (
            <div className="p-4 space-y-2">
              {built.report.map((r) => (
                <div key={r.label} className="flex gap-2 text-xs">
                  <span className={`mt-0.5 w-4 h-4 shrink-0 rounded-full text-[10px] flex items-center justify-center font-bold ${r.ok ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>{r.ok ? '✓' : '!'}</span>
                  <div>
                    <div className="text-zinc-200">{r.label}</div>
                    <div className="text-zinc-500">{r.detail}</div>
                  </div>
                </div>
              ))}
              <div className="pt-3 text-[11px] text-zinc-500 leading-relaxed">
                Verificações calculadas em tempo real sobre o modelo carregado: bounding boxes, contato dos pneus, simetria, materiais, NaN, escapamento e interior.
              </div>
            </div>
          )}
          {built && tab === 'spec' && (
            <div className="p-4 text-xs space-y-2">
              {[
                ['Comprimento', `${built.dims.length.toFixed(2)} m`],
                ['Largura', `${(built.dims.width + 0.1).toFixed(2)} m`],
                ['Altura', `${built.dims.height.toFixed(2)} m`],
                ['Entre-eixos', `${built.dims.wheelbase.toFixed(2)} m`],
                ['Bitola diant.', `${built.dims.track.toFixed(2)} m`],
                ['Pneu', `${spec.tire.size} · ${({ gravel: 'cascalho', asphalt: 'asfalto', snow: 'neve', mud: 'lama' } as any)[spec.tire.kind]}`],
                ['Aro', `${Math.round((spec.tire.rim * 2) / 0.0254)}" · ${spec.tire.spokes} raios`],
                ['Freio', `Ø ${Math.round(spec.tire.disc * 2000)} mm ventilado`],
                ['Portas', `${spec.doors}`],
                ['Tração', 'Integral (AWD)'],
              ].map(([a, b]) => (
                <div key={a} className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-zinc-500">{a}</span>
                  <span className="text-zinc-200 text-right">{b}</span>
                </div>
              ))}
              <div className="pt-2 text-zinc-500 leading-relaxed">
                Hierarquia exportável: Body · Exterior_Trim · Greenhouse · Interior · Chassis · Wheels (Wheel_FL/FR/RL/RR → Tire, Rim, BrakeDisc, Caliper) · Collision (UCX_Body).
              </div>
            </div>
          )}
          {built && tab === 'mat' && (
            <div className="p-4 text-xs space-y-1">
              {Object.values(built.mats)
                .flat()
                .filter((m: any) => m && m.name)
                .map((m: any) => m.name as string)
                .filter((n, i, a) => a.indexOf(n) === i)
                .map((n) => (
                  <div key={n} className="font-mono text-[11px] text-zinc-400 py-0.5 border-b border-white/5">
                    {n}
                  </div>
                ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
