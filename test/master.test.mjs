import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {audioBuild} from '../web/audio-build.mjs'
const {outputFiles}=await build({entryPoints:['node_modules/seamcut/dist/audiofx.js'],plugins:[audioBuild],bundle:true,write:false,format:'esm'})
const {active,envelopes}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const base={gate:false,duck:false,normalize:false}
const fx=(volume=1,pan=0,limiter=false)=>({...base,master:{volume,pan,limiter}})
test('legacy and neutral preserve copy, bad settings rejected',()=>{
 assert.equal(active(base),false)
 assert.equal(active(fx()),false)
 assert.equal(active(fx(0)),true)
 for(const bad of [fx(3),fx(-1),fx(1,NaN),fx(1,-2),fx(1,0,1),{...base,master:null},{...base,unknown:true}]) assert.throws(()=>active(bad),RangeError)
})
test('post mix gain precedes clipping, pan keeps both sources, mono ignores pan',()=>{
 const render=(pan,n=2)=>Array.from(envelopes(fx(.5,pan),48000,n,1)([1,.5],[.5,0]))
 assert.deepEqual(render(0),[.75,.25])
 assert.deepEqual(render(-1),[1,0])
 assert.deepEqual(render(1),[0,1])
 assert.deepEqual(render(1,1),[.75,.25])
})
test('linked limiter holds stereo ratio and recovers across blocks',()=>{
 const run=envelopes(fx(2,0,true),48000,2,1)
 const [left,right]=run([1,.5],[1,.5])
 assert.ok(Math.abs(left-10**(-1/20))<1e-6)
 assert.equal(left,2*right)
 assert.ok(run([.1,0],[0,0])[0]<.06)
 assert.ok(run(new Float32Array(96000).fill(.1),new Float32Array(96000)).at(-1)>.199)
})
