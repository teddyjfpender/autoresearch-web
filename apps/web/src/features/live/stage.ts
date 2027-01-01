import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene as World,
  ShaderMaterial,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
  NeutralToneMapping,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { frameOutline, type Framing } from "./framing"
import type { Paint } from "./scene"
import { loadScene } from "./scenes"

export { warmScene } from "./scenes"

export interface Settings {
  version: number
  compare: boolean
  playing: boolean
  speed: number
  inspect: boolean
  level: number
}

/** The canvas resolves any CSS colour, including the ones three.js cannot read. */
function cssColor(host: Element, name: string) {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })
  if (context === null) return new Color()
  context.fillStyle = getComputedStyle(host).getPropertyValue(name)
  context.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data
  return new Color().setRGB(r / 255, g / 255, b / 255, "srgb")
}

/** One subject, one camera and one clock. In a comparison both halves share all three. */
export async function createStage(
  host: HTMLElement,
  id: string,
  seed: number,
  label: string,
  onFrame: (frame: number) => void,
) {
  const paint: Paint = {
    ink: cssColor(host, "--ar-fg"),
    line: cssColor(host, "--line"),
    ground: cssColor(host, "--ar-surface-strong"),
  }
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  const subject = await loadScene(id, paint.line, seed).catch((error: unknown) => {
    renderer.dispose()
    throw error
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.setScissorTest(true)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute("role", "img")
  canvas.setAttribute("aria-label", `${label}. Use the left and right arrow keys to turn the view.`)
  host.append(canvas)

  const world = new World()
  /** How far the camera has gone with the subject. */
  const followed = new Vector3()
  const reach = Math.hypot(...subject.eye)
  const sun = new DirectionalLight("#fff3e0", 2.9)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.02
  const half = Math.max(2.4, reach * 0.62)
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, far: 60 })
  sun.shadow.radius = 3
  world.add(sun, sun.target, new HemisphereLight("#dfe9f5", "#8d8577", 1.7), subject.object)

  const grid = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uInk: { value: paint.ink },
      uGround: { value: paint.ground },
      uCenter: { value: followed },
      uReach: { value: reach * 2.2 },
    },
    vertexShader:
      "varying vec3 vAt; void main() { vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }",
    fragmentShader: `varying vec3 vAt; uniform vec3 uInk, uGround, uCenter; uniform float uReach;
      float line(float size, float width) { vec2 at = vAt.xz / size, d = abs(fract(at - 0.5) - 0.5) / fwidth(at); return 1.0 - min(min(d.x, d.y) / width, 1.0); }
      void main() {
        float fade = 1.0 - smoothstep(0.35, 1.0, distance(vAt.xz, uCenter.xz) / uReach);
        float ink = max(line(1.0, 1.4) * 0.34, line(0.25, 1.0) * 0.1);
        gl_FragColor = vec4(mix(uGround, uInk, ink), (0.62 + ink) * fade);
        #include <colorspace_fragment>
      }`,
  })
  const floor = new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), grid)
  floor.renderOrder = 1
  const shade = new Mesh(floor.geometry, new ShadowMaterial({ opacity: 0.3, depthWrite: false }))
  shade.position.y = 0.002
  shade.renderOrder = 2
  shade.receiveShadow = true
  world.add(floor, shade)

  const camera = new PerspectiveCamera(32, 1, 0.05, 200)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.enablePan = false
  controls.maxPolarAngle = id === "grass" || id === "trees" ? 1.52 : 1.75
  // The page keeps its own scrolling. A pinch, or the wheel with Ctrl held, zooms.
  canvas.style.touchAction = "pan-y"
  controls.enableZoom = false
  /** Once someone has chosen a view of their own, only the reset button changes it. */
  let chosen = false
  controls.addEventListener("start", () => {
    chosen = true
  })
  const onWheel = (event: WheelEvent) => {
    controls.enableZoom = event.ctrlKey || event.metaKey
  }
  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -0.15, ArrowRight: 0.15 }[event.key]
    if (by === undefined) return
    event.preventDefault()
    chosen = true
    const away = camera.position.clone().sub(controls.target)
    camera.position.copy(controls.target).add(away.applyAxisAngle(new Vector3(0, 1, 0), by))
    stale = true
  }
  canvas.addEventListener("keydown", onKey)
  canvas.addEventListener("wheel", onWheel, { capture: true, passive: true })

  const settings: Settings = {
    version: 0,
    compare: false,
    playing: false,
    speed: 1,
    inspect: false,
    level: 0,
  }
  let frame = 0
  let seconds = 0
  let stale = true
  let onScreen = true
  let width = 1
  let height = 1
  const step = new Vector3()
  const away = new Vector3(...subject.eye).sub(new Vector3(...subject.target))
  let framing: Framing | null = null

  const frameIn = (w: number, h: number) =>
    subject.outline === undefined
      ? null
      : frameOutline(subject.outline, away, w / h, Math.tan((camera.fov * Math.PI) / 360))
  /** One pane, or two: side by side, or one above the other where that draws the subject larger. */
  let panes = { shown: [0], stacked: false, w: 1, h: 1 }
  const arrange = () => {
    const pair = settings.compare && settings.version > 0
    const beside = { stacked: false, w: pair ? width / 2 : width, h: height }
    const above = { stacked: true, w: width, h: height / 2 }
    const size = ({ w, h }: typeof beside) => h / (frameIn(w, h)?.distance ?? 1)
    const best =
      pair && (subject.outline === undefined ? width < height : size(above) > size(beside) * 1.15)
        ? above
        : beside
    const changed = best.w !== panes.w || best.h !== panes.h
    panes = { shown: pair ? [0, settings.version] : [settings.version], ...best }
    host.toggleAttribute("data-stacked", best.stacked)
    if (changed && !chosen) fit()
  }
  /** Where the camera should have gone by now: along the floor with the subject, and up if it must. */
  const ahead = (out: Vector3) => {
    const at = Math.min(frame, (subject.frames ?? 1) - 1)
    const [x, , z] = subject.travel?.(at) ?? [0, 0, 0]
    out.set(x, 0, z)
    if (framing !== null)
      out.addScaledVector(framing.up, framing.rise(at / Math.max(1, (subject.frames ?? 1) - 1)))
    return out
  }
  const follow = () => {
    ahead(step).sub(followed)
    followed.add(step)
    camera.position.add(step)
    controls.target.add(step)
    sun.position.set(followed.x + half * 1.1, half * 2.1, followed.z + half * 0.9)
    sun.target.position.copy(followed).setY(0)
  }
  /** Fit the subject to the pane it has now. */
  const fit = () => {
    framing = frameIn(panes.w, panes.h)
    ahead(followed)
    controls.target.copy(framing?.target ?? step.set(...subject.target)).add(followed)
    const distance = framing?.distance ?? away.length()
    controls.minDistance = distance * 0.3
    controls.maxDistance = distance * 2
    camera.position.copy(away).setLength(distance).add(controls.target)
    controls.update()
    stale = true
  }
  const reset = () => {
    chosen = false
    fit()
  }

  const draw = () => {
    const { shown, stacked, w, h } = panes
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    for (const [index, version] of shown.entries()) {
      const x = stacked ? 0 : index * w
      const y = stacked ? (1 - index) * h : 0
      renderer.setViewport(x, y, w, h)
      renderer.setScissor(x, y, w, h)
      subject.show(version, frame, seconds)
      renderer.render(world, camera)
    }
  }

  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    if (!onScreen) return
    if (settings.playing) {
      seconds += dt * settings.speed
      if (subject.frames !== null) {
        frame += dt * 60 * settings.speed
        // Hold the last frame for a moment before going round again.
        if (frame > subject.frames + 30) frame = 0
      }
      stale = true
    }
    const moved = controls.update()
    if (!stale && !moved) return
    stale = false
    const shown = Math.min(frame, (subject.frames ?? 1) - 1)
    const actual = frame
    frame = shown
    follow()
    draw()
    onFrame(shown)
    frame = actual
  })

  const sizes = new ResizeObserver(() => {
    width = host.clientWidth
    height = host.clientHeight
    if (width === 0 || height === 0) return
    renderer.setSize(width, height)
    arrange()
    stale = true
  })
  sizes.observe(host)
  const sight = new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? true
  })
  sight.observe(host)
  const repaint = () => {
    paint.ink.copy(cssColor(host, "--ar-fg"))
    paint.line.copy(cssColor(host, "--line"))
    paint.ground.copy(cssColor(host, "--ar-surface-strong"))
    subject.paint?.(paint)
    stale = true
  }
  const theme = new MutationObserver(repaint)
  theme.observe(document.documentElement, { attributeFilter: ["data-theme"] })
  repaint()

  return {
    frames: subject.frames,
    measure: subject.measure,
    set(next: Settings) {
      if (next.inspect !== settings.inspect) subject.inspect?.(next.inspect)
      Object.assign(settings, next)
      subject.level?.(next.level)
      if (height > 1) arrange()
      stale = true
    },
    seek(to: number) {
      frame = to
      stale = true
    },
    zoom(by: number) {
      chosen = true
      const away = camera.position.clone().sub(controls.target)
      const distance = Math.min(
        controls.maxDistance,
        Math.max(controls.minDistance, away.length() * by),
      )
      camera.position.copy(controls.target).add(away.setLength(distance))
      stale = true
    },
    reset,
    dispose() {
      renderer.setAnimationLoop(null)
      sizes.disconnect()
      sight.disconnect()
      theme.disconnect()
      controls.dispose()
      canvas.removeEventListener("wheel", onWheel, { capture: true })
      world.traverse((item) => {
        if (!(item instanceof Mesh)) return
        ;(item as Mesh).geometry.dispose()
        for (const material of [(item as Mesh).material].flat()) material.dispose()
      })
      renderer.dispose()
      canvas.remove()
    },
  }
}
export type Stage = Awaited<ReturnType<typeof createStage>>
