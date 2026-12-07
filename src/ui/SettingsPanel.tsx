import { useEffect, useState } from 'react'
import type { CarSpec } from '../three/specs'
import type { BuiltCar } from '../three/car'
import { ENVS, type EnvId, type ViewId } from '../three/viewer'
import { Chip, CloseIcon, Section, Switch } from './parts'

const VIEWS: { id: ViewId; label: string; group: string }[] = [
  { id: 'front34', label: '3/4 frontal', group: 'Externas' },
  { id: 'rear34', label: '3/4 traseira', group: 'Externas' },
  { id: 'front', label: 'Frontal', group: 'Externas' },
  { id: 'rear', label: 'Traseira', group: 'Externas' },
  { id: 'left', label: 'Esquerda', group: 'Externas' },
  { id: 'right', label: 'Direita', group: 'Externas' },
  { id: 'top', label: 'Superior', group: 'Externas' },
  { id: 'bottom', label: 'Chassi', group: 'Externas' },
  { id: 'interior', label: 'Interior', group: 'Detalhes' },
  { id: 'interiorTop', label: 'Corte interno', group: 'Detalhes' },
  { id: 'headlight', label: 'Faróis', group: 'Detalhes' },
  { id: 'glass', label: 'Vidros', group: 'Detalhes' },
  { id: 'wheel', label: 'Pneus e rodas', group: 'Detalhes' },
  { id: 'exhaust', label: 'Escape', group: 'Detalhes' },
  { id: 'material', label: 'Pintura', group: 'Detalhes' },
]

const TIRE_KIND: Record<string, string> = { gravel: 'terra', asphalt: 'asfalto', snow: 'neve', mud: 'lama' }
const DRIVE: Record<string, string> = { awd: 'Integral (AWD)', rwd: 'Traseira (RWD)', fwd: 'Dianteira (FWD)' }

export interface PanelProps {
  spec: CarSpec
  idx: number
  total: number
  built: BuiltCar | null
  view: ViewId
  env: EnvId
  driving: boolean
  engineOn: boolean
  xray: boolean
  cut: boolean
  wet: boolean
  spin: boolean
  wheelsSpin: boolean
  suspMm: number
  onView: (v: ViewId) => void
  onEnv: (e: EnvId) => void
  onXray: () => void
  onCut: () => void
  onWet: () => void
  onSpin: () => void
  onWheels: () => void
  onSusp: (mm: number) => void
  onDrive: () => void
  onEngine: () => void
  onRev: () => void
  onShot: () => void
  onGlb: () => void
  onClose: () => void
}

type Tab = 'info' | 'views' | 'scene' | 'action'
const TABS: [Tab, string][] = [
  ['info', 'Info'],
  ['views', 'Vistas'],
  ['scene', 'Cena'],
  ['action', 'Ação'],
]

function Row({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 border-b border-white/[0.05] last:border-0 text-xs">
      <span className="text-zinc-500">{a}</span>
      <span className="text-zinc-200 text-right">{b}</span>
    </div>
  )
}

function Stat({ v, u }: { v: string | number; u: string }) {
  return (
    <div className="rounded-xl bg-white/[0.05] px-3 py-2.5 text-center">
      <div className="text-base font-bold text-white font-mono leading-none">{v}</div>
      <div className="text-[9px] uppercase tracking-wider text-zinc-500 mt-1.5">{u}</div>
    </div>
  )
}

function ActionBtn({ onClick, children, tone = 'default' }: { onClick: () => void; children: React.ReactNode; tone?: 'default' | 'go' | 'stop' | 'hot' }) {
  const tones = {
    default: 'bg-white/[0.07] hover:bg-white/[0.12] text-zinc-100',
    go: 'bg-emerald-500 hover:bg-emerald-400 text-black',
    stop: 'bg-red-600 hover:bg-red-500 text-white',
    hot: 'bg-amber-400 hover:bg-amber-300 text-black',
  }
  return (
    <button onClick={onClick} className={`w-full h-11 rounded-xl text-sm font-semibold transition active:scale-[.98] ${tones[tone]}`}>
      {children}
    </button>
  )
}

