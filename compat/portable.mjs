import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

// WABT emits flat instructions. Append functions so existing numeric indices stay valid.
const run=execFileSync
const dir=mkdtempSync(join(tmpdir(),'chords-'))
const wat=join(dir,'module.wat')
const [input,output]=process.argv.slice(2)
assert(input && output && input!==output,'Pass distinct input and output WASM paths')
function decode(path){
  run('wasm2wat',['--no-debug-names',path,'-o',wat])
  return readFileSync(wat,'utf8').trimEnd()
}
const op=/^([ \t]*)(i32|i64)\.popcnt[ \t]*$/gm
try {
  let source=decode(input)
  assert(source.endsWith(')'))
  let helpers='', count=0
  const types=new Set()
  source=source.slice(0,-1).replace(op,(_,indent,t)=>{
    count++
    types.add(t)
    return indent+'call $bits_'+t
  })
  for(const t of types){
    // Clear the lowest set bit each iteration. Zero exits immediately.
    helpers+=`
    (func $bits_${t} (param $x ${t}) (result ${t}) (local $n ${t})
      (block $done (loop $more
        local.get $x ${t}.eqz br_if $done
        local.get $x local.get $x ${t}.const 1 ${t}.sub ${t}.and local.set $x
        local.get $n ${t}.const 1 ${t}.add local.set $n
        br $more))
      local.get $n)`
  }
  assert(count>0,'No popcnt found. Check input and WABT format.')
  const test=join(dir,'test.wasm')
  writeFileSync(wat,'(module '+helpers+[...types].map(t=>`(export "${t}" (func $bits_${t}))`).join('')+')')
  run('wat2wasm',[wat,'-o',test])
  const {instance}=await WebAssembly.instantiate(readFileSync(test))
  for(const t of types){
    const width=Number(t.slice(1))
    for(let i=0n;i<1024n;i++){
      const x=BigInt.asUintN(width,(i-1n)*0x9e3779b97f4a7c15n)
      const actual=instance.exports[t](width===64?x:Number(x))
      assert.equal(Number(actual),x.toString(2).replaceAll('0','').length)
    }
  }
  writeFileSync(wat,source.replace(/^[ \t]+/gm,'')+helpers+')')
  run('wat2wasm',[wat,'-o',output])
  assert.doesNotMatch(decode(output),/^\s*i(?:32|64)\.popcnt\b/m)
  console.log('Replaced',count,'popcnt instructions. Helper tests passed.')
} finally {rmSync(dir,{recursive:true,force:true})}
