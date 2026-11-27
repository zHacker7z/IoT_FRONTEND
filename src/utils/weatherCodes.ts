export type WeatherIconKey =
  | 'sun'
  | 'moon'
  | 'cloud-sun'
  | 'cloud-moon'
  | 'cloud'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm'

export interface WeatherConditionInfo {
  label: string
  icon: WeatherIconKey
}

/**
 * Traduz códigos meteorológicos WMO (usados pela Open-Meteo) para descrições
 * em português e chaves de ícone, diferenciando dia e noite quando aplicável.
 */
export function describeWeatherCode(code: number | null, isDay = true): WeatherConditionInfo {
  if (code === null || !Number.isFinite(code)) {
    return { label: 'Condição indisponível', icon: 'cloud' }
  }

  switch (Math.trunc(code)) {
    case 0:
      return { label: 'Céu limpo', icon: isDay ? 'sun' : 'moon' }
    case 1:
      return { label: 'Predominantemente limpo', icon: isDay ? 'sun' : 'moon' }
    case 2:
      return { label: 'Parcialmente nublado', icon: isDay ? 'cloud-sun' : 'cloud-moon' }
    case 3:
      return { label: 'Encoberto', icon: 'cloud' }
    case 45:
    case 48:
      return { label: 'Nevoeiro', icon: 'fog' }
    case 51:
      return { label: 'Garoa leve', icon: 'drizzle' }
    case 53:
      return { label: 'Garoa moderada', icon: 'drizzle' }
    case 55:
    case 56:
    case 57:
      return { label: 'Garoa intensa', icon: 'drizzle' }
    case 61:
      return { label: 'Chuva fraca', icon: 'rain' }
    case 63:
    case 66:
      return { label: 'Chuva moderada', icon: 'rain' }
    case 65:
    case 67:
      return { label: 'Chuva forte', icon: 'rain' }
    case 71:
    case 73:
    case 75:
    case 77:
    case 85:
    case 86:
      return { label: 'Neve ou granizo fino', icon: 'snow' }
    case 80:
      return { label: 'Pancadas leves de chuva', icon: 'rain' }
    case 81:
      return { label: 'Pancadas de chuva', icon: 'rain' }
    case 82:
      return { label: 'Pancadas fortes de chuva', icon: 'rain' }
    case 95:
      return { label: 'Trovoada', icon: 'storm' }
    case 96:
    case 99:
      return { label: 'Trovoada com granizo', icon: 'storm' }
    default:
      return { label: 'Condição variável', icon: isDay ? 'cloud-sun' : 'cloud-moon' }
  }
}
