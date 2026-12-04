// Generates public/landdots.json — the dotted-land dataset for the LaneBook globe.
// Method (per spec): sample an even staggered grid on the sphere (lat -58..80 every
// 1.7deg), keep points inside land polygons (even-odd ray test with bbox precheck),
// emit flat int array of lon*10 / lat*10 pairs.
import { writeFileSync } from 'node:fs'

const SRC = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-50m.json'

const topo = await (await fetch(SRC)).json()

// --- decode topojson arcs ---
const { scale, translate } = topo.transform
function decodeArc(arc) {
  let x = 0
  let y = 0
  const out = new Array(arc.length)
  for (let i = 0; i < arc.length; i++) {
    x += arc[i][0]
    y += arc[i][1]
    out[i] = [x * scale[0] + translate[0], y * scale[1] + translate[1]]
  }
  return out
}
const arcs = topo.arcs.map(decodeArc)

function ringPoints(ring) {
  const pts = []
  for (const idx of ring) {
    let a = idx >= 0 ? arcs[idx] : arcs[~idx].slice().reverse()
    // adjacent arcs share endpoints; drop duplicate seam point except keep ring closed
    for (let i = 0; i < a.length; i++) {
      if (pts.length && idx >= 0 && i === 0) continue
      pts.push(a[i])
    }
  }
  return pts
}

// --- collect polygons: array of rings (first = exterior, rest = holes) with bbox ---
const polygons = []
const land = topo.objects.land
for (const geom of land.geometries) {
  const polys =
    geom.type === 'Polygon' ? [geom.arcs] : geom.type === 'MultiPolygon' ? geom.arcs : []
  for (const rings of polys) {
    const ringsPts = rings.map(ringPoints)
    let minX = 180
    let maxX = -180
    let minY = 90
    let maxY = -90
    for (const r of ringsPts) {
      for (const [x, y] of r) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    polygons.push({ rings: ringsPts, minX, maxX, minY, maxY })
  }
}

// --- even-odd ray test ---
function insideRing(pt, ring) {
  const [x, y] = pt
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function onLand(lon, lat) {
  for (const p of polygons) {
    if (lon < p.minX || lon > p.maxX || lat < p.minY || lat > p.maxY) continue
    let inside = false
    for (const ring of p.rings) {
      if (insideRing([lon, lat], ring)) inside = !inside
    }
    if (inside) return true
  }
  return false
}

// --- staggered grid sampling ---
const dots = []
const STEP = 1.7
let row = 0
for (let lat = -58; lat <= 80; lat += STEP, row++) {
  const n = Math.round((360 * Math.cos((lat * Math.PI) / 180)) / STEP)
  if (n <= 0) continue
  const lonStep = 360 / n
  const offset = (row % 2) * (lonStep / 2)
  for (let i = 0; i < n; i++) {
    let lon = -180 + offset + i * lonStep
    if (lon > 180) lon -= 360
    if (onLand(lon, lat)) {
      dots.push(Math.round(lon * 10), Math.round(lat * 10))
    }
  }
}

const out = JSON.stringify(dots)
writeFileSync('public/landdots.json', out)
console.log('polygons:', polygons.length, 'dots:', dots.length / 2, 'bytes:', out.length)
