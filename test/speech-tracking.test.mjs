import test from 'node:test'
import assert from 'node:assert/strict'
import {speechPCM} from '../web/quiet.ts'
import * as frames from '../web/frames.ts'

function mono(left,right){
 const channels=[left,right]
 return speechPCM([{timestamp:0,buffer:{sampleRate:16000,length:left.length,numberOfChannels:2,
   getChannelData:i=>channels[i]}}],0,left.length/16000,new AbortController().signal)
}
test('opposite stereo polarity preserves speech without changing normal mixes',async()=>{
 const left=[.5,-.5,.25,-.25]
 assert.deepEqual([...await mono(left,left.map(x=>-x))],[16384,-16383,8192,-8192])
 assert.deepEqual([...await mono(left,[0,0,0,0])],[8192,-8192,4096,-4096])
 assert.deepEqual([...await mono([0,0],[0,0])],[0,0])
})
test('interpolate up to one second of missing detections within the same shot',()=>{
 assert.deepEqual(frames.facePath([.25,null,.75],[],224),[.25,.5,.75])
 assert.deepEqual(frames.facePath([.125,null,null,.875],[],224),[.125,.375,.625,.875])
 assert.deepEqual(frames.facePath([.25,null,null,.75],[1],224),[.25,.25,.75,.75])
})
test('long absences return to center and never borrow another shot',()=>{
 assert.deepEqual(frames.facePath([.25,null,null,null,null,.75],[],224),[.25,.25,.5,.5,.75,.75])
 assert.deepEqual(frames.facePath([.25,null,null,.75],[.5,1.5],112),[0,.5,.5,1])
 assert.equal(frames.facePath([null,null],[],224),undefined)
})
import {steady} from '../web/finish.ts'
test('smoothing keeps real motion and brief occlusion of a stationary subject',()=>{
 assert.deepEqual(steady(frames.facePath([.25,null,.75],[],224),[]),[.25,.5,.75])
 assert.deepEqual(frames.facePath([.25,null,null,null,.25],[],224),Array(5).fill(.25))
})

test('speech activity rejects silence, rumble, an impulse and high frequency noise',()=>{
 const pcm=new Int16Array(5*8000)
 for(let i=0;i<8000;i++){
   pcm[8000+i]=4000*Math.sin(2*Math.PI*180*i/16000)
   pcm[16000+i]=4000*Math.sin(2*Math.PI*30*i/16000)
   pcm[32000+i]=i%2?8000:-8000
 }
 pcm[24020]=32000
 assert.equal(frames.voiceMask(pcm,5),'01000')
})
