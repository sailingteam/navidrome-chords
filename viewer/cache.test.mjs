import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {viewer} from './serve.mjs'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const wav=Buffer.alloc(32044)
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28)
wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34)
wav.write('data',36);wav.writeUInt32LE(32000,40)
let streams=0
const mock=createServer(async(req,res)=>{
 let input=''
 for await(const chunk of req)input+=chunk
 const p=new URLSearchParams(input)
 const song=['one','two'].includes(p.get('apiKey'))?{id:'track',size:wav.length,duration:1}:null
 if(req.url==='/rest/getSong')return res.end(JSON.stringify({'subsonic-response':{song}}))
 assert.equal(req.url,'/rest/stream')
 streams++
 res.end(wav)
}).listen(0,'127.0.0.1')
await once(mock,'listening')
const addr=s=>'http://127.0.0.1:'+s.address().port
const config={NAVIDROME_PUBLIC_URL:addr(mock),CACHE_DIR:mkdtempSync(join(tmpdir(),'chords-'))}
async function start(){
 const app=viewer(config).listen(0,'127.0.0.1')
 await once(app,'listening')
 return app
}
let app=await start()
const request=(apiKey,refresh=false)=>fetch(addr(app)+'/api/recognition',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey,id:'track',refresh})})
try{
 const results=await Promise.all(['one','two'].map(async k=>(await request(k)).json()))
 assert.deepEqual(results.map(r=>r.source).sort(),['analyzed','shared'])
 assert.equal(streams,1)
 app.close();await once(app,'close')
 app=await start()
 assert.equal((await request('invalid')).status,403)
 assert.equal((await (await request('two')).json()).source,'cached')
 assert.equal(streams,1)
 assert.equal((await (await request('one',true)).json()).source,'analyzed')
 assert.equal(streams,2)
 console.log('Shared cache, access checks, persistence and refresh passed')
}finally{app.close();mock.close()}
