import * as THREE from 'three'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl, Loader } from '@react-three/drei'
import { ART, CATEGORIES, JOURNAL_BOARD, WALL_Z } from './art'
import { Painting, ROOM, Room } from './Room'
import { JournalList, JournalPost } from './Journal'

const { ACTION } = CameraControlsImpl
const FOV = 60
const EYE = 1.65
const HOME = { pos: [0, EYE, 2.6], at: [0, 2.6, WALL_Z] }
const PANEL_PX = 380 // right-hand panel on wide screens
const SHEET = 0.45 // bottom sheet share of the height on phones
const v = () => new THREE.Vector3()
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const wide = () => innerWidth > 760

// Pages live in the URL hash (#/journal/<slug>, #/collection/<name>) so links can be shared
// and the phone's back button closes a page instead of leaving the site.
const go = (path) => (location.hash = path)
function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const onChange = () => setHash(location.hash)
    addEventListener('hashchange', onChange)
    return () => removeEventListener('hashchange', onChange)
  }, [])
  return decodeURIComponent(hash.replace(/^#\/?/, '')).split('/')
}

// The controls orbit a target kept 10 cm ahead of the camera, so dragging turns the head in place.
function lookFrom(c, pos, at, smooth = true) {
  const p = new THREE.Vector3(...pos)
  const t = new THREE.Vector3(...at).sub(p).normalize().multiplyScalar(0.1).add(p)
  return c.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, smooth)
}

// Distance at which a w x h area fills the free part of the screen with some margin.
function fit(w, h, margin, freeW = 1, freeH = 1) {
  const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  return Math.max((h * margin) / (2 * t * freeH), (w * margin) / (2 * t * (innerWidth / innerHeight) * freeW), 0.9)
}

function Scene({ controls, active, cat, onOpen, onWalk, onJournal }) {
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
        {ART.map((a) => (
          <Painting key={a.id} art={a} active={active?.id === a.id} dimmed={!!cat && a.category !== cat} onOpen={onOpen} />
        ))}
        <Painting art={JOURNAL_BOARD} onOpen={onJournal} />
      </Suspense>
    </>
  )
}

