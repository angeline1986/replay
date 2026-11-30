import type { StoryDashboard } from '../shared/story-model.ts'
import { storySequenceRoute } from './route.ts'

export interface SequenceLink { href: string; count: number; pending: number }

export function videoCardStoryInfo(stories: StoryDashboard): {
  trackedVideoIds: Set<string>; sequenceByVideoId: Map<string, SequenceLink>
} {
  const trackedVideoIds = new Set<string>()
  const sequenceByVideoId = new Map<string, SequenceLink>()
  for (const group of stories.groups) {
    const ids = [group.story.seed_video_id, ...group.confirmed.map((item) => item.video_id)]
      .filter((id): id is string => Boolean(id))
    const count = group.confirmed.length + group.pending.length
    for (const id of ids) {
      trackedVideoIds.add(id)
      if (count) sequenceByVideoId.set(id, { href: storySequenceRoute(group.story.id),
        count, pending: group.pending.length })
    }
  }
  return { trackedVideoIds, sequenceByVideoId }
}
