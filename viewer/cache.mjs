import {scheduleLibrary} from './library.mjs'
import {writeTV} from './tv.mjs'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {pipeline} from 'node:stream/promises'
import {Worker} from 'node:worker_threads'

const digest=value=>createHash('sha256').update(value).digest('hex')
const engine=digest(readFileSync(new URL('engine.js',import.meta.url)))
const maxBytes=100*1024*1024
const maxSeconds=900
const rejectWith=status=>{throw Object.assign(Error('Request failed'),{status})}

async function decode(response){
 const proc=spawn('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','pipe',
  '-threads','1','-i','pipe:0','-map','0:a:0','-t','901','-ac','1','-ar','16000','-f','f32le','pipe:1'],
  {stdio:['pipe','pipe','ignore'],timeout:95000})
 const exit=new Promise((resolve,reject)=>{
  proc.on('error',reject)
  proc.on('close',code=>code===0?resolve():reject(Error('Decode failed')))
 })
 let received=0,bytes=0
 const chunks=[]
 try{
  await Promise.all([exit,pipeline(response.body,async function*(stream){
   for await(const chunk of stream){
    received+=chunk.length
    if(received>maxBytes)rejectWith(413)
    yield chunk
   }
  },proc.stdin), (async()=>{
   for await(const buf of proc.stdout){
    bytes+=buf.length
    if(bytes>maxSeconds*64000)rejectWith(413)
    chunks.push(buf)
   }
  })()])
 }catch(err){proc.kill('SIGKILL');throw err}
 if(!bytes)rejectWith(422)
 const joined=Buffer.concat(chunks)
 return joined.buffer.slice(joined.byteOffset,joined.byteOffset+bytes)
}
async function analyze(response){
 const pcm=await decode(response)
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('analyze.mjs',import.meta.url),{workerData:pcm,transferList:[pcm]})
  worker.once('message',resolve)
  worker.once('error',reject)
  worker.once('exit',()=>reject(Error('Worker exited')))
 })
}

