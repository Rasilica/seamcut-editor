import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import {Input,ALL_FORMATS,BlobSource} from 'mediabunny'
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
 const b='#main-audio', a='#tracks [data-key="background-0"]'
 const save=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save-project')])
   return JSON.parse(await readFile(await d.path(),'utf8'))
 }
 await p.click(b)
 await p.waitForSelector(a)
 await p.focus(a)
 await p.keyboard.press('Alt+ArrowRight')
 const data=await save(), {edit,background}=data.project
 assert.equal(edit[0].volume,0)
 assert.equal(background[0].mainId,edit[0].id)
 assert.ok(background[0].at>0)
 background[0].volume=.65
 await p.click('#undo')
 await p.click('#undo')
 assert.equal(await p.locator(a).count(),0)
 await pick('#load-project',{name:'audio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await pick('#relink','site/example.mp4')
 await p.waitForSelector(a)
 assert.equal(await p.textContent(b),'원음 다시 연결')
 await p.click('#track-tools summary')
 const lock=p.locator('#rack button').filter({hasText:'잠금'}).first()
 await lock.click()
 assert.ok(await p.isDisabled(b))
 await lock.click()
 await p.click(b)
 const restored=(await save()).project
 assert.equal(restored.edit[0].volume,.65)
 assert.equal(restored.background.length,0)
 await p.click('#undo')
 await p.waitForSelector(a)
 const [mp4]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#save')])
 const input=new Input({formats:ALL_FORMATS,source:new BlobSource(new Blob([await readFile(await mp4.path())]))})
 assert.equal((await input.getAudioTracks()).length,1)
 assert.ok(await input.getPrimaryVideoTrack())
 console.log('MP4 duration',await input.computeDuration())
 input.dispose()
 const cut=structuredClone(data)
 cut.project.background=[]
 cut.project.edit[0].from=2
 cut.project.edit[0].volume=.8
 await pick('#load-project',{name:'trim.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cut))})
 await pick('#relink','site/example.mp4')
 await p.waitForSelector(a,{state:'detached'})
 await p.click(b)
 await p.waitForSelector(a)
 const [track]=(await save()).project.background
 assert.deepEqual([track.offset,track.at,track.volume],[2,0,.8])
 console.log('trim, lock, restore, undo OK')
} finally {await browser.close()}
