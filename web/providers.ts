export function detectProviders(dialog:HTMLDialogElement,t:(ko:string,en:string)=>string){
  const providerSelect=dialog.querySelector<HTMLSelectElement>('select[aria-label="CLI"]')!
  const draft=dialog.querySelector<HTMLButtonElement>('#draft')!
  let checkedCLI=false
  return ()=>{
    if(checkedCLI || location.hostname!=='127.0.0.1') return
    checkedCLI=true
    const info=dialog.querySelector('#cli-state')!
    providerSelect.disabled=draft.disabled=true
    fetch('/api/providers').then(res=>res.json()).then(list=>{
      if(!Array.isArray(list)) throw Error('Invalid providers')
      for(const option of providerSelect.options) option.disabled=!list.includes(option.value)
      const first=[...providerSelect.options].find(o=>!o.disabled)
      if(first) providerSelect.value=first.value
      providerSelect.disabled=draft.disabled=!first
      info.textContent=first?t('CLI 감지 · 로그인은 별도 확인','CLI detected · check sign-in separately'):t('CLI를 설치하고 로컬 서버를 다시 시작하세요.','Install a CLI and restart the local server.')
    }).catch(()=>{
      checkedCLI=false
      providerSelect.disabled=draft.disabled=false
      info.textContent=t('자동 감지 실패 · 직접 선택하세요.','Detection failed · select manually.')
    })
  }
}