export function createCache(publicURL,internalURL,dir,secretFile){
 const target=new URL(internalURL||publicURL)
 if(!['https:','http:'].includes(target.protocol)||target.search||target.hash||target.username||target.password)
  throw Error('Invalid Navidrome address')
 const base=target.href.replace(/\/+$/,'')
 const db=new DatabaseSync(join(dir,'recognition.sqlite'))
 db.exec('CREATE TABLE IF NOT EXISTS results (id TEXT PRIMARY KEY, saved INTEGER, estimates TEXT)')
 const lookup=db.prepare('SELECT estimates FROM results WHERE id=?')
 const save=db.prepare('INSERT OR REPLACE INTO results VALUES (?, ?, ?)')
 const jobs=new Map()
 const alignments=new Map()
 const aligner=process.env.ALIGNER_URL
 const tvDir=process.env.TV_DIR
 const tvKey=tvDir&&secretFile?readFileSync(secretFile,'utf8').trim():null
 const version=digest(readFileSync(new URL('align.mjs',import.meta.url)))
 db.exec('CREATE TABLE IF NOT EXISTS timings (id TEXT PRIMARY KEY, saved INTEGER, data TEXT)')
 async function timings(song,apiKey,source){
  if(!aligner)rejectWith(404)
  if(song.duration>maxSeconds||song.size>maxBytes)rejectWith(413)
  const id=song.id
  const set=source||await lyricSource(song,apiKey)
  if(!set?.line?.length||!['eng','en'].includes(set.lang))rejectWith(422)
  const key=digest(JSON.stringify([version,cacheKey(song),set.line]))
  const hit=db.prepare('SELECT data FROM timings WHERE id=?').get(key)
  if(hit)return {rows:JSON.parse(hit.data),cached:true}
  if(alignments.has(key))return alignments.get(key)
  if(alignments.size)rejectWith(429)
  const job=(async()=>{
   const audio=await call(apiKey,'stream',{id,format:'raw'})
   if(!audio.ok)rejectWith(422)
   const pcm=await decode(audio)
   const inference=await fetch(aligner,{method:'POST',body:pcm,redirect:'error',signal:AbortSignal.timeout(300000)})
   if(!inference.ok)rejectWith(502)
   const buffer=await inference.arrayBuffer()
   const rows=await new Promise((resolve,reject)=>{
    const w=new Worker(new URL('align.mjs',import.meta.url),{workerData:{lines:set.line,buffer},transferList:[buffer]})
    w.once('message',resolve);w.once('error',reject)
   })
   db.prepare('INSERT OR REPLACE INTO timings VALUES(?,?,?)').run(key,Date.now(),JSON.stringify(rows))
   db.exec('DELETE FROM timings WHERE id IN (SELECT id FROM timings ORDER BY saved DESC LIMIT -1 OFFSET 5000)')
   return {rows,cached:false}
  })()
  alignments.set(key,job)
  try{return await job}finally{alignments.delete(key)}
 }
 const cacheKey=song=>digest(JSON.stringify([engine,base,song.id,song.size,song.duration,song.updated,song.created,song.suffix]))
 const call=(apiKey,path,args={})=>fetch(base+'/rest/'+path,{method:'POST',redirect:'error',
    signal:AbortSignal.timeout(path==='stream'?90000:8000),
    body:new URLSearchParams({apiKey,c:'NavidromeChords',v:'1.16.1',f:'json',...args})})
 async function estimate(song,apiKey,refresh=false){
   const id=song.id
   if(song.duration>maxSeconds||song.size>maxBytes)rejectWith(413)
   const key=cacheKey(song)
   const cached=lookup.get(key)
   if(cached&&refresh!==true)return {source:'cached',segments:JSON.parse(cached.estimates)}
   const existing=jobs.get(key)
   if(existing)return {source:'shared',segments:await existing}
   if(jobs.size>=2)rejectWith(429)
   const job=(async()=>{
    const response=await call(apiKey,'stream',{id,format:'raw'})
    if(!response.ok||/json|xml|text/.test(response.headers.get('content-type')))rejectWith(422)
    const segments=await analyze(response)
    save.run(key,Date.now(),JSON.stringify(segments))
    db.exec('DELETE FROM results WHERE id IN (SELECT id FROM results ORDER BY saved DESC LIMIT -1 OFFSET 5000)')
    return segments
   })()
   jobs.set(key,job)
   try{return {source:'analyzed',segments:await job}}
   finally{jobs.delete(key)}

 }
 const library=secretFile?scheduleLibrary({db,call,estimate,cacheKey,apiKey:readFileSync(secretFile,'utf8').trim()}):null
 async function lyricSource(song,apiKey){
  const response=await call(apiKey,'getLyricsBySongId',{id:song.id})
  const sets=(await response.json())['subsonic-response']?.lyricsList?.structuredLyrics||[]
  if(sets[0]?.synced&&sets[1]?.lang==='und'&&!sets[1].synced)return {...sets[1],lang:sets[0].lang}
  return sets[0]
 }
 async function handle(req,res){
  const send=(status,data={})=>{
   res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
   res.end(JSON.stringify(data))
  }
  try{
   if(req.method==='GET')return send(200,{publicURL,library:Boolean(library),alignment:Boolean(aligner),tv:Boolean(tvKey)})
   if(req.method!=='POST'||req.headers['content-type']!=='application/json')rejectWith(400)
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>4096)rejectWith(413)}
   let input
   try{input=JSON.parse(body)}catch{rejectWith(400)}
   const {id,apiKey,refresh}=input||{}
   if(req.url==='/api/library')return library?send(200,library.control(input)):send(404)
   if(typeof id!=='string'||!id||typeof apiKey!=='string'||!apiKey)rejectWith(400)
   // Always verify library access before looking up a result or joining a job.
   const auth=await call(apiKey,'getSong',{id})
   if(!auth.ok)rejectWith(403)
   const song=(await auth.json())['subsonic-response']?.song
   if(!song||song.id!==id)rejectWith(403)
   if(req.url==='/api/tv'){
    if(!tvKey||apiKey!==tvKey)rejectWith(403)
    const {mode,delay=0}=input
    if(!['inline','above','off'].includes(mode)||!Number.isFinite(delay)||Math.abs(delay)>30)rejectWith(400)
    if(mode==='off')return send(200,await writeTV(tvDir,song,mode))
    const set=await lyricSource(song,apiKey)
    if(!set?.line?.length||set.synced)rejectWith(422)
    const {rows}=await timings(song,apiKey,set)
    const {segments}=await estimate(song,apiKey)
    return send(200,await writeTV(tvDir,song,mode,set,rows,segments,delay))
   }
   if(req.url==='/api/alignment')return send(200,await timings(song,apiKey))
   return send(200,await estimate(song,apiKey,refresh===true))
  }catch(e){send(e.status||502)}
 }
 return {handle,close:()=>{library?.close();db.close()}}
}