export function SettingsPanel(p: PanelProps) {
  const [tab, setTab] = useState<Tab>('info')
  const { spec, built } = p

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && p.onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [p])

  const raid = spec.aeroStyle === 'raid'
  const mats = built
    ? Object.values(built.mats)
        .flat()
        .filter((m: any) => m && m.name)
        .map((m: any) => m.name as string)
        .filter((n, i, a) => a.indexOf(n) === i)
    : []

  return (
    <>
      <div className="absolute inset-0 z-30" onClick={p.onClose} />
      <aside className="absolute z-40 right-3 top-3 bottom-3 w-[min(380px,calc(100%-1.5rem))] flex flex-col rounded-2xl bg-[#0b0d12]/[0.97] border border-white/10 shadow-2xl animate-[slideR_.18s_ease-out] overflow-hidden [contain:layout_paint]">
        <div className="flex items-center gap-1 px-3 pt-3">
          <div className="flex flex-1 p-1 rounded-xl bg-white/[0.05]">
            {TABS.map(([k, l]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition ${tab === k ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'}`}
              >
                {l}
              </button>
            ))}
          </div>
          <button onClick={p.onClose} aria-label="Fechar" className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition">
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto [scrollbar-width:thin] mt-2">
          {tab === 'info' && (
            <>
              <Section title={`Modelo ${String(p.idx + 1).padStart(2, '0')} / ${p.total}`}>
                <h2 className="text-xl font-bold text-white leading-tight">{spec.name}</h2>
                <p className="text-[11px] text-amber-400 mt-1">{spec.tag}</p>
                <p className="text-xs text-zinc-400 mt-2.5 leading-relaxed">{spec.desc}</p>
              </Section>
              <Section title="Desempenho">
                <div className="grid grid-cols-4 gap-2">
                  <Stat v={spec.dyn.power} u="cv" />
                  <Stat v={spec.dyn.mass} u="kg" />
                  <Stat v={spec.dyn.topKmh} u="km/h" />
                  <Stat v={spec.dyn.drive.toUpperCase()} u="tração" />
                </div>
              </Section>
              {built && (
                <Section title="Ficha técnica">
                  <Row a="Comprimento" b={`${built.dims.length.toFixed(2)} m`} />
                  <Row a="Largura" b={`${(built.dims.width + 0.1).toFixed(2)} m`} />
                  <Row a="Altura" b={`${built.dims.height.toFixed(2)} m`} />
                  <Row a="Entre-eixos" b={`${built.dims.wheelbase.toFixed(2)} m`} />
                  <Row a="Bitola diant." b={`${built.dims.track.toFixed(2)} m`} />
                  <Row a="Distribuição" b={`${Math.round(spec.dyn.frontBias * 100)}/${Math.round((1 - spec.dyn.frontBias) * 100)}`} />
                  <Row a="Pneu" b={`${spec.tire.size} · ${TIRE_KIND[spec.tire.kind]}`} />
                  <Row a="Aro" b={`${Math.round((spec.tire.rim * 2) / 0.0254)}″ · ${spec.tire.spokes} raios`} />
                  <Row a="Suspensão" b={raid ? 'Duplo A · longo curso (raid)' : 'Coilover duplo A-arm'} />
                  <Row a="Tração" b={DRIVE[spec.dyn.drive]} />
                  <Row a="Escape" b={spec.exhaustKind} />
                </Section>
              )}
              {built && (
                <Section title="Controle de qualidade">
                  <div className="space-y-2">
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
                </Section>
              )}
              {mats.length > 0 && (
                <Section title="Materiais PBR">
                  <details className="text-xs">
                    <summary className="cursor-pointer text-zinc-400 hover:text-white">{mats.length} materiais</summary>
                    <div className="mt-2 max-h-48 overflow-y-auto">
                      {mats.map((n) => (
                        <div key={n} className="font-mono text-[10px] text-zinc-500 py-0.5 border-b border-white/[0.05]">
                          {n}
                        </div>
                      ))}
                    </div>
                  </details>
                </Section>
              )}
            </>
          )}

          {tab === 'views' &&
            ['Externas', 'Detalhes'].map((g) => (
              <Section key={g} title={g}>
                <div className="grid grid-cols-2 gap-1.5">
                  {VIEWS.filter((v) => v.group === g).map((v) => (
                    <button
                      key={v.id}
                      onClick={() => p.onView(v.id)}
                      className={`py-2.5 rounded-xl text-xs font-medium transition ${p.view === v.id && !p.driving ? 'bg-amber-400 text-black' : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'}`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </Section>
            ))}

          {tab === 'scene' && (
            <>
              <Section title="Cenário">
                <div className="flex flex-wrap gap-1.5">
                  {ENVS.map((e) => (
                    <Chip key={e.id} on={p.env === e.id} onClick={() => p.onEnv(e.id)}>
                      {e.label}
                    </Chip>
                  ))}
                </div>
              </Section>
              <Section title="Exibição">
                <Switch on={p.spin} onChange={p.onSpin} label="Plataforma giratória" />
                <Switch on={p.wheelsSpin} onChange={p.onWheels} label="Girar rodas" />
                <Switch on={p.wet} onChange={p.onWet} label="Carroceria molhada" />
                <Switch on={p.xray} onChange={p.onXray} label="Raio-X mecânico" />
                <Switch on={p.cut} onChange={p.onCut} label="Cortar teto e vidros" />
              </Section>
              <Section title="Altura / curso da suspensão">
                <div className="flex items-center gap-3">
                  <input type="range" min={-45} max={65} value={p.suspMm} onChange={(e) => p.onSusp(Number(e.target.value))} className="flex-1 accent-amber-400 cursor-pointer" />
                  <span className="font-mono text-xs text-amber-400 w-16 text-right">{p.suspMm > 0 ? `+${p.suspMm}` : p.suspMm} mm</span>
                </div>
              </Section>
              <Section title="Exportar">
                <div className="grid grid-cols-2 gap-2">
                  <ActionBtn onClick={p.onShot}>Imagem PNG</ActionBtn>
                  <ActionBtn onClick={p.onGlb}>Modelo GLB</ActionBtn>
                </div>
              </Section>
            </>
          )}

          {tab === 'action' && (
            <>
              <Section title="Pilotagem">
                <ActionBtn tone={p.driving ? 'stop' : 'go'} onClick={p.onDrive}>
                  {p.driving ? 'Sair da pilotagem' : 'Pilotar veículo'}
                </ActionBtn>
                <p className="text-[11px] text-zinc-500 mt-3 leading-relaxed">
                  <b className="text-zinc-300">W A S D</b> dirigir · <b className="text-zinc-300">Shift</b> nitro · <b className="text-zinc-300">Espaço</b> drift · <b className="text-zinc-300">C</b> câmera · <b className="text-zinc-300">R</b> resetar.
                </p>
              </Section>
              {!p.driving && (
                <Section title="Motor">
                  <div className="space-y-2">
                    <ActionBtn tone={p.engineOn ? 'hot' : 'default'} onClick={p.onEngine}>
                      {p.engineOn ? 'Desligar motor e faróis' : 'Ligar motor'}
                    </ActionBtn>
                    {p.engineOn && <ActionBtn onClick={p.onRev}>Acelerar</ActionBtn>}
                  </div>
                </Section>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  )
}
