import { weatherConfig, type WeatherConfig, type WeatherLocationConfig } from '../config/env'
import { ApiError } from '../types/api'
import type { CurrentWeather, DailyForecastItem, ResolvedLocation, WeatherSnapshot } from '../types/weather'
import { formatNumber } from '../utils/format'
import { getJson } from './httpClient'

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'

const BRAZIL_UF_NAMES: Record<string, string> = {
  ac: 'acre',
  al: 'alagoas',
  ap: 'amapa',
  am: 'amazonas',
  ba: 'bahia',
  ce: 'ceara',
  df: 'distrito federal',
  es: 'espirito santo',
  go: 'goias',
  ma: 'maranhao',
  mt: 'mato grosso',
  ms: 'mato grosso do sul',
  mg: 'minas gerais',
  pa: 'para',
  pb: 'paraiba',
  pr: 'parana',
  pe: 'pernambuco',
  pi: 'piaui',
  rj: 'rio de janeiro',
  rn: 'rio grande do norte',
  rs: 'rio grande do sul',
  ro: 'rondonia',
  rr: 'roraima',
  sc: 'santa catarina',
  sp: 'sao paulo',
  se: 'sergipe',
  to: 'tocantins',
}

const geocodingCache = new Map<string, ResolvedLocation>()

export function clearWeatherGeocodingCache(): void {
  geocodingCache.clear()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeToken(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

function readFinite(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (value < min || value > max) return null
  return value
}

function formatCoordinateLabel(latitude: number, longitude: number): string {
  return `${formatNumber(latitude, 2)}°, ${formatNumber(longitude, 2)}°`
}

/**
 * Separa "São Carlos, SP" ou "Curitiba - PR" em nome do município + qualificadores
 * de estado/país, preservando hífens internos de municípios como "Ji-Paraná".
 */
function splitCityQuery(rawQuery: string): { cityName: string; qualifiers: string[] } {
  const trailingUfApplied = rawQuery.replace(/\s+-\s+/g, ',').replace(/-([A-Za-z]{2})$/, ',$1')
  const parts = trailingUfApplied
    .split(/[,/]+/)
    .map((part) => part.trim())
    .filter(Boolean)

  if (parts.length === 0) return { cityName: rawQuery.trim(), qualifiers: [] }
  const [cityName, ...rest] = parts
  return { cityName, qualifiers: rest.map(normalizeToken).filter(Boolean) }
}

interface GeocodingCandidate {
  name: string
  latitude: number
  longitude: number
  admin1: string | null
  country: string | null
  countryCode: string | null
}

function matchesQualifier(candidate: GeocodingCandidate, qualifier: string): boolean {
  const admin1Norm = candidate.admin1 ? normalizeToken(candidate.admin1) : ''
  const countryNorm = candidate.country ? normalizeToken(candidate.country) : ''
  const countryCodeNorm = candidate.countryCode ? normalizeToken(candidate.countryCode) : ''

  if (qualifier === countryCodeNorm || qualifier === countryNorm) return true
  if (admin1Norm && (admin1Norm === qualifier || admin1Norm.includes(qualifier))) return true

  const expandedUf = BRAZIL_UF_NAMES[qualifier]
  if (expandedUf && admin1Norm === expandedUf && (!countryCodeNorm || countryCodeNorm === 'br')) {
    return true
  }
  return false
}

function parseGeocodingCandidates(raw: unknown): GeocodingCandidate[] {
  if (!isRecord(raw) || !Array.isArray(raw.results)) return []
  const candidates: GeocodingCandidate[] = []
  for (const item of raw.results) {
    if (!isRecord(item)) continue
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    const latitude = readFinite(item.latitude, -90, 90)
    const longitude = readFinite(item.longitude, -180, 180)
    if (!name || latitude === null || longitude === null) continue
    candidates.push({
      name,
      latitude,
      longitude,
      admin1: typeof item.admin1 === 'string' && item.admin1.trim() ? item.admin1.trim() : null,
      country: typeof item.country === 'string' && item.country.trim() ? item.country.trim() : null,
      countryCode: typeof item.country_code === 'string' && item.country_code.trim() ? item.country_code.trim() : null,
    })
  }
  return candidates
}

async function resolveLocation(
  locationConfig: WeatherLocationConfig,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<ResolvedLocation> {
  if (locationConfig.kind === 'coordinates') {
    const { latitude, longitude, label } = locationConfig
    return {
      name: label ?? formatCoordinateLabel(latitude, longitude),
      region: null,
      latitude,
      longitude,
    }
  }

  const cacheKey = `${normalizeToken(locationConfig.query)}|${locationConfig.label ?? ''}`
  const cached = geocodingCache.get(cacheKey)
  if (cached) return cached

  const { cityName, qualifiers } = splitCityQuery(locationConfig.query)
  const params = new URLSearchParams({
    name: cityName,
    count: '10',
    language: 'pt',
    format: 'json',
  })
  const url = `${GEOCODING_URL}?${params.toString()}`
  const raw = await getJson(url, { timeoutMs, signal })
  const candidates = parseGeocodingCandidates(raw)

  if (candidates.length === 0) {
    throw new ApiError(
      'invalid-response',
      `Não encontramos a localidade "${locationConfig.query}". Confira VITE_WEATHER_CITY ou informe VITE_WEATHER_LAT e VITE_WEATHER_LON.`,
      url,
    )
  }

  const matched =
    qualifiers.length > 0
      ? candidates.find((candidate) => qualifiers.every((q) => matchesQualifier(candidate, q))) ?? candidates[0]
      : candidates[0]

  const regionParts = [
    matched.admin1,
    matched.countryCode?.toUpperCase() === 'BR' ? null : matched.country,
  ].filter((part): part is string => Boolean(part))

  const resolved: ResolvedLocation = locationConfig.label
    ? {
        name: locationConfig.label,
        region: null,
        latitude: matched.latitude,
        longitude: matched.longitude,
      }
    : {
        name: matched.name,
        region: regionParts.length > 0 ? regionParts.join(', ') : null,
        latitude: matched.latitude,
        longitude: matched.longitude,
      }

  geocodingCache.set(cacheKey, resolved)
  return resolved
}

function parseLocalDateKey(value: unknown): { dateKey: string; date: Date } | null {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return { dateKey: value.trim(), date }
}

function parseObservedTime(value: unknown): Date | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const parsed = new Date(value.trim())
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function readNumberAt(list: unknown, index: number, min: number, max: number): number | null {
  if (!Array.isArray(list) || index >= list.length) return null
  return readFinite(list[index], min, max)
}

export function parseOpenMeteoForecast(raw: unknown, location: ResolvedLocation, url = ''): WeatherSnapshot {
  if (!isRecord(raw)) {
    throw new ApiError('invalid-response', 'A resposta da Open-Meteo não é um objeto JSON válido.', url)
  }

  const rawCurrent = isRecord(raw.current) ? raw.current : null
  const rawDaily = isRecord(raw.daily) ? raw.daily : null

  if (!rawCurrent && !rawDaily) {
    throw new ApiError('invalid-response', 'A resposta da Open-Meteo não trouxe dados atuais nem previsão diária.', url)
  }

  const current: CurrentWeather = {
    temperature: rawCurrent ? readFinite(rawCurrent.temperature_2m, -90, 70) : null,
    apparentTemperature: rawCurrent ? readFinite(rawCurrent.apparent_temperature, -110, 80) : null,
    humidity: rawCurrent ? readFinite(rawCurrent.relative_humidity_2m, 0, 100) : null,
    precipitationMm: rawCurrent ? readFinite(rawCurrent.precipitation, 0, 1000) : null,
    windSpeedKmh: rawCurrent ? readFinite(rawCurrent.wind_speed_10m, 0, 500) : null,
    weatherCode: rawCurrent ? readFinite(rawCurrent.weather_code, 0, 99) : null,
    isDay: rawCurrent?.is_day !== 0,
    observedAt: rawCurrent ? parseObservedTime(rawCurrent.time) : null,
  }

  const daily: DailyForecastItem[] = []
  if (rawDaily && Array.isArray(rawDaily.time)) {
    for (let i = 0; i < rawDaily.time.length; i += 1) {
      const parsedDate = parseLocalDateKey(rawDaily.time[i])
      if (!parsedDate) continue
      daily.push({
        dateKey: parsedDate.dateKey,
        date: parsedDate.date,
        weatherCode: readNumberAt(rawDaily.weather_code, i, 0, 99),
        tempMin: readNumberAt(rawDaily.temperature_2m_min, i, -90, 70),
        tempMax: readNumberAt(rawDaily.temperature_2m_max, i, -90, 70),
        precipitationProbabilityMax: readNumberAt(rawDaily.precipitation_probability_max, i, 0, 100),
        precipitationSumMm: readNumberAt(rawDaily.precipitation_sum, i, 0, 1000),
      })
    }
  }

  if (current.temperature === null && daily.length === 0) {
    throw new ApiError('invalid-response', 'A resposta da Open-Meteo não contém medições ou dias reconhecíveis.', url)
  }

  return {
    location,
    current,
    daily,
    receivedAt: new Date(),
  }
}

/**
 * Busca condição atual da região + previsão diária de 5 dias na Open-Meteo.
 * Totalmente isolada da API dos sensores.
 */
export async function fetchWeatherSnapshot(
  signal: AbortSignal,
  config: WeatherConfig = weatherConfig,
): Promise<WeatherSnapshot> {
  if (config.location === null) {
    throw new ApiError('invalid-response', 'A região da previsão do tempo não está configurada.', '')
  }

  const location = await resolveLocation(config.location, config.timeoutMs, signal)

  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum',
    timezone: 'auto',
    forecast_days: '5',
  })
  const url = `${FORECAST_URL}?${params.toString()}`
  const raw = await getJson(url, { timeoutMs: config.timeoutMs, signal })
  return parseOpenMeteoForecast(raw, location, url)
}
