import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseWeatherEnv } from '../config/env'
import { ApiError } from '../types/api'
import { describeWeatherCode } from '../utils/weatherCodes'
import { clearWeatherGeocodingCache, fetchWeatherSnapshot, parseOpenMeteoForecast } from './weatherService'

const SAMPLE_FORECAST_PAYLOAD = {
  current: {
    time: '2026-11-27T10:30',
    temperature_2m: 26.4,
    relative_humidity_2m: 62,
    apparent_temperature: 27.9,
    precipitation: 0,
    weather_code: 2,
    wind_speed_10m: 14.3,
    is_day: 1,
  },
  daily: {
    time: ['2026-11-27', '2026-11-28', '2026-11-29'],
    weather_code: [2, 80, 95],
    temperature_2m_min: [18.2, 19.0, 17.5],
    temperature_2m_max: [29.1, 27.4, 25.0],
    precipitation_probability_max: [20, 75, 90],
    precipitation_sum: [0, 8.4, 22.1],
  },
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  clearWeatherGeocodingCache()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('parseWeatherEnv', () => {
  it('fica desconfigurado sem erros de entrada quando nenhuma variável meteorológica foi preenchida', () => {
    const { config, status } = parseWeatherEnv({})
    expect(config.location).toBeNull()
    expect(status.isConfigured).toBe(false)
    expect(status.hasInvalidInput).toBe(false)
    expect(config.refreshIntervalMs).toBe(30 * 60_000)
  })

  it('configura por cidade e respeita intervalo personalizado (incluindo 0 para desativar)', () => {
    const { config, status } = parseWeatherEnv({
      VITE_WEATHER_CITY: 'São Carlos, SP',
      VITE_WEATHER_REFRESH_MINUTES: '0',
    })
    expect(status.isConfigured).toBe(true)
    expect(config.location).toEqual({ kind: 'city', query: 'São Carlos, SP', label: null })
    expect(config.refreshIntervalMs).toBe(0)
  })

  it('prioriza coordenadas válidas com vírgula ou ponto decimal e detecta coordenadas incompletas/inválidas', () => {
    const valid = parseWeatherEnv({
      VITE_WEATHER_LAT: '-22,017',
      VITE_WEATHER_LON: '-47.891',
      VITE_WEATHER_LOCATION_NAME: 'Campus São Carlos',
    })
    expect(valid.status.isConfigured).toBe(true)
    expect(valid.config.location).toEqual({
      kind: 'coordinates',
      latitude: -22.017,
      longitude: -47.891,
      label: 'Campus São Carlos',
    })

    const halfPair = parseWeatherEnv({ VITE_WEATHER_LAT: '-22.01' })
    expect(halfPair.status.isConfigured).toBe(false)
    expect(halfPair.status.hasInvalidInput).toBe(true)

    const outOfRange = parseWeatherEnv({ VITE_WEATHER_LAT: '120', VITE_WEATHER_LON: '-47' })
    expect(outOfRange.status.isConfigured).toBe(false)
    expect(outOfRange.status.hasInvalidInput).toBe(true)
  })
})

describe('parseOpenMeteoForecast', () => {
  const sampleLocation = { name: 'São Carlos', region: 'São Paulo', latitude: -22.01, longitude: -47.89 }

  it('interpreta condição atual e dias sem deslocar a data civil local nem inventar zeros', () => {
    const snapshot = parseOpenMeteoForecast(
      {
        current: {
          time: '2026-11-27T10:30',
          temperature_2m: 25.3,
          relative_humidity_2m: null,
          apparent_temperature: undefined,
          precipitation: null,
          weather_code: 0,
          wind_speed_10m: 11.2,
          is_day: 0,
        },
        daily: {
          time: ['2026-11-27'],
          weather_code: [61],
          temperature_2m_min: [17.4],
          temperature_2m_max: [null],
          precipitation_probability_max: [null],
          precipitation_sum: [null],
        },
      },
      sampleLocation,
    )

    expect(snapshot.current.temperature).toBe(25.3)
    expect(snapshot.current.humidity).toBeNull()
    expect(snapshot.current.apparentTemperature).toBeNull()
    expect(snapshot.current.precipitationMm).toBeNull()
    expect(snapshot.current.isDay).toBe(false)

    expect(snapshot.daily).toHaveLength(1)
    expect(snapshot.daily[0].date.getFullYear()).toBe(2026)
    expect(snapshot.daily[0].date.getMonth()).toBe(10)
    expect(snapshot.daily[0].date.getDate()).toBe(27)
    expect(snapshot.daily[0].tempMin).toBe(17.4)
    expect(snapshot.daily[0].tempMax).toBeNull()
    expect(snapshot.daily[0].precipitationProbabilityMax).toBeNull()
  })

  it('rejeita respostas vazias ou irreconhecíveis', () => {
    expect(() => parseOpenMeteoForecast({}, sampleLocation)).toThrow(ApiError)
    expect(() => parseOpenMeteoForecast({ current: {}, daily: { time: [] } }, sampleLocation)).toThrow(ApiError)
  })
})

describe('fetchWeatherSnapshot', () => {
  it('resolve cidade com UF (ex.: "São Carlos, SP"), aplica cache no geocoding e retorna previsão', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('geocoding-api.open-meteo.com')) {
        return jsonResponse({
          results: [
            { name: 'São Carlos', latitude: -27.07, longitude: -53.0, admin1: 'Santa Catarina', country: 'Brasil', country_code: 'BR' },
            { name: 'São Carlos', latitude: -22.017, longitude: -47.891, admin1: 'São Paulo', country: 'Brasil', country_code: 'BR' },
          ],
        })
      }
      return jsonResponse(SAMPLE_FORECAST_PAYLOAD)
    })

    const config = {
      location: { kind: 'city' as const, query: 'São Carlos, SP', label: null },
      timeoutMs: 5_000,
      refreshIntervalMs: 1_800_000,
    }

    const first = await fetchWeatherSnapshot(new AbortController().signal, config)
    expect(first.location).toEqual({
      name: 'São Carlos',
      region: 'São Paulo',
      latitude: -22.017,
      longitude: -47.891,
    })
    expect(first.daily).toHaveLength(3)
    expect(fetchSpy).toHaveBeenCalledTimes(2)

    // Na segunda chamada, o geocoding vem do cache em memória e só a previsão é consultada.
    await fetchWeatherSnapshot(new AbortController().signal, config)
    expect(fetchSpy).toHaveBeenCalledTimes(3)
  })

  it('consulta diretamente a previsão quando coordenadas estão definidas, sem geocoding', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(SAMPLE_FORECAST_PAYLOAD))

    const snapshot = await fetchWeatherSnapshot(new AbortController().signal, {
      location: { kind: 'coordinates', latitude: -23.55, longitude: -46.63, label: 'São Paulo — Centro' },
      timeoutMs: 5_000,
      refreshIntervalMs: 1_800_000,
    })

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(snapshot.location.name).toBe('São Paulo — Centro')
    expect(snapshot.current.temperature).toBe(26.4)
  })

  it('lança erro amigável quando a cidade não é encontrada no geocoding', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ results: [] }))

    await expect(
      fetchWeatherSnapshot(new AbortController().signal, {
        location: { kind: 'city', query: 'CidadeInexistenteXYZ', label: null },
        timeoutMs: 5_000,
        refreshIntervalMs: 1_800_000,
      }),
    ).rejects.toMatchObject({ kind: 'invalid-response' })
  })
})

describe('describeWeatherCode', () => {
  it('diferencia ícones diurnos e noturnos e trata códigos nulos', () => {
    expect(describeWeatherCode(0, true)).toEqual({ label: 'Céu limpo', icon: 'sun' })
    expect(describeWeatherCode(0, false)).toEqual({ label: 'Céu limpo', icon: 'moon' })
    expect(describeWeatherCode(95, true)).toEqual({ label: 'Trovoada', icon: 'storm' })
    expect(describeWeatherCode(null)).toEqual({ label: 'Condição indisponível', icon: 'cloud' })
  })
})
