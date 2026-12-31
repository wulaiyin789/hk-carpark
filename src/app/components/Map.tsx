'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { ChevronDown, Layers, MapPin, RotateCcw, X } from 'lucide-react'
import { Button } from '@radix-ui/themes'

// Components
import MapMarker from './MapMarker'
import CarParkImageCarousel from './CarParkImageCarousel'
import MeteredParkingLayer from './MeteredParkingLayer'

// Types
import { CombinedCarParkData } from '../types/carpark'
import { getCarParkImageUrls } from '../lib/carpark-images'
import { MeteredParkingData } from '../types/metered-parking'
import { fetchMeteredParkingData } from '../lib/metered-parking'

type MapProps = {
  carParks: CombinedCarParkData[]
  selectedCarPark: CombinedCarParkData | null
  userLocation: [number, number] | null
  visible: boolean
  onSelectCarPark: (carPark: CombinedCarParkData | null) => void
}

const HONG_KONG_CENTER: [number, number] = [22.3193, 114.1694]
const INITIAL_ZOOM = 11
const ZOOMED_IN_LEVEL = 15
const CLUSTER_RADIUS = 60
const METER_STATUS_ITEMS = [
  {
    key: 'vacant',
    label: 'meterVacant',
    color: 'bg-green-600',
    labelStyle: 'bg-green-100 text-green-950 dark:bg-green-950 dark:text-green-100',
  },
  {
    key: 'occupied',
    label: 'meterOccupied',
    color: 'bg-red-600',
    labelStyle: 'bg-red-100 text-red-950 dark:bg-red-950 dark:text-red-100',
  },
  {
    key: 'unavailable',
    label: 'meterUnavailable',
    color: 'bg-gray-500',
    labelStyle: 'bg-gray-200 text-gray-950 dark:bg-gray-800 dark:text-gray-100',
  },
] as const

