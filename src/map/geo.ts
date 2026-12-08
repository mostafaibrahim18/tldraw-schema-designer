export interface Place {
  lat: number
  lng: number
}

const EARTH_RADIUS_KM = 6371
const toRadians = (degrees: number) => (degrees * Math.PI) / 180
const toDegrees = (radians: number) => (radians * 180) / Math.PI

function getAngle(a: Place, b: Place) {
  const [latA, latB] = [toRadians(a.lat), toRadians(b.lat)]
  const h =
    Math.sin((latB - latA) / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(toRadians(b.lng - a.lng) / 2) ** 2
  return 2 * Math.asin(Math.sqrt(h))
}

export function getDistanceKm(a: Place, b: Place) {
  return getAngle(a, b) * EARTH_RADIUS_KM
}

/** The shortest way between two places on a globe, which is a curve on a flat map. */
export function getGreatCircle(a: Place, b: Place, steps = 48): Place[] {
  const angle = getAngle(a, b)
  if (angle === 0) return [a, b]
  const toVector = ({ lat, lng }: Place) => {
    const [phi, theta] = [toRadians(lat), toRadians(lng)]
    return [Math.cos(phi) * Math.cos(theta), Math.cos(phi) * Math.sin(theta), Math.sin(phi)]
  }
  const [start, end] = [toVector(a), toVector(b)]

  let previous = a.lng
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const [weightA, weightB] = [Math.sin((1 - t) * angle), Math.sin(t * angle)]
    const [x, y, z] = start.map((value, axis) => value * weightA + end[axis] * weightB)
    // Keep going past 180 degrees, so a route over the Pacific stays in one piece.
    let lng = toDegrees(Math.atan2(y, x))
    while (lng - previous > 180) lng -= 360
    while (lng - previous < -180) lng += 360
    previous = lng
    return { lat: toDegrees(Math.atan2(z, Math.hypot(x, y))), lng }
  })
}
