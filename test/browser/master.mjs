import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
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
 const save=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save-project')])
   return JSON.parse(await readFile(await d.path(),'utf8'))
 }
 await p.locator('#audio-fx summary').click()
 const slider=p.locator('#master-volume')
 const exportRms=async(original=false)=>{
   const [d]=original?[]:await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#save')])
   const bytes=await readFile(original?'site/example.mp4':await d.path())
   return p.evaluate(async base64=>{
     const ctx=new OfflineAudioContext(1,1,44100)
     const audio=await ctx.decodeAudioData(Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer)
     return Array.from({length:audio.numberOfChannels},(_,i)=>{
       const data=audio.getChannelData(i)
       return Math.sqrt(data.reduce((n,x)=>n+x*x,0)/data.length)
     })
   },bytes.toString('base64'))
 }
 const before=await exportRms(true)
 await slider.evaluate(s=>{s.value='50';s.dispatchEvent(new Event('change'))})
 const saved=await save()
 assert.equal(saved.project.view.audio.master.volume,.5)
 const ratio=(await exportRms())[0]/before[0]
 console.log('master RMS ratio',ratio)
 assert.ok(Math.abs(ratio-.5)<.03)
 await p.click('#undo')
 assert.equal(await slider.inputValue(),'100')
 await pick('#load-project',{name:'master.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))})
 await pick('#relink','site/example.mp4')
 await p.waitForFunction(()=>document.querySelector('#master-volume').value==='50')
 await p.locator('#master-pan').evaluate(s=>{s.value='100';s.dispatchEvent(new Event('change'))})
 await p.locator('#master-limit').evaluate(s=>s.click())
 const levels=await exportRms()
 console.log('right pan RMS',levels)
 if(before.length===2) assert.ok(levels[1]>0 && levels[0]<levels[1]*.01)
 else assert.ok(Math.abs(levels[0]/before[0]-.5)<.03)
 assert.equal(await p.getAttribute('#preview-sound','aria-pressed'),'false')
} finally {await browser.close()}
