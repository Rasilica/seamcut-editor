<h1 align="center"><img src="web/icon.svg" width="36" alt=""> Seamcut editor</h1>
<p align="center">Cut, join and caption videos in your browser without uploading them.</p>
<p align="center">
  <img alt="release v0.1.0-beta.4" src="https://img.shields.io/badge/release-v0.1.0--beta.4-087f70?style=flat-square">
  <img alt="license MIT" src="https://img.shields.io/badge/license-MIT-526378?style=flat-square">
  <img alt="language TypeScript" src="https://img.shields.io/badge/language-TypeScript-3568a5?style=flat-square">
  <img alt="target Browser" src="https://img.shields.io/badge/target-Browser-7857a2?style=flat-square">
</p>
<p align="center">
  <a href="docs/studio.png"><img src="docs/studio.png" width="960" alt="Seamcut workspace in Korean with a captioned waterfall preview and three clips on the timeline"></a>
</p>
<p align="center">
  <strong><a href="https://rasilica.github.io/seamcut-editor/">Open editor</a></strong> ·
  <a href="https://github.com/Rasilica/seamcut-editor/releases/download/v0.1.0-beta.4/Seamcut-Editor-0.1.0-beta.4.zip">Download ZIP</a> ·
  <a href="README.ko.md">한국어</a>
</p>

