import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  BoxGeometry,
  Points,
  PointsMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Uint8BufferAttribute,
  Bone,
  type Color,
} from "three"
import { outermost } from "./framing"
import { fetchPack, interleave, toLinear } from "./pack"
import type { Scene } from "./scene"

interface Courier {
  scale: number
  parents: number[]
  rest: [number, number, number][]
}
interface Replay {
  frames: number
  bones: number
  versions: number
  /** x, z, width, depth and height of an obstacle. */
  box: [number, number, number, number, number] | null
}

/** Undo the packing: differences between frames, low bytes first and high bytes after. */
function unpackMotion(bytes: Uint8Array, channels: number, frames: number) {
  const half = bytes.length / 2
  const out = new Float32Array(channels * frames)
  for (let channel = 0; channel < channels; channel++) {
    let value = 0
    for (let frame = 0; frame < frames; frame++) {
      const at = channel * frames + frame
      value += (((bytes[at] ?? 0) | ((bytes[half + at] ?? 0) << 8)) << 16) >> 16
      value = (value << 16) >> 16
      out[frame * channels + channel] = value / 8000
    }
  }
  return out
}

/** Whatever sinks below the floor turns the colour of the line, so a slip is easy to see. */
function markSunken(material: MeshStandardMaterial, color: Color) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms["uSunken"] = { value: color }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vHeight;")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvHeight = (modelMatrix * vec4(transformed, 1.0)).y;",
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vHeight;\nuniform vec3 uSunken;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "if (vHeight < -0.006) { diffuseColor.rgb = uSunken; totalEmissiveRadiance += uSunken * 0.6; }",
      )
  }
}

