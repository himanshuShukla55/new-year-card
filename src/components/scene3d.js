import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Mountains across the top of the spread, kept inside the gold frame, with a wooden sign on posts
// in front of them. The terrain is layered ridged noise, so the peaks and valleys look like rock.
// Coordinates are world units. The spread runs from world x -1.485 to 1.485 with the spine at 0.
// Page py runs 0..420 down each page; world z = (py - 210) / 200.

const FRAME_LEFT = 26 // page py where the frame starts across the top
const FRAME_TOP = 26 // page py at the top of the mountains
const FRAME_BOTTOM = 94 // page py where the mountains meet the paper
const SX_LEFT = 26 // spread x where the frame starts on the left page
const SX_RIGHT = 568 // spread x where the frame ends on the right page
const AMP = 1.1 // how tall the range can grow, high enough to rise above the sign

// ---------- terrain ----------
// a small hash-based value noise, the same every time
function hash(i, j) {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function valueNoise(x, y) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = x - i
  const fy = y - j
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = hash(i, j)
  const b = hash(i + 1, j)
  const c = hash(i, j + 1)
  const d = hash(i + 1, j + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbm(x, y) {
  let sum = 0
  let amp = 0.5
  let f = 1
  for (let o = 0; o < 5; o++) {
    sum += amp * valueNoise(x * f, y * f)
    f *= 2.03
    amp *= 0.5
  }
  return sum
}

// sharp ridges: folds of noise folded upward, so the peaks come out pointed
function ridged(x, y) {
  const n = fbm(x, y) * 2 - 1
  const r = 1 - Math.abs(n)
  return r * r
}

// the height of the mountains at a spread x, and at a depth back (1 at the top edge, 0 at the paper)
// a natural range: broad, irregular masses (smooth noise) with rugged ridges (ridged noise) on top,
// and several rows of hills stacked back to front, so it reads as a real mountain range
function mountainHeight(sx, back) {
  const t = (sx - SX_LEFT) / (SX_RIGHT - SX_LEFT)
  if (t <= 0 || t >= 1) return 0
  // broad shape of the whole range: rising from the left outline, highest a little left of centre, falling to the right
  const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.8)
  // broad masses and ridges, sampled along the range and back into the depth
  const mass = fbm(sx * 0.006 + 4.1, back * 1.6 + 0.7) // 0..1, broad and smooth
  const ridge = ridged(sx * 0.012 + 9.7, back * 2.0 + 3.3) // 0..1, gentler crests
  const rows = 0.5 + 0.5 * valueNoise(sx * 0.004 + 1.3, back * 1.1) // lower and higher stretches of the range
  const n = (0.8 * mass + 0.2 * ridge) * (0.6 + 0.4 * rows)
  // back rows are higher, so the skyline above the sign is the tallest part
  const depth = 0.35 + 0.65 * Math.pow(back, 0.9)
  const h = Math.max(0, n - 0.15) * 2.1
  // rounded summits: ease the top of each mass so it reads as a mountain, not a needle
  // the foot rises from the meadow with no step: the height fades to zero at the front, where the meadow starts
  const f = Math.min(1, back / 0.38)
  const foot = f * f * (3 - 2 * f)
  return AMP * env * depth * (h / (1 + 0.25 * h * h)) * foot
}

// the terrain height at a world point, for placing the sign's posts
export function terrainAt(wx, wz) {
  const sx = wx * 200 + 297
  const py = wz * 200 + 210
  const t = (py - FRAME_TOP) / (FRAME_BOTTOM - FRAME_TOP)
  if (t < 0 || t > 1) return 0
  return mountainHeight(sx, 1 - t)
}

// rock colours: green at the foot, grey-brown on the slopes, snow on the high tops
const FOOT = new THREE.Color('#5a8a45')
const ROCK = new THREE.Color('#8b8074')
const DARK = new THREE.Color('#5f5a58')
const SNOW = new THREE.Color('#eef3f8')
const MEADOW = new THREE.Color('#5a8a45') // the same average green as the meadow ground and grass

// one page's share of the mountains
export function buildMountains(page) {
  const x0 = page === 'left' ? 0 : 297
  const pxStart = page === 'left' ? FRAME_LEFT : 0
  const pxEnd = page === 'left' ? 297 : SX_RIGHT - 297
  const nx = 120
  const ny = 40
  const positions = []
  const colors = []
  const indices = []
  const c = new THREE.Color()

  for (let j = 0; j <= ny; j++) {
    const t = j / ny // 0 at the top edge, 1 at the paper
    const py = FRAME_TOP + t * (FRAME_BOTTOM - FRAME_TOP)
    const z = (py - 210) / 200
    const back = 1 - t
    for (let i = 0; i <= nx; i++) {
      const px = pxStart + (i / nx) * (pxEnd - pxStart)
      const x = page === 'left' ? (px - 297) / 200 : px / 200
      const sx = px + x0
      const h = mountainHeight(sx, back)
      positions.push(x, h, z)

      // colour: foot green, rock in the middle, snow on the highest points, a little variation
      const hn = h / AMP
      if (hn < 0.2) c.copy(FOOT).lerp(ROCK, hn / 0.2)
      else c.copy(ROCK).lerp(DARK, Math.min(1, (hn - 0.35) * 1.6))
      if (hn > 0.72) c.lerp(SNOW, Math.min(1, (hn - 0.72) * 4))
      // at the front edge the foot melts into the meadow: the same greens as the grass, with some mottling
      const vary = 0.92 + 0.16 * valueNoise(sx * 0.07, back * 9)
      // the foot of the range takes the meadow's own greens, fading smoothly into the rock higher up
      const t01 = Math.min(1, Math.max(0, (0.42 - back) / 0.32))
      const meadow = t01 * t01 * (3 - 2 * t01)
      const grassy = MEADOW.clone().multiplyScalar(0.8 + 0.4 * valueNoise(sx * 0.11 + 3, back * 14))
      c.lerp(grassy, meadow)
      colors.push(c.r * vary, c.g * vary, c.b * vary)
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i
      const b = a + 1
      const d = a + nx + 1
      const e = d + 1
      indices.push(a, d, b, b, d, e)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData.disposeList = [geo, mat]
  return mesh
}

// ---------- title letters ----------
// a 5 x 7 block font for the letters the title needs; '#' is a raised block
const GLYPHS = {
  C: [' ###', '#   #', '#    ', '#    ', '#    ', '#   #', ' ###'],
  O: [' ### ', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '],
  R: ['#### ', '#   #', '#   #', '#### ', '# #  ', '#  # ', '#   #'],
  E: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#####'],
  M: ['#   #', '## ##', '# # #', '# # #', '#   #', '#   #', '#   #'],
  I: ['#####', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', '#####'],
  S: [' ####', '#    ', '#    ', ' ### ', '    #', '    #', '#### '],
  F: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#    '],
  Y: ['#   #', '#   #', ' # # ', '  #  ', '  #  ', '  #  ', '  #  '],
  2: [' ### ', '#   #', '    #', '   # ', '  #  ', ' #   ', '#####'],
  0: [' ### ', '#   #', '#  ##', '# # #', '##  #', '#   #', ' ### '],
  6: ['  ## ', ' #   ', '#    ', '#### ', '#   #', '#   #', ' ### '],
}

const CELL = 0.0158
const LETTER_DEPTH = 0.012
const LETTER_GAP = 1
const BOARD_H = 0.24
const BOARD_D = 0.03

// one character's raised blocks, centred on x = 0, standing on y = 0 at the baseline
function glyphGeometry(glyph) {
  const parts = []
  glyph.forEach((row, r) => {
    for (let k = 0; k < row.length; k++) {
      if (row[k] !== '#') continue
      const box = new THREE.BoxGeometry(CELL * 0.9, CELL * 0.9, LETTER_DEPTH)
      box.translate((k - (row.length - 1) / 2) * CELL, (6 - r) * CELL, LETTER_DEPTH / 2)
      parts.push(box)
    }
  })
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

// the lettering for one line, as one merged geometry, centred on x = 0 at its baseline
function lineGeometry(text) {
  const parts = []
  const widths = [...text].map((ch) => (GLYPHS[ch] ? GLYPHS[ch][0].length : 3))
  const total = widths.reduce((sum, w) => sum + (w + LETTER_GAP) * CELL, 0) - LETTER_GAP * CELL
  let cursor = -total / 2
  for (const ch of text) {
    const glyph = GLYPHS[ch]
    const width = glyph ? glyph[0].length * CELL : 3 * CELL
    if (glyph) {
      const g = glyphGeometry(glyph)
      g.translate(cursor + width / 2, 0, 0) // the glyph is centred on its own origin, so move it to the middle of its slot
      parts.push(g)
    }
    cursor += width + LETTER_GAP * CELL
  }
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

// a walnut plank with grain running along its length
function plankTexture() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#6a4329'
  g.fillRect(0, 0, c.width, c.height)
  let seed = 11
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 160; i++) {
    const y = rnd() * c.height
    const dark = rnd() < 0.6
    g.strokeStyle = dark ? `rgba(40,22,12,${0.08 + rnd() * 0.16})` : `rgba(180,130,90,${0.05 + rnd() * 0.08})`
    g.lineWidth = 0.6 + rnd() * 2.2
    g.beginPath()
    g.moveTo(0, y)
    for (let x = 0; x <= c.width; x += 64) {
      g.lineTo(x, y + Math.sin(x * 0.01 + i) * (2 + rnd() * 3))
    }
    g.stroke()
  }
  // a few plank joins, so it reads as boards rather than one sheet
  g.fillStyle = 'rgba(30,16,8,0.45)'
  g.fillRect(0, 0, c.width, 3)
  g.fillRect(0, c.height - 3, c.width, 3)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// the title: one line of cream letters on a walnut board, the board held up by two posts that
// stand in the ground. Returned as a group, plus the posts so they can be placed in the page.
export function buildTitleSign(text, wz) {
  const group = new THREE.Group()
  const boardW = 2.05
  const midX = 0
  const groundY = terrainAt(midX, wz)
  const boardY = groundY + 0.2
  group.position.set(midX, boardY, wz)
  group.rotation.x = -0.18

  // the board itself, with rounded edges so it looks cut and planed
  const plankMat = new THREE.MeshStandardMaterial({ map: plankTexture(), roughness: 0.7 })
  const boardGeo = new RoundedBoxGeometry(boardW, BOARD_H, BOARD_D, 3, 0.008)
  const board = new THREE.Mesh(boardGeo, plankMat)
  board.castShadow = true
  board.receiveShadow = true
  group.add(board)

  // two battens across the back, so the board looks fixed in place
  const battenMat = new THREE.MeshStandardMaterial({ color: '#4d3020', roughness: 0.8 })
  const battenGeo = new RoundedBoxGeometry(0.05, BOARD_H + 0.02, 0.022, 2, 0.004)
  for (const bx of [-boardW * 0.32, boardW * 0.32]) {
    const b = new THREE.Mesh(battenGeo, battenMat)
    b.position.set(bx, 0, -BOARD_D / 2 - 0.008)
    b.castShadow = true
    group.add(b)
  }

  // the letters, raised from the face of the board
  const letterMat = new THREE.MeshStandardMaterial({ color: '#f5efe3', roughness: 0.4 })
  const letterGeo = lineGeometry(text)
  const letters = new THREE.Mesh(letterGeo, letterMat)
  letters.position.set(0, -(6 * CELL) / 2 - 0.0, BOARD_D / 2)
  letters.castShadow = true
  group.add(letters)

  // two posts from the ground up to the bottom of the board, set well in from the ends
  const postMat = new THREE.MeshStandardMaterial({ color: '#4d3020', roughness: 0.8 })
  const posts = []
  const postGeo = new RoundedBoxGeometry(0.06, 1, 0.06, 2, 0.01)
  for (const px of [-boardW * 0.36, boardW * 0.36]) {
    const bottom = boardY - BOARD_H / 2 - 0.02
    const ground = terrainAt(px, wz) - 0.02
    const height = Math.max(0.05, bottom - ground)
    const post = new THREE.Mesh(postGeo.clone(), postMat)
    post.scale.set(1, height, 1)
    post.position.set(px, ground + height / 2, wz - 0.03)
    post.castShadow = true
    post.receiveShadow = true
    posts.push(post)
  }

  group.userData.disposeList = [boardGeo, plankMat, letterGeo, letterMat, battenGeo, battenMat, postGeo, postMat]
  return { group, posts }
}
