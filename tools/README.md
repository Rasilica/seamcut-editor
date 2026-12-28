# AI edit

Select a kept piece and open AI edit. Try “first 10 seconds”, “last 5 seconds”, “remove silence”, “remove duplicates” or “coffee shorts 15s”. Local rules detect adjacent identical captions. Shorts start at the best transcript keyword match or the start if none matches. Saving a preset replaces one request in this browser.

For Claude or Codex, prepare a request, check the included piece transcript and copy it to the official client yourself. Anything you paste there leaves your device. Treat the transcript as data. Clear the request field and paste only the returned JSON.

Seconds start at zero for this piece. Example  {"version":1,"keep":[[0,2],[3,5]],"portrait":true}
Use up to 200 ordered ranges and 5000 captions. A request and JSON together keep the intersection. Review before applying. Portrait changes the entire project. Captions are added in source time. Undo restores everything in one step. Export manually.

## Auto-captions to Shorts

On Apple Silicon use Python with mlx-whisper and a local MLX Whisper model directory. From the editor source root run

    npm run page
    HF_HUB_OFFLINE=1 python tools/serve_ai.py --whisper /path/to/model

Visit http://127.0.0.1:8765/ and select a kept piece up to ten minutes with one audio track and no captions. Choose AI edit → Auto-caption piece. Only 16 kHz mono audio for the selection goes to the helper on this computer. Review the text and timing before applying. Captions also appear on reused intervals of the same source.

For Shorts, optionally enable scene changes before transcription. After review choose Apply captions and prepare Shorts request, then follow Official clients below. Sending this Shorts candidate request externally is a separate manual step. Add --ollama MODEL at startup to also enable Ollama features. Stop with Ctrl+C.

## Local automation

On Apple Silicon use FFmpeg, a Python environment with mlx-whisper, a local MLX Whisper model directory and an installed local Ollama generation model. Use a video matching the start and duration of the current piece. Replace 5 with its duration in seconds.

    HF_HUB_OFFLINE=1 python tools/ai.py clip.mp4 --model /path/to/model --duration 5 --request 'First three seconds portrait' --ollama gemma4:e4b > plan.json

For captions only stop after the model directory. Omit only --ollama to print a prompt. For transcript JSON input omit --model. Paste the generated JSON into the editor. Check transcription errors, timing and duplicate captions.

## In-editor model

Run npm run page then python3 tools/serve_ai.py --ollama gemma4:e4b from the project root. Open http://127.0.0.1:8765/ and stop with Ctrl+C. Use installed local models only. Cloud models may forward inputs externally.

Generate a plan with the current captions. Follow-up requests include the previous plan. Enable frames only for vision models. Samples at 1/8, 3/8, 5/8 and 7/8 may miss short scenes. Chat history resets on reopening. After review, switch between Original and Edited for silent playback before applying. New captions and portrait framing are approximate. Existing effects and overlays are excluded. Batch mode takes a rule request with an empty JSON field and skips removed pieces.

## Find Shorts across project

The local helper gets one request per kept piece in sequence, with its captions. Enable frames and use a vision model if any piece lacks captions. Four samples per piece can miss brief events.

Candidates last up to 60 seconds within a single piece. Times are relative to its start. When at least two are available, select titles to compare silently. Apply keeps only the chosen interval and sets the project to 9:16. Check music and layers before export as their output times remain unchanged. Undo restores the edit in one step.

## Export selected ZIP

With two or more candidates, preview the cuts, edit titles and check the clips to include. Export selected ZIP saves each checked range as a separate 9:16 MP4 with titles in posts.json. Returning to the request discards title changes. This uses source sound, piece volume and burned-in source captions with yellow keywords. Background music, transitions, grading, speed and manual framing are omitted. Use individual export for projects with masks or layers. Closing the dialog cancels the job. Combined MP4 size is limited to 256 MiB.

For burned-in subtitles, enable “Cover burned-in captions in ZIP” in the candidate or Claude batch controls. This covers the entire bottom quarter throughout each exported clip, including gaps, before drawing new captions. Other details in that area are hidden too. Higher subtitles remain visible. Off by default.

ZIP captions default to the classic box. White outline and mint fade are also available. Auto zoom analyzes each selected clip locally and pushes in up to 12% over three seconds per detected scene. Face tracking restarts at each detected cut when zoom is enabled. Detection samples every half second and may miss fast cuts. These options affect ZIP output only.

posts.json maps filenames to titles, descriptions, hashtags and source times. Missing copy is derived from captions and titles. Nothing is posted automatically.

For optional tracking install pip install 'opencv-python-headless>=4.8,<5' in the helper environment and run python tools/serve_ai.py --faces or add --faces to the existing command. On 127.0.0.1 enable Follow face to send about two 224×224 grayscale samples per second to the local helper. Horizontal framing follows the largest frontal face, holding its last position if lost or centering if none was detected. With multiple faces it can switch subjects. Tracking and keyword styling apply to the ZIP only, outside the approximate muted preview.

## Official clients

Enable “Include scene change times in Shorts request” to compare small frames locally. The browser samples every half second, increasing the interval beyond one minute to stay within 120 samples. Only estimated cut times relative to the piece are added to the transcript request. The prompt favors complete speech near scene boundaries. Detection requires two samples on each side. Fast cuts and fades may be missed, and large movements can trigger false cuts. Close the dialog to cancel.

