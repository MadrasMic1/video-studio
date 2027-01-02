import {makeId} from './timecode';
import {
  Clip,
  Marker,
  MediaItem,
  Track,
  Transition,
  TransitionType,
} from './types';

export function getClipEnd(clip: Clip): number {
  return clip.startFrame + clip.durationFrames;
}

export function getTimelineDurationFrames(clips: Clip[]): number {
  let max = 0;
  for (const c of clips) {
    const end = getClipEnd(c);
    if (end > max) max = end;
  }
  return max;
}

export function getSourceFrameAtTimelineFrame(clip: Clip, timelineFrame: number): number {
  const local = Math.max(0, timelineFrame - clip.startFrame);
  return clip.sourceInFrame + local * clip.speed;
}

export function getEditPoints(clips: Clip[], trackIds?: string[]): number[] {
  const set = new Set<number>([0]);
  const allowed = trackIds ? new Set(trackIds) : null;
  for (const c of clips) {
    if (allowed && !allowed.has(c.trackId)) continue;
    set.add(c.startFrame);
    set.add(getClipEnd(c));
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function expandLinkedClipIds(
  clips: Clip[],
  selectedIds: string[],
  linkedSelection: boolean,
): string[] {
  const result = new Set(selectedIds);
  if (!linkedSelection) return Array.from(result);
  const groupIds = new Set<string>();
  for (const c of clips) {
    if (result.has(c.id) && c.linkedGroupId) {
      groupIds.add(c.linkedGroupId);
    }
  }
  if (groupIds.size > 0) {
    for (const c of clips) {
      if (c.linkedGroupId && groupIds.has(c.linkedGroupId)) {
        result.add(c.id);
      }
    }
  }
  return Array.from(result);
}

/**
 * Overwrite a track range [newStart, newEnd) removing/splitting/trimming any existing clips
 * so clips never overlap on a single track.
 */
export function overwriteRangeOnTrack(
  clips: Clip[],
  trackId: string,
  newStart: number,
  newEnd: number,
  excludeIds: Set<string> = new Set(),
): Clip[] {
  const out: Clip[] = [];
  for (const c of clips) {
    if (c.trackId !== trackId || excludeIds.has(c.id)) {
      out.push(c);
      continue;
    }
    const cStart = c.startFrame;
    const cEnd = getClipEnd(c);
    // No overlap
    if (cEnd <= newStart || cStart >= newEnd) {
      out.push(c);
      continue;
    }
    // Completely covered -> delete
    if (cStart >= newStart && cEnd <= newEnd) {
      continue;
    }
    // Covered in the middle -> split into left and right remnants
    if (cStart < newStart && cEnd > newEnd) {
      const leftDur = newStart - cStart;
      const rightStart = newEnd;
      const rightDur = cEnd - newEnd;
      const rightSrcIn = c.sourceInFrame + Math.round((rightStart - cStart) * c.speed);
      out.push({
        ...c,
        durationFrames: leftDur,
        fadeOut: Math.min(c.fadeOut, leftDur),
      });
      out.push({
        ...c,
        id: makeId('clip'),
        startFrame: rightStart,
        durationFrames: rightDur,
        sourceInFrame: rightSrcIn,
        fadeIn: 0,
        fadeOut: Math.min(c.fadeOut, rightDur),
      });
      continue;
    }
    // Right portion covered -> trim end
    if (cStart < newStart && cEnd <= newEnd) {
      const dur = newStart - cStart;
      out.push({
        ...c,
        durationFrames: dur,
        fadeOut: Math.min(c.fadeOut, dur),
      });
      continue;
    }
    // Left portion covered -> trim start
    if (cStart >= newStart && cEnd > newEnd) {
      const shift = newEnd - cStart;
      const dur = cEnd - newEnd;
      out.push({
        ...c,
        startFrame: newEnd,
        durationFrames: dur,
        sourceInFrame: c.sourceInFrame + Math.round(shift * c.speed),
        fadeIn: 0,
        fadeOut: Math.min(c.fadeOut, dur),
      });
    }
  }
  return out;
}

/**
 * Place new clips onto the timeline using overwrite semantics.
 */
export function overwriteClips(clips: Clip[], incoming: Clip[]): Clip[] {
  let result = [...clips];
  const incomingIds = new Set(incoming.map((c) => c.id));
  for (const item of incoming) {
    result = overwriteRangeOnTrack(
      result,
      item.trackId,
      item.startFrame,
      getClipEnd(item),
      incomingIds,
    );
  }
  // Remove previous instances of incoming IDs if moving
  result = result.filter((c) => !incomingIds.has(c.id));
  return [...result, ...incoming];
}

/**
 * Insert new clips at their startFrame, shifting later clips on those tracks forward
 * (splitting clips that straddle the insertion point).
 */
export function insertClips(clips: Clip[], incoming: Clip[]): Clip[] {
  if (incoming.length === 0) return clips;
  const byTrack = new Map<string, Clip[]>();
  for (const c of incoming) {
    const list = byTrack.get(c.trackId) ?? [];
    list.push(c);
    byTrack.set(c.trackId, list);
  }

  let result = [...clips];
  for (const [trackId, trackIncoming] of byTrack.entries()) {
    const insertAt = Math.min(...trackIncoming.map((c) => c.startFrame));
    const maxEnd = Math.max(...trackIncoming.map((c) => getClipEnd(c)));
    const shift = Math.max(0, maxEnd - insertAt);

    const next: Clip[] = [];
    for (const c of result) {
      if (c.trackId !== trackId) {
        next.push(c);
        continue;
      }
      const cStart = c.startFrame;
      const cEnd = getClipEnd(c);
      if (cEnd <= insertAt) {
        next.push(c);
      } else if (cStart >= insertAt) {
        next.push({...c, startFrame: cStart + shift});
      } else {
        // Straddles insertAt -> split
        const leftDur = insertAt - cStart;
        const rightDur = cEnd - insertAt;
        next.push({
          ...c,
          durationFrames: leftDur,
          fadeOut: Math.min(c.fadeOut, leftDur),
        });
        next.push({
          ...c,
          id: makeId('clip'),
          startFrame: insertAt + shift,
          durationFrames: rightDur,
          sourceInFrame: c.sourceInFrame + Math.round(leftDur * c.speed),
          fadeIn: 0,
        });
      }
    }
    result = [...next, ...trackIncoming];
  }
  return result;
}

/**
 * Split clip(s) at an exact integer frame. If targetClipId is given, split that clip
 * (plus its linked partners if linkedSelection is true). Otherwise split all unlocked
 * clips spanning the frame.
 */
export function splitClipsAtFrame(
  clips: Clip[],
  tracks: Track[],
  frame: number,
  options: {
    targetClipId?: string;
    linkedSelection?: boolean;
  } = {},
): {clips: Clip[]; newRightIds: string[]} {
  const lockedTrackIds = new Set(tracks.filter((t) => t.locked).map((t) => t.id));
  const splitTargetIds = new Set<string>();

  if (options.targetClipId) {
    const target = clips.find((c) => c.id === options.targetClipId);
    if (target) {
      splitTargetIds.add(target.id);
      if (options.linkedSelection && target.linkedGroupId) {
        for (const c of clips) {
          if (c.linkedGroupId === target.linkedGroupId) {
            splitTargetIds.add(c.id);
          }
        }
      }
    }
  } else {
    for (const c of clips) {
      if (frame > c.startFrame && frame < getClipEnd(c)) {
        splitTargetIds.add(c.id);
      }
    }
  }

  const next: Clip[] = [];
  const newRightIds: string[] = [];

  for (const c of clips) {
    const canSplit =
      splitTargetIds.has(c.id) &&
      !lockedTrackIds.has(c.trackId) &&
      frame > c.startFrame &&
      frame < getClipEnd(c);

    if (!canSplit) {
      next.push(c);
      continue;
    }

    const leftDur = frame - c.startFrame;
    const rightDur = getClipEnd(c) - frame;
    const newLinkedGroupId = c.linkedGroupId ? `${c.linkedGroupId}-s${frame}` : null;
    const rightId = makeId('clip');
    newRightIds.push(rightId);

    next.push({
      ...c,
      durationFrames: leftDur,
      fadeOut: Math.min(c.fadeOut, Math.floor(leftDur / 2)),
    });
    next.push({
      ...c,
      id: rightId,
      startFrame: frame,
      durationFrames: rightDur,
      sourceInFrame: c.sourceInFrame + Math.round(leftDur * c.speed),
      linkedGroupId: newLinkedGroupId,
      fadeIn: 0,
      fadeOut: Math.min(c.fadeOut, Math.floor(rightDur / 2)),
    });
  }

  return {clips: next, newRightIds};
}

/**
 * Trim a single clip edge (or ripple-trim when ripple=true) respecting source media bounds.
 */
export function trimClipEdge(
  clips: Clip[],
  mediaById: Record<string, MediaItem>,
  clipId: string,
  edge: 'left' | 'right',
  deltaFrames: number,
  options: {ripple?: boolean; linkedSelection?: boolean} = {},
): Clip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;

  const affectedIds = new Set<string>([clipId]);
  if (options.linkedSelection && target.linkedGroupId) {
    for (const c of clips) {
      if (c.linkedGroupId === target.linkedGroupId) {
        affectedIds.add(c.id);
      }
    }
  }

  // Clamp delta across all affected clips so linked clips stay synced
  let clampedDelta = deltaFrames;
  for (const id of affectedIds) {
    const c = clips.find((x) => x.id === id);
    if (!c) continue;
    const media = mediaById[c.mediaId];
    const isBounded = media && (media.kind === 'video' || media.kind === 'audio');
    const sourceDuration = media ? media.durationFrames : Infinity;

    if (edge === 'left') {
      // Cannot make duration < 1
      const maxDeltaRight = c.durationFrames - 1;
      clampedDelta = Math.min(clampedDelta, maxDeltaRight);
      // Cannot move before frame 0
      clampedDelta = Math.max(clampedDelta, -c.startFrame);
      // Cannot extend before source frame 0
      if (isBounded) {
        const minShift = -Math.floor(c.sourceInFrame / c.speed);
        clampedDelta = Math.max(clampedDelta, minShift);
      }
      // Without ripple, cannot overlap previous clip on same track
      if (!options.ripple) {
        const prev = clips
          .filter((o) => o.trackId === c.trackId && o.id !== c.id && getClipEnd(o) <= c.startFrame)
          .sort((a, b) => getClipEnd(b) - getClipEnd(a))[0];
        if (prev) {
          clampedDelta = Math.max(clampedDelta, getClipEnd(prev) - c.startFrame);
        }
      }
    } else {
      // Cannot make duration < 1
      const maxDeltaLeft = -(c.durationFrames - 1);
      clampedDelta = Math.max(clampedDelta, maxDeltaLeft);
      // Cannot extend beyond source media end
      if (isBounded) {
        const remainingSource = Math.max(0, sourceDuration - c.sourceInFrame);
        const maxTimelineDur = Math.max(1, Math.floor(remainingSource / c.speed));
        clampedDelta = Math.min(clampedDelta, maxTimelineDur - c.durationFrames);
      }
      // Without ripple, cannot overlap next clip on same track
      if (!options.ripple) {
        const next = clips
          .filter((o) => o.trackId === c.trackId && o.id !== c.id && o.startFrame >= getClipEnd(c))
          .sort((a, b) => a.startFrame - b.startFrame)[0];
        if (next) {
          clampedDelta = Math.min(clampedDelta, next.startFrame - getClipEnd(c));
        }
      }
    }
  }

  if (clampedDelta === 0) return clips;

  const affectedTracks = new Set(
    clips.filter((c) => affectedIds.has(c.id)).map((c) => c.trackId),
  );
  const originalEnd = getClipEnd(target);

  return clips.map((c) => {
    if (affectedIds.has(c.id)) {
      if (edge === 'left') {
        if (options.ripple) {
          // Ripple left edge keeps startFrame anchored and shifts subsequent clips
          const newDur = c.durationFrames - clampedDelta;
          return {
            ...c,
            durationFrames: Math.max(1, newDur),
            sourceInFrame: Math.max(0, c.sourceInFrame + Math.round(clampedDelta * c.speed)),
            fadeIn: Math.min(c.fadeIn, newDur),
            fadeOut: Math.min(c.fadeOut, newDur),
          };
        }
        const newStart = c.startFrame + clampedDelta;
        const newDur = c.durationFrames - clampedDelta;
        return {
          ...c,
          startFrame: newStart,
          durationFrames: Math.max(1, newDur),
          sourceInFrame: Math.max(0, c.sourceInFrame + Math.round(clampedDelta * c.speed)),
          fadeIn: Math.min(c.fadeIn, newDur),
          fadeOut: Math.min(c.fadeOut, newDur),
        };
      }
      const newDur = c.durationFrames + clampedDelta;
      return {
        ...c,
        durationFrames: Math.max(1, newDur),
        fadeIn: Math.min(c.fadeIn, newDur),
        fadeOut: Math.min(c.fadeOut, newDur),
      };
    }

    if (options.ripple && affectedTracks.has(c.trackId)) {
      if (edge === 'right' && c.startFrame >= originalEnd) {
        return {...c, startFrame: Math.max(0, c.startFrame + clampedDelta)};
      }
      if (edge === 'left' && c.startFrame >= originalEnd) {
        return {...c, startFrame: Math.max(0, c.startFrame - clampedDelta)};
      }
    }

    return c;
  });
}

/**
 * Roll edit: shift the shared cut point between two adjacent clips on the same track.
 */
export function rollEditCutPoint(
  clips: Clip[],
  mediaById: Record<string, MediaItem>,
  leftClipId: string,
  rightClipId: string,
  deltaFrames: number,
): Clip[] {
  const left = clips.find((c) => c.id === leftClipId);
  const right = clips.find((c) => c.id === rightClipId);
  if (!left || !right || left.trackId !== right.trackId) return clips;

  let d = deltaFrames;
  // Minimum durations
  d = Math.max(d, -(left.durationFrames - 1));
  d = Math.min(d, right.durationFrames - 1);

  const leftMedia = mediaById[left.mediaId];
  if (leftMedia && (leftMedia.kind === 'video' || leftMedia.kind === 'audio')) {
    const maxDur = Math.max(1, Math.floor((leftMedia.durationFrames - left.sourceInFrame) / left.speed));
    d = Math.min(d, maxDur - left.durationFrames);
  }
  const rightMedia = mediaById[right.mediaId];
  if (rightMedia && (rightMedia.kind === 'video' || rightMedia.kind === 'audio')) {
    d = Math.max(d, -Math.floor(right.sourceInFrame / right.speed));
  }

  if (d === 0) return clips;

  return clips.map((c) => {
    if (c.id === left.id) {
      return {...c, durationFrames: c.durationFrames + d};
    }
    if (c.id === right.id) {
      return {
        ...c,
        startFrame: c.startFrame + d,
        durationFrames: c.durationFrames - d,
        sourceInFrame: Math.max(0, c.sourceInFrame + Math.round(d * c.speed)),
      };
    }
    return c;
  });
}

/**
 * Delete selected clips leaving empty gaps.
 */
export function deleteClipsLeaveGap(
  clips: Clip[],
  transitions: Transition[],
  selectedIds: string[],
): {clips: Clip[]; transitions: Transition[]} {
  const idSet = new Set(selectedIds);
  return {
    clips: clips.filter((c) => !idSet.has(c.id)),
    transitions: transitions.filter(
      (t) =>
        (!t.fromClipId || !idSet.has(t.fromClipId)) &&
        (!t.toClipId || !idSet.has(t.toClipId)),
    ),
  };
}

/**
 * Ripple delete selected clips, closing the gap on each affected track.
 */
export function rippleDeleteClips(
  clips: Clip[],
  transitions: Transition[],
  selectedIds: string[],
): {clips: Clip[]; transitions: Transition[]} {
  const idSet = new Set(selectedIds);
  const removedByTrack = new Map<string, {start: number; end: number}[]>();

  for (const c of clips) {
    if (!idSet.has(c.id)) continue;
    const list = removedByTrack.get(c.trackId) ?? [];
    list.push({start: c.startFrame, end: getClipEnd(c)});
    removedByTrack.set(c.trackId, list);
  }

  const nextClips = clips
    .filter((c) => !idSet.has(c.id))
    .map((c) => {
      const ranges = removedByTrack.get(c.trackId);
      if (!ranges) return c;
      let shift = 0;
      for (const r of ranges) {
        if (r.end <= c.startFrame) {
          shift += r.end - r.start;
        }
      }
      return shift > 0 ? {...c, startFrame: Math.max(0, c.startFrame - shift)} : c;
    });

  const nextTransitions = transitions.filter(
    (t) =>
      (!t.fromClipId || !idSet.has(t.fromClipId)) &&
      (!t.toClipId || !idSet.has(t.toClipId)),
  );

  return {clips: nextClips, transitions: nextTransitions};
}

/**
 * Find the nearest snap point (clip edges, playhead, markers) within thresholdFrames.
 */
export function findSnapFrame(
  candidateFrame: number,
  clips: Clip[],
  playheadFrame: number,
  markers: Marker[],
  ignoreClipIds: Set<string>,
  thresholdFrames: number,
): number | null {
  let bestFrame: number | null = null;
  let bestDist = thresholdFrames + 1;

  const check = (target: number) => {
    const dist = Math.abs(candidateFrame - target);
    if (dist <= thresholdFrames && dist < bestDist) {
      bestDist = dist;
      bestFrame = target;
    }
  };

  check(0);
  check(playheadFrame);
  for (const m of markers) check(m.frame);
  for (const c of clips) {
    if (ignoreClipIds.has(c.id)) continue;
    check(c.startFrame);
    check(getClipEnd(c));
  }

  return bestFrame;
}

/**
 * Add or replace a transition at a cut point (or start/end of a clip).
 */
export function upsertTransitionAtCut(
  transitions: Transition[],
  clips: Clip[],
  trackId: string,
  cutFrame: number,
  type: TransitionType,
  durationFrames = 24,
): Transition[] {
  const trackClips = clips
    .filter((c) => c.trackId === trackId)
    .sort((a, b) => a.startFrame - b.startFrame);

  const fromClip = trackClips.find((c) => Math.abs(getClipEnd(c) - cutFrame) <= 2) ?? null;
  const toClip = trackClips.find((c) => Math.abs(c.startFrame - cutFrame) <= 2) ?? null;
  if (!fromClip && !toClip) return transitions;

  const maxDur = Math.max(
    4,
    Math.min(
      durationFrames,
      fromClip ? fromClip.durationFrames * 2 : Infinity,
      toClip ? toClip.durationFrames * 2 : Infinity,
    ),
  );

  const existingIdx = transitions.findIndex(
    (t) => t.trackId === trackId && Math.abs(t.cutFrame - cutFrame) <= 2,
  );
  const tr: Transition = {
    id: existingIdx >= 0 ? transitions[existingIdx].id : makeId('tr'),
    trackId,
    type,
    cutFrame: fromClip ? getClipEnd(fromClip) : toClip!.startFrame,
    durationFrames: maxDur,
    fromClipId: fromClip?.id ?? null,
    toClipId: toClip?.id ?? null,
    color: type === 'dip-to-color' ? '#000000' : undefined,
  };

  if (existingIdx >= 0) {
    const next = [...transitions];
    next[existingIdx] = tr;
    return next;
  }
  return [...transitions, tr];
}
