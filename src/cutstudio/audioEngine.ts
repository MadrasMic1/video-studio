import {dbToGain, framesToSeconds} from './timecode';
import {Clip, DEFAULT_FPS, MediaItem, Track, Transition} from './types';

interface ActiveBufferSource {
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: StereoPannerNode;
  trackId: string;
  clipId: string;
}

/**
 * Single master playback clock backed by AudioContext.currentTime.
 * Decodes audio buffers for audio clips and video clips with audio, routes them
 * through per-track Gain + Panner + Analyser nodes into a Master Gain + Analyser.
 */
class CutStudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private trackNodes = new Map<
    string,
    {gain: GainNode; panner: StereoPannerNode; analyser: AnalyserNode}
  >();
  private decodedBuffers = new Map<string, AudioBuffer>();
  private activeSources = new Map<string, ActiveBufferSource>();
  private loadingUrls = new Set<string>();
  private playbackStartCtxTime = 0;
  private playbackStartFrame = 0;
  private playbackRate = 1;
  private isPlaying = false;
  private masterMeterData = new Float32Array(256);
  private trackMeterData = new Float32Array(256);

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 512;
      this.masterGain.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getTrackNodes(trackId: string) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    let nodes = this.trackNodes.get(trackId);
    if (!nodes) {
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      gain.connect(panner);
      panner.connect(analyser);
      analyser.connect(this.masterGain);
      nodes = {gain, panner, analyser};
      this.trackNodes.set(trackId, nodes);
    }
    return nodes;
  }

  public async preloadMedia(url: string): Promise<AudioBuffer | null> {
    if (!url || this.decodedBuffers.has(url)) {
      return this.decodedBuffers.get(url) ?? null;
    }
    if (this.loadingUrls.has(url)) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    this.loadingUrls.add(url);
    try {
      const res = await fetch(url);
      const arr = await res.arrayBuffer();
      const buffer = await ctx.decodeAudioData(arr);
      this.decodedBuffers.set(url, buffer);
      return buffer;
    } catch {
      return null;
    } finally {
      this.loadingUrls.delete(url);
    }
  }

  public getCurrentFrame(fps = DEFAULT_FPS): number {
    if (!this.isPlaying || !this.ctx) return this.playbackStartFrame;
    const elapsedSec = Math.max(0, this.ctx.currentTime - this.playbackStartCtxTime);
    return this.playbackStartFrame + elapsedSec * fps * this.playbackRate;
  }

  public updateTrackMixer(
    tracks: Track[],
    masterVolumeDb: number,
    masterMuted: boolean,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(
      masterMuted ? 0 : dbToGain(masterVolumeDb),
      now,
      0.015,
    );

    const anySolo = tracks.some((t) => t.kind === 'audio' && t.solo);
    for (const track of tracks) {
      if (track.kind !== 'audio') continue;
      const nodes = this.getTrackNodes(track.id);
      if (!nodes) continue;
      const audible = anySolo ? track.solo : !track.muted;
      nodes.gain.gain.setTargetAtTime(
        audible ? dbToGain(track.volumeDb) : 0,
        now,
        0.015,
      );
      nodes.panner.pan.setTargetAtTime(track.pan, now, 0.015);
    }
  }

  public startPlayback(
    startFrame: number,
    rate: number,
    clips: Clip[],
    tracks: Track[],
    mediaById: Record<string, MediaItem>,
    transitions: Transition[],
    masterVolumeDb: number,
    masterMuted: boolean,
    fps = DEFAULT_FPS,
  ): void {
    this.stopSources();
    const ctx = this.ensureContext();
    this.playbackStartFrame = startFrame;
    this.playbackRate = rate;
    this.isPlaying = true;
    this.playbackStartCtxTime = ctx ? ctx.currentTime : performance.now() / 1000;

    if (!ctx) return;
    this.updateTrackMixer(tracks, masterVolumeDb, masterMuted);
    // Only schedule Web Audio buffers for forward normal/variable playback
    if (rate <= 0) return;

    const audioTrackIds = new Set(tracks.filter((t) => t.kind === 'audio').map((t) => t.id));
    for (const clip of clips) {
      if (!clip.enabled || !audioTrackIds.has(clip.trackId)) continue;
      const media = mediaById[clip.mediaId];
      if (!media || !media.hasAudio) continue;
      const clipEnd = clip.startFrame + clip.durationFrames;
      if (clipEnd <= startFrame) continue;

      const schedule = (buffer: AudioBuffer) => {
        if (!this.isPlaying || !this.ctx) return;
        const currentTimelineFrame = this.getCurrentFrame(fps);
        if (currentTimelineFrame >= clipEnd) return;

        const nodes = this.getTrackNodes(clip.trackId);
        if (!nodes) return;

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = Math.max(0.25, Math.min(4, clip.speed * rate));

        const clipGain = this.ctx.createGain();
        const clipPan = this.ctx.createStereoPanner();
        clipPan.pan.value = clip.pan;

        const baseGain = dbToGain(clip.volume);
        const now = this.ctx.currentTime;
        const startOffsetFrames = Math.max(0, currentTimelineFrame - clip.startFrame);
        const delaySec =
          Math.max(0, clip.startFrame - currentTimelineFrame) / (fps * rate);
        const sourceOffsetSec =
          framesToSeconds(clip.sourceInFrame, fps) +
          framesToSeconds(startOffsetFrames, fps) * clip.speed;
        const remainingDurSec =
          framesToSeconds(clip.durationFrames - startOffsetFrames, fps) / rate;

        if (sourceOffsetSec >= buffer.duration || remainingDurSec <= 0.01) return;

        const playAt = now + delaySec;
        clipGain.gain.setValueAtTime(baseGain, playAt);

        // Clip fade in
        const fadeInSec = framesToSeconds(clip.fadeIn, fps) / rate;
        if (fadeInSec > 0.01 && startOffsetFrames < clip.fadeIn) {
          const already = framesToSeconds(startOffsetFrames, fps) / rate;
          const startLevel = baseGain * Math.min(1, already / fadeInSec);
          clipGain.gain.setValueAtTime(Math.max(0.0001, startLevel), playAt);
          clipGain.gain.linearRampToValueAtTime(baseGain, playAt + (fadeInSec - already));
        }

        // Clip fade out
        const fadeOutSec = framesToSeconds(clip.fadeOut, fps) / rate;
        if (fadeOutSec > 0.01) {
          const endAt = playAt + remainingDurSec;
          const fadeStartAt = Math.max(playAt, endAt - fadeOutSec);
          clipGain.gain.setValueAtTime(baseGain, fadeStartAt);
          clipGain.gain.linearRampToValueAtTime(0.0001, endAt);
        }

        // Audio cross fade transitions touching this clip
        for (const tr of transitions) {
          if (tr.type !== 'audio-cross-fade') continue;
          const half = tr.durationFrames / 2;
          if (tr.toClipId === clip.id) {
            const trStart = Math.max(playAt, now + (tr.cutFrame - half - currentTimelineFrame) / (fps * rate));
            const trEnd = trStart + framesToSeconds(tr.durationFrames, fps) / rate;
            if (trEnd > playAt) {
              clipGain.gain.setValueAtTime(0.0001, trStart);
              clipGain.gain.linearRampToValueAtTime(baseGain, trEnd);
            }
          }
          if (tr.fromClipId === clip.id) {
            const trStart = Math.max(playAt, now + (tr.cutFrame - half - currentTimelineFrame) / (fps * rate));
            const trEnd = trStart + framesToSeconds(tr.durationFrames, fps) / rate;
            if (trEnd > playAt) {
              clipGain.gain.setValueAtTime(baseGain, trStart);
              clipGain.gain.linearRampToValueAtTime(0.0001, trEnd);
            }
          }
        }

        source.connect(clipGain);
        clipGain.connect(clipPan);
        clipPan.connect(nodes.gain);

        const maxDur = Math.max(0.01, (buffer.duration - sourceOffsetSec) / source.playbackRate.value);
        try {
          source.start(playAt, sourceOffsetSec, Math.min(remainingDurSec, maxDur));
          this.activeSources.set(clip.id, {
            source,
            gain: clipGain,
            panner: clipPan,
            trackId: clip.trackId,
            clipId: clip.id,
          });
          source.onended = () => {
            this.activeSources.delete(clip.id);
          };
        } catch {
          // ignore scheduling errors
        }
      };

      const cached = this.decodedBuffers.get(media.url);
      if (cached) {
        schedule(cached);
      } else {
        this.preloadMedia(media.url).then((buf) => {
          if (buf && this.isPlaying) schedule(buf);
        });
      }
    }
  }

  public stopSources(): void {
    for (const active of this.activeSources.values()) {
      try {
        active.source.stop();
        active.source.disconnect();
        active.gain.disconnect();
        active.panner.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
  }

  public stopPlayback(atFrame?: number): void {
    this.stopSources();
    this.isPlaying = false;
    if (typeof atFrame === 'number') {
      this.playbackStartFrame = atFrame;
    }
  }

  public playPreviewSound(url: string): void {
    this.preloadMedia(url).then((buf) => {
      if (!buf || !this.ctx || !this.masterGain) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.masterGain);
      src.start();
    });
  }

  public getTrackLevel(trackId: string): number {
    if (!this.isPlaying) return 0;
    const nodes = this.trackNodes.get(trackId);
    if (!nodes) return 0;
    nodes.analyser.getFloatTimeDomainData(this.trackMeterData);
    let sum = 0;
    for (let i = 0; i < this.trackMeterData.length; i++) {
      sum += this.trackMeterData[i] * this.trackMeterData[i];
    }
    const rms = Math.sqrt(sum / this.trackMeterData.length);
    return Math.min(1, rms * 2.8);
  }

  public getMasterLevel(): number {
    if (!this.isPlaying || !this.masterAnalyser) return 0;
    this.masterAnalyser.getFloatTimeDomainData(this.masterMeterData);
    let sum = 0;
    for (let i = 0; i < this.masterMeterData.length; i++) {
      sum += this.masterMeterData[i] * this.masterMeterData[i];
    }
    const rms = Math.sqrt(sum / this.masterMeterData.length);
    return Math.min(1, rms * 2.8);
  }
}

export const audioEngine = new CutStudioAudioEngine();
