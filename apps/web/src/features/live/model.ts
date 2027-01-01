import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  TextureLoader,
  type Material,
} from "three"
import { outermost } from "./framing"
import { fetchPack, interleave, toLinear } from "./pack"
import type { Scene } from "./scene"

interface Parts {
  scale: number
  parts: { label: string; solid: number; triangles: number }[]
}

/** How much open sky each corner sees is part of the model. It dims only the light from the sky. */
const SKY = ["#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= vSky;"]

/** One prop, with every version and level of detail it has had. */
export async function loadModel(
  name: string,
  levels: number,
  eye: Scene["eye"],
  target: Scene["target"],
): Promise<Scene> {
  const pack = await fetchPack<Parts>(`/games/${name}.bin`)
  const time = { value: 0 }
  const leafy = pack.head.parts.some(({ solid }, i) => solid < pack.u16("index" + String(i)).length)
  const needles = leafy ? await new TextureLoader().loadAsync("/games/needles.webp") : null
  if (needles !== null) {
    needles.flipY = false
    needles.anisotropy = 8
  }
  const patch = (material: Material, leaf: boolean) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms["uTime"] = time
      shader.uniforms["tNeedles"] = { value: needles }
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float sky;\nvarying float vSky;\nvarying vec2 vCard;\nuniform float uTime;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvSky = sky; vCard = uv;" +
            (leafy
              ? "float sway = pow(max(position.y, 0.0) / 9.0, 1.6); transformed.x += sway * 0.14 * (sin(uTime * 1.3) + 0.4 * sin(uTime * 2.9 + position.z));" +
                (leaf
                  ? "transformed.y += 0.025 * sin(uTime * 3.7 + position.x * 2.0 + position.z * 3.0);"
                  : "")
              : ""),
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying float vSky;\nvarying vec2 vCard;\nuniform sampler2D tNeedles;",
        )
        .replace("#include <aomap_fragment>", SKY.join("\n"))
        .replace(
          "#include <alphatest_fragment>",
          leaf
            ? "if (texture2D(tNeedles, vec2(vCard.x, vCard.y * 0.5)).r < 0.5) discard;\n" +
                (material instanceof MeshStandardMaterial
                  ? "diffuseColor.rgb *= 1.6 * texture2D(tNeedles, vec2(vCard.x, 0.5 + vCard.y * 0.5)).g;"
                  : "")
            : "",
        )
    }
  }
  const solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
  const leaf = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide })
  const leafShadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide })
  patch(solid, false)
  patch(leaf, true)
  patch(leafShadow, true)

  const object = new Group()
  const edge: number[] = []
  const meshes = pack.head.parts.map((part, index) => {
    const id = String(index)
    const geometry = new BufferGeometry()
    const colors = interleave(pack.u8("color" + id), 4, 1 / 255)
    const count = colors.length / 4
    const sky = new Float32Array(count)
    const rgb = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      sky[i] = colors[i * 4 + 3] ?? 1
      for (let c = 0; c < 3; c++) rgb[i * 3 + c] = toLinear(colors[i * 4 + c] ?? 0)
    }
    const points = interleave(pack.i16("position" + id), 3, 1 / pack.head.scale)
    for (const i of outermost(points, [...sky.keys()])) {
      const [x = 0, y = 0, z = 0] = points.subarray(i * 3)
      // The wind moves the top of a tree this far to each side.
      const sway = leafy ? 0.2 * (Math.max(y, 0) / 9) ** 1.6 : 0
      edge.push(x - sway, y, z, x + sway, y, z)
    }
    geometry.setAttribute("position", new BufferAttribute(points, 3))
    geometry.setAttribute(
      "normal",
      new BufferAttribute(interleave(pack.i8("normal" + id), 3, 1 / 127), 3),
    )
    geometry.setAttribute(
      "uv",
      new BufferAttribute(interleave(pack.i16("uv" + id), 2, 1 / 1024), 2),
    )
    geometry.setAttribute("color", new BufferAttribute(rgb, 3))
    geometry.setAttribute("sky", new BufferAttribute(sky, 1))
    const indices = pack.u16("index" + id)
    geometry.setIndex(new BufferAttribute(indices, 1))
    const group = new Group()
    for (const [start, length, material] of [
      [0, part.solid, solid],
      [part.solid, indices.length - part.solid, leaf],
    ] as const) {
      if (length === 0) continue
      const half = geometry.clone()
      half.setDrawRange(start, length)
      const mesh = new Mesh(half, material)
      if (material === leaf) mesh.customDepthMaterial = leafShadow
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }
    object.add(group)
    return group
  })
  let level = 0
  return {
    object,
    frames: null,
    outline: [Float32Array.from(edge)],
    eye,
    target,
    show(version, _frame, seconds) {
      time.value = seconds
      for (const [index, group] of meshes.entries())
        group.visible = index === version * levels + level
    },
    level(index) {
      level = index
    },
    inspect(on) {
      solid.wireframe = on
      leaf.wireframe = on
    },
  }
}