[30-second silent demo](docs/demo.mp4) · [Mac launcher](tools/setup.md) · [Product tour](https://rasilica.github.io/seamcut-editor/about/) · [Feedback](https://rasilica.github.io/seamcut-editor/community/#feedback)

## Which version should I use?

For Claude or Codex storyboards, run the local helper included in the ZIP.

## First edit

1. [Open the editor](https://rasilica.github.io/seamcut-editor/) and try the sample or open a video. Preview starts muted.
2. Press **G** to go to a time and **← / →** to step by frame. Press **I** on the first frame and **O** on the last, then choose **Keep only range**.
3. Use **Save project** to keep your edits as JSON. Choose **Export video** and a different file from the original. The exported video can include audio.
4. To resume, use **Open project**, select the JSON, then **Choose originals and open**. Keep the media files with the JSON. It contains edits only.

**Save with originals** bundles edits, footage, background audio and images. Use **Open project** to open the .seamcut file without relinking. It contains complete sources, including removed footage and muted audio. Check before sharing. Repeated references to the same imported file share one copy. Such packages require the new reader. Importing the file separately stores separate copies. Keep your originals until you verify the package on the destination device.

<details>
<summary>Watch a clip split and caption edit (GIF, Korean interface)</summary>

![The clip is split at 6 and 12 seconds. A caption is added to the middle clip before switching to focus mode.](docs/demo.gif)

[View the full-size focus mode screenshot](docs/wide.png)

</details>

## Beta 4 · transcript editing, mixing and rough cuts

- Select a caption and choose **Exclude video and audio for this line** to remove its current occurrence, including any overlapping captions. Undo restores the interval.
- **Cut by transcript** marks isolated fillers and repeated lines within ten seconds using local rules. Check only the lines you want to exclude and review before applying.
- Use **Preview without grading** to compare colors. Exports keep the grade. Open the mixer to track estimated peak levels and click a maximum to reset it. To move a volume keyframe, select it, enter the time and level, then click **Move selected point**.
- **Export rough cut** creates experimental Premiere Pro XML or Final Cut Pro XML. Relink original files after import. Only main cuts and source audio references transfer. Captions, transitions, layers and mixing are omitted. Use unique filenames, matching dimensions, original speed and constant 24/25/30/50/60 fps. Rate is estimated from the first frame, so variable-rate footage may drift.

## What's new in beta 3

- **Split** — Use Ctrl+K, ⌘K or ⌘B at the playhead.
- **AI Studio** — Invalid scene counts, malformed scenes and repeated lines trigger one retry with the same provider. This can use additional quota.
- **Timeline** — Drag either edge of a main clip to snap to the playhead or another track boundary. Hold Alt to bypass snapping.
- **Recovery** — If the latest autosave is invalid, the editor checks the previous copy. Keep the original media.
- **Transcript editing** — Removing a caption interval also cuts the corresponding video and audio. Preview the edit before applying it.

In Ego Browser, 98 of 100 test MP4s produced a readable first frame and positive duration when cutting the first 0.25 seconds. One interlaced and one 10-bit file failed.

### Audio tracks and VP9

**Two-track editing** — In the speed and audio mix panel choose Separate into editable audio tracks for a 1× original piece without transitions. Two mono or stereo tracks may mix 44.1 and 48 kHz. This re-encodes the piece, adds independent audio rows and enables the project-wide master limiter. Newly separated tracks follow moves, splits, trims, exclusions and ripple deletes. Use Unlink from main in track tools before independent moves or speed changes. Previously independent tracks stay independent. Adjust gain, EQ, solo, mute, locks and keyframes per row. Fade both ends requires no existing keys. Reconnect the original on restore. Mix two audio tracks renders one track and can clip above 100% combined.

**VP9 import** — With your consent, the browser converts VP9 in WebM, MKV or MP4 to an H.264 MP4 editing copy. Use one SDR video track up to 4K UHD (3840×2160) and up to two audio tracks. Both are saved as separate AAC tracks. Waveforms, background mixing and effects use the first track. Detaching and auto-ducking are unavailable with two tracks. Videos over 60 seconds or above 1080p require browser temporary storage. Press Stop or Esc to cancel conversion. Quality may change. Keep the original to reopen the project. Import stops if the browser cannot convert all video and audio tracks.

This build adds an English and Korean tour with privacy controls. Click **Seamcut** in the editor to open it. Optional counts stay in the browser. Feedback becomes public only if you paste it into GitHub and submit it.

### Workspace and preview proxy

Open Workspace & keys (?) to search by action or shortcut. You can dock the desktop inspector on either side and select S, B or C for splitting. Focus mode and drawer collapse are saved in this browser too. Enter still splits and Ctrl/⌘+S saves the project.

Choose Preview proxy in the media drawer to create a temporary copy of the current source with its long edge capped at 640 px. Click again to cancel or remove it. Timing and exports use the original. One proxy is active at a time and is not saved in the project. Requires 8-bit SDR, browser codec support and temporary storage. If autosave fails, retry or save a project file.

## What's new in beta 2

Zooming loads thumbnails near the visible timeline. Editing a caption updates just that row. Export now waits for pending cuts and deletions. If autosave fails, the editor warns you before you switch projects.

See the [AI editing guide](tools/README.md) for short clips and caption corrections. Basic editing runs in the browser. The optional local helper runs separately. Transcripts you send to Claude or Codex go to that service.

## Run the ZIP locally

With Python 3 installed, open a terminal in the download folder.

If already extracted, run the server command from the extracted `Seamcut` folder.

```sh
python3 -m zipfile -e Seamcut-Editor-0.1.0-beta.4.zip beta4
cd beta4/Seamcut
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

[Local editor](http://127.0.0.1:8080/)

## Features

| Task | Tools |
| --- | --- |
| Cut | Split, reorder and join clips |
| Sound | Remove silence and lower music under speech |
| Text | Style and animate captions, find and replace titles and subtitles in retained clips |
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
| ↑ / ↓ | Previous / next main clip start |
| Q / W | Ripple trim the current clip before / after the playhead |
| M | Toggle a fixed timeline marker (saved with the project, undoable) |
| [ / ] | Previous / next marker |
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

Start at the repository root. Set the path to the packages folder from the extracted candidate ZIP.

```sh
PACKAGES="/path/to/beta4/Seamcut/packages"
npm install --no-save "$PACKAGES"/*.tgz
npm run build
npm test
python3 -m unittest discover -s tools
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

</details>

[Open local editor](http://127.0.0.1:8080/)

## Known limits

Project JSON does not include the media. Keep the originals alongside it. Relinking samples up to 12 KiB per file and cannot guarantee an exact match. Autosaves are specific to the browser and site. Save JSON before switching between local and hosted versions or clearing site data.

## License

[MIT](LICENSE) · [Third-party notices](https://rasilica.github.io/seamcut-editor/THIRD-PARTY.txt)

Waterfall footage in the workspace screenshots and GIF · [Pexels](https://www.pexels.com/)

Demo footage · [Tears of Steel](https://mango.blender.org/) © Blender Foundation · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

Optional AAC encoder · [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8/packages/aac-encoder) · [FFmpeg (LGPL 2.1+)](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
