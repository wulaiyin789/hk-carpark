'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'

// Components
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from './ui/Table'

// Types
import { CombinedCarParkData } from '../types/carpark'
import { Link } from '@/src/i18n/routing'

type CarParkTableProps = {
  carParks: CombinedCarParkData[]
  onSelectCarPark: (carPark: CombinedCarParkData) => void
  userLocation: [number, number] | null
}

type VehicleType = 'privateCar' | 'LGV' | 'HGV' | 'motorCycle'
type SortOption = 'vacancies-desc' | 'vacancies-asc' | 'name-asc' | 'distance-asc'
const vehicleTypes: VehicleType[] = ['privateCar', 'LGV', 'HGV', 'motorCycle']
const sortOptions: SortOption[] = ['vacancies-desc', 'vacancies-asc', 'name-asc', 'distance-asc']

const getVacancy = (carPark: CombinedCarParkData, vehicleType: VehicleType) =>
  carPark.vacancy?.[vehicleType]?.[0]?.vacancy ?? null

function getDistanceKm(from: [number, number], to: [number, number]) {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180
  const [latitudeA, longitudeA] = from.map(toRadians)
  const [latitudeB, longitudeB] = to.map(toRadians)
  const latitudeDelta = latitudeB - latitudeA
  const longitudeDelta = longitudeB - longitudeA
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitudeA) * Math.cos(latitudeB) * Math.sin(longitudeDelta / 2) ** 2

  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
}

