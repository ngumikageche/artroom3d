import * as THREE from 'three'
import { useMemo, useRef, useState } from 'react'
import { useTexture, useCursor, Html } from '@react-three/drei'
import { WALL_Z } from './art'

export const ROOM = { half: 3, back: WALL_Z, front: 3.5, knee: 3, ridge: 6 }
const { half, back, front, knee, ridge } = ROOM
const depth = front - back
const slope = Math.hypot(half, ridge - knee)

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
}

// Wooden planks drawn once on a canvas; each surface gets a copy tiled to its size in metres.
function usePlanks(hue, sat, light) {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')
    const r = rng(hue * 7 + light)
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `hsl(${hue + r() * 6 - 3}, ${sat}%, ${light * (0.82 + r() * 0.3)}%)`
      g.fillRect(i * 51.2, 0, 51.2, 256)
      for (let k = 0; k < 40; k++) {
        g.fillStyle = `rgba(30,15,5,${r() * 0.12})`
        g.fillRect(i * 51.2 + r() * 51, 0, 1 + r() * 2, 256)
      }
      g.fillStyle = 'rgba(20,10,3,0.6)'
      g.fillRect(i * 51.2, 0, 2, 256)
    }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [hue, sat, light])
}

function tiled(tex, w, h, rotate = false) {
  const t = tex.clone()
  t.repeat.set(w / 1.2, h / 1.2)
  if (rotate) t.rotation = Math.PI / 2
  t.needsUpdate = true
  return t
}

function Box({ size, pos, color, rot }) {
  return (
    <mesh position={pos} rotation={rot}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  )
}

// Paint tubes, jars and books standing on a shelf or desk.
function Clutter({ from, to, y, z, count, seed, axis = 'x' }) {
  const items = useMemo(() => {
    const r = rng(seed)
    const colors = ['#c0392b', '#e67e22', '#f1c40f', '#2e86c1', '#27ae60', '#ecf0f1', '#8e44ad', '#d35400', '#16a085']
    return Array.from({ length: count }, (_, i) => {
      const along = from + ((to - from) * (i + r() * 0.6)) / count
      const h = 0.08 + r() * 0.2
      const p = axis === 'x' ? [along, y + h / 2, z + (r() - 0.5) * 0.12] : [z + (r() - 0.5) * 0.12, y + h / 2, along]
      return { p, h, w: 0.04 + r() * 0.05, c: colors[Math.floor(r() * colors.length)], round: r() > 0.5 }
    })
  }, [from, to, y, z, count, seed, axis])
  return items.map((it, i) => (
    <mesh key={i} position={it.p}>
      {it.round ? <cylinderGeometry args={[it.w / 2, it.w / 2, it.h, 10]} /> : <boxGeometry args={[it.w, it.h, it.w]} />}
      <meshStandardMaterial color={it.c} roughness={0.6} />
    </mesh>
  ))
}

function Shelves({ x, z0, z1, height, seed }) {
  const len = z1 - z0
  const zc = (z0 + z1) / 2
  const levels = [0.35, 0.75, 1.15, 1.55, 1.95]
  return (
    <group>
      <Box size={[0.4, height, 0.04]} pos={[x, height / 2, z0]} color="#6b4428" />
      <Box size={[0.4, height, 0.04]} pos={[x, height / 2, z1]} color="#6b4428" />
      {levels.map((y, i) => (
        <group key={y}>
          <Box size={[0.4, 0.03, len]} pos={[x, y, zc]} color="#7a5233" />
          <Clutter from={z0 + 0.05} to={z1 - 0.05} y={y + 0.015} z={x} count={14} seed={seed + i} axis="z" />
        </group>
      ))}
    </group>
  )
}

