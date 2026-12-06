import { useCallback, useEffect, useRef, useState } from 'react'
import { SPECS } from './three/specs'
import { ENVS, Viewer, type EnvId, type ViewId } from './three/viewer'
import type { BuiltCar } from './three/car'
import type { Telemetry } from './three/drive'

const VIEWS: { id: ViewId; label: string; group: string }[] = [
  { id: 'front', label: 'Frontal', group: 'Externas' },
  { id: 'rear', label: 'Traseira WRC', group: 'Externas' },
  { id: 'left', label: 'Lateral esq.', group: 'Externas' },
  { id: 'right', label: 'Lateral dir.', group: 'Externas' },
  { id: 'top', label: 'Superior', group: 'Externas' },
  { id: 'bottom', label: 'Inferior / Chassi', group: 'Externas' },
  { id: 'front34', label: '3/4 dianteira', group: 'Externas' },
  { id: 'rear34', label: '3/4 traseira', group: 'Externas' },
  { id: 'interior', label: 'Interior (piloto)', group: 'Close-ups' },
  { id: 'interiorTop', label: 'Interior (corte)', group: 'Close-ups' },
  { id: 'headlight', label: 'Faróis', group: 'Close-ups' },
  { id: 'glass', label: 'Vidros / retrovisor', group: 'Close-ups' },
  { id: 'wheel', label: 'Pneus e rodas', group: 'Close-ups' },
  { id: 'exhaust', label: 'Escapamento / Difusor', group: 'Close-ups' },
  { id: 'material', label: 'Pintura / Arte IA', group: 'Close-ups' },
]

