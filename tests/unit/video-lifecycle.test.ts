import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { demoVideos } from '../../src/shared/demo.ts'
import { toggledVideoState, markStoryWatched } from '../../src/shared/video-state.ts'
import { checkVideoAvailability, trashVideo, restoreVideo } from '../../src/shared/video-trash.ts'
import { videoOptions } from '../../src/features/videos/options-menu.ts'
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

test('consulta real distingue ausência pública de falhas e nunca remove automaticamente', async () => {
  const calls: unknown[] = []
  let result: unknown = { data: { youtube_video_id: demoVideos[0].youtube_video_id, title: 'Vídeo' }, error: null }
  const db = { functions: { invoke: async (...args: unknown[]) => { calls.push(args); return result } } } as unknown as SupabaseClient
  assert.match(await checkVideoAvailability(db, demoVideos[0]), /público encontrado/)
  assert.equal(calls.length, 1)
  result = { error: { context: { status: 404 } } }
  assert.match(await checkVideoAvailability(db, demoVideos[0]), /privado, excluído ou indisponível/)
  for (const status of [401, 403, 429, 502]) {
    result = { error: { context: { status } } }
    await assert.rejects(checkVideoAvailability(db, demoVideos[0]), /vídeo foi mantido/)
  }
  result = { data: {}, error: null }
  await assert.rejects(checkVideoAvailability(db, demoVideos[0]), /Resposta inesperada/)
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

test('menu verifica sem acionar remoção e escapa mensagens externas', async () => {
  const original = globalThis.document, dom = new JSDOM('<!doctype html>')
  globalThis.document = dom.window.document
  try {
    let removals = 0
    const menu = videoOptions(demoVideos[0], { onRemove: () => { removals++ }, onCheck: async () => '<script>teste</script>' })
    const buttons = menu.querySelectorAll('button')
    buttons[0].click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(menu.querySelector('script'), null)
    assert.equal(menu.querySelector('[role="status"]')?.textContent, '<script>teste</script>')
    assert.equal(removals, 0)
    buttons[1].click()
    assert.equal(removals, 1)
  } finally { globalThis.document = original; dom.window.close() }
})
