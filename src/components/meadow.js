import * as THREE from 'three'
import { MEMORIES } from '../data/card'
import { terrainAt } from './scene3d'
import { buildTree } from './objects3d'

// A meadow over both pages: a green ground with grass, ponds of different shapes whose fish leap out
// of the water, flower patches, orchids and butterflies, all placed at random but spread across the card.
// Everything is built in code and lies on the paper, under the mountains and the title.
// Coordinates follow the page layout: page px 0..297 across, py 0..420 down.

const PAPER_Y = 0.0008 // the meadow lies flat on the paper, just above it, so the objects stand in it
const GROUND_Y = PAPER_Y
const GOLD = '#e0b050' // opaque, so the rule reads as gold over the green
const GRASS_COLORS = ['#4f8a3e', '#66a24f', '#7fb35c', '#3f7236', '#9cc26e', '#5c9446', '#b7cf7b', '#6f9d3c']
// the lawn's blades: brighter than the ground colours, so the turf reads as green rather than black
const LAWN_COLORS = ['#5c9a48', '#6fae55', '#7fbf62', '#4f8a3e', '#8cc66e', '#6aa34c']

// a seeded random, so the meadow looks the same each time
function rng(seed) {
  let s = seed
  return () => {
    s |= 0
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// page px/py to world x/z (the same on both pages, so the path can cross the spine)
const wx = (page, px) => (page === 'left' ? (px - 297) / 200 : px / 200)
const wz = (py) => (py - 210) / 200

// ---------- the card's edge ----------
// The gold rule sits 14 px in from the outer edge with rounded outer corners (see velvetTexture).
// The ground reaches just past the rule, and grass and flowers stay inside it.
const RULE_INSET = 14
const RULE_R = 20
const GROUND_INSET = 12
const GROUND_R = 16
const GRASS_INSET = 16

// the outline of one page, as points in page px, from the top of the spine round the outer edge
function cardOutline(page, inset, r) {
  const left = page === 'left'
  const x0 = inset
  const x1 = 297 - inset
  const y0 = inset
  const y1 = 420 - inset
  const outer = left ? x0 : x1
  const d = left ? 1 : -1
  const pts = [[left ? 297 : 0, y0]]
  const arc = (cx, cy, a0, a1) => {
    for (let k = 0; k <= 8; k++) {
      const a = a0 + ((a1 - a0) * k) / 8
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
    }
  }
  arc(outer + d * r, y0 + r, -Math.PI / 2, left ? -Math.PI : 0)
  arc(outer + d * r, y1 - r, left ? Math.PI : 0, Math.PI / 2)
  pts.push([left ? 297 : 0, y1])
  return pts
}

// is a point inside the card (with the given inset and corner radius)?
function insideCard(page, px, py, inset = GRASS_INSET, r = 20) {
  const left = page === 'left'
  const x0 = inset
  const x1 = 297 - inset
  const y0 = inset
  const y1 = 420 - inset
  const inX = left ? px >= x0 && px <= 297 : px >= 0 && px <= x1
  if (!inX || py < y0 || py > y1) return false
  const outer = left ? x0 : x1
  const cy = py < y0 + r ? y0 + r : py > y1 - r ? y1 - r : null
  if (cy !== null && Math.abs(px - outer) < r) {
    const cx = left ? x0 + r : x1 - r
    if (Math.hypot(px - cx, py - cy) > r) return false
  }
  return true
}

// ---------- what the grass and flowers must stay off ----------
const KEEP_OUT = []
// radii in page pixels
const OBJECT_SPOTS = [
  // the five main assets get a wide clear halo, so they stand out
  ['left', 74, 352, 42], // puppy
  ['left', 150, 150, 56], // college
  ['left', 218, 152, 32], // tree beside the college
  ['right', 170, 200, 36], // iPhone
  ['right', 206, 330, 54], // laptop
  ['right', 226, 116, 36], // heart
  ['left', 178, 344, 12], // orchids
  ['left', 204, 368, 12],
  ['left', 232, 340, 12],
]
for (const [page, px, py, r] of OBJECT_SPOTS) KEEP_OUT.push({ x: wx(page, px), z: wz(py), r: r / 200 })
// the clear strips under each heading, kept apart so the tree line can leave room for them
const LABEL_STRIPS = []
for (const m of MEMORIES) {
  // the headings are long and sit under each object, so keep a strip of clear paper along them
  // a heading is about 23 px tall; its clear strip is as long as its text, so it holds the whole heading
  const half = Math.max(0.12, m.label.length * 0.014)
  for (let x = -half; x <= half; x += 0.05) {
    const strip = { x: wx(m.page, m.labelAt[0]) + x, z: wz(m.labelAt[1]), r: 0.06 }
    KEEP_OUT.push(strip)
    LABEL_STRIPS.push(strip)
  }
}
// the dotted path between the memories, sampled along each stretch
const PATH_RADIUS = 0.035 // grass keeps a wider clear lane either side of the path
// the same smooth curve CardTable draws for the path, so the clear lane follows the dots exactly
const pathCurve = new THREE.CatmullRomCurve3(
  MEMORIES.map((m) => new THREE.Vector3(wx(m.page, m.at[0]), 0, wz(m.at[1]))),
  false,
  'centripetal',
)
for (const q of pathCurve.getSpacedPoints(200)) KEEP_OUT.push({ x: q.x, z: q.z, r: PATH_RADIUS })

// is a world point clear of everything in the list, with extra room around it?
function clearOfThings(x, z, extra = 0, list = KEEP_OUT) {
  for (const k of list) {
    const dx = x - k.x
    const dz = z - k.z
    const rr = k.r + extra
    if (dx * dx + dz * dz < rr * rr) return false
  }
  return true
}

// ---------- ponds ----------
const POND_COLORS = ['#5aa9c4', '#4f9fbf', '#63b4cc', '#3d8aa8', '#6ab8cf']
// goldfish: body colour, then fin colour; like real goldfish, they come in orange, red, yellow and white-and-orange
const FISH_PAIRS = [
  ['#ffa726', '#ffd166'], // orange
  ['#e8452c', '#ff8a65'], // red
  ['#fff3e0', '#ff7043'], // white with orange fins
  ['#ffd54f', '#fff59d'], // yellow
  ['#ff9100', '#ffc857'], // deep orange
  ['#ef6c3a', '#ffb74d'], // tangerine
]

// each pond: its page, centre in page px, mean radius in px, a shape seed, its water colour and fish
const FIXED_PONDS = [
  { page: 'left', px: 258, py: 300, R: 20, seed: 3, water: '#5aa9c4', fish: [['#e8452c', '#ff8a65'], ['#fff3e0', '#ff7043']] },
  { page: 'left', px: 40, py: 236, R: 16, seed: 8, water: '#4f9fbf', fish: [['#ffd54f', '#fff59d']] },
  { page: 'right', px: 52, py: 342, R: 25, seed: 14, water: '#63b4cc', fish: [['#ef6c3a', '#ffb74d'], ['#fff3e0', '#ff7043']] },
  { page: 'right', px: 258, py: 262, R: 17, seed: 21, water: '#3d8aa8', fish: [['#ffa726', '#ffd166']] },
]

// a few more ponds on each page, at random places that do not touch anything else
function randomPonds(page, rand, count, others) {
  const made = []
  for (let tries = 0; tries < 900 && made.length < count; tries++) {
    const px = 40 + rand() * 217
    const py = 110 + rand() * 280
    const R = 18 + rand() * 6 // not too small: at least as wide as the smallest fixed pond
    if (!insideCard(page, px, py, 30, 24)) continue
    // ponds only at the edges of the card, never in the middle of the meadow
    const fromOuter = page === 'left' ? px : 297 - px
    if (fromOuter > 80 && py > 130 && py < 350) continue
    const x = wx(page, px)
    const z = wz(py)
    if (!clearOfThings(x, z, (R / 200) * 1.35 + 0.01)) continue
    const all = others.concat(made)
    if (all.some((o) => o.page === page && Math.hypot(o.px - px, o.py - py) < o.R + R + 50)) continue
    const fishCount = 1 + Math.floor(rand() * 2)
    const fish = []
    for (let i = 0; i < fishCount; i++) fish.push(FISH_PAIRS[Math.floor(rand() * FISH_PAIRS.length)])
    made.push({
      page,
      px,
      py,
      R,
      seed: Math.floor(rand() * 100),
      water: POND_COLORS[Math.floor(rand() * POND_COLORS.length)],
      fish,
    })
  }
  return made
}

const PONDS = [
  ...FIXED_PONDS,
  ...randomPonds('left', rng(41), 1, FIXED_PONDS),
  ...randomPonds('right', rng(42), 1, FIXED_PONDS),
]

// how far a pond reaches at an angle: an irregular, organic outline
function pondReach(p, angle) {
  const a = p.seed
  const r = 1 + 0.16 * Math.sin(2 * angle + a) + 0.1 * Math.sin(3 * angle + a * 1.7) + 0.06 * Math.sin(5 * angle + a * 2.3)
  return (p.R * r) / 200
}

// the outline of a pond as points around its centre, in world units
function pondOutline(p, steps = 56) {
  const pts = []
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const r = pondReach(p, a)
    pts.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  return pts
}

function inAnyPond(page, x, z, margin) {
  for (const p of PONDS) {
    if (p.page !== page) continue
    const dx = x - wx(p.page, p.px)
    const dz = z - wz(p.py)
    if (Math.hypot(dx, dz) < pondReach(p, Math.atan2(dz, dx)) + margin) return true
  }
  return false
}

// ---------- the ground: a mottled green sheet with the gold rule drawn on it ----------
function groundTexture(page) {
  const S = 3 // canvas pixels per page px
  const cv = document.createElement('canvas')
  cv.width = 297 * S
  cv.height = 420 * S
  const g = cv.getContext('2d')
  g.fillStyle = '#4f8a3e'
  g.fillRect(0, 0, cv.width, cv.height)
  // mown stripes: alternate bands of a lighter green, as on a cut lawn
  g.fillStyle = 'rgba(160,205,120,0.18)'
  for (let x = 0; x < cv.width; x += 48 * S * 2) g.fillRect(x, 0, 48 * S, cv.height)
  const r = rng(page === 'left' ? 5 : 6)
  for (let i = 0; i < 1500; i++) {
    const x = r() * cv.width
    const y = r() * cv.height
    const rad = (6 + r() * 30) * S
    const col = GRASS_COLORS[Math.floor(r() * GRASS_COLORS.length)]
    const grd = g.createRadialGradient(x, y, 0, x, y, rad)
    grd.addColorStop(0, hexToRgba(col, 0.55))
    grd.addColorStop(1, hexToRgba(col, 0))
    g.fillStyle = grd
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  // larger patches of darker and lighter turf, so the ground is not one flat colour
  const dark = ['#3f7236', '#2d5228']
  const light = ['#6f9d3c', '#7fb35c']
  for (let i = 0; i < 260; i++) {
    const x = r() * cv.width
    const y = r() * cv.height
    const rad = (18 + r() * 55) * S
    const col = r() < 0.6 ? dark[Math.floor(r() * dark.length)] : light[Math.floor(r() * light.length)]
    const grd = g.createRadialGradient(x, y, 0, x, y, rad)
    grd.addColorStop(0, hexToRgba(col, 0.35))
    grd.addColorStop(1, hexToRgba(col, 0))
    g.fillStyle = grd
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  // the gold rule, drawn on top so it stays visible over the green
  g.globalCompositeOperation = 'source-over'
  g.strokeStyle = GOLD
  g.lineWidth = 3.4 * S
  g.beginPath()
  cardOutline(page, RULE_INSET, RULE_R).forEach(([px, py], i) => {
    if (i === 0) g.moveTo(px * S, py * S)
    else g.lineTo(px * S, py * S)
  })
  g.stroke()
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

// a flat sheet over the page, shaped like the card, that carries the green ground
function buildGround(page, track) {
  const shape = new THREE.Shape(cardOutline(page, GROUND_INSET, GROUND_R).map(([x, y]) => new THREE.Vector2(x, y)))
  // the shape is drawn in page px; map each vertex to the table and to its texture coordinate
  const geo = new THREE.ShapeGeometry(shape, 12)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  const normal = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i)
    const py = pos.getY(i)
    pos.setXYZ(i, wx(page, px), GROUND_Y, wz(py))
    uv.setXY(i, px / 297, 1 - py / 420)
    normal[i * 3 + 1] = 1
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  pos.needsUpdate = true
  uv.needsUpdate = true

  const tex = groundTexture(page)
  // alphaTest keeps the holes see-through; the ground itself is opaque
  // the ground is opaque and sits just above the paper, so it wins the depth test without z-fighting
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.95,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  track.push(geo, mat, tex)
  return mesh
}

// ---------- grass ----------
// one blade: a tapered strip, dark at the root and light at the tip, bent a little
function bladeGeometry() {
  const n = 4
  const pos = []
  const col = []
  const idx = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const hw = 0.5 * Math.pow(1 - t, 0.9)
    const z = 0.22 * t * t
    const shade = 0.75 + 0.25 * t // roots stay fairly light, so the turf does not read as black
    pos.push(-hw, t, z, hw, t, z)
    col.push(shade * 0.9, shade, shade * 0.9, shade * 0.9, shade, shade * 0.9)
  }
  for (let i = 0; i < n; i++) {
    const a = 2 * i
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// tufts laid on a fine grid across the page; each blade is one instance, tinted by its colour
function buildGrass(page, rand, track, spots) {
  const geo = bladeGeometry()
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 })
  const MAX = 110000
  const mesh = new THREE.InstancedMesh(geo, mat, MAX)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const col = new THREE.Color()
  const avoid = KEEP_OUT.concat(spots)

  const step = 4
  let placed = 0
  for (let gy = 0; gy <= 420; gy += step) {
    for (let gx = 0; gx <= 297; gx += step) {
      const cpx = gx + rand() * step
      const cpy = gy + rand() * step
      if (!insideCard(page, cpx, cpy)) continue
      if (!clearOfThings(wx(page, cpx), wz(cpy), 0, avoid) || inAnyPond(page, wx(page, cpx), wz(cpy), 0.012)) continue
      const blades = 5 + Math.floor(rand() * 5)
      for (let b = 0; b < blades && placed < MAX; b++) {
        const a = rand() * Math.PI * 2
        const d = Math.pow(rand(), 0.6) * 4.5
        const px = cpx + Math.cos(a) * d
        const py = cpy + Math.sin(a) * d
        if (!insideCard(page, px, py)) continue
        const x = wx(page, px)
        const z = wz(py)
        if (!clearOfThings(x, z, 0, avoid) || inAnyPond(page, x, z, 0.008)) continue
        // grass climbs the low foot of the mountains, so the two read as one landscape
        const rise = terrainAt(x, z)
        if (rise > 0.2) continue // the grass runs up the foot of the slope, so the flat green has blades over it
        // blades vary a lot in height, from short turf to tall tufts
        // a mown lawn: short, even blades
        const h = (0.014 + (1 - d / 4.6) * 0.012 + rand() * 0.01) * (0.8 + rand() * 0.4)
        p.set(x, Math.max(GROUND_Y, PAPER_Y + rise), z)
        q.setFromAxisAngle(up, rand() * Math.PI * 2)
        s.set(0.008 + rand() * 0.004, h, 0.035)
        m.compose(p, q, s)
        mesh.setMatrixAt(placed, m)
        col.set(LAWN_COLORS[Math.floor(rand() * LAWN_COLORS.length)])
        mesh.setColorAt(placed, col)
        placed++
      }
    }
  }
  mesh.count = placed
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  track.push(geo, mat)
  return mesh
}

// ---------- ponds and fish ----------
function buildPond(p, track) {
  const group = new THREE.Group()
  const cx = wx(p.page, p.px)
  const cz = wz(p.py)
  const R = p.R / 200
  const outline = pondOutline(p)
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, -y)))

  // the water, with a stony rim just beneath it, the same outline a little wider
  const waterGeo = new THREE.ShapeGeometry(shape, 1)
  const waterMat = new THREE.MeshStandardMaterial({ color: p.water, roughness: 0.12, metalness: 0.15 })
  const water = new THREE.Mesh(waterGeo, waterMat)
  water.rotation.x = -Math.PI / 2
  water.position.set(cx, PAPER_Y + 0.008, cz)
  water.receiveShadow = true
  group.add(water)

  const rimGeo = new THREE.ShapeGeometry(shape, 1)
  const rimMat = new THREE.MeshStandardMaterial({ color: '#8c8170', roughness: 0.9 })
  const rim = new THREE.Mesh(rimGeo, rimMat)
  rim.rotation.x = -Math.PI / 2
  rim.scale.set(1.09, 1.09, 1)
  rim.position.set(cx, PAPER_Y + 0.005, cz)
  group.add(rim)

  // lily pads on the water
  const padGeo = new THREE.CircleGeometry(1, 20)
  const padMat = new THREE.MeshStandardMaterial({ color: '#6e9f55', roughness: 0.8, side: THREE.DoubleSide })
  for (const [dx, dz, r] of [[-0.35, -0.2, 0.22], [0.3, 0.25, 0.16]]) {
    const pad = new THREE.Mesh(padGeo, padMat)
    pad.rotation.x = -Math.PI / 2
    pad.scale.set(r * R, r * R, 1)
    pad.position.set(cx + dx * R, PAPER_Y + 0.011, cz + dz * R)
    group.add(pad)
  }

  // a ripple ring where a fish breaks the surface, kept inside the pond
  const rippleGeo = new THREE.RingGeometry(0.9, 1, 48)
  const rippleMat = new THREE.MeshBasicMaterial({ color: '#e6f6fb', transparent: true, opacity: 0, depthWrite: false })
  const ripple = new THREE.Mesh(rippleGeo, rippleMat)
  ripple.rotation.x = -Math.PI / 2
  ripple.position.set(cx, PAPER_Y + 0.012, cz)
  group.add(ripple)

  track.push(waterGeo, waterMat, rimGeo, rimMat, padGeo, padMat, rippleGeo, rippleMat)

  // a small stone fountain pillar in the middle of the larger ponds
  if (p.R >= 16) {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#d6cfc0', roughness: 0.7 })
    const pillarGeo = new THREE.CylinderGeometry(0.003, 0.004, 0.02, 10)
    const pillar = new THREE.Mesh(pillarGeo, stoneMat)
    pillar.position.set(cx, PAPER_Y + 0.01, cz)
    pillar.castShadow = true
    group.add(pillar)
    track.push(stoneMat, pillarGeo)
  }

  // the fish: each leaps out of the pond on its own timing, in its own colours
  // a goldfish: a round, deep body, a wide double-lobed fan tail and a tall back fin
  const bodyGeo = new THREE.SphereGeometry(1, 16, 12)
  const tailShape = new THREE.Shape()
  tailShape.moveTo(0, 0.005)
  tailShape.quadraticCurveTo(-0.03, 0.03, -0.065, 0.03)
  tailShape.quadraticCurveTo(-0.05, 0.008, -0.05, 0)
  tailShape.quadraticCurveTo(-0.05, -0.008, -0.065, -0.03)
  tailShape.quadraticCurveTo(-0.03, -0.03, 0, -0.005)
  tailShape.closePath()
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.004, bevelEnabled: false })
  tailGeo.translate(0, 0, -0.002)
  const finShape = new THREE.Shape()
  // the long back fin of a common goldfish, running most of the length of the back
  finShape.moveTo(-0.05, 0)
  finShape.quadraticCurveTo(-0.02, 0.03, 0.03, 0.006)
  finShape.lineTo(0.03, 0)
  finShape.closePath()
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.004, bevelEnabled: false })
  finGeo.translate(0, 0, -0.002)
  const eyeGeo = new THREE.SphereGeometry(0.006, 8, 6)
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.3 })
  track.push(bodyGeo, tailGeo, finGeo, eyeGeo, eyeMat)
  const fishes = p.fish.map(([bodyColor, finColor], i) => {
    const fish = new THREE.Group()
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.4 })
    const finMat = new THREE.MeshStandardMaterial({ color: finColor, roughness: 0.5 })
    const body = new THREE.Mesh(bodyGeo, bodyMat)
    body.scale.set(0.064, 0.036, 0.03) // a slimmer, oval body, like a common goldfish
    const tail = new THREE.Mesh(tailGeo, finMat)
    tail.position.set(0, 0, 0)
    const fin = new THREE.Mesh(finGeo, finMat)
    fin.position.set(0, 0.024, 0)
    fish.add(body, tail, fin)
    // two small dark eyes at the front, so the fish reads as a goldfish
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat)
      eye.position.set(0.042, 0.007, side * 0.015)
      fish.add(eye)
    }
    body.castShadow = true
    tail.castShadow = true
    group.add(fish)
    track.push(bodyMat, finMat)
    return { fish, offset: i * 2.3 + p.seed * 0.37, spot: (i * 0.9 + p.seed) % (Math.PI * 2) }
  })

  const LEAP = 0.26 // share of each cycle a fish spends in the air
  const PERIOD = 4.6 // seconds between leaps
  const update = (t) => {
    let splash = null
    for (const f of fishes) {
      const phase = ((t + f.offset) % PERIOD) / PERIOD
      if (phase < LEAP) {
        const u = phase / LEAP
        const sx = cx + Math.cos(f.spot) * R * 0.35
        const sz = cz + Math.sin(f.spot) * R * 0.35
        const h = 0.2 * 4 * u * (1 - u)
        f.fish.visible = true
        f.fish.position.set(sx - 0.05 + 0.1 * u, PAPER_Y + 0.012 + h, sz)
        f.fish.rotation.set(0, 0, (1 - 2 * u) * 0.9)
        splash = { x: sx, z: sz, since: 0 }
      } else {
        f.fish.position.set(cx, PAPER_Y - 0.04, cz) // back under the surface, out of sight
        const since = (phase - LEAP) * PERIOD
        if (since < 1.1 && !splash) splash = { x: cx, z: cz, since }
      }
    }
    // the ripple follows the most recent splash and stays within the pond
    if (splash) {
      const k = Math.min(1, splash.since / 1.1)
      ripple.position.set(splash.x, PAPER_Y + 0.012, splash.z)
      ripple.scale.set(R * 0.8 * (0.2 + 0.8 * k), R * 0.8 * (0.2 + 0.8 * k), 1)
      rippleMat.opacity = 0.75 * (1 - k)
    } else {
      rippleMat.opacity = 0
    }
  }
  return { group, update }
}

