<h1 align="center"><img src="web/icon.svg" width="36" alt=""> Seamcut 편집기</h1>
<p align="center">브라우저에서 영상을 자르고 이어 붙이며 자막을 넣으세요. 업로드할 필요가 없습니다.</p>
<p align="center">
  <img alt="release v0.1.0-beta.4" src="https://img.shields.io/badge/release-v0.1.0--beta.4-087f70?style=flat-square">
  <img alt="license MIT" src="https://img.shields.io/badge/license-MIT-526378?style=flat-square">
  <img alt="language TypeScript" src="https://img.shields.io/badge/language-TypeScript-3568a5?style=flat-square">
  <img alt="target Browser" src="https://img.shields.io/badge/target-Browser-7857a2?style=flat-square">
</p>
<p align="center">
  <a href="docs/studio.png"><img src="docs/studio.png" width="960" alt="폭포 영상에 자막을 넣은 Seamcut 작업실과 세 조각으로 나뉜 타임라인"></a>
</p>
<p align="center">
  <strong><a href="https://rasilica.github.io/seamcut-editor/ko/">편집기 열기</a></strong> ·
  <a href="https://github.com/Rasilica/seamcut-editor/releases/download/v0.1.0-beta.4/Seamcut-Editor-0.1.0-beta.4.zip">ZIP 다운로드</a> ·
  <a href="README.md">English</a>
</p>

