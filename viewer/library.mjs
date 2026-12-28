import {setTimeout as sleep} from 'node:timers/promises'

export function inWindow(hour,start,end){
 return start===end|| (start<end?hour>=start&&hour<end:hour>=start||hour<end)
}
export function nextRun(time,settings){
 if(!settings.enabled)return null
 const date=new Date(time)
 if(!inWindow(date.getUTCHours(),settings.start,settings.end)){
  if(date.getUTCHours()>=settings.start)date.setUTCDate(date.getUTCDate()+1)
  date.setUTCHours(settings.start,0,0,0)
 }
 return date.getTime()
}

export function scheduleLibrary({db,apiKey,call,estimate,cacheKey}){
 if(!apiKey)throw Error('Missing library key')
 db.exec('CREATE TABLE IF NOT EXISTS scheduler (id INTEGER PRIMARY KEY, state TEXT)')
 const save=db.prepare('INSERT OR REPLACE INTO scheduler VALUES(1,?)')
 const saved=JSON.parse(db.prepare('SELECT state FROM scheduler WHERE id=1').get()?.state||'{}')
 let settings=saved.settings||{enabled:false,minutes:30,start:0,end:0}
 let report=saved.report||{phase:'Ready'}
 let due=nextRun(saved.due||Date.now(),settings)
 let running=false,interrupt=false,closed=false,manual=false
 if(report.phase==='Scanning'||report.phase==='Analyzing')report.phase='Interrupted'
 const exists=db.prepare('SELECT 1 FROM results WHERE id=?')
 const stats=db.prepare('SELECT count(*) AS entries,coalesce(sum(length(estimates)),0) AS bytes FROM results')
 function persist(){if(!closed)save.run(JSON.stringify({settings,report,due}))}
 function stopped(){return closed||interrupt||(!manual&&(!settings.enabled||!inWindow(new Date().getUTCHours(),settings.start,settings.end)))}
 async function scan(force){
  if(running||closed)return
  running=true;interrupt=false;manual=force;due=null
  report={phase:'Scanning',started:Date.now(),total:0,cached:0,processed:0,failed:0,skipped:0,failedTitles:[]}
  persist()
  try{
   const seen=new Set(),queue=[]
   let offset=0
   while(!stopped()){
    const res=await call(apiKey,'search3',{query:'',songOffset:offset,songCount:250,artistCount:0,albumCount:0})
    const data=(await res.json())['subsonic-response']
    if(!res.ok||data?.status!=='ok')throw Error()
    const songs=data.searchResult3?.song||[]
    if(!songs.length)break
    offset+=songs.length
    const before=seen.size
    for(const song of songs){
     if(seen.has(song.id))continue
     seen.add(song.id)
     report.total++
     if(exists.get(cacheKey(song)))report.cached++
     else if(song.duration>900||song.size>104857600)report.skipped++
     else queue.push(song)
    }
    if(before===seen.size)throw Error()
   }
   // Never cycle the entire library through a smaller cache.
   const slots=Math.max(0,5000-report.cached)
   report.skipped+=Math.max(0,queue.length-slots)
   report.phase='Analyzing'
   for(const song of queue.slice(0,slots)){
    if(stopped())break
    report.current=[song.artist,song.title].filter(Boolean).join(' — ')
    while(!stopped()){
     try{
      const result=await estimate(song,apiKey)
      if(result.source==='analyzed')report.processed++
      else report.cached++
     }catch(e){
      if(e.status===429){await sleep(1000);continue}
      report.failed++
      if(report.failedTitles.length<5)report.failedTitles.push(report.current)
     }
     break
    }
   }
   report.phase=stopped()?'Stopped':'Complete'
  }catch{report.phase='Scan failed. Check server and library key.'}
  finally{
   running=false;report.finished=Date.now();delete report.current
   due=nextRun(Date.now()+settings.minutes*60000,settings)
   persist()
  }
 }
 function tick(){if(!running&&due!==null&&due<=Date.now())void scan(false)}
 const timer=setInterval(tick,2000)
 timer.unref()
 function control(input){
  if(input.apiKey!==apiKey)throw Object.assign(Error(),{status:403})
  if(input.action==='configure'){
   const {enabled,minutes,start,end}=input
   if(typeof enabled!=='boolean'||![start,end].every(x=>Number.isInteger(x)&&x>=0&&x<24)||!Number.isInteger(minutes)||minutes<1||minutes>10080)
    throw Object.assign(Error(),{status:400})
   settings={enabled,minutes,start,end}
   due=running?null:nextRun(Date.now(),settings)
   persist()
  }else if(input.action==='run')void scan(true)
  else if(input.action==='stop')interrupt=true
  return {settings,report,due,running,stats:stats.get()}
 }
 return {control,close(){closed=true;clearInterval(timer)}}
}
