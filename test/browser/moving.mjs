import {createRequire} from 'node:module'
import {Input,ALL_FORMATS,BufferSource} from 'mediabunny'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const clip=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i',
 'color=red:s=160x240:r=24:d=1[r];color=blue:s=160x240:r=24:d=1[b];[r][b]concat=n=2:v=1:a=0',
 '-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1'])
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage(); p.setDefaultTimeout(6000)
 await p.route('**/api/studio',r=>r.fulfill({json:[1,2,3].map(i=>({title:i===2?'berry':'shot '+i,script:'line '+i,motion:'bars'}))}))
 await p.goto('http://127.0.0.1:8766/ko/')
 await p.click('#create-film')
 await p.fill('#creator textarea','test')
 await p.click('#draft')
 await p.waitForSelector('#shots strong')
 await p.setInputFiles('#assets',{name:'berry.mp4',mimeType:'video/mp4',buffer:clip})
 await p.waitForFunction(()=>document.querySelector('#checks').textContent.includes('2 · berry.mp4'))
 for(const [time,channel] of [[5.4,0],[6.3,2],[9.5,2],[5.1,0]]){
   await p.locator('#creator input[type=range]').first().evaluate((e,t)=>{e.value=t;e.dispatchEvent(new Event('input'))},time)
   await p.waitForFunction(c=>document.querySelector('#creator canvas').getContext('2d').getImageData(350,340,1,1).data[c]>200,channel,{timeout:2500})
 }
 await p.click('#watch')
 await p.waitForFunction(()=>document.querySelector('#creator canvas').getContext('2d').getImageData(350,340,1,1).data[2]>200)
 await p.click('#watch')
 await p.click('#approve')
 const download=p.waitForEvent('download',{timeout:30000})
 await p.click('#movie')
 const path=await (await download).path()
 const input=new Input({formats:ALL_FORMATS,source:new BufferSource(readFileSync(path))})
 try{assert.equal((await input.getAudioTracks()).length,0)}finally{input.dispose()}
 const rgb=execFileSync('ffmpeg',['-loglevel','error','-i',path,'-vf','crop=2:2:350:340','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
 assert.equal(rgb.length,360*12)
 for(let i=120;i<240;i++)assert.ok(rgb[i*12+(i<144?0:2)]>200,'frame '+i)
 console.log('OK preview, reverse seek, 120 shot frames, no audio')
}finally{await browser.close()}