function Slope({ side, wood, beam }) {
  // side -1 = left roof, 1 = right roof; local x runs up the slope, local -y faces into the room
  const tex = useMemo(() => tiled(wood, slope, depth), [wood])
  const rafters = []
  for (let z = back + 0.3; z < front; z += 0.7) if (Math.abs(z + 2.2) > 0.8) rafters.push(z)
  return (
    <group position={[(side * half) / 2, (knee + ridge) / 2, (back + front) / 2]} rotation={[0, 0, -side * Math.PI / 4]}>
      <mesh>
        <boxGeometry args={[slope, 0.06, depth]} />
        <meshStandardMaterial map={tex} roughness={0.9} />
      </mesh>
      {rafters.map((z) => (
        <Box key={z} size={[slope, 0.16, 0.08]} pos={[0, -0.11, z - (back + front) / 2]} color={beam} />
      ))}
      <Box size={[1.25, 0.12, 1.55]} pos={[0.2 * -side, -0.07, -2.2 - (back + front) / 2]} color="#c99a63" />
      <mesh position={[0.2 * -side, -0.135, -2.2 - (back + front) / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.1, 1.4]} />
        <meshBasicMaterial color="#eef8ff" side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Gable({ z, map }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-half, 0).lineTo(half, 0).lineTo(half, knee).lineTo(0, ridge).lineTo(-half, knee).closePath()
    return new THREE.ShapeGeometry(s)
  }, [])
  const tex = useMemo(() => tiled(map, 1.2, 1.2), [map]) // shape UVs are already in metres
  return (
    <mesh geometry={geo} position={[0, 0, z]}>
      <meshStandardMaterial map={tex} roughness={0.9} side={THREE.DoubleSide} />
    </mesh>
  )
}

