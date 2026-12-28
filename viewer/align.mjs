import {parentPort,workerData} from 'node:worker_threads'

const vocab="     ETAONIHSRDLUMWCFGYPBVK'XJQZ"
const chord=/^[A-H][#b]?(?:maj|min|dim|aug|sus|add|m|[0-9#b()+-])*(?:\/[A-H][#b]?)?$/
export function lyricRows(lines){
 const result=[]
 for(const [row,line] of lines.entries()){
  const text=line.value.trim(),parts=text.split(/\s+/)
  if(!text||/^(?:intro|outro|instrumental|interlude|solo|verse|chorus|bridge|coda|riff|guitar solo)\b[:\s\d-]*$/i.test(text)||/^\[.*\]$/.test(text))continue
  const count=parts.filter(t=>chord.test(t)).length
  if(count===parts.length||count>=2&&count/parts.length>=.4)continue
  const words=[]
  for(const m of text.matchAll(/\S+/gu)){
   const token=m[0].toUpperCase().replace(/’/g,"'").replace(/[^A-Z]/g,'')
   if(token)words.push({offset:m.index,token})
  }
  if(words.length)result.push({row,words})
 }
 return result
}

// Monotonic forced alignment. Keep only two score rows and one backpointer bit per state.
export function align(lines,logits){
 const rows=lyricRows(lines),letters=[],words=[]
 for(const row of rows)for(const word of row.words){
  const start=letters.length
  for(const char of word.token)letters.push(vocab.indexOf(char))
  words.push({start,end:letters.length,word})
 }
 const frames=logits.length/32,n=letters.length
 if(!n||n>frames||n*frames>180000000)throw Error('Unsupported transcript length')
 const width=n+1
 const back=new Uint8Array(Math.ceil(width*frames/8))
 const inside=new Uint8Array(width).fill(1)
 for(const w of words)inside[w.start]=0
 inside[n]=0
 const dp=new Float64Array(width).fill(-Infinity)
 dp[0]=0
 const scores=new Float32Array(32)
 for(let t=0;t<frames;t++){
  const k=t*32
  let best=-Infinity
  for(let j=5;j<32;j++)best=Math.max(best,logits[k+j])
  const top=Math.max(best,logits[k],logits[k+4])
  for(let j=5;j<32;j++)scores[j]=Math.max(-11,logits[k+j]-top)+Math.max(0,Math.min(4,best-Math.max(logits[k],logits[k+4])))
  for(let j=Math.min(n,t+1);j>=Math.max(1,n-frames+t+1);j--){
   const advance=dp[j-1]+scores[letters[j-1]]
   const stay=dp[j]-(inside[j]?.085:0)
   if(advance>stay){
    dp[j]=advance
    const bit=t*width+j
    back[bit>>3]|=1<<(bit&7)
   }else dp[j]=stay
  }
 }
 const times=new Int32Array(n)
 for(let t=frames-1,j=n;t>=0&&j;t--){
  const bit=t*width+j
  if(back[bit>>3]&(1<<(bit&7)))times[--j]=t
 }
 for(const {start,end,word} of words){
  let hits=0
  for(let j=start;j<end;j++){
   const k=times[j]*32
   if(logits[k+letters[j]]>=Math.max(...logits.subarray(k,k+32))-1)hits++
  }
  word.at=times[start]/50
  word.end=times[end-1]/50+.16
  word.support=hits/(end-start)
  delete word.token
 }
 return rows
}
if(parentPort)parentPort.postMessage(align(workerData.lines,new Float32Array(workerData.buffer)))
