'use client'

import { useState, useEffect } from 'react'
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

export default function Home({ params: { locale } }: { params: { locale: Locale } }) {
  const [carParks, setCarParks] = useState<CombinedCarParkData[]>([])
  const [selectedCarPark, setSelectedCarPark] = useState<CombinedCarParkData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [hasLoadError, setHasLoadError] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const t = useTranslations()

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

  const handleSelectCarPark = (carPark: CombinedCarParkData) => {
    setSelectedCarPark(carPark)
  }

  return (
    <div className="flex flex-col h-screen">
      <div className="flex flex-row py-4 px-4">
        <div className="flex px-4 items-center">
          <h1 className="text-2xl font-bold">{t('title')}</h1>
        </div>
        <div className="flex flex-wrap px-4 items-center space-x-2">
          <Button>
            <Link href="en">{t('language.english')}</Link>
          </Button>
          <Button>
            <Link href="zh-CN">{t('language.simplifiedChinese')}</Link>
          </Button>
          <Button>
            <Link href="zh-TW">{t('language.traditionalChinese')}</Link>
          </Button>
        </div>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </div>
      <main className="flex flex-col md:flex-row flex-1 overflow-hidden">
        {isLoading ? (
          <div className="flex flex-1 items-center justify-center" role="status" aria-live="polite">
            {t('home.loading')}
          </div>
        ) : hasLoadError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4" role="alert">
            <p>{t('home.loadError')}</p>
            <Button onClick={() => setRetryCount((count) => count + 1)}>{t('home.retry')}</Button>
          </div>
        ) : (
          <>
            <div className="w-full md:w-1/3 h-1/2 md:h-full min-h-0 overflow-hidden border-b md:border-b-0 md:border-r border-gray-200 dark:border-gray-700">
              <CarParkTable carParks={carParks} onSelectCarPark={handleSelectCarPark} />
            </div>
            <div className="w-full md:w-2/3 h-1/2 md:h-full">
              <DynamicMap carParks={carParks} selectedCarPark={selectedCarPark} />
            </div>
          </>
        )}
      </main>
    </div>
  )
}
