#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
for d in "$HOME"/.nvm/versions/node/*/bin(NOn); do export PATH="$PATH:$d"; done
if ! command -v python3 >/dev/null; then
  echo "Python 3 required · Python 3 설치 필요 https://python.org/downloads/"
  exit 1
fi
exec python3 tools/setup_ai.py "$@"
