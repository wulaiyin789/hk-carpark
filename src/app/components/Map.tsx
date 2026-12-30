'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { Button } from '@radix-ui/themes'

// Components
import MapMarker from './MapMarker'

// Types
import { CombinedCarParkData } from '../types/carpark'

type MapProps = {
  carParks: CombinedCarParkData[]
  selectedCarPark: CombinedCarParkData | null
}

const HONG_KONG_CENTER: [number, number] = [22.3193, 114.1694]
const INITIAL_ZOOM = 11
const ZOOMED_IN_LEVEL = 15
const CLUSTER_RADIUS = 60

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
}: {
  carParks: CombinedCarParkData[]
  zoom: number
  selectedParkId: string | null
  onClusterClick: (center: [number, number]) => void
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
            >
              <Popup className="pb-5">
                <div className="max-w-xs">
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
            eventHandlers={{ click: () => onClusterClick(center) }}
          />
        )
      })}
    </>
  )
}

export default function Map({ carParks, selectedCarPark }: MapProps) {
  const t = useTranslations('map')
  const [isZoomedIn, setIsZoomedIn] = useState(false)
  const [mapCenter, setMapCenter] = useState<[number, number]>(HONG_KONG_CENTER)
  const [mapZoom, setMapZoom] = useState(INITIAL_ZOOM)
  const [currentZoom, setCurrentZoom] = useState(INITIAL_ZOOM)
  const [separateParkId, setSeparateParkId] = useState<string | null>(null)

  useEffect(() => {
    if (selectedCarPark) {
      setIsZoomedIn(true)
      setSeparateParkId(selectedCarPark.park_Id)
      setMapCenter([selectedCarPark.latitude, selectedCarPark.longitude])
      setMapZoom(ZOOMED_IN_LEVEL)
    }
  }, [selectedCarPark])

  const handleClusterClick = (center: [number, number]) => {
    setIsZoomedIn(true)
    setMapCenter(center)
    setMapZoom(Math.min(currentZoom + 2, 19))
  }

  const handleResetView = () => {
    setIsZoomedIn(false)
    setSeparateParkId(null)
    setMapCenter(HONG_KONG_CENTER)
    setMapZoom(INITIAL_ZOOM)
  }

  return (
    <div className="relative h-full w-full">
      <MapContainer center={mapCenter} zoom={mapZoom} className="h-full w-full">
        <ChangeView center={mapCenter} zoom={mapZoom} />
        <ZoomTracker onZoomChange={setCurrentZoom} />
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <CarParkMarkers
          carParks={carParks}
          zoom={currentZoom}
          selectedParkId={separateParkId}
          onClusterClick={handleClusterClick}
        />
      </MapContainer>
      {(isZoomedIn || currentZoom !== INITIAL_ZOOM) && (
        <Button className="absolute top-4 right-4 z-[1000]" onClick={handleResetView}>
          {t('resetView')}
        </Button>
      )}
    </div>
  )
}
