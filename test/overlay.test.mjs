import test from 'node:test'
import assert from 'node:assert/strict'
import {Overlay} from '../web/overlay.ts'

test('stable caption frames skip layout reads until resize or pixel ratio change',t=>{
  const previous=Object.getOwnPropertyDescriptors(globalThis)
  t.after(()=>{
    for(const key of ['document','ResizeObserver','devicePixelRatio']){
      if(previous[key]) Object.defineProperty(globalThis,key,previous[key])
      else delete globalThis[key]
    }
  })
  let resize, reads=0, width=320
  const canvas={get clientWidth(){reads++;return width},clientHeight:180,setAttribute(){},getContext(){return {clearRect(){}}}}
  globalThis.document={createElement:()=>canvas}
  globalThis.ResizeObserver=class {constructor(callback){resize=callback} observe(){}}
  globalThis.devicePixelRatio=1
  const overlay=new Overlay({append(){}})
  for(let i=0;i<60;i++) overlay.show([])
  assert.equal(reads,1)
  width=480
  resize()
  assert.equal(canvas.width,480)
  globalThis.devicePixelRatio=2
  overlay.show([])
  assert.equal(canvas.width,960)
})
