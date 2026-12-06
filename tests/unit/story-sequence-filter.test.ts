import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { storiesView } from '../../src/features/stories/view.ts'
import { demoChannels, demoVideos } from '../../src/shared/demo.ts'
import type { StoryCandidate, StoryGroup } from '../../src/shared/story-model.ts'

function group(id: string, kind: 'none' | 'confirmed' | 'pending'): StoryGroup {
  const story = { id, owner_id: 'owner', seed_video_id: demoVideos[0].id,
    name: `Obra ${id}`, canonical_key: id, aliases: [], is_followed: true,
    completed_at: null, last_scanned_at: null, created_at: '2026-11-09T12:00:00Z' }
  const candidate: StoryCandidate = { id: `${id}-candidate`, story_id: id,
    video_id: demoVideos[1].id, status: kind === 'confirmed' ? 'confirmed' : 'pending',
    score: 90, reason: 'continuação', detected_at: '2026-11-09T13:00:00Z',
    decided_at: null, video: demoVideos[1] }
  return { story, seed: demoVideos[0],
    confirmed: kind === 'confirmed' ? [candidate] : [],
    pending: kind === 'pending' ? [candidate] : [] }
}

test('Sequência mostra somente histórias com continuação e mantém o filtro fora de Concluídos', () => {
  const previous = globalThis.document
  const dom = new JSDOM('<!doctype html><html><body></body></html>')
  globalThis.document = dom.window.document
  try {
    const groups = [group('sem', 'none'), group('confirmada', 'confirmed'), group('possivel', 'pending')]
    let selected = ''
    const options = { data: { groups, completed: [groups[1]], pendingCount: 1 },
      channels: demoChannels, selectedChannelId: '', onChannelSelect: () => {},
      query: '', onQuery: () => {}, sort: 'recent' as const,
      onSort: (value: string) => { selected = value },
      onLookupYouTube: async () => { throw Error('unused') }, onSaveYouTube: () => {},
      onToggleVideo: () => {}, onOpenSequence: () => {}, onComplete: () => {} }
    const active = storiesView(options)
    active.querySelector<HTMLButtonElement>('.favorite-sort [data-channel-id="sequence"]')!.click()
    assert.equal(selected, 'sequence')
    const filtered = storiesView({ ...options, sort: 'sequence' })
    assert.equal(filtered.querySelector('.favorite-total')?.textContent, '2')
    assert.deepEqual(new Set([...filtered.querySelectorAll<HTMLElement>('.follow-card')]
      .map((card) => card.dataset.storyId)), new Set(['confirmada', 'possivel']))
    const completed = storiesView({ ...options, mode: 'completed' })
    assert.equal(completed.querySelector('.favorite-sort [data-channel-id="sequence"]'), null)
  } finally { globalThis.document = previous; dom.window.close() }
})

test('filtros de visto seguem o vídeo do card e ficam fora de Concluídos', () => {
  const previous = globalThis.document
  const dom = new JSDOM('<!doctype html><html><body></body></html>')
  globalThis.document = dom.window.document
  try {
    const unseen = group('nao-vista', 'none')
    const seen = group('vista', 'none')
    unseen.seed = { ...demoVideos[0], state: { video_id: demoVideos[0].id,
      is_favorite: false, is_watched: false } }
    seen.seed = { ...demoVideos[1], state: { video_id: demoVideos[1].id,
      is_favorite: false, is_watched: true } }
    const unavailable = { ...group('sem-video', 'none'), seed: null }
    let selected = ''
    const options = { data: { groups: [unseen, seen, unavailable], completed: [seen], pendingCount: 0 },
      channels: demoChannels, selectedChannelId: '', onChannelSelect: () => {},
      query: '', onQuery: () => {}, sort: 'recent' as const,
      onSort: (value: string) => { selected = value },
      onLookupYouTube: async () => { throw Error('unused') }, onSaveYouTube: () => {},
      onToggleVideo: () => {}, onOpenSequence: () => {}, onComplete: () => {} }
    const active = storiesView(options)
    active.querySelector<HTMLButtonElement>('.favorite-sort [data-channel-id="unwatched"]')!.click()
    assert.equal(selected, 'unwatched')
    for (const [sort, expected] of [['unwatched', 'nao-vista'], ['watched', 'vista']] as const) {
      const filtered = storiesView({ ...options, sort })
      assert.equal(filtered.querySelector('.favorite-sort .channel-picker-trigger')?.textContent,
        sort === 'watched' ? 'Vistos' : 'Não vistos')
      assert.equal(filtered.querySelector('.favorite-total')?.textContent, '1')
      assert.equal(filtered.querySelector<HTMLElement>('.follow-card')?.dataset.storyId, expected)
    }
    const completed = storiesView({ ...options, mode: 'completed' })
    assert.equal(completed.querySelector('.favorite-sort [data-channel-id="unwatched"]'), null)
    assert.equal(completed.querySelector('.favorite-sort [data-channel-id="watched"]'), null)
  } finally { globalThis.document = previous; dom.window.close() }
})
