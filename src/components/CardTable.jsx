import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { MEMORIES } from '../data/card'
import {
  canvasTexture, labelTexture, coverTexture, velvetTexture, paperBumpTexture, woodTexture, makeMaterials, pageToWorld,
  buildPuppy, buildPhone, buildLaptop, buildHeart, buildCollege, buildTree, screenCanvas, drawPhoneScreen, drawLaptopScreen,
} from './objects3d'
import { buildMountains, buildTitleSign } from './scene3d'
import { buildMeadow, buildGravelPath } from './meadow'

// The card lies on a wooden table. Its cover and pages are real 3D leaves hinged on the spine,
// so the flip is a true turn of the sheet. Each page carries its memories as 3D objects.
//
// Props:
//   step  0 = closed (front cover up), 1 = open spread, 2 = closed on the back
//   pan   'center' | 'left' | 'right': where the camera looks (phones show one page at a time)
//   found Set of memory ids already opened
//   onOpen(memory) and onCover() when something is tapped

// Proportions chosen by trying variants: objects at 75% size, camera a little closer,
// and a darker walnut table so the card and its objects stand out.
const S = 0.5 // object scale (pages are A4 halves, so objects are scaled to fit them)
const D = 0.95 // camera distance factor
const TABLE_TINT = 0x6a4f48

const W = 1.485 // width of one page on the table
const FOV = 30
const DUR = 1.2 // seconds for one flip or camera move
const CAM_DIR = new THREE.Vector3(0, 0.78, 0.62).normalize()

function ease(p) {
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
}

