import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin()

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'resource.data.one.gov.hk' },
      { protocol: 'https', hostname: 'sps-opendata.pilotsmartke.gov.hk' },
    ],
  },
}

export default withNextIntl(nextConfig)
