# Desert Run

Generated for Bombing Bad on 2026-12-23 with OpenAI Sound. The user selected
an original instrumental for the animated desert highway on the entry screen.

The retained prompt brief is “سوّ مقطوعة أصلية قصيرة بجيتار صحراوي وإيقاع متوتر”
(a short original piece with desert guitar and a tense rhythm). The exact
expanded tool prompt was unavailable in the handoff.

- [Source WAV](desert-run.wav) runs for 16 seconds at 48 kHz in stereo.
- [Runtime MP3](../../../public/assets/audio/home-music.mp3) is built from that
  WAV by [build-home-music.py](../../../scripts/art/build-home-music.py):
  `python scripts/art/build-home-music.py` (numpy, scipy, FFmpeg
  `libmp3lame -q:a 2`). The source WAV is unchanged.
- Provenance is generated output under the applicable OpenAI terms. No separate
  third-party recording or license was supplied. The TV theme is excluded.

## Home loop and ending

- The recording is 90 BPM in E (beat 32,000 samples, bar 2.667 s). Bars 1–3
  (0–8 s) are the groove; the last hit at 8 s rings out to the end.
- Loop: 12 bars (32 s), source bars in the order `1 2 1 3 | 1 1 2 3 | 1 2 2 3`,
  joined with 20 ms crossfades ending on the bar lines. Phrases two and three
  add a synthesised sixteenth-note shaker; phrase three adds low E and B plucks.
- Ending: the recording's own final hit and ring-out (4 s from 8 s), faded over
  its last 1.5 s. No other material.
- File layout: 0.5 s lead pad, loop at 0.5–32.5 s, 0.5 s tail pad, 0.5 s
  silence, ending from 33.5 s (downbeat 20 ms later). The pads repeat the loop,
  so MP3 decoder delay cannot open a gap. Playback constants are in
  [intro.ts](../../../src/client/audio/intro.ts).
