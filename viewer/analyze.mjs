import {parentPort,workerData} from 'node:worker_threads'
import recognize from './engine.js'

// Same 16 kHz to 4 kHz averaging as the browser decoder.
const pcm=new Float32Array(workerData)
const samples=new Float32Array(Math.floor(pcm.length/4))
for(let i=0,j=0;i<samples.length;i++,j+=4)
 samples[i]=(pcm[j]+pcm[j+1]+pcm[j+2]+pcm[j+3])/4
parentPort.postMessage(recognize(samples,4000,()=>{}))
