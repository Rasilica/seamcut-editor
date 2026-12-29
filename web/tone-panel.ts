import {flat,voicePresets,type EQ} from './tone.ts'
const ko=document.documentElement.lang==='ko'
export function tonePanel(row:HTMLElement,commit:(eq?:EQ)=>void){
  const box=document.createElement('details')
  const title=document.createElement('summary')
  title.textContent=ko?'EQ · 압축':'EQ · Comp'
  box.append(title)
  const inputs=(ko?['저음','중음','고음','압축']:['Low','Mid','High','Compression']).map((label,i)=>{
    const line=document.createElement('label'), input=document.createElement('input'), value=document.createElement('output')
    input.type='range'
    input.min=i===3?'0':'-12'
    input.max=i===3?'100':'12'
    input.oninput=()=>{value.textContent=input.value+(i===3?'%':' dB')}
    input.onchange=()=>commit(inputs.map(v=>+v.value))
    line.append(label,input,value)
    box.append(line)
    return input
  })
  const presets=[flat,voicePresets.dialogue,voicePresets.warm]
  const buttons=(ko?['초기화','대화','따뜻한 음성']:['Reset','Dialogue','Warm voice']).map((name,i)=>{
    const btn=document.createElement('button')
    btn.type='button'
    btn.textContent=name
    btn.onclick=()=>commit(i?presets[i]:undefined)
    box.append(btn)
    return btn
  })
  row.append(box)
  return (eq:EQ=flat,locked=false)=>{
    for(const el of [...inputs,...buttons]) el.disabled=locked
    inputs.forEach((v,i)=>{v.value=String(eq[i]);v.dispatchEvent(new Event('input'))})
  }
}
