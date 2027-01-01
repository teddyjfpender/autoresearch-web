import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
const moduleBytes = readFileSync(new URL("../apps/web/public/optics.wasm", import.meta.url))
const kernel = new WebAssembly.Module(moduleBytes)
const { distance } = new WebAssembly.Instance(kernel).exports
test("Blood navigation has no host imports", () => {
  assert.deepEqual(WebAssembly.Module.imports(kernel), [])
})
test("keyboard navigation skips backwards points and favours aligned ones", () => {
  assert.equal(distance(-1, 0), -1)
  assert.equal(distance(0, 0), -1)
  assert.ok(distance(100, 0) < distance(90, 80))
})
test("the palette prioritises direct matches and supports abbreviated station names", () => {
  const { memory, blood_alloc, blood_free, rank } = new WebAssembly.Instance(kernel).exports
  function score(query, label) {
    const data = Buffer.from(query + label)
    const ptr = blood_alloc(data.length, 16)
    try {
      new Uint8Array(memory.buffer, ptr, data.length).set(data)
      return rank(ptr, query.length, ptr + query.length, label.length)
    } finally {
      blood_free(ptr, data.length)
    }
  }
  assert.equal(score("vm", "vm"), 0)
  assert.ok(score("cvm", "cairo vm") > 0)
  assert.equal(score("xyz", "cairo"), -1)
  assert.ok(score("cairo", "cairo vm") < score("cairo", "hairy cairo"))
})
