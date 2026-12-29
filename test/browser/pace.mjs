import {Input,ALL_FORMATS,BufferSource} from 'mediabunny'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const ff=(...args)=>execFileSync('ffmpeg',['-loglevel','error',...args])
const clip=ff('-f','lavfi','-i','color=red:s=160x240:r=24:d=7','-f','lavfi','-i',
 'sine=frequency=400:duration=7','-af',"volume=enable='between(t,4.6,4.9)':volume=0",
 '-c:v','libx264','-c:a','aac','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(20000)
 await p.route('**/api/studio',r=>r.fulfill({json:['red','next','last'].map(title=>({title,script:title,motion:'bars'}))}))
 await p.goto('http://127.0.0.1:8766/ko/')
 await p.click('#create-film')
 await p.fill('#creator textarea','test')
 await p.click('#draft')
 await p.waitForSelector('#shots strong')
 await p.setInputFiles('#assets',{name:'red.mp4',mimeType:'video/mp4',buffer:clip})
 const save=async()=>{
   await p.click('#approve')
   const download=p.waitForEvent('download')
   await p.click('#movie')
   const path=await (await download).path()
   const pixels=ff('-i',path,'-vf','crop=2:2:60:340','-pix_fmt','rgb24','-f','rawvideo','pipe:1')
   assert.equal(pixels.length,360*12)
   const input=new Input({formats:ALL_FORMATS,source:new BufferSource(readFileSync(path))})
   try{assert.equal((await input.getAudioTracks()).length,0)}finally{input.dispose()}
   return pixels.findIndex((v,i)=>i%12===0 && v<150)/12
 }
 await p.waitForFunction(()=>!document.querySelector('#pace-shots').disabled)
 assert.equal(await save(),120)
 await p.click('#pace-shots')
 await p.waitForFunction(()=>!document.querySelector('#creator fieldset').disabled)
 console.log(await p.textContent('#creator output'),await p.locator('#shots strong').allTextContents())
 assert.ok(await p.isDisabled('#movie'))
 const cut=await save()
 assert.ok(cut>=112 && cut<=116,'pause frame '+cut)
 const durations=[]
 await p.route('**/api/quality',r=>{
   const data=r.request().postDataJSON()
   durations.push(data.frames)
   return r.fulfill({json:data.before?['after','좋음']:['','','','']})
 })
 await p.route('**/api/studio',r=>r.fulfill({json:[{title:'changed',script:'changed',motion:'wave'}]}))
 await p.click('#quality-send')
 await p.fill('#direct-mood','calm')
 await p.selectOption('#direct-scene','1')
 await p.click('#direct-run')
 await p.waitForSelector('#direct-apply')
 assert.deepEqual(durations,[durations[0],durations[0],durations[0]])
 await p.click('#direct-apply')
 assert.equal(await p.inputValue('#shots input[aria-label="대본 2"]'),'next')
 assert.equal(await save(),cut)
 await p.click('#pace-shots')
 assert.equal(await save(),120)
 const flash=ff('-f','lavfi','-i',"color=red:s=160x240:r=24:d=7,drawbox=color=white:t=fill:enable='eq(n,120)'",
   '-c:v','libx264','-bf','0','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1')
 await p.setInputFiles('#assets',{name:'flash.mp4',mimeType:'video/mp4',buffer:flash})
 await p.waitForFunction(()=>document.querySelector('#checks').textContent.includes('flash.mp4'))
 await p.click('#pace-shots')
 await p.waitForFunction(()=>!document.querySelector('#creator fieldset').disabled)
 console.log(await p.textContent('#creator output'),await p.locator('#shots strong').allTextContents())
 assert.equal(await save(),119)
 console.log('silent export frames',120,cut,120)
}finally{await browser.close()}
