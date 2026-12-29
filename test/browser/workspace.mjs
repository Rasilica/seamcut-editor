import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
 for(const path of ['ko/','']){
  const p=await browser.newPage({viewport:{width:1440,height:900}})
  p.setDefaultTimeout(5000)
  await p.addInitScript(()=>{delete window.showOpenFilePicker})
  await p.goto('http://127.0.0.1:8766/'+path)
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click('.open:visible')])
  await picker.setFiles('site/example.mp4')
  await p.waitForSelector('#pieces button')
  await p.waitForFunction(()=>document.querySelector('#film canvas'))
  const width=async()=> (await p.locator('#screen').boundingBox()).width
  await p.waitForSelector('#film canvas')
  await p.mouse.move(2,2)
  await p.waitForFunction(()=>!document.querySelector('.open[aria-busy=true]'))
  await p.waitForTimeout(650)
  const original=await width()
  if(process.env.SHOT)await p.screenshot({path:'../'+process.env.SHOT+(path?'ko':'en')+'.png'})
  assert.equal(await p.locator('#focus-edit').count(),1)
  await p.click('#focus-edit')
  assert.ok(await width()>original)
  if(process.env.SHOT&&path)await p.screenshot({path:'../focusko.png'})
  assert.ok(await p.isHidden('#inspector'))
  assert.ok(await p.isVisible('#film'))
  await p.click('#focus-edit')
  assert.equal(await width(),original)
  for(const [width,height] of [[1280,720],[1024,768],[375,812]]){
   await p.setViewportSize({width,height})
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+width)
   if(width>960)assert.ok((await p.locator('#film').boundingBox()).y<height)
  }
  console.log('workspace OK',path||'en')
  await p.close()
 }
}finally{await browser.close()}
