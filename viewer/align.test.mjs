import assert from 'node:assert/strict'
import {align,lyricRows} from './align.mjs'

const lines=['Verse 1:','C     G','Tea time','Bridge','Go'].map(value=>({value}))
assert.deepEqual(lyricRows(lines).map(r=>r.row),[2,4])
const logits=new Float32Array(500*32).fill(-9)
for(let i=0;i<500;i++)logits[i*32]=5
for(const [i,char] of [6,5,7,6,10,17,5,21,8].entries()){
 const frame=[25,27,30,45,50,55,58,401,405][i]
 logits[frame*32+char]=10
}
const rows=align(lines,logits)
assert.deepEqual(rows.flatMap(r=>r.words.map(w=>w.at)),[.5,.9,8.02])
assert.equal(rows[0].words[1].offset,4)
assert.ok(rows.every(r=>r.words.every(w=>w.support===1)))
assert.ok(rows.every(r=>r.words.every(w=>!('token' in w))))
console.log('Synthetic alignment, chord-row filtering and timing-only output passed')
