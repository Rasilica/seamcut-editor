import {Input,BlobSource,ALL_FORMATS} from 'mediabunny'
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
 const file=process.argv[2]
 const original=await readFile(file)
 const input=new Input({formats:ALL_FORMATS,source:new BlobSource(new Blob([original]))})
 const seconds=await input.computeDuration()
 const audioEnds=await Promise.all((await input.getAudioTracks()).map(t=>t.computeDuration()))
 const video=await input.getPrimaryVideoTrack()
 const width=await video.getDisplayWidth(), height=await video.getDisplayHeight()
 const needsStorage=seconds>60 || Math.max(width,height)>1920 || Math.min(width,height)>1080
 input.dispose()
 if(process.env.NO_STORAGE)await p.addInitScript(()=>Object.defineProperty(navigator.storage,'getDirectory',{value:undefined}))
 await p.goto('http://127.0.0.1:8766/ko/')
 const choose=async selector=>{
   const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click(selector)])
   await picker.setFiles(file)
 }
 let prompts=0
 p.on('dialog',async d=>{
   assert.match(d.message(),/VP9/)
   if(++prompts===1)await d.dismiss()
   else await d.accept()
 })
 await choose('.open:visible')
 await p.waitForFunction(()=>!document.querySelector('.open[aria-busy=true]'))
 if(process.env.EXPECT_BLOCK){
   assert.equal(prompts,0)
   assert.match(await p.textContent('#status'),new RegExp(process.env.EXPECT_BLOCK))
   assert.equal(await p.locator('body.working').count(),0)
   console.log(name,'blocked as expected')
 }else{
   assert.equal(prompts,1,await p.textContent('#status'))
   assert.equal(await p.locator('body.working').count(),0)
   await choose('.open:visible')
   if(process.env.NO_STORAGE && needsStorage){
     await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('임시 저장소'))
     assert.equal(await p.locator('body.working').count(),0)
     console.log(name,'no storage blocked')
   }else{
     if(seconds>60){
       await p.waitForSelector('#vp9-progress[value]:not([value="0"])')
       await p.click('#vp9-stop')
       await p.waitForFunction(async()=>{
         const cache=await (await navigator.storage.getDirectory()).getDirectoryHandle('seamcut-tmp-v1')
         for await(const tab of cache.values())for await(const job of tab.values())return false
         return true
       })
       assert.equal(await p.locator('body.working').count(),0)
       await choose('.open:visible')
     }
     await p.waitForSelector('body.working',{timeout:120000})
     if(needsStorage){
       const stored=await p.evaluate(async()=>{
         const cache=await (await navigator.storage.getDirectory()).getDirectoryHandle('seamcut-tmp-v1')
         for await(const tab of cache.values())for await(const job of tab.values())
           for await(const entry of job.values())if(entry.name.endsWith('.mp4'))return (await entry.getFile()).size
         return 0
       })
       assert.ok(stored>0,'Expected file-backed MP4')
       console.log(name,'temporary MP4 bytes',stored)
     }
     const [download]=await Promise.all([p.waitForEvent('download',{timeout:15000}),p.click('#save')])
     await download.saveAs(process.argv[3])
     const output=new Input({formats:ALL_FORMATS,source:new BlobSource(new Blob([await readFile(process.argv[3])]))})
     try{
       assert.equal(await (await output.getPrimaryVideoTrack()).getCodec(),'avc')
       const picture=await output.getPrimaryVideoTrack()
       assert.equal(await picture.getDisplayWidth(),width)
       assert.equal(await picture.getDisplayHeight(),height)
       const tracks=await output.getAudioTracks()
       assert.equal(tracks.length,audioEnds.length)
       for(const [i,track] of tracks.entries()){
         assert.equal(await track.getCodec(),'aac')
         const end=await track.computeDuration()
         assert.ok(Math.abs(end-audioEnds[i])<.06,'Audio end '+end+' expected '+audioEnds[i])
       }
       assert.ok(Math.abs(await output.computeDuration()-seconds)<.1)
     }finally{output.dispose()}
     if(seconds<5){
       await p.click('#retime summary')
       await p.selectOption('#time-mode','double')
       await p.click('#apply-time')
       await p.waitForFunction(duration=>Math.abs(Number(document.querySelector('#position').max)-duration/2)<.1,seconds)
       await p.waitForFunction(()=>document.querySelector('#save-state').textContent==='자동 저장됨')
       await p.reload()
       await p.waitForSelector('#go-on')
       assert.ok((await p.textContent('#last-name')).includes(file.split('/').at(-1)))
       await choose('#go-on')
       await p.waitForSelector('body.working',{timeout:15000})
       assert.ok(Math.abs(Number(await p.getAttribute('#position','max'))-seconds/2)<.1)
     }
     assert.deepEqual(await readFile(file),original)
     console.log(name,'VP9 export OK',seconds)
   }
 }
}finally{await browser.close()}
