import { state } from './state.ts'
import { supabase } from '../shared/api.ts'
import { checkVideoAvailability, loadTrash, restoreVideo, trashVideo } from '../shared/video-trash.ts'
import type { VideoManagement } from '../features/videos/options-menu.ts'
import { trashView } from '../features/videos/trash-view.ts'

export function videoManagement(userId: string, act: (operation: () => Promise<void>) => Promise<void>, invalidate: () => void): VideoManagement {
  if (state.demo || !supabase) return {}
  const db = supabase
  return {
    onCheck: (video) => checkVideoAvailability(db, video),
    onRemove: (video) => {
      if (state.busy || !confirm(`Remover “${video.title}” do RePlay? O vídeo irá para a Lixeira e poderá ser restaurado com suas marcações. Nada será apagado do YouTube.`)) return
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
