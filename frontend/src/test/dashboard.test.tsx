import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '../context/auth-context'
import { AuthDialog } from '../components/shared/AuthDialog'
import { LiveCorridorModelPanel } from '../components/module3/LiveCorridorModelPanel'
import { TopNav } from '../components/layout/TopNav'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '../api/client'
import { MobileNav } from '../components/layout/MobileNav'
import { Tab, TabPanel, Tabs, TabsList } from '../components/layout/Tabs'
import { LiveAssetModelPanel } from '../components/module1/LiveAssetModelPanel'
import { LiveGridModelPanel } from '../components/module2/LiveGridModelPanel'
import { CorridorMap } from '../components/module3/CorridorMap'
import { ErrorBoundary } from '../components/shared/ErrorBoundary'
import { FilterBar } from '../components/shared/FilterBar'
import { LLMInsightPanel } from '../components/shared/LLMInsightPanel'
import { DashboardFiltersProvider } from '../context/dashboard-context'
import { useDashboardFilters } from '../hooks/use-dashboard-filters'
import { ThemeProvider } from '../context/theme-context'
import { useTheme } from '../hooks/use-theme'
import type { AssetCard, AssetSnapshot, CorridorsSnapshot, GridSnapshot, MetaSnapshot } from '../lib/contracts'
import { getIstScenarioClock } from '../lib/format'
import { GridPage } from '../pages/GridPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { OverviewPage } from '../pages/OverviewPage'

const metaFixture: MetaSnapshot = {
  generatedAt: '2025-01-01T00:00:00Z',
  app: {
    title: 'POWERGRID ER-I',
    region: 'Eastern Region I',
    deployment: 'local',
    frontend: 'React',
    backend: 'FastAPI',
    database: 'PostgreSQL',
    llm: 'Gemini',
    rag: 'Chroma',
  },
  filters: {
    states: ['Bihar', 'Jharkhand', 'Odisha', 'Sikkim', 'West Bengal'],
    voltageLevels: [132, 220, 400, 765],
    defaultDateRange: { start: '2023-01-01', end: '2024-12-31' },
  },
  overview: {
    assetCount: 2,
    sensorReadingCount: 100,
    outageCount: 2,
    corridorCount: 2,
    criticalAssets: 1,
    highRiskCorridors: 1,
    currentDemandMw: 14200,
    peakDllPct: 88,
  },
}

const assetA: AssetCard = {
  assetId: 'TX-BIH-001',
  substation: 'Patna Grid',
  state: 'Bihar',
  capacityMva: 315,
  voltageKv: 400,
  ageYears: 14,
  manufacturer: 'BHEL',
  faultType: 'thermal_aging',
  lastMaintenance: '2024-06-15',
  healthIndex: 52,
  healthDelta30d: -4,
  rulDays: 180,
  rulBand: { low: 140, high: 220 },
  anomaly: {
    score: 0.78,
    threshold: 0.65,
    isDetected: true,
    drivers: [{ feature: 'oil_temp', score: 0.55, severity: 'High' }],
  },
  status: 'critical',
  latestReadings: { oilTemp: 82, windingTemp: 94, loadPct: 89, h2Ppm: 140, ch4Ppm: 35, coPpm: 210 },
  history: [{ date: '2024-12-30', value: 52 }],
  sensors7d: [{ timestamp: '2024-12-30T10:00:00', oil_temp: 82, winding_temp: 94, load_pct: 89 }],
  gases30d: [{ timestamp: '2024-12-30T10:00:00', h2_ppm: 140, ch4_ppm: 35, co_ppm: 210 }],
}

const assetB: AssetCard = {
  ...assetA,
  assetId: 'TX-WB-002',
  substation: 'Siliguri',
  state: 'West Bengal',
  voltageKv: 220,
  status: 'stable',
  healthIndex: 91,
  rulDays: 1200,
}

const assetsFixture: AssetSnapshot = {
  assets: [assetA, assetB],
  statusCounts: { critical: 1, stable: 1 },
  states: ['Bihar', 'West Bengal'],
  voltageLevels: [220, 400],
}

