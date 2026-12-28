// Runs in a worker. Each half-second frame votes for a concert-pitch chord.
function recognize(samples,rate,progress){
 const step=Math.round(rate/2)
 const n=Math.round(rate*.5)
 const window=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)))
 const coeff=Array.from({length:60},(_,j)=>2*Math.cos(2*Math.PI*440*2**((j+29-69)/12)/rate))
 const frame=new Float64Array(n),frames=[]
 const names='C C# D Eb E F F# G Ab A Bb B'.split(' ')
 for(let start=0;start<samples.length;start+=step){
  if(start%(step*20)===0)progress(Math.floor(100*start/samples.length))
  let energy=0
  for(let i=0;i<n;i++){
   const v=samples[start+i]||0
   frame[i]=v*window[i];energy+=v*v
  }
  if(energy/n<1e-7){frames.push(null);continue}
  // Goertzel power at each semitone from C2 to B6.
  const power=coeff.map(k=>{
   let a=0,b=0
   for(let i=0;i<n;i++){const next=frame[i]+k*a-b;b=a;a=next}
   return Math.sqrt(Math.max(0,a*a+b*b-k*a*b))
  })
  const chroma=new Float64Array(12)
  power.forEach((p,i)=>{
   if(p>=(power[i-1]||0)&&p>(power[i+1]||0))chroma[(i+5)%12]+=p
  })
  const total=chroma.reduce((a,b)=>a+b,0)
  const low=power.slice(0,20)
  const threshold=Math.max(total*.15,Math.max(...low)*.65)
  const peak=low.findIndex((v,i)=>v>=threshold&&v>=(low[i-1]||0)&&v>power[i+1])
  const bass=peak>=0?(peak+5)%12:-1
  frames.push(total?{bins:chroma.map(x=>x/total),bass}:null)
 }
 // Fit major and minor key profiles, then give in-key candidates a small tie break.
 const sum=new Float64Array(12)
 for(const f of frames)if(f)f.bins.forEach((v,i)=>sum[i]+=v)
 const keys=[]
 for(let r=0;r<12;r++)for(const minor of [false,true]){
  const profile=minor?[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17]:[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88]
  const mean=profile.reduce((a,b)=>a+b)/12
  const norm=Math.hypot(...profile.map(x=>x-mean))
  const score=profile.reduce((a,v,i)=>a+(v-mean)*sum[(i+r)%12],0)/norm
  keys.push({score,name:names[r]+(minor?'m':''),scale:(minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]).map(i=>(i+r)%12)})
 }
 keys.sort((a,b)=>b.score-a.score)
 const key=keys[0]
 const templates={'':[0,4,7],m:[0,3,7],7:[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],sus2:[0,2,7],sus4:[0,5,7]}
 const candidates=[]
 for(let r=0;r<12;r++)for(const [q,steps] of Object.entries(templates)){
  const tones=steps.map(t=>(r+t)%12)
  candidates.push({r,tones,name:names[r]+q,bonus:tones.every(t=>key.scale.includes(t))?.018:0})
 }
 const votes=frames.map((f,i)=>{
  if(!f)return {chord:null,confidence:0}
  const bins=f.bins.map((x,j)=>.76*x+.12*(frames[i-1]?.bins[j]??x)+.12*(frames[i+1]?.bins[j]??x))
  let best=0,second=0,winner
  for(const c of candidates){
   const levels=c.tones.map(t=>bins[t])
   const mass=levels.reduce((a,b)=>a+b)
   if(mass<.48||Math.min(...levels)<.045)continue
   const score=mass+.34*Math.min(...levels)+c.bonus+(f.bass===c.r?.07:0)-(levels.length===4?.118:0)
   if(score>best){second=best;best=score;winner=c}
   else second=Math.max(second,score)
  }
  if(!winner||best<.55)return {chord:null,confidence:0}
  const invert=f.bass!==winner.r&&winner.tones.includes(f.bass)&&
   (frames[i-1]?.bass===f.bass||frames[i+1]?.bass===f.bass)
  return {chord:winner.name+(invert?'/'+names[f.bass]:''),confidence:Math.min(1,.6*best+1.6*(best-second))}
 })
 // Suppress isolated switches without bridging silent frames.
 const smooth=votes.map((v,i)=>{
  const left=votes[i-1],right=votes[i+1]
  if(!frames[i]||!left||!right||left.chord===v.chord||right.chord===v.chord)return v
  if(left.chord===right.chord)return left
  if(v.confidence<.74&&left.chord&&right.chord)return left.confidence>=right.confidence?left:right
  return v
 })
 // Hold the previous stable estimate through an isolated weak vote.
 // Never extend across silence or replace a clearly supported fast change.
 for(let i=1;i<smooth.length-1;i++){
  const prev=smooth[i-1],v=smooth[i],next=smooth[i+1]
  if(prev.chord&&prev.confidence>.35&&v.chord&&v.chord!==prev.chord&&v.chord!==next.chord&&v.confidence<.88){
   smooth[i]={chord:prev.chord,confidence:.35}
  }
 }
 const segments=[]
 smooth.forEach(({chord,confidence},i)=>{
  const last=segments.at(-1)
  if(!last||last.chord!==chord)segments.push({start:i*step/rate,chord,confidence,count:1})
  else last.confidence+=(confidence-last.confidence)/++last.count
 })
 if(segments.length)segments[0].key=key.score>0&&segments.some(s=>s.chord)?key.name:null
 return segments
}
if(typeof module!=='undefined')module.exports=recognize
