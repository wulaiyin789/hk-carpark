'use client'

import Image from 'next/image'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Button } from './ui/Button'

type CarParkImageCarouselProps = {
  images: string[]
  carParkName: string
  compact?: boolean
}

export default function CarParkImageCarousel({ images, carParkName, compact = false }: CarParkImageCarouselProps) {
  const t = useTranslations('carParkPhotos')
  const [activeIndex, setActiveIndex] = useState(0)
  const [imageFailed, setImageFailed] = useState(false)
  const currentIndex = Math.min(activeIndex, Math.max(images.length - 1, 0))

  const showImage = (index: number) => {
    setActiveIndex((index + images.length) % images.length)
    setImageFailed(false)
  }

  return (
    <figure className={compact ? 'w-full' : 'mb-6 w-full'}>
      <div
        className={`relative w-full overflow-hidden rounded-lg bg-muted ${
          compact ? 'aspect-[16/9]' : 'aspect-[16/9] max-h-[28rem]'
        }`}
      >
        {images.length > 0 && !imageFailed ? (
          <Image
            src={images[currentIndex]}
            alt={t('alt', { name: carParkName })}
            fill
            sizes={compact ? '(max-width: 768px) 280px, 320px' : '(max-width: 768px) 100vw, 768px'}
            unoptimized
            className="object-cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
            {t('unavailable')}
          </div>
        )}
        {images.length > 1 && !imageFailed && (
          <>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              aria-label={t('previous')}
              className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full shadow"
              onClick={() => showImage(currentIndex - 1)}
            >
              <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              aria-label={t('next')}
              className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full shadow"
              onClick={() => showImage(currentIndex + 1)}
            >
              <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </Button>
          </>
        )}
      </div>
      {images.length > 1 && !imageFailed && (
        <figcaption className="mt-1 text-center text-xs text-muted-foreground" aria-live="polite">
          {t('imageCount', { current: currentIndex + 1, total: images.length })}
        </figcaption>
      )}
      {images.length > 0 && !imageFailed && (
        <figcaption className="mt-1 text-xs text-muted-foreground">
          <a
            href="https://data.gov.hk/en-data/dataset/hk-td-tis_5-real-time-parking-vacancy-data"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            {t('source')}
          </a>
        </figcaption>
      )}
    </figure>
  )
}