export async function loadFigure(
  replay: string,
  sunken: Color,
  eye: Scene["eye"],
  target: Scene["target"],
): Promise<Scene> {
  const [body, motion] = await Promise.all([
    fetchPack<Courier>("/games/courier.bin"),
    fetchPack<Replay>(`/games/replays/${replay}.bin`),
  ])
  const { frames, bones, versions, box } = motion.head
  const geometry = new BufferGeometry()
  const colors = interleave(body.u8("color"), 3, 1 / 255, toLinear)
  geometry.setAttribute(
    "position",
    new BufferAttribute(interleave(body.i16("position"), 3, 1 / body.head.scale), 3),
  )
  geometry.setAttribute("normal", new BufferAttribute(interleave(body.i8("normal"), 3, 1 / 127), 3))
  geometry.setAttribute("color", new BufferAttribute(colors, 3))
  const four = (name: string) => {
    const three = interleave(body.u8(name), 3)
    const out = new Uint8Array((three.length / 3) * 4)
    for (let i = 0; i < three.length; i++) out[Math.floor(i / 3) * 4 + (i % 3)] = three[i] ?? 0
    return out
  }
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(four("bone"), 4))
  geometry.setAttribute("skinWeight", new Uint8BufferAttribute(four("weight"), 4, true))
  geometry.setIndex(new BufferAttribute(body.u16("index"), 1))

  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    side: DoubleSide,
  })
  markSunken(material, sunken)
  const skeleton = new Skeleton(Array.from({ length: bones }, () => new Bone()))
  // The replay already holds finished matrices, so there is nothing left to compute.
  skeleton.update = () => {
    // Nothing to do.
  }
  const mesh = new SkinnedMesh(geometry, material)
  mesh.bindMode = "detached"
  mesh.bind(skeleton, new Matrix4())
  mesh.frustumCulled = false
  mesh.castShadow = true

  const motions = Array.from({ length: versions }, (_, version) =>
    unpackMotion(motion.u8(`motion${String(version)}`), bones * 12, frames),
  )
  const roots = motion.i16("root0")
  const travel = (frame: number) => {
    const low = Math.min(Math.floor(frame), frames - 1)
    const high = Math.min(low + 1, frames - 1)
    const at = (axis: number) => {
      const from = (roots[low * 3 + axis] ?? 0) / 1500
      const to = (roots[high * 3 + axis] ?? 0) / 1500
      return from + (to - from) * (frame - low)
    }
    return [at(0), at(1), at(2)] as const
  }

  /** The figure's outermost points at every other frame, in every version, as the card skins them. */
  const outline = () => {
    const { position, skinIndex, skinWeight } = geometry.attributes
    if (position === undefined || skinIndex === undefined || skinWeight === undefined) return []
    const limbs = Array.from({ length: bones }, (): number[] => [])
    for (let i = 0; i < position.count; i++) limbs[skinIndex.getX(i)]?.push(i)
    const points = limbs.flatMap((limb) => outermost(position.array, limb))
    const steps = Math.ceil((frames - 1) / 2) + 1
    return Array.from({ length: steps }, (_, step) => {
      const frame = Math.round((step / (steps - 1)) * (frames - 1))
      const out = new Float32Array(points.length * versions * 3)
      let at = 0
      for (const data of motions)
        for (const i of points) {
          const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
          for (let slot = 0; slot < 3; slot++) {
            const weight = skinWeight.getComponent(i, slot)
            const from = (frame * bones + skinIndex.getComponent(i, slot)) * 12
            for (let axis = 0; axis < 3; axis++) {
              const m = (column: number) => data[from + column * 3 + axis] ?? 0
              out[at + axis] =
                (out[at + axis] ?? 0) + weight * (m(0) * x + m(1) * y + m(2) * z + m(3))
            }
          }
          at += 3
        }
      return out
    })
  }

  const { parents, rest } = body.head
  const links = new Float32Array(parents.length * 6)
  const linkGeometry = new BufferGeometry()
  const linkPoints = new BufferAttribute(links, 3)
  linkGeometry.setAttribute("position", linkPoints)
  const bonesMaterial = new LineBasicMaterial({ depthTest: false, transparent: true })
  const jointsMaterial = new PointsMaterial({
    depthTest: false,
    transparent: true,
    size: 9,
    sizeAttenuation: false,
  })
  const pivots = new Group()
  for (const part of [
    new LineSegments(linkGeometry, bonesMaterial),
    new Points(linkGeometry, jointsMaterial),
  ]) {
    part.renderOrder = 5
    part.frustumCulled = false
    pivots.add(part)
  }
  pivots.visible = false

  const object = new Group()
  const runner = new Group()
  runner.add(mesh, pivots)
  object.add(runner)
  const obstacle = new MeshStandardMaterial({ roughness: 0.9 })
  if (box !== null) {
    const [x, z, width, depth, height] = box
    const rail = new Mesh(new BoxGeometry(width, height, depth), obstacle)
    rail.position.set(x, height / 2, z)
    rail.castShadow = true
    rail.receiveShadow = true
    object.add(rail)
  }

  const matrices = new Float32Array(bones * 16)
  /** Where a joint is now: its place at rest, moved by its bone. Hidden bones have no size. */
  const joint = (bone: number, out: number) => {
    const [x, y, z] = rest[bone] ?? [0, 0, 0]
    for (let axis = 0; axis < 3; axis++) {
      const m = (column: number) => matrices[bone * 16 + column * 4 + axis] ?? 0
      links[out + axis] = m(0) * x + m(1) * y + m(2) * z + m(3)
    }
  }
  const sized = (bone: number) =>
    Math.abs(matrices[bone * 16] ?? 0) +
      Math.abs(matrices[bone * 16 + 1] ?? 0) +
      Math.abs(matrices[bone * 16 + 2] ?? 0) >
    0.1
  return {
    object,
    frames,
    outline: outline(),
    eye,
    target,
    travel,
    show(version, frame) {
      const data = motions[version]
      if (data === undefined) return
      const low = Math.min(Math.floor(frame), frames - 1)
      const high = Math.min(low + 1, frames - 1)
      const mix = frame - low
      for (let bone = 0; bone < bones; bone++)
        for (let row = 0; row < 3; row++)
          for (let column = 0; column < 4; column++) {
            const at = bone * 12 + column * 3 + row
            const from = data[low * bones * 12 + at] ?? 0
            const to = data[high * bones * 12 + at] ?? 0
            matrices[bone * 16 + column * 4 + row] = from + (to - from) * mix
          }
      for (let bone = 0; bone < bones; bone++) matrices[bone * 16 + 15] = 1
      skeleton.boneMatrices?.set(matrices)
      if (skeleton.boneTexture !== null) skeleton.boneTexture.needsUpdate = true
      const [x, , z] = travel(frame)
      runner.position.set(x, 0, z)
      if (!pivots.visible) return
      for (const [bone, parent] of parents.entries()) {
        const from = parent < 0 || !sized(bone) ? 0 : parent
        joint(sized(bone) ? bone : 0, bone * 6)
        joint(from, bone * 6 + 3)
      }
      linkPoints.needsUpdate = true
    },
    inspect(on) {
      pivots.visible = on
      material.transparent = on
      material.opacity = on ? 0.28 : 1
      material.needsUpdate = true
    },
    paint({ ink, line, ground }) {
      bonesMaterial.color.copy(ink)
      jointsMaterial.color.copy(line)
      obstacle.color.copy(ground)
    },
  }
}