const gridFixture: GridSnapshot = {
  currentDemandMw: 14200,
  demandDeltaMw: 120,
  gridFrequencyHz: 50.01,
  outagesToday: 1,
  peakDllPct: 88,
  weather: { temperatureC: 24, windSpeedMs: 3.8, solarRadiationWm2: 520, rainfallMm: 0 },
  loadHistory: [{ date: '2024-12-31', actualMw: 14100 }],
  loadForecast: [{ date: '2025-01-01', forecastMw: 14550, lowerMw: 14000, upperMw: 15100 }],
  outageFeed: [
    {
      timestamp: '2024-12-30T23:00:00',
      lineId: 'LN-BIH-400-1',
      state: 'Bihar',
      rootCause: 'Lightning',
      durationHours: 1.5,
      voltageKv: 400,
      confidence: 0.91,
    },
  ],
  causeDistribution: [{ cause: 'Lightning', count: 1 }],
  failureHeatmap: [{ rootCause: 'Lightning', ageGroup: '10-20 yrs', count: 1, ratio: 0.5 }],
  generationMix: [{ source: 'Thermal', mw: 10000, pct: 70 }],
}

const corridorsFixture: CorridorsSnapshot = {
  segments: [
    {
      segmentId: 'COR-BIH-01',
      states: 'Bihar',
      voltageKv: 400,
      lengthKm: 42,
      terrainSlope: 5.2,
      baseNdvi: 0.45,
      lastInspection: '2024-11-12',
      latestNdvi: 0.72,
      delta3m: 0.14,
      delta6m: 0.21,
      riskLabel: 'Critical',
      changeFlag: 'Significant',
      geometry: [
        [25.5, 85.1],
        [25.8, 85.6],
      ],
      history: [{ month: '2024-12-01', ndvi: 0.72 }],
      forecast: [{ month: '2025-01-01', forecastNdvi: 0.76, lowerNdvi: 0.7, upperNdvi: 0.82 }],
    },
    {
      segmentId: 'COR-WB-02',
      states: 'West Bengal',
      voltageKv: 220,
      lengthKm: 28,
      terrainSlope: 3.1,
      baseNdvi: 0.35,
      lastInspection: '2024-11-20',
      latestNdvi: 0.38,
      delta3m: 0.02,
      delta6m: 0.03,
      riskLabel: 'Low',
      changeFlag: 'Stable',
      geometry: [
        [22.6, 88.3],
        [22.9, 88.5],
      ],
      history: [{ month: '2024-12-01', ndvi: 0.38 }],
      forecast: [{ month: '2025-01-01', forecastNdvi: 0.39, lowerNdvi: 0.35, upperNdvi: 0.43 }],
    },
  ],
  alerts: [
    {
      segmentId: 'COR-BIH-01',
      states: 'Bihar',
      voltageKv: 400,
      latestNdvi: 0.72,
      delta3m: 0.14,
      riskLabel: 'Critical',
      recommendedAction: 'Trim dense vegetation within 72h',
    },
  ],
  riskSummary: [{ riskLabel: 'Critical', count: 1 }],
  changeSummary: [{ flag: 'Significant', count: 1 }],
}

function mockSnapshotFetch(overrides?: { failMeta?: boolean }) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (url.includes('/snapshots/meta.json')) {
      if (overrides?.failMeta) return new Response('Server error', { status: 500 })
      return Response.json(metaFixture)
    }
    if (url.includes('/snapshots/assets.json')) return Response.json(assetsFixture)
    if (url.includes('/snapshots/grid.json')) return Response.json(gridFixture)
    if (url.includes('/snapshots/corridors.json')) return Response.json(corridorsFixture)
    return new Response('Not found', { status: 404 })
  })
}

function HydrateMeta({ children }: { children: ReactNode }) {
  const { hydrateFromMeta } = useDashboardFilters()
  useEffect(() => {
    hydrateFromMeta(metaFixture)
  }, [hydrateFromMeta])
  return <>{children}</>
}

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <QueryClientProvider client={client}>
          <DashboardFiltersProvider>
            <HydrateMeta>{ui}</HydrateMeta>
          </DashboardFiltersProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

