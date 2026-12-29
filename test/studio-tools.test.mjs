import test from 'node:test'
import assert from 'node:assert/strict'
import {rollSlip,curve,emphasis,parseCube,tables} from '../web/studio-tools.ts'
test('roll preserves total, slip moves source, out of range rejected',()=>{
 const clips=[{from:1,to:3},{from:4,to:6}]
 assert.deepEqual(rollSlip(clips,0,.5,true,7),[{from:1,to:3.5},{from:4.5,to:6}])
 assert.equal(rollSlip(clips,0,.5,false,7)[0].from,1.5)
 assert.equal(rollSlip(clips,0,-2,false,7),clips)
 assert.equal(rollSlip(clips,0,2,true,7),clips)
})
test('bezier endpoints and timed repeated words',()=>{
 assert.equal(curve(.5,'in'),.125)
 assert.equal(curve(1,'out'),1)
 assert.equal(curve(.5,'smooth'),.5)
 assert.equal(emphasis('하나 하나',.75).wordAt,3)
})
test('identity and reverse LUT, reject malformed',()=>{
 const lut=parseCube('LUT_1D_SIZE 2\n1 1 1\n0 0 0')
 assert.equal(tables({lut})[0][0],1)
 assert.equal(tables({})[2][255],1)
 assert.throws(()=>parseCube('LUT_1D_SIZE 2\n0 0 0'))
 assert.throws(()=>tables({lut:[[1]]}))
})
test('precision edits reject zero-delta slip and roll, allow exact one frame',()=>{
 const clips=[{from:1,to:3},{from:4,to:6}]
 assert.equal(rollSlip(clips,0,0,true,7),clips)
 assert.equal(rollSlip(clips,0,0,false,7),clips)
 assert.equal(rollSlip(clips,0,.04,false,7,.04)[0].to,3.04)
})
test('quintic ease starts more slowly and ends exactly',()=>{
 assert.deepEqual([0,.25,.5,1].map(t=>curve(t,'smoother')),[0,.103515625,.5,1])
})