// ---------- random placement, spaced apart and kept off the things ----------
// positions across the card (below the mountains, inside the rule) with at least `spacing` px between
function placeRandom(page, rand, count, spacing, ok) {
  const out = []
  for (let tries = 0; tries < count * 300 && out.length < count; tries++) {
    const px = 22 + rand() * 253
    const py = 100 + rand() * 300
    if (!insideCard(page, px, py, 22)) continue
    if (out.some(([qx, qy]) => Math.hypot(qx - px, qy - py) < spacing)) continue
    if (!ok(wx(page, px), wz(py))) continue
    out.push([px, py])
  }
  return out
}

// ---------- flowers ----------
// the flowers' colours: each clump and each bed bloom picks one of these
const FLOWER_COLORS = ['#e65c8f', '#ff8a65', '#b58be0', '#ff5d73', '#7fb4ff', '#ffffff', '#ff6fa3']
const FLOWER_RADIUS = 0.012 // the scattered flowers
const BED_BLOOM_RADIUS = 0.0058 // the blooms inside the flower beds, a tiny bit bigger than before

// a patch of 3 to 5 stems, each with a five-petal flower, and two leaves at the root; all cast shadows
function buildFlowerPatch(page, px, py, rand, track) {
  // stemless blooms: each flower head sits flat on the grass, in a small clump with a few leaves
  // the petals and centres are instanced, so a clump is a few draw calls, not thirty
  const group = new THREE.Group()
  const petalMat = new THREE.MeshStandardMaterial({ color: FLOWER_COLORS[Math.floor(rand() * FLOWER_COLORS.length)], roughness: 0.5 })
  const centreMat = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.5 })
  const leafMat = new THREE.MeshStandardMaterial({ color: '#5f9a48', roughness: 0.7, side: THREE.DoubleSide })
  const petalGeo = new THREE.SphereGeometry(1, 8, 6)
  const centreGeo = new THREE.SphereGeometry(1, 6, 5)
  const leafGeo = new THREE.SphereGeometry(1, 8, 6)
  track.push(petalMat, centreMat, leafMat, petalGeo, centreGeo, leafGeo)

  const blooms = 5
  const pr = FLOWER_RADIUS
  const petals = new THREE.InstancedMesh(petalGeo, petalMat, blooms * 5)
  const centres = new THREE.InstancedMesh(centreGeo, centreMat, blooms)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const lift = GROUND_Y + pr * 0.4
  for (let b = 0; b < blooms; b++) {
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * 0.022
    const ox = Math.cos(a) * d
    const oz = Math.sin(a) * d
    for (let k = 0; k < 5; k++) {
      const pa = (k / 5) * Math.PI * 2
      m.compose(
        new THREE.Vector3(ox + Math.cos(pa) * pr, lift, oz + Math.sin(pa) * pr),
        q,
        new THREE.Vector3(pr, pr * 0.3, pr),
      )
      petals.setMatrixAt(b * 5 + k, m)
    }
    const cs = pr * 0.45
    m.compose(new THREE.Vector3(ox, lift + pr * 0.15, oz), q, new THREE.Vector3(cs, cs, cs))
    centres.setMatrixAt(b, m)
  }
  for (const mesh of [petals, centres]) {
    mesh.instanceMatrix.needsUpdate = true
    mesh.castShadow = true
    group.add(mesh)
  }
  for (let l = 0; l < 3; l++) {
    const leaf = new THREE.Mesh(leafGeo, leafMat)
    const a = rand() * Math.PI * 2
    leaf.scale.set(0.007, 0.0015, 0.004)
    leaf.position.set(Math.cos(a) * 0.012, GROUND_Y + 0.002, Math.sin(a) * 0.012)
    leaf.rotation.y = -a
    leaf.castShadow = true
    group.add(leaf)
  }

  group.position.set(wx(page, px), 0, wz(py))
  return group
}

