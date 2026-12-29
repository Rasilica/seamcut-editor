import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 for(const [path,source,next] of [['ko/','참가자가 서울에서 3시에 볼 수가 있어요','참가자가 서울에서 3시에 볼 수 있어요'],['','In order to arrive by 5, leave now.','To arrive by 5, leave now.']]){
  const p=await browser.newPage()
  let calls=0
  await p.route('**/api/**',r=>{
    calls++
    return r.fulfill({json:['A',source,'C'].map(script=>({title:'Test',script,motion:'bars'}))})
  })
  await p.goto('http://127.0.0.1:8766/'+path)
  await p.click('#create-film')
  await p.fill('#creator textarea','Test')
  await p.click('#draft')
  const lines=p.locator('#shots input:nth-of-type(2)')
  await lines.nth(0).fill('Edited')
  const suggestion=p.locator('#shots button.polish:visible')
  assert.equal(await suggestion.count(),1)
  assert.ok((await suggestion.textContent()).endsWith(next))
  await suggestion.click()
  const values=()=>lines.evaluateAll(nodes=>nodes.map(n=>n.value))
  assert.deepEqual(await values(),['Edited',next,'C'])
  assert.ok(await lines.nth(1).evaluate(n=>n===document.activeElement))
  assert.equal(await suggestion.count(),0)
  await p.click('#previous-board')
  assert.deepEqual(await values(),['Edited',source,'C'])
  await p.click('#next-board')
  assert.deepEqual(await values(),['Edited',next,'C'])
  assert.equal(calls,1)
  console.log('PASS',next)
  await p.close()
 }
}finally{await browser.close()}
