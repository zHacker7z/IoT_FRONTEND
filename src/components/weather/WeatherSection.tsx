import {
  CircleAlert,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudOff,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  MapPin,
  Moon,
  RefreshCw,
  Sun,
  Umbrella,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import { useWeatherForecast } from '../../hooks/useWeatherForecast'
import type { CurrentWeather, DailyForecastItem } from '../../types/weather'
import { describeWeatherError } from '../../utils/errorMessages'
import { formatHumidity, formatNumber, formatRelative, formatShortDate, formatTemperature, formatTime } from '../../utils/format'
import { describeWeatherCode, type WeatherIconKey } from '../../utils/weatherCodes'
import { Panel } from '../ui/Panel'
import { Skeleton } from '../ui/Skeleton'
import { TechnicalDetails } from '../ui/TechnicalDetails'

const WEATHER_ICONS: Record<WeatherIconKey, LucideIcon> = {
  sun: Sun,
  moon: Moon,
  'cloud-sun': CloudSun,
  'cloud-moon': CloudMoon,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
}

const shortWeekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })

function isSameCalendarDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function formatForecastDayLabel(date: Date, now: Date): { primary: string; secondary: string } {
  if (isSameCalendarDay(date, now)) {
    return { primary: 'Hoje', secondary: formatShortDate(date) }
  }
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  if (isSameCalendarDay(date, tomorrow)) {
    return { primary: 'Amanhã', secondary: formatShortDate(date) }
  }
  const raw = shortWeekday.format(date).replace(/\.$/, '')
  const capitalized = raw.charAt(0).toUpperCase() + raw.slice(1)
  return { primary: capitalized, secondary: formatShortDate(date) }
}

function computeTempSpan(days: readonly DailyForecastItem[]): { min: number; max: number } | null {
  let min = Infinity
  let max = -Infinity
  for (const day of days) {
    if (day.tempMin !== null && day.tempMin < min) min = day.tempMin
    if (day.tempMax !== null && day.tempMax > max) max = day.tempMax
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null
  return { min, max }
}

function LoadingWeather() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <span className="sr-only">Carregando a previsão do tempo da região…</span>
      <div className="rounded-2xl bg-sunken p-4 sm:p-5">
        <Skeleton className="h-3.5 w-44" />
        <div className="mt-4 flex items-center gap-4">
          <Skeleton className="size-12 rounded-2xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3.5">
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
      </div>
      <div className="divide-y divide-line">
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
    </div>
  )
}