function ThemeHarness() {
  const { theme, toggleTheme } = useTheme()
  return (
    <button type="button" onClick={toggleTheme}>
      Theme: {theme}
    </button>
  )
}

describe('GridPulse frontend overhaul verification', () => {
  it('persists Dark/Light theme changes and updates document dataset', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    )

    const toggle = screen.getByRole('button', { name: /Theme: dark/i })
    expect(document.documentElement.dataset.theme).toBe('dark')

    await user.click(toggle)
    expect(screen.getByRole('button', { name: /Theme: light/i })).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('powergrid-theme')).toBe('light')
  })

  it('keeps MobileNav closed on initial mount without stealing focus, then restores focus on close', async () => {
    const user = userEvent.setup()
    render(
      <MobileNav>
        {(close) => (
          <button type="button" onClick={close}>
            Navigate item
          </button>
        )}
      </MobileNav>,
    )

    const trigger = screen.getByRole('button', { name: 'Open navigation' })
    expect(document.activeElement).not.toBe(trigger)
    expect(document.activeElement).not.toBe(screen.queryByRole('button', { name: 'Close navigation' }))

    await user.click(trigger)
    const closeButton = screen.getByRole('button', { name: 'Close navigation' })
    expect(document.activeElement).toBe(closeButton)

    await user.click(closeButton)
    expect(document.activeElement).toBe(trigger)
  })

  it('supports Home and End keyboard navigation in Tabs per WAI-ARIA APG', async () => {
    const user = userEvent.setup()
    render(
      <Tabs defaultValue="two">
        <TabsList ariaLabel="Inspection panels">
          <Tab value="one">First</Tab>
          <Tab value="two">Second</Tab>
          <Tab value="three">Third</Tab>
        </TabsList>
        <TabPanel value="one">Panel One</TabPanel>
        <TabPanel value="two">Panel Two</TabPanel>
        <TabPanel value="three">Panel Three</TabPanel>
      </Tabs>,
    )

    const firstTab = screen.getByRole('tab', { name: 'First' })
    const secondTab = screen.getByRole('tab', { name: 'Second' })
    const thirdTab = screen.getByRole('tab', { name: 'Third' })

    secondTab.focus()
    await user.keyboard('{End}')
    expect(document.activeElement).toBe(thirdTab)
    expect(thirdTab).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Home}')
    expect(document.activeElement).toBe(firstTab)
    expect(firstTab).toHaveAttribute('aria-selected', 'true')
  })

  it('computes IST scenario clock regardless of host timezone', () => {
    // 2026-06-30T19:30:00Z + 05:30 = 2026-07-01T01:00:00 IST
    const clock = getIstScenarioClock(new Date('2026-06-30T19:30:00Z'))
    expect(clock).toEqual({ month: 7, hour: 1, zoneLabel: 'IST' })
  })

  it('allows clearing End date and selecting Voltage via custom accessible Select in FilterBar', async () => {
    const user = userEvent.setup()
    renderWithProviders(<FilterBar meta={metaFixture} />)

    const endInput = screen.getByLabelText('End date') as HTMLInputElement
    expect(endInput.value).toBe('2024-12-31')

    fireEvent.change(endInput, { target: { value: '' } })
    expect(endInput.value).toBe('')

    const voltageCombo = screen.getByRole('combobox', { name: 'Voltage' })
    expect(voltageCombo).toHaveTextContent('All levels')
    await user.click(voltageCombo)
    await user.click(screen.getByRole('option', { name: '400 kV' }))
    expect(voltageCombo).toHaveTextContent('400 kV')

    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(endInput.value).toBe('2024-12-31')
    expect(voltageCombo).toHaveTextContent('All levels')
  })

  it('reacts to filters on OverviewPage, renders empty state + Reset, and renders SnapshotError on failure', async () => {
    mockSnapshotFetch()
    const user = userEvent.setup()
    renderWithProviders(
      <>
        <FilterBar meta={metaFixture} />
        <OverviewPage />
      </>,
    )

    await waitFor(() => expect(screen.getByText('Operations overview')).toBeInTheDocument())
    expect(screen.getByText(/TX-BIH-001 · Bihar · 400 kV/)).toBeInTheDocument()
    expect(screen.getByText(/TX-WB-002 · West Bengal · 220 kV/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Bihar' }))
    expect(screen.queryByText(/TX-BIH-001 · Bihar · 400 kV/)).not.toBeInTheDocument()
    expect(screen.getByText(/TX-WB-002 · West Bengal · 220 kV/)).toBeInTheDocument()

    // Uncheck remaining active states to trigger EmptyState
    for (const s of ['Jharkhand', 'Odisha', 'Sikkim', 'West Bengal']) {
      await user.click(screen.getByRole('button', { name: s }))
    }
    expect(screen.getByText('No records match the selected filters.')).toBeInTheDocument()

    const resets = screen.getAllByRole('button', { name: 'Reset filters' })
    await user.click(resets[resets.length - 1])
    await waitFor(() => expect(screen.getByText('Operations overview')).toBeInTheDocument())
  })

  it('renders SnapshotError with Retry when snapshot loading fails', async () => {
    mockSnapshotFetch({ failMeta: true })
    renderWithProviders(<OverviewPage />)

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Unable to load dashboard data.'))
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('keeps GridPage regional charts visible when West Bengal has 0 outages and when End date is cleared', async () => {
    mockSnapshotFetch()
    const user = userEvent.setup()
    renderWithProviders(
      <>
        <FilterBar meta={metaFixture} />
        <GridPage />
      </>,
    )

    await waitFor(() => expect(screen.getByText('Grid Operations')).toBeInTheDocument())
    expect(screen.getByText(/LN-BIH-400-1/)).toBeInTheDocument()

    // Select only West Bengal (which has 0 outageFeed items in gridFixture)
    for (const s of ['Bihar', 'Jharkhand', 'Odisha', 'Sikkim']) {
      await user.click(screen.getByRole('button', { name: s }))
    }
    expect(screen.getByText('Grid Operations')).toBeInTheDocument()
    expect(screen.getByText('No outages match the current filters.')).toBeInTheDocument()

    // Clearing End date should not break GridPage
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '' } })
    expect(screen.getByText('Grid Operations')).toBeInTheDocument()
  })

  it('aborts in-flight asset prediction and resets stale RUL on asset change', async () => {
    let capturedSignal: AbortSignal | undefined
    vi.spyOn(apiClient, 'post').mockImplementation((_url, _body, config) => {
      capturedSignal = config?.signal as AbortSignal | undefined
      return new Promise(() => {})
    })

    const client = new QueryClient()
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <LiveAssetModelPanel key={assetA.assetId} asset={assetA} />
      </QueryClientProvider>,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Refresh RUL' }))
    expect(capturedSignal?.aborted).toBe(false)

    rerender(
      <QueryClientProvider client={client}>
        <LiveAssetModelPanel key={assetB.assetId} asset={assetB} />
      </QueryClientProvider>,
    )
    expect(capturedSignal?.aborted).toBe(true)
    expect(screen.getByText('TX-WB-002')).toBeInTheDocument()
  })

  it('displays IST scenario label cleanly on LiveGridModelPanel', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <LiveGridModelPanel grid={gridFixture} />
      </QueryClientProvider>,
    )
    expect(screen.getByText(/IST$/)).toBeInTheDocument()
  })

  it('omits null chunk/page metadata and clears insight on subjectKey change in LLMInsightPanel', async () => {
    vi.spyOn(apiClient, 'post').mockImplementation(async (url) => {
      if (url === '/api/llm/insight') {
        return { data: { text: 'Inspect bushing oil.', cached: false, expires_at: '2025-01-01T02:00:00Z' } }
      }
      return {
        data: {
          answer: 'Thermal threshold exceeded.',
          citations: [{ title: 'ER-I Maintenance SOP', source: 'sop.pdf', page: null, chunk: null }],
        },
      }
    })

    const client = new QueryClient()
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <LLMInsightPanel
          scope="asset"
          subjectKey={assetA.assetId}
          title="Asset advisory"
          context={{ assetId: assetA.assetId }}
          prompt="Summarize"
        />
      </QueryClientProvider>,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Generate operator brief' }))
    await waitFor(() => expect(screen.getByText('Inspect bushing oil.')).toBeInTheDocument())

    await user.type(screen.getByLabelText('Document question'), 'Why high oil temp?')
    await user.click(screen.getByRole('button', { name: 'Search indexed documents' }))
    await waitFor(() => expect(screen.getByText('ER-I Maintenance SOP')).toBeInTheDocument())
    expect(screen.queryByText(/chunk/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/page/i)).not.toBeInTheDocument()

    rerender(
      <QueryClientProvider client={client}>
        <LLMInsightPanel
          scope="asset"
          subjectKey={assetB.assetId}
          title="Asset advisory"
          context={{ assetId: assetB.assetId }}
          prompt="Summarize"
        />
      </QueryClientProvider>,
    )
    expect(screen.queryByText('Inspect bushing oil.')).not.toBeInTheDocument()
  })

  it('supports keyboard selection and renders distinct risk legend tiers in CorridorMap', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <CorridorMap
          segments={corridorsFixture.segments}
          selectedSegmentId="COR-BIH-01"
          onSelect={onSelect}
        />
      </ThemeProvider>,
    )

    expect(screen.getByText('Risk legend')).toBeInTheDocument()
    for (const tier of ['Low', 'Medium', 'High', 'Critical']) {
      expect(screen.getByText(tier)).toBeInTheDocument()
    }

    const wbButton = screen.getByRole('button', { name: /COR-WB-02/ })
    expect(wbButton).toHaveAttribute('aria-pressed', 'false')
    wbButton.focus()
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledWith('COR-WB-02')
  })

  it('renders ErrorBoundary recovery alert and NotFoundPage back link', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    function Boom(): ReactNode {
      throw new Error('Render crash')
    }

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('The dashboard could not display this view.')
    expect(screen.getByRole('button', { name: 'Reload view' })).toBeInTheDocument()
    consoleSpy.mockRestore()

    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    )
    expect(screen.getByText('Page not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/dashboard')
  })
})