export default function CarParkTable({ carParks, onSelectCarPark, userLocation }: CarParkTableProps) {
  const t = useTranslations('carParkTable')
  const locale = useLocale()

  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [district, setDistrict] = useState('')
  const [vehicleType, setVehicleType] = useState<VehicleType>('privateCar')
  const [minimumVacancies, setMinimumVacancies] = useState('')
  const [sortOption, setSortOption] = useState<SortOption>('vacancies-desc')
  const [nearbyOnly, setNearbyOnly] = useState(false)
  const itemsPerPage = 10

  const districts = Array.from(new Set(carParks.map((carPark) => carPark.district).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, locale)
  )
  const normalizedSearchTerm = searchTerm.trim().toLocaleLowerCase()
  const filteredCarParks = carParks.filter((carPark) => {
    const matchesSearch =
      carPark.name.toLocaleLowerCase().includes(normalizedSearchTerm) ||
      carPark.park_Id.toLocaleLowerCase().includes(normalizedSearchTerm) ||
      carPark.displayAddress.toLocaleLowerCase().includes(normalizedSearchTerm)
    const vacancy = getVacancy(carPark, vehicleType)
    const matchesMinimum = minimumVacancies === '' || (vacancy !== null && vacancy >= Number(minimumVacancies))
    const matchesNearby =
      !nearbyOnly ||
      (userLocation !== null && getDistanceKm(userLocation, [carPark.latitude, carPark.longitude]) <= 5)

    return matchesSearch && (!district || carPark.district === district) && matchesMinimum && matchesNearby
  })

  const sortedCarParks = [...filteredCarParks].sort((first, second) => {
    if (sortOption === 'name-asc') {
      return first.name.localeCompare(second.name, locale)
    }

    if (sortOption === 'distance-asc' && userLocation) {
      return (
        getDistanceKm(userLocation, [first.latitude, first.longitude]) -
        getDistanceKm(userLocation, [second.latitude, second.longitude])
      )
    }

    const firstVacancy = getVacancy(first, vehicleType)
    const secondVacancy = getVacancy(second, vehicleType)
    if (firstVacancy === null || secondVacancy === null) {
      return firstVacancy === secondVacancy ? 0 : firstVacancy === null ? 1 : -1
    }

    return sortOption === 'vacancies-asc' ? firstVacancy - secondVacancy : secondVacancy - firstVacancy
  })

  const totalPages = Math.max(1, Math.ceil(sortedCarParks.length / itemsPerPage))
  const displayedPage = Math.min(currentPage, totalPages)
  const startIndex = (displayedPage - 1) * itemsPerPage
  const paginatedCarParks = sortedCarParks.slice(startIndex, startIndex + itemsPerPage)
  const activeFilterCount = [
    district !== '',
    vehicleType !== 'privateCar',
    minimumVacancies !== '',
    sortOption !== 'vacancies-desc',
    nearbyOnly,
  ].filter(Boolean).length

  const getDirectionsUrl = (carPark: CombinedCarParkData) => {
    const url = new URL('https://www.google.com/maps/dir/')
    url.searchParams.set('api', '1')
    url.searchParams.set('destination', `${carPark.latitude},${carPark.longitude}`)
    return url.toString()
  }

  useEffect(() => {
    if (currentPage !== displayedPage) {
      setCurrentPage(displayedPage)
    }
  }, [currentPage, displayedPage])

  const clearFilters = () => {
    setDistrict('')
    setVehicleType('privateCar')
    setMinimumVacancies('')
    setSortOption('vacancies-desc')
    setNearbyOnly(false)
    setCurrentPage(1)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-2 border-b p-3">
        <Input
          type="text"
          placeholder={t('search')}
          aria-label={t('search')}
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value)
            setCurrentPage(1)
          }}
          className="w-full"
        />
        <div className="flex items-center gap-2">
          <details className="group relative min-w-0 flex-1">
            <summary className="flex h-9 cursor-pointer list-none items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <span>{t('filters')}</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
              <ChevronDown aria-hidden="true" className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="absolute left-0 top-full z-30 mt-1 grid w-[min(22rem,calc(100vw-2rem))] grid-cols-2 gap-2 rounded-md border bg-popover p-3 text-popover-foreground shadow-lg">
              <label className="sr-only" htmlFor="carpark-district">
                {t('district')}
              </label>
              <select
                id="carpark-district"
                className="h-9 min-w-0 rounded-md border border-input bg-background px-2 text-sm"
                value={district}
                onChange={(event) => {
                  setDistrict(event.target.value)
                  setCurrentPage(1)
                }}
              >
                <option value="">{t('allDistricts')}</option>
                {districts.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor="carpark-vehicle-type">
                {t('vehicleType')}
              </label>
              <select
                id="carpark-vehicle-type"
                className="h-9 min-w-0 rounded-md border border-input bg-background px-2 text-sm"
                value={vehicleType}
                onChange={(event) => {
                  const selectedType = vehicleTypes.find((type) => type === event.target.value)
                  if (selectedType) {
                    setVehicleType(selectedType)
                    setCurrentPage(1)
                  }
                }}
              >
                <option value="privateCar">{t('privateCar')}</option>
                <option value="LGV">{t('lgv')}</option>
                <option value="HGV">{t('hgv')}</option>
                <option value="motorCycle">{t('motorcycle')}</option>
              </select>
              <label className="sr-only" htmlFor="carpark-minimum-vacancies">
                {t('minimumVacancies')}
              </label>
              <Input
                id="carpark-minimum-vacancies"
                type="number"
                min="0"
                placeholder={t('minimumVacancies')}
                value={minimumVacancies}
                className="h-9"
                onChange={(event) => {
                  setMinimumVacancies(event.target.value)
                  setCurrentPage(1)
                }}
              />
              <label className="sr-only" htmlFor="carpark-sort">
                {t('sortBy')}
              </label>
              <select
                id="carpark-sort"
                className="h-9 min-w-0 rounded-md border border-input bg-background px-2 text-sm"
                value={sortOption}
                onChange={(event) => {
                  const selectedSort = sortOptions.find((option) => option === event.target.value)
                  if (selectedSort) {
                    setSortOption(selectedSort)
                    setCurrentPage(1)
                  }
                }}
              >
                <option value="vacancies-desc">{t('mostVacancies')}</option>
                <option value="vacancies-asc">{t('fewestVacancies')}</option>
                <option value="name-asc">{t('name')}</option>
                {userLocation && <option value="distance-asc">{t('nearest')}</option>}
              </select>
              {userLocation && (
                <Button
                  className="col-span-2"
                  variant={nearbyOnly ? 'default' : 'outline'}
                  aria-pressed={nearbyOnly}
                  onClick={() => {
                    setNearbyOnly((value) => !value)
                    setCurrentPage(1)
                  }}
                >
                  {nearbyOnly ? t('showAll') : t('withinFiveKm')}
                </Button>
              )}
              {activeFilterCount > 0 && (
                <Button variant="ghost" size="sm" className="col-span-2" onClick={clearFilters}>
                  {t('clearFilters')}
                </Button>
              )}
            </div>
          </details>
          <span className="shrink-0 text-xs text-muted-foreground">
            {t('resultsCount', { count: sortedCarParks.length })}
          </span>
        </div>
      </div>
      <Table className="table-fixed" containerClassName="min-h-0 flex-1">
        <TableHeader>
          <TableRow>
            <TableHead className="sticky top-0 bg-background">{t('name')}</TableHead>
            <TableHead className="sticky top-0 w-20 bg-background text-right">
              {t('vacancies')} ({t(vehicleType)})
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {paginatedCarParks.map((carPark) => (
            <TableRow
              key={carPark.park_Id}
              className="cursor-pointer transition-all hover:bg-muted"
              onClick={() => onSelectCarPark(carPark)}
            >
              <TableCell className="max-w-0 px-3 py-2">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {carPark.park_Id}
                    </span>
                    <Link
                      href={`/${carPark.park_Id}`}
                      className="truncate font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {carPark.name}
                    </Link>
                  </div>
                  <span className="truncate text-xs text-muted-foreground">{carPark.displayAddress}</span>
                  <div className="flex items-center gap-3 text-xs">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto px-0 py-0 text-xs"
                      onClick={() => onSelectCarPark(carPark)}
                      aria-label={t('showOnMapFor', { name: carPark.name })}
                    >
                      {t('showOnMap')}
                    </Button>
                    <a
                      href={getDirectionsUrl(carPark)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline dark:text-blue-400"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {t('directions')}
                    </a>
                    {userLocation && (
                      <span className="text-muted-foreground">
                        {t('distanceAway', {
                          distance: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
                            getDistanceKm(userLocation, [carPark.latitude, carPark.longitude])
                          ),
                        })}
                      </span>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell className="w-20 px-3 py-2 text-right align-top text-lg font-semibold tabular-nums">
                {getVacancy(carPark, vehicleType) ?? 'N/A'}
              </TableCell>
            </TableRow>
          ))}
          {paginatedCarParks.length === 0 && (
            <TableRow>
              <TableCell colSpan={2} className="py-8 text-center text-muted-foreground">
                {t('noResults')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div className="flex shrink-0 items-center justify-between border-t bg-background p-2">
        <Button size="sm" onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))} disabled={displayedPage === 1}>
          {t('previous')}
        </Button>
        <span>
          {t('pageStatus', { current: displayedPage, total: totalPages })}
        </span>
        <Button
          size="sm"
          onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
          disabled={displayedPage === totalPages}
        >
          {t('next')}
        </Button>
      </div>
    </div>
  )
}
