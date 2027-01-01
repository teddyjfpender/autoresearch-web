import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
const moduleBytes=readFileSync(new URL("../apps/web/public/optics.wasm", import.meta.url))
const kernel=new WebAssembly.Module(moduleBytes)
const {strand,distance}=new WebAssembly.Instance(kernel).exports
test("Blood renderer has no host imports",()=>{assert.deepEqual(WebAssembly.Module.imports(kernel),[])})
test("the phase slider keeps the field inside its drawing area",()=>{
for(let step=0;step<=100;step+=2){
 const lens=step/100
 for(let row=0;row<=48;row++){
  for(let col=0;col<=96;col++){
   const y=strand(col/96,row/48,lens*3.5,lens)
   assert.ok(y>=0&&y<=1)
  }
 }
}
})
test("keyboard navigation skips backwards points and favours aligned ones",()=>{
assert.equal(distance(-1,0),-1)
assert.equal(distance(0,0),-1)
assert.ok(distance(100,0)<distance(90,80))
})
test("the palette prioritises direct matches and supports abbreviated station names",()=>{
 const {memory,blood_alloc,blood_free,rank}=new WebAssembly.Instance(kernel).exports
 function score(query,label){
  const data=Buffer.from(query+label)
  const ptr=blood_alloc(data.length,16)
  try{
  new Uint8Array(memory.buffer,ptr,data.length).set(data)
  return rank(ptr,query.length,ptr+query.length,label.length)
  }finally{blood_free(ptr,data.length)}
 }
 assert.equal(score("vm","vm"),0)
 assert.ok(score("cvm","cairo vm")>0)
 assert.equal(score("xyz","cairo"),-1)
 assert.ok(score("cairo","cairo vm")<score("cairo","hairy cairo"))
})
