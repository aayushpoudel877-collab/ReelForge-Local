# ReelForge Local

[Download ZIP](https://github.com/aayushpoudel877-collab/ReelForge-Local/archive/refs/heads/main.zip) · [Windows source checks](https://github.com/aayushpoudel877-collab/ReelForge-Local/actions)

A Windows x64 setup kit for vertical reels. Cut footage in Shotcut, build motion graphics with Remotion, transcribe audio locally with Whisper medium and optionally generate short silent shots with Wan 2.1. No inference API key. **Preview release** — end-to-end installation and GPU inference still need hardware validation.

## Start here

1. Download the ZIP on the target PC and extract all files together. Alternatively clone this repo. Review the scripts before running. If Windows marks the downloaded scripts as unsigned and blocks them, use a reviewed Git clone or contact your administrator.
2. Double-click **Setup.cmd** as a standard user. Pick a short local parent path like D:\Video. Setup creates D:\Video\ReelForge. Keep this folder private and separate from the source repository.
3. Choose **Yes** for the generation pack or **No** for editing and captions only. Allow time for downloads. Keep the window open until you see the verification result and status table.

| Choice | Suggested machine | Setup downloads |
|---|---|---|
| Editor + captions | Windows 10/11 x64, 16 GB RAM, 10 GB free | Shotcut, Remotion and browser runtime, official skills, whisper.cpp and multilingual medium |
| Add generation | Same OS, modern NVIDIA RTX with BF16, current CUDA 12.8 compatible driver, 12 GB+ VRAM, 32 GB+ RAM, 50 GB free, Python 3.10–3.12 | Above plus isolated Python environment, CUDA PyTorch and Wan 2.1 T2V 1.3B Diffusers weights |

These are planning estimates. Generation can be slow and can exceed available memory. AMD, Intel and CPU-only PCs should choose No. The generator uses the default CUDA device. Wan produces 432 by 768 draft shots, 49 frames at 16 fps. The Remotion test is full HD portrait.

## What setup does

Checks installed tools and available Python packages. HyperFrames is informational. Missing Node LTS (minimum 18), Git, FFmpeg with ffprobe, or Python for generation trigger a separate confirmation because winget user installs affect the Windows profile and PATH. Decline to stop. For a workspace-only project installation, have those tools on PATH first. Windows, package managers and applications may still write normal settings and caches outside the project.

Setup creates a blank reel-editor project, uses the noninteractive skills CLI with only [remotion-dev/skills](https://github.com/remotion-dev/skills), and copies skills to .agents/skills in the workspace. No third-party agent skills, agent subscriptions, or Antigravity installation. Open the ReelForge folder in your agent to discover the skills.

It verifies a pinned [Shotcut ZIP](https://github.com/mltframework/shotcut/releases/tag/v26.11.15) by SHA-256, installs [Whisper](https://www.remotion.dev/docs/install-whisper-cpp) and optionally downloads [Wan](https://huggingface.co/Wan-AI/Wan2.1-T2V-1.3B-Diffusers). Some upstream packages and model revisions are fetched at setup time and can change. Review their terms including [Remotion licensing](https://www.remotion.dev/license) before company use.

The only automatic render is **out/test.mp4**. Look for “Setup OK”. ffprobe checks 1080 × 1920, 30 fps, 90 frames and three seconds. Setup never scans your media. Repeated setup refreshes managed scripts, official skill copies and the test file. Keep custom work under other names.

## After installation

| File inside ReelForge | Use |
|---|---|
| Edit.cmd | Launch the Shotcut timeline. Select a vertical 1080 × 1920, 30 fps video mode for reels. |
| Studio.cmd | Open the blank Remotion project. Edit reel-editor/src. The setup card has a separate entry point. |
| Captions.cmd | Drag a media file onto this launcher to create mono WAV and timestamped JSON in out. Review timing and spelling before publishing. |
| Generate.cmd | Full pack only. Enter an English shot description. Output goes to broll. |

Keep source clips in raw, inserts in broll, sound in music and sfx, reaction clips in memes and exports in out.

## Recovery

The first failed command stops setup. Read the error above the table. For missing winget, install Microsoft App Installer. If a package lacks user scope or needs elevation, have an administrator install the named prerequisite separately. Restart if Windows requests it. Check node, npm, git, ffmpeg and ffprobe in a new terminal and reopen Setup.cmd with the same parent. If an interrupted download or scaffold left partial files, use a fresh parent. Never delete a workspace containing projects to retry setup.

The GitHub workflow parses source and checks required strings. It does not install dependencies, exercise the folder dialog or prove render or inference success.
