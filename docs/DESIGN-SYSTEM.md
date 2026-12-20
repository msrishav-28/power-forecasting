# POWERGRID ER-I Intelligence — Reconciled Design System Specification

**Status:** Approved for Frontend Overhaul (Dark + Light Dual-Theme Control Room)  
**Sources:** `DESIGN (3).md` (Trigger.dev), `DESIGN (4).md` (Twingate), `DESIGN (5).md` (Nuxt), `DESIGN (6).md` (Factory) — all 4 source files preserved untouched.

---

## 1. Dimension Winner Matrix (No Blended Compromises)

| Dimension | Winning Source | Exact Adopted Rule / Values | Rationale |
|---|---|---|---|
| **Dark Surface Stack** | `DESIGN (5).md` (Nuxt) | `#020618` Void Canvas, `#080e21` Midnight Panel, `#0f172b` Deep Slate inset, `#1d293d` Steel Outline (`1px` border), `#314158` Blue Steel strong ring, `#ffffff` / `#e2e8f0` / `#90a1b9` text hierarchy | Blue-black instrument planes prevent pure-black halation on dense charts/maps while keeping >=7:1 text contrast. |
| **Primary Activation Accent** | `DESIGN (5).md` (Nuxt) | `#00dc82` Nuxt Signal (with `#0f172b` dark ink on filled buttons) in Dark mode; high-contrast `#047857` (with `#ffffff` ink) in Light mode | Crisp, unmistakable active state and primary CTA contrast (`10.4:1` dark, `5.4:1` light). |
| **Alert & Telemetry Accent** | `DESIGN (6).md` (Factory) + `DESIGN (3).md` (Trigger.dev) | `#ee6018` Signal Orange (Factory) for warning/thermal/load telemetry; `#f43f5e` Mute Red (Trigger.dev) for critical faults | Separates operational warnings/faults from primary navigation/activation green. |
| **Secondary Diagram / Series Accent** | `DESIGN (4).md` (Twingate) | `#00cbaa` Circuit Teal (dark) / `#0f766e` (light) for secondary chart/map data series | Keeps multi-series charts legible without rainbow clutter. |
| **Typography & Numeric Voice** | `DESIGN (6).md` (Factory) + `DESIGN (5).md` (Nuxt) | Sans UI (`Inter` / system grotesk) + `JetBrains Mono` 12px uppercase eyebrows/IDs/badges (`letter-spacing: 0.08em`), strict `font-variant-numeric: tabular-nums` on all metrics | Instrument-panel clarity; numbers never jitter horizontally on updates. |
| **Spacing Grid & Density** | `DESIGN (5).md` (Nuxt) | `4px` base unit (`4, 8, 12, 16, 20, 24, 32px`), compact control-room density (`16px` card padding, `12px–16px` gaps, `1440px` max content width) | Fits KPIs, charts, maps, and live action rails comfortably without marketing-page whitespace bloat. |
| **Shapes & Radii** | `DESIGN (5).md` (Nuxt) | Strictly 3 radii: `8px` cards/panels/map frames, `6px` buttons/inputs/tabs, `9999px` status badges & pills | Eliminates mismatched `22px`/`26px`/`16px` corners. |
| **Elevation & Borders** | `DESIGN (5).md` (Nuxt) + `DESIGN (6).md` (Factory) | **Zero blurred drop shadows and zero glassmorphism.** Depth via stepped tonal surfaces + crisp `1px` perimeter rings (`0 0 0 1px var(--border-subtle)`) | Reads as engineered instrumentation rather than generic frosted SaaS cards. |
| **Layout & Navigation** | `DESIGN (5).md` (Nuxt) | Single `64px` sticky TopNav (route breadcrumb, ER-I region status pill, Light/Dark theme toggle, Refresh) + `272px` Sidebar on `lg+` (single brand mark + 4 routes + Situation Board) + `RightRail` (`xl+` stack, `<xl` keyboard tabs) | Removes duplicate brand header and keeps primary navigation predictable. |
| **Motion** | `DESIGN (6).md` (Factory) | `150ms–200ms` mechanical `cubic-bezier(0.4, 0, 0.2, 1)` transitions on `transform`, `opacity`, and colors only; global `@media (prefers-reduced-motion: reduce)` instant/calm override | Responsive CLI-like switch feel with zero layout shift (CLS = 0) and full motion-safety. |

---

## 2. CSS Custom Properties (Authoritative Token Table)

