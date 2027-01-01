export interface Optics {
  strand: (x: number, layer: number, phase: number, lens: number) => number
  distance: (forward: number, side: number) => number
  rank: (query: string, label: string) => number
}

interface Kernel extends WebAssembly.Exports {
  memory: WebAssembly.Memory
  blood_alloc: (size: number, align: number) => number
  blood_free: (ptr: number, size: number) => void
  rank: (ptr: number, n: number, labelPtr: number, m: number) => number
  strand: Optics["strand"]
  distance: Optics["distance"]
}

function bind(kernel: Kernel): Optics {
  const encoder = new TextEncoder()
  return {
    strand: kernel.strand,
    distance: kernel.distance,
    rank(query, label) {
      const needle = encoder.encode(query)
      const text = encoder.encode(label)
      const size = needle.length + text.length
      const ptr = kernel.blood_alloc(size, 16)
      try {
        const bytes = new Uint8Array(kernel.memory.buffer, ptr, size)
        bytes.set(needle)
        bytes.set(text, needle.length)
        return kernel.rank(ptr, needle.length, ptr + needle.length, text.length)
      } finally {
        kernel.blood_free(ptr, size)
      }
    },
  }
}

let pending: Promise<Optics | null> | undefined
export function loadOptics() {
  pending ??= fetch("/optics.wasm")
    .then(async (response) => {
      if (!response.ok) return null
      const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {})
      const api = instance.exports
      return ["strand", "distance", "rank", "blood_alloc", "blood_free"].every(
        (name) => typeof api[name] === "function",
      ) && api["memory"] instanceof WebAssembly.Memory
        ? bind(api as Kernel)
        : null
    })
    .catch(() => null)
  return pending
}