const originalAdapter = apiClient.defaults.adapter
beforeEach(() => {
  apiClient.defaults.adapter = async () => { throw new Error('Offline fixture') }
})
afterEach(() => {
  apiClient.defaults.adapter = originalAdapter
  sessionStorage.clear()
})

function mockModels(loaded: boolean) {
  const model = { loaded, reason: loaded ? null : 'Memory limit reached.' }
  return vi.spyOn(apiClient, 'get').mockResolvedValue({
    data: { active_profile: loaded ? 'full' : 'core', models: { dll: model, vegetation_forecast: model } },
  })
}

it('opens sign-in on asset 401, stores the login and sends Bearer on retry', async () => {
  const user = userEvent.setup()
  const login = vi.fn()
  const authorization = vi.fn()
  apiClient.defaults.adapter = async config => {
    const response = { config, headers: {}, status: 200, statusText: 'OK' }
    if (config.url === '/api/auth/login') {
      login(config.method, JSON.parse(config.data))
      return { ...response, data: { username: 'operator', access_token: 'jwt', expires_at: '2099-01-01T00:00:00Z' } }
    }
    if (config.url === '/api/capabilities') return { ...response, data: { models: {}, active_profile: 'full' } }
    authorization(config.headers.Authorization)
    throw { isAxiosError: true, config, response: { ...response, status: 401 } }
  }
  renderWithProviders(<AuthProvider><TopNav meta={metaFixture} /><LiveAssetModelPanel asset={assetA} /><AuthDialog /></AuthProvider>)
  await user.click(screen.getByText('Refresh RUL'))
  expect(await screen.findByRole('dialog')).toBeVisible()
  await user.type(screen.getByLabelText('Password'), 'secret{Enter}')
  await screen.findByText(/Sign out/)
  expect(login).toHaveBeenCalledWith('post', { username: 'operator', password: 'secret' })
  expect(sessionStorage.getItem('powergrid-operator-token')).toBe('jwt')
  await user.click(screen.getByText('Refresh RUL'))
  await screen.findByRole('dialog')
  expect(authorization).toHaveBeenLastCalledWith('Bearer jwt')
  expect(sessionStorage.getItem('powergrid-operator-token')).toBeNull()
})

