import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { storyToolbar } from '../../src/features/stories/toolbar.ts'
import { videoView } from '../../src/features/videos/view.ts'
import { demoChannels, demoVideos } from '../../src/shared/demo.ts'
import type { StoryGroup } from '../../src/shared/story-model.ts'
import type { Channel, Video } from '../../src/shared/model.ts'

const names = ['Zebra', 'Árvore', 'Canal 10', 'Canal 2']
const channels: Channel[] = names.map((name, index) => ({ ...demoChannels[0],
  id: `channel-${index}`, name, is_top: index === 1 }))
const videos: Video[] = channels.map((channel, index) => ({ ...demoVideos[0],
  id: `video-${index}`, channel_id: channel.id, channel: { id: channel.id, name: channel.name },
  state: { video_id: `video-${index}`, is_favorite: true, is_watched: false,
    is_queued: true, is_deprioritized: true } }))

function withDocument(run: () => void): void {
  const original = globalThis.document
  const dom = new JSDOM('<!doctype html><html><body></body></html>')
  globalThis.document = dom.window.document
  try { run() } finally { globalThis.document = original; dom.window.close() }
}

function options(view: HTMLElement): string[] {
  return [...view.querySelectorAll<HTMLButtonElement>('.favorite-channel-filter .channel-picker-option')]
    .map((option) => option.title)
}

test('Minhas histórias e Concluídos ordenam canais em português e preservam seleção', () => {
  withDocument(() => {
    const groups = videos.map((seed) => ({ seed, confirmed: [], pending: [] } as unknown as StoryGroup))
    for (const completed of [false, true]) {
      let selected = ''
      const view = storyToolbar({ source: groups, channels, completed,
        selectedChannelId: '', onChannelSelect: (id) => { selected = id },
        query: '', onQuery: () => {}, sort: 'recent', onSort: () => {} })
      assert.deepEqual(options(view), ['Canais', 'Árvore', 'Canal 2', 'Canal 10', 'Zebra'])
      view.querySelector<HTMLButtonElement>('.favorite-channel-filter [data-channel-id="channel-2"]')!.click()
      assert.equal(selected, 'channel-2')
    }
  })
})

test('telas de vídeos ordenam canais monitorados e externos juntos', () => {
  withDocument(() => {
    const external: Video = { ...videos[0], channel_id: 'external',
      channel: { id: 'external', name: 'Baleia' }, external: true }
    for (const mode of ['videos', 'favorites', 'queue', 'deprioritized'] as const) {
      let selected = ''
      const view = videoView({ mode, videos, channels, collectionVideos: [...videos, external],
        filter: { query: '', status: 'all', channelId: '' }, sort: 'recent', hasMore: false,
        onFilter: (filter) => { selected = filter.channelId }, onSort: () => {},
        onToggle: () => {}, onFollow: () => {}, trackedVideoIds: new Set(), onLoadMore: () => {} })
      const expected = mode === 'queue' || mode === 'deprioritized'
        ? ['Canais', 'Árvore', 'Baleia', 'Canal 2', 'Canal 10', 'Zebra']
        : ['Canais', 'Árvore', 'Canal 2', 'Canal 10', 'Zebra']
      assert.deepEqual(options(view), expected, mode)
      view.querySelector<HTMLButtonElement>('.favorite-channel-filter [data-channel-id="channel-1"]')!.click()
      assert.equal(selected, 'channel-1', mode)
    }
  })
})
