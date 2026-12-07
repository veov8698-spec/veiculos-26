import { useCallback, useEffect, useRef, useState } from 'react'
import { SPECS } from './three/specs'
import { Viewer, type EnvId, type ViewId } from './three/viewer'
import type { BuiltCar } from './three/car'
import type { Telemetry } from './three/drive'
import { CarMenu } from './ui/CarMenu'
import { SettingsPanel } from './ui/SettingsPanel'
import { DriveHud } from './ui/DriveHud'
import { CarIcon, GearIcon, IconButton } from './ui/parts'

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
  const [panel, setPanel] = useState(false)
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
    viewer.current?.loadCar(SPECS[i])
  }, [])

  const step = useCallback(
    (d: number) => pick((idx + d + SPECS.length) % SPECS.length),
    [idx, pick],
  )

  useEffect(() => {
    viewer.current?.setUiOverlayOpen(menu && !driving)
  }, [menu, driving])

  // ← / → switch cars (only outside driving mode)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (driving) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [driving, step])

  const toggleDrive = useCallback(() => {
    const next = !driving
    setDriving(next)
    setSuspMm(0)
    if (next) {
      setXray(false)
      viewer.current?.setXray(false)
      setCut(false)
      viewer.current?.setCutaway(false)
      setPanel(false)
      setMenu(false)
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

  const lightBg = env === 'white'

  return (
    <div className="h-screen w-screen relative overflow-hidden bg-[#0b0c0e] text-zinc-200 select-none" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div ref={host} className="absolute inset-0" />

      {/* floating controls — everything else lives inside the gear */}
      {!driving && (
        <>
          <div className="absolute left-4 top-4 z-20">
            <IconButton label="Garagem de veículos" onClick={() => { setMenu(true); setPanel(false) }} active={menu}>
              <CarIcon />
            </IconButton>
          </div>
          <div className="absolute right-4 top-4 z-20">
            <IconButton label="Configurações e informações" onClick={() => { setPanel(true); setMenu(false) }} active={panel}>
              <GearIcon />
            </IconButton>
          </div>
          <div className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none text-center transition-colors ${lightBg ? 'text-zinc-800' : 'text-white'}`}>
            <div className="text-[10px] tracking-[0.3em] uppercase opacity-60">{String(idx + 1).padStart(2, '0')} / {SPECS.length}</div>
            <div className="text-sm font-semibold opacity-90 drop-shadow">{spec.name}</div>
          </div>
        </>
      )}

      {driving && <DriveHud viewer={viewer} tel={tel} onExit={toggleDrive} />}

      {menu && !driving && (
        <CarMenu
          specs={SPECS}
          idx={idx}
          onPick={(i) => {
            pick(i)
            setMenu(false)
          }}
          onClose={() => setMenu(false)}
        />
      )}

      {panel && !driving && (
        <SettingsPanel
          spec={spec}
          idx={idx}
          total={SPECS.length}
          built={built}
          view={view}
          env={env}
          driving={driving}
          engineOn={engineOn}
          xray={xray}
          cut={cut}
          wet={wet}
          spin={spin}
          wheelsSpin={wheelsSpin}
          suspMm={suspMm}
          onView={setV}
          onEnv={(e) => {
            setEnv(e)
            viewer.current?.setEnv(e)
          }}
          onXray={() => {
            setXray(!xray)
            viewer.current?.setXray(!xray)
          }}
          onCut={() => {
            setCut(!cut)
            viewer.current!.autoCut = false
            viewer.current?.setCutaway(!cut)
          }}
          onWet={() => {
            setWet(!wet)
            viewer.current?.setWet(!wet)
          }}
          onSpin={() => {
            setSpin(!spin)
            if (viewer.current) viewer.current.spin = !spin
          }}
          onWheels={() => {
            setWheelsSpin(!wheelsSpin)
            if (viewer.current) viewer.current.spinWheels = !wheelsSpin
          }}
          onSusp={(mm) => {
            setSuspMm(mm)
            viewer.current?.setSuspensionOffset(mm / 1000)
          }}
          onDrive={toggleDrive}
          onEngine={() => viewer.current?.setEngineOn(!engineOn)}
          onRev={() => viewer.current?.revEngine()}
          onShot={shot}
          onGlb={download}
          onClose={() => setPanel(false)}
        />
      )}

      {loading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/55 pointer-events-none">
          <div className="text-center">
            <div className="w-9 h-9 mx-auto border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
            <div className="mt-3 text-xs tracking-wide text-zinc-300">Construindo veículo…</div>
          </div>
        </div>
      )}
    </div>
  )
}