it('pauses DLL and vegetation forecasts in core mode', async () => {
  const get = mockModels(false)
  renderWithProviders(<><LiveGridModelPanel grid={gridFixture} /><LiveCorridorModelPanel segment={corridorsFixture.segments[0]} /></>)
  expect(await screen.findAllByText(/Paused/)).toHaveLength(2)
  expect(screen.getByText(/snapshot DLL values/i)).toBeVisible()
  expect(screen.queryByText('Run DLL')).toBeNull()
  expect(get).toHaveBeenCalledTimes(1)
})

it('validates line length and runs DLL with the full profile', async () => {
  mockModels(true)
  const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {
    dll_utilization_pct: 85.2, severity: 'High', timestamp: metaFixture.generatedAt,
  } })
  renderWithProviders(<LiveGridModelPanel grid={gridFixture} />)
  await screen.findByText('Active')
  const length = screen.getByLabelText('Line length (km)')
  expect(length).toHaveValue(120)
  fireEvent.change(length, { target: { value: '1501' } })
  expect(screen.getByText('Run DLL')).toBeDisabled()
  fireEvent.change(length, { target: { value: '250' } })
  fireEvent.click(screen.getByText('Run DLL'))
  expect(await screen.findByText(/85.2%/)).toBeVisible()
  expect(post).toHaveBeenCalledWith('/api/predict/dll', {
    ambient_temp: 24, wind_speed: 3.8, solar_radiation: 520, voltage_kv: 400, line_length_km: 250,
  }, expect.objectContaining({ signal: expect.any(AbortSignal) }))
})

