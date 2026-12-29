import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const [, ,url,photo,clip]=process.argv
assert.equal(new URL(url).hostname,'127.0.0.1')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(10000)
 p.on('pageerror',e=>console.error(e))
 await p.route('**/api/studio',r=>r.fulfill({json:['첫 장면','조금 더 긴 문장을 이 부분에 넣어 봅니다','마지막 한 줄'].map((script,i)=>({title:'shot '+i,script,motion:'bars'}))}))
 await p.goto(url)
 await p.click('#create-film')
 await p.fill('#creator textarea','sample')
 await p.click('#draft')
 await p.waitForSelector('#shots strong')
 await p.selectOption('#look','Editorial')
 await p.click('#remember-look')
 assert.equal(await p.isChecked('#rhythm'),false)
 const original=await p.locator('#shots strong').allTextContents()
 await p.check('#rhythm')
 assert.notDeepEqual(await p.locator('#shots strong').allTextContents(),original)
 await p.uncheck('#rhythm')
 assert.deepEqual(await p.locator('#shots strong').allTextContents(),original)
 await p.check('#rhythm')
 const bright=await p.evaluate(()=>{
   const c=document.createElement('canvas'),ctx=c.getContext('2d')
   ctx.fillStyle='#fff5df'
   ctx.fillRect(0,0,c.width,c.height)
   return c.toDataURL().split(',')[1]
 })
 await p.setInputFiles('#assets',[
   {name:'poster.jpg',mimeType:'image/jpeg',buffer:readFileSync(photo)},
   {name:'sample.mp4',mimeType:'video/mp4',buffer:readFileSync(clip)},
   {name:'cream.png',mimeType:'image/png',buffer:Buffer.from(bright,'base64')}])
 await p.waitForFunction(()=>document.querySelector('#checks').textContent.includes('.mp4'))
 await p.check('#fx')
 const labels=await p.locator('#shots strong').allTextContents()
 const expected=labels.map(s=>s.replace("–"," – "))
 assert.ok(!labels[0].endsWith('05.00'))
 await p.click('#approve')
 const download=p.waitForEvent('download',{timeout:25000})
 await p.click('#insert-film')
 const file=await Promise.race([download,p.waitForSelector('#creator output:has-text("검사 실패")').then(()=>{throw Error('검사 실패')})])
 await p.waitForSelector('#creator',{state:'hidden'})
 await p.waitForFunction(()=>document.querySelectorAll('#pieces button').length===3)
 assert.deepEqual(await p.locator("#pieces button").allTextContents(),expected)
 console.log(labels,await p.locator('#pieces button').allTextContents())
 await file.saveAs('../studio-cut.mp4')
 await p.reload()
 await p.click('#create-film')
 assert.equal(await p.inputValue('#look'),'Editorial')
 assert.equal(await p.isChecked('#fx'),false)
 console.log('OK')
}finally{await browser.close()}
