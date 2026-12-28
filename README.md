<h1 align="center">Seamcut editor</h1>
<p align="center">Cut, join and caption videos in your browser without uploading them.</p>
<p align="center">
  <img alt="release v0.1.0-beta.2" src="https://img.shields.io/badge/release-v0.1.0--beta.2-087f70?style=flat-square">
  <img alt="license MIT" src="https://img.shields.io/badge/license-MIT-526378?style=flat-square">
  <img alt="language TypeScript" src="https://img.shields.io/badge/language-TypeScript-3568a5?style=flat-square">
  <img alt="target Browser" src="https://img.shields.io/badge/target-Browser-7857a2?style=flat-square">
</p>
<p align="center">
  <a href="https://rasilica.github.io/seamcut-editor/"><img src="docs/demo.gif" width="540" alt="Seamcut editor · Cut, join and caption videos in your browser without uploading them."></a>
</p>
<p align="center">
  <strong><a href="https://rasilica.github.io/seamcut-editor/">Open editor</a></strong> ·
  <a href="https://github.com/Rasilica/seamcut-editor/releases/download/v0.1.0-beta.2/Seamcut-Editor-0.1.0-beta.2.zip">Download ZIP</a> ·
  <a href="README.ko.md">한국어</a>
</p>

## First edit

1. [Open the editor](https://rasilica.github.io/seamcut-editor/) and try the sample or open a video. Preview starts muted.
2. Press **G** to go to a time and **← / →** to step by frame. Press **I** on the first frame and **O** on the last, then choose **Keep only range**.
3. Use **Save project** to keep your edits as JSON. Choose **Export video** and a different file from the original. The exported video can include audio.

## What's new in beta 2

Zooming loads thumbnails near the visible timeline. Editing a caption updates just that row. Export now waits for pending cuts and deletions. If autosave fails, the editor warns you before you switch projects.

See the [AI editing guide](tools/README.md) for short clips and caption corrections. Basic editing runs in the browser. The optional local helper runs separately. Transcripts you send to Claude or Codex go to that service.

## Run the ZIP locally

With Python 3 installed, open a terminal in the download folder.

```sh
python3 -m zipfile -e Seamcut-Editor-0.1.0-beta.2.zip beta2
cd beta2/Seamcut
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

[Local editor](http://127.0.0.1:8080/editor/)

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
| S | Split at the playhead |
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

Start in the extracted `beta2/Seamcut` directory.

```sh
cd source/seamcut-editor
npm install --no-save ../../packages/*.tgz
npm run build
npm run page
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

</details>

## Known limits

Project JSON does not include the media. Keep the originals alongside it. Relinking samples up to 12 KiB per file and cannot guarantee an exact match. Autosaves are specific to the browser and site. Save JSON before switching between local and hosted versions or clearing site data.

## License

[MIT](LICENSE) · [Third-party notices](https://rasilica.github.io/seamcut-editor/THIRD-PARTY.txt)

Demo footage · [Tears of Steel](https://mango.blender.org/) © Blender Foundation · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

Optional AAC encoder · [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8/packages/aac-encoder) · [FFmpeg (LGPL 2.1+)](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
