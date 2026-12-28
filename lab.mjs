import fs from 'node:fs'
import assert from 'node:assert/strict'
import {randomInt} from 'node:crypto'
const url='http://127.0.0.1:47833'
const file='.lab/login.json'
const init=!fs.existsSync(file)
const login=init?{username:'labadmin',password:crypto.randomUUID()}:JSON.parse(fs.readFileSync(file))
const save=()=>fs.writeFileSync(file,JSON.stringify(login,null,2),{mode:0o600})
const post=(path,body,method='POST',headers={})=>fetch(url+path,{method,redirect:'error',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
const auth=await post(init?'/auth/createAdmin':'/auth/login',{username:login.username,password:login.password})
assert.ok(auth.ok,'Lab sign-in failed. Check .lab/login.json and the lab data volume.')
if(init)save()
const {token}=await auth.json()
const headers={'x-nd-authorization':'Bearer '+token}
if(!login.apiKey){
 const apiKey='nds_'+Array.from({length:22},()=>'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'[randomInt(62)]).join('')
 const res=await post('/api/player',{name:'Chords lab viewer',apiKey},'POST',headers)
 assert.ok(res.ok,'Cannot register lab player')
 login.apiKey=apiKey
 save()
}
if(!process.argv.includes('--verify-only')){
 const plugin=await post('/api/plugin/chords',{enabled:true},'PUT',headers)
 assert.ok(plugin.ok,'Plugin enable failed')
}
async function rest(path,args){
 const body=new URLSearchParams({f:'json',v:'1.16.1',c:'ChordsLab',apiKey:login.apiKey,...args})
 const response=await fetch(url+'/rest/'+path,{method:'POST',body,redirect:'error'})
 const data=(await response.json())['subsonic-response']
 assert.equal(data.status,'ok')
 return data
}
const expected=new Map([
 ['Empty Pier',['Verse','D                G','Footsteps on the empty pier','Bm                   A','Counting clouds that disappear']],
 ['Beacon',['C      G/B','Find a beacon']],
 ['Fallback',['Local fallback verified']],
 ['No Chart',[]]
])
for(const title of [...expected.keys()]){
 const data=await rest('search3',{query:title,songCount:100})
 const song=data.searchResult3.song?.find(s=>s.album==='Lab'&&s.title===title&&s.duration===8)
 assert.ok(song,'Missing lab track: '+title)
 const v=await rest('getLyricsBySongId',{id:song.id})
 const lines=v.lyricsList?.structuredLyrics?.[0]?.line?.map(l=>l.value)??[]
 assert.deepEqual(lines,expected.get(song.title),song.title)
 expected.delete(song.title)
 console.log('PASS',song.title)
}
assert.equal(expected.size,0,'Missing lab tracks')
