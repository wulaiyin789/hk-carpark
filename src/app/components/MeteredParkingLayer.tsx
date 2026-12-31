'use client'

import { useEffect } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import { useTranslations } from 'next-intl'

import { MeteredParkingSpace } from '../types/metered-parking'

type MeteredParkingLayerProps = {
  enabled: boolean
  spaces: MeteredParkingSpace[]
}

function getOccupancyStyle(space: MeteredParkingSpace) {
  if (space.parkingMeterStatus === 'NU') {
    return { color: '#6b7280', textColor: '#374151', statusKey: 'meterUnavailable' }
  }
  if (space.occupancyStatus === 'V') {
    return { color: '#16a34a', textColor: '#166534', statusKey: 'meterVacant' }
  }
  if (space.occupancyStatus === 'O') {
    return { color: '#dc2626', textColor: '#991b1b', statusKey: 'meterOccupied' }
  }
  return { color: '#6b7280', textColor: '#374151', statusKey: 'meterUnavailable' }
}

function getClusterRadius(zoom: number) {
  if (zoom >= 17) {
    return 0
  }
  if (zoom >= 15) {
    return 32
  }
  if (zoom >= 13) {
    return 48
  }
  return 72
}

function createClusterIcon(count: number) {
  return L.divIcon({
    html: `<span class="metered-cluster-count">${count}</span>`,
    className: 'metered-cluster-icon',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  })
}

function addPopupLine(container: HTMLElement, label: string, value: string, valueColor?: string) {
  const line = document.createElement('p')
  line.className = 'my-1 text-sm text-gray-800'
  if (valueColor) {
    const labelElement = document.createElement('span')
    labelElement.textContent = `${label}: `
    const valueElement = document.createElement('span')
    valueElement.className = 'font-semibold'
    valueElement.style.color = valueColor
    valueElement.textContent = value
    line.append(labelElement, valueElement)
  } else {
    line.textContent = `${label}: ${value}`
  }
  container.appendChild(line)
}

export default function MeteredParkingLayer({ enabled, spaces }: MeteredParkingLayerProps) {
  const map = useMap()
  const t = useTranslations('map')

  useEffect(() => {
    if (!enabled || spaces.length === 0) {
      return
    }

    const renderer = L.canvas({ padding: 0.2 })
    const layer = L.layerGroup().addTo(map)

    const addSpaceMarker = (space: MeteredParkingSpace) => {
      const { color, textColor, statusKey } = getOccupancyStyle(space)
      const popup = document.createElement('div')
      const title = document.createElement('strong')
      title.textContent = space.street || space.sectionOfStreet || t('meterSpace', { id: space.parkingSpaceId })
      popup.appendChild(title)
      addPopupLine(popup, t('meterId'), space.parkingSpaceId)
      if (space.district) {
        addPopupLine(popup, t('meterDistrict'), space.district)
      }
      addPopupLine(popup, t('meterStatus'), t(statusKey), textColor)
      if (space.occupancyDateChanged) {
        addPopupLine(popup, t('meterStatusChanged'), space.occupancyDateChanged)
      }

      L.circleMarker([space.latitude, space.longitude], {
        color: '#ffffff',
        fillColor: color,
        fillOpacity: 1,
        radius: 6,
        renderer,
        weight: 2,
      })
        .bindPopup(popup)
        .addTo(layer)
    }

    const renderVisibleSpaces = () => {
      layer.clearLayers()
      const zoom = map.getZoom()
      const clusterRadius = getClusterRadius(zoom)
      const visibleBounds = map.getBounds().pad(0.15)
      const clusters = new Map<string, MeteredParkingSpace[]>()

      for (const space of spaces) {
        const position: L.LatLngExpression = [space.latitude, space.longitude]
        if (!visibleBounds.contains(position)) {
          continue
        }
        if (clusterRadius === 0) {
          addSpaceMarker(space)
          continue
        }

        const point = map.project(position, zoom)
        const clusterKey = `${Math.floor(point.x / clusterRadius)},${Math.floor(point.y / clusterRadius)}`
        const cluster = clusters.get(clusterKey)
        if (cluster) {
          cluster.push(space)
        } else {
          clusters.set(clusterKey, [space])
        }
      }

      for (const cluster of clusters.values()) {
        if (cluster.length === 1) {
          addSpaceMarker(cluster[0])
          continue
        }

        const center: [number, number] = [
          cluster.reduce((sum, space) => sum + space.latitude, 0) / cluster.length,
          cluster.reduce((sum, space) => sum + space.longitude, 0) / cluster.length,
        ]
        L.marker(center, {
          icon: createClusterIcon(cluster.length),
          title: t('meterClusterTitle', { count: cluster.length }),
        })
          .on('click', () => {
            map.flyTo(center, Math.min(zoom + 2, map.getMaxZoom()))
          })
          .addTo(layer)
      }
    }

    let renderFrame = 0
    const scheduleRender = () => {
      window.cancelAnimationFrame(renderFrame)
      renderFrame = window.requestAnimationFrame(() => {
        renderFrame = 0
        renderVisibleSpaces()
      })
    }

    renderVisibleSpaces()
    map.on('moveend zoomend', scheduleRender)

    return () => {
      map.off('moveend zoomend', scheduleRender)
      window.cancelAnimationFrame(renderFrame)
      layer.remove()
    }
  }, [enabled, map, spaces, t])

  return null
}
