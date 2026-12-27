# Seamcut 편집기

[English](README.md) · [베타 데모](https://rasilica.github.io/seamcut-editor/ko/) · [다운로드](https://github.com/Rasilica/seamcut-editor/releases/tag/v0.1.0-beta.1)

자르기 엔진, 타임라인, 합성 엔진의 공개 API를 사용하는 로컬 편집기입니다. Node.js 22.18 이상에서 이 소스 폴더에서 아래 명령을 실행하세요.

```sh
npm install --no-save https://github.com/Rasilica/seamcut/releases/download/v0.1.0-beta.1/seamcut-0.1.0.tgz https://github.com/Rasilica/seamcut-timeline/releases/download/v0.1.0-beta.1/seamcut-timeline-0.1.0.tgz https://github.com/Rasilica/seamcut-compose/releases/download/v0.1.0-beta.1/seamcut-compose-0.1.0.tgz
npm run build
npm run page
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

http://127.0.0.1:8080/ko/ 에서 영상을 엽니다. 미리보기는 음소거로 시작하고, 완성 영상에는 편집한 소리가 포함됩니다. 프로젝트 JSON에는 파일 이름과 편집 설정만 있으므로 원본도 함께 보관하세요. 자동 저장본은 현재 브라우저와 사이트 주소에 연결됩니다. 브라우저 데이터를 지우기 전 프로젝트를 파일로 내보내세요.

단축키 도움말에서 탐색과 실행 취소, 저장 키를 확인할 수 있습니다. 로컬 resubsync 빌드가 있으면 자막 동기화도 포함합니다. 의존성 고지는 `site/THIRD-PARTY.txt`에 있습니다. MIT. 예제 영상은 Blender Foundation의 Tears of Steel이며 CC BY 3.0을 따릅니다.

선택적 AAC 인코더 · [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8/packages/aac-encoder) · [FFmpeg (LGPL 2.1+)](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