All components must reference semantic CSS variables / Tailwind theme tokens — **zero raw hex values in TSX components**.

```css
/* Light Theme (and fallback) */
:root,
[data-theme='light'] {
  color-scheme: light;
  --bg-canvas: #f8fafc;
  --bg-panel: #ffffff;
  --bg-inset: #f1f5f9;
  --bg-elevated: #e2e8f0;
  --border-subtle: #e2e8f0;
  --border-strong: #cbd5e1;

  --text-primary: #0f172a;
  --text-secondary: #334155;
  --text-muted: #475569;

  --accent-primary: #047857;
  --accent-primary-hover: #065f46;
  --accent-primary-ink: #ffffff;

  --status-ok: #047857;
  --status-ok-bg: rgba(4, 120, 87, 0.12);
  --status-warn: #c2410c;
  --status-warn-bg: rgba(194, 65, 12, 0.12);
  --status-crit: #b91c1c;
  --status-crit-bg: rgba(185, 28, 28, 0.12);
  --status-info: #1d4ed8;
  --status-info-bg: rgba(29, 78, 216, 0.12);

  --chart-1: #047857;
  --chart-2: #c2410c;
  --chart-3: #0f766e;
  --chart-4: #1d4ed8;
  --chart-grid: rgba(15, 23, 42, 0.08);
  --chart-axis: #475569;

  --focus-ring: #047857;
}

/* Dark Theme (Primary Control Room — Nuxt Void/Midnight + Factory Signal) */
[data-theme='dark'] {
  color-scheme: dark;
  --bg-canvas: #020618;
  --bg-panel: #080e21;
  --bg-inset: #0f172b;
  --bg-elevated: #172036;
  --border-subtle: #1d293d;
  --border-strong: #314158;

  --text-primary: #ffffff;
  --text-secondary: #e2e8f0;
  --text-muted: #90a1b9;

  --accent-primary: #00dc82;
  --accent-primary-hover: #22e596;
  --accent-primary-ink: #0f172b;

  --status-ok: #00dc82;
  --status-ok-bg: rgba(0, 220, 130, 0.14);
  --status-warn: #ee6018;
  --status-warn-bg: rgba(238, 96, 24, 0.16);
  --status-crit: #f43f5e;
  --status-crit-bg: rgba(244, 63, 94, 0.16);
  --status-info: #38bdf8;
  --status-info-bg: rgba(56, 189, 248, 0.14);

  --chart-1: #00dc82;
  --chart-2: #ee6018;
  --chart-3: #00cbaa;
  --chart-4: #f43f5e;
  --chart-grid: rgba(144, 161, 185, 0.12);
  --chart-axis: #90a1b9;

  --focus-ring: #00dc82;
}
```

### Theme Persistence & No-Flicker Boot
- Default theme: **dark** (`data-theme="dark"`), stored in `localStorage` under `'powergrid-theme'`, falling back to `window.matchMedia('(prefers-color-scheme: light)')` only if unset, or defaulting cleanly to dark control room.
- Inline `<script>` in `frontend/index.html` sets `document.documentElement.dataset.theme` **before** React mounts so there is zero white flash on reload (`rendering-hydration-no-flicker`).

---

## 3. Component & UX Contract

- **No `@tremor/react`:** All cards, KPI tiles, status badges, and action buttons are native Tailwind components backed by CSS tokens.
- **Map Basemap (`CorridorMap`):** Theme-reactive CARTO basemaps (`dark_all` in dark mode, `light_all` in light mode, configurable via `VITE_MAP_TILE_URL`) + inline tile-error notice + vector-only fallback + keyboard corridor selector list + non-color line dash cues (`Low` solid, `Medium` long-dash, `High` short-dash, `Critical` thick double-pattern) + explicit map legend.
- **Required States on Every Surface:** Loading skeletons, fetch error + `Retry` button, 0-match empty state + `Reset filters` button, live mutation `role="alert"` error banners, `NotFoundPage` (`*`), and `ErrorBoundary`.
- **Accessibility (WCAG 2.2 AA):** Skip link to `#main-content`, semantic landmarks, WAI-ARIA APG `Tabs` (`Home`/`End` jump to first/last), `MobileNav` close-only focus restoration + focus trap, `>= 24×24 CSS px` interactive targets (`>= 44×44 px` on mobile), `scroll-margin-top` for sticky header clearance, `tabular-nums` on telemetry.
