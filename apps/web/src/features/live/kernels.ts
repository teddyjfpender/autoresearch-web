interface Exports {
  memory: WebAssembly.Memory
  __wasm_call_ctors: () => void
  blood_alloc: (bytes: number, align: number) => number
  shatter: (data: number, length: number, count: number, seconds: number) => number
  blade_roots: (data: number, length: number, count: number) => number
}

/** Two functions of the game's own physics and planting library, written in Blood. */
export async function loadKernels() {
  const response = await fetch("/games/kernels.wasm")
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer())
  const kernel = instance.exports as unknown as Exports
  kernel.__wasm_call_ctors()
  const room = (count: number) => {
    const at = kernel.blood_alloc(count * 8, 16) >>> 0
    return { at, view: () => new Float64Array(kernel.memory.buffer, at, count) }
  }
  return {
    room,
    shatter(at: number, count: number, seconds: number) {
      if (kernel.shatter(at, count * 40, count, seconds) !== 0) throw new Error("Rubble stopped")
    },
    /** x, z, turn, rank and four tints for each blade in an 8 m square. */
    roots(count: number) {
      const { at, view } = room(count * 8)
      if (kernel.blade_roots(at, count * 8, count) !== count) throw new Error("No roots")
      return Float32Array.from(view())
    },
  }
}
export type Kernels = Awaited<ReturnType<typeof loadKernels>>
