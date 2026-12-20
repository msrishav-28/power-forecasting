import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-4">
      <section className="w-full max-w-md space-y-4 rounded-panel border border-edge bg-panel p-6">
        <p className="font-mono text-eyebrow uppercase text-muted">404</p>
        <h1 className="text-h2 font-semibold text-ink">Page not found</h1>
        <Link to="/dashboard" className="inline-flex items-center min-h-11 rounded-control bg-accent px-4 text-small font-semibold text-accentInk hover:bg-accentHover">Back to dashboard</Link>
      </section>
    </main>
  )
}
