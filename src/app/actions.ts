import { toggledVideoState } from '../shared/video-state.ts'
import { state } from './state.ts'
import { addChannel, removeChannel, requestChannel, saveVideoState, setChannelActive, setChannelTop, supabase } from '../shared/api.ts'
import { validChannelId, type Channel, type Video } from '../shared/model.ts'
import { normalizeChannelInput } from '../features/channels/normalize.ts'
import { importChannelNow } from '../shared/import-channel.ts'
import { addYouTubeWithChannel, type YouTubeResult } from '../shared/saved-youtube.ts'
import { promoteSavedVideo } from '../shared/promote-saved-video.ts'
import { storeFoundYouTubeVideo } from '../shared/find-video.ts'

interface Hooks {
  render: () => void
  act: (operation: () => Promise<void>, reload?: boolean) => Promise<void>
  userId: () => string
}

export function makeActions(hooks: Hooks) {
  function revealCollectionVideo(youtubeId: string, mode: 'queue' | 'deprioritized' | 'favorites'): void {
    if (state.page !== mode) return
    const videos = mode === 'queue' ? state.queuedVideos : mode === 'deprioritized'
      ? state.deprioritizedVideos : state.demo ? state.videos.filter((item) => item.state?.is_favorite) : state.favoriteVideos
    if (!videos.some((video) => video.youtube_video_id === youtubeId)) {
      state.error = 'Vídeo salvo, mas ainda não apareceu na lista. Atualize a página.'
      hooks.render()
      return
    }
    state.filter = { query: '', status: 'all', channelId: '' }
    state.sort = 'recent'
    hooks.render()
    document.querySelector<HTMLElement>(`[data-youtube-video-id="${youtubeId}"]`)?.classList.add('just-added-video')
    const delay = document.querySelector('.replay-loader-overlay') ? 900 : 0
    window.setTimeout(() => {
      if (state.page !== mode) return
      const target = document.querySelector<HTMLElement>(`[data-youtube-video-id="${youtubeId}"]`)
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, delay)
  }

  async function toggleVideo(video: Video, key: 'is_favorite' | 'is_watched' | 'is_deprioritized' | 'is_queued'): Promise<void> {
    if (state.busy) return
    const db = supabase
    if (video.external && !state.demo && db) {
      await hooks.act(async () => {
        const stored = await promoteSavedVideo(db, hooks.userId(), video, importChannelNow)
        stored.state = toggledVideoState(stored, key)
        await saveVideoState(hooks.userId(), stored)
      })
      return
    }
    const next = { ...video, state: toggledVideoState(video, key) }
    if (state.demo) { video.state = next.state; hooks.render(); return }
    await hooks.act(async () => { await saveVideoState(hooks.userId(), next); video.state = next.state })
  }

  async function addYouTubeVideo(video: YouTubeResult, mode: 'queue' | 'deprioritized'): Promise<void> {
    const db = supabase
    if (state.busy || !db) return
    const flag = mode === 'queue' ? 'is_queued' : 'is_deprioritized'
    await hooks.act(() => addYouTubeWithChannel(db, hooks.userId(), video, flag, importChannelNow))
    if (!state.error) revealCollectionVideo(video.youtube_video_id, mode)
  }

  async function favoriteFoundVideo(video: Video): Promise<void> {
    if (!video.state?.is_favorite) await toggleVideo(video, 'is_favorite')
    if (!state.error) revealCollectionVideo(video.youtube_video_id, 'favorites')
  }

  async function favoriteYouTube(video: YouTubeResult): Promise<void> {
    const db = supabase
    if (state.busy || !db) return
    await hooks.act(async () => {
      const stored = await storeFoundYouTubeVideo(db, hooks.userId(), video, state.channels)
      stored.state ??= { video_id: stored.id, is_favorite: false, is_watched: false }
      if (stored.state.is_favorite) return
      stored.state.is_favorite = true
      await saveVideoState(hooks.userId(), stored)
    })
    if (!state.error) revealCollectionVideo(video.youtube_video_id, 'favorites')
  }

  async function createChannel(input: string): Promise<void> {
    if (state.busy) return
    state.importMessage = ''
    try {
      const parsed = normalizeChannelInput(input)
      if (!parsed.id && !parsed.handle) throw new Error('Canal inválido.')
      if (state.demo) {
        if (parsed.handle) {
          state.requests.push({ id: crypto.randomUUID(), handle: parsed.handle, status: 'pending', error_message: null })
          hooks.render()
          return
        }
        state.channels.push({
          id: crypto.randomUUID(), owner_id: 'demo', youtube_channel_id: parsed.id!,
          handle: null, name: parsed.id!, avatar_url: null, is_active: true, is_top: false,
          last_checked_at: null, last_success_at: null
        })
        hooks.render()
        return
      }
      if (import.meta.env.VITE_IMMEDIATE_CHANNEL_IMPORT === 'true') {
        await hooks.act(async () => {
          const result = await importChannelNow(parsed)
          state.importMessage = result.status === 'already_monitored'
            ? 'Este canal já está monitorado.'
            : `Canal cadastrado: ${result.importedVideos} vídeo(s) recente(s) importado(s).`
        })
      } else if (parsed.handle) await hooks.act(() => requestChannel(hooks.userId(), parsed.handle!))
      else if (parsed.id && validChannelId(parsed.id)) {
        await hooks.act(() => addChannel(hooks.userId(), parsed.id!))
      }
    } catch (error) {
      state.error = error instanceof Error ? error.message : 'Canal inválido.'
      hooks.render()
    }
  }

  async function toggleChannel(channel: Channel): Promise<void> {
    if (state.demo) { channel.is_active = !channel.is_active; hooks.render(); return }
    await hooks.act(() => setChannelActive(channel, !channel.is_active))
  }

  async function toggleTop(channel: Channel): Promise<void> {
    if (state.demo) { channel.is_top = !channel.is_top; hooks.render(); return }
    await hooks.act(() => setChannelTop(channel, !channel.is_top))
  }

  async function deleteChannel(channel: Channel): Promise<void> {
    if (!confirm(`Remover ${channel.name} e todos os vídeos e estados associados?`)) return
    if (state.demo) {
      state.channels = state.channels.filter((item) => item.id !== channel.id)
      state.videos = state.videos.filter((item) => item.channel_id !== channel.id)
      hooks.render()
      return
    }
    await hooks.act(() => removeChannel(channel))
  }

  return { toggleVideo, addYouTubeVideo, revealCollectionVideo, favoriteFoundVideo, favoriteYouTube,
    createChannel, toggleChannel, toggleTop, deleteChannel }
}
