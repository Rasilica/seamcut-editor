import {copyFileSync, mkdirSync, writeFileSync} from 'node:fs'

export function launchPages(folder) {
  for (const name of ['workspace.webp','tour.mp4','demo.mp4','comparison.mp4','poster.jpg']) copyFileSync('docs/'+name,folder+'/'+name)
  for (const name of ['launch.css','feedback.js']) copyFileSync('web/'+name,folder+'/'+name)
  for (const ko of [false,true]) {
    const t=(en,kr)=>ko?kr:en
    const lang=t('en','ko'), path=t('','ko/'), root=t('../','../../')
    const editor=root+path, privacy=root+'community/'+path
    const open=t('Open editor','편집기 열기'), policy=t('Privacy & feedback','개인정보와 피드백')
    const home=root+'about/'+path
    const guide='https://github.com/Rasilica/seamcut-editor'
    const zip=guide+'/releases/download/v0.1.0-beta.4/Seamcut-Editor-0.1.0-beta.4.zip'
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
<body class="${section}"><header><a class="brand" href="${home}"><img src="${root}icon.svg" width="38" height="38" alt="">Seamcut</a>
${section==='about'?'<a class="nav" href="#walk">'+t('How it works','사용법')+'</a><a class="nav" href="#ai">'+t('AI setup','AI 설정')+'</a>':''}
<a href="${t('ko/','../')}" lang="${t('ko','en')}">${t('한국어','English')}</a>
<a href="${guide}">GitHub ↗</a></header>
<main>${body}</main>
<footer><a href="${privacy}#feedback">${t('Send feedback','피드백 보내기')}</a><a href="${editor}">${open}</a><a href="${privacy}">${policy}</a><a href="${root}THIRD-PARTY.txt">MIT + ${t('notices','고지')}</a>
<small>Demo · <a href="https://mango.blender.org/">Tears of Steel</a> © Blender Foundation · <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a> · ${t('excerpt, edited','일부 편집')} · <a href="https://www.pexels.com/">Pexels</a></small></footer></html>`)
    }
    page('about',t('Local video editor','로컬 영상 편집기'),`
<section class="hero">
<div><b>${t('Browser video editor','브라우저 영상 편집기')}</b>
<h1>${t('Cut video.<br>Skip the upload.','영상 편집,<br>업로드 없이.')}</h1>
<p>${t('Trim a clip, add captions and save an MP4. Your footage stays on your device.','내 기기에서 바로 자르고 자막을 넣으세요. 완성한 영상은 새 MP4로 저장됩니다.')}</p>
<div class="actions"><a class="cta" href="${editor}">${open} ↗</a><a href="#tour">▷ &nbsp;${t('Watch 18s demo','18초 시연 보기')}</a></div></div>
<img class="screen" src="${root}workspace.webp" width="1440" height="1060" fetchpriority="high" alt="${t('Seamcut in Korean with three clips and a caption over a waterfall','폭포 영상에 자막을 넣고 세 구간으로 나눈 편집 화면')}">
</section>
<section id="walk">
<h2>${t('Your first cut','첫 영상 자르기')}</h2>
<div class="walk">
<figure id="tour"><video controls muted playsinline preload="none" poster="${root}workspace.webp" src="${root}tour.mp4" aria-label="${t('Split and caption a clip (Korean)','영상 분할과 자막 넣기')}"></video>
<figcaption>${t('Split and caption · Korean','영상 분할과 자막 넣기')} · 00:18</figcaption></figure>
<div class="steps">
<article><b>01 &nbsp; / &nbsp; G</b><h2>${t('Find the frame','프레임 찾기')}</h2>${t('Jump to a time with G. Use the arrow keys to move one frame at a time.','G로 원하는 시각에 이동하고 방향키로 한 프레임씩 맞추세요.')}</article>
<article><b>02 &nbsp; / &nbsp; I + O</b><h2>${t('Keep a range','구간 남기기')}</h2>${t('Mark the first and last frames with I and O, then choose Keep only range.','첫 프레임에서 I, 마지막에서 O를 누르고 ‘이 구간만 남기기’를 선택하세요.')}</article>
<article><b>03 &nbsp; / &nbsp; MP4</b><h2>${t('Save a copy','새 파일로 저장')}</h2>${t('Export video to a new file. Compatible cuts reuse frames. Save project JSON separately to edit again.','새 이름으로 내보내세요. 가능한 경우 원본 프레임을 재사용합니다. 다시 편집하려면 프로젝트 JSON도 저장하세요.')}</article></div></div>

<details id="beta4" open><summary>${t('Beta 4 · Edit by caption','베타 4 · 자막으로 영상 편집하기')}</summary>
<p>${t('Find a caption, then choose “Exclude video and audio for this line”. Undo brings the interval back. Press ? to find a shortcut.','자막을 찾아 ‘이 줄의 영상과 원음 제외’를 누르세요. 실행 취소로 구간을 되살릴 수 있습니다. 단축키는 ?를 눌러 검색하세요.')}</p>
<p>${t('Save with originals creates a .seamcut project that includes removed footage and muted audio. Share the exported MP4 if you only want others to see the final cut.','‘원본 포함 저장’으로 만든 .seamcut 파일에는 잘라낸 구간과 음소거한 소리도 들어 있습니다. 완성본만 공유하려면 내보낸 MP4를 보내세요.')}</p>
<p>${t('Experimental XML export transfers main cuts and source audio references only. In Premiere Pro or Final Cut Pro, relink the original files.','실험 기능인 XML 내보내기는 본편 컷과 원음 참조만 담습니다. Premiere Pro나 Final Cut Pro에서 원본을 다시 연결하세요.')}</p></details>
<details><summary>${t('Watch a range export','구간을 선택하고 내보내는 과정 보기')} · 00:30</summary>
<video controls muted playsinline preload="none" poster="${root}poster.jpg" src="${root}demo.mp4" aria-label="${t('Export a range','구간 내보내기')}"></video></details>
<details><summary>${t('Compare the original and the cut','원본과 편집본 비교하기')}</summary>
<figure class="comparison"><figcaption id="compare-label">${t('Left · Original / Right · Seamcut export. At 3s the edit jumps to 14.375s. Silent side-by-side comparison.','왼쪽 원본 / 오른쪽 편집본 · 3초에 오른쪽만 원본 14.375초로 건너뜁니다. 무음 비교 영상입니다.')}</figcaption>
<video controls muted playsinline preload="none" aria-labelledby="compare-label" src="${root}comparison.mp4"></video></figure>
</details></section>
<section id="ai"><h2>${t('Before you start','시작하기 전에')}</h2>
<div>
<details name="faq" open><summary>${t('How do I connect Claude or Codex?','Claude나 Codex는 어떻게 연결하나요?')}</summary>
<p>${t('In the local bundle, open Seamcut AI.command with Python 3. Sign in to Claude Code for shorts, or Claude Code or Codex for Studio. Korean transcription is optional on Apple silicon.','로컬 패키지에서 Seamcut AI.command를 실행하세요. Python 3이 필요합니다. 쇼츠는 Claude Code, Studio는 Claude Code 또는 Codex에 로그인하세요. Apple Silicon에서 한국어 자동 자막을 추가할 수 있어요.')}</p>
<p>${t('AI requests send selected text to the provider and may incur usage charges.','AI 요청 시 선택한 대본이나 아이디어가 해당 서비스로 전송되며 사용량이 차감될 수 있습니다.')}</p>
<a href="${zip}">${t('Download beta 4 ZIP','베타 4 ZIP 다운로드')}</a> · <a href="${guide}/blob/main/tools/setup.md">${t('Mac setup','Mac 설치 안내')} ↗</a></details>
<details name="faq"><summary>${t('Where are my edits stored?','편집 내용은 어디에 저장되나요?')}</summary>
<p>${t('Autosaves live in this browser. Keep your original files and save the project JSON before clearing site data.','자동 저장본은 이 브라우저에 남습니다. 사이트 데이터를 지우기 전에 프로젝트를 JSON으로 저장하고 원본 파일도 따로 보관하세요.')}</p></details>
<details name="faq"><summary>${t('Do I need to install anything?','설치가 필요한가요?')}</summary>
<p>${t('For basic editing, open the editor and try the sample video. Only optional AI tools need the local helper.','기본 편집은 설치 없이 예제 영상으로 바로 시작할 수 있어요. AI 기능을 쓰려면 로컬 도우미가 필요합니다.')}</p>
<a href="${editor}">${open} →</a></details>
</div></section>`)
    page('community',policy,`<section class="privacy"><b>SEAMCUT &nbsp; / &nbsp; PRIVACY</b><h1>${policy}</h1>
<h2>${t('What stays here','기기에 남는 내용')}</h2>
<p>${t('Basic editing processes your media in the browser. Autosaves, file references and presets may stay in browser storage. Back up project JSON and originals before clearing site data. JSON may include file names, fingerprints and captions.','기본 편집은 브라우저 안에서 처리합니다. 자동 저장본, 원본 연결 정보와 설정이 남을 수 있어요. 사이트 데이터 삭제 전에 프로젝트 JSON과 원본을 백업하세요. JSON에는 파일명, 식별값, 자막이 포함될 수 있어요.')}</p>
<h2>${t('What leaves the device','기기 밖으로 전송되는 내용')}</h2>
<p>${t('The web host may log requests including IP addresses. Optional local helpers process audio and face samples on this computer. Model downloads contact package and model hosts. Claude and Codex receive prompts, transcripts or scene details you submit. Their usage and privacy terms apply.','웹 호스트가 IP 주소 등 접속 기록을 남길 수 있어요. 로컬 도우미는 음성과 얼굴 표본을 이 컴퓨터에서 처리합니다. 설치 시 패키지와 모델 제공처에 접속합니다. Claude·Codex로 보낸 요청, 대본, 장면에는 각 서비스의 약관과 사용량 기준이 적용됩니다.')}</p>
<h2>${t('Local counts','내 브라우저 통계')}</h2>
<p>${t('Off by default. No identifiers or automatic reporting. Turning this off deletes counts. Counts belong to this browser and origin.','기본값은 꺼짐입니다. 식별자나 자동 전송이 없고 끄면 기록이 삭제됩니다. 같은 브라우저와 사이트 주소에서만 집계됩니다.')}</p>
<label><input type="checkbox" id="opt"> ${t('Count editor opens and completed MP4 renders','편집기 열기와 일반 MP4 생성 완료 횟수 기록')}</label>
<p id="totals" role="status"></p><button id="reset">${t('Reset','초기화')}</button>
<h2 id="feedback">${t('Share feedback','피드백 보내기')}</h2>
<label>${t('Describe the steps and what happened. Leave out personal details.','작업 순서와 결과를 적어 주세요. 개인정보는 빼 주세요.')}<textarea id="note" maxlength="1800"></textarea></label>
<label><input type="checkbox" id="include"> ${t('Include counts only','위 통계도 포함')}</label>
<pre id="preview"></pre><button id="copy">${t('Copy preview','미리보기 복사')}</button> <span id="msg" role="status"></span>
<p>${t('Paste and submit on GitHub. Issues are public and show your account.','GitHub에 붙여넣고 직접 등록하세요. 계정과 내용이 공개됩니다.')}</p>
<a href="${guide}/issues/new" target="_blank" rel="noopener noreferrer">GitHub Issues ↗</a></section>
<script type="module" src="${root}feedback.js"></script>`)
  }
}