// ---------- orchids ----------
const ORCHID_COLORS = ['#d6478f', '#f57c6c', '#b58be0', '#ff9ecb']

function buildOrchid(page, px, py, color, track) {
  // a small clump of flat, face-up orchid blooms: five petals and a yellow centre each, no stems
  const group = new THREE.Group()
  const petalMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5 })
  const lipMat = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.5 })
  const petalGeo = new THREE.SphereGeometry(1, 10, 6)
  const lipGeo = new THREE.SphereGeometry(1, 8, 6)
  track.push(petalMat, lipMat, petalGeo, lipGeo)

  ;[[-0.012, 0.008], [0.012, 0.006], [0, -0.01]].forEach(([ox, oz]) => {
    const r = 0.0105
    for (let k = 0; k < 5; k++) {
      const petal = new THREE.Mesh(petalGeo, petalMat)
      petal.scale.set(r, r * 0.3, r)
      const a = (k / 5) * Math.PI * 2
      petal.position.set(ox + Math.cos(a) * r, GROUND_Y + r * 0.3, oz + Math.sin(a) * r)
      petal.castShadow = true
      group.add(petal)
    }
    const lip = new THREE.Mesh(lipGeo, lipMat)
    lip.scale.setScalar(r * 0.45)
    lip.position.set(ox, GROUND_Y + r * 0.45, oz)
    group.add(lip)
  })

  group.position.set(wx(page, px), 0, wz(py))
  return group
}

