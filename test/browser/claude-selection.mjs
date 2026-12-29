// Run with Playwright installed, a local editor URL and a 4s+ MP4 with one audio track.
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {unzipSync} from 'fflate'
const playwright=createRequire(import.meta.url)('playwright')
const [, ,url,file,engine='chromium']=process.argv
assert.equal(new URL(url).hostname,'127.0.0.1')
const browser=await playwright[engine].launch(engine==='chromium'?{channel:'chrome',args:['--mute-audio']}:{})
try {
 const page=await browser.newPage()
 page.setDefaultTimeout(6000)
 let calls=0
 const captions=[{from:0,to:2,text:'앞만 맞다가'.normalize('NFD')},{from:2,to:3.6,text:'뒤를 봅니다.'},{from:3.6,to:4,text:'그런데'}]
 await page.route('**/api/transcribe',r=>r.fulfill({json:{version:1,captions}}))
 await page.route('**/api/claude-shorts',r=>{
   calls++
   assert.deepEqual(r.request().postDataJSON(),{focus:'지도',cues:captions})
   return r.fulfill({json:{shorts:[{start:0,end:0,title:'앞'},{start:1,end:2,title:'뒤'}],fixes:[]}})
 })
 await page.addInitScript(()=>{delete window.showOpenFilePicker})
 await page.goto(url)
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.click('.open:visible')])
 await chooser.setFiles(file)
 await page.waitForFunction(()=>document.querySelectorAll('#pieces button').length===1 && !document.querySelector('.open[aria-busy=true]'))
 await page.waitForSelector('#ai:enabled')
 await page.click('#ai')
 await page.fill('#request','로컬 편집 요청')
 await page.fill('#claude-topic',' 지도 ')
 await page.check('#pause-proof')
 await page.click('#claude-shorts')
 await page.waitForSelector('#confirm-proof')
 await page.fill('#pairs','맞다가=봤다가')
 await page.click('#choose-shorts')
 const picks=page.locator('#candidates input[type=checkbox]')
 assert.equal(await picks.count(),2)
 assert.match(await page.locator("#candidates small").first().innerText(),/마지막 문장 확인 필요/)
 assert.doesNotMatch(await page.locator("#candidates small").last().innerText(),/마지막 문장 확인 필요/)
 await picks.last().uncheck()
 await picks.first().uncheck()
 assert(await page.isDisabled('#export-shorts'))
 await picks.first().check()
 const title=page.locator('#candidates input[type=text]').first()
 await title.fill('  ')
 assert(await page.isDisabled('#export-shorts'))
 await page.click('#candidates button')
 assert(await page.isDisabled('#accept'))
 await page.selectOption('#short-style','mint')
 for(const name of ['수정한 제목','다시 저장']){
   await title.fill(name)
   const pending=page.waitForEvent('download',{timeout:30000})
   await page.click('#export-shorts')
   const zip=unzipSync(readFileSync(await (await pending).path()))
   assert.deepEqual(Object.keys(zip).sort(),['posts.json','short-01.mp4'])
   const [post]=JSON.parse(new TextDecoder().decode(zip['posts.json']))
   assert.equal(post.title,name)
   assert.equal(post.description,'앞만'.normalize('NFD')+' 봤다가')
   assert.equal(post.style,'mint')
   assert.equal(calls,1)
 }
 await picks.first().uncheck()
 await picks.last().check()
 const pending=page.waitForEvent('download',{timeout:30000})
 await page.click('#export-shorts')
 const zip=unzipSync(readFileSync(await (await pending).path()))
 const [post]=JSON.parse(new TextDecoder().decode(zip['posts.json']))
 assert.equal(post.description,'뒤를 봅니다.')
 assert.equal(post.to,3.6)
 assert.equal(calls,1)
 console.log(engine,'PASS')
} finally {await browser.close()}
