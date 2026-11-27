import type { FieldOverrides } from '../types/measurement'

export interface AppConfig {
  /** URL-base da API, sem barra final. */
  apiBaseUrl: string | null
  /** Caminho do endpoint que devolve a medição mais recente. */
  latestPath: string | null
  /** Caminho do endpoint que devolve a lista de medições. */
  historyPath: string | null
  timeoutMs: number
  /** 0 desativa a atualização automática. */
  refreshIntervalMs: number
  /** Idade a partir da qual a última leitura é considerada desatualizada. */
  staleAfterMs: number
  fields: FieldOverrides
}

export interface ConfigStatus {
  isConfigured: boolean
  /** Problemas de configuração, em linguagem de desenvolvedor, para o painel de detalhes. */
  issues: string[]
}

export type WeatherLocationConfig =
  | { kind: 'coordinates'; latitude: number; longitude: number; label: string | null }
  | { kind: 'city'; query: string; label: string | null }

export interface WeatherConfig {
  location: WeatherLocationConfig | null
  timeoutMs: number
  /** 0 desativa a atualização automática da previsão. */
  refreshIntervalMs: number
}

export interface WeatherConfigStatus {
  isConfigured: boolean
  /** Verdadeiro quando o usuário preencheu algo inválido (ex.: latitude fora de faixa ou só metade do par). */
  hasInvalidInput: boolean
  issues: string[]
}

const DEFAULT_TIMEOUT_MS = 10_000
const DEFAULT_REFRESH_SECONDS = 60
const DEFAULT_STALE_MINUTES = 15
const DEFAULT_WEATHER_REFRESH_MINUTES = 30

function readText(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

function readNumber(value: string | undefined, fallback: number, allowZero: boolean): number {
  const text = readText(value)
  if (text === null) return fallback
  const parsed = Number(text.replace(',', '.'))
  if (!Number.isFinite(parsed) || parsed < 0 || (!allowZero && parsed === 0)) return fallback
  return parsed
}

function readBaseUrl(value: string | undefined): { url: string | null; invalid: boolean } {
  const text = readText(value)
  if (text === null) return { url: null, invalid: false }
  try {
    const parsed = new URL(text)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { url: null, invalid: true }
    return { url: text.replace(/\/+$/, ''), invalid: false }
  } catch {
    return { url: null, invalid: true }
  }
}

const env = import.meta.env
const baseUrl = readBaseUrl(env.VITE_API_BASE_URL)

export const appConfig: AppConfig = {
  apiBaseUrl: baseUrl.url,
  latestPath: readText(env.VITE_API_LATEST_PATH),
  historyPath: readText(env.VITE_API_HISTORY_PATH),
  timeoutMs: readNumber(env.VITE_API_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, false),
  refreshIntervalMs: readNumber(env.VITE_REFRESH_INTERVAL_SECONDS, DEFAULT_REFRESH_SECONDS, true) * 1000,
  staleAfterMs: readNumber(env.VITE_STALE_AFTER_MINUTES, DEFAULT_STALE_MINUTES, false) * 60_000,
  fields: {
    temperature: readText(env.VITE_API_FIELD_TEMPERATURE),
    humidity: readText(env.VITE_API_FIELD_HUMIDITY),
    timestamp: readText(env.VITE_API_FIELD_TIMESTAMP),
  },
}

function describeConfig(config: AppConfig): ConfigStatus {
  const issues: string[] = []
  if (baseUrl.invalid) {
    issues.push('VITE_API_BASE_URL não é uma URL http(s) válida.')
  } else if (config.apiBaseUrl === null) {
    issues.push('VITE_API_BASE_URL não foi definida.')
  }
  if (config.latestPath === null && config.historyPath === null) {
    issues.push('Defina VITE_API_LATEST_PATH e/ou VITE_API_HISTORY_PATH com os endpoints reais da API.')
  }
  return { isConfigured: issues.length === 0, issues }
}

export const configStatus: ConfigStatus = describeConfig(appConfig)

function readCoordinate(text: string, min: number, max: number): number | null {
  const parsed = Number(text.replace(',', '.'))
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null
  return parsed
}

export interface RawWeatherEnv {
  readonly VITE_WEATHER_CITY?: string
  readonly VITE_WEATHER_LAT?: string
  readonly VITE_WEATHER_LON?: string
  readonly VITE_WEATHER_LOCATION_NAME?: string
  readonly VITE_WEATHER_REFRESH_MINUTES?: string
  readonly VITE_API_TIMEOUT_MS?: string
}

export function parseWeatherEnv(raw: RawWeatherEnv): { config: WeatherConfig; status: WeatherConfigStatus } {
  const latText = readText(raw.VITE_WEATHER_LAT)
  const lonText = readText(raw.VITE_WEATHER_LON)
  const cityText = readText(raw.VITE_WEATHER_CITY)
  const label = readText(raw.VITE_WEATHER_LOCATION_NAME)
  const timeoutMs = readNumber(raw.VITE_API_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, false)
  const refreshIntervalMs = readNumber(raw.VITE_WEATHER_REFRESH_MINUTES, DEFAULT_WEATHER_REFRESH_MINUTES, true) * 60_000

  const issues: string[] = []
  let hasInvalidInput = false
  let location: WeatherLocationConfig | null = null

  if (latText !== null || lonText !== null) {
    if (latText === null || lonText === null) {
      hasInvalidInput = true
      issues.push('Informe tanto VITE_WEATHER_LAT quanto VITE_WEATHER_LON (ou deixe ambos vazios para usar VITE_WEATHER_CITY).')
    } else {
      const latitude = readCoordinate(latText, -90, 90)
      const longitude = readCoordinate(lonText, -180, 180)
      if (latitude === null) {
        hasInvalidInput = true
        issues.push('VITE_WEATHER_LAT deve ser um número entre -90 e 90.')
      }
      if (longitude === null) {
        hasInvalidInput = true
        issues.push('VITE_WEATHER_LON deve ser um número entre -180 e 180.')
      }
      if (latitude !== null && longitude !== null) {
        location = { kind: 'coordinates', latitude, longitude, label }
      }
    }
  } else if (cityText !== null) {
    location = { kind: 'city', query: cityText, label }
  } else {
    issues.push('Defina VITE_WEATHER_CITY ou o par VITE_WEATHER_LAT e VITE_WEATHER_LON.')
  }

  return {
    config: { location, timeoutMs, refreshIntervalMs },
    status: {
      isConfigured: !hasInvalidInput && location !== null,
      hasInvalidInput,
      issues,
    },
  }
}

const parsedWeather = parseWeatherEnv(env)
export const weatherConfig: WeatherConfig = parsedWeather.config
export const weatherConfigStatus: WeatherConfigStatus = parsedWeather.status

/** Página em HTTPS chamando API em HTTP: o navegador bloqueia (conteúdo misto). */
export function isMixedContent(config: AppConfig = appConfig): boolean {
  return (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    config.apiBaseUrl?.startsWith('http:') === true
  )
}