// ---------- butterflies ----------
const BUTTERFLY_COLORS = [
  ['#ff7aa8', '#ffd1e0'],
  ['#6fb7ff', '#c9e6ff'],
  ['#ffb347', '#ffe3b0'],
  ['#b58be0', '#eadcff'],
  ['#ff5d73', '#ffd0d6'],
]

function buildButterfly(color, spot, track) {
  const group = new THREE.Group()
  const wingMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide })
  const spotMat = new THREE.MeshStandardMaterial({ color: spot, roughness: 0.5, side: THREE.DoubleSide })
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#3b2a3a', roughness: 0.7 })
  const wingGeo = new THREE.CircleGeometry(1, 14)
  const spotGeo = new THREE.CircleGeometry(1, 10)
  const bodyGeo = new THREE.CylinderGeometry(0.0016, 0.0016, 0.026, 6)
  track.push(wingMat, spotMat, bodyMat, wingGeo, spotGeo, bodyGeo)

  const body = new THREE.Mesh(bodyGeo, bodyMat)
  body.rotation.x = Math.PI / 2
  body.castShadow = true
  group.add(body)

  const wings = []
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group()
    const wing = new THREE.Mesh(wingGeo, wingMat)
    wing.scale.set(0.02, 0.016, 1)
    wing.position.set(side * 0.018, 0, 0)
    wing.rotation.x = -Math.PI / 2
    wing.castShadow = true
    const sp = new THREE.Mesh(spotGeo, spotMat)
    sp.scale.set(0.007, 0.006, 1)
    sp.position.set(side * 0.018, 0.0015, 0)
    sp.rotation.x = -Math.PI / 2
    pivot.add(wing, sp)
    group.add(pivot)
    wings.push(pivot)
  }
  return { group, wings }
}

