import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const clip=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i',
 'color=black:s=160x240:r=24:d=2[r];color=blue:s=160x240:r=24:d=5[b];[r][b]concat=n=2:v=1:a=0',
 '-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1'])
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(10000)
 await p.route('**/api/studio',r=>r.fulfill({json:['berry','cake','dish'].map(title=>({title,script:'private',motion:'bars'}))}))
 await p.goto('http://127.0.0.1:8766/ko/')
 await p.click('#create-film')
 await p.fill('#creator textarea','test')
 await p.click('#draft')
 await p.waitForSelector('#shots strong')
 await p.setInputFiles('#assets',{name:'berry.mp4',mimeType:'video/mp4',buffer:clip})
 await p.click('#trim-shots')
 await p.waitForFunction(()=>document.querySelector('#checks').textContent.includes('2.00s'))
 const before=await p.textContent('#checks')
 await p.click('#stock-search summary')
 await p.route('**/api/footage',r=>r.fulfill({status:503}))
 await p.click('#find-stock')
 await p.waitForSelector('#creator output:has-text("PEXELS_API_KEY")')
 assert.equal(await p.textContent('#checks'),before)
 const requests=[]
 await p.route('**/api/footage',r=>{
   requests.push(r.request().postDataJSON())
   return r.fulfill({headers:{'X-Credit':JSON.stringify([requests.length,'Creator'])},contentType:'video/mp4',body:clip})
 })
 await p.click('#find-stock')
 await p.waitForFunction(()=>document.querySelector('#checks').textContent.split('2.00s').length===4)
 assert.deepEqual(requests,[{topic:'berry',used:[]},{topic:'cake',used:[1]},{topic:'dish',used:[1,2]}])
 await p.click('#approve')
 const download=p.waitForEvent('download',{timeout:30000})
 await p.click('#movie')
 const path=await (await download).path()
 const rgb=execFileSync('ffmpeg',['-loglevel','error','-i',path,'-vf','crop=2:2:350:340','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
 assert.equal(rgb.length,360*12)
 for(let i=0;i<360;i++)assert.ok(rgb[12*i+2]>200,'frame '+i)
 console.log('OK stock, failure recovery, 360 blue frames')
}finally{await browser.close()}