function Chair({ pos }) {
  const legs = [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]
  return (
    <group position={pos}>
      <Box size={[0.46, 0.05, 0.44]} pos={[0, 0.47, 0]} color="#e08a2c" />
      <Box size={[0.46, 0.36, 0.04]} pos={[0, 0.8, -0.22]} rot={[0.12, 0, 0]} color="#e08a2c" />
      {legs.map(([x, z]) => (
        <mesh key={x + ':' + z} position={[x, 0.235, z]}>
          <cylinderGeometry args={[0.012, 0.012, 0.47, 8]} />
          <meshStandardMaterial color="#9a9a9a" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

/** The size a w x h picture takes inside a slot, keeping its proportions. */
export function fitInSlot(slot, width, height) {
  const ratio = width > 0 && height > 0 ? width / height : slot.w / slot.h
  return ratio > slot.w / slot.h ? [slot.w, slot.w / ratio] : [slot.h * ratio, slot.h]
}

/**
 * One work on the wall: a frame and its picture, lit when pointed at or open.
 * `map` is null when the picture could not be loaded: the board stays, plain, and still opens.
 */
export function Board({ work, slot, map = null, size, dimmed, active, onOpen }) {
  const [w, h] = size || [slot.w, slot.h]
  const [hover, setHover] = useState(false)
  useCursor(hover)
  const lit = hover || active
  return (
    <group position={slot.pos} rotation={slot.rot}>
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[w + 0.07, h + 0.07, 0.05]} />
        <meshStandardMaterial color={lit ? '#f2c14e' : '#2e1d12'} emissive={lit ? '#7a5200' : '#000'} />
      </mesh>
      <mesh
        scale={hover ? 1.03 : 1}
        onPointerOver={(e) => (e.stopPropagation(), setHover(true))}
        onPointerOut={() => setHover(false)}
        onClick={(e) => {
          e.stopPropagation()
          if (e.delta < 6) setHover(false), onOpen(work)
        }}
      >
        <planeGeometry args={[w, h]} />
        {map ? (
          <meshBasicMaterial map={map} color={dimmed ? '#4a4a4a' : '#ffffff'} toneMapped={false} />
        ) : (
          <meshStandardMaterial color={dimmed ? '#5a5048' : '#e9dfcf'} />
        )}
      </mesh>
      {hover && !active && (
        <Html center position={[0, -h / 2 - 0.13, 0.02]} className="st-tag" pointerEvents="none">
          <b>{work.name}</b>
          {work.label ? ` · ${work.label}` : ''}
        </Html>
      )}
    </group>
  )
}

/** A work whose picture is loaded as a texture (suspends while it loads, throws if it cannot). */
export function Painting(props) {
  const tex = useTexture(props.work.texture)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8 // stays sharp on side walls seen at an angle
  return <Board {...props} map={tex} size={fitInSlot(props.slot, tex.image?.width, tex.image?.height)} />
}

const stop = (e) => e.stopPropagation()

export function Room({ onWalk }) {
  const wall = usePlanks(26, 38, 30)
  const floorWood = usePlanks(30, 22, 34)
  const roof = usePlanks(28, 42, 36)
  const [rug, glass] = useTexture(['/art/rug.jpg', '/art/window.jpg'])
  rug.colorSpace = glass.colorSpace = THREE.SRGBColorSpace
  const floorTex = useMemo(() => tiled(floorWood, half * 2, depth), [floorWood])
  const kneeTex = useMemo(() => tiled(wall, depth, knee), [wall])
  const ring = useRef()

  return (
    <group>
      {/* floor: tap to walk there */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, (back + front) / 2]}
        onPointerMove={(e) => ring.current.position.set(e.point.x, 0.012, e.point.z)}
        onPointerOver={() => (ring.current.visible = true)}
        onPointerOut={() => (ring.current.visible = false)}
        onClick={(e) => e.delta < 6 && onWalk(e.point)}
      >
        <planeGeometry args={[half * 2, depth]} />
        <meshStandardMaterial map={floorTex} roughness={0.85} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.16, 0.2, 40]} />
        <meshBasicMaterial color="#fff" transparent opacity={0.7} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.05, 0.006, 0.7]}>
        <planeGeometry args={[1.9, 2.6]} />
        <meshStandardMaterial map={rug} roughness={1} />
      </mesh>

      {/* everything below blocks the floor behind it, so a tap on furniture never walks through it */}
      <group onClick={stop} onPointerMove={stop}>
      {/* walls and roof */}
      <Gable z={back} map={wall} />
      <Gable z={front} map={wall} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * half, knee / 2, (back + front) / 2]} rotation={[0, -s * Math.PI / 2, 0]}>
          <planeGeometry args={[depth, knee]} />
          <meshStandardMaterial map={kneeTex} roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Slope side={-1} wood={roof} beam="#5c3b22" />
      <Slope side={1} wood={roof} beam="#5c3b22" />
      <Box size={[0.2, 0.25, depth]} pos={[0, ridge - 0.12, (back + front) / 2]} color="#5c3b22" />

      {/* window over the desk */}
      <Box size={[2.05, 1.78, 0.06]} pos={[0, 2.01, back + 0.03]} color="#6e4a2c" />
      <mesh position={[0, 2.01, back + 0.065]}>
        <planeGeometry args={[1.85, 1.58]} />
        <meshBasicMaterial map={glass} toneMapped={false} />
      </mesh>
      <Box size={[2.2, 0.05, 0.2]} pos={[0, 1.2, back + 0.1]} color="#7a5233" />
      <Clutter from={-0.9} to={0.9} y={1.225} z={back + 0.1} count={26} seed={3} />

      {/* back desk, chair, storage */}
      <Box size={[3.6, 0.06, 0.75]} pos={[0.45, 0.85, back + 0.4]} color="#7a5233" />
      {[-1.25, 2.15].map((x) => (
        <Box key={x} size={[0.06, 0.82, 0.7]} pos={[x, 0.41, back + 0.4]} color="#5c3b22" />
      ))}
      <Clutter from={-1.1} to={1.2} y={0.88} z={back + 0.5} count={18} seed={9} />
      <Chair pos={[0.1, 0, back + 1.2]} />
      <Box size={[0.55, 0.32, 0.45]} pos={[1.7, 0.16, back + 0.35]} color="#8d9296" />
      <Box size={[0.55, 0.32, 0.45]} pos={[1.7, 0.49, back + 0.35]} color="#9aa0a4" />

      {/* left wall: shelves and the long desk */}
      <Shelves x={-half + 0.2} z0={back + 0.05} z1={back + 1.2} height={2.3} seed={11} />
      <Box size={[0.85, 0.06, 2.8]} pos={[-half + 0.43, 0.85, -0.7]} color="#8a5a35" />
      <Box size={[0.75, 0.8, 1.1]} pos={[-half + 0.4, 0.41, 0.1]} color="#7a4e2d" />
      {[0.18, 0.42, 0.66].map((y) => (
        <Box key={y} size={[0.02, 0.2, 1.0]} pos={[-half + 0.78, y, 0.1]} color="#5c3b22" />
      ))}
      <Box size={[0.5, 0.005, 0.7]} pos={[-half + 0.45, 0.885, -1.2]} color="#f3efe6" />
      <Clutter from={-1.9} to={-0.3} y={0.88} z={-half + 0.25} count={10} seed={21} axis="z" />

      {/* right wall: shelves and red drawers */}
      <Shelves x={half - 0.2} z0={back + 0.05} z1={back + 1.1} height={2.1} seed={31} />
      <Box size={[0.55, 1.0, 1.8]} pos={[half - 0.28, 0.5, -0.6]} color="#c23b22" />
      {[0.15, 0.31, 0.47, 0.63, 0.79, 0.95].map((y) => (
        <Box key={y} size={[0.01, 0.015, 1.7]} pos={[half - 0.56, y, -0.6]} color="#5a140a" />
      ))}

      {/* front wall door */}
      <Box size={[1.0, 2.1, 0.06]} pos={[0, 1.05, front - 0.03]} color="#5b3a22" />
      </group>
    </group>
  )
}
