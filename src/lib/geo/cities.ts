/**
 * Demo geocode table for the device simulator.
 * In production this would be a proper geocoding service (Google/Mapbox/OSM);
 * the simulator only needs the seeded lanes, so a static table keeps the
 * demo deterministic without an external dependency.
 */

export interface CityCoord {
  city: string
  state: string
  lat: number
  lng: number
}

export const CITY_COORDS: CityCoord[] = [
  { city: 'Tracy', state: 'CA', lat: 37.7397, lng: -121.4252 },
  { city: 'Las Vegas', state: 'NV', lat: 36.0840, lng: -115.2211 },
  { city: 'Stockton', state: 'CA', lat: 37.9577, lng: -121.2908 },
  { city: 'Salt Lake City', state: 'UT', lat: 40.7608, lng: -111.8910 },
  { city: 'Sacramento', state: 'CA', lat: 38.5816, lng: -121.4944 },
  { city: 'Boise', state: 'ID', lat: 43.6150, lng: -116.2023 },
  { city: 'Fresno', state: 'CA', lat: 36.7378, lng: -119.7871 },
  { city: 'Reno', state: 'NV', lat: 39.5296, lng: -119.8138 },
  { city: 'Oakland', state: 'CA', lat: 37.8044, lng: -122.2711 },
  { city: 'Phoenix', state: 'AZ', lat: 33.4484, lng: -112.0740 },
  { city: 'Modesto', state: 'CA', lat: 37.6391, lng: -120.9969 },
  { city: 'Los Angeles', state: 'CA', lat: 33.9480, lng: -118.2720 },
  { city: 'Long Beach', state: 'CA', lat: 33.7701, lng: -118.1937 },
  { city: 'Omaha', state: 'NE', lat: 41.2565, lng: -95.9345 },
]

export function lookupCity(city?: string, state?: string): CityCoord | null {
  if (!city || !state) return null
  const target = city.trim().toLowerCase()
  const found = CITY_COORDS.find((c) => c.city.toLowerCase() === target && c.state.toLowerCase() === state.trim().toLowerCase())
  return found ?? null
}
