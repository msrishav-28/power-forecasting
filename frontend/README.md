# POWERGRID ER-I Frontend

Vite-based operator dashboard for the POWERGRID ER-I Intelligence project.

## Commands

```bash
npm install
npm run dev
npm test
npm run lint
npm run build
npm run sync:data
```

## Environment

Create a local `.env` from `.env.example`:

```bash
VITE_API_BASE_URL=http://localhost:8000
```

Optional `VITE_MAP_TILE_DARK_URL` and `VITE_MAP_TILE_LIGHT_URL` override the default map tiles. See `.env.example` for URL templates.

## Snapshot boot

The app reads static contracts from:

- `public/snapshots/meta.json`
- `public/snapshots/assets.json`
- `public/snapshots/grid.json`
- `public/snapshots/corridors.json`

Snapshot charts are available while signed out. Use the top bar to switch between **Dark** and **Light** or select **Sign in** with operator credentials for live predictions and AI actions.

Refresh snapshots with:

```bash
npm run sync:data
```

## Deployment

Deploy this directory to Vercel (`https://power-forecasting.vercel.app`).

- Framework Preset: `Vite`
- Root Directory: `frontend`
- Build Command: `npm run build`
- Output Directory: `dist`

`vercel.json` rewrites `/(.*)` to `/index.html` so direct links and refreshes work with `BrowserRouter`.
