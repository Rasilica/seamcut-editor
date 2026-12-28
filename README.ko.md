<h1 align="center">Seamcut 편집기</h1>
<p align="center">브라우저에서 영상을 자르고 이어 붙이며 자막을 넣으세요. 업로드할 필요가 없습니다.</p>
<p align="center">
  <img alt="release v0.1.0-beta.2" src="https://img.shields.io/badge/release-v0.1.0--beta.2-087f70?style=flat-square">
  <img alt="license MIT" src="https://img.shields.io/badge/license-MIT-526378?style=flat-square">
  <img alt="language TypeScript" src="https://img.shields.io/badge/language-TypeScript-3568a5?style=flat-square">
  <img alt="target Browser" src="https://img.shields.io/badge/target-Browser-7857a2?style=flat-square">
</p>
<p align="center">
  <a href="https://rasilica.github.io/seamcut-editor/ko/"><img src="docs/demo.gif" width="540" alt="Seamcut 편집기 · 브라우저에서 영상을 자르고 이어 붙이며 자막을 넣으세요. 업로드할 필요가 없습니다."></a>
</p>
<p align="center">
  <strong><a href="https://rasilica.github.io/seamcut-editor/ko/">편집기 열기</a></strong> ·
  <a href="https://github.com/Rasilica/seamcut-editor/releases/download/v0.1.0-beta.2/Seamcut-Editor-0.1.0-beta.2.zip">ZIP 다운로드</a> ·
  <a href="README.md">English</a>
</p>

## 첫 편집

1. [한국어 편집기](https://rasilica.github.io/seamcut-editor/ko/)에서 예제 영상이나 내 영상을 여세요. 미리보기는 음소거로 시작합니다.
2. **G**로 원하는 시각에 이동하고 **← / →**로 한 프레임씩 조정하세요. 첫 프레임에서 **I**, 마지막 프레임에서 **O**를 누르고 **이 구간만 남기기**를 선택하세요.
3. **프로젝트 저장**으로 편집 내용을 JSON에 보관하세요. **영상 내보내기**에서는 원본과 다른 파일을 선택하세요. 완성 영상에는 소리가 포함될 수 있습니다.

## 베타 2에서 달라진 점

확대할 때 화면 근처의 썸네일만 그리고 긴 자막 목록에서 수정한 줄만 갱신합니다. 분할과 삭제 직후 내보내도 마지막 편집을 반영합니다. 자동 저장에 실패하면 작업을 바꾸기 전에 알려줍니다.

[AI 편집 안내](tools/README.ko.md)에서 쇼츠 후보와 자막 교정 방법을 확인하세요. 기본 편집은 브라우저에서 처리합니다. 로컬 도우미는 별도로 실행하며 Claude나 Codex에 전달한 대본은 해당 서비스로 전송됩니다.

## ZIP으로 실행하기

Python 3이 설치된 컴퓨터에서 ZIP을 받은 폴더로 이동하세요.

```sh
python3 -m zipfile -e Seamcut-Editor-0.1.0-beta.2.zip beta2
cd beta2/Seamcut
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

[한국어 편집기](http://127.0.0.1:8080/editor/ko/)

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
| S | 현재 위치에서 분할 |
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

위에서 압축을 푼 `beta2/Seamcut` 폴더에서 시작하세요.

```sh
cd source/seamcut-editor
npm install --no-save ../../packages/*.tgz
npm run build
npm run page
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

</details>

## 알려진 제한

프로젝트 JSON에는 원본 미디어가 포함되지 않습니다. 원본과 JSON을 함께 보관하세요. 파일 재연결에는 최대 12 KiB의 표본을 사용하므로 전체 파일의 일치 여부까지 보장하지 않습니다. 자동 저장은 브라우저와 사이트별로 분리됩니다. 로컬과 웹 사이를 옮기거나 사이트 데이터를 지우기 전에 JSON을 저장하세요.

## 라이선스

[MIT](LICENSE) · [Third-party notices](https://rasilica.github.io/seamcut-editor/THIRD-PARTY.txt)

데모 영상 · [Tears of Steel](https://mango.blender.org/) © Blender Foundation · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

선택적 AAC 인코더 · [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8/packages/aac-encoder) · [FFmpeg (LGPL 2.1+)](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
