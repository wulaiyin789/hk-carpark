import { MeteredParkingData, MeteredParkingSpace } from '../types/metered-parking'

const PARKING_SPACES_URL = 'https://resource.data.one.gov.hk/td/psiparkingspaces/spaceinfo/parkingspaces.csv'
const OCCUPANCY_URL = 'https://resource.data.one.gov.hk/td/psiparkingspaces/occupancystatus/occupancystatus.csv'

function parseCsv(csv: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let isQuoted = false

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index]
    if (character === '"' && isQuoted && csv[index + 1] === '"') {
      field += '"'
      index += 1
    } else if (character === '"') {
      isQuoted = !isQuoted
    } else if (character === ',' && !isQuoted) {
      row.push(field)
      field = ''
    } else if ((character === '\n' || character === '\r') && !isQuoted) {
      if (character === '\r' && csv[index + 1] === '\n') {
        index += 1
      }
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }

  if (field || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows
}

function findTable(rows: string[][], requiredHeaders: string[]) {
  const headerIndex = rows.findIndex((row) =>
    requiredHeaders.every((requiredHeader) => row.some((header) => header.replace(/^\uFEFF/, '').trim() === requiredHeader))
  )
  if (headerIndex === -1) {
    throw new Error(`Metered parking CSV is missing required columns: ${requiredHeaders.join(', ')}`)
  }

  const headers = rows[headerIndex].map((header) => header.replace(/^\uFEFF/, '').trim())
  const indexByHeader = new Map(headers.map((header, index) => [header, index]))
  return {
    headers: indexByHeader,
    rows: rows.slice(headerIndex + 1).filter((row) => row.some((value) => value.trim() !== '')),
  }
}

function getValue(row: string[], headers: Map<string, number>, header: string) {
  const index = headers.get(header)
  return index === undefined ? '' : (row[index] ?? '').trim()
}

function getLocalizedValue(row: string[], headers: Map<string, number>, field: string, locale: string) {
  const suffix = locale === 'zh-TW' ? '_tc' : locale === 'zh-CN' ? '_sc' : ''
  return getValue(row, headers, `${field}${suffix}`) || getValue(row, headers, field)
}

async function fetchCsv(url: string) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch metered parking data (${response.status})`)
  }

  return {
    content: await response.text(),
    lastModified: response.headers.get('Last-Modified'),
  }
}

export async function fetchMeteredParkingData(locale: string): Promise<MeteredParkingData> {
  const [spaceInfo, occupancyInfo] = await Promise.all([fetchCsv(PARKING_SPACES_URL), fetchCsv(OCCUPANCY_URL)])
  const spaceTable = findTable(parseCsv(spaceInfo.content), ['ParkingSpaceId', 'Latitude', 'Longitude'])
  const occupancyTable = findTable(parseCsv(occupancyInfo.content), [
    'ParkingSpaceId',
    'ParkingMeterStatus',
    'OccupancyStatus',
  ])
  const occupancyBySpaceId = new Map<
    string,
    Pick<MeteredParkingSpace, 'occupancyStatus' | 'parkingMeterStatus' | 'occupancyDateChanged'>
  >()

  for (const row of occupancyTable.rows) {
    const parkingSpaceId = getValue(row, occupancyTable.headers, 'ParkingSpaceId')
    if (!parkingSpaceId) {
      continue
    }

    occupancyBySpaceId.set(parkingSpaceId, {
      occupancyStatus: getValue(row, occupancyTable.headers, 'OccupancyStatus') || null,
      parkingMeterStatus: getValue(row, occupancyTable.headers, 'ParkingMeterStatus') || null,
      occupancyDateChanged: getValue(row, occupancyTable.headers, 'OccupancyDateChanged') || null,
    })
  }

  const spaces = spaceTable.rows.flatMap((row) => {
    const parkingSpaceId = getValue(row, spaceTable.headers, 'ParkingSpaceId')
    const latitude = Number(getValue(row, spaceTable.headers, 'Latitude'))
    const longitude = Number(getValue(row, spaceTable.headers, 'Longitude'))
    if (!parkingSpaceId || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return []
    }

    const occupancy = occupancyBySpaceId.get(parkingSpaceId)
    return [
      {
        parkingSpaceId,
        latitude,
        longitude,
        district: getLocalizedValue(row, spaceTable.headers, 'District', locale),
        street: getLocalizedValue(row, spaceTable.headers, 'Street', locale),
        sectionOfStreet: getLocalizedValue(row, spaceTable.headers, 'SectionOfStreet', locale),
        occupancyStatus: occupancy?.occupancyStatus ?? null,
        parkingMeterStatus: occupancy?.parkingMeterStatus ?? null,
        occupancyDateChanged: occupancy?.occupancyDateChanged ?? null,
      },
    ]
  })

  return {
    spaces,
    lastModified: occupancyInfo.lastModified,
  }
}
