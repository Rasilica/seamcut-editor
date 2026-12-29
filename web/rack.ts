import { bindDrop } from './files.ts'
import { measureAudio, soundLengths } from './background.ts'
import { placeClip, rowIds, moveTrack, type Media, type Picture } from './mix.ts'
import { lengths } from './timing.ts'

const ko = document.documentElement.lang === 'ko'
const t = (k:string,e:string) => ko ? k : e
const rack = document.getElementById('rack')!
const blank = document.getElementById('empty-tracks')!
const lane = document.getElementById('tracks')!
const sizes = new Map<string,number>()

function button(label:string, run:()=>void, cls='', pressed?:boolean) {
  const b = document.createElement('button')
  b.type='button'
  b.className=cls
  b.textContent=label
  b.onclick=run
  if (pressed !== undefined) b.setAttribute('aria-pressed',String(pressed))
  return b
}

export function resizeRows() {
  let top=0
  const positions=new Map<string,number>()
  for (const el of lane.querySelectorAll<HTMLElement>('[data-key]')) {
    const size=Number(el.dataset['height'] ?? 28)
    const key=el.style.getPropertyValue('--row')
    if(!positions.has(key)){
      positions.set(key,top)
      top+=size+2
    }
    el.style.top=positions.get(key)+'px'
    el.style.setProperty('--high',size+'px')
  }
  lane.style.height=top+2+'px'
}

export function height(key:string) { return sizes.get(key) ?? 28 }

