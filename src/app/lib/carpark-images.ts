import { RenditionUrls } from '../types/carpark'

const IMAGE_HOSTS = new Set(['resource.data.one.gov.hk', 'sps-opendata.pilotsmartke.gov.hk'])

export function getCarParkImageUrls(renditionUrls?: RenditionUrls, size: 'thumbnail' | 'banner' = 'banner') {
  const candidates = [
    renditionUrls?.[size],
    renditionUrls?.carpark_photo,
    renditionUrls?.banner,
    renditionUrls?.thumbnail,
    renditionUrls?.square,
  ]
  const uniqueImages = new Map<string, string>()

  for (const candidate of candidates) {
    if (!candidate) {
      continue
    }

    try {
      const url = new URL(candidate)
      if (url.protocol === 'http:' && url.hostname === 'resource.data.one.gov.hk') {
        url.protocol = 'https:'
      }
      if (url.protocol !== 'https:' || !IMAGE_HOSTS.has(url.hostname)) {
        continue
      }

      const rendition = url.pathname.match(/^(.*\.(?:jpe?g|png|webp))\/(?:square|thumbnail|banner)\.png$/i)
      const imageKey = rendition ? `${url.origin}${rendition[1]}` : url.href
      if (!uniqueImages.has(imageKey)) {
        uniqueImages.set(imageKey, url.toString())
      }
    } catch {
      continue
    }
  }

  return Array.from(uniqueImages.values())
}