// butterflies wander in slow loops over the page, above the grass; their shadows fall on the grass
function buildButterflies(page, homes, rand, track) {
  const group = new THREE.Group()
  const flutterers = []
  homes.forEach(([px, py], i) => {
    const [c1, c2] = BUTTERFLY_COLORS[Math.floor(rand() * BUTTERFLY_COLORS.length)]
    const { group: b, wings } = buildButterfly(c1, c2, track)
    b.scale.setScalar(1.5)
    group.add(b)
    flutterers.push({ b, wings, cx: wx(page, px), cz: wz(py), phase: i * 2.1 + rand(), speed: 0.35 + rand() * 0.25 })
  })

  const update = (t) => {
    for (const f of flutterers) {
      const a = t * f.speed + f.phase
      // a small loop, so a butterfly stays inside the gold rule
      const x = f.cx + 0.06 * Math.sin(a)
      const z = f.cz + 0.04 * Math.sin(2 * a)
      f.b.position.set(x, 0.13 + 0.015 * Math.sin(a * 3.1), z)
      f.b.rotation.y = Math.atan2(0.06 * Math.cos(a), 0.08 * Math.cos(2 * a))
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(t * 16 + f.phase))
      for (const w of f.wings) w.scale.set(flap, 1, 1)
    }
  }
  return { group, update }
}

