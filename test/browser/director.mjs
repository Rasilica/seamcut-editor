import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage()
 const live=process.env.LIVE_DIRECTOR
 p.setDefaultTimeout(live?420000:20000)
 const scenes=['비가 와요','비가 와요','우산을 접어요'].map(script=>({script,title:'우산',motion:'bars'}))
 const mood='담담한 일상 다큐'
 let locked=true,release
 const seen=[]
 let changes=0,reviews=0,pairs=0
 await p.route('**/api/studio',r=>{
   const data=r.request().postDataJSON()
   if(data.replace===null)return r.fulfill({json:scenes})
   assert.equal(data.replace,1)
   assert.ok(data.prompt.includes(mood))
   if(!live && !release){
     changes=-1
     release=()=>r.fulfill({json:[{title:'중지',script:'중지',motion:'wave'}]})
     return
   }
   if(locked)seen.push(data.scenes[1])
   changes++
   if(live)return r.continue()
   if(locked)return r.fulfill({json:[{title:'빗길',script:'횡단보도 앞에서 3분 기다려요',motion:changes===1?'wave':'orbit'}]})
   if(changes===2)assert.equal(data.scenes[1].script,'빗방울 1')
   return r.fulfill({json:[{title:'빗방울',script:'빗방울 '+changes,motion:'wave'}]})
 })
 await p.route('**/api/quality',r=>{
   const data=r.request().postDataJSON()
   if(locked)seen.push(data.scenes[1])
   if(data.before){
     if(locked)seen.push(data.before.scenes[1])
     assert.equal(data.mood,mood)
     pairs++
     if(live)return r.continue()
     return r.fulfill({json:[pairs===1?'after':'tie','반복 감소']})
   }
   if(++reviews>1 && live)return r.continue()
   return r.fulfill({json:['','두 번째 장면 반복','','']})
 })
 await p.goto('http://127.0.0.1:8766/ko/')
 await p.click('#create-film')
 await p.fill('#creator textarea','우산')
 for(const id of ['draft','approve','quality-send'])await p.click('#'+id)
 await p.waitForSelector('#quality-report li')
 assert.equal(await p.locator('#direct-mood').count(),1)
 await p.fill('#direct-mood',mood)
 await p.selectOption('#direct-scene','1')
 if(!live){
   const pending=p.waitForRequest('**/api/studio')
   await p.click('#direct-run')
   await pending
   await p.getByText('현재 요청 후 중지',{exact:true}).click()
   await release()
   await p.waitForSelector('#direct-result[data-done]')
   assert.deepEqual([reviews,pairs],[1,0])
   changes=0
 }
 await p.click('#direct-run')
 await p.waitForSelector('#direct-result[data-done]')
 console.log(await p.textContent('#direct-result'),changes,reviews,pairs)
 const line=()=>p.inputValue('#shots input[aria-label="대본 2"]')
 assert.equal(await line(),'비가 와요')
 for(const {title,script} of seen)assert.deepEqual({title,script},{title:'우산',script:'비가 와요'})
 assert.ok(await p.isChecked('#direct-lock'))
 if(!live){
   assert.deepEqual([changes,reviews,pairs],[2,3,2])
   assert.match(await p.textContent('#direct-result'),/우산 · 비가 와요 · wave/)
   await p.uncheck('#direct-lock')
   assert.equal(await p.locator('#direct-apply').count(),0)
   locked=false
   changes=pairs=0
   reviews=1
   await p.click('#direct-run')
   await p.waitForSelector('#direct-result[data-done]')
   assert.deepEqual([changes,reviews,pairs],[2,3,2])
   await p.click('#direct-apply')
   assert.equal(await line(),'빗방울 1')
   await p.click('#previous-board')
   assert.equal(await line(),'비가 와요')
 }
}finally{await browser.close()}
