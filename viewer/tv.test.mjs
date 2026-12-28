import assert from 'node:assert/strict'
import {tvCues} from './tv.mjs'
const set={line:[{value:'Žuti sat'}]}
const rows=[{row:0,words:[{at:1,end:1.3,offset:0},{at:2,end:2.3,offset:5}]}]
const chords=[{start:0,chord:'Am'},{start:2,chord:'G/B'}]
const inline=tvCues(set,rows,chords,'inline')
assert.equal(inline[0].value,'[Am]Žuti [G/B]sat')
assert.equal(inline[0].start,1000)
const above=tvCues(set,rows,chords,'above')
assert.equal(above[0].value,'Am   G/B\nŽuti sat')
const padded=tvCues(set,rows,chords.slice(1),'above',.5)
assert.equal(padded[0].value,'\u2060     G/B\nŽuti sat')
assert.equal(padded[0].start,1500)
console.log('TV cue layout, Unicode, indentation and timing passed')