function CurrentRegionalCard({ current }: { current: CurrentWeather }) {
  const condition = describeWeatherCode(current.weatherCode, current.isDay)
  const ConditionIcon = WEATHER_ICONS[condition.icon]

  return (
    <div className="rounded-2xl bg-sunken p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Condição externa na região
        </span>
        {current.observedAt && (
          <span className="tabular text-xs text-ink-muted">Ref. modelo {formatTime(current.observedAt)}</span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span
            className="grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-surface text-temp-ink"
            aria-hidden="true"
          >
            <ConditionIcon className="size-6" strokeWidth={1.75} />
          </span>
          <div>
            <p className="wide tabular text-2xl font-semibold leading-none tracking-tight text-ink sm:text-[1.75rem]">
              {current.temperature !== null ? formatTemperature(current.temperature) : '—'}
            </p>
            <p className="mt-1 text-sm font-medium text-ink-soft">{condition.label}</p>
          </div>
        </div>

        {current.apparentTemperature !== null && (
          <p className="tabular text-xs text-ink-muted sm:text-right">
            Sensação térmica{' '}
            <span className="font-semibold text-ink-soft">{formatTemperature(current.apparentTemperature)}</span>
          </p>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3.5 sm:gap-4">
        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Droplets className="size-3.5 shrink-0 text-humid" aria-hidden="true" />
            <span className="truncate">Umidade ext.</span>
          </dt>
          <dd className="tabular mt-0.5 text-sm font-semibold text-ink">
            {current.humidity !== null ? formatHumidity(current.humidity) : '—'}
          </dd>
        </div>

        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Wind className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            <span className="truncate">Vento</span>
          </dt>
          <dd className="tabular mt-0.5 text-sm font-semibold text-ink">
            {current.windSpeedKmh !== null ? `${formatNumber(current.windSpeedKmh, 0)} km/h` : '—'}
          </dd>
        </div>

        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Umbrella className="size-3.5 shrink-0 text-humid" aria-hidden="true" />
            <span className="truncate">Chuva agora</span>
          </dt>
          <dd className="tabular mt-0.5 text-sm font-semibold text-ink">
            {current.precipitationMm !== null ? `${formatNumber(current.precipitationMm, 1)} mm` : '—'}
          </dd>
        </div>
      </dl>
    </div>
  )
}

function DailyRow({
  day,
  now,
  span,
}: {
  day: DailyForecastItem
  now: Date
  span: { min: number; max: number } | null
}) {
  const label = formatForecastDayLabel(day.date, now)
  const condition = describeWeatherCode(day.weatherCode, true)
  const DayIcon = WEATHER_ICONS[condition.icon]
  const rainChance = day.precipitationProbabilityMax

  let barLeft = 0
  let barWidth = 100
  if (span && day.tempMin !== null && day.tempMax !== null && span.max > span.min) {
    const total = span.max - span.min
    barLeft = Math.max(0, Math.min(100, ((day.tempMin - span.min) / total) * 100))
    const right = Math.max(0, Math.min(100, ((day.tempMax - span.min) / total) * 100))
    barWidth = Math.max(10, right - barLeft)
  }

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[7.5rem_minmax(0,1fr)_3.75rem_9.5rem]">
      <div className="min-w-0">
        <span className="font-medium text-ink">{label.primary}</span>{' '}
        <span className="tabular text-xs text-ink-muted">{label.secondary}</span>
      </div>

      <div className="flex min-w-0 items-center gap-2 text-sm text-ink-soft">
        <DayIcon className="size-4 shrink-0 text-ink-soft" strokeWidth={1.8} aria-hidden="true" />
        <span className="truncate">{condition.label}</span>
      </div>

      <div className="tabular flex items-center justify-start gap-1 text-xs sm:justify-end">
        {rainChance !== null ? (
          <span
            className={`inline-flex items-center gap-1 ${rainChance >= 40 ? 'font-semibold text-humid-ink' : 'text-ink-muted'}`}
            title="Probabilidade máxima de chuva no dia"
          >
            <Droplets className="size-3 shrink-0" aria-hidden="true" />
            {formatNumber(rainChance, 0)}%
          </span>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </div>

      <div className="tabular flex items-center justify-end gap-2 text-xs">
        <span className="w-11 text-right text-ink-muted">
          {day.tempMin !== null ? `${formatNumber(day.tempMin, 0)}°` : '—'}
        </span>
        <span className="relative hidden h-1.5 flex-1 overflow-hidden rounded-full bg-line/70 sm:block" aria-hidden="true">
          {day.tempMin !== null && day.tempMax !== null && (
            <span
              className="absolute inset-y-0 rounded-full"
              style={{
                left: `${barLeft}%`,
                width: `${barWidth}%`,
                background: 'linear-gradient(90deg, var(--color-humid), var(--color-temp))',
              }}
            />
          )}
        </span>
        <span className="w-11 text-right font-semibold text-ink">
          {day.tempMax !== null ? formatTemperature(day.tempMax) : '—'}
        </span>
      </div>
    </li>
  )
}

export function WeatherSection({ now, className = '' }: { now: Date; className?: string }) {
  const weather = useWeatherForecast()
  const { snapshot, error, isLoading, isRefreshing, isConfigured, configStatus } = weather

  if (!isConfigured) {
    return (
      <Panel
        id="previsao"
        title="Previsão do tempo"
        icon={CloudSun}
        description="Condições meteorológicas da região, separadas das leituras dos sensores."
        variant="pending"
        className={className}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span
            className="grid size-14 shrink-0 place-items-center rounded-2xl border border-dashed border-line-strong text-ink-muted"
            aria-hidden="true"
          >
            <CloudOff className="size-6" strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-ink">
              {configStatus.hasInvalidInput
                ? 'A configuração da região meteorológica precisa de revisão'
                : 'A região da previsão do tempo ainda não foi configurada'}
            </p>
            <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-ink-muted">
              Esta seção consulta a Open-Meteo de forma independente da API dos sensores. Informe a cidade ou as coordenadas da região no{' '}
              <code className="rounded bg-canvas px-1 py-0.5 text-ink">.env</code> para exibir o clima externo e os próximos dias.
            </p>
            <TechnicalDetails summary="Como configurar a região">
              <ul className="list-disc space-y-1 pl-5">
                {configStatus.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
                <li>
                  Exemplo por cidade: <code className="rounded bg-canvas px-1 py-0.5 text-ink">VITE_WEATHER_CITY=São Carlos, SP</code>
                </li>
                <li>
                  Exemplo por coordenadas: <code className="rounded bg-canvas px-1 py-0.5 text-ink">VITE_WEATHER_LAT=-22.017</code> e{' '}
                  <code className="rounded bg-canvas px-1 py-0.5 text-ink">VITE_WEATHER_LON=-47.891</code>
                </li>
              </ul>
            </TechnicalDetails>
          </div>
        </div>
      </Panel>
    )
  }

  const locationBadge = snapshot ? (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-sunken px-3 py-1.5 text-xs font-medium text-ink-soft">
      <MapPin className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
      <span className="truncate">
        {snapshot.location.name}
        {snapshot.location.region ? `, ${snapshot.location.region}` : ''}
      </span>
    </span>
  ) : null

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {locationBadge}
      <button
        type="button"
        onClick={() => {
          if (!isRefreshing) weather.refresh()
        }}
        disabled={isRefreshing}
        aria-label="Atualizar previsão do tempo da região"
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/15 bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-ink/40 disabled:cursor-progress disabled:opacity-60"
      >
        <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
        {isRefreshing ? 'Atualizando…' : 'Atualizar'}
      </button>
    </div>
  )

  if (isLoading && snapshot === null) {
    return (
      <Panel
        id="previsao"
        title="Previsão do tempo"
        icon={CloudSun}
        description="Condições meteorológicas da região, separadas das leituras dos sensores."
        className={className}
      >
        <LoadingWeather />
      </Panel>
    )
  }

  if (snapshot === null) {
    const info = error
      ? describeWeatherError(error)
      : {
          title: 'Previsão indisponível no momento',
          message: 'Tente atualizar novamente em instantes.',
          technical: 'Nenhuma resposta meteorológica recebida.',
        }

    return (
      <Panel
        id="previsao"
        title="Previsão do tempo"
        icon={CloudSun}
        description="Condições meteorológicas da região, separadas das leituras dos sensores."
        className={className}
      >
        <div className="flex flex-col items-start gap-3 rounded-xl bg-sunken px-5 py-6 sm:px-6">
          <p className="font-semibold text-ink">{info.title}</p>
          <p className="max-w-[60ch] text-sm leading-relaxed text-ink-muted">
            {info.message} As leituras locais dos sensores não são afetadas por esta consulta.
          </p>
          <TechnicalDetails>
            <p>{info.technical}</p>
          </TechnicalDetails>
          <button
            type="button"
            onClick={weather.refresh}
            disabled={isRefreshing}
            className="mt-1 inline-flex h-9 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-semibold text-ink hover:border-ink/40 disabled:cursor-progress disabled:opacity-60"
          >
            <RefreshCw className={`size-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      </Panel>
    )
  }

  const span = computeTempSpan(snapshot.daily)
  const staleError = error ? describeWeatherError(error) : null

  return (
    <Panel
      id="previsao"
      title="Previsão do tempo"
      icon={CloudSun}
      description="Condições meteorológicas da região, separadas das leituras dos sensores."
      actions={actions}
      className={className}
    >
      <div className="flex flex-col gap-5">
        {staleError && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl bg-warn-wash px-3.5 py-2.5 text-xs text-warn">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Última tentativa de atualização falhou ({staleError.title.toLowerCase()}). Exibindo dados recebidos às{' '}
              <span className="tabular font-semibold">{formatTime(snapshot.receivedAt)}</span>.
            </span>
          </div>
        )}

        <CurrentRegionalCard current={snapshot.current} />

        {snapshot.daily.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Próximos {snapshot.daily.length} {snapshot.daily.length === 1 ? 'dia' : 'dias'}
            </h3>
            <ul className="mt-2.5 divide-y divide-line" aria-label="Previsão diária da região">
              {snapshot.daily.map((day) => (
                <DailyRow key={day.dateKey} day={day} now={now} span={span} />
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sunken px-4 py-2.5 text-xs text-ink-muted">
          <span>Fonte: Open-Meteo · Dados externos da região, independentes dos sensores.</span>
          <span className="tabular">
            Atualizado {formatRelative(snapshot.receivedAt, now)} ({formatTime(snapshot.receivedAt)})
          </span>
        </div>
      </div>
    </Panel>
  )
}
