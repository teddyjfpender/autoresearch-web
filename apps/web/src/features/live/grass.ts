import {
  BufferAttribute,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
} from "three"
import { loadKernels } from "./kernels"
import type { Scene } from "./scene"

const REACH = 26
/** The blade templates from the game: across, up, and how far the second tip opens. */
const SINGLE = [-1, 0, 0, 1, 0, 0, -0.48, 0.57, 0, 1.04, 0.57, 0, 0.82, 1, 0]
const FORKED = [-1, 0.81, -1.73, -1, 0, 0.17, -1, 0.33, 0.56, 1, 0, -0.08, 0.82, 1, 1.09]
const FACES = [0, 1, 2, 1, 3, 2, 2, 3, 4]

/** The share of blades the game still draws at a distance. */
function share(distance: number) {
  const smooth = (a: number, b: number) => MathUtils.smoothstep(distance, a, b)
  const inner = 1 - 0.58 * smooth(5, 13)
  return (inner + (0.15 - inner) * smooth(17, 30)) * (1 - smooth(REACH * 0.6, REACH))
}

/** A meadow planted by the game's own kernel. */
export async function loadGrass(): Promise<Scene> {
  const kernels = await loadKernels()
  const count = 4608
  const roots = kernels.roots(count)
  const places: number[] = []
  const tints: number[] = []
  for (let px = -REACH; px < REACH; px += 8)
    for (let pz = -REACH; pz < REACH; pz += 8)
      for (let i = 0; i < count; i++) {
        const at = (k: number) => roots[i * 8 + k] ?? 0
        const [x, z] = [px + at(0), pz + at(1)]
        const distance = Math.hypot(x, z)
        if (at(3) > share(distance)) continue
        places.push(x, z, at(2), MathUtils.smoothstep(distance, 5, 13))
        tints.push(at(4), at(5), at(6))
      }
  const time = { value: 0 }
  const material = new MeshStandardMaterial({ roughness: 0.8, side: DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = time
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 place;\nattribute vec3 tint;\nuniform float uTime;\nvarying vec3 vBlade;",
      )
      .replace(
        "#include <beginnormal_vertex>",
        "vec3 objectNormal = normalize(vec3(-sin(place.z) * 0.35, 1.0, cos(place.z) * 0.35));",
      )
      .replace(
        "#include <begin_vertex>",
        `float ca = cos(place.z), sa = sin(place.z), thin = place.w;
        float draft = sin(dot(place.xy, vec2(0.16, 0.09)) - uTime * 1.1) * 0.5 + 0.5;
        float ripple = sin(uTime * 3.1 - place.x * 0.8 + place.y * 0.5 + 1.26 * draft);
        float gust = draft * 0.59 + ripple * 0.26 + 0.19;
        float fan = (0.72 + 0.31 * tint.y) * (1.0 - thin) * step(0.001, abs(position.z));
        float t = position.y, side = position.x + position.z * fan;
        if (abs(position.z) > 0.0) t = mix(step(0.99, t), t, fan);
        float H = min(0.6, (0.22 + 0.1 * tint.x) * (0.75 + 0.5 * tint.z)) * 1.35;
        float lean = (0.18 + 0.36 * tint.y) * H + H * position.z * fan * (0.27 + 0.18 * ripple) * 0.38;
        vec3 transformed = vec3(ca, 0.0, sa) * side * 0.017;
        transformed.xz += (vec2(-sa, ca) * lean + vec2(0.29, 0.142) * (0.42 + gust) * H) * t * t;
        transformed.y = H * t * (1.0 - 0.125 * t * gust * gust);
        transformed.xz += place.xy;
        vBlade = mix(vec3(0.83, 0.97, 0.92), vec3(1.24, 1.06, 0.78), tint.x) * mix(vec3(0.37, 0.62, 1.17), vec3(1.55, 1.22, 0.64), t) * mix(0.55, 1.21, t) * (1.0 + t * 0.14 * gust);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBlade;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = vec3(0.14, 0.26, 0.05) * vBlade;")
      .replace(
        "#include <normal_fragment_begin>",
        "vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;",
      )
  }
  const place = new InstancedBufferAttribute(new Float32Array(places), 4)
  const tint = new InstancedBufferAttribute(new Float32Array(tints), 3)
  const object = new Group()
  const fields = [SINGLE, FORKED].map((blade) => {
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(blade), 3))
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(15), 3))
    geometry.setAttribute("place", place)
    geometry.setAttribute("tint", tint)
    geometry.setIndex(FACES)
    const mesh = new Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    object.add(mesh)
    return mesh
  })
  const soil = new Mesh(
    new CircleGeometry(REACH * 0.9, 64).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: new Color(0.035, 0.055, 0.015), roughness: 1 }),
  )
  soil.position.y = 0.003
  object.add(soil)
  return {
    object,
    frames: null,
    eye: [0.5, 0.62, 2.3],
    target: [0, 0.2, 0],
    show(version, _frame, seconds) {
      time.value = seconds
      for (const [index, mesh] of fields.entries()) mesh.visible = index === version
    },
    inspect(on) {
      material.wireframe = on
    },
  }
}
