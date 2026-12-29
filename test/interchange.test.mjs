import test from 'node:test'
import assert from 'node:assert/strict'
import { roughCut } from '../web/interchange.ts'
const source={file:{name:'A&B 한.mp4'},width:640,height:360,length:4,pictureLength:1/24,source:{audio:[{}]}}
const edit=[{source:0,from:0,to:1},{source:0,from:1,to:2,isRemoved:true},{source:0,from:2,to:4}]
test('cuts are contiguous in both formats, with distinct source in points',()=>{
  const xml=roughCut(edit,[source],'premiere')
  assert.match(xml,/<duration>72<\/duration>/)
  assert.match(xml,/<start>24<\/start><end>72<\/end><in>48<\/in>/)
  assert.match(xml,/A&amp;B 한.mp4/)
  assert.match(xml,/A%26B%20/)
  assert.equal(xml.match(/<clipitem /g).length,4)
  const fc=roughCut(edit,[source],'finalcut')
  assert.match(fc,/duration="72\/24s"/)
  assert.match(fc,/offset="24\/24s" start="48\/24s" duration="48\/24s"/)
  assert.equal(fc.match(/<asset /g).length,1)
})
test('reject ambiguous or fractional sources and zero-frame pieces',()=>{
  assert.throws(()=>roughCut(edit,[{...source,pictureLength:1/23.976}],'premiere'))
  assert.throws(()=>roughCut([...edit,{...edit[0],source:1}],[source,{...source}],'finalcut'))
  assert.throws(()=>roughCut([{...edit[0],to:.001}],[source],'finalcut'))
  assert.throws(()=>roughCut([],[source],'premiere'))
})
