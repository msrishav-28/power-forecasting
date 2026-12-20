import { BrainCircuit, Gauge } from 'lucide-react'
import type { ReactNode } from 'react'

import { Tab, TabPanel, Tabs, TabsList } from './Tabs'

interface RightRailProps {
  predictions: ReactNode
  copilot: ReactNode
  className?: string
}

export function RightRail({ predictions, copilot, className = '' }: RightRailProps) {
  return (
    <aside aria-label="Decision support" className={`min-w-0 ${className}`}>
      <Tabs defaultValue="predictions">
        <TabsList className="xl:hidden" ariaLabel="Live model and copilot tabs">
          <Tab value="predictions" icon={<Gauge size={16} aria-hidden />}>Predictions</Tab>
          <Tab value="copilot" icon={<BrainCircuit size={16} aria-hidden />}>AI Copilot</Tab>
        </TabsList>
        <div className="mt-4 xl:mt-0 xl:space-y-4">
          <TabPanel stackOnDesktop value="predictions">{predictions}</TabPanel>
          <TabPanel stackOnDesktop value="copilot">{copilot}</TabPanel>
        </div>
      </Tabs>
    </aside>
  )
}
