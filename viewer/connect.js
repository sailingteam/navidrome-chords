(()=>{
if(document.documentElement.hasAttribute('data-shared'))$('sharedNotice').hidden=false
let session, timer, revision=0, following=false, shown='', artwork, searchId=0, pollId=0
const status=text=>$('status').textContent=text
const badge=document.querySelector('header small')
const note=e=>status(e.name==='TimeoutError'?'Server timed out':e instanceof TypeError?'Cannot reach server':e.message)
async function request(path,args={},image=false){
 const s=session
 const response=await fetch(s.url+path,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',
 signal:AbortSignal.timeout(8000),body:new URLSearchParams({apiKey:s.key,c:'NavidromeChords',v:'1.16.1',f:'json',...args})})
 if(!response.ok)throw Error('Server returned HTTP '+response.status)
 if(image&&response.headers.get('content-type')?.startsWith('image/'))return response.blob()
 const data=(await response.json())['subsonic-response']
 if(data?.status!=='ok')throw Error(data?.error?.code===40?'Sign-in failed. Check the API key.':'Request failed · '+(data?.error?.code||'invalid response'))
 return data
}
function clearCover(){
 $('cover').hidden=true
 if(artwork)URL.revokeObjectURL(artwork)
 artwork=null
}
function display(song,chart){
 clearCover();stop()
 $('songs').selectedIndex=-1
 track=[song.title,[song.artist,song.album,song.duration?Math.floor(song.duration/60)+':'+String(Math.floor(song.duration%60)).padStart(2,'0'):''].filter(Boolean).join(' · '),chart,true]
 $('reset').click()
}
// Join independently arriving lyrics, word timestamps and detected concert chords.
let alignment,detected,offset=0
function resetTiming(){
 if(alignment?.showing&&track===alignment.track){
  track[2]=alignment.original
  track[3]=true
  render()
 }
 alignment=null;detected=null;offset=0
 $('tvControls').hidden=true;$('tvStatus').textContent=''
 $('alignment').hidden=$('swapChart').hidden=$('timingTools').hidden=true
}
document.addEventListener('recognition-reset',resetTiming)
$('autoAnalyze').addEventListener('change',()=>{
 if(following&&$('autoAnalyze').checked){shown='';void poll()}
})
document.addEventListener('song-chords',e=>{
 detected=e.detail
 if(alignment?.id===detected.id)combine()
})
function timedRows(set,duration){
 const lines=set.line
 return lines.flatMap((line,i)=>{
  if(!Number.isFinite(line.start)||!line.value.trim())return []
  const text=line.value.trim()
  const at=line.start/1000
  const end=Math.min(at+8,(lines[i+1]?.start??duration*1000)/1000)
  const words=[...text.matchAll(/\S+/g)].map(m=>({
   offset:m.index,at:at+(end-at)*m.index/text.length,
   end:at+(end-at)*(m.index+m[0].length)/text.length,support:1
  }))
  return [{row:i,words}]
 })
}
async function prepareTiming(song,set){
 if(!set?.line?.length||!following||!$('autoAnalyze').checked||session.demo)return
 const timed=set.synced&&set.line.some(l=>Number.isFinite(l.start))
 if(!timed&&(!['eng','en'].includes(set.lang)||!document.documentElement.hasAttribute('data-shared')))return
 const a=alignment={id:song.id,original:track[2],track,set,showing:false,timed}
 const s=session
 try{
  if(timed)a.rows=timedRows(set,song.duration)
  else{
   const config=await fetch('/api/recognition',{redirect:'error'}).then(r=>r.json())
   if(!config.alignment||config.publicURL!==s.url||alignment!==a)return
   $('alignment').hidden=false
   $('timingStatus').textContent='Matching words to vocals locally…'
   for(let attempt=0;attempt<65;attempt++){
    if(alignment!==a)return
    const res=await fetch('/api/alignment',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({apiKey:s.key,id:song.id}),signal:AbortSignal.timeout(320000)})
    if(res.status===429){await new Promise(r=>setTimeout(r,5000));continue}
    if(!res.ok)throw Error()
    a.rows=(await res.json()).rows
    break
   }
  }
  if(a!==alignment)return
  if(!a.rows?.length)throw Error()
  $('alignment').hidden=false
  $('timingStatus').textContent='Waiting for detected chords…'
  combine()
 }catch{
  if(a===alignment)$('timingStatus').textContent='Timing unavailable · original chart'
 }
}
function combine(){
 const a=alignment
 if(!a?.rows||a.id!==detected?.id||track!==a.track)return
 const segments=detected.segments
 const out=[],ranges=[]
 for(const row of a.rows){
  const text=a.set.line[row.row].value.trim()
  const words=row.words
  // Avoid holding a lyric across long instrumental breaks.
  for(let i=0;i<words.length;){
   let j=i+1
   while(j<words.length&&words[j].at-words[j-1].end<5)j++
   const part=words.slice(i,j),changes=[]
   let line='',last=i===0?0:words[i].offset,prev
   for(const w of part){
    const t=w.at+offset
    const seg=segments.findLast(s=>s.start<=t+.08)
    if(seg?.chord&&seg.chord!==prev){
     line+=text.slice(last,w.offset)+'['+seg.chord+']'
     last=w.offset
     changes.push(t)
    }
    prev=seg?.chord
   }
   line+=text.slice(last,words[j]?.offset)
   out.push(line.trim())
   ranges.push({start:part[0].at+offset,end:part.at(-1).end+offset+.65,changes,
    low:part.reduce((sum,w)=>sum+w.support,0)/part.length<.45})
   i=j
  }
 }
 a.ranges=ranges;a.chart=out.join('\n')
 if(!a.initialized){a.showing=true;a.initialized=true}
 $('swapChart').hidden=false
 drawAlignment()
}
function drawAlignment(){
 const a=alignment
 if(!a||track!==a.track)return
 $('tvControls').hidden=!session?.tv||a.timed
 track[2]=a.showing?a.chart:a.original
 track[3]=!a.showing
 $('timingStatus').textContent=a.showing?(a.timed?'Synced lines · estimated words':'Estimated vocals')+' · '+a.ranges.length+' lines':'Original chart'
 $('swapChart').textContent=a.showing?'Original chart':'Detected chords'
 $('timingTools').hidden=!a.showing
 $('delay').textContent=offset+' s'
 render()
 a.ranges.forEach((r,j)=>{if(a.showing&&r.low&&$('sheet').children[j])$('sheet').children[j].dataset.low='true'})
}
$('swapChart').onclick=()=>{alignment.showing=!alignment.showing;drawAlignment()}
$('tvSave').onclick=async()=>{
 const a=alignment,s=session
 if(!a||!s?.tv)return
 const mode=$('tvMode').value
 $('tvSave').disabled=true
 $('tvStatus').textContent='Saving…'
 try{
  const res=await fetch('/api/tv',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},
   body:JSON.stringify({apiKey:s.key,id:a.id,mode,delay:offset})})
  if(!res.ok)throw Error()
  if(a===alignment)$('tvStatus').textContent=(mode==='off'?'Removed':'Saved')+' · Allow 5 minutes for Navidrome to refresh.'
 }catch{if(a===alignment)$('tvStatus').textContent='TV export failed. Check access and storage.'}
 finally{$('tvSave').disabled=false}
}
$('earlier').onclick=()=>{offset=Math.max(-30,offset-.5);combine()}
$('later').onclick=()=>{offset=Math.min(30,offset+.5);combine()}
document.addEventListener('song-position',e=>{
 const a=alignment
 if(!a?.showing||track!==a.track)return
 const time=e.detail
 const i=a.ranges.findLastIndex(r=>r.start<=time)
 const range=a.ranges[i]
 const rows=$('sheet').children
 if(a.first!==rows[0]){
  a.first=rows[0];a.active=null
  a.ranges.forEach((r,j)=>{if(r.low&&rows[j])rows[j].dataset.low='true'})
 }
 const row=range&&time<range.end?rows[i]:null
 if(a.active!==row){
  a.active?.querySelector('.sounding')?.classList.remove('sounding')
  a.active?.classList.remove('playing')
  a.active=row
  row?.classList.add('playing')
  if(row&&$('followLine').checked&&!running){
   const rect=row.getBoundingClientRect()
   if(rect.top<60||rect.bottom>innerHeight-document.querySelector('footer').offsetHeight-25)
    window.scrollBy({top:rect.top-innerHeight*.24,behavior:'smooth'})
  }
 }
 if(row){
  const active=range.changes.findLastIndex(t=>t<=time)
  row.querySelectorAll('.chord').forEach((el,j)=>el.classList.toggle('sounding',j===active))
 }
})
async function select(song){
 const rev=++revision
 shown=song.id
 display(song,'Loading chart…')
 try{
 const data=await request('/rest/getLyricsBySongId',{id:song.id})
 if(rev!==revision)return
 const sets=data.lyricsList?.structuredLyrics||[]
 const set=session.tvConfigured&&sets[0]?.synced&&sets[1]?.lang==='und'&&!sets[1].synced
  ?{...sets[1],lang:sets[0].lang}:sets[0]
 const chart=set?.line?.map(l=>l.value).join('\n')
 display(song,chart?.trim()?chart:'No chart available for this song.')
 void prepareTiming(song,set)
 if(song.coverArt){
 try{
 const blob=await request('/rest/getCoverArt',{id:song.coverArt,size:320},true)
 if(rev!==revision||!(blob instanceof Blob))return
 artwork=URL.createObjectURL(blob)
 $('cover').src=artwork;$('cover').hidden=false
 }catch{/* Artwork is optional. */}
 }
 }catch(e){if(rev===revision){shown='';display(song,'Chart unavailable.');note(e)}}
}
function pauseFollow(){
 followRecognition(null)
 following=false;pollId++;revision++;shown=''
 $('follow').hidden=!session
 status(session?'Manual selection':'Offline songbook')
}
async function poll(){
 if(!following)return
 const id=++pollId
 try{
 const data=await request('/rest/getNowPlaying')
 if(id!==pollId)return
 const song=data.nowPlaying?.entry?.[0]
 if(!song||song.state==='stopped'){
 followRecognition(null)
 status('Nothing playing')
 if(shown!==null){shown=null;revision++;display({title:'Nothing playing'},'Search the library or start playback.')}
 return
 }
 status('Following '+(song.playerName||song.username||'playback'))
 if(!session.demo)followRecognition({song,key:session.key,url:session.url})
 if(song.id!==shown)await select(song)
 }catch(e){if(id===pollId)note(e)}
}
function follow(){following=true;$('follow').hidden=true;poll()}
function disconnect(){
 clearInterval(jobTimer);$('jobs').hidden=true
 clearInterval(timer);session=null;pauseFollow();searchId++
 $('settings').textContent='Connect';badge.textContent='Offline'
 $('search').hidden=$('next').hidden=true
 $('results').replaceChildren();$('query').value='';$('key').value=''
 clearCover();$('songs').selectedIndex=0;$('songs').onchange()
}
async function connect(url,key){
 const s=session={url,key}
 status('Connecting…')
 $('settings').textContent='Disconnect'
 try{
 const data=await request('/rest/ping')
 if(session!==s)return
 const demo=data.type==='simulator'&&url===location.origin
 s.demo=demo
 if(!demo&&document.documentElement.hasAttribute('data-shared'))await setupJobs(s)
 if(session!==s)return
 $('next').hidden=!demo;badge.textContent=demo?'Demo':'Connected'
 $('login').hidden=true;$('key').value='';$('search').hidden=false
 follow();timer=setInterval(poll,5000)
 }catch(e){if(session===s){disconnect();$('login').hidden=false;note(e)}}
}
let jobTimer
for(let i=0;i<24;i++)for(const el of ['jobStart','jobEnd'])$(el).add(new Option(String(i).padStart(2,'0')+':00',i))
async function setupJobs(s){
 try{
  const config=await fetch('/api/recognition',{redirect:'error'}).then(r=>r.json())
  if(s!==session||!config.library||config.publicURL!==s.url)return
  s.tvConfigured=config.tv
  await jobs('status',true)
  if(s===session&&!$('jobs').hidden)jobTimer=setInterval(()=>jobs('status'),3000)
 }catch{/* The viewer also works without library management. */}
}
async function jobs(action,initial=false){
 const s=session
 if(!s)return
 const body={apiKey:s.key,action}
 if(action==='configure')Object.assign(body,{enabled:$('jobEnabled').checked,minutes:+$('jobMinutes').value,start:+$('jobStart').value,end:+$('jobEnd').value})
 try{
  const response=await fetch('/api/library',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(6000)})
  if(!response.ok)throw Error()
  const {settings,report:r,stats,due,running}=await response.json()
  if(s!==session)return
  $('jobs').hidden=false
  s.tv=s.tvConfigured
  if(initial){
   $('jobEnabled').checked=settings.enabled;$('jobMinutes').value=settings.minutes
   $('jobStart').value=settings.start;$('jobEnd').value=settings.end
  }
  const completed=(r.cached||0)+(r.processed||0)+(r.failed||0)+(r.skipped||0)
  $('jobSummary').textContent=r.phase+' · '+completed+'/'+(r.total||0)
  $('jobProgress').max=r.total||1;$('jobProgress').value=completed
  $('jobCounts').textContent=[(r.processed||0)+' analyzed',(r.cached||0)+' reused',(r.skipped||0)+' skipped',(r.failed||0)+' failed'].join(' · ')
  $('jobCurrent').textContent=r.current||r.failedTitles?.join(', ')||''
  const local=t=>new Date(t).toLocaleString()
  $('jobStats').textContent=stats.entries+' / 5,000 cached · '+(stats.bytes/1048576).toFixed(2)+' MiB estimates'+(r.finished?' · Last run '+local(r.finished):'')+(due?' · Next check '+local(due):settings.enabled?'':' · Schedule off')
  $('jobRun').disabled=running;$('jobStop').disabled=!running
  if(action!=='status')$('jobNotice').textContent=action==='configure'?'Schedule saved':action==='stop'?'Stop requested':'Scan requested'
 }catch{if(session===s&&!initial)$('jobNotice').textContent='Library request failed. Check your connection.'}
}
$('jobRun').onclick=()=>jobs('run')
$('jobStop').onclick=()=>jobs('stop')
$('jobSettings').onsubmit=e=>{e.preventDefault();jobs('configure')}
$('login').onsubmit=e=>{
 e.preventDefault()
 const u=new URL($('endpoint').value)
 if(u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))return status('Use HTTPS or local HTTP without credentials or query parameters.')
 if(!session)connect(u.href.replace(/\/+$/,''),$('key').value)
}
$('settings').onclick=()=>session?disconnect():$('login').hidden=!$('login').hidden
$('follow').onclick=follow
$('next').onclick=async()=>{
 const s=session
 try{await request('/demo/next');if(s===session)follow()}catch(e){if(s===session)note(e)}
}
$('search').onsubmit=async e=>{
 e.preventDefault()
 const id=++searchId,results=$('results')
 results.textContent='Searching…'
 try{
 const data=await request('/rest/search3',{query:$('query').value,songCount:12,albumCount:0,artistCount:0})
 if(id!==searchId)return
 results.replaceChildren()
 for(const song of data.searchResult3?.song||[]){
 const b=document.createElement('button')
 b.textContent=song.title+' · '+song.artist
 b.onclick=()=>{pauseFollow();select(song);results.replaceChildren()}
 results.append(b)
 }
 if(!results.childElementCount)results.textContent='No matches'
 }catch(e){if(id===searchId)results.textContent='Search failed. Try again.'}
}
for(const el of [$('songs'),$('file')])el.addEventListener('change',()=>{pauseFollow();clearCover()},true)
$('audiofile').addEventListener('change',e=>{
 if(session&&e.target.files.length)pauseFollow()
},true)
document.addEventListener('arrangement-open',()=>{pauseFollow();clearCover();$('results').replaceChildren()})
if(document.documentElement.hasAttribute('data-demo')&&location.hostname==='127.0.0.1'){
 $('endpoint').value=location.origin
 connect(location.origin,'demo')
}
})()
