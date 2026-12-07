import { memo, useEffect, useMemo, useState } from 'react'
import type { CarSpec } from '../three/specs'
import { preloadWrapForPattern } from '../three/livery'
import { ChevronIcon, Chip, CloseIcon } from './parts'

type Cat = 'all' | 'wrc' | 'raid'

export const isRaid = (s: CarSpec) => s.aeroStyle === 'raid'

export const CarMenu = memo(function CarMenu({
  specs,
  idx,
  onPick,
  onClose,
}: {
  specs: CarSpec[]
  idx: number
  onPick: (i: number) => void
  onClose: () => void
}) {
  const [cat, setCat] = useState<Cat>(isRaid(specs[idx]) ? 'raid' : 'all')

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const list = useMemo(
    () =>
      specs
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => (cat === 'all' ? true : cat === 'raid' ? isRaid(s) : !isRaid(s))),
    [specs, cat],
  )
  const nRaid = useMemo(() => specs.filter(isRaid).length, [specs])

  return (
    <>
      <div className="absolute inset-0 z-30 bg-black/50 animate-[fade_.15s_ease-out]" onClick={onClose} />
      <aside className="absolute z-40 left-0 top-0 bottom-0 w-full max-w-[360px] flex flex-col bg-[#0b0d12]/[0.97] border-r border-white/10 shadow-2xl animate-[slideL_.18s_ease-out] [contain:layout_paint]">
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-amber-400">Garagem</div>
            <div className="text-lg font-semibold text-white leading-tight">{specs.length} veículos</div>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors">
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-1.5 px-5 pb-3">
          <Chip on={cat === 'all'} onClick={() => setCat('all')}>
            Todos
          </Chip>
          <Chip on={cat === 'wrc'} onClick={() => setCat('wrc')}>
            WRC · {specs.length - nRaid}
          </Chip>
          <Chip on={cat === 'raid'} onClick={() => setCat('raid')}>
            Deserto · {nRaid}
          </Chip>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-6 space-y-1 [scrollbar-width:thin] [contain:layout_style_paint]">
          {list.map(({ s, i }) => {
            const on = i === idx
            return (
              <button
                key={s.id}
                onClick={() => onPick(i)}
                onPointerEnter={() => void preloadWrapForPattern(s.livery.pattern)}
                className={`w-full group flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors ${on ? 'bg-white/[0.1] ring-1 ring-amber-400/60' : 'hover:bg-white/[0.06]'}`}
              >
                <span
                  className="relative w-12 h-12 shrink-0 rounded-lg overflow-hidden border border-white/10"
                  style={{ background: `linear-gradient(135deg, ${s.livery.base} 0 52%, ${s.livery.a1} 52% 78%, ${s.livery.a2} 78%)` }}
                >
                  <span className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">{s.livery.number}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-zinc-500">{String(i + 1).padStart(2, '0')}</span>
                    <span className={`truncate text-sm font-semibold ${on ? 'text-white' : 'text-zinc-200'}`}>{s.name.replace('Rally ', '')}</span>
                  </span>
                  <span className="block truncate text-[11px] text-zinc-500 mt-0.5">{s.tag.split('·')[0].trim()}</span>
                  <span className="flex gap-2 mt-1 text-[10px] text-zinc-400 font-mono">
                    <span>{s.dyn.power} cv</span>
                    <span>{s.dyn.mass} kg</span>
                    <span className="uppercase">{s.dyn.drive}</span>
                  </span>
                </span>
                <ChevronIcon className={`w-4 h-4 shrink-0 transition-colors ${on ? 'text-amber-400' : 'text-zinc-700 group-hover:text-zinc-400'}`} />
              </button>
            )
          })}
        </div>
      </aside>
    </>
  )
})
