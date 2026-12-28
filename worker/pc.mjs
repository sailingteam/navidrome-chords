import {execFileSync} from 'node:child_process'
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {align} from '../viewer/align.mjs'
import {tvCues,srt} from '../viewer/tv.mjs'
import recognize from '../viewer/engine.js'
const ssh=process.env.CHORDS_SSH||'C:/Program Files/Git/usr/bin/ssh.exe'
const host=process.env.CHORDS_HOST||'mediaserver'
if(!/^[a-zA-Z0-9][a-zA-Z0-9._@-]*$/.test(host))throw Error('Invalid SSH alias')
const cfg={data:process.env.CHORDS_DATA,music:process.env.CHORDS_MUSIC}
if(!cfg.data?.startsWith('/')||!cfg.music?.startsWith('/'))throw Error('Set CHORDS_DATA and CHORDS_MUSIC to absolute server paths')
const source=readFileSync(new URL('./home.py',import.meta.url)).toString('base64')
const remote=(op,args={})=>{try{return execFileSync(ssh,['-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=8',host,
  'python3 -c "import base64;exec(base64.b64decode(\''+source+'\'))"'],
 {input:JSON.stringify({op,...args,...cfg}),maxBuffer:110000000,timeout:120000})}catch{throw Error('SSH operation failed: '+op)}}
const dir='.lab/worker'
mkdirSync(dir,{recursive:true})
async function processSong(id){
 const info=JSON.parse(remote('info',{id}))
 const {artist,title,duration,stamp}=info
 const file=dir+'/'+id+'.txt'
 const supplied=existsSync(file)
 if(info.exists&&!supplied){console.log('Chart already stored',id);return}
 let pcm
 function decode(){
  if(!pcm)pcm=execFileSync('docker',['run','--rm','-i','--network','none','--entrypoint','ffmpeg',process.env.CHORDS_IMAGE||'navidrome-chords-viewer:0.1.1','-v','error','-protocol_whitelist','pipe','-i','pipe:0','-map','0:a:0','-t','900','-ac','1','-ar','16000','-f','f32le','pipe:1'],{input:remote('audio',{id}),maxBuffer:60000000,timeout:120000})
  return pcm
 }
 let segments=info.segments
 if(!segments){
  const b=decode(), x=new Float32Array(b.buffer,b.byteOffset,b.length/4)
  const y=new Float32Array(Math.floor(x.length/4))
  for(let i=0;i<y.length;i++)y[i]=(x[i*4]+x[i*4+1]+x[i*4+2]+x[i*4+3])/4
  segments=recognize(y,4000,()=>{})
  remote('save',{id,stamp,segments})
  console.log('Saved analysis',id,segments.length,'segments')
 }else console.log('Using server analysis',id)
 const set=supplied?{lang:'eng',line:readFileSync(file,'utf8').split(/\r?\n/).map(value=>({value}))}:info.lyrics.find(s=>['eng','en'].includes(s.lang)&&s.line?.length>=8&&!s.line.some(l=>/https?:|www\./i.test(l.value)))
 let cues,mode='worker-chords'
 if(set){
  const rows=set.synced?set.line.map((l,row)=>({row,words:[{at:l.start/1000,end:(set.line[row+1]?.start??duration*1000)/1000,offset:0}]})):
   align(set.line,new Float32Array(execFileSync('docker',['run','--rm','-i','--network','navidrome-chords_alignment','--entrypoint','node',process.env.CHORDS_IMAGE||'navidrome-chords-viewer:0.1.1','-e',`fetch('http://aligner:8090',{method:'POST',body:require('fs').readFileSync(0)}).then(async r=>{if(!r.ok)throw Error(r.status);process.stdout.write(Buffer.from(await r.arrayBuffer()))})`],{input:decode(),maxBuffer:8000000,timeout:300000}).buffer))
  cues=tvCues(set,rows,segments,'inline')
  mode='worker-inline'
 }else{
  cues=segments.filter(s=>s.chord).map(s=>({start:Math.round(s.start*1000),end:Math.round(Math.min(duration,s.start+s.count*.5)*1000),value:'['+s.chord+']'}))
 }
 if(!cues.length)throw Error('No usable cues')
 const chart={artist,title,mode,lang:set?.lang||'eng',original:set?.line.map(l=>l.value).join('\n')||'',srt:srt(cues)}
 writeFileSync(dir+'/'+id+'.json',JSON.stringify(chart))
 if(!process.argv.includes('--preview') && (set || process.argv.includes('--chords-only')))remote('save',{id,stamp,segments,chart,upgrade:supplied})
 console.log(title,mode,cues.length,'cues')
}
const watch=process.argv.includes('--watch')
let last
do{
 const id=remote('playing',{since:last?'2m':'30m'}).toString().trim()
 if(id&&id!==last){await processSong(id);last=id}
 else if(!id&&!watch)console.log('No unique recent Chora track')
 if(watch)await wait(12000)
}while(watch)
