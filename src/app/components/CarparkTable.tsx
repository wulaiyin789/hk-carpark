'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'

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
}

export default function CarParkTable({ carParks, onSelectCarPark }: CarParkTableProps) {
  const t = useTranslations('carParkTable')

  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  const normalizedSearchTerm = searchTerm.trim().toLocaleLowerCase()
  const filteredCarParks = carParks.filter(
    (carPark) =>
      carPark.name.toLocaleLowerCase().includes(normalizedSearchTerm) ||
      carPark.park_Id.toLocaleLowerCase().includes(normalizedSearchTerm) ||
      carPark.displayAddress.toLocaleLowerCase().includes(normalizedSearchTerm)
  )

  const totalPages = Math.max(1, Math.ceil(filteredCarParks.length / itemsPerPage))
  const displayedPage = Math.min(currentPage, totalPages)
  const startIndex = (displayedPage - 1) * itemsPerPage
  const paginatedCarParks = filteredCarParks.slice(startIndex, startIndex + itemsPerPage)

  useEffect(() => {
    if (currentPage !== displayedPage) {
      setCurrentPage(displayedPage)
    }
  }, [currentPage, displayedPage])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 justify-center p-4 pb-3">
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
      </div>
      <Table containerClassName="min-h-0 flex-1">
        <TableHeader>
          <TableRow>
            <TableHead className="sticky top-0 bg-background">{t('id')}</TableHead>
            <TableHead className="sticky top-0 bg-background">{t('name')}</TableHead>
            <TableHead className="sticky top-0 bg-background">{t('address')}</TableHead>
            <TableHead className="sticky top-0 bg-background">{t('vacancies')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {paginatedCarParks.map((carPark) => (
            <TableRow
              key={carPark.park_Id}
              className="cursor-pointer transition-all hover:bg-muted"
              onClick={() => onSelectCarPark(carPark)}
            >
              <TableCell className="font-medium">
                <span className="px-2 py-1 bg-primary/10 rounded-md shadow-sm hover:shadow-md transition-shadow">
                  {carPark.park_Id}
                </span>
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-1">
                  <Link href={`/${carPark.park_Id}`} className="text-blue-500 hover:underline">
                    {carPark.name}
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onSelectCarPark(carPark)}
                    aria-label={t('showOnMapFor', { name: carPark.name })}
                  >
                    {t('showOnMap')}
                  </Button>
                </div>
              </TableCell>
              <TableCell>{carPark.displayAddress}</TableCell>
              <TableCell>{carPark.vacancy.privateCar[0]?.vacancy ?? 'N/A'}</TableCell>
            </TableRow>
          ))}
          {paginatedCarParks.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                {t('noResults')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div className="flex shrink-0 items-center justify-between border-t bg-background p-3">
        <Button onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))} disabled={displayedPage === 1}>
          {t('previous')}
        </Button>
        <span>
          {t('pageStatus', { current: displayedPage, total: totalPages })}
        </span>
        <Button
          onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
          disabled={displayedPage === totalPages}
        >
          {t('next')}
        </Button>
      </div>
    </div>
  )
}
