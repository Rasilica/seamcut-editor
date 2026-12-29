import test from 'node:test'
import assert from 'node:assert/strict'
import {add,cutAt,toggle} from 'seamcut-timeline'
import {barsOf} from '../web/words.ts'
import {bindFindWords, findWords, replaceWords} from '../web/find-words.ts'

const edit = toggle(cutAt(cutAt(add([],0,6),0,4),0,2),1)
const words = [
  {id:1,source:0,from:4,to:5,text:'서울 서울',size:'large'},
  {id:2,source:0,from:2,to:3,text:'서울'},
  {id:3,source:0,from:0,to:1,text:'서울'.normalize('NFD'),file:1},
]
const bars = barsOf(edit,words)
test('find visible captions in edit order across Korean normalization forms',()=>{
  assert.deepEqual(findWords(bars,'서울').map(b=>b.words.id),[3,1])
  assert.deepEqual(findWords(bars,''),[])
  assert.deepEqual(findWords(bars,'.*'),[])
})
test('replace literally in retained text, keeping timing, style and excluded captions',()=>{
  const hits = findWords(bars,'서울')
  const next = replaceWords(words,hits,'서울','$&')
  assert.deepEqual(next,[{...words[0],text:'$& $&'},words[1],{...words[2],text:'$&'}])
  assert.equal(next[1],words[1])
  assert.equal(words[0].text,'서울 서울')
  assert.equal(replaceWords(words,hits,'서울','서울'),words)
  assert.equal(replaceWords(words,[],'','x'),words)
})
test('a cue crossing an excluded piece is edited once',()=>{
  const spanning = [{...words[0],from:0,to:6,text:'A'}]
  const hits = findWords(barsOf(edit,spanning),'A')
  assert.equal(hits.length,2)
  assert.equal(replaceWords(spanning,hits,'A','AA')[0].text,'AA')
})
test('bound oversized expansions before replacing repeated text',()=>{
  const large = [{...words[0],text:'x'.repeat(33000)}]
  assert.throws(()=>replaceWords(large,barsOf(edit,large),'x','a'.repeat(256)),RangeError)
})
test('search controls wrap, ignore composition and commit all changes together',t=>{
  const query={value:'서울'}, replacement={value:''}, output={}
  const buttons=[{},{},{}]
  const panel={open:true,querySelectorAll:()=>buttons,querySelector:id=>({
    '#word-query':query,'#word-replacement':replacement,output,
  })[id]}
  globalThis.document={querySelector:()=>panel}
  t.after(()=>{delete globalThis.document})
  const visits=[], changes=[]
  const refresh=bindFindWords(()=>bars,()=>words,bar=>visits.push(bar.at),next=>changes.push(next),{matchCount:'hits ', changedWords:'done '})
  refresh()
  assert.equal(output.textContent,'hits 2')
  assert.equal(buttons[2].disabled,true)
  query.onkeydown({key:'Enter',isComposing:true})
  buttons[0].onclick()
  query.onkeydown({key:'Enter',preventDefault(){}})
  buttons[1].onclick()
  assert.deepEqual(visits,[4,0,4])
  replacement.value='부산'
  replacement.oninput()
  assert.equal(buttons[2].disabled,false)
  buttons[2].onclick()
  assert.equal(changes.length,1)
  assert.deepEqual(changes[0].map(w=>w.text),['부산 부산','서울','부산'])
  const reject = bindFindWords(()=>bars,()=>words,()=>{},()=>{ throw new RangeError('Invalid project') },{replaceLimit:'too large'})
  reject()
  buttons[2].onclick()
  assert.equal(output.textContent,'too large')
  panel.open=false
  refresh()
  assert.equal(buttons[1].disabled,true)
})
