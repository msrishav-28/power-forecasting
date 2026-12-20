import type { PropsWithChildren, ReactNode } from 'react'

interface SectionCardProps extends PropsWithChildren {
  title: string
  eyebrow?: string
  action?: ReactNode
  className?: string
}

export function SectionCard({ title, eyebrow, action, className, children }: SectionCardProps) {
  return (
    <section className={`min-w-0 rounded-panel border border-edge bg-panel p-4 ${className ?? ''}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-stretch gap-3">
          <span aria-hidden className="w-[3px] shrink-0 rounded-pill bg-accent" />
          <div className="min-w-0">
            {eyebrow ? (
              <p className="font-mono text-eyebrow uppercase text-muted">{eyebrow}</p>
            ) : null}
            <h3 className="mt-1 text-h3 font-semibold text-ink">{title}</h3>
          </div>
        </div>
        {action ? <div className="max-w-full">{action}</div> : null}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}
