const $=id=>document.getElementById(id)
const songs=[
['Empty Pier','Harbor Lights',`{comment: Verse 1}
[D]Footsteps on the [G]empty pier
[Bm]Counting clouds that [A]disappear
[D]Coffee in a [G]paper cup
[Bm]Watch the little [A]boats wake up

{comment: Chorus}
[G]Leave the porch light [D]burning low
[A]I can find my [Bm]way
[G]By the glow on the [D]water
[A]At the break of [D]day

{comment: Verse 2}
[D]Someone with a [G]fishing line
[Bm]Waves to me at [A]half past nine
[D]All the way from [G]shore to shore
[Bm]Windows open [A]one by one`],
['Beacon','Signal','C      G/B\nFind a beacon\nAm       F\nUnder the rain',true]]
const notes='C C# D Eb E F F# G Ab A Bb B'.split(' ')
const mod=n=>(n%12+12)%12
const index=n=>mod('C D EF G A B'.indexOf(n[0]==='H'?'B':n[0])+(n[1]==='#'?1:n[1]==='b'?-1:0))
const pattern=/^([A-H][#b]?)((?:maj|min|dim|aug|sus|add|m|[0-9#b()+-])*)(?:\/([A-H][#b]?))?$/
let shift=0,size=innerWidth<800?20:24,track=songs[0],running=false,frame
const chartCapo=()=>Math.min(12,Number(track[2].match(/^\{capo:\s*(\d+)\}/im)?.[1]||0))
const moved=n=>notes[mod(index(n)+chartCapo()+shift-Number($('capo').value))]
function transpose(c){
 const [,root,quality,bass]=pattern.exec(c)
 return moved(root)+quality+(bass?'/'+moved(bass):'')
}
const label=c=>$('notation').value==='H'?c.replace(/(^|\/)(Bb|B)/g,(_,sep,n)=>sep+(n==='Bb'?'B':'H')):c
const open={C:'x32010',D:'xx0232',E:'022100',G:'320003',A:'x02220',Am:'x02210',Em:'022000',Dm:'xx0231',F:'133211',Bm:'x24432','G/B':'x20033',A7:'x02020',D7:'xx0212',Cmaj7:'x32000'}
const choices=new Map()
function shapes(c){
 const [,root,q]=pattern.exec(c)
 const list=open[c]?[open[c]]:[]
 const family={'':['022100','x02220'],m:['022000','x02210'],min:['022000','x02210'],7:['020100','x02020'],m7:['020000','x02010'],maj7:['021100','x02120'],sus2:['x02200'],sus4:['022200','x02230']}[q]
 const result=list.map(s=>[...s].map(x=>x==='x'?-1:+x))
 if(family&&!c.includes('/'))family.forEach((s,i)=>{
  const offset=mod(index(root)-(i||q==='sus2'?9:4))
  const f=[...s].map(x=>x==='x'?-1:+x+offset)
  if(!result.some(a=>a.join()===f.join()))result.push(f)
 })
 return result.sort((a,b)=>Math.max(...a)-Math.max(...b))
}
function diagram(c){
 const frets=shapes(c)[choices.get(c)||0]
 if(!frets)return '<p>Shape unavailable</p>'
 const first=Math.max(...frets)>5?Math.min(...frets.filter(x=>x>0)):1
 let svg='<svg viewBox="0 0 120 120" aria-label="Fret diagram" role="img">'
 for(let i=0;i<6;i++){
 const x=24+i*16,y=22+i*18,v=frets[i]
 svg+='<path stroke="#8792a6" d="M24 '+y+'h80M'+x+' 22v90"/>'
 if(v>0)svg+='<circle fill="#ffbc72" cx="'+x+'" cy="'+(31+18*(v-first))+'" r="6"/>'
 else svg+='<text fill="white" text-anchor="middle" x="'+x+'" y="16">'+(v?'×':'○')+'</text>'
 }
 if(first>1)svg+='<text fill="white" font-size="12" x="3" y="35">'+first+'</text>'
 return svg+'</svg>'
}
function show(c){
 $('detail').innerHTML=label(c)+diagram(c)
 const options=shapes(c)
 if(options.length>1){
  const next=document.createElement('button')
  const i=choices.get(c)||0
  next.textContent='Shape '+(i+1)+' of '+options.length+' · Next →'
  next.onclick=()=>{choices.set(c,(i+1)%options.length);render();show(c);$('detail').querySelector('button').focus()}
  $('detail').append(next)
 }
 const modal=document.querySelector('dialog')
 if(!modal.open)modal.showModal()
}
function plain(rows,i){
 const tokens=[...rows[i].matchAll(/\S+/g)]
 if(!tokens.length||!tokens.every(t=>pattern.test(t[0])))return
 let words=rows[i+1]||''
 if(words.trim()&&words.trim().split(/\s+/).every(c=>pattern.test(c)))words=''
 for(const t of tokens.reverse())words=words.slice(0,t.index).padEnd(t.index)+'['+t[0]+']'+words.slice(t.index)
 return words
}
function render(){
 $('stageTitle').textContent=track[0]+' · Capo '+$('capo').value
 $('message').replaceChildren()
 const [title,artist,raw,txt]=track
 $('title').textContent=title;$('artist').textContent=artist
 $('size').textContent=size;$('shift').textContent=(shift>0?'+':'')+shift
 const sheet=$('sheet'),grid=$('grid'),chords=new Set()
 sheet.replaceChildren();grid.replaceChildren();sheet.style.fontSize=size+'px'
 const rows=raw.replace(/\r/g,'').replace(/\t/g,'    ').split('\n')
 for(let i=0;i<rows.length;i++){
 let line=rows[i]
 if(txt){
 const converted=plain(rows,i)
 if(converted!==undefined){line=converted;if(rows[i+1]&&plain(rows,i+1)===undefined)i++}
 }
 if(!line.trim())continue
 const section=line.match(/^\{(?:comment|c|start_of_chorus|start_of_verse):?\s*([^}]*)\}$/i)
 if(section||/^\[(verse.*|chorus.*|bridge.*)\]$/i.test(line)){
 const h=document.createElement('h3');h.textContent=section?section[1]||line.slice(1,-1).replaceAll('_',' '):line.slice(1,-1)
 sheet.append(h);continue
 }
 if(line.startsWith('{'))continue
 const row=document.createElement('div');row.className='line';sheet.append(row)
 let target=row,last=0
 for(const m of line.matchAll(/\[([^\]]+)\]/g)){
 if(!pattern.test(m[1]))continue
 target.append(line.slice(last,m.index));last=m.index+m[0].length
 const c=transpose(m[1]);chords.add(c)
 target=document.createElement('span');target.className='pair'
 const btn=document.createElement('button');btn.className='chord';btn.textContent=label(c);btn.onclick=()=>show(c)
 target.append(btn);row.append(target)
 }
 target.append(line.slice(last))
 }
 $('smart').disabled=!chords.size
 $('smart').onclick=()=>suggest([...chords])
 $('save').disabled=!chords.size
 $('hint').textContent=chords.size+' chords · '+($('capo').value==='0'?'No capo':'Relative to capo '+$('capo').value)
 for(const c of chords){
 const b=document.createElement('button');b.className='shape';b.innerHTML=label(c)+diagram(c);b.onclick=()=>show(c);grid.append(b)
 }
}
for(let i=0;i<=12;i++)$('capo').add(new Option(i,i))
$('up').onclick=()=>{shift=Math.min(12,shift+1);render()}
$('down').onclick=()=>{shift=Math.max(-12,shift-1);render()}
$('more').onclick=()=>{size=Math.min(44,size+2);render()}
$('less').onclick=()=>{size=Math.max(14,size-2);render()}
$('capo').onchange=$('notation').onchange=render
function stop(){running=false;cancelAnimationFrame(frame);$('scroll').textContent='▶ Auto-scroll'}
$('scroll').onclick=()=>{
 if(running)return stop()
 if(scrollY+innerHeight>=document.documentElement.scrollHeight-1)scrollTo(0,0)
 running=true;$('scroll').textContent='Ⅱ Pause'
 let last=performance.now(),delta=0
 function step(now){
 delta+=Math.min(now-last,100)*$('speed').value/1000;last=now
 scrollBy(0,Math.floor(delta));delta%=1
 if(scrollY+innerHeight>=document.documentElement.scrollHeight-1)return stop()
 frame=requestAnimationFrame(step)
 }
 frame=requestAnimationFrame(step)
}
$('reset').onclick=()=>{stop();shift=0;choices.clear();$('capo').value=chartCapo();render()}
$('songs').onchange=()=>{track=songs[$('songs').selectedIndex];$('reset').click()}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 if(f.size>262144)return alert('Choose a chart under 256 KiB.')
 const raw=await f.text(),parts=f.name.replace(/\.[^.]+$/,'').split(' - ')
 track=[raw.match(/^\{title:\s*(.*?)\}/im)?.[1]||parts.at(-1),raw.match(/^\{artist:\s*(.*?)\}/im)?.[1]||(parts[1]&&parts[0])||'Local chart',raw,/\.txt$/i.test(f.name)]
 $('songs').selectedIndex=-1;$('reset').click();e.target.value=''
}
$('attach').onclick=()=>$('audiofile').click()
$('audiofile').onchange=e=>{
 const f=e.target.files[0];if(!f)return
 const player=document.querySelector('audio')
 if(player.src)URL.revokeObjectURL(player.src)
 player.src=URL.createObjectURL(f);player.hidden=false;player.title=f.name
 $('attach').textContent='Change audio'
}
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{alert('Fullscreen is unavailable in this browser.')}
}
function suggest(chords){
 const options=[]
 for(let fret=0;fret<=7;fret++){
  const names=chords.map(c=>c.replace(/(^|\/)([A-G][#b]?)/g,(_,prefix,n)=>prefix+notes[mod(index(n)+Number($('capo').value)-fret)]))
  const fingerings=names.map(shapes)
  const easy=fingerings.filter(fs=>fs.some(f=>f.includes(0)&&Math.max(...f)<=4)).length
  const missing=fingerings.filter(fs=>!fs.length).length
  options.push({fret,names,easy,score:easy-2*missing})
 }
 options.sort((a,b)=>b.score-a.score||a.fret-b.fret)
 const panel=$('message')
 panel.textContent='Same key · ranked by open shapes and diagram availability'
 for(const {fret,names,easy} of options.slice(0,3)){
  const row=document.createElement('div'),button=document.createElement('button')
  button.textContent=fret?'Capo '+fret:'No capo'
  button.onclick=()=>{$('capo').value=fret;render()}
  row.append(button,names.map(label).join('  ')+' · '+easy+'/'+names.length+' open')
  panel.append(row)
 }
}
function readStore(key,defaultValue){
 try{return JSON.parse(localStorage.getItem('chords.'+key))??defaultValue}
 catch{return defaultValue}
}
function writeStore(key,value){
 try{localStorage.setItem('chords.'+key,JSON.stringify(value));return true}
 catch{$('message').textContent='Browser storage unavailable or full. Changes were not saved.';return false}
}
const prefs=readStore('prefs',{})
if(prefs.size>=14&&prefs.size<=44)size=prefs.size
if(prefs.notation==='H')$('notation').value='H'
if(prefs.speed)$('speed').value=prefs.speed
function remember(){writeStore('prefs',{size,notation:$('notation').value,speed:$('speed').value})}
for(const id of ['less','more'])$(id).addEventListener('click',remember)
$('notation').addEventListener('change',remember)
$('speed').addEventListener('input',remember)
function snapshot(){return {track,shift,capo:+$('capo').value,shapes:[...choices]}}
function keyOf(a){return JSON.stringify([a.track[0],a.track[1],a.shift,a.capo])}
function library(){
 const panel=$('library'),items=readStore('book',[])
 panel.replaceChildren()
 panel.textContent=items.length?'Saved on this browser':'No favorites yet. Save a chart to keep its fingering, capo and key here.'
 for(const item of items){
  const row=document.createElement('div'),load=document.createElement('button'),remove=document.createElement('button')
  row.className='saved'
  load.textContent='★ '+item.track[0]+' · '+item.track[1]+' · Capo '+item.capo+' · Shift '+item.shift
  load.onclick=()=>{
   document.dispatchEvent(new Event('arrangement-open'))
   stop();track=item.track;shift=item.shift;$('capo').value=item.capo;$('songs').selectedIndex=-1
   choices.clear()
   for(const [c,i] of item.shapes)choices.set(c,i)
   panel.hidden=true;render();scrollTo(0,0)
  }
  remove.textContent='Remove'
  remove.onclick=()=>{
   if(confirm('Remove this saved arrangement?')&&writeStore('book',items.filter(x=>x!==item)))library()
  }
  row.append(load,remove);panel.append(row)
 }
}
$('save').onclick=()=>{
 const item=snapshot()
 const items=readStore('book',[]).filter(a=>keyOf(a)!==keyOf(item))
 if(writeStore('book',[item,...items])){
  $('message').textContent='★ Saved to My songbook on this browser.'
  library()
 }
}
$('book').onclick=()=>{library();$('library').hidden=!$('library').hidden}
let ownedFullscreen=false
function performanceMode(active){
 document.body.classList.toggle('perform',active)
 if(active){
  scrollTo(0,0)
  if(!document.fullscreenElement&&document.fullscreenEnabled){
   ownedFullscreen=true
   document.documentElement.requestFullscreen().catch(()=>{ownedFullscreen=false})
  }
 }else{
  if(ownedFullscreen&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  ownedFullscreen=false
 }
}
$('stage').onclick=()=>performanceMode(true)
$('exitStage').onclick=()=>performanceMode(false)
document.addEventListener('fullscreenchange',()=>{
 if(ownedFullscreen&&!document.fullscreenElement)performanceMode(false)
})
document.addEventListener('keydown',e=>{
 if(!document.body.classList.contains('perform')||document.querySelector('dialog').open||e.altKey||e.ctrlKey||e.metaKey)return
 if(e.key==='Escape')return performanceMode(false)
 if(e.target.matches('input,select,textarea'))return
 const dir={PageDown:1,ArrowDown:1,ArrowRight:1,PageUp:-1,ArrowUp:-1,ArrowLeft:-1}[e.key]
 if(dir){e.preventDefault();scrollBy(0,dir*Math.round(innerHeight*.65))}
 else if(e.code==='Space'&&!e.repeat&&!e.target.matches('button')){e.preventDefault();$('scroll').click()}
})
render()

// Cache only estimates. The key separates accounts, audio revisions and engine versions.
async function cacheId(parts){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['6.1.3',...parts])))
 return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}
function chordCache(action,key,value){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('navidrome-chords',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('estimates').createIndex('saved','saved')
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
   const db=request.result
   const tx=db.transaction('estimates',action==='get'?'readonly':'readwrite')
   const store=tx.objectStore('estimates')
   let result
   if(action==='get')result=store.get(key)
   else if(action==='clear')store.clear()
   else{
    store.put({saved:Date.now(),segments:value},key)
    const count=store.count()
    count.onsuccess=()=>{
     let extra=count.result-200
     if(extra<=0)return
     const oldest=store.index('saved').openCursor()
     oldest.onsuccess=()=>{
      const cursor=oldest.result
      if(cursor&&extra-->0){cursor.delete();cursor.continue()}
     }
    }
   }
   tx.oncomplete=()=>{db.close();resolve(result?.result?.segments)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
async function fetchSong(remote,signal){
 const {song,url,key}=remote
 const response=await fetch(url+'/rest/stream',{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',
  signal:AbortSignal.any([signal,AbortSignal.timeout(90000)]),
  body:new URLSearchParams({apiKey:key,c:'NavidromeChords',v:'1.16.1',id:song.id,format:'raw'})})
 if(!response.ok||/json|xml|text/.test(response.headers.get('content-type')))throw Error('Stream unavailable')
 const reader=response.body.getReader(),chunks=[]
 let size=0
 while(true){
  const {done,value}=await reader.read()
  if(done)break
  size+=value.length
  if(size>100*1024*1024){await reader.cancel();throw Error('Stream too large')}
  chunks.push(value)
 }
 return new Blob(chunks).arrayBuffer()
}

function localRecognition(){
 const audio=document.querySelector('audio'),timeline=$('timeline'),info=$('analysisInfo')
 const button=$('detect'),now=$('nowChord'),toggle=$('timelineToggle')
 let file,remote,worker,controller,generation=0,segments=[],active=-1,busy=false
 let anchor=0,since=0,paused=false,reported=false
 const auto=$('autoAnalyze')
 auto.checked=readStore('autoAnalyze',true)
 function finish(){
  generation++;worker?.terminate();worker=null;controller?.abort();busy=false
  button.textContent=remote?'Reanalyze':'Detect chords'
 }
 function clear(){
  document.dispatchEvent(new Event('recognition-reset'))
  finish();segments=[];active=-1
  timeline.replaceChildren();timeline.hidden=toggle.hidden=now.hidden=true
  $('analysis').hidden=true;$('certainty').textContent=''
 }
 function sync(song){
  reported=Number.isFinite(song.positionMs)
  if(reported){anchor=song.positionMs/1000;since=performance.now()}
  const stopped=['paused','stopped'].includes(song.state)
  if(!reported&&paused!==stopped){anchor=position();since=performance.now()}
  paused=stopped
 }
 function position(){
  return remote?anchor+(paused?0:(performance.now()-since)/1000):audio.currentTime
 }
 function update(){
  if(!segments.length)return
  const time=position()
  if(remote)document.dispatchEvent(new CustomEvent('song-position',{detail:time}))
  const i=segments.findLastIndex(s=>s.start<=time)
  if(i<0)return
  const {chord:c,confidence}=segments[i]
  const quality=!c?'Uncertain':confidence>.8?'High':confidence>.6?'Medium':'Low'
  $('certainty').textContent=(c?quality+' confidence':'Uncertain')+(remote?(reported?' · server time':' · approximate time'):'')
  now.textContent=c?label(c):'—'
  now.disabled=!c
  now.onclick=()=>{if(c)show(c)}
  if(i===active)return
  timeline.children[active]?.removeAttribute('aria-current')
  active=i
  const chip=timeline.children[i]
  chip.setAttribute('aria-current','true')
  timeline.scrollLeft+=chip.getBoundingClientRect().left-timeline.getBoundingClientRect().left-timeline.clientWidth/2+chip.offsetWidth/2
 }
 setInterval(()=>{if(remote&&segments.length)update()},200)
 function draw(){
  active=-1;timeline.replaceChildren()
  segments.forEach(({start,chord})=>{
   const chip=document.createElement('button'),time=document.createElement('time')
   time.textContent=Math.floor(start/60)+':'+String(Math.floor(start%60)).padStart(2,'0')+(start%1>.25?'.5':'')
   chip.append(time,chord?label(chord):'—')
   chip.onclick=()=>{if(remote){if(chord)show(chord)}else{audio.currentTime=start;update()}}
   timeline.append(chip)
  })
  update()
 }
 toggle.onclick=()=>{
  timeline.hidden=!timeline.hidden
  toggle.textContent=timeline.hidden?'Show timeline':'Hide timeline'
  active=-1;update()
 }
 audio.addEventListener('timeupdate',update)
 audio.addEventListener('seeked',update)
 $('notation').addEventListener('change',draw)
 $('audiofile').addEventListener('change',e=>{
  const selected=e.target.files[0];if(!selected)return
  remote=null;clear();file=selected
  $('analysis').hidden=false;info.textContent=file.name+' · local audio'
  e.target.value=''
 })
 function follow(source){
  if(!source){if(remote){remote=null;clear()}return}
  if(remote?.song.id===source.song.id&&remote.key===source.key&&remote.url===source.url&&remote.song.size===source.song.size&&remote.song.updated===source.song.updated){sync(source.song);return}
  if(!auto.checked&&file)return
  if(file){
   URL.revokeObjectURL(audio.src)
   audio.removeAttribute('src');audio.load();audio.hidden=true
   $('attach').textContent='Open audio'
  }
  if(!audio.paused)audio.pause()
  file=null;remote=source;clear()
  anchor=0;since=performance.now();paused=false;sync(source.song)
  if(auto.checked)run(false)
 }
 auto.onchange=()=>{
  writeStore('autoAnalyze',auto.checked)
  if(remote){clear();if(auto.checked)run(false)}
 }
 $('clearCache').onclick=async()=>{
  if(!confirm('Clear all saved chord estimates in this browser?'))return
  try{await chordCache('clear');$('message').textContent='Chord estimates cleared.'}
  catch{$('message').textContent='Storage unavailable.'}
 }
 function present(result,origin){
  finish();segments=result
  if(remote)document.dispatchEvent(new CustomEvent('song-chords',{detail:{id:remote.song.id,segments}}))
  timeline.hidden=toggle.hidden=now.hidden=!segments.length
  toggle.textContent='Hide timeline'
  const key=segments[0]?.key
  info.textContent=origin+' · '+(key?'Key ≈ '+label(key):'Key unknown')+' · '+(remote?.song.title||file?.name)
  info.title=info.textContent
  draw()
 }
 button.onclick=()=>run(Boolean(segments.length))
 async function run(force){
  if(busy){finish();info.textContent='Analysis canceled';return}
  if(!remote&&!file)return
  $('analysis').hidden=false
  const song=remote?.song
  if((song?.size??file?.size)>100*1024*1024||(song?song.duration>900:!Number.isFinite(audio.duration)||audio.duration>900)){
   info.textContent='Wait for audio to load, or choose a track up to 15 min / 100 MB.';return
  }
  busy=true;button.textContent='Cancel';info.textContent='Checking local cache…'
  const id=++generation
  controller=new AbortController()
  const fail=()=>{if(id===generation){finish();info.textContent='Analysis failed. Check audio access and format.'}}
  try{
   if(song&&document.documentElement.hasAttribute('data-shared')){
    const source=remote
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(115000)])
    const config=await fetch('/api/recognition',{signal,redirect:'error'}).then(r=>r.json())
    if(generation!==id)return
    if(config.publicURL===source.url){
     info.textContent='Checking shared cache and analyzing on server…'
     const res=await fetch('/api/recognition',{method:'POST',signal,redirect:'error',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id:song.id,apiKey:source.key,refresh:force})})
     if(id!==generation)return
     if(!res.ok){
      finish()
      info.textContent=({403:'Track access denied',413:'Track exceeds analysis limits',429:'Server busy. Retry shortly.'})[res.status]||'Server analysis failed. Retry or open a local file.'
      return
     }
     const result=await res.json()
     if(id!==generation)return
     return present(result.segments,({cached:'Server cache',shared:'Shared analysis',analyzed:'Server analysis'})[result.source])
    }
   }
   let key
   try{
    key=await cacheId(song?[remote.url,remote.key,song.id,song.duration,song.size,song.updated,song.suffix]:[file.name,file.size,file.lastModified])
    if(!force){
     const cached=await chordCache('get',key)
     if(id!==generation)return
     if(cached)return present(cached,'Cached')
    }
   }catch{/* Nonpersistent contexts can still analyze. */}
   if(id!==generation)return
   info.textContent=remote?'Reading Navidrome audio…':'Decoding locally…'
   const data=await (remote?fetchSong(remote,controller.signal):file.arrayBuffer())
   if(generation!==id)return
   const context=new OfflineAudioContext(1,1,16000)
   const decoded=await context.decodeAudioData(data)
   if(generation!==id)return
   if(decoded.duration>900)throw Error("Too long")
   const samples=new Float32Array(Math.floor(decoded.length/4))
   for(let ch=0;ch<decoded.numberOfChannels;ch++){
    const pcm=decoded.getChannelData(ch)
    for(let i=0,j=0;i<samples.length;i++,j+=4)samples[i]+=(pcm[j]+pcm[j+1]+pcm[j+2]+pcm[j+3])/(4*decoded.numberOfChannels)
   }
   const source=recognize.toString()+';onmessage=e=>postMessage(recognize(e.data,4000,p=>postMessage(p)))'
   const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
   try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
   worker.onerror=fail
   worker.onmessage=async e=>{
    if(generation!==id)return
    if(typeof e.data==='number'){info.textContent='Analyzing locally · '+e.data+'%';return}
    let origin='Estimated'
    try{if(key)await chordCache('put',key,e.data);else origin='Unsaved'}catch{origin='Unsaved'}
    if(id===generation)present(e.data,origin)
   }
   worker.postMessage(samples,[samples.buffer])
  }catch{fail()}
 }
 return follow
}
const followRecognition=localRecognition()
