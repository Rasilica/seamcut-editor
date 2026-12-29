import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage()
 const live=process.env.LIVE_NATURAL
 p.setDefaultTimeout(live?120000:15000)
 const source='놀라운 맛의 혁명! 단 3분 만에 완성되는 감자 수프!'
 const scenes=[source,'감자를 으깨요','우유를 부어요'].map(script=>({title:'수프',script,motion:'bars'}))
 let count=0
 await p.route('**/api/studio',r=>{
   const data=r.request().postDataJSON()
   if(data.replace===null)return r.fulfill({json:scenes})
   assert.equal(data.replace,0)
   assert.deepEqual(data.scenes,scenes)
   count++
   if(live){assert.equal(data.provider,'claude');return r.continue()}
   const script=count===1?'30분 걸려요':'감자 수프, 3분이면 돼요.'
   return r.fulfill({json:[{title:'변경',script,motion:'wave'}]})
 })
 await p.goto('http://127.0.0.1:8766/ko/')
 await p.click('#create-film')
 await p.fill('#creator textarea','감자 수프')
 await p.click('#draft')
 const line=p.locator('#shots input[aria-label="대본 1"]')
 if(!live){
   await p.click('#natural')
   await p.getByText(/숫자가 달라/).waitFor()
   assert.equal(await p.isVisible('#natural-result'),false)
 }
 await p.click('#natural')
 await p.waitForSelector('#natural-result:visible')
 const next=await p.textContent('#natural-result b')
 console.log(source,'→',next)
 assert.equal(await line.inputValue(),source)
 assert.match(next,/3분/)
 await p.click('#natural-skip')
 assert.equal(await line.inputValue(),source)
 if(!live){
   await p.click('#natural')
   await p.click('#natural-take')
   assert.equal(await line.inputValue(),next)
   assert.equal(await p.inputValue('#shots input'),'수프')
   assert.equal(await p.inputValue('#shots select'),'bars')
   await p.click('#previous-board')
   assert.equal(await line.inputValue(),source)
   await p.click('#natural')
   await p.waitForSelector('#natural-result:visible')
   await line.fill('새 문장')
   assert.equal(await p.isVisible('#natural-result'),false)
   assert.equal(count,4)
 }
}finally{await browser.close()}
