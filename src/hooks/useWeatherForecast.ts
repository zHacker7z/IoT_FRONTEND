import { useState, useSyncExternalStore } from 'react'
import { weatherConfig, weatherConfigStatus } from '../config/env'
import { fetchWeatherSnapshot } from '../services/weatherService'
import type { WeatherSnapshot } from '../types/weather'
import { createEnvironmentStore, type EnvironmentDataState } from './environmentStore'

export type WeatherForecastState = EnvironmentDataState<WeatherSnapshot>

/**
 * Consulta periódica e independente da previsão meteorológica regional (Open-Meteo).
 * Não compartilha estado, erros nem temporizador com a API dos sensores.
 */
export function useWeatherForecast(refreshIntervalMs: number = weatherConfig.refreshIntervalMs) {
  const [store] = useState(() =>
    createEnvironmentStore<WeatherSnapshot>({
      isConfigured: weatherConfigStatus.isConfigured,
      refreshIntervalMs,
      fetchSnapshot: (signal) => fetchWeatherSnapshot(signal),
    }),
  )
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return {
    ...state,
    refresh: store.refresh,
    isConfigured: weatherConfigStatus.isConfigured,
    configStatus: weatherConfigStatus,
  }
}
