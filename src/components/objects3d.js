import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Shared 3D pieces for the card: textures drawn on canvas (no image files), and the four memory objects.

export const GOLD = 0xe9cf8a
export const ROSE = 0xc96b8a
export const CREAM = '#fff6e8'

// Page coordinates (0–297 wide, 0–420 tall) -> table position.
// The left page spans x -1.485..0, the right page 0..1.485; z runs down the page.
export function pageToWorld(page, px, py) {
  const x = page === 'left' ? (px - 297) / 200 : px / 200
  return new THREE.Vector3(x, 0, (py - 210) / 200)
}

// ---------- textures ----------
// A line of handwriting for the pages, in a deep plum with a thin cream outline so it stands out
// on the pink paper and stays readable over the dotted path. Returns the texture and its size in
// world units, so the label can be placed on the paper at a true size.
export function labelTexture(text, size = 72) {
  const k = 0.001 // world units per canvas pixel
  const font = `700 ${size}px "Dancing Script", cursive`
  const probe = document.createElement('canvas').getContext('2d')
  probe.font = font
  const pad = size * 0.25
  const w = Math.ceil(probe.measureText(text).width + pad * 2)
  const h = Math.ceil(size * 1.6)
  const texture = canvasTexture(w, h, (g, cw, ch) => {
    g.font = font
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = size * 0.16
    g.strokeStyle = 'rgba(255, 246, 236, 0.9)'
    g.strokeText(text, cw / 2, ch / 2 + size * 0.05)
    g.fillStyle = '#4a1435'
    g.fillText(text, cw / 2, ch / 2 + size * 0.05)
  })
  return { texture, width: w * k, height: h * k }
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// deterministic random so the textures look the same each time
export function rng(seed) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

export function woodTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#5a3a2a'
    g.fillRect(0, 0, w, h)
    const r = rng(5)
    for (let i = 0; i < 140; i++) {
      g.strokeStyle = r() > 0.5 ? 'rgba(30,14,8,0.35)' : 'rgba(150,100,70,0.2)'
      g.lineWidth = 1 + r() * 3
      const y = r() * h
      g.beginPath()
      g.moveTo(0, y)
      g.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 20, w * 0.7, y + (r() - 0.5) * 20, w, y)
      g.stroke()
    }
  })
}

// Card stock: one flat colour with the fibres and tiny mottling a real card has, and no light
// baked in. The lamp in the scene is the only thing that changes how it looks.
const PAPER = '#f4d3dc' // baby pink card stock

function paperBase(g, w, h, seed) {
  g.fillStyle = PAPER
  g.fillRect(0, 0, w, h)
  const r = rng(seed)
  // soft mottling: many faint, small dots of slightly darker and lighter tone
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(120,70,90,0.05)'
    g.beginPath()
    g.arc(r() * w, r() * h, 0.6 + r() * 1.8, 0, Math.PI * 2)
    g.fill()
  }
  // fibres: short hairlines in random directions
  for (let i = 0; i < 1400; i++) {
    g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(110,60,80,0.18)'
    g.lineWidth = 0.6
    const x = r() * w
    const y = r() * h
    const a = r() * Math.PI * 2
    const len = 3 + r() * 7
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
}

// Bump map for card stock: grey noise and fibres, so the light catches a real paper surface.
export function paperBumpTexture(seed) {
  return canvasTexture(512, 724, (g, w, h) => {
    g.fillStyle = '#808080'
    g.fillRect(0, 0, w, h)
    const r = rng(seed)
    for (let i = 0; i < 9000; i++) {
      const v = 90 + Math.floor(r() * 80)
      g.fillStyle = `rgba(${v},${v},${v},0.5)`
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2)
    }
    for (let i = 0; i < 1800; i++) {
      const v = r() > 0.5 ? 160 : 100
      g.strokeStyle = `rgba(${v},${v},${v},0.5)`
      g.lineWidth = 0.8
      const x = r() * w
      const y = r() * h
      const a = r() * Math.PI * 2
      const len = 4 + r() * 8
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
      g.stroke()
    }
  })
}

