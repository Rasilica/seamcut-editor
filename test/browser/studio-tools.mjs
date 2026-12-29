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
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const fire=async(sel,value)=>p.locator(sel).first().evaluate((s,v)=>{s.value=v;s.dispatchEvent(new Event('change'))},value)
 const click=sel=>p.locator(sel).first().evaluate(b=>b.click())
 await click('#main-tone button:nth-of-type(2)')
 await click('#write')
 await p.waitForFunction(()=>!document.querySelector('#words').disabled && !document.querySelector('#words').hidden)
 await p.locator('#text').evaluate(s=>{s.value='첫 단어 다음 단어';s.dispatchEvent(new Event('input'))})
 await fire('#animation','words')
 await p.getByText('스타일 저장',{exact:true}).evaluate(b=>b.click())
 await fire('#animation','fade')
 await p.getByText('스타일 적용',{exact:true}).evaluate(b=>b.click())
 await fire('.looks input[type=range]','25')
 await p.locator('.looks input[type=file]').setInputFiles({name:'a.cube',mimeType:'text/plain',buffer:Buffer.from('LUT_1D_SIZE 2\n0 0 0\n1 1 1')})
 await p.waitForFunction(()=>document.querySelector('.looks span').textContent.includes('LUT'))
 await p.click('#new-video')
 await p.click('#track-tools summary')
 await pick('#empty-tracks .empty button','docs/poster.jpg')
 await fire('#insets [name=shape]','oval')
 await fire('#insets [name=blend]','screen')
 await fire('#insets [name=motionPreset]','zoom')
 const saved=await save()
 const {project}=saved
 console.log(project.view.audio,project.words[0],project.insets[0].keys)
 assert.equal(project.view.grade.look.lut.length,2)
 assert.equal(project.view.audio.eq[1],2)
 assert.equal(project.words[0].animation,'words')
 assert.equal(project.insets[0].keys.length,2)
 assert.equal(project.insets[0].shape,'oval')
 assert.equal(project.insets[0].blend,'screen')
 await click('#undo')
 await pick('#load-project',{name:'studio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))})
 await pick('#relink',['site/example.mp4','docs/poster.jpg'])
 await p.waitForFunction(()=>document.querySelector('#insets [name=motionPreset]')?.disabled)
 const restored=(await save()).project
 assert.deepEqual(restored.view,project.view)
 assert.deepEqual(restored.words,project.words)
 assert.deepEqual(restored.insets[0].keys,project.insets[0].keys)
 assert.equal(restored.insets[0].blend,'screen')
 assert.equal(restored.insets[0].shape,'oval')
 assert.deepEqual(errors,[])
 const [d]=await Promise.all([p.waitForEvent('download',{timeout:90000}),p.click('#save')])
 if(process.env.QA_MP4) await d.saveAs(process.env.QA_MP4)
 const file=new Input({source:new BlobSource(new Blob([await readFile(await d.path())])),formats:ALL_FORMATS})
 console.log('duration',await file.computeDuration())
 assert.ok(await file.getPrimaryAudioTrack())
 assert.ok(await file.getPrimaryVideoTrack())
 file.dispose()
} finally {await browser.close()}
