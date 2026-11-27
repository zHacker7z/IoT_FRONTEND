/**
 * Modelo interno dos dados meteorológicos regionais (Open-Meteo),
 * estritamente separado das medições locais dos sensores do Raspberry Pi.
 */

export interface ResolvedLocation {
  /** Nome principal exibido (cidade resolvida, rótulo configurado ou coordenadas). */
  name: string
  /** Complemento opcional como estado/país (ex.: "São Paulo" ou "Portugal"). */
  region: string | null
  latitude: number
  longitude: number
}

export interface CurrentWeather {
  temperature: number | null
  apparentTemperature: number | null
  humidity: number | null
  precipitationMm: number | null
  windSpeedKmh: number | null
  weatherCode: number | null
  isDay: boolean
  observedAt: Date | null
}

export interface DailyForecastItem {
  /** Data civil local no formato YYYY-MM-DD. */
  dateKey: string
  /** Meia-noite no fuso local do navegador, sem deslocamento UTC. */
  date: Date
  weatherCode: number | null
  tempMin: number | null
  tempMax: number | null
  precipitationProbabilityMax: number | null
  precipitationSumMm: number | null
}

export interface WeatherSnapshot {
  location: ResolvedLocation
  current: CurrentWeather
  daily: DailyForecastItem[]
  /** Horário (relógio do navegador) em que a consulta à Open-Meteo terminou com sucesso. */
  receivedAt: Date
}
