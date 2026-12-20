import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

export interface SelectOption {
  value: string
  label: string
}

interface SelectProps {
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  className?: string
  triggerClassName?: string
}

export function Select({
  label,
  value,
  options,
  onChange,
  className = '',
  triggerClassName = 'h-[38px] max-sm:h-11',
}: SelectProps) {
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const labelId = useId()
  const listboxId = useId()

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  )
  const activeOption = options[selectedIndex] ?? options[0]

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function openMenu(initialIndex = selectedIndex) {
    setHighlighted(Math.max(0, Math.min(options.length - 1, initialIndex)))
    setOpen(true)
  }

  function selectValue(nextValue: string) {
    onChange(nextValue)
    setOpen(false)
    triggerRef.current?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!options.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        openMenu((selectedIndex + 1) % options.length)
      } else {
        setHighlighted((idx) => (idx + 1) % options.length)
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openMenu((selectedIndex - 1 + options.length) % options.length)
      } else {
        setHighlighted((idx) => (idx - 1 + options.length) % options.length)
      }
    } else if (event.key === 'Home') {
      event.preventDefault()
      if (!open) openMenu(0)
      else setHighlighted(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      if (!open) openMenu(options.length - 1)
      else setHighlighted(options.length - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (open) {
        event.preventDefault()
        const target = options[highlighted]
        if (target) selectValue(target.value)
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
  }

  return (
    <div ref={containerRef} className={`flex flex-col gap-2 ${className}`}>
      <span id={labelId} className="block text-small font-medium text-ink">
        {label}
      </span>
      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-labelledby={labelId}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          aria-activedescendant={open && options[highlighted] ? `${listboxId}-opt-${highlighted}` : undefined}
          onClick={() => (open ? setOpen(false) : openMenu())}
          onKeyDown={handleKeyDown}
          className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-control border bg-inset px-3 text-left text-small tabular-nums text-ink transition-colors ${
            open ? 'border-accent' : 'border-edgeStrong hover:border-accent'
          } ${triggerClassName}`}
        >
          <span className="truncate">{activeOption?.label ?? value}</span>
          <ChevronDown
            size={16}
            aria-hidden
            className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180 text-accent' : ''}`}
          />
        </button>

        {open && (
          <div
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto rounded-card border border-edgeStrong bg-panel p-1"
          >
            {options.map((option, index) => {
              const isSelected = option.value === value
              const isHighlighted = index === highlighted
              return (
                <button
                  key={option.value}
                  id={`${listboxId}-opt-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlighted(index)}
                  onClick={() => selectValue(option.value)}
                  className={`flex min-h-[36px] w-full items-center justify-between gap-2 rounded-control px-3 py-1.5 text-left text-small tabular-nums transition-colors max-sm:min-h-11 ${
                    isSelected
                      ? 'bg-inset font-medium text-accent'
                      : isHighlighted
                        ? 'bg-inset text-ink'
                        : 'text-inkSecondary hover:bg-inset hover:text-ink'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected && <Check size={14} aria-hidden className="shrink-0 text-accent" />}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
