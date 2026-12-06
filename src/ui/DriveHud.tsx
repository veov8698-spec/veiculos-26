import type { RefObject } from 'react'
import type { Viewer } from '../three/viewer'
import type { Telemetry } from '../three/drive'

const CAM_LABELS: Record<string, string> = {
  chase: 'Perseguição',
  low: 'Ação baixa',
  suspension: 'Suspensão',
  cockpit: 'Cockpit',
}

function PadBtn({ code, label, viewer, wide = false }: { code: string; label: string; viewer: RefObject<Viewer | null>; wide?: boolean }) {
  const set = (v: boolean) => viewer.current?.drive.setVirtualKey(code, v)
  return (
    <button
      onPointerDown={() => set(true)}
      onPointerUp={() => set(false)}
      onPointerLeave={() => set(false)}
      className={`${wide ? 'px-4' : 'w-11'} h-10 rounded-lg bg-black/60 hover:bg-amber-400 hover:text-black active:bg-amber-400 active:text-black border border-white/15 text-xs font-bold select-none backdrop-blur-md transition touch-none`}
    >
      {label}
    </button>
  )
}

export function DriveHud({ viewer, tel, onExit }: { viewer: RefObject<Viewer | null>; tel: Telemetry | null; onExit: () => void }) {
  return (
    <>
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex gap-2 z-20">
        <button onClick={onExit} className="px-4 h-10 rounded-full bg-red-600/90 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider border border-red-400/50 backdrop-blur-md">
          Sair
        </button>
        {tel && (
          <>
            <button onClick={() => viewer.current?.drive.cycleCamera()} className="px-4 h-10 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-xs font-medium text-white backdrop-blur-md">
              Câmera · {CAM_LABELS[tel.cam] ?? tel.cam}
            </button>
            <button onClick={() => viewer.current?.drive.resetCar(viewer.current.car)} className="px-4 h-10 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-xs font-medium text-white backdrop-blur-md">
              Resetar
            </button>
          </>
        )}
      </div>

      <div className="absolute left-4 bottom-4 flex items-center gap-1.5 z-10">
        <PadBtn code="KeyA" label="◀" viewer={viewer} />
        <div className="flex flex-col gap-1.5">
          <PadBtn code="KeyW" label="▲" viewer={viewer} />
          <PadBtn code="KeyS" label="▼" viewer={viewer} />
        </div>
        <PadBtn code="KeyD" label="▶" viewer={viewer} />
        <div className="ml-2 flex flex-col gap-1.5">
          <PadBtn code="ShiftLeft" label="Nitro" viewer={viewer} wide />
          <PadBtn code="Space" label="Drift" viewer={viewer} wide />
        </div>
      </div>

      {tel && (
        <div className="absolute right-4 bottom-4 w-64 rounded-2xl bg-black/70 border border-white/10 p-3.5 backdrop-blur-md z-10">
          <div className="flex gap-1 mb-2.5">
            {Array.from({ length: 14 }).map((_, i) => {
              const active = tel.rpm >= 1500 + i * 480
              const col = i < 5 ? 'bg-emerald-400' : i < 10 ? 'bg-amber-400' : 'bg-red-500'
              return <div key={i} className={`h-1.5 flex-1 rounded-sm ${active ? col : 'bg-white/10'}`} />
            })}
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-4xl font-black font-mono tracking-tight text-white leading-none">{tel.speedKmh}</div>
              <div className="text-[10px] uppercase tracking-widest text-zinc-400 mt-1">km/h · {tel.rpm} rpm</div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-400 text-black flex flex-col items-center justify-center font-black">
              <span className="text-[8px] uppercase leading-none">Marcha</span>
              <span className="text-xl leading-tight">{tel.gear}</span>
            </div>
            <div className="text-right">
              <div className="text-base font-bold font-mono text-cyan-400">{tel.boost.toFixed(1)}</div>
              <div className="text-[9px] uppercase tracking-wider text-zinc-400">bar</div>
              <div className="mt-1 flex gap-1 justify-end">
                {tel.drifting && <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 text-[9px] font-bold">DRIFT</span>}
                {tel.airborne && <span className="px-1.5 py-0.5 rounded bg-cyan-500/25 text-cyan-300 text-[9px] font-bold">SALTO</span>}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
