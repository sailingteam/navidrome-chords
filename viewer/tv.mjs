import {writeFile,rename,rm} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'

const pad=(x,n=2)=>String(x).padStart(n,'0')
const timestamp=ms=>pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+','+pad(ms%1000,3)
export function srt(lines){
 return lines.map(({start,end,value},i)=>{
  const stop=Math.max(start+1,Math.min(end,lines[i+1]?.start??Infinity))
  return (i+1)+'\n'+timestamp(start)+' --> '+timestamp(stop)+'\n'+value
 }).join('\n\n')
}

export function tvCues(set,rows,segments,mode,delay=0){
 const cues=[]
 for(const {row,words} of rows){
  const text=set.line[row].value.trim()
  for(let i=0;i<words.length;){
   let j=i+1
   while(j<words.length&&words[j].at-words[j-1].end<5)j++
   const first=i?words[i].offset:0
   const part=text.slice(first,words[j]?.offset).trimEnd()
   let chords='',inline='',prev,last=0
   for(const word of words.slice(i,j)){
    const c=segments.findLast(s=>s.start<=word.at+delay+.08)?.chord
    const pos=word.offset-first
    if(c&&prev!==c){
     inline+=part.slice(last,pos)+'['+c+']'
     last=pos
     const gap=Array.from(part.slice(0,pos)).length-Array.from(chords).length
     chords+=' '.repeat(Math.max(chords?1:0,gap))+c
    }
    prev=c
   }
   // SRT parsers trim leading spaces. A zero-width word joiner protects the indent.
   if(chords.startsWith(' '))chords='\u2060'+chords
   const value=mode==='inline'?inline+part.slice(last):chords?chords+'\n'+part:part
   const start=Math.max(0,Math.round((words[i].at+delay)*1000))
   const end=Math.round((words[j-1].end+delay+.65)*1000)
   if(value&&end>0)cues.push({start,end,value})
   i=j
  }
 }
 return cues
}

export async function writeTV(dir,song,mode,set,rows,segments,delay){
 if(!/^[a-zA-Z0-9_-]{1,128}$/.test(song.id))throw Error('Invalid ID')
 const path=join(dir,song.id+'.json')
 if(mode==='off'){await rm(path,{force:true});return {mode}}
 const cues=tvCues(set,rows,segments,mode,delay)
 if(!cues.length)throw Error('No cues')
 const original=set.line.map(l=>l.value).join('\n')
 const content=JSON.stringify({artist:song.artist,title:song.title,lang:set.lang,original,srt:srt(cues),mode})
 if(Buffer.byteLength(content)>262144)throw Error('Export too large')
 const temp=join(dir,randomUUID()+'.tmp')
 try{
  await writeFile(temp,content,{flag:'wx'})
  await rename(temp,path)
 }finally{await rm(temp,{force:true})}
 return {mode,count:cues.length}
}