// ---------- the gold rule as a ribbon lying on the meadow, so it is never lost in the green ----------
function buildRule(page, track) {
  const pts = cardOutline(page, RULE_INSET, RULE_R)
  const half = 1.2 // page px either side of the line
  const y = GROUND_Y + 0.0015
  const pos = []
  pts.forEach(([px, py], i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const L = Math.hypot(dx, dy) || 1
    const nx = (-dy / L) * half
    const ny = (dx / L) * half
    pos.push(wx(page, px + nx), y, wz(py + ny), wx(page, px - nx), y, wz(py - ny))
  })
  const idx = []
  for (let i = 0; i < pts.length - 1; i++) {
    const a = 2 * i
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  const mat = new THREE.MeshBasicMaterial({ color: '#e9b44c', side: THREE.DoubleSide })
  track.push(geo, mat)
  return new THREE.Mesh(geo, mat)
}

// ---------- trees and shrubs ----------
const TREE_SCALE = 0.5 // the college tree's own scale, so every tree matches its height

// ---------- park furniture and flower beds ----------
// a round bed: a hedge ring with a crowd of tiny blooms inside, one instanced mesh so it stays light
function buildFlowerBed(page, px, py, rand, track) {
  const group = new THREE.Group()
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#2f6a35', roughness: 0.9 })
  const hedgeGeo = new THREE.IcosahedronGeometry(1, 1)
  track.push(hedgeMat, hedgeGeo)
  const R = 0.055
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const ball = new THREE.Mesh(hedgeGeo, hedgeMat)
    ball.scale.setScalar(0.012)
    ball.position.set(Math.cos(a) * R, GROUND_Y + 0.008, Math.sin(a) * R)
    ball.castShadow = true
    group.add(ball)
  }
  // flat five-petal flowers with a yellow centre, lying on the grass, as in the scattered flowers
  // drawn as two instanced meshes (all petals, all centres), so a bed is two draw calls, not a hundred
  const N = 26 // natural-looking flowers in each bed, enough to fill it
  const pr = BED_BLOOM_RADIUS
  const petalGeo = new THREE.SphereGeometry(1, 8, 6)
  const centreGeo = new THREE.SphereGeometry(1, 6, 5)
  const petalMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }) // tinted per petal
  const centreMat = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.5 })
  track.push(petalGeo, centreGeo, petalMat, centreMat)
  const petals = new THREE.InstancedMesh(petalGeo, petalMat, N * 5)
  const centres = new THREE.InstancedMesh(centreGeo, centreMat, N)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const c = new THREE.Color()
  const lift = GROUND_Y + pr * 0.4
  for (let i = 0; i < N; i++) {
    const colour = FLOWER_COLORS[Math.floor(rand() * FLOWER_COLORS.length)]
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * R * 0.85
    const ox = Math.cos(a) * d
    const oz = Math.sin(a) * d
    for (let k = 0; k < 5; k++) {
      const pa = (k / 5) * Math.PI * 2
      m.compose(
        new THREE.Vector3(ox + Math.cos(pa) * pr, lift, oz + Math.sin(pa) * pr),
        q,
        new THREE.Vector3(pr, pr * 0.3, pr),
      )
      petals.setMatrixAt(i * 5 + k, m)
      petals.setColorAt(i * 5 + k, c.set(colour))
    }
    const cs = pr * 0.45
    m.compose(new THREE.Vector3(ox, lift + pr * 0.15, oz), q, new THREE.Vector3(cs, cs, cs))
    centres.setMatrixAt(i, m)
  }
  for (const mesh of [petals, centres]) {
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.castShadow = true
    group.add(mesh)
  }
  group.position.set(wx(page, px), 0, wz(py))
  return group
}

// a wooden bench on iron legs, turned a little at random
function buildBench(page, px, py, rand, track) {
  const group = new THREE.Group()
  const woodMat = new THREE.MeshStandardMaterial({ color: '#8a5f3a', roughness: 0.8 })
  const ironMat = new THREE.MeshStandardMaterial({ color: '#3a3f44', roughness: 0.5, metalness: 0.4 })
  const seatGeo = new THREE.BoxGeometry(0.07, 0.008, 0.022)
  const backGeo = new THREE.BoxGeometry(0.07, 0.02, 0.006)
  const legGeo = new THREE.BoxGeometry(0.006, 0.02, 0.022)
  track.push(woodMat, ironMat, seatGeo, backGeo, legGeo)
  const seat = new THREE.Mesh(seatGeo, woodMat)
  seat.position.set(0, GROUND_Y + 0.02, 0)
  seat.castShadow = true
  const back = new THREE.Mesh(backGeo, woodMat)
  back.position.set(0, GROUND_Y + 0.036, -0.012)
  back.rotation.x = -0.25
  back.castShadow = true
  group.add(seat, back)
  for (const sx of [-0.03, 0.03]) {
    const leg = new THREE.Mesh(legGeo, ironMat)
    leg.position.set(sx, GROUND_Y + 0.01, 0)
    leg.castShadow = true
    group.add(leg)
  }
  group.rotation.y = rand() * Math.PI
  group.position.set(wx(page, px), 0, wz(py))
  return group
}

// a lamp post with a warm glowing globe
function buildLamp(page, px, py, track) {
  const group = new THREE.Group()
  const poleMat = new THREE.MeshStandardMaterial({ color: '#2f3438', roughness: 0.5, metalness: 0.4 })
  const globeMat = new THREE.MeshStandardMaterial({ color: '#fff1c4', emissive: '#ffcf70', emissiveIntensity: 0.8 })
  const poleGeo = new THREE.CylinderGeometry(0.002, 0.002, 0.1, 6)
  const globeGeo = new THREE.SphereGeometry(0.008, 10, 8)
  track.push(poleMat, globeMat, poleGeo, globeGeo)
  const pole = new THREE.Mesh(poleGeo, poleMat)
  pole.position.set(0, GROUND_Y + 0.05, 0)
  pole.castShadow = true
  const globe = new THREE.Mesh(globeGeo, globeMat)
  globe.position.set(0, GROUND_Y + 0.105, 0)
  group.add(pole, globe)
  group.position.set(wx(page, px), 0, wz(py))
  return group
}

// ---------- the gravel walk ----------
// a ribbon of gravel along the same curve the memories are joined by, with loose pebbles on it
const GRAVEL_Y = 0.003
const GRAVEL_HALF = 0.018

function gravelTexture() {
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 64
  const g = cv.getContext('2d')
  g.fillStyle = '#8f7a58' // a darker bed between the stones
  g.fillRect(0, 0, cv.width, cv.height)
  const r = rng(31)
  // many small stones in warm, mixed tones, so it reads as loose stone rather than a painted road
  const tones = ['#b9a57f', '#d8c9a6', '#f1e7d2', '#8c7b62', '#a39378', '#6e6253']
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = tones[Math.floor(r() * tones.length)]
    g.beginPath()
    g.arc(r() * cv.width, r() * cv.height, 0.6 + r() * 2.4, 0, Math.PI * 2)
    g.fill()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  return tex
}

