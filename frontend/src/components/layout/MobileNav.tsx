import { Menu, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

interface MobileNavProps {
  children: (close: () => void) => ReactNode
  triggerClassName?: string
}

export function MobileNav({ children, triggerClassName = '' }: MobileNavProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  const wasOpenRef = useRef(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const close = () => setOpen(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!open && wasOpenRef.current) {
      triggerRef.current?.focus()
    }
    wasOpenRef.current = open
    if (!open) return

    dialog?.showModal()
    closeRef.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const desktop = window.matchMedia?.('(min-width: 1024px)')
    desktop?.addEventListener('change', close)
    return () => {
      desktop?.removeEventListener('change', close)
      document.body.style.overflow = previous
      dialog?.close()
    }
  }, [open])

  return (
    <>
      <button ref={triggerRef} type="button" aria-label="Open navigation" aria-expanded={open}
        aria-controls="mobile-nav-drawer" onClick={() => setOpen(true)}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-control hover:bg-inset lg:hidden ${triggerClassName}`}>
        <Menu size={20} aria-hidden />
      </button>
      <dialog ref={dialogRef} id="mobile-nav-drawer" aria-label="Dashboard navigation"
        onCancel={close}
        onKeyDown={(event) => { if (event.key === 'Escape') close() }}
        onClick={(event) => { if (event.target === event.currentTarget) close() }}
        className="m-0 h-dvh max-h-none w-[min(320px,94vw)] bg-panel p-0 text-ink backdrop:bg-canvas backdrop:opacity-75">
        <div className="min-h-full p-3">
          <button ref={closeRef} type="button" aria-label="Close navigation" onClick={close}
            className="mb-2 ml-auto grid h-11 w-11 place-items-center rounded-control border border-edge hover:bg-inset">
            <X size={20} aria-hidden />
          </button>
          {open && children(close)}
        </div>
      </dialog>
    </>
  )
}
