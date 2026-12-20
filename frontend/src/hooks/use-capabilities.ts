import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../api/client'
import type { CapabilitiesResponse } from '../lib/contracts'

export function useCapabilities() {
  return useQuery({
    queryKey: ['capabilities'],
    retry: false,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<CapabilitiesResponse>('/api/capabilities', { signal, timeout: 3000 })
      if (!data?.models || !['core', 'full'].includes(data.active_profile)) throw new Error('Invalid capabilities')
      return data
    },
  })
}
