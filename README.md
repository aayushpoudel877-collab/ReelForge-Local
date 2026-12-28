# ReelForge Local

## Browser studio

[Open the optional Google Colab notebook](https://colab.research.google.com/github/aayushpoudel877-collab/ReelForge-Local/blob/main/ReelForge.ipynb) · [Deploy your own copy](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Faayushpoudel877-collab%2FReelForge-Local)

Use recent desktop Chrome or Edge. Import browser-compatible clips and click a thumbnail to append. Auto montage uses bin order. Match pacing detects visual cuts in a reference. The notebook's CLIP mode also selects shots by similarity and prompt. Generated effects on Audio 2 are editable. Drag images to Overlay and use the Inspector for transforms, keying and animation. Match photo uses flat backgrounds or manually paired rectangles in the browser. For complex subjects, run the Colab cutout task and import its PNG.

Save project exports a portable **.rfzip** including all bin media. Treat it as private and open only trusted projects. Browser archives and desktop .framecut files are different. Reloading clears unsaved work. Use MP4 with H.264 and AAC inputs. Check audio before publishing, since browser codec support varies. Chrome may encode VP9 or Opus inside MP4 when AVC or AAC encoding is unavailable. Preview and export use device memory. Start with short 720p reels.

For heavier work, open Colab from Media. Run setup and only the section you need. Upload your WAV to get word captions, then import SRT. Upload reference and raw footage for an editable automatic project. Upload a trusted browser project for cloud rendering. No model server runs on Vercel. Only files you explicitly upload in Colab go there. Free sessions can end early. Notebook tasks require downloads and manual file transfer. Windows-only tools include the full template panel, Qwen review, Wan generation, Remotion and video subject masks.

Build from the repository root with Node 22, npm and curl. Run `npm install --prefix web --ignore-scripts` followed by `node web/build.mjs`. Serve dist over HTTPS or localhost. The build fetches the same pinned caption panel as Windows setup. Vercel uses the root vercel.json.

[Download ZIP](https://github.com/aayushpoudel877-collab/ReelForge-Local/archive/refs/heads/main.zip) · [Windows source checks](https://github.com/aayushpoudel877-collab/ReelForge-Local/actions)

A Windows x64 setup kit for vertical reels. Cut footage in the integrated timeline, build motion graphics with Remotion, transcribe audio locally with Whisper medium and edit from a reference and a written brief using CLIP and Qwen3-VL. Wan is available for optional generation. **Preview release** — end-to-end installation and GPU inference still need hardware validation.

## Start here

1. Download the ZIP on the target PC and extract all files together. Alternatively clone this repo. Review the scripts before running. If Windows marks the downloaded scripts as unsigned and blocks them, use a reviewed Git clone or contact your administrator.
2. Double-click **Setup.cmd** as a standard user. Pick a short local parent path like D:\Video. Setup creates D:\Video\ReelForge. Keep this folder private and separate from the source repository.
3. Choose whether to install Wan. For reference editing alone, select **No**. After the test render, choose a Qwen3-VL model for **ProEdit**. Nothing is edited during setup.
4. Upgrading an earlier installation? Extract the new ZIP separately and select the same parent in Setup.cmd. Keep the managed ReelForge folder in place. Existing model choices are retained. Use **ChooseModel.cmd** to switch models.

| Choice | Suggested machine | Setup downloads |
|---|---|---|
| Editor + captions | Windows 10/11 x64, 16 GB RAM, 10 GB free | Shotcut, Remotion and browser runtime, official skills, whisper.cpp and multilingual medium |
| Add generation | Same OS, modern NVIDIA RTX with BF16, current CUDA 12.8 compatible driver, 12 GB+ VRAM, 32 GB+ RAM, 50 GB free, Python 3.10–3.12 | Above plus isolated Python environment, CUDA PyTorch and Wan 2.1 T2V 1.3B Diffusers weights |

These are planning estimates. Generation can be slow and can exceed available memory. AMD, Intel and CPU-only PCs should choose No. The generator uses the default CUDA device. Wan produces 432 by 768 draft shots, 49 frames at 16 fps. The Remotion test is full HD portrait.

## Manual editing in ReelForge

Run **Edit.cmd** after setup. The timeline is adapted from [Framecut Studio](https://github.com/aayushpoudel877-collab/Framecut-Studio/tree/833b5118e0111b50c3ea425bebc5a13b555f69ac). It starts in 9:16 at 1080p and 30 fps.

1. **Import media** adds files to the bin. Click an item to append it, or drag it onto the timeline. Video, overlay, titles and two audio tracks share a playhead. Drag the ruler to scrub. Space toggles playback and the arrow keys step a frame.
2. Select a clip, pull the ends to trim or press **S** to split. Move clips across compatible tracks. Hold Alt to bypass snapping. Delete leaves a gap. Shift+Delete closes it on the selected track. Ctrl+Z and Ctrl+Y undo and redo.
3. Drag the selected visual in Preview to reposition it. Scroll over the preview to resize. Use Inspector for speed, volume, detach audio, rotation, colour, blur, end zoom and fades. Choose an entrance and use **Transition from previous** to overlap two clips on the same track. The overlap shortens the track and mixes any attached audio. Recheck captions and other tracks after timing changes.
4. Add a title at the playhead. Set text, font, size, outline, shadow, glow, backdrop and animation. Combine an animation with independent entrance and exit effects. Use Caption Panel for timed words, SRT import, script alignment and transcription.
5. For a green screen, put a replacement on Video and your foreground on Overlay. Enable **Chroma key**, choose the screen colour, then adjust tolerance, softness and despill. For ordinary footage use **Keep person** or **Keep main subject**. The first run downloads Python dependencies and ONNX weights. The editor processes the full source, creates a transparent PNG or 30 fps WebM in out/cutouts and keeps the original in the bin.
6. Save a .framecut project with Ctrl+S and keep its source media in place. Export MP4 renders the preview canvas with FFmpeg. Use H.264/AAC, PNG or WAV for broad compatibility. Test a short cut before long exports.

**Continue an automatic edit.** In Reel Editor or Auto Edit export first, then select **Send to timeline**. For ProEdit or older exports use **Import edited reel by shot**. Keep layers.json beside Finished video.mp4 or timeline.json beside final.mp4 (or one folder above reel.mp4). The app appends a sequence of independently trimmable segments. Previously rendered effects, text and audio remain part of those segments. Missing or mismatched timing data falls back to one clip. Start from raw footage to control every layer.

## ProEdit — edit from a reference and brief

Place one example in **reference**, put original clips in **raw** and optional inserts in **broll**. Supply plenty of extra footage so the editor has real choices. Write the desired sequence in **brief.txt**, preferably one visual cue per line. For example:

> Open on a wide shot of students entering the college.  
> Cut to a close-up of someone writing when the narration mentions preparation.  
> Finish with a confident group leaving the classroom. Keep faces in frame and colors natural.

Add **voiceover.wav** in the workspace if needed. Double-click **ProEdit.cmd**. Each run creates a separate folder under **out**. Start with **final.mp4**. With timed narration, review **final.srt** and **subtitled.mp4** (selectable captions). Camera audio is muted. The narration cannot exceed the reference cut. Proofread the transcript before publishing.

| Stage | What runs locally |
|---|---|
| Plan | Qwen3-VL sees up to ten reference frames, the brief and optional Whisper transcription. It outlines the opening, progression, closing and visual style. |
| Select | CLIP ranks source segments. Qwen compares three frames from each of up to four candidates against the reference shot and current narration. |
| Finish | FFmpeg renders portrait cuts with per-shot crop placement, brightness and a choice of four restrained grades. |
| Review | Qwen compares reference and output midpoints and can request one reframing pass. The original export stays on disk. |
| Revise | Read decisions.json and review.json. Change timeline.json and drag it onto ReRender.cmd to export a new cut. Focus accepts left, center, right or fit. Grade accepts natural, muted, soft or punchy. |

ProEdit uses the first 60 seconds of the reference, estimates hard cuts at 10 fps and splits long holds at four seconds. It scans beyond the fast editor's two-minute source limit. Use trimmed clips for long shoots. Frame sampling can miss short gestures and subtle cuts. The review is a framing check, not a review of every frame or the final audio. This workflow creates narrated montages. Dialogue assembly, motion graphics, transitions and final sound design remain manual.

### Which model should I choose?

Setup estimates a fit from NVIDIA memory, RAM and available disk. It favors GPU fit, with CPU offload suggestions up to 8B. You can override it or skip and choose later. The largest model is intended for workstations with substantial memory. Model size does not guarantee a better edit. Test on a short example before committing to a long job.

| [Qwen3-VL](https://ollama.com/library/qwen3-vl/tags) | Approximate weight download | Suggested GPU memory for automatic selection |
|---|---:|---:|
| 235B | 143 GB | 160 GB |
| 32B | 21 GB | 28 GB |
| 8B | 6.2 GB | 10 GB |
| 4B | 3.3 GB | 7 GB |
| 2B | 2 GB | 5 GB |

The [portable Ollama runtime](https://docs.ollama.com/windows) and temporary archive need extra storage. Setup verifies the GitHub release digest, pulls the chosen model and checks that it identifies a blue test card before saving the choice. The launcher runs a separate loopback service with cloud features disabled. Models stay under vision-runtime/models. Switching retains existing weights. The editor stops on model errors instead of silently using a smaller model or an online service. For the faster CLIP-only path use AutoEdit.cmd.

## Reel Editor and feedback

Setup installs the [Caption Panel 1.5.0 source](https://github.com/aayushpoudel877-collab/caption-panel/tree/368f08ef41013ea4f7ed193dc1e4e8ea9d6a6092) at a fixed revision and adapts its Reel Editor and Auto Edit for standalone Windows use. No Adobe installation is needed for these two pages. Run Setup.cmd again with your existing parent folder to update. Setup does not uninstall other desktop applications or remove old files.

1. Open **ReelEditor.cmd**. Add raw talking footage or use **Import a previous cut** to select a narrated ProEdit export. Provide a transcript or transcribe locally. Python dependencies and models download on first use through uv.
2. Choose a style or use Reference to analyze an example. Add your pictures, logo and contact details, then plan the edit.
3. In Feedback try “captions bigger, music sano gara, cuts faster, at 0:12 no icon”. Check interpretations, correct unknown phrases, preview the changes and undo if necessary. Mark a good edit with **I like this reel**. Learning is local to this editor profile. You can disable it or clear it in Feedback.
4. **Re-edit and export** creates another version in out, keeping previous versions for comparison. Look for Finished video.mp4 and layers.json. The layer list describes rendered assets, timing and audio. It is not an Adobe project or the ProEdit timeline.
5. Open **Templates.cmd** for the panel's Auto Edit templates, image and clip montage, optional song and beat-based editing.

These controls are separate from the Qwen and CLIP command-line editors. Feedback changes the Reel Editor plan, not Qwen model weights. The Adobe host's live timeline functions and other extension tabs are outside this standalone adaptation.

## Make a first cut from a reference

1. In the installed ReelForge workspace, place one example video in **reference**. Use your own footage in **raw** and optional inserts in **broll**. Supply more usable material than the reference duration.
2. Optionally write a short visual cue per shot in **brief.txt**. Try “Wide shot of a college entrance”, “Close-up of hands writing”, then “Students smiling in a classroom” on separate lines. The last cue carries forward. These guide visual matching, not arbitrary editing commands.
3. For narration put **voiceover.wav** next to AutoEdit.cmd. Otherwise the montage is silent. Reference and camera audio are excluded.
4. Double-click **AutoEdit.cmd**. Review **out/cut-…/export-…/reel.mp4**. Individual shots and a **timeline.json** are retained. Drag the timeline onto **ReRender.cmd** after revising shot order, source, inSeconds, frames or brightness. Each render creates a new folder.

Setup downloads [CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32) and tests both text and image inference. Editing runs from the local cache. AutoEdit samples the first 60 seconds of the reference at 10 fps, estimates cuts in 0.5–4 second segments and searches the first two minutes of each source. It ranks candidates by visual similarity, motion, exposure, detail and cues, avoids overlapping intervals and adjusts brightness subtly. It exports center-cropped 1080 × 1920 H.264 at 30 fps. Review faces near the edges, storytelling and cut timing in Shotcut. Complex transitions, dialogue editing, caption styling and music sync require separate work.

## What setup does

Checks installed tools and available Python packages. HyperFrames is informational. Missing Node LTS (minimum 18), Git, FFmpeg with ffprobe, or Python for generation trigger a separate confirmation because winget user installs affect the Windows profile and PATH. Decline to stop. For a workspace-only project installation, have those tools on PATH first. Windows, package managers and applications may still write normal settings and caches outside the project.

Setup creates a blank reel-editor project, uses the noninteractive skills CLI with only [remotion-dev/skills](https://github.com/remotion-dev/skills), and copies skills to .agents/skills in the workspace. No third-party agent skills, agent subscriptions, or Antigravity installation. Open the ReelForge folder in your agent to discover the skills.

It verifies a pinned [Shotcut ZIP](https://github.com/mltframework/shotcut/releases/tag/v26.11.15) by SHA-256, installs [Whisper](https://www.remotion.dev/docs/install-whisper-cpp) and optionally downloads [Wan](https://huggingface.co/Wan-AI/Wan2.1-T2V-1.3B-Diffusers). Some upstream packages and model revisions are fetched at setup time and can change. Review their terms including [Remotion licensing](https://www.remotion.dev/license) before company use.

The only automatic render is **out/test.mp4**. Look for “Setup OK”. ffprobe checks 1080 × 1920, 30 fps, 90 frames and three seconds. Setup never scans your media. Repeated setup refreshes managed scripts, official skill copies and the test file. Keep custom work under other names.

## After installation

| File inside ReelForge | Use |
|---|---|
| Edit.cmd | Open the integrated timeline and preview. |
| Shotcut.cmd | Launch the standalone Shotcut editor. |
| Studio.cmd | Open the blank Remotion project. Edit reel-editor/src. The setup card has a separate entry point. |
| Captions.cmd | Drag a media file onto this launcher to create mono WAV and timestamped JSON in out. Review timing and spelling before publishing. |
| Generate.cmd | Full pack only. Enter an English shot description. Output goes to broll. |

Keep source clips in raw, inserts in broll, sound in music and sfx, reaction clips in memes and exports in out.

## Recovery

The first failed command stops setup. Read the error above the table. For missing winget, install Microsoft App Installer. If a package lacks user scope or needs elevation, have an administrator install the named prerequisite separately. Restart if Windows requests it. Check node, npm, git, ffmpeg and ffprobe in a new terminal and reopen Setup.cmd with the same parent. If an interrupted download or scaffold left partial files, use a fresh parent. Never delete a workspace containing projects to retry setup.

GitHub Actions checks source on Windows and synthetic exports on Linux. Manual workflow runs also exercise local 2B inference with synthetic inputs and a fixture transcript. These checks do not cover the full Windows installation, real Whisper transcription, or large GPU models.

## Automatic sound effects

Setup queries Openverse for four generic sound effects and downloads only matching Freesound previews marked CC0. No project data is sent. Run **UpdateSFX.cmd** to retry or refresh. Search and preview hosts see your network address. Editing uses local files and works offline. The filter checks titles and tags, decodes each candidate, rejects silence, excessive clipping and long tails, trims padding and levels peaks. Check the WAV and source metadata in **sfx/Openverse** before publishing. When a category is unavailable the editor synthesizes a short matching sound in **sfx/Generated**. Removing a downloaded WAV switches to that fallback.

Reel Editor and Templates substitute matching effects for planned clicks, pops, impacts or whooshes, with local synthesis as fallback. Reel Editor's effects switch still controls them. AutoEdit and ProEdit mark strong reference changes and leave routine cuts quiet. If no strong change is found, a multi-shot edit gets a whoosh at the strongest available cut. Edit **effect** in timeline.json to **"click"**, **"pop"**, **"whoosh"**, **"impact"** or **null**, then drag the file onto ReRender.cmd. Look beside reel.mp4 for effects.json with actual placements and credits. Effects are spaced apart and attenuated under voiceover.wav. Listen before publishing, since scene changes and audio metadata can't guarantee a creative match.

## Photo reference editing

Open **Edit.cmd → Media → Match photo**. Choose your source photo and a reference. The currently selected image can serve as the source. Set colour strength and click **Add to timeline**.

- Automatic mode separates up to eight disconnected foreground regions using the local subject mask. It pairs them by size, matches colour and contrast, and fits each subject into the corresponding reference region. Unmatched subjects keep their relative positions. Background holes are estimated by inpainting.
- For manual placement, draw a rectangle in the source and then one in the reference. Repeat in order for up to eight pairs. This replaces automatic detection. Boxes preserve rectangular edges. Use the Inspector cutout controls for further isolation.
- The result is a five-second scene at the end of the project. An empty project adopts the closest available aspect ratio. Scroll down the timeline to edit each Element track, move it in Preview, animate it or adjust colour. Use **＋ Title** to recreate text as editable type.
- **Save PNG** exports the current frame at project resolution. **Save as** keeps the editable project. Keep the original files and **out/photos** alongside the project. **Export MP4** renders animation.
- First use downloads Python dependencies and, for automatic mode, segmentation weights. Photos are processed locally. Touching subjects can merge, and complex backgrounds may show fill artifacts. This does not reconstruct original design layers, read text or recreate fonts.

Automatic effects still respect deliberate silence, disabled effects, spacing limits and null timeline cues.
