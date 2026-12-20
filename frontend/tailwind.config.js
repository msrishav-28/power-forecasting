/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-canvas)',
        panel: 'var(--bg-panel)',
        inset: 'var(--bg-inset)',
        elevated: 'var(--bg-elevated)',
        edge: 'var(--border-subtle)',
        edgeStrong: 'var(--border-strong)',
        ink: 'var(--text-primary)',
        inkSecondary: 'var(--text-secondary)',
        muted: 'var(--text-muted)',
        accent: 'var(--accent-primary)',
        accentHover: 'var(--accent-primary-hover)',
        accentInk: 'var(--accent-primary-ink)',
        statusOk: 'var(--status-ok)',
        statusOkBg: 'var(--status-ok-bg)',
        statusWarn: 'var(--status-warn)',
        statusWarnBg: 'var(--status-warn-bg)',
        statusCrit: 'var(--status-crit)',
        statusCritBg: 'var(--status-crit-bg)',
        statusInfo: 'var(--status-info)',
        statusInfoBg: 'var(--status-info-bg)',
      },
      fontSize: {
        display: ['1.875rem', { lineHeight: '1.15', letterSpacing: '-0.02em' }],
        h2: ['1.375rem', { lineHeight: '1.25', letterSpacing: '-0.015em' }],
        h3: ['1rem', { lineHeight: '1.35', letterSpacing: '-0.01em' }],
        metric: ['1.75rem', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
        body: ['0.9375rem', { lineHeight: '1.55' }],
        small: ['0.8125rem', { lineHeight: '1.45' }],
        eyebrow: ['0.75rem', { lineHeight: '1.1', letterSpacing: '0.08em' }],
      },
      borderRadius: {
        panel: '8px',
        card: '8px',
        control: '6px',
        pill: '9999px',
      },
      spacing: {
        gutter: '1rem',
        'gutter-lg': '1.25rem',
        pane: '1rem',
        'pane-lg': '1.25rem',
      },
      maxWidth: {
        content: '1440px',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        body: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      transitionTimingFunction: {
        switch: 'cubic-bezier(0.4, 0, 0.2, 1)',
      },
    },
  },
  plugins: [],
}
