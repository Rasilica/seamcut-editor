import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(8000)
 const key='seamcut.studio.samples.v1'
 let requests=0
 await p.route('**/api/**',r=>{
   assert.ok(r.request().url().endsWith('/studio'))
   const scripts=++requests===1?['질문?', '이 문장은 좀 더 길게 화면에 나누어 보여줍니다.', '마무리']:['새로운 대본을 시작합니다.', '본문','끝']
   return r.fulfill({json:scripts.map(script=>({title:'private',script,motion:'bars'}))})
 })
 const open=async()=>{
   await p.goto('http://127.0.0.1:8766/ko/')
   await p.click('#create-film')
   await p.fill('#creator textarea','private')
   await p.click('#personal summary')
 }
 const labels=()=>p.locator('#shots strong').allTextContents()
 const draft=async()=>{
   await p.click('#draft')
   await p.waitForFunction(()=>!document.querySelector('#creator fieldset').disabled && document.querySelector('#shots strong'))
 }
 await open()
 await draft()
 await p.click('#learn')
 await p.check('#rhythm')
 for(const [id,index] of [['density',2],['mark',1],['fade',2]])await p.selectOption('#'+id,{index})
 const expected=await labels()
 for(let i=0;i<5;i++)await p.click('#learn')
 const stored=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 assert.equal(stored.length,5)
 assert.ok(stored.every(s=>s.rhythm && s.first!==120 && s.fade===2 && s.density===2 && s.mark===1))
 assert.ok(!JSON.stringify(stored).includes('private'))
 await p.reload()
 await open()
 assert.equal(await p.isChecked('#rhythm'),false)
 await draft()
 assert.deepEqual(await labels(),expected)
 assert.equal(await p.isChecked('#rhythm'),true)
 assert.equal(await p.isChecked('#fx'),false)
 assert.deepEqual(await p.locator('#personal select').evaluateAll(nodes=>nodes.map(x=>x.selectedIndex)),[2,1,2])
 await p.click('#approve')
 const download=p.waitForEvent('download',{timeout:30000})
 await p.click('#insert-film')
 await download
 await p.waitForFunction(()=>document.querySelectorAll('#pieces button').length===3)
 assert.deepEqual(await p.locator('#pieces button').allTextContents(),expected.map(s=>s.replace('–',' – ')))
 await p.click('#create-film')
 await p.click('#forget-samples')
 assert.deepEqual(await labels(),expected)
 await draft()
 assert.notDeepEqual(await labels(),expected)
 await p.click('#previous-board')
 assert.deepEqual(await labels(),expected)
 await p.click('#next-board')
 assert.equal(await p.isChecked('#rhythm'),false)
 await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('blocked')}})
 await p.click('#learn')
 assert.match(await p.textContent('#creator output'),/저장 실패/)
 assert.equal(requests,3)
 console.log('OK five examples, private fields, new drafts, clear, undo/redo and storage error')
}finally{await browser.close()}
