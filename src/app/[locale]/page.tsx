'use client'

import { useState, useEffect, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { Button } from '@radix-ui/themes'
// import { useSearchParams } from 'next/navigation'

// Components
import CarParkTable from '../components/CarparkTable'
import ThemeToggle from '../components/ThemeToggle'
const DynamicMap = dynamic(() => import('../components/Map'), { ssr: false })

// Lib
import { getCombinedCarParkData } from '../lib/api'
import { Link } from '@/src/i18n/routing'

// Types
import { CombinedCarParkData } from '../types/carpark'
import { Locale } from '@/src/i18n/request'

const STALE_VACANCY_THRESHOLD_MS = 30 * 60 * 1000

function getLatestVacancyUpdate(carParks: CombinedCarParkData[]) {
  const updates = carParks.flatMap((carPark) => [
    ...(carPark.vacancy?.privateCar ?? []),
    ...(carPark.vacancy?.LGV ?? []),
    ...(carPark.vacancy?.HGV ?? []),
    ...(carPark.vacancy?.motorCycle ?? []),
  ])
  const timestamps = updates
    .map(({ lastupdate }) => {
      if (typeof lastupdate !== 'string' || !lastupdate.trim()) {
        return Number.NaN
      }
      const timestamp = lastupdate.trim().replace(' ', 'T')
      const includesTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)
      return Date.parse(includesTimezone ? timestamp : `${timestamp}+08:00`)
    })
    .filter(Number.isFinite)

  return timestamps.length > 0 ? Math.max(...timestamps) : null
}

