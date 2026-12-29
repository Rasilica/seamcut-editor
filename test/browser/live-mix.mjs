import {createRequire} from 'node:module'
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
 if(process.env.SOLO){
   await p.click('#new-audio')
   await p.click('#track-tools summary')
   await pick('#empty-tracks .empty button','site/example.mp4')
   await p.click('#rack .solo')
   console.log('background solo')
 }
 const sound=p.locator('#preview-sound')
 const peaks=()=>p.evaluate(()=>Array.from(document.querySelectorAll('#master-peaks meter'),m=>m.value))
 const slide=async(id,value)=>p.locator(id).evaluate((s,v)=>{s.value=v;s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'))},value)
 assert.equal(await sound.getAttribute('aria-pressed'),'false')
 assert.deepEqual(await peaks(),[-60,-60])
 await p.click('#play')
 await sound.click()
 await p.waitForFunction(()=>document.querySelector('#master-peaks meter').value>-50)
 await p.locator(process.env.SOLO?'#meters details button:nth-of-type(2)':'#main-tone button:nth-of-type(2)').first().evaluate(b=>b.click())
 await slide('#master-pan','100')
 await p.waitForFunction(()=>{
   const [l,r]=document.querySelectorAll('#master-peaks meter')
   return l.value===-60 && r.value>-50
 })
 console.log('right',await peaks())
 await p.locator('#master-limit').evaluate(s=>s.click())
 await slide('#master-volume','0')
 await p.waitForFunction(()=>document.querySelector('#master-peaks meter:last-of-type').value===-60)
 await slide('#master-volume','100')
 await p.waitForFunction(()=>document.querySelector('#master-peaks meter:last-of-type').value>-50)
 await sound.click()
 await p.waitForFunction(()=>document.querySelector('#master-peaks meter:last-of-type').value===-60)
 console.log('muted',await peaks())
} finally {await browser.close()}
