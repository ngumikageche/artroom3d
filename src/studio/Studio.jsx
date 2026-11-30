/**
 * The studio: a 3D room the visitor walks around, with the shop's works on its walls.
 *
 * Loaded only in the browser, after the page is drawn (pages/Home.jsx), so the server never runs
 * three.js and a page without the studio never downloads it. Receives:
 *
 *   works       product cards (shared/cards.mjs) with a photograph, best first; the first ten hang
 *   categories  the shop's categories (catalog.mjs categoryView), for a work's collection link
 *   onAdd       puts a card in the basket
 *
 * Drag to look around, tap the floor to walk, tap a work to open it: the panel gives its artist,
 * medium, size and price, Add to cart, the work's own page and its collection. The colour wheel on
 * the left wall opens the Colour Journal.
 */
import * as THREE from 'three'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl } from '@react-three/drei'
import { useRouter } from '../app/router.jsx'
import { useShop } from '../app/shop.jsx'
import { buildBlogLink, buildCategoryLink } from '../shared/routes.mjs'
import { JOURNAL_BOARD, JOURNAL_SLOT, SLOTS, WALL_Z } from './art.js'
import { Fallback } from './Fallback.jsx'
import { Board, Painting, ROOM, Room } from './Room.jsx'
import './studio.css'

const { ACTION } = CameraControlsImpl
const FOV = 60
const EYE = 1.65
const HOME = { pos: [0, EYE, 2.6], at: [0, 2.6, WALL_Z] }
const PANEL_PX = 380 // the panel beside the work on a wide studio
const SHEET = 0.5 // the panel's share of the height on a phone
const v = () => new THREE.Vector3()
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

/** Cloudinary lets other sites draw its pictures on a canvas; a smaller copy loads faster on a phone. */
export function textureUrl(src = '') {
  return /^https:\/\/res\.cloudinary\.com\/.+\/upload\//.test(src) ? src.replace('/upload/', '/upload/w_1024,c_limit,q_auto/') : src
}

// The controls orbit a target kept 10 cm ahead of the camera, so dragging turns the head in place.
function lookFrom(c, pos, at, smooth = true) {
  const p = new THREE.Vector3(...pos)
  const t = new THREE.Vector3(...at).sub(p).normalize().multiplyScalar(0.1).add(p)
  return c.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, smooth)
}

// How far back a w x h area fills the free part of the view, with some margin.
function fit(w, h, margin, aspect, freeW = 1, freeH = 1) {
  const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  return Math.max((h * margin) / (2 * t * freeH), (w * margin) / (2 * t * aspect * freeW), 0.9)
}

function Scene({ controls, works, active, cat, onOpen, onWalk, onJournal }) {
  useEffect(() => {
    const c = controls.current
    c.azimuthRotateSpeed = c.polarRotateSpeed = -0.35 // drag the room like a photo sphere
    c.mouseButtons.wheel = ACTION.ZOOM
    c.mouseButtons.right = c.mouseButtons.middle = ACTION.NONE
    c.touches.two = ACTION.TOUCH_ZOOM
    c.touches.three = ACTION.NONE
    c.minZoom = 1
    c.maxZoom = 3
    c.minPolarAngle = 0.35
    c.maxPolarAngle = Math.PI - 0.35
    // An up-and-down swipe on a phone scrolls the page past the studio; sideways turns the head.
    if (c._domElement) c._domElement.style.touchAction = 'pan-y'
    lookFrom(c, HOME.pos, HOME.at, false)
  }, [controls])

  return (
    <>
      <CameraControls ref={controls} makeDefault smoothTime={0.55} />
      <ambientLight intensity={0.55} color="#ffe2c4" />
      <hemisphereLight args={['#dff0ff', '#4a2e18', 0.8]} />
      <pointLight position={[0, 2.2, WALL_Z + 0.9]} intensity={6} distance={7} decay={1.2} color="#f2fbff" />
      <pointLight position={[0, 4.4, -1]} intensity={7} distance={10} decay={1.2} color="#fff0d8" />
      <pointLight position={[0, 2.4, 2.2]} intensity={5} distance={8} decay={1.2} color="#ffe6c7" />
      <Suspense fallback={null}>
        <Room onWalk={onWalk} />
      </Suspense>
      {works.map((work) => {
        const props = { work, slot: work.slot, active: active?.id === work.id, dimmed: cat !== null && work.categoryId !== cat, onOpen }
        return (
          <Fallback key={work.id} fallback={<Board {...props} />}>
            <Suspense fallback={<Board {...props} />}>
              <Painting {...props} />
            </Suspense>
          </Fallback>
        )
      })}
      <Fallback fallback={<Board work={JOURNAL_BOARD} slot={JOURNAL_SLOT} onOpen={onJournal} />}>
        <Suspense fallback={null}>
          <Painting work={JOURNAL_BOARD} slot={JOURNAL_SLOT} onOpen={onJournal} />
        </Suspense>
      </Fallback>
    </>
  )
}

