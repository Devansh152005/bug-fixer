# How the video was made

An AI agent, Claude Code, wrote the script, controlled the browser, generated the voice-over and edited the video. I directed it and approved the script before recording.

## My prompts

1. "fix the weakness first and then update these documents and commit them, after that we can start on the video"
2. "yes go ahead" (approving the video plan and installing ffmpeg)
3. "i think you can improve the what i would improve part and make it a little better"
4. "i approve the script and i would like to go ahead with Zira"

## What is real and what was added

- **Real:** every report was sent through the actual page to the running project, and the real Copilot agent made every fix. The commits are in this repository.
- **Added:** the mouse pointer, zooming, captions and voice-over. The diagram, commit, code and "known problems" screens are slides; the last three show text taken from this repository.
- **Sped up:** the four waits for the agent play at 10x and are labelled on screen.
- **Automated:** Chrome accepted its screen-sharing prompt automatically, so the prompt isn't visible.
- **Two recordings:** in the first, the agent fixed the discount bug completely on its first try (`958cd75`). That fix was undone (`6cf4c5e`) and the video from section 5 onward was recorded again. The earlier report was scrolled out of view first, because its text contained the answer. The video says on screen that this is the second recording.

The voice is Microsoft Zira, built into Windows. The recording was assembled with ffmpeg.
