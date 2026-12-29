import type { Edit } from 'seamcut-timeline'
import type { Video } from './video.ts'

type Clip = { id:string, name:string, url:string, duration:number, audio:boolean,
  start:number, end:number, from:number, to:number }

export function roughCut(edit:Edit, videos:readonly Video[], format:'premiere'|'finalcut') {
  const kept = edit.filter(p=>!p.isRemoved)
  if (!kept.length) throw Error('Empty sequence')
  const {width,height,pictureLength} = videos[kept[0]!.source]!
  // shortcut: nominal first-frame rate, use a sample index for VFR conforming.
  const fps = Math.round(1/pictureLength)
  const frame = (seconds:number) => Math.round(seconds*fps)
  const names = new Map<string,number>()
  let total = 0
  const clips = kept.map(piece=>{
    const v = videos[piece.source]!, raw = v.file.name
    const key = raw.normalize().toLowerCase()
    const from = frame(piece.from), to = frame(piece.to), start = total
    if (v.origin || width!==v.width || height!==v.height || ![24,25,30,50,60].includes(fps) ||
        Math.abs(v.pictureLength*fps-1) > .0002 || to<=from || /[\x00-\x1f/\\]/.test(raw) ||
        (names.has(key) && names.get(key)!==piece.source)) throw Error('Unsupported cut list')
    names.set(key,piece.source)
    total += to-from
    const name = raw.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
    return {id:'f'+piece.source,name,url:'file:///media/'+encodeURIComponent(raw),duration:frame(v.length),
      audio:v.source.audio.length>0,start,end:total,from,to}
  })
  const assets = [...new Map(clips.map(c=>[c.id,c])).values()]
  if (format==='finalcut') {
    const time = (frames:number)=>frames+'/'+fps+'s'
    const sources = assets.map(c=>`<asset id="${c.id}" name="${c.name}" start="0s" duration="${time(c.duration)}" hasVideo="1" format="r1"${c.audio?' hasAudio="1"':''}><media-rep kind="original-media" src="${c.url}"/></asset>`).join('')
    const spine = clips.map(c=>`<asset-clip ref="${c.id}" name="${c.name}" offset="${time(c.start)}" start="${time(c.from)}" duration="${time(c.to-c.from)}"/>`).join('')
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.10"><resources><format id="r1" frameDuration="${time(1)}" width="${width}" height="${height}"/>${sources}</resources>
<library><event name="Seamcut"><project name="Seamcut"><sequence format="r1" duration="${time(total)}" tcStart="0s" tcFormat="NDF"><spine>${spine}</spine></sequence></project></event></library></fcpxml>`
  }
  const rate = `<rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>`
  const size = `<samplecharacteristics>${rate}<width>${width}</width><height>${height}</height></samplecharacteristics>`
  const seen = new Set<string>()
  function item(c:Clip,i:number,kind:'audio'|'video') {
    if (kind==='audio' && !c.audio) return ''
    const file = seen.has(c.id) ? `<file id="${c.id}"/>` :
      `<file id="${c.id}"><name>${c.name}</name><pathurl>${c.url}</pathurl>${rate}<duration>${c.duration}</duration><media><video>${size}</video>${c.audio?'<audio/>':''}</media></file>`
    seen.add(c.id)
    const links = c.audio ? ['video','audio'].map(k=>`<link><linkclipref>${k}${i}</linkclipref><mediatype>${k}</mediatype><trackindex>1</trackindex><clipindex>${k==='video'?i+1:audioIndex[i]}</clipindex></link>`).join('') : ''
    return `<clipitem id="${kind}${i}"><name>${c.name}</name><duration>${c.duration}</duration>${rate}<start>${c.start}</start><end>${c.end}</end><in>${c.from}</in><out>${c.to}</out>${file}<sourcetrack><mediatype>${kind}</mediatype><trackindex>1</trackindex></sourcetrack>${links}</clipitem>`
  }
  let count = 0
  const audioIndex = clips.map(c=>c.audio ? ++count : 0)
  const track = (kind:'video'|'audio')=>clips.map((c,i)=>item(c,i,kind)).join('')
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="5"><sequence><name>Seamcut</name><duration>${total}</duration>${rate}<media><video><format>${size}</format><track>${track('video')}</track></video><audio><track>${track('audio')}</track></audio></media></sequence></xmeml>`
}
