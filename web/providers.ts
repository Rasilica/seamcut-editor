export function detectProviders(dialog:HTMLDialogElement,t:(ko:string,en:string)=>string){
  const providerSelect=dialog.querySelector<HTMLSelectElement>('select[aria-label="CLI"]')!
  const draft=dialog.querySelector<HTMLButtonElement>('#draft')!
  const check=dialog.querySelector<HTMLButtonElement>('#check-cli')!
  const info=dialog.querySelector('#cli-state')!
  check.onclick=async()=>{
    if(location.hostname!=='127.0.0.1'){
      info.textContent=t('ZIP에서 Seamcut AI.command를 실행하고 열린 창에서 진단하세요.','Run Seamcut AI.command from the ZIP and check in the window it opens.')
      return
    }
    check.disabled=true
    try {
      const response=await fetch('/api/diagnostics',{redirect:'error',signal:AbortSignal.timeout(4000)})
      if(!response.ok) throw Error('No diagnostics')
      const data=await response.json()
      const report=['claude','codex'].map(name=>{
        const status=data[name]
        if(status==='ready') return name+' · '+t('설치됨, 로그인 미확인','installed, sign-in unverified')
        if(status==='missing') return name+' · '+t('CLI를 찾지 못함','CLI not found')
        if(status==='disabled') return name+' · '+t('설치됨, 도우미에서 꺼짐','installed, disabled')
        throw Error('Invalid diagnostics')
      })
      info.textContent=report.join(' / ')
    } catch {
      info.textContent=t('진단에 연결할 수 없습니다. 최신 로컬 도우미를 실행하세요.','Diagnostics unavailable. Start the updated local helper.')
    } finally { check.disabled=false }
  }
  let checkedCLI=false
  return ()=>{
    if(checkedCLI || location.hostname!=='127.0.0.1') return
    checkedCLI=true
    check.disabled=true
    providerSelect.disabled=draft.disabled=true
    fetch('/api/providers',{signal:AbortSignal.timeout(4000),redirect:'error'}).then(res=>res.json()).then(list=>{
      if(!Array.isArray(list)) throw Error('Invalid providers')
      for(const option of providerSelect.options) option.disabled=!list.includes(option.value)
      const first=[...providerSelect.options].find(o=>!o.disabled)
      if(first) providerSelect.value=first.value
      providerSelect.disabled=draft.disabled=!first
      info.textContent=first?t('도우미 설정 감지 · 로그인은 별도 확인','Provider configured · check sign-in separately'):t('CLI를 설치하고 로컬 서버를 다시 시작하세요.','Install a CLI and restart the local server.')
    }).catch(()=>{
      checkedCLI=false
      providerSelect.disabled=draft.disabled=false
      info.textContent=t('자동 감지 실패 · 직접 선택하세요.','Detection failed · select manually.')
    }).finally(()=>{check.disabled=false})
  }
}
