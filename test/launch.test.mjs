import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
for(const lang of ['', 'ko/']) test('tour '+lang,()=>{
 const html=read('site/about/'+lang+'index.html','utf8')
 for (const name of ['workspace.webp','tour.mp4']) {
  assert.ok(html.includes(name),name)
  assert.ok(read('site/'+name).length>0)
 }
 assert.match(html,/<img [^>]*fetchpriority="high"/)
 assert.ok(html.includes('id="ai"') && html.includes('<details name="faq"'))
 assert.equal(html.match(/<video /g).length,3)
 for (const [tag] of html.matchAll(/<video [^>]+>/g)) assert.match(tag,/controls muted playsinline preload="none"/)
 assert.ok(html.includes('comparison.mp4') && read('site/comparison.mp4').length>0)
 assert.ok(html.includes('demo.mp4') && html.includes('community/'+lang))
 assert.ok(!html.includes('{{') && !html.includes('autoplay'))
 assert.ok(read('site/'+lang+'index.html','utf8').includes('about/'+lang))
 assert.match(read('site/community/'+lang+'index.html','utf8'),/feedback|피드백/i)
})

for(const lang of ['', 'ko/']) test('first edit and recovery '+lang,()=>{
 const editor=read('site/'+lang+'index.html','utf8')
 const about=read('site/about/'+lang+'index.html','utf8')
 assert.ok(editor.includes('id="practice"') && editor.includes('aria-describedby="export-plan"'))
 assert.ok(editor.includes(lang?'원본 선택 후 열기':'Choose originals and open'))
 assert.ok(editor.includes('id="reopen-guide"'))
 assert.ok(about.includes('/releases/download/v0.1.0-beta.4/Seamcut-Editor-0.1.0-beta.4.zip'))
 assert.ok(about.includes('tools/setup.md') && about.includes('community/'+lang+'#feedback'))
 assert.ok(read('site/community/'+lang+'index.html','utf8').includes('id="feedback"'))
})

for (const lang of ['', 'ko/']) test('beta 4 release and original media warning '+lang,()=>{
 const html=read('site/about/'+lang+'index.html','utf8')
 assert.ok(html.includes(lang?'베타 4 ·':'Beta 4 ·'))
 assert.ok(html.includes(lang?'이 줄의 영상과 원음 제외':'Exclude video and audio for this line'))
 assert.ok(html.includes('.seamcut') && html.includes(lang?'잘라낸 구간':'removed footage'))
 assert.ok(html.includes('XML') && html.includes(lang?'원본을 다시 연결':'relink'))
 assert.ok(!html.includes('/download/v0.1.0-beta.3/'))
})