[30초 무음 시연](docs/demo.mp4) · [Mac 실행 안내](tools/setup.md) · [제품 소개](https://rasilica.github.io/seamcut-editor/about/ko/) · [피드백 보내기](https://rasilica.github.io/seamcut-editor/community/ko/#feedback)

## 지금 써 볼 수 있는 버전

Claude나 Codex로 장면을 만들려면 ZIP에 포함된 로컬 도우미를 실행하세요.

## 첫 편집

1. [한국어 편집기](https://rasilica.github.io/seamcut-editor/ko/)에서 예제 영상이나 내 영상을 여세요. 미리보기는 음소거로 시작합니다.
2. **G**로 원하는 시각에 이동하고 **← / →**로 한 프레임씩 조정하세요. 첫 프레임에서 **I**, 마지막 프레임에서 **O**를 누르고 **이 구간만 남기기**를 선택하세요.
3. **프로젝트 저장**으로 편집 내용을 JSON에 보관하세요. **영상 내보내기**에서는 원본과 다른 파일을 선택하세요. 완성 영상에는 소리가 포함될 수 있습니다.
4. 편집을 이어가려면 **프로젝트 열기**에서 JSON을 선택하고 **원본 선택 후 열기**를 누르세요. JSON에는 영상이 들어 있지 않으므로 원본도 함께 보관하세요.

**원본 포함 저장**을 누르면 편집 내용과 영상·배경음·이미지를 한 파일에 담습니다. **프로젝트 열기**에서 .seamcut 파일을 선택하면 원본을 다시 지정할 필요가 없습니다. 잘라낸 부분과 음소거한 소리까지 원본 전체가 포함되므로 공유할 때 주의하세요. 편집기 안에서 같은 원본을 여러 번 참조하면 한 번만 담습니다. 이 경우 이전 버전에서는 열리지 않습니다. 같은 파일을 따로 불러오면 각각 저장됩니다. 다른 기기에서 열어 보기 전까지 원본을 보관하세요.

<details>
<summary>영상 분할과 자막 편집 과정 보기 (GIF)</summary>

![6초와 12초에서 영상을 나누고 두 번째 조각에 자막을 넣은 뒤 집중 모드로 전환합니다.](docs/demo.gif)

[집중 모드 사진 크게 보기](docs/wide.png)

</details>

## 베타 4 · 대본 편집, 믹싱, 컷 내보내기

- 자막을 선택하고 **이 줄의 영상과 원음 제외**를 누르면 현재 등장한 구간만 빠집니다. 같은 시각의 다른 자막도 함께 사라집니다. 실행 취소로 복원할 수 있습니다.
- AI 편집의 **대본에서 영상 구간 빼기**는 짧은 추임새와 10초 이내 반복된 문장을 로컬 규칙으로 표시합니다. 제외할 줄만 체크하고 검토 후 적용하세요.
- **보정 전 미리보기**로 원본 색을 비교하세요. 내보내기에는 보정값이 적용됩니다. 믹서를 열면 트랙별 예상 최대 피크가 표시됩니다. 최대값을 누르면 초기화됩니다. 음량 키프레임은 목록에서 고른 뒤 시간과 음량을 입력하고 **선택한 점 이동**을 누르세요.
- **다른 편집기로 컷 내보내기**에서 Premiere Pro XML 또는 Final Cut Pro XML을 받아 원본을 다시 연결하세요. 실험 기능으로, 본편의 컷 순서와 원음 참조만 담습니다. 자막, 전환, 레이어, 음량 편집은 제외됩니다. 같은 해상도, 원래 속도, 고유 파일명, 고정 24·25·30·50·60fps 소스에 사용하세요. 첫 프레임 기준이라 가변 프레임률 영상은 시각이 어긋날 수 있습니다.

## 베타 3에서 달라진 점

- **분할** — Ctrl+K, ⌘K, ⌘B로 재생 헤드 위치에서 자릅니다.
- **AI Studio** — 장면 수나 형식이 맞지 않거나 대사가 중복되면 같은 서비스에 한 번 더 요청합니다. 구독 사용량이 추가로 소모될 수 있습니다.
- **타임라인** — 본편 클립의 양끝을 재생 헤드나 다른 트랙의 경계 가까이 끌면 자동으로 맞춰집니다. Alt를 누른 채 드래그하면 원하는 위치에 놓을 수 있습니다.
- **편집 복구** — 최신 자동 저장본이 손상되면 이전 저장본을 확인합니다. 복구하려면 원본 파일이 필요합니다.
- **AI 편집** — 대본에서 지울 문장을 고르면 해당 구간의 영상과 소리도 함께 빠집니다. 적용하기 전에 미리보기로 확인하세요.

Ego Browser에서 테스트용 MP4 100개의 첫 0.25초를 잘랐습니다. 98개는 첫 프레임이 열리고 재생 길이가 0보다 길었습니다. 인터레이스 영상과 10비트 영상은 각각 1개씩 실패했습니다.

### 음성 트랙과 VP9 영상

**두 음성 트랙 편집** — 조각별 배속·역재생·정지 화면·음성 믹스에서 ‘두 원음 독립 트랙으로 분리’를 선택하세요. 전환 효과가 없는 원본 조각을 1배속으로 설정하세요. 모노와 스테레오를 모두 지원하며 44.1/48 kHz를 섞어 써도 됩니다. 편집기가 선택한 조각을 다시 인코딩한 뒤 각 음성을 별도 트랙에 놓습니다.

본편을 옮기거나 나누고 양끝을 다듬으면 새로 분리한 음성도 함께 바뀝니다. 조각을 빼거나 리플 삭제할 때도 마찬가지입니다. 음성만 옮기거나 배속을 바꾸려면 먼저 트랙 도구에서 ‘본편 연결 해제’를 누르세요. 기존 프로젝트의 독립 음성은 그대로 유지합니다.

트랙을 분리하면 프로젝트 전체에 마스터 리미터가 켜집니다. 각 트랙에서 음량·EQ·솔로·음소거·잠금과 키프레임을 조절하세요. 키프레임이 없는 트랙에만 양끝 페이드를 넣을 수 있습니다. 복원할 때 원본을 다시 연결하세요. ‘두 음성 트랙 믹스’는 한 트랙으로 합치므로 음량 합계 100%를 넘기면 소리가 깨질 수 있습니다.

**VP9 가져오기** — WebM·MKV·MP4 파일에 VP9 영상이 들어 있으면 먼저 변환할지 묻습니다. 동의하면 브라우저에서 편집용 H.264 MP4를 만듭니다. 4K UHD(3840×2160) 이하 SDR 영상 한 트랙과 음성 최대 두 트랙을 지원합니다. 음성 트랙이 두 개라면 각각 AAC로 저장합니다. 파형·배경음·음향 효과는 첫 트랙 기준이며 음성 트랙이 두 개면 단일 트랙용 원음 분리와 자동 더킹을 사용할 수 없습니다.

60초 또는 1080p를 넘으면 브라우저 임시 저장소가 필요합니다. 변환을 취소하려면 중지 버튼이나 Esc를 누르세요. 변환으로 화질이 달라질 수 있습니다. 프로젝트를 다시 열 때 원본이 필요합니다. 브라우저가 영상이나 음성 트랙을 하나라도 변환하지 못하면 가져오기를 중단합니다.

편집기에서 **Seamcut**을 누르면 소개 페이지가 열립니다. 한국어와 영어로 볼 수 있고 여기서 개인정보 설정도 확인할 수 있습니다. 통계는 기본으로 꺼져 있고 브라우저에만 저장됩니다. 피드백은 직접 복사해 GitHub에 게시할 때만 공개됩니다.

### 작업공간과 미리보기 프록시

데스크톱에서 **작업공간·단축키**(?)를 열고 기능 이름이나 단축키로 검색하세요. 속성 패널의 위치와 너비를 바꿀 수 있습니다. 분할 키는 S, B, C 중에서 고르세요. 이 브라우저는 집중 편집 설정과 도구 서랍을 접어 둔 상태도 기억합니다. Enter 분할과 Ctrl/⌘+S 프로젝트 저장은 그대로입니다.

미리보기가 끊긴다면 미디어 도구에서 **미리보기 프록시**를 눌러 보세요. 브라우저 임시 저장소에 현재 영상 한 편의 축소본을 만듭니다. 긴 쪽은 최대 640px입니다. 만드는 도중에 다시 누르면 취소되고 완성한 뒤에 누르면 원본으로 돌아갑니다. 편집 지점과 내보내기는 원본을 사용합니다. 프록시는 프로젝트에 저장되지 않습니다. 8비트 SDR, 브라우저 디코더·인코더 및 임시 공간이 필요합니다. 자동 저장 실패 시 재시도하거나 프로젝트 파일로 따로 저장하세요.

## 베타 2에서 달라진 점

확대할 때 화면 근처의 썸네일만 그리고 긴 자막 목록에서 수정한 줄만 갱신합니다. 분할과 삭제 직후 내보내도 마지막 편집을 반영합니다. 자동 저장에 실패하면 작업을 바꾸기 전에 알려줍니다.

[AI 편집 안내](tools/README.ko.md)에서 쇼츠 후보와 자막 교정 방법을 확인하세요. 기본 편집은 브라우저에서 처리합니다. 로컬 도우미는 별도로 실행하며 Claude나 Codex에 전달한 대본은 해당 서비스로 전송됩니다.

## ZIP으로 실행하기

Python 3이 설치된 컴퓨터에서 ZIP을 받은 폴더로 이동하세요.

이미 압축을 풀었다면 압축 해제 명령을 건너뛰고 해당 `Seamcut` 폴더에서 서버를 실행하세요.

```sh
python3 -m zipfile -e Seamcut-Editor-0.1.0-beta.4.zip beta4
cd beta4/Seamcut
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

[한국어 편집기](http://127.0.0.1:8080/ko/)

## 주요 기능

| 작업 | 할 수 있는 일 |
| --- | --- |
| 자르기 | 조각 분할, 순서 변경, 이어 붙이기 |
| 소리 | 무음 구간 삭제, 말할 때 배경음 자동 낮춤 |
| 글자 | 자막 스타일과 등장 효과 설정, 남긴 구간의 자막·글자 찾기 및 일괄 변경 |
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
| ↑ / ↓ | 이전 / 다음 본편 조각 시작점으로 이동 |
| Q / W | 재생 헤드 앞 / 뒤를 현재 조각에서 잘라 빈틈 닫기 |
| M | 현재 편집 시각에 마커 추가·제거 (시각 고정, 프로젝트에 저장, 실행 취소 가능) |
| [ / ] | 이전 / 다음 마커로 이동 |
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

저장소 루트에서 빌드하세요. 앞에서 압축을 푼 배포 후보의 `packages` 폴더 경로를 첫 줄에 넣으세요.

```sh
PACKAGES="/path/to/beta4/Seamcut/packages"
npm install --no-save "$PACKAGES"/*.tgz
npm run build
npm test
python3 -m unittest discover -s tools
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

[로컬 편집기 열기](http://127.0.0.1:8080/ko/)

</details>

## 알려진 제한

프로젝트 JSON에는 원본 미디어가 포함되지 않습니다. 원본과 JSON을 함께 보관하세요. 파일을 다시 연결할 때는 최대 12 KiB만 비교합니다. 나머지 부분까지 같은지는 확인하지 않습니다. 자동 저장은 브라우저와 사이트별로 분리됩니다. 로컬과 웹 사이를 옮기거나 사이트 데이터를 지우기 전에 JSON을 저장하세요.

## 라이선스

[MIT](LICENSE) · [Third-party notices](https://rasilica.github.io/seamcut-editor/THIRD-PARTY.txt)

작업실 사진과 GIF에 사용한 폭포 영상 · [Pexels](https://www.pexels.com/)

데모 영상 · [Tears of Steel](https://mango.blender.org/) © Blender Foundation · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

선택적 AAC 인코더 · [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8/packages/aac-encoder) · [FFmpeg (LGPL 2.1+)](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
