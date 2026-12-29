"""Start the packaged site without changing system packages or account settings."""
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path
import webbrowser

HOME = Path.home() / 'Library/Application Support/Seamcut'
MODEL = 'mlx-community/whisper-large-v3-turbo-q4'


def options(providers):
    return dict(studio=providers, claude_proof='claude' in providers, claude_shorts='claude' in providers)


def speech_files():
    python = HOME / 'voice/bin/python'
    cache = Path.home() / '.cache/huggingface/hub' / ('models--' + MODEL.replace('/', '--'))
    model = next((p.parent for p in (cache/'snapshots').glob('*/weights.npz')
                  if p.is_file() and p.with_name('config.json').is_file()), None)
    ready = HOME / 'voice/installed'
    return python, ready, model if python.is_file() and ready.exists() else None


def speech():
    python, ready, model = speech_files()
    if not model:
        print('Optional Korean captions + face tracking · 한국어 자동 자막과 얼굴 추적')
        print('Install Python packages from PyPI and download Whisper from Hugging Face?')
        if input('패키지와 모델을 설치할까요? [y/N] ').strip().lower() != 'y':
            return []
        if not python.exists():
            subprocess.run([sys.executable, '-m', 'venv', str(HOME/'voice')], check=True)
        subprocess.run([python, '-m', 'pip', 'install', 'mlx-whisper', 'opencv-python-headless>=4.8,<5'], check=True)
        code = "from huggingface_hub import snapshot_download; print(snapshot_download(" + repr(MODEL) + ",allow_patterns=['config.json','weights.npz']))"
        model = Path(subprocess.check_output([python, '-c', code], text=True).strip())
        subprocess.run([python, '-c', 'import mlx_whisper,cv2'], check=True)
        ready.touch()
    os.environ['HF_HUB_OFFLINE'] = '1'
    return [str(python), '--whisper', str(model)]


def main():
    providers = [p for p in ('claude', 'codex') if shutil.which(p)]
    print('CLI ·', ', '.join(providers) or 'none')
    if '--check' in sys.argv:
        print('Site OK · 편집기 파일 있음' if Path('site/ko/index.html').is_file()
              else 'Missing site · 실행용 ZIP 전체를 풀고 해당 폴더에서 실행하세요.')
        print('Login not checked · 로그인 상태는 확인하지 않았습니다.' if providers
              else 'Optional CLI · AI 편집을 쓰려면 Claude Code 또는 Codex CLI 설치 후 로그인하세요.')
        if platform.system() != 'Darwin' or platform.machine() != 'arm64':
            print('Whisper · 자동 설치는 Apple Silicon Mac에서만 지원합니다.')
        elif speech_files()[2]:
            print('Whisper files found · 자막 파일 있음. 실행 여부는 확인하지 않았습니다.')
        else:
            print('Whisper optional · 한국어 자막 설치는 Seamcut AI.command 실행 후 Y를 누르세요.')
        return
    if not Path('site/ko/index.html').is_file():
        sys.exit('Missing site · 실행용 ZIP의 압축을 모두 풀어 주세요.')
    import serve_ai
    voice = []
    if platform.system() == 'Darwin' and platform.machine() == 'arm64' and '--basic' not in sys.argv:
        try:
            voice = speech()
        except (OSError, subprocess.CalledProcessError) as error:
            print('Speech setup failed · 자막 설치 실패', error)
    if voice:
        os.execv(voice[0], [voice[0], __file__, '--basic', *voice[1:], *sys.argv[1:]])
    args = sys.argv[1:]
    model = Path(args[args.index('--whisper')+1]) if '--whisper' in args else None
    if not providers:
        print('No CLI detected · Claude Code 또는 Codex CLI 설치 및 로그인 후 다시 실행하세요.')
    port = 8766
    try:
        http = serve_ai.server(None, port=port, whisper=model, language='ko' if model else None,
                               faces=bool(model), **options(providers))
    except OSError as error:
        sys.exit(f'127.0.0.1:{port} unavailable · 이미 실행 중인지 확인하세요. {error}')
    url = f'http://127.0.0.1:{port}/ko/'
    print(url, '· Ctrl+C to stop', flush=True)
    with http:
        if '--no-open' not in args:
            webbrowser.open(url)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
