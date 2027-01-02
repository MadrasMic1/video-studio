import {
  Film,
  Folder,
  FolderPlus,
  Grid,
  Image as ImageIcon,
  List,
  Music,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {buildDemoProject} from '../mediaUtils';
import {getPlayheadFrame, useCutStudioStore} from '../store';
import {framesToTimecode} from '../timecode';
import {MediaItem} from '../types';

interface MediaPoolPanelProps {
  onImportFiles: (files: FileList | File[]) => void;
  onTriggerImport: () => void;
  studioGeneratedCount?: number;
  onImportStudioGenerated?: () => void;
}

export function MediaPoolPanel({
  onImportFiles,
  onTriggerImport,
  studioGeneratedCount = 0,
  onImportStudioGenerated,
}: MediaPoolPanelProps) {
  const {
    bins,
    activeBinId,
    setActiveBin,
    addBin,
    renameBin,
    deleteBin,
    mediaItems,
    removeMediaItem,
    mediaSearch,
    setMediaSearch,
    mediaSortBy,
    setMediaSortBy,
    mediaViewMode,
    setMediaViewMode,
    openInSourceViewer,
    placeMediaOnTimeline,
    sourceMediaId,
    tracks,
    loadDemoData,
    fps,
  } = useCutStudioStore();

  const [isDragOver, setIsDragOver] = useState(false);
  const [editingBinId, setEditingBinId] = useState<string | null>(null);
  const [hoverScrub, setHoverScrub] = useState<Record<string, number>>({});

  const visibleItems = useMemo(() => {
    const q = mediaSearch.trim().toLowerCase();
    return mediaItems
      .filter((m) => (activeBinId === 'bin-master' ? true : m.binId === activeBinId))
      .filter((m) => (!q ? true : m.name.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (mediaSortBy === 'kind') return a.kind.localeCompare(b.kind);
        if (mediaSortBy === 'duration') return b.durationFrames - a.durationFrames;
        return a.name.localeCompare(b.name);
      });
  }, [mediaItems, activeBinId, mediaSearch, mediaSortBy]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  const handleDragStart = (e: React.DragEvent, item: MediaItem) => {
    e.dataTransfer.setData(
      'application/x-cutstudio-media',
      JSON.stringify({mediaId: item.id}),
    );
    e.dataTransfer.effectAllowed = 'copy';
  };

  const renderThumb = (item: MediaItem) => {
    const scrubRatio = hoverScrub[item.id];
    const thumbIdx =
      item.thumbnails.length > 0
        ? Math.min(
            item.thumbnails.length - 1,
            Math.floor((scrubRatio ?? 0) * item.thumbnails.length),
          )
        : 0;
    const src = item.thumbnails[thumbIdx];

    if (src) {
      return (
        <div className="relative h-full w-full overflow-hidden bg-black">
          <img
            src={src}
            alt={item.name}
            draggable={false}
            className="h-full w-full object-cover"
          />
          {scrubRatio !== undefined && item.kind === 'video' && (
            <div
              className="pointer-events-none absolute bottom-0 top-0 w-[1px] bg-[#E64B3D]"
              style={{left: `${scrubRatio * 100}%`}}
            />
          )}
        </div>
      );
    }

    if (item.kind === 'audio') {
      const wf = item.waveform ?? [];
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#1E3328] px-1">
          {wf.length > 0 ? (
            <div className="flex h-[70%] w-full items-center gap-[1px]">
              {wf.slice(0, 32).map((v, i) => (
                <div
                  key={i}
                  className="flex-1 bg-[#5EC185]"
                  style={{height: `${Math.max(10, v * 100)}%`}}
                />
              ))}
            </div>
          ) : (
            <Music className="h-4 w-4 text-[#5EC185]" />
          )}
        </div>
      );
    }

    return (
      <div className="flex h-full w-full items-center justify-center bg-[#1B1B1F]">
        {item.kind === 'image' ? (
          <ImageIcon className="h-4 w-4 text-[#85858C]" />
        ) : (
          <Film className="h-4 w-4 text-[#4A7BA6]" />
        )}
      </div>
    );
  };

  return (
    <div
      className={`flex min-h-0 flex-1 flex-col bg-[#28282E] text-[#C8C8CC] ${
        isDragOver ? 'ring-1 ring-inset ring-[#E64B3D]' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      {/* Header */}
      <div className="flex h-[26px] shrink-0 items-center justify-between border-b border-[#0E0E10] bg-[#212126] px-2">
        <span className="text-[11px] font-medium text-white">Media Pool</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTriggerImport}
            title="Import Media"
            className="flex h-[20px] items-center gap-1 rounded-[2px] px-1.5 text-[10.5px] text-[#C8C8CC] hover:bg-[#34343D] hover:text-white"
          >
            <Upload className="h-3 w-3" />
            <span>Import</span>
          </button>
          <button
            type="button"
            onClick={() => addBin(`Bin ${bins.length}`)}
            title="New Bin"
            className="rounded-[2px] p-1 text-[#85858C] hover:bg-[#34343D] hover:text-white"
          >
            <FolderPlus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setMediaViewMode(mediaViewMode === 'grid' ? 'list' : 'grid')}
            title={mediaViewMode === 'grid' ? 'List View' : 'Grid View'}
            className="rounded-[2px] p-1 text-[#85858C] hover:bg-[#34343D] hover:text-white"
          >
            {mediaViewMode === 'grid' ? (
              <List className="h-3 w-3" />
            ) : (
              <Grid className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      {/* Search & Sort toolbar */}
      <div className="flex h-[26px] shrink-0 items-center gap-1 border-b border-[#0E0E10] bg-[#24242A] px-1.5">
        <div className="flex flex-1 items-center gap-1 rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1.5">
          <Search className="h-3 w-3 text-[#85858C]" />
          <input
            type="text"
            value={mediaSearch}
            onChange={(e) => setMediaSearch(e.target.value)}
            placeholder="Search..."
            className="h-[18px] w-full bg-transparent text-[10.5px] text-white placeholder-[#71717A] outline-none"
          />
        </div>
        <select
          value={mediaSortBy}
          onChange={(e) => setMediaSortBy(e.target.value as 'name' | 'kind' | 'duration')}
          className="h-[20px] rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1 text-[10px] text-[#C8C8CC] outline-none"
        >
          <option value="name">Name</option>
          <option value="kind">Type</option>
          <option value="duration">Duration</option>
        </select>
      </div>

      {/* Body: Bin Tree + Content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Bin Folder Tree */}
        <div className="cs-scroll w-[88px] shrink-0 overflow-y-auto border-r border-[#0E0E10] bg-[#232329] p-1">
          {bins.map((bin) => {
            const active = bin.id === activeBinId;
            return (
              <div
                key={bin.id}
                className={`group flex items-center gap-1 rounded-[2px] px-1 py-0.5 text-[10.5px] ${
                  active ? 'bg-[#3A3A44] text-white' : 'text-[#A0A0AA] hover:bg-[#2D2D36]'
                }`}
              >
                <Folder className="h-3 w-3 shrink-0 text-[#85858C]" />
                {editingBinId === bin.id ? (
                  <input
                    autoFocus
                    defaultValue={bin.name}
                    onBlur={(e) => {
                      renameBin(bin.id, e.target.value);
                      setEditingBinId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        renameBin(bin.id, e.currentTarget.value);
                        setEditingBinId(null);
                      } else if (e.key === 'Escape') {
                        setEditingBinId(null);
                      }
                    }}
                    className="w-full bg-[#1B1B1F] px-0.5 text-[10px] text-white outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveBin(bin.id)}
                    onDoubleClick={() => bin.id !== 'bin-master' && setEditingBinId(bin.id)}
                    className="flex-1 truncate text-left"
                  >
                    {bin.name}
                  </button>
                )}
                {bin.id !== 'bin-master' && (
                  <button
                    type="button"
                    onClick={() => deleteBin(bin.id)}
                    className="hidden text-[#85858C] hover:text-[#E64B3D] group-hover:block"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            );
          })}
          {studioGeneratedCount > 0 && onImportStudioGenerated && (
            <button
              type="button"
              onClick={onImportStudioGenerated}
              title="Pull clips created in Basic/Pro tabs"
              className="mt-2 flex w-full items-center gap-1 rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1 py-1 text-[9.5px] text-[#C8C8CC] hover:border-[#E64B3D] hover:text-white"
            >
              <Plus className="h-2.5 w-2.5 shrink-0 text-[#E64B3D]" />
              <span className="truncate">Studio ({studioGeneratedCount})</span>
            </button>
          )}
        </div>

        {/* Media Items Area */}
        <div className="cs-scroll min-w-0 flex-1 overflow-y-auto p-1.5">
          {visibleItems.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-2 text-center">
              <Film className="h-6 w-6 text-[#55555F]" strokeWidth={1.5} />
              <p className="text-[11px] text-[#A0A0AA]">Drop video, audio or images</p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={onTriggerImport}
                  className="rounded-[2px] bg-[#3A3A44] px-2 py-1 text-[10.5px] font-medium text-white hover:bg-[#4B4B57]"
                >
                  Import Media
                </button>
                <button
                  type="button"
                  onClick={() => loadDemoData(buildDemoProject(tracks))}
                  className="rounded-[2px] bg-[#E64B3D] px-2 py-1 text-[10.5px] font-medium text-white hover:bg-[#CF3F32]"
                >
                  Load demo project
                </button>
              </div>
            </div>
          ) : mediaViewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-1.5">
              {visibleItems.map((item) => {
                const isActive = item.id === sourceMediaId;
                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, item)}
                    onDoubleClick={() => openInSourceViewer(item.id)}
                    onMouseMove={(e) => {
                      if (item.kind !== 'video') return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      setHoverScrub((prev) => ({...prev, [item.id]: ratio}));
                    }}
                    onMouseLeave={() =>
                      setHoverScrub((prev) => {
                        const next = {...prev};
                        delete next[item.id];
                        return next;
                      })
                    }
                    className={`group relative flex cursor-grab flex-col overflow-hidden rounded-[2px] border bg-[#1B1B1F] active:cursor-grabbing ${
                      isActive ? 'border-[#E64B3D]' : 'border-[#0E0E10] hover:border-[#60606C]'
                    }`}
                  >
                    <div className="relative aspect-video w-full">
                      {renderThumb(item)}
                      <span className="absolute bottom-0.5 right-0.5 rounded-[2px] bg-black/75 px-1 font-mono text-[8.5px] tabular-nums text-[#E0E0E5]">
                        {framesToTimecode(item.durationFrames, fps)}
                      </span>
                      <div className="absolute right-0.5 top-0.5 hidden gap-0.5 group-hover:flex">
                        <button
                          type="button"
                          title="Add to timeline at playhead"
                          onClick={(e) => {
                            e.stopPropagation();
                            placeMediaOnTimeline(item.id, null, getPlayheadFrame());
                          }}
                          className="rounded-[2px] bg-black/80 p-0.5 text-white hover:bg-[#E64B3D]"
                        >
                          <Plus className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title="Remove from pool"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeMediaItem(item.id);
                          }}
                          className="rounded-[2px] bg-black/80 p-0.5 text-white hover:bg-[#E64B3D]"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 px-1 py-0.5">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-[1px]"
                        style={{
                          backgroundColor:
                            item.kind === 'audio'
                              ? '#3F8F5F'
                              : item.kind === 'image'
                                ? '#B08A5B'
                                : '#4A7BA6',
                        }}
                      />
                      <span className="truncate text-[10px] text-[#C8C8CC]">{item.name}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-[10.5px]">
              <thead>
                <tr className="border-b border-[#0E0E10] text-[9.5px] text-[#85858C]">
                  <th className="py-0.5 font-medium">Name</th>
                  <th className="py-0.5 font-medium">Res</th>
                  <th className="py-0.5 text-right font-medium">Dur</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => (
                  <tr
                    key={item.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, item)}
                    onDoubleClick={() => openInSourceViewer(item.id)}
                    className={`cursor-pointer border-b border-[#1E1E24] hover:bg-[#32323B] ${
                      item.id === sourceMediaId ? 'bg-[#383844] text-white' : ''
                    }`}
                  >
                    <td className="flex max-w-[100px] items-center gap-1 truncate py-1 pr-1">
                      <Play className="h-2.5 w-2.5 shrink-0 text-[#85858C]" />
                      <span className="truncate">{item.name}</span>
                    </td>
                    <td className="py-1 font-mono text-[9.5px] text-[#85858C]">
                      {item.width ? `${item.width}×${item.height}` : 'Audio'}
                    </td>
                    <td className="py-1 text-right font-mono text-[9.5px] tabular-nums text-[#85858C]">
                      {framesToTimecode(item.durationFrames, fps)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
