import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
for(const lang of ['', 'ko/']) test('tour '+lang,()=>{
 const html=read('site/about/'+lang+'index.html','utf8')
 assert.ok(html.includes('comparison.mp4') && read('site/comparison.mp4').length>0)
 assert.ok(html.includes('demo.mp4') && html.includes('community/'+lang))
 assert.ok(!html.includes('{{') && !html.includes('autoplay'))
 assert.ok(read('site/'+lang+'index.html','utf8').includes('about/'+lang))
 assert.match(read('site/community/'+lang+'index.html','utf8'),/feedback|피드백/i)
})
