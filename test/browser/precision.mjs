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
 const a='#tracks [data-key="background-0"]'
 const save=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save-project')])
   return JSON.parse(await readFile(await d.path(),'utf8'))
 }
 const data=await save()
 const first={...data.project.edit[0],from:1,to:5,volume:.8}
 data.project.edit=[first,{...first,id:2,from:8,to:12,volume:.6}]
 async function load(data){
   await pick('#load-project',{name:'cut.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
   await pick('#relink','site/example.mp4')
 }
 await load(data)
 await p.waitForSelector('#j-cut:enabled')
 await p.getByRole('button',{name:'롤링 +1f'}).click()
 const rolled=(await save()).project.edit
 assert.ok(rolled[0].to>5)
 assert.ok(Math.abs(rolled[0].to-rolled[1].from+3)<1e-7)
 await p.getByRole('button',{name:'슬립 +1f'}).click()
 const slipped=(await save()).project.edit
 assert.ok(slipped[0].from>1)
 assert.ok(Math.abs(slipped[0].to-slipped[0].from-rolled[0].to+1)<1e-7)
 await p.click('#new-video')
 await p.click('#track-tools summary')
 await pick('#empty-tracks .empty button','site/example.mp4')
 await p.click('#rack .link')
 await p.waitForSelector(a)
 const handle=p.locator(a+' [data-side=from]')
 await handle.scrollIntoViewIfNeeded()
 const box=await handle.boundingBox()
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
 await p.mouse.down()
 await p.mouse.move(box.x+box.width/2+50,box.y+box.height/2,{steps:8})
 await p.mouse.up()
 const state=(await save()).project
 assert.ok(state.background[0].at>0)
 assert.equal(state.background[0].at,state.insets[0].at)
 console.log('roll/slip and linked trim',state.background[0].at)
}finally{await browser.close()}
