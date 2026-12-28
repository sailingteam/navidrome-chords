import { WASI } from 'node:wasi'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
const wasi = new WASI({version:'preview1', preopens:{'/storage':resolve('examples')}})
let input, result, block
const env = {
 input_length:()=>BigInt(input.length),
 input_load_u8:i=>input[i],
 alloc:n=>{block=Buffer.alloc(Number(n));return 1n},
 store_u8:(i,v)=>{block[i-1n]=v},
 output_set:()=>{result=JSON.parse(block.toString())},
 error_set:()=>{throw Error(block.toString())}
}
const {instance}=await WebAssembly.instantiate(readFileSync('plugin.wasm'),{
 ...wasi.getImportObject(), 'extism:host/env':env
})
wasi.initialize(instance)
function query(artist,title){
 input=Buffer.from(JSON.stringify({track:{artist,title}}))
 result=null
 assert.equal(instance.exports.nd_lyrics_get_lyrics(),0)
 return result.lyrics
}
assert.match(query('Harbour Lights','Empty Pier')[0].text,/D +G\nFootsteps/)
assert.equal(query('Signal','Beacon')[0].text,'C      G/B\nFind a beacon')
assert.deepEqual(query('Signal','Missing'),[])
console.log('WASM smoke test passed')