export default function Home({ params: { locale } }: { params: { locale: Locale } }) {
  const [carParks, setCarParks] = useState<CombinedCarParkData[]>([])
  const [selectedCarPark, setSelectedCarPark] = useState<CombinedCarParkData | null>(null)
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null)
  const [mobileView, setMobileView] = useState<'list' | 'map'>('map')
  const [locationError, setLocationError] = useState<string | null>(null)
  const [isLocating, setIsLocating] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [hasLoadError, setHasLoadError] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const [now, setNow] = useState<number | null>(null)
  const t = useTranslations()
  const latestVacancyUpdate = getLatestVacancyUpdate(carParks)
  const isVacancyDataStale =
    latestVacancyUpdate !== null && now !== null && now - latestVacancyUpdate > STALE_VACANCY_THRESHOLD_MS

  useEffect(() => {
    let isCurrentRequest = true

    async function fetchData() {
      setIsLoading(true)
      setHasLoadError(false)
      try {
        const newLocale = locale.replace('-', '_')
        const data = await getCombinedCarParkData(newLocale)
        if (isCurrentRequest) {
          setCarParks(data)
        }
      } catch (error) {
        console.error('Failed to fetch car park data:', error)
        if (isCurrentRequest) {
          setHasLoadError(true)
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false)
        }
      }
    }

    fetchData()
    return () => {
      isCurrentRequest = false
    }
  }, [locale, retryCount])

  useEffect(() => {
    setNow(Date.now())
    const interval = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(interval)
  }, [])

  const handleLocateMe = () => {
    setLocationError(null)
    if (!navigator.geolocation) {
      setLocationError('locationNotSupported')
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setUserLocation([coords.latitude, coords.longitude])
        setIsLocating(false)
      },
      (error) => {
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? 'locationDenied'
            : error.code === error.TIMEOUT
              ? 'locationTimeout'
              : 'locationUnavailable'
        )
        setIsLocating(false)
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 }
    )
  }

  const handleSelectCarPark = useCallback((carPark: CombinedCarParkData | null) => {
    setSelectedCarPark(carPark)
  }, [])

  const formattedUpdateTime =
    latestVacancyUpdate === null
      ? null
      : new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Hong_Kong',
        }).format(latestVacancyUpdate)

  return (
    <div className="flex h-dvh min-h-0 flex-col">
      <header className="z-20 shrink-0 border-b bg-background px-3 py-2">
        <div className="flex min-h-9 items-center gap-3">
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{t('title')}</h1>
          <nav
            className="flex shrink-0 items-center gap-1 rounded-md border bg-muted/50 p-1"
            aria-label={t('language.switcher')}
          >
            <Link
              href="en"
              aria-label={t('language.english')}
              aria-current={locale === 'en' ? 'page' : undefined}
              className={`rounded px-2 py-1 text-xs font-medium ${locale === 'en' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              EN
            </Link>
            <Link
              href="zh-CN"
              aria-label={t('language.simplifiedChinese')}
              aria-current={locale === 'zh-CN' ? 'page' : undefined}
              className={`rounded px-2 py-1 text-xs font-medium ${locale === 'zh-CN' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              简
            </Link>
            <Link
              href="zh-TW"
              aria-label={t('language.traditionalChinese')}
              aria-current={locale === 'zh-TW' ? 'page' : undefined}
              className={`rounded px-2 py-1 text-xs font-medium ${locale === 'zh-TW' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              繁
            </Link>
          </nav>
          <ThemeToggle />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t pt-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {formattedUpdateTime ? (
              <p
                className={isVacancyDataStale ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground'}
                role={isVacancyDataStale ? 'alert' : 'status'}
              >
                {isVacancyDataStale
                  ? t('home.dataStale', { time: formattedUpdateTime })
                  : t('home.dataUpdated', { time: formattedUpdateTime })}
              </p>
            ) : (
              <p className="text-muted-foreground">{t('home.dataUnavailable')}</p>
            )}
            {isLoading && carParks.length > 0 && <p role="status">{t('home.refreshing')}</p>}
            {hasLoadError && carParks.length > 0 && <p role="alert">{t('home.refreshError')}</p>}
            {locationError && <p role="alert">{t(`home.${locationError}`)}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button size="1" onClick={handleLocateMe} disabled={isLocating}>
              {isLocating ? t('home.locating') : t('home.findNearby')}
            </Button>
            <Button size="1" onClick={() => setRetryCount((count) => count + 1)} disabled={isLoading}>
              {isLoading ? t('home.refreshing') : t('home.refresh')}
            </Button>
          </div>
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {isLoading && carParks.length === 0 ? (
          <div className="flex flex-1 items-center justify-center" role="status" aria-live="polite">
            {t('home.loading')}
          </div>
        ) : hasLoadError && carParks.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4" role="alert">
            <p>{t('home.loadError')}</p>
            <Button onClick={() => setRetryCount((count) => count + 1)}>{t('home.retry')}</Button>
          </div>
        ) : (
          <>
            <div
              className="flex shrink-0 items-center gap-1 border-b bg-muted/30 p-1 lg:hidden"
              role="group"
              aria-label={t('home.mobileView')}
            >
              <Button
                size="1"
                aria-pressed={mobileView === 'map'}
                variant={mobileView === 'map' ? 'solid' : 'soft'}
                className="flex-1"
                onClick={() => setMobileView('map')}
              >
                {t('home.mapView')}
              </Button>
              <Button
                size="1"
                aria-pressed={mobileView === 'list'}
                variant={mobileView === 'list' ? 'solid' : 'soft'}
                className="flex-1"
                onClick={() => setMobileView('list')}
              >
                {t('home.listView')}
              </Button>
            </div>
            <div
              className={`${mobileView === 'list' ? 'flex' : 'hidden'} min-h-0 w-full flex-1 overflow-hidden border-gray-200 lg:flex lg:w-5/12 lg:max-w-xl lg:flex-none lg:border-r dark:border-gray-700`}
            >
              <CarParkTable
                carParks={carParks}
                onSelectCarPark={handleSelectCarPark}
                userLocation={userLocation}
              />
            </div>
            <div className={`${mobileView === 'map' ? 'block' : 'hidden'} min-h-0 w-full flex-1 lg:block`}>
              <DynamicMap
                carParks={carParks}
                selectedCarPark={selectedCarPark}
                userLocation={userLocation}
                visible={mobileView === 'map'}
                onSelectCarPark={handleSelectCarPark}
              />
            </div>
          </>
        )}
      </main>
    </div>
  )
}