export default function Studio({ works = [], categories = [], onAdd }) {
  const shop = useShop()
  const router = useRouter()
  const box = useRef(null)
  const controls = useRef()
  const saved = useRef(null) // where the visitor stood before opening a work
  const [active, setActive] = useState(null)
  const [cat, setCat] = useState(null)
  const [visible, setVisible] = useState(true)

  const hung = useMemo(
    () =>
      works.slice(0, SLOTS.length).map((card, index) => ({
        ...card,
        label: card.medium || card.category?.name || '',
        texture: textureUrl(card.image?.src),
        slot: SLOTS[index],
      })),
    [works],
  )
  const chips = useMemo(() => {
    const seen = new Map()
    for (const work of hung) if (work.categoryId !== null && work.category?.name) seen.set(work.categoryId, work.category.name)
    return [...seen].map(([id, name]) => ({ id, name, count: hung.filter((work) => work.categoryId === id).length }))
  }, [hung])

  // Drawing stops while the studio is scrolled out of sight, to spare phone batteries.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  const view = () => ({ w: box.current.clientWidth, h: box.current.clientHeight })
  const wide = () => view().w > 760

  const open = useCallback(
    (work) => {
      const c = controls.current
      if (!saved.current) saved.current = { p: c.getPosition(v()), t: c.getTarget(v()), cat }
      const { w, h } = view()
      const aspect = w / h
      const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
      const freeW = wide() ? 1 - PANEL_PX / w : 1
      const freeH = wide() ? 1 : 1 - SHEET
      const { pos, w: sw, h: sh } = work.slot
      const d = Math.min(fit(sw, sh, 1.9, aspect, freeW, freeH), ROOM.front - 0.3 - pos[2])
      lookFrom(c, [pos[0], pos[1], pos[2] + d], pos)
      // Shift the view so the work sits beside the panel, not under it (camera-controls takes y as screen-down).
      if (wide()) c.setFocalOffset(d * t * aspect * (PANEL_PX / w), 0, 0, true)
      else c.setFocalOffset(0, d * t * SHEET, 0, true)
      setActive(work)
      setCat(work.categoryId)
    },
    [cat],
  )

  const back = useCallback(() => {
    const c = controls.current
    c.setFocalOffset(0, 0, 0, true)
    if (saved.current) {
      const { p, t, cat: before } = saved.current
      c.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, true)
      setCat(before)
      saved.current = null
    }
    setActive(null)
  }, [])

  const showCategory = (id) => {
    const c = controls.current
    c.setFocalOffset(0, 0, 0, true)
    saved.current = null
    setActive(null)
    setCat(id)
    if (id === null) return lookFrom(c, HOME.pos, HOME.at)
    const slots = hung.filter((work) => work.categoryId === id).map((work) => work.slot)
    const x0 = Math.min(...slots.map((s) => s.pos[0] - s.w / 2))
    const x1 = Math.max(...slots.map((s) => s.pos[0] + s.w / 2))
    const y0 = Math.min(...slots.map((s) => s.pos[1] - s.h / 2))
    const y1 = Math.max(...slots.map((s) => s.pos[1] + s.h / 2))
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
    const { w, h } = view()
    const d = Math.min(fit(x1 - x0, y1 - y0, 1.35, w / h), ROOM.front - 0.3 - WALL_Z)
    lookFrom(c, [cx, cy, WALL_Z + d], [cx, cy, WALL_Z])
  }

  const walk = useCallback((point) => {
    const c = controls.current
    const x = clamp(point.x, -1.7, 1.7) // the open floor between the desks and the drawers
    const z = clamp(point.z, WALL_Z + 1.8, ROOM.front - 0.4)
    const dir = c.getTarget(v()).sub(c.getPosition(v())).setY(0).normalize()
    c.setFocalOffset(0, 0, 0, true)
    saved.current = null
    setActive(null)
    c.setLookAt(x, EYE, z, x + dir.x * 0.1, EYE, z + dir.z * 0.1, true)
  }, [])

  const siblings = active ? hung.filter((work) => work.categoryId === active.categoryId) : []
  const step = (n) => open(siblings[(siblings.indexOf(active) + n + siblings.length) % siblings.length])

  useEffect(() => {
    const onKey = (event) => {
      if (!active) return
      if (event.key === 'Escape') back()
      if (event.key === 'ArrowRight') step(1)
      if (event.key === 'ArrowLeft') step(-1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const collection = active ? categories.find((category) => category.id === active.categoryId) : null
  const details = active ? [active.brandName, active.medium, active.dimensions].filter(Boolean).join(' · ') : ''

  return (
    <div className={active ? 'studio has-panel' : 'studio'} ref={box}>
      <Canvas camera={{ fov: FOV, position: HOME.pos, near: 0.05, far: 50 }} dpr={[1, 2]} frameloop={visible ? 'always' : 'never'}>
        <color attach="background" args={['#1a120c']} />
        <Scene
          controls={controls}
          works={hung}
          active={active}
          cat={cat}
          onOpen={open}
          onWalk={walk}
          onJournal={() => router.go(buildBlogLink())}
        />
      </Canvas>

      <p className="st-hint">Drag to look around · tap the floor to walk · tap a painting to open it</p>

      {chips.length ? (
        <nav className="st-chips" aria-label="Collections in the studio">
          <button type="button" aria-pressed={cat === null} onClick={() => showCategory(null)}>
            Whole room
          </button>
          {chips.map((chip) => (
            <button type="button" key={chip.id} aria-pressed={cat === chip.id} onClick={() => showCategory(chip.id)}>
              {chip.name} <span>{chip.count}</span>
            </button>
          ))}
        </nav>
      ) : null}

      {active ? (
        <aside className="st-panel" aria-label={active.name}>
          <button type="button" className="st-link" onClick={back}>
            ← Back to the room
          </button>
          {active.category?.name ? <p className="st-eyebrow">{active.category.name}</p> : null}
          <h2>{active.name}</h2>
          {details ? <p className="st-meta">{details}</p> : null}
          <p className="st-price">
            {active.priceText || 'Price on request'}
            {active.wasText ? <s>{active.wasText}</s> : null}
          </p>
          <div className="st-acts">
            {active.priceText && shop.canAdd(active) ? (
              <button type="button" className="btn btn-pine" onClick={() => onAdd(active)}>
                Add to cart
              </button>
            ) : null}
            <a className="btn btn-line" href={active.href}>
              See the work
            </a>
          </div>
          {siblings.length > 1 ? (
            <>
              <div className="st-pager">
                <button type="button" onClick={() => step(-1)} aria-label="Previous in this collection">
                  ‹
                </button>
                <span>
                  {siblings.indexOf(active) + 1} of {siblings.length} here
                </span>
                <button type="button" onClick={() => step(1)} aria-label="Next in this collection">
                  ›
                </button>
              </div>
              <div className="st-thumbs">
                {siblings.map((work) => (
                  <button type="button" key={work.id} aria-current={work.id === active.id} onClick={() => open(work)} aria-label={work.name}>
                    <img src={work.image.src} alt="" />
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {collection ? (
            <a className="st-cta" href={buildCategoryLink(collection)}>
              Open the {collection.name} collection →
            </a>
          ) : null}
        </aside>
      ) : null}
    </div>
  )
}
