import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as sleep} from 'node:timers/promises'
import {nextRun,scheduleLibrary} from './library.mjs'
const window={enabled:true,start:22,end:5}
const at=h=>Date.UTC(2026,1,1,h)
assert.equal(nextRun(at(23),window),at(23))
assert.equal(nextRun(at(4),window),at(4))
assert.equal(nextRun(at(5),window),at(22))
assert.equal(nextRun(at(19),{...window,start:8,end:17}),at(32))
assert.equal(nextRun(at(2),{...window,enabled:false}),null)
const db=new DatabaseSync(':memory:')
db.exec('CREATE TABLE results(id TEXT PRIMARY KEY,estimates TEXT)')
const tracks=[{id:'one'},{id:'two',duration:1000},{id:'three'}]
const opts={db,apiKey:'lab',cacheKey:s=>s.id,
 call:async(_,path,args)=>({ok:true,json:async()=>({'subsonic-response':{status:'ok',searchResult3:{song:tracks.slice(args.songOffset,args.songOffset+1)}}})}),
 estimate:async song=>{
  if(song.id==='three')throw Error()
  db.prepare('INSERT INTO results VALUES(?,?)').run(song.id,'[]')
  return {source:'analyzed'}
 }}
let runner=scheduleLibrary(opts)
const control=(action='status',args={})=>runner.control({apiKey:'lab',action,...args})
const wait=async()=>{for(let i=0;i<50&&control().running;i++)await sleep(5);assert.equal(control().running,false)}
assert.throws(()=>control('run',{apiKey:'other'}))
assert.throws(()=>control('configure',{...window,minutes:0}))
control('run');await wait()
assert.equal(control().report.processed,1)
assert.equal(control().report.failed,1)
assert.equal(control().report.skipped,1)
tracks.push({id:'four'})
control('run');await wait()
assert.equal(control().report.cached,1)
assert.equal(control().report.processed,1)
control('run');control('stop');await wait()
assert.equal(control().report.phase,'Stopped')
control('configure',{...window,minutes:45})
runner.close()
runner=scheduleLibrary(opts)
assert.equal(control().settings.minutes,45)
runner.close();db.close()
console.log('Library windows, pagination, authorization, reuse, failure, stop and restart passed')
