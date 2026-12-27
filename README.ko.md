<h1 align="center">Seamcut 편집기</h1>
<p align="center">영상을 올리지 않고 브라우저에서 자르고, 잇고, 자막을 넣으세요.</p>
<p align="center">
  <img alt="release v0.1.0-beta.1" src="https://img.shields.io/badge/release-v0.1.0--beta.1-087f70?style=flat-square">
  <img alt="license MIT" src="https://img.shields.io/badge/license-MIT-526378?style=flat-square">
  <img alt="language TypeScript" src="https://img.shields.io/badge/language-TypeScript-3568a5?style=flat-square">
  <img alt="target Browser" src="https://img.shields.io/badge/target-Browser-7857a2?style=flat-square">
</p>
<p align="center">
  <a href="https://rasilica.github.io/seamcut-editor/ko/"><img src="docs/demo.gif" width="540" alt="Seamcut 편집기 · 영상을 올리지 않고 브라우저에서 자르고, 잇고, 자막을 넣으세요."></a>
</p>
<p align="center">
  <strong><a href="https://rasilica.github.io/seamcut-editor/ko/">편집기 열기</a></strong> ·
  <a href="https://github.com/Rasilica/seamcut-editor/releases/download/v0.1.0-beta.1/Seamcut-0.1.0-beta342.zip">ZIP 다운로드</a> ·
  <a href="README.md">English</a>
</p>

녹화본을 다듬으려면 예제로 시작하거나 ZIP을 받은 폴더에서 Python 3으로 실행하세요.

```sh
python3 -m zipfile -e Seamcut-0.1.0-beta342.zip Seamcut
cd Seamcut/site/editor
python3 -m http.server 8080 --bind 127.0.0.1
```

## 첫 편집

1. [로컬 편집기](http://127.0.0.1:8080/ko/)에서 예제 영상이나 내 영상을 여세요. 미리보기는 음소거로 시작합니다.
2. 뺄 구간의 시작과 끝에서 각각 **Enter**를 누르세요.
3. 가운데 조각을 눌러 제외하고 **저장**을 선택하면 소리까지 포함한 영상이 만들어집니다.

## 주요 기능

| 작업 | 할 수 있는 일 |
| --- | --- |
| 자르기 | 조각 분할, 순서 변경, 이어 붙이기 |
| 소리 | 무음 구간 삭제, 말할 때 배경음 자동 낮춤 |
| 글자 | 자막 스타일과 등장 효과 설정 |
| 화면 | 크롭, 회전, 색 보정 |
| 레이어 | 로고 배치, 키프레임으로 움직임 조절 |
| 프로젝트 | JSON 내보내기, 원본 다시 연결 |

<details>
<summary>단축키 보기</summary>

| 키 | 동작 |
| --- | --- |
| Space / K | 재생 또는 일시정지 |
| J / L | 5초 전후로 이동 |
| Enter | 현재 위치에서 분할 |
| Ctrl / ⌘ + Z | 실행 취소 |
| Ctrl / ⌘ + S | 프로젝트 JSON 저장 |
| ? | 전체 단축키 표시 |

</details>

## 브라우저 요구사항

HTTPS 또는 localhost에서 여세요. 키프레임 사이를 자르려면 호환되는 WebCodecs 인코더가 필요합니다. 코덱 지원은 브라우저와 기기에 따라 다릅니다.

## 구조

```mermaid
flowchart LR
  A[seamcut-editor] --> B[seamcut-timeline]
  A --> C[seamcut-compose]
  B --> D[seamcut]
  C --> D
  D --> E[MP4]
```

<details>
<summary>소스에서 빌드하기 · Node.js 22.18+</summary>

```sh
npm install --no-save https://github.com/Rasilica/seamcut/releases/download/v0.1.0-beta.1/seamcut-0.1.0.tgz https://github.com/Rasilica/seamcut-timeline/releases/download/v0.1.0-beta.1/seamcut-timeline-0.1.0.tgz https://github.com/Rasilica/seamcut-compose/releases/download/v0.1.0-beta.1/seamcut-compose-0.1.0.tgz
npm run build
npm run page
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

</details>

## 알려진 제한

프로젝트 JSON에는 편집 설정과 파일 이름만 담깁니다. 다시 연결할 원본을 보관하세요. 자동 저장본은 브라우저와 사이트별로 관리되므로 데이터를 지우기 전에 JSON을 내보내세요. 소스 빌드에서 자막 동기화를 쓰려면 로컬 resubsync 빌드가 필요합니다.

## 라이선스

[MIT](LICENSE) · [Third-party notices](https://rasilica.github.io/seamcut-editor/THIRD-PARTY.txt)

데모 영상 · [Tears of Steel](https://mango.blender.org/) © Blender Foundation · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

선택적 AAC 인코더 · [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8/packages/aac-encoder) · [FFmpeg (LGPL 2.1+)](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
