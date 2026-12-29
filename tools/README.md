# AI edit

Select a kept piece and open AI edit. Try “first 10 seconds”, “last 5 seconds”, “remove silence”, “remove duplicates” or “coffee shorts 15s”. Local rules detect adjacent identical captions. Shorts start at the best transcript keyword match or the start if none matches. Saving a preset replaces one request in this browser.

## Project-wide AI effects

With the local helper and a signed-in Claude or Codex CLI, try “Dialogue EQ, A2 volume 30%, midtone curve +20”. Send transmits only the request text to the chosen provider and may consume subscription usage. Review the proposal before applying. Undo reverses the whole change.

Supported controls include main EQ/compression (dialogue, warm, reset), background ducking (export only), midtone curve (-100 to 100), and one auxiliary audio strip (A2–A99, 0–100% scaling of clip volumes). Missing or locked tracks block the whole proposal.

## Cut by transcript

Import or generate captions, then choose **Cut by transcript**. Check lines to exclude their full video and audio intervals, including any overlapping speech. Enter `first 15 seconds` and click Review to narrow the selection while retaining exclusions. Preview muted before applying. Undo restores the edit in one step.

Save a preset such as `remove "wait"` to cut every caption interval containing that substring, ignoring case. To repeat across kept pieces, clear the JSON field, enable batch mode and review the list. Removing an entire piece blocks the batch. Local review sends no AI request.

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

For optional tracking install pip install 'opencv-python-headless>=4.8,<5' in the helper environment and run python tools/serve_ai.py --faces or add --faces to the existing command. On 127.0.0.1 enable Follow face to send about two 224×224 grayscale samples per second to the local helper. Framing starts on the largest frontal face in each detected shot and centers if none is found. With several faces, it switches when one mouth shows distinctly more movement for two consecutive comparisons. Tracking and keyword styling apply to the ZIP only, outside the approximate muted preview.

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

To export a subset, click **Review and select Shorts** below the corrections. Compare cuts muted, rename them and export again without another Claude request. Preview shows timing and captions. Check tracking, zoom and styling in the exported MP4. Going back clears the candidates.

Select a piece with a single audio track in the local editor. Enter a topic in AI edit and choose auto-export. The timeline stays unchanged. Existing captions replace local transcription in five-minute chunks. Supplying Shorts JSON uses the first candidate and skips Ollama highlight selection. The export uses source footage and piece volume only. Masks or layers block export.

A single continuous excerpt follows overlapping caption boundaries. Excerpts of 57–63 seconds target one minute with pitch preservation. Shorter answers retain their speed. Framing defaults to center when face detection is unavailable. The MP4 targets 1080×1920 and 2 Mbps video. Checks cover start times, durations and brightness at twelve positions. Review words, lip sync and framing before publishing.

## AI Studio · 2D / 3D

**Natural rhythm** overrides pacing in every style. It allocates 15 seconds by script length with less weight on the opening, splits captions of 19 or more characters into two cues and briefly dims scenes ending in a period or … . It keeps media and start offsets, so check longer scenes for unwanted footage. Timing follows text length, not speech.

**Time cuts to motion and pauses** checks up to 10 frames either side of each outgoing video cut locally. It prefers short audio gaps and low motion, using motion alone when audio is unavailable. It cannot distinguish speech from background sound. The film stays 15 seconds and source offsets stay fixed. Use **Restore cut times** to revert. Run again after changing style, rhythm, script or media.

**AI caption delivery** sends only the three script lines to Claude or Codex when you choose Send. Uses quota. It underlines a word from each line and times the reveal and trailing pause for suspense, emphasis or reflection. It uses text alone and preserves cut times. Restore captions or edit the script to clear the effect. Approve again before saving.

**My editing preferences → Learn from this edit** records only two frame positions and the rhythm, caption display, AI emphasis style and dimming settings in this browser. New drafts use mean cut positions and the most common settings across the last five examples. Recent choices win ties. Changing style or rhythm recalculates cuts. Clearing examples keeps the current edit. Examples exclude scripts, media, sounds and highlighted words. Request AI delivery separately.

In AI Studio → Reference style, choose a video at least one second long. The browser samples 60 frames from up to the first 15 seconds locally without uploading the clip. Check to override the 15-second draft with estimated cuts, text placement and tint. Uncheck to restore settings. Contrast patterns can mimic lettering. No OCR is used.

After analysis, **Send · Suggest a new script** sends the idea and visible brief to the selected Claude or Codex CLI. Opening motion in the first 20% and estimated lettering frequency are proxies, not eye tracking or OCR. No video or current script is sent. Discard or replace all three scenes. Cut and tint overrides remain separate.

After approval, **Send · Review edit quality** sends a contact sheet sampled at 15%, 50% and 85% of each rendered MP4 scene plus titles, scripts, motions and durations to the selected CLI. Uses subscription quota. Review pacing, repetition, caption readability and staging before manually editing. Audio and motion between samples are not assessed. Saving alone never requests a review.

Select one flagged issue and a scene, then **Send · Suggest scene changes**. The current CLI receives that note plus all three titles, scripts and motions without resending the video. Compare the original and suggested text and motion, then keep or apply. Media stays in place and may hide motion changes. Approve again before saving.

After applying, **Approve and send · Compare reviews** sends nine revised frames and scene details to the same CLI, using quota. Previous notes are compared locally. A missing flag does not prove a fix. Editing or switching CLI clears the comparison.

After rechecking, **Send · Compare both edits** sends both sets of nine frames, titles, scripts, motions and durations together to the same AI. This uses additional quota. The AI explains its preference or reports no clear preference. It does not change your edit or evaluate audio or movement between samples.

