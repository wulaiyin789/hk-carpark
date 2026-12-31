export type MeteredParkingSpace = {
  parkingSpaceId: string
  latitude: number
  longitude: number
  district: string
  street: string
  sectionOfStreet: string
  occupancyStatus: string | null
  parkingMeterStatus: string | null
  occupancyDateChanged: string | null
}

export type MeteredParkingData = {
  spaces: MeteredParkingSpace[]
  lastModified: string | null
}
