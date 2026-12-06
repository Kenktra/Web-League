---
name: audio-production-mixing
description: >-
  Music composition structure, adaptive stems, licensing compliance, SFX synthesis/design,
  loudness/peak calibration (dBFS/RMS), click-free looping, 2D/3D spatialization, and audio
  format optimization. Use for music creation, SFX engineering, mixing, or audio QA.
---

# Audio Production, Music Composition & Sound Engineering

Create original, rights-clean music and crisp, balanced, clipping-free SFX ready for real-time game and application integration.

## When to use

- Designing musical direction, themes, BPM/key sheets, adaptive stems, or procedural music (`music-composer`).
- Synthesizing, trimming, calibrating, spatializing, and optimizing SFX and ambiances (`sound-engineer`).
- Pair with `audio-design` for engine bus architecture, logarithmic sliders, ducking, and beat-sync code (`audio-designer`).

## Music Composition & Licensing (`music-composer`)

1. **Musical Bible:** define instrument palette, leitmotifs, key/scale, BPM, time signature, and target mood per screen/biome/phase.
2. **Adaptive Architectures:**
   - *Vertical layering:* synchronized stems of identical length/BPM (`base`, `combat_perc`, `tension_lead`) that fade in/out seamlessly.
   - *Horizontal branching:* `intro → loop_A → bridge → loop_B → stinger/outro` with bar/beat transition markers.
3. **Click-Free Seamless Loops:** calculate exact bar duration (`seconds = (bars * beats_per_bar * 60) / BPM`), preserve reverb tails cleanly (wrap tail into loop start or crossfade seamlessly), and align zero-crossings to eliminate pops.
4. **Strict Rights Compliance:** use only 100% original compositions (procedural/MIDI/authored) or explicitly verified permissive licenses (e.g., CC0 / documented CC-BY attribution). Record provenance in `.agents/coordination/asset-inventory.md`.

## Sound Engineering & Mixing (`sound-engineer`)

1. **Hierarchy of Mix:** `UI / Critical Alerts & Dialogue` > `Player Action & Combat SFX` > `Music` > `Environment Ambience`.
2. **Clean Signal Standards:**
   - **Peak ceiling:** `<= -1.0 dBFS` (zero hard digital clipping: `0` saturated samples).
   - **Attack latency:** trim leading silence (`< 2 ms` onset) on combat impacts, jumps, and UI clicks so feedback feels immediate.
   - **Anti-click edges:** apply `2–5 ms` fade-in/fade-out on non-looping clips; verify zero DC offset.
   - **Anti-repetition:** ship 3–5 subtle takes OR specify pitch (`±3–8%`) / filter / gain variation ranges for `audio-designer`.
3. **Spatialization Rules:**
   - **Mandatory Mono** for any 3D positional audio source (stereo clips break 3D panning/attenuation in Godot, Unity, Unreal, and WebAudio `PannerNode`).
   - Specify `refDistance`, `maxDistance`, rolloff curve, and polyphony cap per sound group.
4. **Format Optimization:**
   - Short frequent SFX → uncompressed PCM `.wav` (or light `.ogg`) preloaded in RAM.
   - Long music / ambiances → compressed `.ogg` (Vorbis/Opus) or `.mp3` streamed/lazy-loaded to protect memory and web download size.
   - *Local environment note:* Python 3.12 stdlib (`wave`, `math`, `struct`) is available for procedural `.wav` generation and full acoustic QA; `ffmpeg` is not installed by default — verify before invoking `.ogg`/`.mp3` encoding and provide exact `ffmpeg` commands if absent.

## Verify (Python stdlib `wave` + `struct` + `math`)

Run a real Python audit on every delivered `.wav` file reporting:
- Sample rate, channels (`1=mono` / `2=stereo`), bit depth, exact duration (`ms`).
- Peak amplitude (`dBFS`, fail if `> -1.0 dBFS`), RMS level (`dBFS`), clipped sample count (must be `0`), DC offset (`|mean| < 0.01`).
- Leading silence duration (flag if `> 10 ms` on impacts/UI) and start/end boundary jump on looping files.

## Related skills

- `audio-design` — game engine bus layout, dB sliders, ducking, beat sync.
- `asset-management` — audio inventory, naming, and rights tracking.
- `optimize-audio` / `godot-audio` — engine-specific audio compression/import.