function CategoryPage({ name, onClose, onPick }) {
  const list = ART.filter((a) => a.category === name)
  return (
    <section className="page" role="dialog" aria-modal="true" aria-label={name}>
      <button className="link" onClick={onClose} autoFocus>
        ← Back to the studio
      </button>
      <h2>{name}</h2>
      <p className="muted">
        {list.length} works · this is where the real category page goes (prices, sizes, enquire or buy)
      </p>
      <div className="grid">
        {list.map((a) => (
          <button key={a.id} className="card" onClick={() => onPick(a)}>
            <img src={a.src} alt="" />
            <span>{a.title}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

export default function App() {
  const controls = useRef()
  const saved = useRef(null) // where the visitor stood before opening a painting
  const [active, setActive] = useState(null)
  const [cat, setCat] = useState(null)
  const [section, arg] = useRoute()
  const page = section === 'collection' && CATEGORIES.includes(arg) ? arg : null
  const overlay = page || section === 'journal'

  const open = useCallback((a) => {
    const c = controls.current
    if (!saved.current) saved.current = { p: c.getPosition(v()), t: c.getTarget(v()), cat }
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const freeW = wide() ? 1 - PANEL_PX / innerWidth : 1
    const freeH = wide() ? 1 : 1 - SHEET
    const d = Math.min(fit(a.w, a.h, 1.9, freeW, freeH), ROOM.front - 0.3 - a.pos[2])
    lookFrom(c, [a.pos[0], a.pos[1], a.pos[2] + d], a.pos)
    // shift the view so the painting sits beside the panel, not under it
    if (wide()) c.setFocalOffset(d * t * (innerWidth / innerHeight) * (PANEL_PX / innerWidth), 0, 0, true)
    else c.setFocalOffset(0, d * t * SHEET, 0, true) // camera-controls takes y as screen-down
    setActive(a)
    setCat(a.category)
  }, [cat])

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

  const showCategory = (name) => {
    const c = controls.current
    c.setFocalOffset(0, 0, 0, true)
    saved.current = null
    setActive(null)
    setCat(name)
    if (!name) return lookFrom(c, HOME.pos, HOME.at)
    const list = ART.filter((a) => a.category === name)
    const x0 = Math.min(...list.map((a) => a.pos[0] - a.w / 2))
    const x1 = Math.max(...list.map((a) => a.pos[0] + a.w / 2))
    const y0 = Math.min(...list.map((a) => a.pos[1] - a.h / 2))
    const y1 = Math.max(...list.map((a) => a.pos[1] + a.h / 2))
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
    const d = Math.min(fit(x1 - x0, y1 - y0, 1.35, 1, wide() ? 1 : 0.8), ROOM.front - 0.3 - WALL_Z)
    lookFrom(c, [cx, cy, WALL_Z + d], [cx, cy, WALL_Z])
  }

  const walk = useCallback((point) => {
    const c = controls.current
    const x = clamp(point.x, -1.7, 1.7) // open floor between the desks and drawers
    const z = clamp(point.z, WALL_Z + 1.8, ROOM.front - 0.4)
    const dir = c.getTarget(v()).sub(c.getPosition(v())).setY(0).normalize()
    c.setFocalOffset(0, 0, 0, true)
    saved.current = null
    setActive(null)
    c.setLookAt(x, EYE, z, x + dir.x * 0.1, EYE, z + dir.z * 0.1, true)
  }, [])

  const step = (n) => {
    const list = ART.filter((a) => a.category === active.category)
    open(list[(list.indexOf(active) + n + list.length) % list.length])
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') overlay ? go('/') : active && back()
      if (active && !overlay && e.key === 'ArrowRight') step(1)
      if (active && !overlay && e.key === 'ArrowLeft') step(-1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const siblings = active ? ART.filter((a) => a.category === active.category) : []

  return (
    <div className={active ? 'app has-panel' : 'app'}>
      {/* the room stops drawing while a page covers it, to spare phone batteries */}
      <Canvas camera={{ fov: FOV, position: HOME.pos, near: 0.05, far: 50 }} dpr={[1, 2]} frameloop={overlay ? 'never' : 'always'}>
        <color attach="background" args={['#1a120c']} />
        <Scene controls={controls} active={active} cat={cat} onOpen={open} onWalk={walk} onJournal={() => go('/journal')} />
      </Canvas>
      <Loader />

      <header className="top">
        <div>
          <h1>Kizazi</h1>
          <p>Drag to look around · tap the floor to walk · tap a painting to open it</p>
        </div>
        <a className="journal-link" href="#/journal">
          Colour Journal
        </a>
      </header>

      <nav className="chips" aria-label="Categories">
        <button aria-pressed={!cat} onClick={() => showCategory(null)}>
          Whole room
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} aria-pressed={cat === c} onClick={() => showCategory(c)}>
            {c} <span>{ART.filter((a) => a.category === c).length}</span>
          </button>
        ))}
      </nav>

      {active && (
        <aside className="panel" aria-label={active.title}>
          <button className="link" onClick={back}>
            ← Back to the room
          </button>
          <p className="eyebrow">{active.category}</p>
          <h2>{active.title}</h2>
          <p className="muted">Sample details · acrylic on canvas · price on request</p>
          <div className="pager">
            <button onClick={() => step(-1)} aria-label="Previous in this category">‹</button>
            <span>
              {siblings.indexOf(active) + 1} of {siblings.length}
            </span>
            <button onClick={() => step(1)} aria-label="Next in this category">›</button>
          </div>
          <div className="thumbs">
            {siblings.map((a) => (
              <button key={a.id} aria-current={a === active} onClick={() => open(a)} aria-label={a.title}>
                <img src={a.src} alt="" />
              </button>
            ))}
          </div>
          <a className="cta" href={`#/collection/${encodeURIComponent(active.category)}`}>
            Open the {active.category} collection →
          </a>
        </aside>
      )}

      {page && <CategoryPage name={page} onClose={() => go('/')} onPick={(a) => (go('/'), open(a))} />}
      {section === 'journal' && (arg ? <JournalPost key={arg} slug={arg} /> : <JournalList />)}
    </div>
  )
}
