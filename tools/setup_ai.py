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


def speech():
    python = HOME / 'voice/bin/python'
    cache = Path.home() / '.cache/huggingface/hub' / ('models--' + MODEL.replace('/', '--'))
    model = next((p.parent for p in (cache/'snapshots').glob('*/weights.npz')
                  if p.is_file() and p.with_name('config.json').is_file()), None)
    ready = HOME / 'voice/installed'
    if not (python.is_file() and ready.exists() and model):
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
