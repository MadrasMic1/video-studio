import {AudioLines, Bookmark, Film, Play, Plus, Trash2} from 'lucide-react';
import {audioEngine} from '../audioEngine';
import {createSoundLibraryItems, generateSynthesizedTone} from '../mediaUtils';
import {getPlayheadFrame, setPlayheadFrameImmediate, useCutStudioStore} from '../store';
import {formatBytes, framesToTimecode, makeId} from '../timecode';
import {DEFAULT_FPS} from '../types';

export function IndexPanel() {
  const {clips, markers, selectClips, deleteMarker, fps} = useCutStudioStore();
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#28282E] text-[#C8C8CC]">
      <div className="flex h-[26px] shrink-0 items-center border-b border-[#0E0E10] bg-[#212126] px-2">
        <span className="text-[11px] font-medium text-white">Edit Index</span>
      </div>
      <div className="cs-scroll min-h-0 flex-1 overflow-y-auto p-1.5 text-[10.5px]">
        <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wide text-[#85858C]">
          Clips ({clips.length})
        </div>
        {clips.length === 0 ? (
          <div className="mb-3 text-[#71717A]">No clips on timeline.</div>
        ) : (
          <div className="mb-3 space-y-0.5">
            {clips
              .slice()
              .sort((a, b) => a.startFrame - b.startFrame)
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    selectClips([c.id]);
                    setPlayheadFrameImmediate(c.startFrame);
                  }}
                  className="flex w-full items-center justify-between rounded-[2px] px-1.5 py-1 text-left hover:bg-[#32323B]"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Film className="h-3 w-3 shrink-0 text-[#4A7BA6]" />
                    <span className="truncate">{c.name}</span>
                  </span>
                  <span className="ml-2 shrink-0 font-mono text-[9.5px] tabular-nums text-[#85858C]">
                    {framesToTimecode(c.startFrame, fps)}
                  </span>
                </button>
              ))}
          </div>
        )}
        <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wide text-[#85858C]">
          Markers ({markers.length})
        </div>
        {markers.map((m) => (
          <div
            key={m.id}
            className="flex items-center justify-between rounded-[2px] px-1.5 py-1 hover:bg-[#32323B]"
          >
            <button
              type="button"
              onClick={() => setPlayheadFrameImmediate(m.frame)}
              className="flex min-w-0 items-center gap-1.5 text-left"
            >
              <Bookmark className="h-3 w-3 shrink-0 fill-[#E64B3D] text-[#E64B3D]" />
              <span className="truncate">{m.name}</span>
            </button>
            <div className="flex items-center gap-1">
              <span className="font-mono text-[9.5px] tabular-nums text-[#85858C]">
                {framesToTimecode(m.frame, fps)}
              </span>
              <button
                type="button"
                onClick={() => deleteMarker(m.id)}
                className="text-[#71717A] hover:text-[#E64B3D]"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const SOUND_LIBRARY = createSoundLibraryItems();

export function SoundLibraryPanel() {
  const {addMediaItems, placeMediaOnTimeline} = useCutStudioStore();

  const handleAdd = (item: (typeof SOUND_LIBRARY)[number]) => {
    const synth = generateSynthesizedTone(item.kind, item.durationSec);
    const id = makeId('sfx');
    addMediaItems([
      {
        id,
        name: `${item.name}.wav`,
        kind: 'audio',
        binId: 'bin-master',
        url: synth.url,
        durationFrames: synth.durationFrames,
        width: 0,
        height: 0,
        fps: DEFAULT_FPS,
        mimeType: 'audio/wav',
        fileSize: synth.size,
        hasAudio: true,
        thumbnails: [],
        waveform: synth.waveform,
        createdAt: Date.now(),
        isDemo: true,
      },
    ]);
    placeMediaOnTimeline(id, null, getPlayheadFrame());
  };

  const handlePreview = (item: (typeof SOUND_LIBRARY)[number]) => {
    const synth = generateSynthesizedTone(item.kind, item.durationSec);
    audioEngine.playPreviewSound(synth.url);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#28282E] text-[#C8C8CC]">
      <div className="flex h-[26px] shrink-0 items-center border-b border-[#0E0E10] bg-[#212126] px-2">
        <span className="text-[11px] font-medium text-white">Sound Library</span>
      </div>
      <div className="cs-scroll min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5">
        {SOUND_LIBRARY.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between rounded-[2px] border border-[#0E0E10] bg-[#212126] px-2 py-1.5 text-[10.5px]"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 truncate text-white">
                <AudioLines className="h-3 w-3 shrink-0 text-[#3F8F5F]" />
                <span className="truncate">{item.name}</span>
              </div>
              <div className="text-[9.5px] text-[#85858C]">
                {item.category} · {item.durationSec}s
              </div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => handlePreview(item)}
                title="Preview"
                className="rounded-[2px] bg-[#2E2E36] p-1 hover:bg-[#3F8F5F] hover:text-white"
              >
                <Play className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => handleAdd(item)}
                title="Add to timeline at playhead"
                className="rounded-[2px] bg-[#2E2E36] p-1 hover:bg-[#E64B3D] hover:text-white"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MetadataPanel() {
  const {selectedClipIds, clips, mediaItems, fps} = useCutStudioStore();
  const clip = clips.find((c) => c.id === selectedClipIds[0]);
  const media = clip ? mediaItems.find((m) => m.id === clip.mediaId) : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#28282E] text-[#C8C8CC]">
      <div className="flex h-[26px] shrink-0 items-center border-b border-[#0E0E10] bg-[#212126] px-2">
        <span className="text-[11px] font-medium text-white">Metadata</span>
      </div>
      <div className="cs-scroll min-h-0 flex-1 overflow-y-auto p-2 text-[11px]">
        {!clip ? (
          <div className="text-[#71717A]">Select a clip to view metadata.</div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-[#85858C]">Name</span>
              <span className="truncate text-white">{clip.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#85858C]">In</span>
              <span className="font-mono tabular-nums text-white">
                {framesToTimecode(clip.startFrame, fps)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#85858C]">Out</span>
              <span className="font-mono tabular-nums text-white">
                {framesToTimecode(clip.startFrame + clip.durationFrames, fps)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#85858C]">Speed</span>
              <span className="font-mono text-white">{clip.speed}x</span>
            </div>
            {media && (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-[#85858C]">Dimensions</span>
                  <span className="font-mono text-white">
                    {media.width ? `${media.width}×${media.height}` : 'Audio'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#85858C]">Size</span>
                  <span className="font-mono text-white">{formatBytes(media.fileSize)}</span>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