function ChangeView({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap()
  useEffect(() => {
    map.setView(center, zoom)
  }, [center, zoom, map])
  return null
}

function ZoomTracker({ onZoomChange }: { onZoomChange: (zoom: number) => void }) {
  const map = useMapEvents({
    zoomend: () => onZoomChange(map.getZoom()),
  })

  useEffect(() => {
    onZoomChange(map.getZoom())
  }, [map, onZoomChange])

  return null
}

function ResizeMap({ visible }: { visible: boolean }) {
  const map = useMap()

  useEffect(() => {
    if (!visible) {
      return
    }

    const frame = window.requestAnimationFrame(() => map.invalidateSize({ pan: false }))
    return () => window.cancelAnimationFrame(frame)
  }, [map, visible])

  return null
}

type CarParkCluster = {
  id: string
  carParks: CombinedCarParkData[]
  center: [number, number]
}

function createClusters(
  carParks: CombinedCarParkData[],
  map: L.Map,
  zoom: number,
  separateParkId: string | null
): CarParkCluster[] {
  const clusteredParks = carParks.filter((carPark) => carPark.park_Id !== separateParkId)
  const parents = clusteredParks.map((_, index) => index)
  const buckets = new globalThis.Map<string, number[]>()

  const findRoot = (index: number): number => {
    if (parents[index] !== index) {
      parents[index] = findRoot(parents[index])
    }
    return parents[index]
  }

  const projected = clusteredParks.map((carPark) => map.project([carPark.latitude, carPark.longitude], zoom))

  projected.forEach((point, index) => {
    const cellX = Math.floor(point.x / CLUSTER_RADIUS)
    const cellY = Math.floor(point.y / CLUSTER_RADIUS)

    for (let x = cellX - 1; x <= cellX + 1; x += 1) {
      for (let y = cellY - 1; y <= cellY + 1; y += 1) {
        for (const neighborIndex of buckets.get(`${x},${y}`) ?? []) {
          if (point.distanceTo(projected[neighborIndex]) <= CLUSTER_RADIUS) {
            const pointRoot = findRoot(index)
            const neighborRoot = findRoot(neighborIndex)
            parents[pointRoot] = neighborRoot
          }
        }
      }
    }

    const bucketKey = `${cellX},${cellY}`
    const bucket = buckets.get(bucketKey)
    if (bucket) {
      bucket.push(index)
    } else {
      buckets.set(bucketKey, [index])
    }
  })

  const groups = new globalThis.Map<number, CombinedCarParkData[]>()
  clusteredParks.forEach((carPark, index) => {
    const root = findRoot(index)
    const group = groups.get(root)
    if (group) {
      group.push(carPark)
    } else {
      groups.set(root, [carPark])
    }
  })

  if (separateParkId) {
    const separatePark = carParks.find((carPark) => carPark.park_Id === separateParkId)
    if (separatePark) {
      groups.set(clusteredParks.length, [separatePark])
    }
  }

  return Array.from(groups.values()).map((group) => {
    const count = group.length
    const latitude = group.reduce((sum, carPark) => sum + carPark.latitude, 0) / count
    const longitude = group.reduce((sum, carPark) => sum + carPark.longitude, 0) / count
    const id = group.map((carPark) => carPark.park_Id).sort().join(',')

    return { id, carParks: group, center: [latitude, longitude] }
  })
}

function createClusterIcon(count: number) {
  return L.divIcon({
    html: `<span class="map-cluster-count">${count}</span>`,
    className: 'custom-cluster-icon',
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  })
}

function CarParkMarkers({
  carParks,
  zoom,
  selectedParkId,
  onClusterClick,
  onSelectCarPark,
  onCloseSelectedPark,
}: {
  carParks: CombinedCarParkData[]
  zoom: number
  selectedParkId: string | null
  onClusterClick: (center: [number, number]) => void
  onSelectCarPark: (carPark: CombinedCarParkData | null) => void
  onCloseSelectedPark: () => void
}) {
  const map = useMap()
  const t = useTranslations('map')
  const pathname = usePathname()
  const locale = pathname.split('/')[1]

  const clusters = createClusters(carParks, map, zoom, selectedParkId)

  return (
    <>
      {clusters.map(({ id, carParks: clusterCarParks, center }) => {
        if (clusterCarParks.length === 1) {
          const carPark = clusterCarParks[0]
          return (
            <Marker
              ref={(ref) => {
                if (ref && selectedParkId === carPark.park_Id) {
                  ref.openPopup()
                }
              }}
              key={id}
              icon={MapMarker}
              position={[carPark.latitude, carPark.longitude]}
              eventHandlers={{
                click: () => onSelectCarPark(carPark),
                popupclose: () => {
                  if (selectedParkId === carPark.park_Id) {
                    onCloseSelectedPark()
                  }
                },
              }}
            >
              <Popup className="pb-5">
                <div className="max-w-xs">
                  <CarParkImageCarousel
                    images={getCarParkImageUrls(carPark.renditionUrls, 'thumbnail')}
                    carParkName={carPark.name}
                    compact
                  />
                  <h2 className="text-lg font-bold">{carPark.name}</h2>
                  <p className="text-sm">{carPark.displayAddress}</p>
                  <p className="text-sm mt-2">
                    {t('vacancies')}: {carPark.vacancy.privateCar?.[0]?.vacancy ?? 'N/A'}
                  </p>
                  <Link href={`/${locale}/${carPark.park_Id}`}>
                    <Button className="mt-2 w-full">{t('viewDetails')}</Button>
                  </Link>
                </div>
              </Popup>
            </Marker>
          )
        }

        return (
          <Marker
            key={id}
            position={center}
            icon={createClusterIcon(clusterCarParks.length)}
            eventHandlers={{
              click: () => {
                onSelectCarPark(null)
                onClusterClick(center)
              },
            }}
          />
        )
      })}
    </>
  )
}

export default function Map({ carParks, selectedCarPark, userLocation, visible, onSelectCarPark }: MapProps) {
  const t = useTranslations('map')
  const pathname = usePathname()
  const locale = pathname.split('/')[1] || 'en'
  const [isZoomedIn, setIsZoomedIn] = useState(false)
  const [mapCenter, setMapCenter] = useState<[number, number]>(HONG_KONG_CENTER)
  const [mapZoom, setMapZoom] = useState(INITIAL_ZOOM)
  const [currentZoom, setCurrentZoom] = useState(INITIAL_ZOOM)
  const [separateParkId, setSeparateParkId] = useState<string | null>(null)
  const [showMeteredSpaces, setShowMeteredSpaces] = useState(true)
  const [showMobileMeteredLegend, setShowMobileMeteredLegend] = useState(false)
  const [meteredParkingData, setMeteredParkingData] = useState<MeteredParkingData | null>(null)
  const [isMeteredLoading, setIsMeteredLoading] = useState(false)
  const [meteredLoadError, setMeteredLoadError] = useState(false)
  const meteredRequestInFlight = useRef(false)
  const meteredStatusCounts = useMemo(
    () =>
      meteredParkingData?.spaces.reduce(
        (counts, space) => {
          if (space.parkingMeterStatus === 'NU') {
            counts.unavailable += 1
          } else if (space.occupancyStatus === 'V') {
            counts.vacant += 1
          } else if (space.occupancyStatus === 'O') {
            counts.occupied += 1
          } else {
            counts.unavailable += 1
          }
          return counts
        },
        { vacant: 0, occupied: 0, unavailable: 0 }
      ) ?? { vacant: 0, occupied: 0, unavailable: 0 },
    [meteredParkingData]
  )

  useEffect(() => {
    if (selectedCarPark) {
      setIsZoomedIn(true)
      setSeparateParkId(selectedCarPark.park_Id)
      setMapCenter([selectedCarPark.latitude, selectedCarPark.longitude])
      setMapZoom(ZOOMED_IN_LEVEL)
    } else {
      setSeparateParkId(null)
    }
  }, [selectedCarPark])

  const handleCloseSelectedPark = () => {
    setSeparateParkId(null)
    onSelectCarPark(null)
  }

  const loadMeteredParkingData = useCallback(async () => {
    if (meteredRequestInFlight.current) {
      return
    }

    meteredRequestInFlight.current = true
    setIsMeteredLoading(true)
    setMeteredLoadError(false)
    try {
      const data = await fetchMeteredParkingData(locale)
      setMeteredParkingData(data)
    } catch (error) {
      console.error('Failed to load metered parking data:', error)
      setMeteredLoadError(true)
    } finally {
      meteredRequestInFlight.current = false
      setIsMeteredLoading(false)
    }
  }, [locale])

  useEffect(() => {
    void loadMeteredParkingData()
  }, [loadMeteredParkingData])

  const handleToggleMeteredSpaces = () => {
    if (showMeteredSpaces) {
      setShowMeteredSpaces(false)
      setShowMobileMeteredLegend(false)
      return
    }

    setShowMeteredSpaces(true)
    if (!meteredParkingData && !isMeteredLoading) {
      void loadMeteredParkingData()
    }
  }

  const renderMeteredLegend = (compact: boolean) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold">{t('meteredSpacesTitle')}</p>
        {compact && (
          <Button
            size="1"
            variant="ghost"
            color="gray"
            aria-label={t('meteredLegendClose')}
            onClick={() => setShowMobileMeteredLegend(false)}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        )}
      </div>
      <p className="text-xs text-gray-700 dark:text-gray-300">{t('meteredZoomHint')}</p>
      {METER_STATUS_ITEMS.map(({ key, label, color, labelStyle }) => (
        <div key={key} className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className={`h-3 w-3 shrink-0 rounded-full ${color}`} />
            <span className={`rounded px-2 py-1 text-xs font-bold ${labelStyle}`}>{t(label)}</span>
          </div>
          {meteredParkingData && (
            <span className={`rounded px-2 py-1 text-xs font-bold tabular-nums ${labelStyle}`}>
              {new Intl.NumberFormat(locale).format(meteredStatusCounts[key])}
            </span>
          )}
        </div>
      ))}
      {isMeteredLoading && <p role="status">{t('meteredLoading')}</p>}
      {meteredLoadError && <p role="alert">{t('meteredLoadError')}</p>}
      {meteredParkingData && (
        <>
          <p className="text-xs text-gray-700 dark:text-gray-300">
            {t('meteredSpaceCount', { count: meteredParkingData.spaces.length })}
          </p>
          {meteredParkingData.lastModified && (
            <p className="text-xs text-gray-700 dark:text-gray-300">
              {t('meteredLastUpdated', {
                time: new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(
                  new Date(meteredParkingData.lastModified)
                ),
              })}
            </p>
          )}
        </>
      )}
      {meteredParkingData && (
        <Button size="1" onClick={() => void loadMeteredParkingData()} disabled={isMeteredLoading}>
          {meteredLoadError ? t('meteredRetry') : t('meteredRefresh')}
        </Button>
      )}
      {!meteredParkingData && meteredLoadError && (
        <Button size="1" onClick={() => void loadMeteredParkingData()} disabled={isMeteredLoading}>
          {t('meteredRetry')}
        </Button>
      )}
      <a
        href="https://data.gov.hk/en-data/dataset/hk-td-msd_1-metered-parking-spaces-data"
        target="_blank"
        rel="noopener noreferrer"
        className="block text-xs font-medium text-blue-700 hover:underline dark:text-blue-300"
      >
        {t('meteredDataSource')}
      </a>
    </div>
  )

  useEffect(() => {
    if (userLocation) {
      setIsZoomedIn(true)
      setSeparateParkId(null)
      onSelectCarPark(null)
      setMapCenter(userLocation)
      setMapZoom(14)
    }
  }, [userLocation, onSelectCarPark])

  const handleClusterClick = (center: [number, number]) => {
    setIsZoomedIn(true)
    setSeparateParkId(null)
    setMapCenter(center)
    setMapZoom(Math.min(currentZoom + 2, 19))
  }

  const handleResetView = () => {
    setIsZoomedIn(false)
    setSeparateParkId(null)
    onSelectCarPark(null)
    setMapCenter(HONG_KONG_CENTER)
    setMapZoom(INITIAL_ZOOM)
  }

  return (
    <div className="relative h-full w-full">
      <MapContainer center={mapCenter} zoom={mapZoom} className="h-full w-full">
        <ResizeMap visible={visible} />
        <ChangeView center={mapCenter} zoom={mapZoom} />
        <ZoomTracker onZoomChange={setCurrentZoom} />
        <MeteredParkingLayer
          enabled={showMeteredSpaces && meteredParkingData !== null}
          spaces={meteredParkingData?.spaces ?? []}
        />
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {userLocation && (
          <CircleMarker
            center={userLocation}
            radius={8}
            pathOptions={{ pane: 'markerPane', color: '#ffffff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }}
          />
        )}
        <CarParkMarkers
          carParks={carParks}
          zoom={currentZoom}
          selectedParkId={separateParkId}
          onClusterClick={handleClusterClick}
          onSelectCarPark={onSelectCarPark}
          onCloseSelectedPark={handleCloseSelectedPark}
        />
      </MapContainer>
      <div className="absolute right-3 top-3 z-[1000] flex items-center gap-2">
        {(isZoomedIn || currentZoom !== INITIAL_ZOOM) && (
          <Button
            size="2"
            variant="solid"
            color="gray"
            className="h-9 w-9 p-0 shadow-lg ring-2 ring-white"
            aria-label={t('resetView')}
            title={t('resetView')}
            onClick={handleResetView}
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
          </Button>
        )}
        <Button
          size="2"
          variant="solid"
          color={showMeteredSpaces ? 'green' : 'blue'}
          className="gap-2 whitespace-nowrap shadow-xl ring-2 ring-white"
          aria-pressed={showMeteredSpaces}
          onClick={handleToggleMeteredSpaces}
        >
          <MapPin aria-hidden="true" className="h-4 w-4" />
          {showMeteredSpaces ? t('hideMeteredSpaces') : t('showMeteredSpaces')}
          {showMeteredSpaces && (
            <span className="rounded bg-white/20 px-1.5 py-0.5 text-xs font-bold">{t('meteredLayerOn')}</span>
          )}
        </Button>
      </div>
      {showMeteredSpaces && (
        <>
          <div className="absolute bottom-3 left-3 z-[1000] hidden max-h-[45vh] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto rounded-md border border-gray-300 bg-white p-3 text-sm text-gray-950 shadow-lg dark:border-gray-700 dark:bg-gray-950 dark:text-gray-50 lg:block">
            {renderMeteredLegend(false)}
          </div>
          <div className="absolute bottom-3 left-3 z-[1000] lg:hidden">
            {showMobileMeteredLegend && (
              <div
                id="mobile-metered-legend"
                className="absolute bottom-full left-0 mb-2 max-h-[35vh] w-[min(20rem,calc(100vw-1rem))] overflow-y-auto rounded-md border border-gray-300 bg-white p-3 text-sm text-gray-950 shadow-xl dark:border-gray-700 dark:bg-gray-950 dark:text-gray-50"
              >
                {renderMeteredLegend(true)}
              </div>
            )}
            <Button
              size="1"
              variant="solid"
              color="blue"
              className="gap-2 shadow-lg ring-2 ring-white"
              aria-expanded={showMobileMeteredLegend}
              aria-controls={showMobileMeteredLegend ? 'mobile-metered-legend' : undefined}
              onClick={() => setShowMobileMeteredLegend((open) => !open)}
            >
              <Layers aria-hidden="true" className="h-4 w-4" />
              {t('meteredLegend')}
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 transition-transform ${showMobileMeteredLegend ? 'rotate-180' : ''}`}
              />
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
