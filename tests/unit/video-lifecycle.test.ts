import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { demoVideos } from '../../src/shared/demo.ts'
import { toggledVideoState, markStoryWatched } from '../../src/shared/video-state.ts'
import { trashVideo, restoreVideo } from '../../src/shared/video-trash.ts'
import { videoView } from '../../src/features/videos/view.ts'
import type { StoryGroup } from '../../src/shared/story-model.ts'

test('visto sai da fila sem perder favorito; rever volta à fila como não visto', () => {
  const video = { ...demoVideos[0], state: { video_id: 'v', is_favorite: true,
    is_watched: false, is_queued: true, queued_at: '2026-12-01', is_deprioritized: true } }
  const watched = toggledVideoState(video, 'is_watched')
  assert.equal(watched.is_watched, true)
  assert.equal(watched.is_queued, false)
  assert.equal(watched.queued_at, null)
  assert.equal(watched.is_favorite, true)
  assert.equal(watched.is_deprioritized, true)
  assert.equal(video.state.is_watched, false, 'não modifica o cartão antes da persistência')
  assert.equal(toggledVideoState({ ...video, state: watched }, 'is_watched').is_queued, false)
  const rewatch = toggledVideoState({ ...video, state: watched }, 'is_queued')
  assert.equal(rewatch.is_watched, false)
  assert.equal(rewatch.is_queued, true)
})

test('conclusão marca inicial e confirmados, preserva sugestões pendentes', () => {
  const seed = structuredClone(demoVideos[0]), confirmed = structuredClone(demoVideos[1])
  const pending = structuredClone(demoVideos[0])
  pending.state = { video_id: pending.id, is_favorite: false, is_watched: false, is_queued: true }
  const group = { seed, confirmed: [{ video: confirmed }], pending: [{ video: pending }] } as StoryGroup
  markStoryWatched(group)
  assert.equal(seed.state?.is_watched, true)
  assert.equal(confirmed.state?.is_watched, true)
  assert.equal(seed.state?.is_queued, false)
  assert.equal(pending.state.is_watched, false)
  assert.equal(pending.state.is_queued, true)
})

test('remover grava apenas na lixeira e restaurar usa proprietário e ID do YouTube', async () => {
  const calls: unknown[] = []
  const query = { upsert: async (row: unknown) => { calls.push(row); return { error: null } },
    delete: () => query, eq: (key: string, value: string) => { calls.push([key, value]); return query },
    then: (resolve: (value: unknown) => void) => resolve({ error: null }) }
  const db = { from: (table: string) => { assert.equal(table, 'video_trash'); return query } } as unknown as SupabaseClient
  await trashVideo(db, 'owner', demoVideos[0])
  assert.equal((calls[0] as { user_id: string }).user_id, 'owner')
  await restoreVideo(db, 'owner', demoVideos[0].youtube_video_id)
  assert.deepEqual(calls.slice(1), [['user_id', 'owner'], ['youtube_video_id', demoVideos[0].youtube_video_id]])
})

test('lixeira fica ao lado de despriorizar, sem menu ou verificação', () => {
  const original = globalThis.document, dom = new JSDOM('<!doctype html>')
  globalThis.document = dom.window.document
  try {
    let removed = ''
    const view = videoView({ mode: 'videos', videos: [demoVideos[0]], channels: [],
      filter: { query: '', status: 'all', channelId: '' }, sort: 'recent', hasMore: false,
      onFilter: () => {}, onSort: () => {}, onToggle: () => {}, onFollow: () => {},
      onLoadMore: () => {}, trackedVideoIds: new Set(), onRemove: (video) => { removed = video.id } })
    const remove = view.querySelector<HTMLButtonElement>('.icon-trash')!
    assert.equal(remove.previousElementSibling?.classList.contains('icon-heart-crack'), true)
    assert.equal(remove.getAttribute('aria-label'), 'Remover do RePlay')
    assert.equal(remove.getAttribute('aria-pressed'), null)
    assert.match(remove.querySelector<HTMLElement>('.supplied-svg-icon')?.style.maskImage ?? '', /trash\.svg/)
    assert.equal(view.querySelector('.video-options'), null)
    assert.doesNotMatch(view.textContent ?? '', /Opções do vídeo|Verificar no YouTube/)
    remove.click()
    assert.equal(removed, demoVideos[0].id)
  } finally { globalThis.document = original; dom.window.close() }
})