// the part of the walk that lies on one page, so it turns with that page and shows only when the spread is open
export function buildGravelPath(page) {
  const all = pathCurve.getSpacedPoints(600)
  const onPage = []
  all.forEach((p, i) => {
    if (page === 'left' ? p.x <= 0 : p.x >= 0) onPage.push(i)
  })
  const pts = all.slice(onPage[0], onPage[onPage.length - 1] + 1)
  const at = (i) => pts[Math.min(pts.length - 1, Math.max(0, i))]
  const pos = []
  const uv = []
  const idx = []
  let len = 0
  pts.forEach((p, i) => {
    if (i > 0) len += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z)
    const a = at(i - 1)
    const b = at(i + 1)
    const tx = b.x - a.x
    const tz = b.z - a.z
    const L = Math.hypot(tx, tz) || 1
    // the edge wanders in and out, so the walk is not a ruled strip
    const hw = GRAVEL_HALF * (0.7 + 0.6 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37)))
    const nx = (-tz / L) * hw
    const nz = (tx / L) * hw
    pos.push(p.x + nx, GRAVEL_Y, p.z + nz, p.x - nx, GRAVEL_Y, p.z - nz)
    uv.push(len / 0.07, 0, len / 0.07, 1)
  })
  for (let i = 0; i < pts.length - 1; i++) {
    const a = 2 * i
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  geo.setIndex(idx)
  const tex = gravelTexture()
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.95,
    emissive: '#8f7d5e', // a little self-light, so the gravel keeps its warm colour in the shade
    emissiveIntensity: 0.7,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const path = new THREE.Mesh(geo, mat)
  path.receiveShadow = true

  // loose pebbles scattered across the walk
  const pebbleGeo = new THREE.IcosahedronGeometry(1, 0)
  const pebbleMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 })
  const N = 1800
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, N)
  const r = rng(77)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const c = new THREE.Color()
  // stones in clearly different tones, so each one reads against its neighbours
  const tones = ['#8f7a58', '#d9c9a4', '#6f6558', '#efe6d2', '#b09c78', '#5f5950']
  for (let i = 0; i < N; i++) {
    const k = Math.floor(r() * pts.length)
    const p = pts[k]
    const a = at(k - 1)
    const b = at(k + 1)
    const tx = b.x - a.x
    const tz = b.z - a.z
    const L = Math.hypot(tx, tz) || 1
    // stones lie across the walk and spill a little past its edges
    const off = (r() - 0.5) * GRAVEL_HALF * 2.4
    const x = p.x + (-tz / L) * off
    const z = p.z + (tx / L) * off
    const s = 0.0045 + r() * 0.0035
    m.compose(new THREE.Vector3(x, GRAVEL_Y + s * 0.4, z), q, new THREE.Vector3(s, s * 0.6, s))
    pebbles.setMatrixAt(i, m)
    pebbles.setColorAt(i, c.set(tones[Math.floor(r() * tones.length)]))
  }
  pebbles.instanceMatrix.needsUpdate = true
  if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true

  const group = new THREE.Group()
  group.add(path, pebbles)
  const dispose = () => {
    geo.dispose()
    mat.dispose()
    tex.dispose()
    pebbleGeo.dispose()
    pebbleMat.dispose()
    pebbles.dispose()
  }
  return { group, dispose }
}

// ---------- treeline: a continuous line of the college tree along the foot of the mountain ----------
// the only trees and bushes on the baseline are the college tree, set close so there are no gaps
function buildTreeline(page, rand, track, parts) {
  const group = new THREE.Group()
  // the college tree's materials, shared by the whole line
  const treeMats = {
    bark: new THREE.MeshStandardMaterial({ color: 0x7a5036, roughness: 0.9 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x8fbf7a, roughness: 0.7 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x5f9a5c, roughness: 0.8 }),
  }
  track.push(treeMats.bark, treeMats.leaf, treeMats.leafDark)
  // walk along the page at a fixed step; at each step, find where the mountain rises to a small height,
  // which is the foot of the slope, and stand a tree there
  const startPx = 0
  const endPx = 297
  for (let px = startPx; px <= endPx; px += 15 + rand() * 9) {
    const x = wx(page, px)
    let py = null
    for (let q = 96; q >= 26; q -= 1) {
      if (terrainAt(x, wz(q)) >= 0.05) {
        py = q
        break
      }
    }
    if (py === null) continue
    // a little randomness, so the line feels grown rather than planted: where it sits, how far it is set in, and its size
    const z = wz(py) + (rand() - 0.5) * 0.05
    const y = Math.max(GROUND_Y, PAPER_Y + terrainAt(x, z))
    // a tree never covers a heading: where one would, the line bends back up the slope, so the text stays on the grass
    let tz = z
    let ty = y
    if (!clearOfThings(x, z, 0.06, LABEL_STRIPS)) {
      tz = wz(py - 20)
      if (!clearOfThings(x, tz, 0.06, LABEL_STRIPS)) continue
      ty = Math.max(GROUND_Y, PAPER_Y + terrainAt(x, tz))
    }
    // where the heart stands, the tree moves up the slope behind it, so the line stays unbroken
    const nearHeart = (zz) => page === 'right' && Math.hypot(x - wx('right', 226), zz - wz(116)) < 0.24
    if (nearHeart(tz)) {
      const up = [-20, -32, -44].map((d) => wz(py + d)).find((zz) => !nearHeart(zz) && clearOfThings(x, zz, 0.06, LABEL_STRIPS))
      if (up === undefined) continue
      tz = up
      ty = Math.max(GROUND_Y, PAPER_Y + terrainAt(x, tz))
    }
    const tree = buildTree(treeMats)
    tree.group.position.set(x, ty, tz)
    tree.group.rotation.y = rand() * Math.PI * 2
    tree.group.scale.setScalar(TREE_SCALE * (0.85 + rand() * 0.3))
    group.add(tree.group)
    parts.push(tree.update)
  }
  return group
}

