import { Component, type PropsWithChildren } from 'react'

export class ErrorBoundary extends Component<PropsWithChildren, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  private reload = () => {
    this.setState({ failed: false })
    window.location.reload()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="grid min-h-screen place-items-center bg-canvas p-4">
        <section role="alert" className="w-full max-w-md space-y-4 rounded-panel border border-edge bg-panel p-6">
          <p className="font-mono text-eyebrow uppercase text-muted">View unavailable</p>
          <h1 className="text-h2 font-semibold text-ink">The dashboard could not display this view.</h1>
          <button type="button" className="min-h-11 rounded-control bg-accent px-4 text-small font-semibold text-accentInk hover:bg-accentHover" onClick={this.reload}>Reload view</button>
        </section>
      </main>
    )
  }
}