After a quality review, enter a mood and select one scene in **AI edit director**. Up to two revision, review and comparison rounds send mood, feedback, scene data and nine frames per version to the selected AI, using at most six calls. A tie keeps the previous choice and ends the run. Stop prevents further requests after the current one. Only applying the recommendation changes your edit.

The director defaults to **Lock title and script**. It keeps the current wording exactly and compares only motion changes. This does not verify facts. Photos or videos may hide motion. Unlock and run again to allow rewriting. The separate scene suggestion tool is unaffected.

Classic keeps equal cuts. Real Life, Viral Shorts, Documentary, Editorial, Vlog and Minimal adjust typography, placement, colors and pacing by script length. Save style remembers only the preset name locally. Pick up to 12 photos or videos. The editor matches filenames to scenes, then uses selection order. Videos play from the start of each scene without source audio. Short clips hold their last frame. Check the portrait crop, repetition and length warnings before approval. Optional clicks at the cuts are export-only. Preview stays silent.

Optional stock search uses PEXELS_API_KEY in your shell. Run `python3 tools/stock.py strawberry cake cream` to send those terms to Pexels and save one portrait photo per term in a new folder. Review credits.json for authors, sources and license links before picking the JPGs. Relevance and publication rights need human review.

After npm run page, run python3 tools/serve_ai.py --studio claude --studio codex. Enable only the signed-in CLIs you intend to use. Open AI Studio at http://127.0.0.1:8765/. Generation sends your idea to the selected service. Regeneration also sends the three scenes. Both use quota. No source video is sent. Review the titles and scripts, approve and save a silent MP4 in Chrome (720×1280, 24 fps, three five-second scenes by default). Generation replaces the requested content. Reloading clears the board and history.

Click the motion, title or script in the preview or choose a time and target. Sending a revision shares all three scenes, the target, time and note. Only the selected field is applied. Step back through up to 20 pre-generation snapshots and approve again after restoring. Export checks duration, dimensions, audio track count and the motion area at each scene midpoint. Matching scenes, zoom, lighting, media, style and sound settings reuse the last verified MP4.

Choose a 2D motion or a Three.js knot, crystal or rings per scene. WebGL 2 is required for 3D. Camera zoom and light direction apply to all 3D scenes. Approve changes again, then save the silent MP4 or save and add it as three timed clips. An existing edit is extended in one undoable step. Keep the downloaded file with its original name for project recovery. Text and motion are baked into the clips.

Claude batch Shorts can trim an unfinished ending to a preceding sentence boundary within both four seconds and 25% of the clip. Detection uses punctuation and common Korean endings. If uncertain, the editor keeps the range and flags it in selection or after automatic export. Review endings before posting.

To prioritize a subject in Claude ZIP, enter an optional Shorts topic (up to 120 characters). It goes to Claude with the timed transcript. Leave it blank to send only the timed transcript. This path excludes the general edit request. The topic guides ranking and may not match every result. Enable caption review before export to enter missed corrections as original=correction. Korean matching treats decomposed and composed spellings as equivalent and skips duplicate words.

When stereo channels nearly cancel, transcription uses the left channel for that block. Source and exported audio remain unchanged. Face tracking interpolates gaps of up to one second within a shot, or two seconds for similar positions. Longer gaps return to center between detections. With one decodable audio track, the browser estimates voice activity every half second. Face requests include one flag per interval and no audio. Quiet intervals suppress mouth-based switches. If audio analysis is unavailable, tracking uses motion alone. Music or laughter can trigger a switch, and quiet or brief replies may be missed.

After drafting, use **Auto-select video ranges** to compare brightness and motion in up to five windows per scene. This avoids some dark openings and abrupt cuts without object recognition. Run again after changing timing or media assignments.

For **Find videos on Pexels**, start the local server with PEXELS_API_KEY set. Review the three terms prefilled from scene titles before sending. Prior video IDs stay on the local server. Only search terms go to Pexels. Three portrait MP4s (up to 32 MB each) replace current media on success. Record the displayed credits and review the preview and [license](https://www.pexels.com/license/).

**Match media to script** sends three scene descriptions and a sheet of thumbnails from all loaded assets to the selected Claude or Codex CLI only when you press Send. This uses quota. One image per photo and 3–5 evenly spaced frames per video may reveal faces or text. Original files, filenames and audio stay local. Multiple moments can come from one clip. Unmatched scenes use motion. Total failure preserves the previous arrangement. Preview before approval as short actions can be missed and ranges can overlap. Restore default order also resets automatic ranges.

**Send · Review and replace** makes another request to the selected service with nine edited frames (early, middle and late in each scene), candidate thumbnails and script. Frames can include captions and faces. This uses quota. Scenes without a better match stay in place. Check the changed scene numbers and approve again. **Undo replacements** restores the last replacement only. Changing media, script or timing can clear this history.

**Apply wording** below a scene suggests shorter wording for a few Korean and English phrases locally. Read the proposed line before clicking. No extra request is sent. Quoted lines are skipped. Check emphasis and timing after applying or restore the previous version.

**Send · Suggest conversational wording** sends all three titles, scripts and motions to the selected Claude or Codex provider. This uses quota. Only the current line is suggested. Changed numeric tokens are rejected. Check names, units and meaning before applying or keeping the original.

**Channel voice examples** stores samples of up to 300 characters in this browser. Wording requests include the selected sample text. Reloading resets selection to Off. Use Delete selected to remove a saved sample.
