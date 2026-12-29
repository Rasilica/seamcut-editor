import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright')
const name=process.env.BROWSER_ENGINE || 'chrome'
const engine={chrome:chromium,firefox,webkit}[name]
assert.ok(engine,'Expected chrome, firefox or webkit')
const browser=await engine.launchPersistentContext('',{
 viewport:{width:1440,height:900},
 ...(name==='chrome'?{channel:'chrome',args:['--mute-audio']}:{})
})
try {
 const p=await browser.newPage()
 p.setDefaultTimeout(4000)
 await p.addInitScript(()=>{
   window.blockedStyles=[]
   document.addEventListener('securitypolicyviolation',event=>{
     if(event.effectiveDirective.startsWith('style-src'))window.blockedStyles.push(event.blockedURI)
   })
   delete window.showOpenFilePicker
   delete window.showSaveFilePicker
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(target,...args){
     return target===this.context.destination?target:connect.call(this,target,...args)
   }
   const play=HTMLMediaElement.prototype.play
   HTMLMediaElement.prototype.play=function(){
     if(!this.muted)throw Error('Unmuted playback blocked')
     return play.call(this)
   }
 })
 await p.goto('http://127.0.0.1:8766/ko/')
 async function pick(selector,file){
   const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click(selector)])
   await picker.setFiles(file)
   await p.waitForFunction(()=>document.querySelectorAll("#pieces button").length===1)
 }
 const src=process.env.UHD || 'site/example.mp4'
 await pick('.open:visible',src)
 await p.waitForSelector('#film canvas')
 const open=async()=>{await p.click('#key-help');await p.waitForSelector('#key-dialog[open]')}
 for (const key of ['Control+k', 'Meta+k', 'Meta+b']) {
   await p.evaluate(() => {
     const slider = document.querySelector('#position')
     slider.value = '1'
     slider.dispatchEvent(new Event('input'))
     document.activeElement.blur()
   })
   await p.waitForFunction(() => document.querySelector('#position').getAttribute('aria-valuetext').includes('0:01.'))
   await p.keyboard.press(key)
   await p.waitForFunction(() => document.querySelectorAll('#pieces button').length === 2)
   await p.keyboard.press('Control+z')
   await p.waitForFunction(() => document.querySelectorAll('#pieces button').length === 1)
 }
 await open()
 await p.keyboard.press('s')
 assert.equal(await p.locator('#pieces button').count(),1)
 await p.selectOption('#dock','left')
 await p.selectOption('#split-key','b')
 await p.click('#close-keys')
 assert.ok((await p.locator('#drawer').boundingBox()).x>(await p.locator('#inspector').boundingBox()).x)
 await p.click('#focus-edit')
 await p.reload()
 await open()
 assert.equal(await p.inputValue('#dock'),'left')
 assert.equal(await p.inputValue('#split-key'),'b')
 await p.click('#close-keys')
 await pick('.open:visible',src)
 await p.waitForSelector('#film canvas')
 await p.waitForFunction(()=>!document.querySelector('.open[aria-busy=true]'))
 assert.ok(await p.isHidden('#drawer'))
 await p.click('#focus-edit')
 await p.waitForFunction(()=>[...document.querySelectorAll('#players video')].some(v=>v.videoWidth>640))
 const nativeWidth=await p.evaluate(()=>Math.max(...[...document.querySelectorAll('#players video')].map(v=>v.videoWidth)))
 await p.click('#proxy')
 await p.click('#proxy')
 await p.waitForSelector('#proxy[data-mode=off]')
 await p.click('#proxy')
 await p.waitForSelector('#proxy[data-mode=ready]',{timeout:60000})
 await p.waitForFunction(()=>[...document.querySelectorAll('#players video')].some(v=>v.videoWidth===640))
 await p.evaluate(()=>{
   const original=IDBObjectStore.prototype.put
   IDBObjectStore.prototype.put=function(...args){
     if(window.failSave)throw new DOMException('full','QuotaExceededError')
     return original.apply(this,args)
   }
   window.failSave=true
   document.activeElement.blur()
 })
 await p.keyboard.press('l')
 await p.waitForFunction(()=>+document.querySelector('#position').value>4)
 await p.keyboard.press('s')
 await p.waitForTimeout(150)
 assert.equal(await p.locator('#pieces button').count(),1)
 await p.keyboard.press('b')
 await p.waitForFunction(()=>document.querySelectorAll('#pieces button').length===2)
 await p.waitForSelector('#retry-save')
 await p.evaluate(()=>window.failSave=false)
 await p.click('#retry-save')
 await p.waitForSelector('#autosave-failed',{state:'hidden'})
 await p.evaluate(()=>document.activeElement.blur())
 await p.keyboard.press('Delete')
 await p.waitForSelector('#save:enabled')
 const [d]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.click('#save')])
 const {Input,ALL_FORMATS,BlobSource}=await import('mediabunny')
 const input=new Input({formats:ALL_FORMATS,source:new BlobSource(new Blob([await readFile(await d.path())]))})
 const video=await input.getPrimaryVideoTrack()
 const original=process.env.UHD?3840:854
 assert.equal(await video.getCodedWidth(),original)
 assert.equal(await video.getDisplayWidth(),process.env.UHD?5178:854)
 assert.ok(await input.getPrimaryAudioTrack())
 assert.ok(Math.abs(await video.computeDuration()-5)<.1)
 input.dispose()
 await p.click('#proxy')
 await p.waitForFunction(w=>[...document.querySelectorAll('#players video')].some(v=>v.videoWidth===w),nativeWidth)
 await p.waitForFunction(async()=>{
   const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('seamcut-tmp-v1')
   for await(const tab of dir.values()) for await(const job of tab.values())
     for await(const file of job.values()) if(file.name.endsWith('.mp4')) return false
   return true
 })
 await p.locator('#position').fill('1')
 await p.click('#retime summary')
 await p.selectOption('#time-mode','double')
 await p.click('#apply-time')
 await p.waitForSelector('#time-progress',{state:'hidden',timeout:45000})
 const duration=Number(await p.locator('#position').getAttribute('max'))
 assert.ok(Math.abs(duration-(process.env.UHD?3.5:21.417))<.1, 'retime duration '+duration)
 if(process.env.UHD){
   const message=await p.innerText('#status')
   const [edited]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#save')])
   const out=new Input({formats:ALL_FORMATS,source:new BlobSource(new Blob([await readFile(await edited.path())]))})
   const track=await out.getPrimaryVideoTrack()
   assert.ok(Math.abs(await track.computeDuration()-2.5)<.1)
   assert.ok(Math.abs(await track.getDisplayWidth()/await track.getDisplayHeight()-5178/2160)<.005)
   assert.ok(await out.getPrimaryAudioTrack())
   const width=await track.getDisplayWidth()
   if(width!==5178){
     assert.equal(width,3840)
     assert.match(message,/3840×1602/)
   }
   console.log('edited export',width,await track.getDisplayHeight())
   out.dispose()
 }
 assert.deepEqual(await p.evaluate(()=>window.blockedStyles),[])
 console.log('dock, key, cancel, proxy 640, retry, original export + audio OK',original)
}finally{await browser.close()}
