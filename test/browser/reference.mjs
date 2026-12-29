import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const ff=(...args)=>execFileSync('ffmpeg',['-loglevel','error',...args])
const clip=ff('-f','lavfi','-i',"color=0x281e1e:s=192x192:r=24:d=15,drawbox=c=0xef1e1e:t=fill:enable='between(t,3,8.99)',drawbox=c=0x601e1e:t=fill:enable='gte(t,9)',geq=lum='if(between(Y,38,52)*lt(mod(X,8),4),235,lum(X,Y))':cb='cb(X,Y)':cr='cr(X,Y)'",
 '-c:v','libx264','-bf','0','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1')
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
 await p.click('#reference summary')
 const labels=()=>p.locator('#shots strong').allTextContents()
 const pixels=()=>p.locator('#creator canvas').first().evaluate(el=>{
   const ctx=el.getContext('2d')
   return [ctx.getImageData(5,5,1,1).data[0],Math.max(...ctx.getImageData(230,270,260,55).data.filter((_,i)=>i%4===0))]
 })
 const old=await labels(),before=await pixels()
 const load=async buffer=>{
   await p.setInputFiles('#ref-video',{name:'ref.mp4',mimeType:'video/mp4',buffer})
   await p.waitForFunction(()=>!document.querySelector('#creator fieldset').disabled)
 }
 await load(clip)
 console.log(await p.textContent('#ref-info'))
 assert.match(await p.textContent('#ref-info'),/3s .*9s.*상단.*따뜻/)
 assert.deepEqual(await labels(),old)
 await p.check('#use-ref')
 const after=await pixels()
 assert.ok(after[0]>before[0] && after[1]>230 && before[1]<100)
 assert.match((await labels())[0],/03\.00/)
 await load(Buffer.from('broken'))
 assert.ok(await p.isChecked('#use-ref'))
 await p.click('#approve')
 const download=p.waitForEvent('download')
 await p.click('#movie')
 const file=await (await download).path()
 const rgb=ff('-i',file,'-frames:v','1','-vf','crop=260:54:230:270','-pix_fmt','rgb24','-f','rawvideo','pipe:1')
 assert.ok(Math.max(...rgb)>230)
 await p.uncheck('#use-ref')
 assert.deepEqual(await labels(),old)
 const reset=await pixels()
 assert.equal(reset[0],before[0])
 assert.ok(Math.abs(reset[1]-before[1])<=1)
 await p.unroute('**/api/studio')
 const title=()=>p.locator('#shots input').first().inputValue()
 await p.fill('#creator textarea','빗속에서 우산을 접는 순간')
 const brief=await p.textContent('#director-brief')
 assert.match(brief,/글자 추정 비율/)
 let sent
 await p.route('**/api/studio',r=>{
   sent=r.request().postDataJSON()
   if(process.env.LIVE_DIRECT)return r.continue()
   return r.fulfill({json:['첫 장면','둘','셋'].map(title=>({title,script:title,motion:'bars'}))})
 })
 p.setDefaultTimeout(process.env.LIVE_DIRECT?90000:8000)
 const suggest=async()=>{
   await p.click('#director-send')
   await p.waitForSelector('#proposal li')
   assert.deepEqual(sent,{provider:'claude',replace:null,prompt:'빗속에서 우산을 접는 순간\n'+brief})
   assert.equal(await title(),'red')
 }
 await suggest()
 if(!process.env.LIVE_DIRECT){
   await p.click('#skip-script')
   assert.equal(await title(),'red')
   await suggest()
 }
 console.log(await p.locator('#proposal li').allTextContents())
 await p.click('#take-script')
 assert.notEqual(await title(),'red')
 assert.ok(await p.isDisabled('#movie'))
 await p.click('#previous-board')
 assert.equal(await title(),'red')
 assert.ok(await p.isHidden('#proposal'))
 console.log('reference export and reset OK',before,after)
}finally{await browser.close()}
