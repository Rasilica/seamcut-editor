import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from '../web/reference.ts'
function sample(r,y=-1){
 const data=new Uint8ClampedArray(96*96*4)
 for(let i=0;i<96*96;i++)data.set(Math.floor(i/96)===y && i%2?[255,255,255,255]:[r,30,30,255],i*4)
 return data
}
test('three scenes, upper lettering and warm cast',()=>{
 const a=analyze(Array.from({length:60},(_,i)=>sample(i<12?40:i<36?230:80,22)))
 assert.deepEqual(a,{opening:{focus:undefined,lettering:100},cuts:[0,3,9,15],band:0,tone:1})
})
test('single flash and blank footage give no guidance',()=>{
 const a=sample(30)
 assert.deepEqual(analyze(Array.from({length:60},(_,i)=>i===15?sample(255):a)),{opening:{focus:undefined,lettering:0},cuts:undefined,band:undefined,tone:0})
 assert.throws(()=>analyze([]))
})
test('full-frame stripes are not lettering',()=>{
 const data=sample(30)
 for(let i=1;i<96*96;i+=2)data[4*i+1]=255
 assert.equal(analyze(Array(60).fill(data)).band,undefined)
})
test('opening focus, lettering persistence and flat fallback',()=>{
 const opening=frames=>analyze(frames).opening
 const base=sample(30)
 assert.deepEqual(opening(Array(60).fill(base)),{focus:undefined,lettering:0})
 const frames=Array.from({length:60},(_,i)=>{
   const data=sample(30,i<30?20:-1)
   if(i%2)for(let y=30;y<60;y++)for(let x=0;x<25;x++)data[(96*y+x)*4]=255
   return data
 })
 assert.deepEqual(opening(frames),{focus:0,lettering:50})
})
