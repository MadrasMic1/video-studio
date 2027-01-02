import {useEffect, useRef} from 'react';
import {audioEngine} from '../audioEngine';
import {useCutStudioStore} from '../store';
import {formatDb} from '../timecode';

export function MixerPanel() {
  const {
    tracks,
    updateTrack,
    masterVolumeDb,
    setMasterVolumeDb,
    masterMuted,
    toggleMasterMute,
    isPlaying,
  } = useCutStudioStore();

  const audioTracks = tracks
    .filter((t) => t.kind === 'audio')
    .sort((a, b) => a.order - b.order);

  const meterRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    let raf = 0;
    const updateMeters = () => {
      for (const t of audioTracks) {
        const el = meterRefs.current[t.id];
        if (!el) continue;
        const lvl = isPlaying ? audioEngine.getTrackLevel(t.id) : 0;
        el.style.height = `${Math.round(lvl * 100)}%`;
      }
      const mainEl = meterRefs.current['MAIN'];
      if (mainEl) {
        const lvl = isPlaying ? audioEngine.getMasterLevel() : 0;
        mainEl.style.height = `${Math.round(lvl * 100)}%`;
      }
      if (isPlaying) {
        raf = requestAnimationFrame(updateMeters);
      }
    };
    updateMeters();
    return () => cancelAnimationFrame(raf);
  }, [audioTracks, isPlaying]);

  return (
    <div className="flex h-full shrink-0 flex-col border-l border-[#0E0E10] bg-[#28282E] text-[#C8C8CC] select-none">
      <div className="flex h-[26px] shrink-0 items-center justify-between border-b border-[#0E0E10] bg-[#212126] px-2">
        <span className="text-[11px] font-medium text-white">Mixer</span>
      </div>

      <div className="cs-scroll flex min-h-0 flex-1 overflow-x-auto p-1.5 gap-1">
        {audioTracks.map((track) => (
          <div
            key={track.id}
            className="flex w-[56px] shrink-0 flex-col items-center rounded-[2px] border border-[#0E0E10] bg-[#212126] p-1"
          >
            <span className="mb-1 text-[10px] font-semibold text-white">{track.name}</span>

            {/* Pan */}
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={track.pan}
              onChange={(e) => updateTrack(track.id, {pan: Number(e.target.value)})}
              title={`Pan: ${track.pan.toFixed(2)}`}
              className="mb-1.5 h-1 w-full cursor-pointer accent-[#C8C8CC]"
            />

            {/* Solo / Mute */}
            <div className="mb-1.5 flex w-full gap-0.5">
              <button
                type="button"
                onClick={() => updateTrack(track.id, {solo: !track.solo})}
                className={`flex-1 rounded-[2px] py-0.5 text-[9.5px] font-semibold ${
                  track.solo ? 'bg-[#D4A62A] text-black' : 'bg-[#2E2E36] text-[#A0A0AA]'
                }`}
              >
                S
              </button>
              <button
                type="button"
                onClick={() => updateTrack(track.id, {muted: !track.muted})}
                className={`flex-1 rounded-[2px] py-0.5 text-[9.5px] font-semibold ${
                  track.muted ? 'bg-[#E64B3D] text-white' : 'bg-[#2E2E36] text-[#A0A0AA]'
                }`}
              >
                M
              </button>
            </div>

            {/* Meter + Fader */}
            <div className="flex min-h-0 flex-1 items-center justify-center gap-1.5 py-1">
              <div className="relative h-full w-[6px] overflow-hidden rounded-[1px] bg-[#141417]">
                <div
                  ref={(el) => {
                    meterRefs.current[track.id] = el;
                  }}
                  className="absolute bottom-0 left-0 right-0 bg-[#3F8F5F]"
                  style={{height: '0%'}}
                />
              </div>
              <input
                type="range"
                min={-48}
                max={12}
                step={0.5}
                value={track.volumeDb}
                onChange={(e) => updateTrack(track.id, {volumeDb: Number(e.target.value)})}
                style={{writingMode: 'vertical-lr', direction: 'rtl'}}
                className="h-full w-3 cursor-pointer accent-[#C8C8CC]"
              />
            </div>

            <span className="mt-1 font-mono text-[9px] tabular-nums text-[#85858C]">
              {formatDb(track.volumeDb).replace(' dB', '')}
            </span>
          </div>
        ))}

        {/* Main Bus */}
        <div className="flex w-[60px] shrink-0 flex-col items-center rounded-[2px] border border-[#0E0E10] bg-[#1E1E24] p-1">
          <span className="mb-1 text-[10px] font-semibold text-[#E64B3D]">Main</span>
          <div className="mb-1.5 h-[4px]" />
          <div className="mb-1.5 flex w-full">
            <button
              type="button"
              onClick={toggleMasterMute}
              className={`w-full rounded-[2px] py-0.5 text-[9.5px] font-semibold ${
                masterMuted ? 'bg-[#E64B3D] text-white' : 'bg-[#2E2E36] text-[#A0A0AA]'
              }`}
            >
              M
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center gap-1.5 py-1">
            <div className="relative h-full w-[8px] overflow-hidden rounded-[1px] bg-[#141417]">
              <div
                ref={(el) => {
                  meterRefs.current['MAIN'] = el;
                }}
                className="absolute bottom-0 left-0 right-0 bg-[#E64B3D]"
                style={{height: '0%'}}
              />
            </div>
            <input
              type="range"
              min={-48}
              max={12}
              step={0.5}
              value={masterVolumeDb}
              onChange={(e) => setMasterVolumeDb(Number(e.target.value))}
              style={{writingMode: 'vertical-lr', direction: 'rtl'}}
              className="h-full w-3 cursor-pointer accent-[#E64B3D]"
            />
          </div>
          <span className="mt-1 font-mono text-[9px] tabular-nums text-white">
            {formatDb(masterVolumeDb).replace(' dB', '')}
          </span>
        </div>
      </div>
    </div>
  );
}
