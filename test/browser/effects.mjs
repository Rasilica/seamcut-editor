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
 const prompt='본편은 대화 음성, A2 트랙 음량 30%, 중간톤 커브 +20'
 let reply={voice:'dialogue',track:2,volume:30,bend:20}
 await p.route('**/api/effects',r=>{
   assert.deepEqual(r.request().postDataJSON(),{provider:'claude',prompt})
   return r.fulfill({json:reply})
 })
 const ask=async()=>{
   await p.click('#ai')
   await p.fill('#request',prompt)
   await p.click('#effects-claude')
 }
 const slider=p.locator('#meters .track-trim')
 await ask()
 await p.waitForSelector('#accept:enabled')
 assert.match(await p.innerText('#ai-panel pre'),/A2.*30%/)
 assert.equal(await slider.inputValue(),'100')
 await p.fill('#request','취소')
 assert.ok(await p.isDisabled('#accept'))
 await p.fill('#request',prompt)
 await p.click('#effects-claude')
 await p.click('#accept')
 const {project}=await save()
 assert.equal(project.view.grade.look.bend,20)
 assert.deepEqual(project.view.audio.eq,[-4,2,3,55])
 assert.equal(project.background[0].mixGain,.3)
 await p.click('#undo')
 assert.equal(await slider.inputValue(),'100')
 const restored=(await save()).project
 assert.equal(restored.view?.grade?.look,undefined)
 assert.equal(restored.view?.audio?.eq,undefined)
 await p.click('#rack > div:first-child button:first-of-type')
 for(const plan of [reply,{volume:30},{bend:101},{duck:'false'},{voice:'warm',delete:true},{track:3,volume:0},{}]){
   reply=plan
   await ask()
   await p.waitForSelector('#ai-panel output[data-error]')
   assert.ok(await p.isDisabled('#accept'))
   await p.click('#dismiss')
 }
 console.log('effects review, invalidation, atomic undo, lock and malformed plans passed')
} finally {await browser.close()}
