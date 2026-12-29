import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(4000)
 const prompts=[]
 const scene={title:'수프',script:'감자 수프를 만들어 주세요',motion:'bars'}
 await p.route('**/api/studio',r=>{
   const {replace,prompt}=r.request().postDataJSON()
   if(replace===null)return r.fulfill({json:[scene,scene,scene]})
   prompts.push(prompt)
   return r.fulfill({json:[{...scene,script:'감자 수프를 만들어요'}]})
 })
 const open=async()=>{
   await p.goto('http://127.0.0.1:8766/ko/')
   await p.click('#create-film')
   await p.fill('#creator textarea','감자')
   await p.click('#draft')
   await p.click('#voice summary')
 }
 await open()
 for(const name of ['A','B']){
   await p.fill('#voice-name','채널'+name)
   await p.fill('#voice-example','예시'+name)
   await p.click('#voice-save')
 }
 await p.selectOption('#voice-select',{label:'채널A'})
 await p.click('#natural')
 await p.waitForSelector('#natural-result')
 assert.ok(prompts[0].includes('예시A')&&!prompts[0].includes('예시B')&&!prompts[0].includes('채널A'))
 await p.selectOption('#voice-select',{label:'채널B'})
 assert.ok(await p.isHidden('#natural-result'))
 await p.click('#voice-delete')
 await open()
 assert.equal(await p.inputValue('#voice-select'),'')
 assert.equal(await p.locator('#voice-select option').count(),2)
 await p.click('#natural')
 await p.waitForSelector('#natural-result')
 assert.ok(!prompts[1].includes('예시A'))
 console.log('voice OK')
}finally{await browser.close()}
