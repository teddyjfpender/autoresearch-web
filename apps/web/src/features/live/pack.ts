/** A gzipped file of named number arrays: a length, a JSON head, then the arrays. */
export interface Pack<Head> {
  head: Head
  i16: (name: string) => Int16Array
  u16: (name: string) => Uint16Array
  i8: (name: string) => Int8Array
  u8: (name: string) => Uint8Array
}

async function load(src: string) {
  const response = await fetch(src)
  if (!response.ok || response.body === null) throw new Error(`No file at ${src}`)
  return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
}

/** Files asked for before they were needed, unpacked and waiting. */
const waiting = new Map<string, Promise<ArrayBuffer>>()
export function warmPack(src: string) {
  if (waiting.has(src)) return
  const file = load(src)
  waiting.set(src, file)
  // A failure here is not the last word: the scene asks again and reports its own.
  file.catch(() => waiting.delete(src))
}

export async function fetchPack<Head>(src: string): Promise<Pack<Head>> {
  const buffer = await (waiting.get(src) ?? load(src))
  const length = new DataView(buffer).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as Head & {
    arrays: Record<string, [string, number, number]>
  }
  const at = (name: string): [ArrayBuffer, number, number] => {
    const entry = head.arrays[name]
    if (entry === undefined) throw new Error(`${src} holds no ${name}`)
    return [buffer, 4 + length + entry[1], entry[2]]
  }
  return {
    head,
    i16: (name) => new Int16Array(...at(name)),
    u16: (name) => new Uint16Array(...at(name)),
    i8: (name) => new Int8Array(...at(name)),
    u8: (name) => new Uint8Array(...at(name)),
  }
}

/** Files hold all x, then all y, then all z, because that compresses better. */
export function interleave(
  source: ArrayLike<number>,
  width: number,
  scale = 1,
  decode: (value: number) => number = (value) => value,
) {
  const count = source.length / width
  const out = new Float32Array(source.length)
  for (let axis = 0; axis < width; axis++)
    for (let i = 0; i < count; i++)
      out[i * width + axis] = decode((source[axis * count + i] ?? 0) * scale)
  return out
}

/** Colours are stored the way screens show them, and lit in linear light. */
export const toLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
