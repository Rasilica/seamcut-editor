# Seamcut AI · macOS

## 한국어

압축을 푼 폴더에서 `python3 tools/setup_ai.py --check`를 실행하면 설치나 로그인 요청 없이 편집기, CLI, 자막 모델 파일을 점검합니다. 계정 인증이나 모델 실행 여부는 확인하지 않습니다.

1. Python 3이 설치된 Mac에서 실행용 ZIP 전체를 풉니다. Claude Code나 Codex를 쓸 경우 먼저 해당 CLI에 로그인하세요. 도구가 없어도 기본 편집이 가능합니다.
2. `Seamcut AI.command`를 더블 클릭하세요. Apple Silicon에서는 한국어 자막과 얼굴 추적 설치를 물어봅니다. Y를 누르면 PyPI 패키지를 전용 가상 환경에 설치하고 Hugging Face에서 Whisper 모델을 받습니다. Enter로 생략할 수 있습니다.
3. [편집기](http://127.0.0.1:8766/ko/)에서 예제를 열고, [개인정보와 피드백](http://127.0.0.1:8766/community/ko/)에서 통계를 선택하세요. 사용 후 터미널에서 Ctrl+C로 종료합니다.

서명되지 않은 스크립트입니다. macOS가 실행을 차단하면 보안 기능을 끄지 마세요. 출처와 파일을 검토한 후에만 실행하세요. 기존 8765 포트와 저장 공간이 다릅니다. JSON과 원본을 함께 보관하세요. [AI 요청](README.ko.md)은 선택한 서비스에 텍스트를 보내며 사용량이 차감될 수 있습니다.

## English

Run `python3 tools/setup_ai.py --check` from the extracted folder for an offline site, CLI and speech file check. It does not install packages, verify login or run the model.

Extract the entire runnable ZIP on a Mac with Python 3. Sign into Claude Code or Codex first if needed. Double-click `Seamcut AI.command`. On Apple silicon, Y installs optional packages from PyPI in a private environment and downloads Korean speech recognition weights from Hugging Face. Press Enter to skip. Open the [editor](http://127.0.0.1:8766/) or [privacy controls](http://127.0.0.1:8766/community/). Stop with Ctrl+C.

The launcher is unsigned. Keep macOS protections on and review the source before running. Port 8766 has separate browser storage from port 8765. Keep the project JSON and original media. [AI requests](README.md) send text to the provider and can incur charges.

Environment · `~/Library/Application Support/Seamcut/voice`
Model · `mlx-community/whisper-large-v3-turbo-q4` in the Hugging Face cache.
