import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright')
const name=process.env.BROWSER_ENGINE || 'chrome'
const engine={chrome:chromium,firefox,webkit}[name]
assert.ok(engine,'Expected chrome, firefox or webkit')
const browser=await engine.launchPersistentContext('',{
 viewport:{width:1440,height:900},
 ...(name==='chrome'?{channel:'chrome',args:['--mute-audio']}:{})
})
try {
 const p=await browser.newPage()
 p.setDefaultTimeout(4000)
 await p.addInitScript(()=>{
   window.blockedStyles=[]
   document.addEventListener('securitypolicyviolation',event=>{
     if(event.effectiveDirective.startsWith('style-src'))window.blockedStyles.push(event.blockedURI)
   })
   delete window.showOpenFilePicker
   delete window.showSaveFilePicker
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(target,...args){
     return target===this.context.destination?target:connect.call(this,target,...args)
   }
   const play=HTMLMediaElement.prototype.play
   HTMLMediaElement.prototype.play=function(){
     if(!this.muted)throw Error('Unmuted playback blocked')
     return play.call(this)
   }
 })
 for(const lang of ['ko/','']){
   const start=Date.now()
   await p.goto('http://127.0.0.1:8766/'+lang)
   await p.click('#try-cut')
   await p.waitForFunction(()=>document.querySelectorAll('#pieces button').length===4)
   await p.keyboard.press('Delete')
   await p.waitForFunction(()=>document.querySelector('#save').textContent.includes('0:12'))
   const exporting=Date.now()
   const [download]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.click('#save')])
   assert.equal(await download.failure(),null)
   console.log(lang,'export ms',Date.now()-exporting,'total ms',Date.now()-start,await p.textContent('#save'))
   assert.ok(Date.now()-start<30000)
 }
 for(const providers of [['codex'],[],['claude','codex']]){
   await p.route('**/api/providers',route=>route.fulfill({json:providers}))
   await p.reload()
   await p.click('#create-film')
   await p.waitForSelector('#cli-state:not(:empty)')
   assert.equal(await p.isDisabled('#draft'),!providers.length)
   if(providers.length) assert.equal(await p.inputValue('select[aria-label=CLI]'),providers[0])
   await p.click('#quiet-look')
   assert.equal(await p.inputValue('#look'),'Minimal')
   assert.ok(await p.isChecked('#rhythm'))
   assert.deepEqual(await p.locator('#mark,#fade').evaluateAll(nodes=>nodes.map(n=>n.selectedIndex)),[1,1])
 }
}finally{await browser.close()}
