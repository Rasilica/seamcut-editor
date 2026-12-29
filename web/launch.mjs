import {copyFileSync, mkdirSync, writeFileSync} from 'node:fs'

export function launchPages(folder) {
  for (const name of ['demo.mp4','comparison.mp4','poster.jpg']) copyFileSync('docs/'+name,folder+'/'+name)
  for (const name of ['launch.css','feedback.js']) copyFileSync('web/'+name,folder+'/'+name)
  for (const ko of [false,true]) {
    const t=(en,kr)=>ko?kr:en
    const lang=t('en','ko'), path=t('','ko/'), root=t('../','../../')
    const editor=root+path, privacy=root+'community/'+path
    const open=t('Open editor','편집기 열기'), policy=t('Privacy & feedback','개인정보와 피드백')
    const home=root+'about/'+path
    const guide='https://github.com/Rasilica/seamcut-editor'
    function page(section,title,body) {
      const dir=folder+'/'+section+'/'+path
      mkdirSync(dir,{recursive:true})
      writeFileSync(dir+'index.html',`<!doctype html>
<html lang="${lang}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'none'; form-action 'none'">
<title>${title} · Seamcut</title>
<link rel="icon" href="${root}icon.svg"><link rel="stylesheet" href="${root}launch.css">
<header><a class="brand" href="${home}"><img src="${root}icon.svg" width="38" height="38" alt="">Seamcut</a>
<a href="${t('ko/','../')}" lang="${t('ko','en')}">${t('한국어','English')}</a>
<a href="${guide}">GitHub ↗</a></header>
<main>${body}</main>
<footer><a href="${editor}">${open}</a><a href="${privacy}">${policy}</a><a href="${root}THIRD-PARTY.txt">MIT + ${t('notices','고지')}</a>
<small>Demo · <a href="https://mango.blender.org/">Tears of Steel</a> © Blender Foundation · <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a> · ${t('excerpt, edited','일부 편집')}</small></footer></html>`)
    }
    page('about',t('Local video editor','로컬 영상 편집기'),`
<section class="hero"><div><b>SEAMCUT &nbsp; / &nbsp; WEB EDITOR</b>
<h1>${t('Keep the cut.<br>Skip the upload.','업로드 없이<br>필요한 장면만.')}</h1>
<p>${t('Trim a recording, add captions and save a new MP4 right in your browser. Try the sample first.','브라우저에서 구간을 자르고 자막을 더해 새 MP4로 저장하세요. 예제 영상으로 바로 시작할 수 있어요.')}</p>
<a class="cta" href="${editor}">${open} &nbsp; →</a><a href="#ai">${t('Local AI','로컬 AI 설정')} ↓</a></div>
<figure><video controls muted playsinline preload="none" poster="${root}poster.jpg" src="${root}demo.mp4" aria-label="${t('Mark and export a range','구간 지정과 내보내기')}"></video>
<figcaption>00:30 &nbsp; / &nbsp; ${t('Silent demo · Mark a range and export','무음 시연 · 구간 선택부터 내보내기까지')}</figcaption></figure></section>
<figure class="comparison"><figcaption id="compare-label">${t('Left · Original / Right · Seamcut export. At 3s the edit jumps to 14.375s. Silent side-by-side comparison.','왼쪽 원본 / 오른쪽 편집본 · 3초에 오른쪽만 원본 14.375초로 건너뜁니다. 무음 비교 영상입니다.')}</figcaption>
<video controls muted playsinline preload="none" aria-labelledby="compare-label" src="${root}comparison.mp4"></video></figure>
<section class="steps">
<article><b>01 &nbsp; / &nbsp; G</b><h2>${t('Find the frame','프레임 찾기')}</h2>${t('Jump to a time with G. Use the arrow keys to move one frame at a time.','G로 원하는 시각에 이동하고 방향키로 한 프레임씩 맞추세요.')}</article>
<article><b>02 &nbsp; / &nbsp; I + O</b><h2>${t('Keep a range','구간 남기기')}</h2>${t('Mark the first and last frames with I and O, then choose Keep only range.','첫 프레임에서 I, 마지막에서 O를 누르고 ‘이 구간만 남기기’를 선택하세요.')}</article>
<article><b>03 &nbsp; / &nbsp; MP4</b><h2>${t('Save a copy','새 파일로 저장')}</h2>${t('Export video to a new file. Compatible cuts reuse frames. Save project JSON separately to edit again.','새 이름으로 내보내세요. 가능한 경우 원본 프레임을 재사용합니다. 다시 편집하려면 프로젝트 JSON도 저장하세요.')}</article></section>
<section id="ai"><b>AI &nbsp; / &nbsp; macOS</b><h2>${t('Use your own AI tools','내 계정으로 AI 편집하기')}</h2>
<p>${t('In the local bundle, open Seamcut AI.command with Python 3. Sign in to Claude Code for shorts, or Claude Code or Codex for Studio. Korean transcription is optional on Apple silicon.','로컬 패키지에서 Seamcut AI.command를 실행하세요. Python 3이 필요합니다. 쇼츠는 Claude Code, Studio는 Claude Code 또는 Codex에 로그인하세요. Apple Silicon에서 한국어 자동 자막을 추가할 수 있어요.')}</p>
<p>${t('AI requests send selected text to the provider and may incur usage charges.','AI 요청 시 선택한 대본이나 아이디어가 해당 서비스로 전송되며 사용량이 차감될 수 있습니다.')}</p>
<a href="${privacy}">${policy} →</a> · <a href="${guide}/releases">${t('Releases','공개 버전')} ↗</a></section>`)
    page('community',policy,`<section class="privacy"><b>SEAMCUT &nbsp; / &nbsp; PRIVACY</b><h1>${policy}</h1>
<h2>${t('What stays here','기기에 남는 내용')}</h2>
<p>${t('Basic editing processes your media in the browser. Autosaves, file references and presets may stay in browser storage. Back up project JSON and originals before clearing site data. JSON may include file names, fingerprints and captions.','기본 편집은 브라우저 안에서 처리합니다. 자동 저장본, 원본 연결 정보와 설정이 남을 수 있어요. 사이트 데이터 삭제 전에 프로젝트 JSON과 원본을 백업하세요. JSON에는 파일명, 식별값, 자막이 포함될 수 있어요.')}</p>
<h2>${t('What leaves the device','기기 밖으로 전송되는 내용')}</h2>
<p>${t('The web host may log requests including IP addresses. Optional local helpers process audio and face samples on this computer. Model downloads contact package and model hosts. Claude and Codex receive prompts, transcripts or scene details you submit. Their usage and privacy terms apply.','웹 호스트가 IP 주소 등 접속 기록을 남길 수 있어요. 로컬 도우미는 음성과 얼굴 표본을 이 컴퓨터에서 처리합니다. 설치 시 패키지와 모델 제공처에 접속합니다. Claude·Codex로 보낸 요청, 대본, 장면에는 각 서비스의 약관과 사용량 기준이 적용됩니다.')}</p>
<h2>${t('Local counts','내 브라우저 통계')}</h2>
<p>${t('Off by default. No identifiers or automatic reporting. Turning this off deletes counts. Counts belong to this browser and origin.','기본값은 꺼짐입니다. 식별자나 자동 전송이 없고 끄면 기록이 삭제됩니다. 같은 브라우저와 사이트 주소에서만 집계됩니다.')}</p>
<label><input type="checkbox" id="opt"> ${t('Count editor opens and completed MP4 renders','편집기 열기와 일반 MP4 생성 완료 횟수 기록')}</label>
<p id="totals" role="status"></p><button id="reset">${t('Reset','초기화')}</button>
<h2>${t('Share feedback','피드백 보내기')}</h2>
<label>${t('Describe the steps and what happened. Leave out personal details.','작업 순서와 결과를 적어 주세요. 개인정보는 빼 주세요.')}<textarea id="note" maxlength="1800"></textarea></label>
<label><input type="checkbox" id="include"> ${t('Include counts only','위 통계도 포함')}</label>
<pre id="preview"></pre><button id="copy">${t('Copy preview','미리보기 복사')}</button> <span id="msg" role="status"></span>
<p>${t('Paste and submit on GitHub. Issues are public and show your account.','GitHub에 붙여넣고 직접 등록하세요. 계정과 내용이 공개됩니다.')}</p>
<a href="${guide}/issues/new" target="_blank" rel="noopener noreferrer">GitHub Issues ↗</a></section>
<script type="module" src="${root}feedback.js"></script>`)
  }
}
