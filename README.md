<h1 align="center">Seamcut editor</h1>
<p align="center">Cut, join and caption videos in your browser without uploading them.</p>
<p align="center">
  <img alt="release v0.1.0-beta.1" src="https://img.shields.io/badge/release-v0.1.0--beta.1-087f70?style=flat-square">
  <img alt="license MIT" src="https://img.shields.io/badge/license-MIT-526378?style=flat-square">
  <img alt="language TypeScript" src="https://img.shields.io/badge/language-TypeScript-3568a5?style=flat-square">
  <img alt="target Browser" src="https://img.shields.io/badge/target-Browser-7857a2?style=flat-square">
</p>
<p align="center">
  <a href="https://rasilica.github.io/seamcut-editor/"><img src="docs/demo.gif" width="540" alt="Seamcut editor · Cut, join and caption videos in your browser without uploading them."></a>
</p>
<p align="center">
  <strong><a href="https://rasilica.github.io/seamcut-editor/">Open editor</a></strong> ·
  <a href="https://github.com/Rasilica/seamcut-editor/releases/download/v0.1.0-beta.1/Seamcut-0.1.0-beta342.zip">Download ZIP</a> ·
  <a href="README.ko.md">한국어</a>
</p>

Editing a recording? Try the sample or run the downloaded ZIP locally with Python 3.

```sh
python3 -m zipfile -e Seamcut-0.1.0-beta342.zip Seamcut
cd Seamcut/site/editor
python3 -m http.server 8080 --bind 127.0.0.1
```

## First edit

1. Open [localhost](http://127.0.0.1:8080/) and use the sample or open a video. Preview starts muted.
2. Move to the start and end of the unwanted section, pressing **Enter** at each point.
3. Click the middle piece to exclude it. Choose **Save** to export with audio.

## Features

| Task | Tools |
| --- | --- |
| Cut | Split, reorder and join clips |
| Sound | Remove silence and lower music under speech |
| Text | Style captions and animate their entrance |
| Picture | Crop, rotate and adjust colour |
| Layers | Position logos and animate overlays with keyframes |
| Projects | Export edits as JSON and reconnect original files |

<details>
<summary>Keyboard shortcuts</summary>

| Key | Action |
| --- | --- |
| Space / K | Play or pause |
| J / L | Jump five seconds back or forward |
| Enter | Split at the playhead |
| Ctrl / ⌘ + Z | Undo |
| Ctrl / ⌘ + S | Save project JSON |
| ? | Show all shortcuts |

</details>

## Browser requirements

Use HTTPS or localhost. Cuts between keyframes require a compatible WebCodecs encoder. Codec support varies by browser and device.

## Architecture

```mermaid
flowchart LR
  A[seamcut-editor] --> B[seamcut-timeline]
  A --> C[seamcut-compose]
  B --> D[seamcut]
  C --> D
  D --> E[MP4]
```

<details>
<summary>Build from source · Node.js 22.18+</summary>

```sh
npm install --no-save https://github.com/Rasilica/seamcut/releases/download/v0.1.0-beta.1/seamcut-0.1.0.tgz https://github.com/Rasilica/seamcut-timeline/releases/download/v0.1.0-beta.1/seamcut-timeline-0.1.0.tgz https://github.com/Rasilica/seamcut-compose/releases/download/v0.1.0-beta.1/seamcut-compose-0.1.0.tgz
npm run build
npm run page
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

</details>

## Known limits

Project JSON stores edits and file names only. Keep originals for relinking. Autosaves belong to this browser and site. Export JSON before clearing site data. Source builds need a local resubsync build for subtitle sync.

## License

[MIT](LICENSE) · [Third-party notices](https://rasilica.github.io/seamcut-editor/THIRD-PARTY.txt)

Demo footage · [Tears of Steel](https://mango.blender.org/) © Blender Foundation · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

Optional AAC encoder · [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8/packages/aac-encoder) · [FFmpeg (LGPL 2.1+)](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