it('requests three monthly NDVI points for the selected segment', async () => {
  const get = mockModels(true)
  renderWithProviders(<LiveCorridorModelPanel segment={corridorsFixture.segments[0]} />)
  await screen.findByText('Active')
  const forecast = ['Jan', 'Feb', 'Mar'].map((month, i) => ({ month, ndvi: (7 + i) / 10 }))
  get.mockResolvedValueOnce({ data: { forecast, timestamp: metaFixture.generatedAt } })
  fireEvent.click(screen.getByText('Run NDVI forecast'))
  await screen.findByText(/0.900/)
  for (const point of forecast) expect(screen.getByText(point.month)).toBeVisible()
  expect(get).toHaveBeenLastCalledWith('/api/forecast/corridor-ndvi', {
    params: { segment_id: 'COR-BIH-01', horizon: 3 }, signal: expect.any(AbortSignal),
  })
})

it('labels degraded briefs without expiry and reports an unloaded corpus', async () => {
  mockModels(true)
  vi.spyOn(apiClient, 'post')
    .mockResolvedValueOnce({ data: { text: 'Rule summary', degraded: true, expires_at: null, cached: false } })
    .mockResolvedValueOnce({ data: { answer: 'Unavailable', citations: [], corpus_loaded: false } })
  renderWithProviders(<LLMInsightPanel scope="grid" context={{}} prompt="Brief" title="Advice" />)
  fireEvent.click(screen.getByText('Generate operator brief'))
  expect(await screen.findByText('Offline / rule fallback')).toBeVisible()
  expect(screen.queryByText(/until/i)).toBeNull()
  fireEvent.change(screen.getByLabelText('Document question'), { target: { value: 'Why?' } })
  fireEvent.click(screen.getByText('Search indexed documents'))
  expect(await screen.findByText(/Document corpus not yet loaded/)).toBeVisible()
})

it('keeps rejected credentials in the dialog and restores the navigation trigger on Escape', async () => {
  const user = userEvent.setup()
  mockModels(true)
  vi.spyOn(apiClient, 'post').mockRejectedValue({ isAxiosError: true, response: { status: 401 } })
  renderWithProviders(<AuthProvider><TopNav meta={metaFixture} /><AuthDialog /></AuthProvider>)
  const trigger = screen.getByRole('button', { name: 'Sign in' })
  await user.click(trigger)
  expect(screen.getByLabelText('Password')).toHaveFocus()
  await user.keyboard('wrong{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect username or password.')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trigger).toHaveFocus()
})
