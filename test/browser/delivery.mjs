import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(15000)
 const lines=['진짜 딸기야?', '정답은 토마토!', '그냥 쉬어요.']
 const plan=['딸기','토마토','쉬어요'].map((word,i)=>({word,tone:['question','punch','calm'][i]}))
 let calls=0
 await p.route('**/api/studio',r=>r.fulfill({json:lines.map(script=>({title:'sample',script,motion:'bars'}))}))
 await p.route('**/api/delivery',r=>{
   assert.deepEqual(r.request().postDataJSON(),{lines,provider:'claude'})
   return r.fulfill({json:++calls===1?[{word:'사과',tone:'calm'},...plan.slice(1)]:plan})
 })
 await p.goto('http://127.0.0.1:8766/ko/')
 await p.click('#create-film')
 await p.fill('#creator textarea','sample')
 await p.click('#draft')
 await p.waitForSelector('#shots strong')
 await p.click('#delivery summary')
 await p.click('#accent')
 await p.waitForSelector('#creator output:has-text("분석 실패")')
 assert.equal(await p.textContent('#accent-words'),'')
 await p.click('#accent')
 await p.waitForSelector('#accent-words:has-text("딸기")')
 const yellow=t=>p.locator('#creator input[type=range]').first().evaluate((e,t)=>{
   e.value=t;e.dispatchEvent(new Event('input'))
   const data=document.querySelector('#creator canvas').getContext('2d').getImageData(0,911,720,4).data
   return data.some((v,i)=>i%4===0 && v>220 && data[i+1]>175 && data[i+2]<130)
 },t)
 assert.equal(await yellow(1),false)
 assert.equal(await yellow(3),true)
 await p.click('#approve')
 const download=p.waitForEvent('download')
 await p.click('#movie')
 const path=await (await download).path()
 const rgb=execFileSync('ffmpeg',['-loglevel','error','-ss','3','-i',path,'-frames:v','1','-vf','crop=720:6:0:910','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
 assert.ok(rgb.some((v,i)=>i%3===0 && v>200 && rgb[i+1]>160 && rgb[i+2]<140))
 await p.click('#accent')
 assert.equal(await yellow(3),false)
 await p.click('#accent')
 await p.waitForSelector('#accent-words:has-text("딸기")')
 await p.fill('#shots input[aria-label="대본 1"]','다른 문장')
 assert.equal(await p.textContent('#accent-words'),'')
 assert.equal(await yellow(3),false)
 assert.equal(calls,3)
 console.log('OK payload, rejection, preview, MP4, reset, edit')
}finally{await browser.close()}