// Inside pages: plain card stock with a thin printed gold rule near the edge.
// The inside page. Its gold rule is open on the spine side, so the rules of the two pages run
// into each other and read as one frame across the spread.
// side 'left' is the left page (spine on its right edge), 'right' is the right page (spine on its left).
export function velvetTexture(side) {
  return canvasTexture(512, 724, (g, w, h) => {
    paperBase(g, w, h, 3)
    g.strokeStyle = 'rgba(184,137,47,0.7)'
    g.lineWidth = 3
    g.beginPath()
    const r = 36
    if (side === 'left') {
      g.moveTo(w, 24)
      g.lineTo(24 + r, 24)
      g.arcTo(24, 24, 24, 24 + r, r)
      g.lineTo(24, h - 24 - r)
      g.arcTo(24, h - 24, 24 + r, h - 24, r)
      g.lineTo(w, h - 24)
    } else {
      g.moveTo(0, 24)
      g.lineTo(w - 24 - r, 24)
      g.arcTo(w - 24, 24, w - 24, 24 + r, r)
      g.lineTo(w - 24, h - 24 - r)
      g.arcTo(w - 24, h - 24, w - 24 - r, h - 24, r)
      g.lineTo(0, h - 24)
    }
    g.stroke()
  })
}

// Cover and back: the same stock, with printed plum ink and a gold foil rule.
export function coverTexture(kind) {
  return canvasTexture(512, 724, (g, w, h) => {
    paperBase(g, w, h, kind === 'front' ? 31 : 41)
    g.strokeStyle = 'rgba(184,137,47,0.9)'
    g.lineWidth = 4
    g.strokeRect(30, 30, w - 60, h - 60)
    g.lineWidth = 1.2
    g.strokeRect(42, 42, w - 84, h - 84)
    g.textAlign = 'center'
    g.fillStyle = '#5a2a4a'
    if (kind === 'front') {
      g.font = '700 74px "Dancing Script", cursive'
      g.fillText('Happy', w / 2, h * 0.4)
      g.fillText('New Year', w / 2, h * 0.4 + 76)
      g.font = '500 42px Georgia, serif'
      g.fillStyle = '#8a3d63'
      g.fillText('2 0 2 7', w / 2, h * 0.66)
    } else {
      g.font = '700 60px "Dancing Script", cursive'
      g.fillText('Made with love', w / 2, h * 0.46)
      g.font = '500 28px Georgia, serif'
      g.fillStyle = '#8a3d63'
      g.fillText('bub', w / 2, h * 0.62)
    }
  })
}

export function furTexture(base, dark) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    const r = rng(9)
    for (let i = 0; i < 2600; i++) {
      g.strokeStyle = r() > 0.5 ? dark : 'rgba(255,240,210,0.35)'
      g.lineWidth = 1
      const x = r() * w
      const y = r() * h
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (r() - 0.5) * 6, y + 4 + r() * 4)
      g.stroke()
    }
  })
}

export function keyboardTexture() {
  return canvasTexture(256, 96, (g, w, h) => {
    g.fillStyle = '#2b2b34'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#4a4a56'
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 14; col++) {
        g.fillRect(6 + col * 17.4, 8 + row * 21, 14, 15)
      }
    }
  })
}

export function glowTexture(inner) {
  return canvasTexture(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2)
    grd.addColorStop(0, inner)
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, w, h)
  })
}

function heartPath(g, cx, cy, s, color) {
  g.fillStyle = color
  g.beginPath()
  g.moveTo(cx, cy + s * 0.3)
  g.bezierCurveTo(cx - s * 0.5, cy - s * 0.3, cx - s * 0.9, cy + s * 0.2, cx, cy + s)
  g.bezierCurveTo(cx + s * 0.9, cy + s * 0.2, cx + s * 0.5, cy - s * 0.3, cx, cy + s * 0.3)
  g.fill()
}

// the lock screen of the black iPhone: a dusky wallpaper with the time and a small heart
export function phoneLockTexture() {
  return canvasTexture(256, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h)
    grd.addColorStop(0, '#1d2238')
    grd.addColorStop(0.6, '#4a2f55')
    grd.addColorStop(1, '#c9708a')
    g.fillStyle = grd
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(255,246,236,0.95)'
    g.font = '300 64px Georgia, serif'
    g.textAlign = 'center'
    g.fillText('9:41', w / 2, 120)
    heartPath(g, w / 2, h * 0.62, 70, 'rgba(255,246,236,0.9)')
  })
}

