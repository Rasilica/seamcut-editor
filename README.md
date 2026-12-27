# Seamcut editor

[한국어](README.ko.md) · [Beta demo](https://rasilica.github.io/seamcut-editor/) · [Downloads](https://github.com/Rasilica/seamcut-editor/releases/tag/v0.1.0-beta.1)

This local editor uses the public engine, timeline and composition packages. Use Node.js 22.18 or newer. From this source folder run

```sh
npm install --no-save https://github.com/Rasilica/seamcut/releases/download/v0.1.0-beta.1/seamcut-0.1.0.tgz https://github.com/Rasilica/seamcut-timeline/releases/download/v0.1.0-beta.1/seamcut-timeline-0.1.0.tgz https://github.com/Rasilica/seamcut-compose/releases/download/v0.1.0-beta.1/seamcut-compose-0.1.0.tgz
npm run build
npm run page
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:8080/ and select your videos. The preview starts muted. Save writes the edited file with its sound. Project JSON contains the recipe and file names, so retain the original media for relinking. Autosaves belong to the current browser and site address. Export the project before clearing site data.

Use the keyboard help button for navigation, undo and save. The optional subtitle sync worker is included when a local resubsync build is available. See `site/THIRD-PARTY.txt` for notices. MIT. The sample clip is from Tears of Steel by Blender Foundation, CC BY 3.0.

Optional AAC encoder · [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8/packages/aac-encoder) · [FFmpeg (LGPL 2.1+)](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
