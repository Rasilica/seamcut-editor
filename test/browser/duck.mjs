import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try {
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(4000)
 await p.addInitScript(()=>{delete window.showOpenFilePicker; delete window.showSaveFilePicker})
 await p.goto('http://127.0.0.1:8766/ko/')
 async function pick(selector,file){
   const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click(selector)])
   await picker.setFiles(file)
 }
 await pick('.open:visible','site/example.mp4')
 await p.waitForSelector('#film canvas')
 const a='#tracks [data-key="background-0"]'
 const save=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save-project')])
   return JSON.parse(await readFile(await d.path(),'utf8'))
 }
 await p.click('#new-audio')
 await p.click('#track-tools summary')
 await pick('#empty-tracks .empty button','site/example.mp4')
 await p.waitForSelector(a)
 const panel=p.locator('.gain-panel').first()
 await panel.locator('summary').click()
 await panel.locator('.detect-voice').click()
 await p.waitForSelector(a+' .gain-curve b')
 const saved=(await save()).project.background[0]
 assert.ok(saved.gainKeys.some(k=>k.gain===.25))
 assert.ok(await panel.locator('.detect-voice').isDisabled())
 await pick('#load-project',{name:'duck.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await save()))})
 await pick('#relink','site/example.mp4')
 await p.waitForSelector(a+' .gain-curve b')
 assert.deepEqual((await save()).project.background[0].gainKeys,saved.gainKeys)
 if(!await panel.evaluate(el=>el.open)) await panel.locator('summary').click()
 for(const key of saved.gainKeys){
   await panel.locator('select').selectOption('0')
   await panel.locator('.remove-key').click()
 }
 assert.equal(await p.locator(a+' .gain-curve b').count(),0)
 await panel.locator('[name=seconds]').fill('2')
 await panel.locator('[name=level]').fill('50')
 await panel.locator('.save-key').click()
 const dot=p.locator(a+' .gain-curve b').first()
 await dot.scrollIntoViewIfNeeded()
 const box=await dot.boundingBox()
 await p.mouse.move(box.x+5,box.y+5)
 await p.mouse.down()
 await p.mouse.move(box.x+25,box.y,{steps:4})
 await p.mouse.up()
 const after=(await save()).project.background[0]
 console.log(saved.gainKeys.length,after.gainKeys)
 assert.equal(after.at,saved.at)
 assert.equal(after.gainKeys.length,1)
 assert.ok(after.gainKeys[0].gain>.5 && after.gainKeys[0].time>2)
 await p.click('#undo')
 assert.deepEqual((await save()).project.background[0].gainKeys,[{time:2,gain:.5}])
} finally {await browser.close()}