// ---------- scree: loose grey stones on the lower slope of the mountains, thinning out up the slope and across the grass ----------
function buildScree(page, rand, track) {
  const N = 500
  const geo = new THREE.IcosahedronGeometry(1, 0)
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })
  track.push(geo, mat)
  const mesh = new THREE.InstancedMesh(geo, mat, N)
  const tones = ['#8b8074', '#6f6a64', '#a39c92', '#7d766d']
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const c = new THREE.Color()
  const up = new THREE.Vector3(0, 1, 0)
  let placed = 0
  for (let tries = 0; tries < N * 6 && placed < N; tries++) {
    const px = 22 + rand() * 253
    const py = 26 + rand() * 80 // the band of page where the mountains rise from the meadow
    const x = wx(page, px)
    const z = wz(py)
    const rise = terrainAt(x, z)
    if (rise < 0.005 || rise > 0.32) continue
    // most stones near the foot of the slope, fewer further up, so the scree fades out
    if (rand() > 1 - rise / 0.32) continue
    const r = 0.0035 + rand() * 0.0045
    const sc = new THREE.Vector3(r, r * (0.5 + rand() * 0.3), r * (0.8 + rand() * 0.3))
    q.setFromAxisAngle(up, rand() * Math.PI * 2)
    m.compose(new THREE.Vector3(x, PAPER_Y + rise + r * 0.2, z), q, sc)
    mesh.setMatrixAt(placed, m)
    mesh.setColorAt(placed, c.set(tones[Math.floor(rand() * tones.length)]))
    placed++
  }
  mesh.count = placed
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

// ---------- the meadow for one page ----------
export function buildMeadow(page) {
  const track = []
  const rand = rng(page === 'left' ? 17 : 91)
  const group = new THREE.Group()
  const parts = []

  // the park: trees, flower beds, shrubs, benches, a lamp and scattered flowers, each placed clear of the ones before
  const taken = []
  const notNearThings = (x, z) =>
    clearOfThings(x, z, 0.03) &&
    !inAnyPond(page, x, z, 0.02) &&
    taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + 0.03)
  // trees need a wider clear space, since their crowns spread beyond the trunk
  // no park tree stands in the heart's clearing, so the heart stays open
  const heartClearing = [{ x: wx('right', 226), z: wz(116), r: 0.22 }]
  // no park tree at the back of the right page, where the treeline already runs
  const treeSpots = placeRandom(page, rand, 3, 70, (x, z) => clearOfThings(x, z, 0.16) && clearOfThings(x, z, 0, heartClearing) && !(page === 'right' && z < -0.15) && !inAnyPond(page, x, z, 0.12) && notNearThings(x, z))
  for (const [px, py] of treeSpots) taken.push({ x: wx(page, px), z: wz(py), r: 0.06 })
  // beds and benches are wider than a point: every point around their footprint must stay off the water
  const footprintClear = (radius) => (x, z) => notNearThings(x, z) &&
    Array.from({ length: 8 }, (_, k) => k * Math.PI / 4).every((a) =>
      !inAnyPond(page, x + Math.cos(a) * radius, z + Math.sin(a) * radius, 0.02))
  const bedClear = footprintClear(0.08)
  const benchClear = footprintClear(0.06)
  const bedSpots = placeRandom(page, rand, 2, 70, bedClear)
  for (const [px, py] of bedSpots) taken.push({ x: wx(page, px), z: wz(py), r: 0.1 })
  const benchSpots = placeRandom(page, rand, 2, 60, benchClear)
  // the removed bench on the left page reserves no ground, so no bare patch shows where it was
  benchSpots.forEach(([px, py], i) => {
    if (page === 'left' && i === 0) return
    taken.push({ x: wx(page, px), z: wz(py), r: 0.1 })
  })
  const lampSpots = placeRandom(page, rand, 1, 60, notNearThings)
  for (const [px, py] of lampSpots) taken.push({ x: wx(page, px), z: wz(py), r: 0.04 })
  const flowerSpots = placeRandom(page, rand, page === 'left' ? 9 : 10, 34, notNearThings)
  for (const [px, py] of flowerSpots) taken.push({ x: wx(page, px), z: wz(py), r: 0.04 })
  const homes = placeRandom(page, rand, page === 'left' ? 3 : 4, 48, notNearThings)

  group.add(buildGround(page, track))
  group.add(buildRule(page, track))
  // the same tree as beside the college, with its fluttering leaves, at the card's object scale
  const treeMats = {
    bark: new THREE.MeshStandardMaterial({ color: 0x7a5036, roughness: 0.9 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x8fbf7a, roughness: 0.7 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x5f9a5c, roughness: 0.8 }),
  }
  track.push(treeMats.bark, treeMats.leaf, treeMats.leafDark)
  for (const [px, py] of treeSpots) {
    const tree = buildTree(treeMats)
    tree.group.position.set(wx(page, px), GROUND_Y, wz(py))
    tree.group.scale.setScalar(TREE_SCALE)
    group.add(tree.group)
    parts.push(tree.update)
  }
  for (const [px, py] of bedSpots) group.add(buildFlowerBed(page, px, py, rand, track))
  benchSpots.forEach(([px, py], i) => {
    const bench = buildBench(page, px, py, rand, track)
    // the bench in front on the left page is removed; its draw is kept so the rest of the park stays put
    if (page === 'left' && i === 0) return
    bench.scale.setScalar(1.7) // bigger than before
    group.add(bench)
  })
  for (const [px, py] of lampSpots) group.add(buildLamp(page, px, py, track))
  group.add(buildGrass(page, rand, track, taken))
  group.add(buildScree(page, rand, track))
  group.add(buildTreeline(page, rand, track, parts))

  for (const p of PONDS) {
    if (p.page !== page) continue
    const pond = buildPond(p, track)
    group.add(pond.group)
    parts.push(pond.update)
  }

  for (const [px, py] of flowerSpots) group.add(buildFlowerPatch(page, px, py, rand, track))

  if (page === 'left') {
    for (const [px, py] of [[178, 344], [204, 368], [232, 340]]) {
      const color = ORCHID_COLORS[Math.floor(rand() * ORCHID_COLORS.length)]
      group.add(buildOrchid(page, px, py, color, track))
    }
  }

  const flies = buildButterflies(page, homes, rand, track)
  group.add(flies.group)
  parts.push(flies.update)

  const update = (t) => {
    for (const fn of parts) fn(t)
  }
  const dispose = () => {
    for (const r of track) r.dispose()
  }
  return { group, update, dispose }
}