export default function CardTable({ step, pan = 'center', found, onOpen, onCover }) {
  const hostRef = useRef(null)
  const propsRef = useRef({ step, pan, found, onOpen, onCover })

  useEffect(() => {
    propsRef.current = { step, pan, found, onOpen, onCover }
  })

  // build the whole scene once
  useEffect(() => {
    let cancelled = false
    let cleanup = () => {}
    const start = async () => {
      try {
        await document.fonts.load('700 40px "Dancing Script"')
      } catch {
        // the fallback script font is fine
      }
      if (!cancelled && hostRef.current) cleanup = build(hostRef.current)
    }
    start()
    return () => {
      cancelled = true
      cleanup()
    }

    function build(host) {
      const renderer = new THREE.WebGLRenderer({ antialias: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.05
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.setClearColor(0x140c22, 1)
      const canvas = renderer.domElement
      canvas.style.position = 'absolute'
      canvas.style.inset = '0'
      canvas.style.width = '100%'
      canvas.style.height = '100%'
      canvas.style.cursor = 'pointer'
      // on touch screens the browser must not take the tap for a scroll, or the object never gets its tap
      canvas.style.touchAction = 'none'
      host.appendChild(canvas)

      const scene = new THREE.Scene()
      const pmrem = new THREE.PMREMGenerator(renderer)
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environmentIntensity = 0.1

      const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60)

      // one light source: a warm lamp high on the top left, so shadows fall to the bottom right.
      // A very dim fill keeps the shadows from going black; nothing else lights the scene.
      scene.add(new THREE.HemisphereLight(0xffffff, 0x1a0f25, 0.18))
      const key = new THREE.DirectionalLight(0xffe2b8, 3.8)
      key.position.set(-3, 5, -1.5)
      key.target.position.set(0, 0, 0)
      scene.add(key.target)
      key.castShadow = true
      key.shadow.mapSize.set(2048, 2048)
      Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6 })
      key.shadow.radius = 4
      scene.add(key)

      // the table
      const woodTex = woodTexture()
      woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping
      woodTex.repeat.set(2, 2)
      const table = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7, color: TABLE_TINT }),
      )
      table.rotation.x = -Math.PI / 2
      table.position.y = -0.002
      table.receiveShadow = true
      scene.add(table)

      // materials and page textures
      const mats = makeMaterials()
      // card stock: matte, slightly darker than the printed colour, with a bump map for its surface
      const stock = (map, seed) => new THREE.MeshStandardMaterial({
        map,
        color: 0xc9a2b0,
        roughness: 0.95,
        bumpMap: paperBumpTexture(seed),
        bumpScale: 0.6,
      })
      const velvetLeft = stock(velvetTexture('left'), 7)
      const velvetRight = stock(velvetTexture('right'), 7)
      const coverFront = stock(coverTexture('front'), 17)
      const coverBack = stock(coverTexture('back'), 27)

      const paper = (w, mat, x, z = 0) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.1), mat)
        m.rotation.x = -Math.PI / 2
        m.position.set(x, 0, z)
        m.receiveShadow = true
        return m
      }

      // Leaf A: cover on the front, page 2 (inside left) on the back.
      const leafA = new THREE.Group()
      const cover = paper(W, coverFront, W / 2)
      cover.userData.action = 'cover'
      leafA.add(cover)
      const backA = new THREE.Group()
      backA.rotation.z = Math.PI
      backA.add(paper(W, velvetLeft, -W / 2))
      leafA.add(backA)

      // Leaf B: page 3 (inside right) on the front, back cover on the back.
      const leafB = new THREE.Group()
      leafB.add(paper(W, velvetRight, W / 2))
      const backB = new THREE.Group()
      backB.rotation.z = Math.PI
      backB.add(paper(W, coverBack, -W / 2))
      leafB.add(backB)

      // objects on the left page (page 2) go on leaf A's back, on the right page (page 3) on leaf B's front
      const leftObjects = new THREE.Group()
      const rightObjects = new THREE.Group()
      backA.add(leftObjects)
      leafB.add(rightObjects)

      const puppy = buildPuppy('puppy', mats)
      puppy.group.position.copy(pageToWorld('left', 74, 352))
      puppy.group.rotation.y = 0.35
      puppy.group.scale.setScalar(S)
      leftObjects.add(puppy.group)

      const college = buildCollege('college', mats)
      college.position.copy(pageToWorld('left', 150, 140))
      college.scale.setScalar(S)
      leftObjects.add(college)

      const phone = buildPhone('iphone', mats)
      phone.position.copy(pageToWorld('right', 170, 200))
      phone.rotation.y = -0.25
      phone.scale.setScalar(S * 1.6) // a little larger, so its screen can be seen
      rightObjects.add(phone)

      const laptop = buildLaptop('laptop', mats)
      laptop.position.copy(pageToWorld('right', 206, 330))
      laptop.rotation.y = -0.1
      laptop.scale.setScalar(S)
      rightObjects.add(laptop)

      const heart = buildHeart('love', mats)
      heart.group.position.copy(pageToWorld('right', 226, 116))
      heart.group.position.y = 0.45
      heart.group.scale.setScalar(S)
      rightObjects.add(heart.group)


      // the book: both leaves, moved sideways so the closed book and the spread both sit centred
      const book = new THREE.Group()
      book.add(leafA, leafB)
      scene.add(book)

      // a dotted path linking the memories in the order of MEMORIES: Yuki, college, laptop, iPhone, love.
      // It is drawn in book coordinates, so it runs across the spine from one page to the other.
      const trailCurve = new THREE.CatmullRomCurve3(
        MEMORIES.map((m) => {
          const p = pageToWorld(m.page, m.at[0], m.at[1])
          return new THREE.Vector3(p.x, 0.02, p.z)
        }),
        false,
        'centripetal',
      )
      const DOTS = 160
      // the path is rose; the dots right in front of each memory's object are white (set per dot below)
      const dotMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0x6a2d45, emissiveIntensity: 0.8 })
      const trail = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 10, 8), dotMat, DOTS)
      const dotM = new THREE.Matrix4()
      const rose = new THREE.Color(0xff8fb5)
      const white = new THREE.Color(0xffffff)
      const memoryPts = MEMORIES.map((m) => pageToWorld(m.page, m.at[0], m.at[1]))
      trailCurve.getSpacedPoints(DOTS - 1).forEach((p, i) => {
        dotM.makeTranslation(p.x, p.y, p.z)
        trail.setMatrixAt(i, dotM)
        const nearMemory = memoryPts.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.06)
        trail.setColorAt(i, nearMemory ? white : rose)
      })
      trail.instanceMatrix.needsUpdate = true
      trail.instanceColor.needsUpdate = true
      // the path is a gravel walk now; the dotted trail is no longer drawn
      // each page carries its own part of the walk, so it turns with the page
      const gravelL = buildGravelPath('left')
      const gravelR = buildGravelPath('right')
      leftObjects.add(gravelL.group)
      rightObjects.add(gravelR.group)

      // the gutter: a soft shadow down the spine, so the two pages read as two sheets
      const gutterTex = canvasTexture(256, 4, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, w, 0)
        grd.addColorStop(0, 'rgba(60,25,40,0)')
        grd.addColorStop(0.4, 'rgba(60,25,40,0.08)')
        grd.addColorStop(0.5, 'rgba(40,15,30,0.28)')
        grd.addColorStop(0.6, 'rgba(60,25,40,0.08)')
        grd.addColorStop(1, 'rgba(60,25,40,0)')
        g.fillStyle = grd
        g.fillRect(0, 0, w, h)
      })
      const gutterMat = new THREE.MeshBasicMaterial({ map: gutterTex, transparent: true, depthWrite: false })
      const gutter = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 2.1), gutterMat)
      gutter.rotation.x = -Math.PI / 2
      gutter.position.set(0, 0.03, 0)
      book.add(gutter)

      // tweened values: leaf angles, book sideways shift, camera target
      const targets = () => {
        const { step: st, pan: pn } = propsRef.current
        return {
          a: st >= 1 ? Math.PI : 0,
          b: st >= 2 ? Math.PI : 0,
          shift: st === 0 ? -W / 2 : st === 2 ? W / 2 : 0,
          cx: pn === 'left' ? -W / 2 : pn === 'right' ? W / 2 : 0,
        }
      }
      const init = targets()
      const tw = {}
      for (const k of Object.keys(init)) tw[k] = { from: init[k], to: init[k], t0: 0, value: init[k] }

      // sizing and picking
      const raycaster = new THREE.Raycaster()
      const pointer = new THREE.Vector2()
      const resize = () => {
        const w = host.clientWidth
        const h = host.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      }
      const observer = new ResizeObserver(resize)
      observer.observe(host)
      resize()

      let down = null
      const onDown = (e) => { down = [e.clientX, e.clientY] }
      const onUp = (e) => {
        if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
        const rect = canvas.getBoundingClientRect()
        pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
        raycaster.setFromCamera(pointer, camera)
        const hits = raycaster.intersectObjects(scene.children, true)
        for (const hit of hits) {
          let o = hit.object
          while (o) {
            if (o.userData.memoryId) {
              const memory = MEMORIES.find((m) => m.id === o.userData.memoryId)
              if (memory && propsRef.current.onOpen) propsRef.current.onOpen(memory)
              return
            }
            if (o.userData.action === 'cover') {
              if (propsRef.current.onCover) propsRef.current.onCover()
              return
            }
            o = o.parent
          }
        }
      }
      const onCancel = () => { down = null }
      canvas.addEventListener('pointerdown', onDown)
      canvas.addEventListener('pointerup', onUp)
      canvas.addEventListener('pointercancel', onCancel)

      // hover: the object under the pointer lifts a little and its clue brightens; the cursor shows it can be tapped
      let hovered = null
      const hov = {}
      const hitMemory = (e) => {
        const rect = canvas.getBoundingClientRect()
        pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
        raycaster.setFromCamera(pointer, camera)
        for (const hit of raycaster.intersectObjects(scene.children, true)) {
          let o = hit.object
          while (o) {
            if (!o.visible) break
            if (o.userData.memoryId) return o.userData.memoryId
            o = o.parent
          }
        }
        return null
      }
      const onMove = (e) => {
        hovered = hitMemory(e)
        canvas.style.cursor = hovered ? 'pointer' : 'default'
      }
      const onLeave = () => {
        hovered = null
        canvas.style.cursor = 'default'
      }
      canvas.addEventListener('pointermove', onMove)
      canvas.addEventListener('pointerleave', onLeave)

      // a tree beside the college, whose leaves flutter
      const tree = buildTree(mats)
      tree.group.position.copy(pageToWorld('left', 218, 152))
      tree.group.scale.setScalar(S)
      leftObjects.add(tree.group)

      // the phone's lock screen and the laptop's screen repaint themselves while the spread is open
      const phoneScreen = screenCanvas(256, 512, drawPhoneScreen)
      const laptopScreen = screenCanvas(320, 200, drawLaptopScreen)
      mats.phoneLock.map.dispose()
      mats.phoneLock.map = phoneScreen.texture
      mats.laptopScreen.map.dispose()
      mats.laptopScreen.map = laptopScreen.texture

      // a heading in front of each object, drawn flat on the page
      const labelRes = []
      for (const m of MEMORIES) {
        const lab = labelTexture(m.label)
        const mat = new THREE.MeshBasicMaterial({ map: lab.texture, transparent: true, depthWrite: false })
        const label = new THREE.Mesh(new THREE.PlaneGeometry(lab.width, lab.height), mat)
        label.rotation.x = -Math.PI / 2
        label.position.copy(pageToWorld(m.page, m.labelAt[0], m.labelAt[1]))
        label.position.y = 0.08 // above the meadow and the low foot of the mountains
        ;(m.page === 'left' ? leftObjects : rightObjects).add(label)
        labelRes.push(lab.texture, mat)
      }

      // mountains across the top of each page, and a wooden sign on posts above them
      for (const [page, group] of [['left', leftObjects], ['right', rightObjects]]) {
        const mountains = buildMountains(page)
        mountains.position.y = 0.0008 // standing on the same ground as the meadow
        group.add(mountains)
      }
      // a meadow across each page: grass, a leaping fish in the pond, orchids and butterflies
      const meadows = []
      for (const [page, group] of [['left', leftObjects], ['right', rightObjects]]) {
        const meadow = buildMeadow(page)
        group.add(meadow.group)
        meadows.push(meadow)
      }
      const { group: sign, posts } = buildTitleSign('CORE MEMORIES OF 2026', -0.68)
      book.add(sign)
      for (const p of posts) book.add(p)

      // the objects that can be tapped, by memory id
      // each object's group and its size relative to S (the hover growth is applied on top of this)
      const objs = {
        puppy: { obj: puppy.group, k: 1 },
        college: { obj: college, k: 1 },
        iphone: { obj: phone, k: 1.6 },
        laptop: { obj: laptop, k: 1 },
        love: { obj: heart.group, k: 1 },
      }

      // animation: the flips, the shift and the camera all tween with the same easing
      const start = performance.now()
      const frame = (now) => {
        const t = (now - start) / 1000
        const goal = targets()
        for (const k of Object.keys(goal)) {
          const slot = tw[k]
          if (goal[k] !== slot.to) {
            slot.from = slot.value
            slot.to = goal[k]
            slot.t0 = t
          }
          const p = Math.min(1, (t - slot.t0) / DUR)
          slot.value = slot.from + (slot.to - slot.from) * ease(p)
        }
        const a = tw.a.value
        const b = tw.b.value
        // each leaf rises a little as it turns, and a turned leaf sits above the one under it
        leafA.rotation.z = a
        leafB.rotation.z = b
        leafA.position.y = 0.004 + 0.004 * (a / Math.PI) + Math.sin(a) * 0.03
        leafB.position.y = 0.002 + 0.012 * (b / Math.PI) + Math.sin(b) * 0.03
        book.position.x = tw.shift.value
        // objects on the pages only show when the spread is open; closed, they lie under the cover
        const open = a > Math.PI / 2 && b < Math.PI / 2
        leftObjects.visible = open
        rightObjects.visible = open
        trail.visible = open
        gutter.visible = open
        sign.visible = open
        for (const p of posts) p.visible = open

        // camera: a fixed angle above the table, aimed at the page in view
        const { aspect } = camera
        const needW = aspect < 0.9 ? W + 0.35 : 2 * W + 0.6
        const dW = (needW / 2) / (Math.tan((FOV * Math.PI) / 360) * aspect)
        const dH = (2.5 / 2) / Math.tan((FOV * Math.PI) / 360)
        const dist = Math.max(dW, dH) * D
        const target = new THREE.Vector3(tw.cx.value, 0, 0)
        camera.position.copy(target).addScaledVector(CAM_DIR, dist)
        camera.lookAt(target)

        // puppy's tail, heart, rings and snow
        // Yuki's tail wags side to side, swinging across his body
        puppy.tail.rotation.y = Math.sin(t * 6) * 0.5
        tree.update(t)
        // the screens only repaint while the spread is open, when they can be seen
        if (open) {
          for (const m of meadows) m.update(t)
          phoneScreen.paint(t)
          laptopScreen.paint(t)
        }        heart.heart.rotation.y = t * 0.5
        heart.group.position.y = 0.45 + Math.sin(t * 1.4) * 0.03
        // hover eases each object up slightly, and brightens its faint clue ring
        for (const m of MEMORIES) {
          const id = m.id
          hov[id] = (hov[id] || 0) + ((hovered === id ? 1 : 0) - (hov[id] || 0)) * 0.15
          const o = objs[id]
          if (o) o.obj.scale.setScalar(S * o.k * (1 + 0.15 * hov[id]))
        }
        renderer.render(scene, camera)
      }
      renderer.setAnimationLoop(frame)

      return () => {
        renderer.setAnimationLoop(null)
        observer.disconnect()
        canvas.removeEventListener('pointerdown', onDown)
        canvas.removeEventListener('pointerup', onUp)
        canvas.removeEventListener('pointercancel', onCancel)
        canvas.removeEventListener('pointermove', onMove)
        canvas.removeEventListener('pointerleave', onLeave)
        scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose()
        })
        for (const m of Object.values(mats)) {
          if (m.map) m.map.dispose()
          m.dispose()
        }
        for (const m of [velvetLeft, velvetRight, coverFront, coverBack]) {
          if (m.map) m.map.dispose()
          if (m.bumpMap) m.bumpMap.dispose()
          m.dispose()
        }
        woodTex.dispose()
        dotMat.dispose()
        gutterMat.dispose()
        gutterTex.dispose()
        for (const r of labelRes) r.dispose()
        for (const r of (sign.userData.disposeList || [])) r.dispose()
        for (const p of posts) p.geometry.dispose()
        for (const m of meadows) m.dispose()
        gravelL.dispose()
        gravelR.dispose()
        pmrem.dispose()
        renderer.dispose()
        canvas.remove()
      }
    }
  }, [])


  return <div className="card-table" ref={hostRef} />
}
