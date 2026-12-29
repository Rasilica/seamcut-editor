import test from 'node:test'
import assert from 'node:assert/strict'
import {detectProviders} from '../web/providers.ts'

test('diagnostics stay local, disclose no prompt and distinguish CLI state from login',async t=>{
  const controls={'#check-cli':{},'#cli-state':{},'#draft':{},'select[aria-label="CLI"]':{options:[{value:'codex'}]}}
  const dialog={querySelector:key=>controls[key]}
  const location={hostname:'example.org'}
  globalThis.location=location
  t.after(()=>{delete globalThis.location})
  const fetch=t.mock.method(globalThis,'fetch',async path=>{
    assert.equal(path,'/api/diagnostics')
    return Response.json({claude:'missing',codex:'ready'})
  })
  detectProviders(dialog,(_,en)=>en)
  const check=controls['#check-cli'],info=controls['#cli-state']
  await check.onclick()
  assert.equal(fetch.mock.callCount(),0)
  assert.match(info.textContent,/ZIP/)
  location.hostname='127.0.0.1'
  await check.onclick()
  assert.match(info.textContent,/CLI not found.*sign-in unverified/)
  fetch.mock.mockImplementation(async()=>Response.json({claude:'disabled',codex:'missing'}))
  await check.onclick()
  assert.match(info.textContent,/installed, disabled/)
  fetch.mock.mockImplementation(async()=>new Response('',{status:404}))
  await check.onclick()
  assert.match(info.textContent,/unavailable/)
  assert.equal(check.disabled,false)
})
