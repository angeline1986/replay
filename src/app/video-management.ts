import { state } from './state.ts'
import { supabase } from '../shared/api.ts'
import { loadTrash, restoreVideo, trashVideo } from '../shared/video-trash.ts'
import type { VideoManagement } from '../features/videos/remove-button.ts'
import { trashView } from '../features/videos/trash-view.ts'
import { confirmVideoRemoval } from '../features/videos/remove-dialog.ts'

export function videoManagement(userId: string, act: (operation: () => Promise<void>) => Promise<void>, invalidate: () => void): VideoManagement {
  if (state.demo || !supabase) return {}
  const db = supabase
  return {
    onRemove: async (video) => {
      if (state.busy || !await confirmVideoRemoval(video.title) || state.busy) return
      void act(async () => { await trashVideo(db, userId, video); invalidate() })
    }
  }
}

export function trashPage(userId: string, refresh: () => Promise<void>): HTMLElement {
  return trashView(() => state.demo || !supabase ? Promise.resolve([]) : loadTrash(supabase, userId),
    async (id) => {
      if (!supabase) throw new Error('Supabase não configurado.')
      await restoreVideo(supabase, userId, id)
      await refresh()
    })
}
