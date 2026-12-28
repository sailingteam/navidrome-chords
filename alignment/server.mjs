import {createServer} from 'node:http'
import ort from 'onnxruntime-node'
const model=await ort.InferenceSession.create('model.onnx',{intraOpNumThreads:4,interOpNumThreads:1})
console.log('Local aligner ready',model.inputNames,model.outputNames)
let busy=false
createServer(async(req,res)=>{
 if(req.method!=='POST'||busy){res.writeHead(503);res.end();return}
 busy=true
 try{
  const chunks=[]
  let n=0
  for await(const chunk of req){
   n+=chunk.length
   if(n>57600000)throw Error('Length')
   chunks.push(chunk)
  }
  const buf=Buffer.concat(chunks)
  const samples=new Float32Array(buf.buffer,buf.byteOffset,n/4)
  const outputs=[]
  // A one-second overlap on either side keeps word boundaries away from chunk edges.
  const stride=320, size=16000*12
  for(let start=0;start<samples.length;start+=size){
   const left=Math.max(start-16000,0)
   const x=samples.slice(left,start+size+16000)
   if(x.length<400)break
   let sum=0,power=0
   for(const v of x){sum+=v;power+=v*v}
   const mean=sum/x.length,scale=Math.sqrt(power/x.length-mean*mean+1e-7)
   for(let i=0;i<x.length;i++)x[i]=(x[i]-mean)/scale
   const feeds={input_values:new ort.Tensor('float32',x,[1,x.length])}
   if(model.inputNames.includes('attention_mask'))feeds.attention_mask=new ort.Tensor('int64',new BigInt64Array(x.length).fill(1n),[1,x.length])
   const out=(await model.run(feeds)).logits
   if(out.dims[2]!==32)throw Error('Output')
   outputs.push(Buffer.from(out.data.slice((start-left)/stride*32,(start-left+size)/stride*32).buffer))
  }
  res.end(Buffer.concat(outputs))
 }catch(e){console.error(e.message.slice(0,120));res.writeHead(500);res.end()}
 finally{busy=false}
}).listen(8090)