interface Editor {
  current():object
  change(media:Media):void
  tell(message:string):void
  text:Record<string,string>
}
export function mixer(editor:Editor) {
  let media:Media={insets:[],background:[]}
  for(const video of [true,false]){
    const kind=video?'video':'audio'
    const label=video?t('영상','Video'):t('오디오','Audio')
    const add=document.getElementById(video?'add-inset':'add-audio') as HTMLButtonElement
    const zone=document.getElementById('drop-'+kind)!
    zone.textContent=label+t(' 놓기',' · drop')
    zone.onclick=()=>add.click()
    const create=document.getElementById('new-'+kind)!
    create.textContent='+ '+label+t(' 트랙',' track')
    create.onclick=()=>{
      const row=document.createElement('div')
      row.className='empty '+kind
      row.append(button(label+t(' · 빈 트랙에 파일 넣기',' · fill empty track'),()=>add.click()),
        button(t('빈 트랙 삭제','Remove empty track'),()=>row.remove()))
      bindDrop(row,files=>{
        const dt=new DataTransfer()
        for(const file of files) dt.items.add(file)
        zone.dispatchEvent(new DragEvent('drop',{dataTransfer:dt}))
      })
      blank.append(row)
    }
  }

  async function link(v:Picture,i:number) {
    if(v.link) return editor.change({...media,insets:media.insets.with(i,{...v,link:undefined})})
    const before=editor.current()
    if(media.background.length>=128) return editor.tell(t('오디오 트랙은 최대 128개입니다.','Up to 128 audio tracks.'))
    try { await measureAudio(v.file) }
    catch { return editor.tell(editor.text.audioFailed!) }
    if(before!==editor.current()) return editor.tell(editor.text.timelineChanged!)
    if((v.offset??0)>=soundLengths.get(v.file)!) return editor.tell(editor.text.audioFailed!)
    const link=1+Math.max(0,...media.insets.map(r=>r.link??0))
    const {file,at,duration,offset}=v
    const match=media.background.findIndex(a=>!a.locked&&!a.link&&a.mainId===undefined&&a.file===file&&a.at===at&&
      a.duration===duration&&(a.offset??0)===(offset??0))
    const background=match<0 ? [...media.background,{file,at,duration,offset,link,volume:1}]
      : media.background.with(match,{...media.background[match]!,link})
    editor.change({insets:media.insets.with(i,{...v,link}),background})
  }

  function show(next:Media) {
    if(media.insets===next.insets && media.background===next.background) return
    for(const [kind,cls] of [['insets','video'],['background','audio']] as const){
      const added=next[kind].length-media[kind].length
      if(added>0) [...blank.getElementsByClassName(cls)].slice(0,added).forEach(el=>el.remove())
    }
    media=next
    const focused=rack.contains(document.activeElement)?[...rack.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement):-1
    rack.replaceChildren()
    for(const kind of ['insets','background'] as const){
      const rows:readonly Media[keyof Media][number][]=media[kind], video=kind==='insets'
      const ids=rowIds(rows)
      const entries=[...rows.entries()]
      if(video) entries.reverse()
      for(const [i,r] of entries){
        const row=document.createElement('div')
        const name=document.createElement('span')
        name.textContent=(video?'V':'A')+(ids[i]!+2)+' · '+r.file.name
        name.title=name.textContent
        const destination=document.createElement('select')
        destination.setAttribute('aria-label',t('클립 이동','Move clip')+' · '+r.file.name)
        destination.disabled=!!r.locked
        for(const id of new Set(ids)){
          const to=ids.indexOf(id)
          const option=new Option((video?'V':'A')+(id+2),String(to),false,id===ids[i])
          option.disabled=id!==ids[i] && placeClip(rows,i,to)===rows
          destination.add(option)
        }
        if(ids.indexOf(ids[i]!)!==ids.lastIndexOf(ids[i]!)) destination.add(new Option(t('새 트랙','New track'),'-1'))
        destination.onchange=()=>editor.change({...media,[kind]:placeClip(rows,i,Number(destination.value))})
        row.append(name,destination)
        const toggle=(prop:'off'|'solo'|'locked',value:boolean)=>editor.change({...media,[kind]:rows.with(i,{...r,[prop]:!value})})
        row.append(button(t('잠금','Lock'),()=>toggle('locked',!!r.locked),'',!!r.locked))
        const shift=(d:number)=>{
          const id=ids[i]!+(video?-d:d)
          const to=id<ids[i]! ? ids.indexOf(id) : ids.lastIndexOf(id)
          const b=button(d<0?'↑':'↓',()=>editor.change({...media,[kind]:moveTrack(rows,i,to)}))
          b.setAttribute('aria-label',d<0?t('위로','Move up'):t('아래로','Move down'))
          b.disabled=moveTrack(rows,i,to)===rows
          return b
        }
        row.append(shift(-1),shift(1),button(video?t('숨김','Hide'):t('음소거','Mute'),()=>toggle('off',!!r.off),'',!!r.off))
        if(video && Number.isFinite(lengths.get(r.file))) {
          row.append(button(r.link?t('음성 분리','Unlink'):t('원음 연결','Link audio'),()=>void link(media.insets[i]!,i),'link',!!r.link))
        } else if(!video) {
          const a=media.background[i]!
          row.append(button('Solo',()=>toggle('solo',!!a.solo),'solo',!!a.solo))
          if(a.skipped) row.append(t('본편 제외됨','Main clip excluded'))
          else if(a.stemId!==undefined) row.append(button(t('본편 연결 해제','Unlink from main'),()=>
            editor.change({...media,background:media.background.with(i,{...a,stemId:undefined,skipped:undefined})})))
          if(a.mainId!==undefined) row.append(t('본편 원음','Main audio'))
          if(a.link) row.append(t('연결됨','Linked'))
        }
        if(r.locked) for(const b of row.querySelectorAll<HTMLButtonElement>('button:not(:first-of-type)')) b.disabled=true
        for(const [size,label] of [[12,t('접기','Fold')],[28,t('기본','Normal')],[52,t('확대','Tall')]] as const){
          row.append(button(label,()=>{
            sizes.set(kind+'-'+ids[i],size)
            for(const b of row.querySelectorAll('button.size')) b.setAttribute('aria-pressed',String(b.textContent===label))
            for(const el of lane.querySelectorAll<HTMLElement>('[data-lane="'+kind+'-'+ids[i]+'"]')) el.dataset['height']=String(size)
            resizeRows()
          },'size',height(kind+'-'+ids[i])===size))
        }
        rack.append(row)
      }
    }
    rack.hidden=!rack.children.length
    rack.querySelectorAll('button')[focused]?.focus({preventScroll:true})
  }
  return {show,reset:()=>{blank.replaceChildren(); sizes.clear()}}
}