export function phoneScreenTexture() {
  return canvasTexture(256, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h)
    grd.addColorStop(0, '#ffd6b8')
    grd.addColorStop(0.55, '#e88fa0')
    grd.addColorStop(1, '#5a3566')
    g.fillStyle = grd
    g.fillRect(0, 0, w, h)
    heartPath(g, w / 2, h * 0.38, 90, 'rgba(255,246,236,0.95)')
    g.fillStyle = 'rgba(255,246,236,0.85)'
    g.font = '600 46px Georgia, serif'
    g.textAlign = 'center'
    g.fillText('9:41', w / 2, 80)
  })
}

export function laptopScreenTexture() {
  return canvasTexture(512, 320, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h)
    grd.addColorStop(0, '#1b1338')
    grd.addColorStop(1, '#5b3566')
    g.fillStyle = grd
    g.fillRect(0, 0, w, h)
    const r = rng(21)
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(255,214,140,${0.2 + r() * 0.6})`
      g.beginPath()
      g.arc(r() * w, h * 0.55 + r() * h * 0.4, 1 + r() * 2, 0, Math.PI * 2)
      g.fill()
    }
    heartPath(g, w * 0.5, h * 0.2, 70, '#f2a7b8')
    g.fillStyle = '#fff1d6'
    g.font = '500 30px Georgia, serif'
    g.textAlign = 'center'
    g.fillText('2026', w / 2, h * 0.92)
  })
}


// ---------- materials shared by the objects ----------
export function makeMaterials() {
  return {
    // Yuki is a white Samoyed: a cream-white coat with soft grey shading
    fur: new THREE.MeshStandardMaterial({ map: furTexture('#f5f2ea', '#c9c2b4'), roughness: 0.95 }),
    furLight: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
    earDark: new THREE.MeshStandardMaterial({ color: 0xebe5d8, roughness: 0.9 }),
    black: new THREE.MeshStandardMaterial({ color: 0x140e18, roughness: 0.3 }),
    white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    gold: new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.28 }),
    metal: new THREE.MeshPhysicalMaterial({ color: 0xd6d9e2, metalness: 1, roughness: 0.28, clearcoat: 0.5 }),
    screen: new THREE.MeshStandardMaterial({
      map: phoneScreenTexture(), emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.25,
    }),
    laptopScreen: new THREE.MeshStandardMaterial({
      map: laptopScreenTexture(), emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.3,
    }),
    keys: new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.6 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x7a5036, roughness: 0.9 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x8fbf7a, roughness: 0.7 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x5f9a5c, roughness: 0.8 }),
    phoneLock: new THREE.MeshStandardMaterial({
      map: phoneLockTexture(), emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.15,
    }),
    pad: new THREE.MeshStandardMaterial({ color: 0x3a3a46, roughness: 0.5 }),
    heart: new THREE.MeshPhysicalMaterial({
      color: 0xf2a7b8, metalness: 0.45, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1,
      emissive: 0x5a1f35, emissiveIntensity: 0.08,
    }),
  }
}

// ---------- objects ----------
function markCast(mesh) {
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

// A tube along a curve whose radius changes with t (0 at the start, 1 at the tip).
// Its ends are closed by a small taper, so nothing shows an open hole.
function taperedTube(curve, segs, radial, radiusAt) {
  const frames = curve.computeFrenetFrames(segs, false)
  const pos = []
  const uv = []
  const idx = []
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const P = curve.getPointAt(t)
    const N = frames.normals[i]
    const B = frames.binormals[i]
    const r = radiusAt(t)
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2
      const c = Math.cos(a)
      const s = Math.sin(a)
      pos.push(P.x + (N.x * c + B.x * s) * r, P.y + (N.y * c + B.y * s) * r, P.z + (N.z * c + B.z * s) * r)
      uv.push(t, j / radial)
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j
      const b = (i + 1) * (radial + 1) + j
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// A white Samoyed puppy sitting on the page, with a plume tail that wags and a fluffy coat.
export function buildPuppy(id, mats) {
  const g = new THREE.Group()
  g.userData.memoryId = id
  const ball = new THREE.SphereGeometry(1, 32, 24)
  const add = (geo, mat, pos, scale) => {
    const m = markCast(new THREE.Mesh(geo, mat))
    m.position.copy(pos)
    if (scale) m.scale.set(...scale)
    g.add(m)
    return m
  }
  add(ball, mats.fur, new THREE.Vector3(0, 0.19, 0), [0.25, 0.17, 0.19])
  add(ball, mats.fur, new THREE.Vector3(0.12, 0.17, 0.04), [0.14, 0.13, 0.14])
  add(ball, mats.fur, new THREE.Vector3(0.27, 0.34, 0.04), [0.14, 0.13, 0.13])
  add(ball, mats.furLight, new THREE.Vector3(0.36, 0.31, 0.04), [0.08, 0.06, 0.07])
  add(ball, mats.black, new THREE.Vector3(0.43, 0.33, 0.04), [0.03, 0.025, 0.03])
  add(ball, mats.black, new THREE.Vector3(0.32, 0.38, 0.1), [0.022, 0.022, 0.022])
  add(ball, mats.black, new THREE.Vector3(0.32, 0.38, -0.02), [0.022, 0.022, 0.022])
  add(ball, mats.white, new THREE.Vector3(0.335, 0.39, 0.115), [0.006, 0.006, 0.006])
  add(ball, mats.white, new THREE.Vector3(0.335, 0.39, -0.035), [0.006, 0.006, 0.006])
  add(ball, mats.earDark, new THREE.Vector3(0.2, 0.45, 0.12), [0.05, 0.11, 0.035])
  add(ball, mats.earDark, new THREE.Vector3(0.2, 0.45, -0.04), [0.05, 0.11, 0.035])
  const leg = new THREE.CylinderGeometry(0.035, 0.03, 0.18, 14)
  for (const [x, z] of [[0.13, 0.11], [0.13, -0.05], [-0.13, 0.11], [-0.13, -0.05]]) {
    add(leg, mats.fur, new THREE.Vector3(x, 0.09, z))
    add(ball, mats.furLight, new THREE.Vector3(x + 0.01, 0.025, z + 0.01), [0.045, 0.03, 0.05])
  }
  const tail = new THREE.Group()
  tail.position.set(-0.23, 0.24, 0)
  // a Samoyed's fluffy tail: it rises from the rump, arcs out and over, and curls back in at the tip
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.05, 0.06, 0),
    new THREE.Vector3(-0.11, 0.13, 0),
    new THREE.Vector3(-0.14, 0.2, 0),
    new THREE.Vector3(-0.13, 0.25, 0),
  ])
  // built from overlapping fur balls that taper toward the tip, so there is no tube end or round cap
  // one smooth, tapered plume that wears the same fur as the body, so it has no bumps and no open ends
  const plumeGeo = taperedTube(curve, 48, 16, (t) => 0.005 + 0.04 * Math.pow(1 - t, 0.55))
  tail.add(markCast(new THREE.Mesh(plumeGeo, mats.fur)))
  g.add(tail)
  return { group: g, tail }
}

// A phone standing back on the page, with a glowing lock screen.
export function buildPhone(id, mats) {
  const g = new THREE.Group()
  g.userData.memoryId = id
  // an iPhone 15 in black: a dark titanium frame and a black glass screen
  const frame = new THREE.MeshStandardMaterial({ color: 0x2a2a32, roughness: 0.3, metalness: 0.5 })
  const body = markCast(new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.34, 0.016, 5, 0.012), frame))
  body.position.y = 0.17
  g.add(body)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.155, 0.32), mats.phoneLock)
  screen.position.set(0, 0.17, 0.0085)
  g.add(screen)
  g.rotation.x = -0.22
  g.position.y = 0.01
  return g
}

// Isabella Thoburn College, Lucknow, modelled on its facade: a cream two-storey block with a
// columned central portico under a triangular pediment, and lower wings on each side.
// The front faces the reader (+z).
export function buildCollege(id, mats) {
  const g = new THREE.Group()
  g.userData.memoryId = id
  const wall = new THREE.MeshStandardMaterial({ color: 0xf0e2bf, roughness: 0.9 })
  const roof = new THREE.MeshStandardMaterial({ color: 0xd9c79b, roughness: 0.85 })
  const column = new THREE.MeshStandardMaterial({ color: 0xfaf8f0, roughness: 0.6 })
  const add = (geo, mat, x, y, z) => {
    const m = markCast(new THREE.Mesh(geo, mat))
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  // wings either side of the centre
  for (const side of [-1, 1]) {
    add(new THREE.BoxGeometry(0.26, 0.2, 0.2), wall, side * 0.37, 0.1, 0)
    add(new THREE.BoxGeometry(0.28, 0.02, 0.22), roof, side * 0.37, 0.21, 0)
    for (const row of [0.06, 0.15]) {
      for (const k of [-0.09, 0, 0.09]) {
        add(new THREE.BoxGeometry(0.035, 0.05, 0.01), mats.black, side * 0.37 + k, row, 0.101)
      }
    }
  }
  // central block, the portico and its pediment
  add(new THREE.BoxGeometry(0.4, 0.34, 0.2), wall, 0, 0.17, 0)
  const pediment = new THREE.Shape()
  pediment.moveTo(-0.22, 0)
  pediment.lineTo(0.22, 0)
  pediment.lineTo(0, 0.1)
  pediment.closePath()
  const pedGeo = new THREE.ExtrudeGeometry(pediment, { depth: 0.24, bevelEnabled: false })
  pedGeo.translate(0, 0, -0.12)
  add(pedGeo, wall, 0, 0.34, 0)
  add(new THREE.BoxGeometry(0.42, 0.03, 0.05), column, 0, 0.335, 0.13)
  for (const x of [-0.16, -0.096, -0.032, 0.032, 0.096, 0.16]) {
    add(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 14), column, x, 0.17, 0.13)
  }
  // the central door and the steps up to it
  add(new THREE.BoxGeometry(0.06, 0.1, 0.01), mats.black, 0, 0.05, 0.101)
  add(new THREE.BoxGeometry(0.44, 0.012, 0.07), roof, 0, 0.006, 0.19)
  return g
}

// A small tree. Its leaves hang on pivots that flutter, so the canopy moves in the wind.
// update(t) must be called each frame with the clock in seconds.
export function buildTree(mats) {
  const g = new THREE.Group()
  const trunk = markCast(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.4, 10), mats.bark))
  trunk.position.y = 0.2
  g.add(trunk)
  const canopy = new THREE.Group()
  canopy.position.y = 0.5
  g.add(canopy)
  const core = markCast(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), mats.leafDark))
  canopy.add(core)
  const leafGeo = new THREE.SphereGeometry(1, 8, 6)
  const leaves = []
  const N = 90
  for (let i = 0; i < N; i++) {
    // points spread over a sphere (golden spiral); keep the upper part for the canopy
    const y = 1 - (2 * (i + 0.5)) / N
    const r = Math.sqrt(1 - y * y)
    const theta = i * 2.399
    const dir = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r)
    if (dir.y < -0.2) continue
    const pivot = new THREE.Group()
    pivot.position.copy(dir).multiplyScalar(0.16)
    const leaf = markCast(new THREE.Mesh(leafGeo, i % 3 ? mats.leaf : mats.leafDark))
    leaf.scale.set(0.05, 0.016, 0.034)
    leaf.position.copy(dir).multiplyScalar(0.05)
    leaf.rotation.y = theta
    pivot.add(leaf)
    canopy.add(pivot)
    leaves.push({ pivot, phase: i * 0.61 })
  }
  const update = (t) => {
    for (const l of leaves) {
      l.pivot.rotation.z = Math.sin(t * 2.2 + l.phase) * 0.3
      l.pivot.rotation.x = Math.cos(t * 1.7 + l.phase * 0.8) * 0.22
    }
    canopy.rotation.z = Math.sin(t * 0.9) * 0.04
  }
  return { group: g, update }
}

// A small screen that repaints itself: paint(t) draws one frame with the clock in seconds.
export function screenCanvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  const paint = (t) => {
    draw(ctx, w, h, t)
    texture.needsUpdate = true
  }
  paint(0)
  return { texture, paint }
}

// The phone's lock screen: a light sweeps down the glass and the heart beats.
export function drawPhoneScreen(g, w, h, t) {
  const grd = g.createLinearGradient(0, 0, 0, h)
  grd.addColorStop(0, '#1d2238')
  grd.addColorStop(0.6, '#4a2f55')
  grd.addColorStop(1, '#c9708a')
  g.fillStyle = grd
  g.fillRect(0, 0, w, h)
  const sx = ((t * 0.4) % 1.6 - 0.3) * w
  const sweep = g.createLinearGradient(sx - w * 0.3, 0, sx + w * 0.3, 0)
  sweep.addColorStop(0, 'rgba(255,255,255,0)')
  sweep.addColorStop(0.5, 'rgba(255,255,255,0.35)')
  sweep.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = sweep
  g.fillRect(0, 0, w, h)
  g.fillStyle = 'rgba(255,246,236,0.95)'
  g.font = '300 64px Georgia, serif'
  g.textAlign = 'center'
  g.fillText('9:41', w / 2, 120)
  // a bigger heart that beats clearly
  heartPath(g, w / 2, h * 0.62, 90 * (1 + 0.22 * Math.sin(t * 4)), '#ff8fab')
  // a notification dot that blinks
  if (Math.sin(t * 6) > 0) {
    g.fillStyle = '#ff4d7a'
    g.beginPath()
    g.arc(w * 0.82, h * 0.13, 16, 0, Math.PI * 2)
    g.fill()
  }
}

// The laptop screen: a beating heart and a loading bar that fills and starts again.
export function drawLaptopScreen(g, w, h, t) {
  g.fillStyle = '#e8e9ef'
  g.fillRect(0, 0, w, h)
  g.textAlign = 'center'
  g.fillStyle = '#7a7690'
  g.font = '600 26px Georgia, serif'
  g.fillText('2026', w / 2, 34)
  // a heart that beats clearly
  heartPath(g, w / 2, h * 0.3, 36 * (1 + 0.22 * Math.sin(t * 4)), '#c96b8a')
  // a line of text that types itself out, then pauses and starts again, with a blinking cursor
  const line = 'for us, always'
  const n = Math.min(line.length, Math.floor((t * 4) % (line.length + 10)))
  const cursor = Math.sin(t * 8) > 0 ? '|' : ''
  g.fillStyle = '#7a3b5e'
  g.font = '500 30px Georgia, serif'
  g.fillText(line.slice(0, n) + cursor, w / 2, h * 0.62)
  // a loading bar that fills and starts again
  const p = (t * 0.4) % 1
  g.fillStyle = 'rgba(60,60,80,0.2)'
  g.fillRect(w * 0.2, h - 24, w * 0.6, 12)
  g.fillStyle = '#c96b8a'
  g.fillRect(w * 0.2, h - 24, w * 0.6 * p, 12)
}

// A Samsung Galaxy Book 4 open at about 110 degrees, screen facing the reader.
export function buildLaptop(id, mats) {
  const g = new THREE.Group()
  g.userData.memoryId = id
  const base = markCast(new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.024, 0.36, 4, 0.01), mats.metal))
  base.position.y = 0.012
  g.add(base)
  // the keyboard sits in the back half of the base, with the trackpad in front of it
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.18), mats.keys)
  keys.rotation.x = -Math.PI / 2
  keys.position.set(0, 0.025, -0.07)
  g.add(keys)
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.09), mats.pad)
  pad.rotation.x = -Math.PI / 2
  pad.position.set(0, 0.026, 0.11)
  g.add(pad)
  const hinge = new THREE.Group()
  hinge.position.set(0, 0.024, -0.18)
  hinge.rotation.x = -0.5
  // a dark hinge bar joins the lid to the base, so the lid reads as attached, not floating on top
  const bar = markCast(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 12), mats.pad))
  bar.rotation.z = Math.PI / 2
  bar.position.set(0, 0.026, -0.18)
  g.add(bar)
  const lid = markCast(new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.36, 0.012, 4, 0.008), mats.metal))
  lid.position.y = 0.18
  hinge.add(lid)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.33), mats.laptopScreen)
  screen.position.set(0, 0.18, 0.0065)
  hinge.add(screen)
  g.add(hinge)
  return g
}

// A glossy rose-gold heart that floats and turns slowly.
export function buildHeart(id, mats) {
  const s = new THREE.Shape()
  s.moveTo(0.25, 0.25)
  s.bezierCurveTo(0.25, 0.25, 0.2, 0, 0, 0)
  s.bezierCurveTo(-0.3, 0, -0.3, 0.35, -0.3, 0.35)
  s.bezierCurveTo(-0.3, 0.55, -0.1, 0.77, 0.25, 0.95)
  s.bezierCurveTo(0.6, 0.77, 0.8, 0.55, 0.8, 0.35)
  s.bezierCurveTo(0.8, 0.35, 0.8, 0, 0.5, 0)
  s.bezierCurveTo(0.35, 0, 0.25, 0.25, 0.25, 0.25)
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 6, curveSegments: 24,
  })
  geo.center()
  geo.scale(0.38, 0.38, 0.38)
  const heart = markCast(new THREE.Mesh(geo, mats.heart))
  heart.userData.memoryId = id
  const group = new THREE.Group()
  group.add(heart)
  return { group, heart }
}