Add captions to the current piece, then choose “Prepare Claude · Codex Shorts request” in AI edit. Review the request and transcript, run a command below and open the reply on the same piece. Compare 2–3 candidates silently. Applying one excludes all other pieces and sets the project to 9:16. The request file contains no video or audio.

Prepare, inspect and download the request. Only if willing to send its transcript externally, use one signed-in client in an empty folder containing the request. Account charges may apply. Avoid overwriting an existing plan.json. Open reply JSON to review.

    claude -p --tools "" --strict-mcp-config --no-session-persistence < seamcut-request.txt > plan.json
    codex exec --ignore-user-config --ephemeral --skip-git-repo-check --sandbox read-only -o plan.json - < seamcut-request.txt

## Automatic interview Short

    npm run page
    HF_HUB_OFFLINE=1 python tools/serve_ai.py --whisper /path/to/model --ollama gemma4:e4b --faces

For Korean or English interviews append `--language ko` or `--language en` to enable word alignment and silence filtering. Otherwise language detection stays automatic. The editor favors punctuation and common Korean sentence endings, and flags uncertain endings after export. Review captions before publishing.

Optional Korean proofreading sends only newly transcribed lines in the selected excerpt to local Ollama. A nonempty list overrides the checkbox and uses only confirmed pairs, one per line, e.g. `맞다가=봤다가` (up to 30). Only unique Korean words of 2–30 syllables with one changed syllable retaining the presence or absence of a final consonant qualify. Timing and existing captions stay intact. Review applied changes after export. If AI proofreading fails, the original text is used. Reopening the AI dialog clears the list.

For a single MP4, enable “Review before export” to pause on the selected transcript instead of auto-proofreading. Copy or download the request for manual use with Claude CLI or another assistant. Sending it externally shares the transcript. Enter reviewed pairs and confirm export, or leave blank to keep the original. Any invalid or unmatched pair blocks confirmation. Close to cancel. Edit existing captions on the timeline.

For optional CLI suggestions, sign in to your own Claude Code CLI and append `--claude-proof` to the local helper command with Whisper. In review, leave the pairs empty and click the external send button. Only the selected caption text and proofreading instructions go to Claude via the CLI. This uses your configured account and may incur charges. Inspect the proposed pairs before confirming. Closing discards the response but cannot recall a sent request. Without the flag the helper rejects these requests.

### Batch export via Claude CLI

Sign in to your own Claude Code CLI and add `--claude-shorts` to the local helper command, independently of `--claude-proof`. The AI edit batch send button uses existing captions or local Whisper if absent. It sends all current piece captions (including on-screen text) and relative times to Claude, consuming account quota. Closing cannot recall a sent request. Video and audio stay local.

Requires one audio track, 2–2,000 cues and a request of at most 200,000 bytes. Exports two or three non-overlapping portrait clips up to 60 seconds each, centered by default. With `--faces`, enable “Follow faces for Claude ZIP” before sending to analyze thumbnails locally and smooth horizontal framing per shot. Missing faces or analysis errors leave that clip centered with `tracked: false` in posts.json. Matching Korean corrections apply to output copies by default. Enable “Review before export” before sending to inspect selected originals and suggestions after the initial transcript transfer. Add missed original=correction pairs or clear the table to keep originals, then confirm ZIP export. Review itself makes no additional request. Review clips and titles in posts.json before publishing. Masks or layers block export. Music and effects are excluded. Combined MP4 limit is 256 MiB.

Select a piece with a single audio track in the local editor. Enter a topic in AI edit and choose auto-export. The timeline stays unchanged. Existing captions replace local transcription in five-minute chunks. Supplying Shorts JSON uses the first candidate and skips Ollama highlight selection. The export uses source footage and piece volume only. Masks or layers block export.

A single continuous excerpt follows overlapping caption boundaries. Excerpts of 57–63 seconds target one minute with pitch preservation. Shorter answers retain their speed. Framing defaults to center when face detection is unavailable. The MP4 targets 1080×1920 and 2 Mbps video. Checks cover start times, durations and brightness at twelve positions. Review words, lip sync and framing before publishing.

## AI Studio · 2D / 3D

After npm run page, run python3 tools/serve_ai.py --studio claude --studio codex. Enable only the signed-in CLIs you intend to use. Open AI Studio at http://127.0.0.1:8765/. Generation sends your idea to the selected service. Regeneration also sends the three scenes. Both use quota. No source video is sent. Review the titles and scripts, approve and save a silent MP4 in Chrome (720×1280, 24 fps, three five-second scenes). Generation replaces the requested content. Reloading clears the board and history.

Click the motion, title or script in the preview or choose a time and target. Sending a revision shares all three scenes, the target, time and note. Only the selected field is applied. Step back through up to 20 pre-generation snapshots and approve again after restoring. Export checks duration, dimensions, absence of audio tracks and the motion area at each scene midpoint. Matching scenes, zoom and lighting reuse the last verified MP4.

Choose a 2D motion or a Three.js knot, crystal or rings per scene. WebGL 2 is required for 3D. Camera zoom and light direction apply to all 3D scenes. Approve changes again, then save the silent MP4 or save and add it as three five-second clips. An existing edit is extended in one undoable step. Keep the downloaded file with its original name for project recovery. Text and motion are baked into the clips.
