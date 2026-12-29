import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import {Input,ALL_FORMATS,BlobSource} from 'mediabunny'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try {
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(4000)
 await p.addInitScript(()=>{delete window.showOpenFilePicker; delete window.showSaveFilePicker})
 await p.goto('http://127.0.0.1:8766/ko/')
 async function pick(selector,file){
   const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click(selector)])
   await picker.setFiles(file)
 }
 await pick('.open:visible','site/example.mp4')
 await p.waitForSelector('#film canvas')
 const a='#tracks [data-key="background-0"]'
 const save=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save-project')])
   return JSON.parse(await readFile(await d.path(),'utf8'))
 }
 const data=await save()
 const first={...data.project.edit[0],from:1,to:5,volume:.8}
 data.project.edit=[first,{...first,id:2,from:8,to:12,volume:.6}]
 async function load(data){
   await pick('#load-project',{name:'cut.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
   await pick('#relink','site/example.mp4')
 }
 await load(data)
 await p.waitForSelector('#j-cut:enabled')
 await p.fill('#cut-seconds','5')
 await p.click('#j-cut')
 await p.waitForSelector('#j-cut:enabled')
 assert.equal((await save()).project.background.length,0)
 await p.fill('#cut-seconds','0.5')
 const outputs=[]
 for(const [id,d] of [['j',-.5],['l',.5],['fade',0]]){
   if(!d){
     await p.fill('#cut-seconds','1')
     await p.click('#crossfade')
   } else
     await p.click('#'+id+'-cut')
   await p.waitForSelector(a)
   const saved=await save()
   const {edit,background}=saved.project
   assert.deepEqual(edit.map(c=>[c.from,c.to,c.volume]),[[1,5,0],[8,12,0]])
   if(!d){
     assert.deepEqual(background.map(c=>c.gainKeys),[
       [{time:4.5,gain:1},{time:5.5,gain:0}],[{time:7.5,gain:0},{time:8.5,gain:1}]])
   } else assert.deepEqual(background.map(c=>[c.at,c.offset,c.duration,c.volume]),[[0,1,4+d,.8],[4+d,8+d,4-d,.6]])
   assert.ok(await p.isDisabled('#j-cut'))
   const [mp4]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#save')])
   const bytes=await readFile(await mp4.path())
   outputs.push(bytes.toString('base64'))
   const input=new Input({formats:ALL_FORMATS,source:new BlobSource(new Blob([bytes]))})
   assert.equal((await input.getAudioTracks()).length,1)
   assert.ok(await input.getPrimaryVideoTrack())
   const length=await input.computeDuration()
   console.log(id,length)
   assert.ok(Math.abs(length-8)<.06)
   input.dispose()
   await p.click('#undo')
   await p.waitForSelector(a,{state:'detached'})
   assert.deepEqual((await save()).project.edit,data.project.edit)
   if(!d){
     await load(saved)
     await p.waitForSelector(a)
     assert.deepEqual((await save()).project.background,background)
     const panel=p.locator('.gain-panel').first()
     await panel.locator('summary').click()
     await panel.locator('[name=seconds]').fill('2')
     await panel.locator('[name=level]').fill('20')
     await panel.locator('.save-key').click()
     assert.deepEqual((await save()).project.background[0].gainKeys[0],{time:3,gain:.2})
     await panel.locator('select').selectOption('0')
     await panel.locator('.remove-key').click()
     assert.deepEqual((await save()).project.background,background)
   }
 }
 const differences=await p.evaluate(async files=>{
   const ctx=new OfflineAudioContext(1,1,24000)
   const [j,l,fade]=await Promise.all(files.map(async file=>{
     const buf=await ctx.decodeAudioData(Uint8Array.from(atob(file),c=>c.charCodeAt(0)).buffer)
     return buf.getChannelData(0)
   }))
   let error=0,signal=0
   for(let i=3.56*24000;i<4.44*24000;i++){
     const weight=i/24000-3.5
     error+=Math.abs(fade[i]-j[i]*weight-l[i]*(1-weight))
     signal+=Math.abs(j[i]-l[i])
   }
   return [error/signal,...[3,3.75,4.75].map(t=>{
     let sum=0
     for(let i=t*24000;i<t*24000+6000;i++) sum+=Math.abs(j[i]-l[i])
     return sum/6000
   })]
 },outputs)
 const error=differences.shift()
 console.log('relative crossfade error',error)
 assert.ok(error<.15)
 console.log('PCM differences before, between, after',differences)
 assert.ok(differences[1]>.0001 && differences[1]>5*Math.max(differences[0],differences[2]))
} finally {await browser.close()}
