import type { Video, VideoState } from './model.ts'
import type { StoryGroup } from './story-model.ts'

export type VideoFlag = 'is_favorite' | 'is_watched' | 'is_deprioritized' | 'is_queued'

export function toggledVideoState(video: Video, key: VideoFlag): VideoState {
  const next = { video_id: video.id, is_favorite: false, is_watched: false, ...video.state }
  next[key] = !next[key]
  if (key === 'is_queued' && next.is_queued) next.is_watched = false
  if (next.is_watched) { next.is_queued = false; next.queued_at = null }
  return next
}

export function markStoryWatched(group: StoryGroup): void {
  for (const video of [group.seed, ...group.confirmed.map((item) => item.video)]) {
    if (!video) continue
    video.state = { video_id: video.id, is_favorite: false, ...video.state,
      is_watched: true, is_queued: false, queued_at: null }
  }
}
