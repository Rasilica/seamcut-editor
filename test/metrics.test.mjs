import {test} from 'node:test'
import assert from 'node:assert/strict'
import {count,key} from '../web/metrics.ts'
test('local opt in only',()=>{
 const data=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}})
 count('open'); assert.equal(data.size,0)
 data.set(key,'{"open":0,"export":0}')
 count('open');count('export')
 assert.deepEqual(JSON.parse(data.get(key)),{open:1,export:1})
 data.clear();count('export');assert.equal(data.size,0)
 Object.defineProperty(globalThis,'localStorage',{get(){throw Error('blocked')}})
 assert.doesNotThrow(()=>count('open'))
})
