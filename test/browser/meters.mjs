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
 const a='#tracks [data-key="background-0"]'
 const save=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save-project')])
   return JSON.parse(await readFile(await d.path(),'utf8'))
 }
 await p.click('#new-audio')
 await p.click('#track-tools summary')
 await pick('#empty-tracks .empty button','site/example.mp4')
 await p.waitForSelector(a)
 const slider=p.locator('#meters .track-trim')
 assert.equal(await p.locator('#meters meter').count(),2)
 await p.waitForSelector(a+' canvas[data-ready]')
 await p.click('#rack .solo')
 await p.click('#play')
 await p.waitForFunction(()=>document.querySelector('#meters div:last-child meter').value>-60)
 assert.equal(await p.getAttribute('#preview-sound','aria-pressed'),'false')
 assert.equal(await p.locator('#meters meter').first().evaluate(m=>m.value),-60)
 await p.click('#play')
 const exportRms=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#save')])
   const bytes=await readFile(await d.path())
   return p.evaluate(async base64=>{
     const ctx=new OfflineAudioContext(1,1,44100)
     const audio=await ctx.decodeAudioData(Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer)
     const data=audio.getChannelData(0)
     return Math.sqrt(data.reduce((n,x)=>n+x*x,0)/data.length)
   },bytes.toString('base64'))
 }
 await slider.evaluate(s=>{s.value='10';s.dispatchEvent(new Event('change'))})
 const low=await exportRms()
 const compression=p.locator('#meters details input').last()
 await compression.evaluate(s=>{s.value='100';s.dispatchEvent(new Event('change'))})
 const ratioLow=(await exportRms())/low
 console.log('quiet compression',ratioLow)
 assert.ok(Math.abs(ratioLow-1)<.03)
 await p.click('#undo')
 await p.click('#undo')
 const before=await exportRms()
 await slider.focus()
 await slider.press('ArrowLeft')
 assert.ok(await slider.evaluate(s=>document.activeElement===s))
 await slider.evaluate(s=>{s.value='50';s.dispatchEvent(new Event('change'))})
 const saved=await save()
 assert.equal(saved.project.background[0].mixGain,.5)
 assert.equal(saved.project.background[0].volume,.3)
 const ratio=(await exportRms())/before
 console.log('export ratio',ratio)
 assert.ok(Math.abs(ratio-.5)<.03)
 await p.click('#undo')
 assert.equal(await slider.inputValue(),'99')
 await pick('#load-project',{name:'levels.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))})
 await pick('#relink','site/example.mp4')
 await p.waitForFunction(()=>document.querySelector('#meters .track-trim')?.value==='50')
 await p.click('#rack > div:first-child button:first-of-type')
 assert.ok(await slider.isDisabled())
 console.log('meter, focus, undo, restore, lock passed')
} finally {await browser.close()}