const CAM_LABELS: Record<string, string> = {
  chase: 'Perseguição WRC',
  low: 'Ação Baixa',
  suspension: 'Roda / Suspensão',
  cockpit: 'Cockpit 1ª Pessoa',
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-md text-xs font-medium border backdrop-blur-sm transition ${on ? 'bg-amber-400 text-black border-amber-300 shadow' : 'bg-black/55 text-zinc-100 border-white/20 hover:bg-black/75'}`}
    >
      {children}
    </button>
  )
}

function DrivePadBtn({ code, label, viewer, wide = false }: { code: string; label: string; viewer: React.RefObject<Viewer | null>; wide?: boolean }) {
  return (
    <button
      onPointerDown={() => viewer.current?.drive.setVirtualKey(code, true)}
      onPointerUp={() => viewer.current?.drive.setVirtualKey(code, false)}
      onPointerLeave={() => viewer.current?.drive.setVirtualKey(code, false)}
      className={`${wide ? 'px-4' : 'w-11'} h-10 rounded-lg bg-black/70 hover:bg-amber-400 hover:text-black active:bg-amber-400 active:text-black border border-white/20 text-xs font-bold select-none backdrop-blur transition`}
    >
      {label}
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
  const [driving, setDriving] = useState(false)
  const [engineOn, setEngineOn] = useState(false)
  const [tel, setTel] = useState<Telemetry | null>(null)
  const [suspMm, setSuspMm] = useState(0)
  const [tab, setTab] = useState<'qc' | 'spec' | 'mat'>('qc')
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    const v = new Viewer(host.current!, {
      onLoading: setLoading,
      onBuilt: setBuilt,
      onTelemetry: setTel,
      onEngineChange: setEngineOn,
    })
    viewer.current = v
    ;(window as any).__viewer = v
    ;(window as any).__loadIdx = (i: number) => v.loadCar(SPECS[i])
    v.loadCar(SPECS[0])
    return () => v.dispose()
  }, [])

  const pick = useCallback((i: number) => {
    setIdx(i)
    setSuspMm(0)
    setMenu(false)
    viewer.current?.loadCar(SPECS[i])
  }, [])

  const toggleDrive = useCallback(() => {
    const next = !driving
    setDriving(next)
    setSuspMm(0)
    if (next) {
      setXray(false)
      viewer.current?.setXray(false)
      setCut(false)
      viewer.current?.setCutaway(false)
    }
    viewer.current?.setDriving(next)
  }, [driving])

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
    if (driving) {
      setDriving(false)
      viewer.current?.setDriving(false)
    }
    setView(id)
    viewer.current?.setView(id)
    setTimeout(() => setCut(viewer.current?.cutaway ?? false), 30)
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0c0e] text-zinc-200 overflow-hidden select-none" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* header */}
      <header className="flex items-center gap-3 px-4 h-14 border-b border-white/10 bg-[#101114] shrink-0">
        <button className="lg:hidden px-2 py-1 border border-white/15 rounded text-sm" onClick={() => setMenu(!menu)}>
          ☰
        </button>
        <div className="flex items-baseline gap-3">
          <div className="text-lg font-black tracking-tight">
            <span className="text-amber-400">RALLY</span>·FORGE
          </div>
          <div className="hidden md:block text-xs text-zinc-500">WRC Rally1 · {SPECS.length} veículos 3D · Nano Banana Art · Modo Pilotagem</div>
        </div>

        <button
          onClick={toggleDrive}
          className={`ml-2 px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider border shadow-lg transition ${
            driving
              ? 'bg-red-600 hover:bg-red-500 text-white border-red-400 animate-pulse'
              : 'bg-emerald-500 hover:bg-emerald-400 text-black border-emerald-300'
          }`}
        >
          {driving ? '⏹ Sair da Pilotagem' : '🏁 Pilotar Veículo'}
        </button>

        {!driving && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => viewer.current?.setEngineOn(!engineOn)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border shadow transition ${
                engineOn
                  ? 'bg-amber-400 hover:bg-amber-300 text-black border-amber-200'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-white/20'
              }`}
            >
              {engineOn ? '⚡ Motor & Faróis ON' : '🔑 Ligar Motor'}
            </button>
            {engineOn && (
              <button
                onClick={() => viewer.current?.revEngine()}
                className="px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white border border-orange-400 shadow transition"
              >
                🔥 Acelerar
              </button>
            )}
          </div>
        )}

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
          <div className="px-4 py-3 text-[11px] uppercase tracking-widest text-zinc-500">Veículos ({SPECS.length})</div>
          {SPECS.map((s, i) => (
            <button
              key={s.id}
              onClick={() => pick(i)}
              className={`text-left px-4 py-3 border-l-2 transition ${i === idx ? 'border-amber-400 bg-white/5' : 'border-transparent hover:bg-white/[0.03]'}`}
            >
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full border border-white/30" style={{ background: s.livery.a1 }} />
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
            <div className="absolute left-4 top-4 pointer-events-none bg-black/50 backdrop-blur-sm px-3.5 py-2.5 rounded-xl border border-white/10 max-w-sm">
              <div className="text-[11px] uppercase tracking-widest text-amber-400">
                Modelo {String(idx + 1).padStart(2, '0')} / {SPECS.length} {driving ? '· MODO PILOTAGEM ATIVO' : ''}
              </div>
              <div className="text-xl font-black text-white">{spec.name}</div>
              <div className="text-xs text-zinc-200/90 mt-0.5 leading-snug">{spec.desc}</div>
            </div>

            {!driving && (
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
                  <button onClick={shot} className="px-3 py-1.5 rounded-md text-xs font-medium border border-white/20 bg-black/55 text-zinc-100 backdrop-blur-sm hover:bg-black/75">
                    PNG
                  </button>
                  <button onClick={download} className="px-3 py-1.5 rounded-md text-xs font-medium border border-white/20 bg-black/55 text-zinc-100 backdrop-blur-sm hover:bg-black/75">
                    Exportar GLB
                  </button>
                </div>
                {/* Live Suspension Ride-Height / Travel Tester */}
                <div className="mt-1 flex items-center gap-2 px-3 py-1.5 rounded-md bg-black/55 border border-white/10 backdrop-blur text-xs">
                  <span className="text-zinc-300 font-medium">Suspensão:</span>
                  <input
                    type="range"
                    min={-45}
                    max={65}
                    value={suspMm}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      setSuspMm(v)
                      viewer.current?.setSuspensionOffset(v / 1000)
                    }}
                    className="w-24 accent-amber-400 cursor-pointer"
                  />
                  <span className="font-mono text-amber-400 w-12 text-right">{suspMm > 0 ? `+${suspMm}` : suspMm} mm</span>
                </div>
              </div>
            )}

            {/* WRC Live Driving HUD */}
            {driving && tel && (
              <>
                <div className="absolute right-4 top-4 flex gap-2">
                  <button
                    onClick={() => viewer.current?.drive.cycleCamera()}
                    className="px-3 py-1.5 rounded-lg bg-black/70 hover:bg-white/15 border border-white/20 text-xs font-semibold backdrop-blur"
                  >
                    🎥 [C] {CAM_LABELS[tel.cam]}
                  </button>
                  <button
                    onClick={() => viewer.current?.drive.resetCar(viewer.current.car)}
                    className="px-3 py-1.5 rounded-lg bg-black/70 hover:bg-white/15 border border-white/20 text-xs font-semibold backdrop-blur"
                  >
                    ↺ [R] Resetar Pista
                  </button>
                </div>

                {/* Bottom Left On-Screen Controls + Key Hints */}
                <div className="absolute left-4 bottom-4 flex flex-col gap-2">
                  <div className="flex items-center gap-1.5">
                    <DrivePadBtn code="KeyA" label="◀ A" viewer={viewer} />
                    <div className="flex flex-col gap-1.5">
                      <DrivePadBtn code="KeyW" label="▲ W" viewer={viewer} />
                      <DrivePadBtn code="KeyS" label="▼ S" viewer={viewer} />
                    </div>
                    <DrivePadBtn code="KeyD" label="D ▶" viewer={viewer} />
                    <div className="ml-2 flex flex-col gap-1.5">
                      <DrivePadBtn code="ShiftLeft" label="🔥 NITRO / ALS (Shift)" viewer={viewer} wide />
                      <DrivePadBtn code="Space" label="💨 DRIFT (Espaço)" viewer={viewer} wide />
                    </div>
                  </div>
                  <div className="text-[11px] text-zinc-300/90 bg-black/60 px-2.5 py-1 rounded border border-white/10 backdrop-blur">
                    Pista com <b>Rampa de Salto WRC</b> à frente, <b>Costelas de Suspensão</b> à direita e <b>Zebras FIA</b> à esquerda!
                  </div>
                </div>

                {/* Bottom Right WRC Digital Cluster */}
                <div className="absolute right-4 bottom-4 w-72 rounded-xl bg-black/80 border border-white/15 p-3.5 backdrop-blur-md shadow-2xl">
                  {/* RPM Shift LED Bar */}
                  <div className="flex gap-1 mb-2.5">
                    {Array.from({ length: 14 }).map((_, i) => {
                      const active = tel.rpm >= 1500 + i * 480
                      const col = i < 5 ? 'bg-emerald-400' : i < 10 ? 'bg-amber-400' : 'bg-red-500'
                      return <div key={i} className={`h-2 flex-1 rounded-sm ${active ? col : 'bg-white/10'}`} />
                    })}
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-4xl font-black font-mono tracking-tight text-white leading-none">{tel.speedKmh}</div>
                      <div className="text-[10px] uppercase tracking-widest text-zinc-400 mt-1">KM/H · {tel.rpm} RPM</div>
                    </div>
                    <div className="w-14 h-14 rounded-lg bg-amber-400 text-black flex flex-col items-center justify-center font-black">
                      <span className="text-[9px] uppercase leading-none">Marcha</span>
                      <span className="text-2xl leading-tight">{tel.gear}</span>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold font-mono text-cyan-400">{tel.boost.toFixed(1)}</div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">BAR TURBO</div>
                      <div className="mt-1 flex gap-1 justify-end">
                        {tel.drifting && <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 text-[9px] font-bold">DRIFT</span>}
                        {tel.airborne && <span className="px-1.5 py-0.5 rounded bg-cyan-500/25 text-cyan-300 text-[9px] font-bold">SALTO</span>}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-sm z-10">
                <div className="text-center">
                  <div className="w-10 h-10 mx-auto border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                  <div className="mt-3 text-sm text-zinc-200">Construindo carroceria WRC, suspensão, rodas fechadas e artes 4K…</div>
                </div>
              </div>
            )}
          </div>

          {/* view bar */}
          {!driving && (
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
          )}
        </main>

        {/* inspector */}
        {!driving && (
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
                  ['Peso', `${spec.dyn.mass} kg · ${Math.round(spec.dyn.frontBias * 100)}/${Math.round((1 - spec.dyn.frontBias) * 100)}`],
                  ['Potência / tração', `${spec.dyn.power} cv · ${spec.dyn.drive.toUpperCase()}`],
                  ['Vel. máx.', `${spec.dyn.topKmh} km/h`],
                  ['Pneu', `${spec.tire.size} · ${({ gravel: 'cascalho', asphalt: 'asfalto', snow: 'neve', mud: 'lama' } as any)[spec.tire.kind]}`],
                  ['Aro fechado', `${Math.round((spec.tire.rim * 2) / 0.0254)}" · ${spec.tire.spokes} raios`],
                  ['Escapamento', spec.exhaustKind],
                  ['Suspensão', 'WRC Coilover Duplo A-Arm'],
                  ['Tração', 'Integral (AWD Hybrid)'],
                ].map(([a, b]) => (
                  <div key={a} className="flex justify-between border-b border-white/5 pb-1.5">
                    <span className="text-zinc-500">{a}</span>
                    <span className="text-zinc-200 text-right">{b}</span>
                  </div>
                ))}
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
        )}
      </div>
    </div>
  )
}
