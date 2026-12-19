import { button, element, notice } from '../../shared/dom.ts'
import { validVideoUrl } from '../../shared/model.ts'
import type { TrashedVideo } from '../../shared/video-trash.ts'

export function trashView(load: () => Promise<TrashedVideo[]>, restore: (id: string) => Promise<void>): HTMLElement {
  const root = element('section', 'content')
  root.append(element('h1', '', 'Lixeira'), notice('Vídeos removidos ficam fora das listas. Restaure para recuperar suas marcações e vínculos com histórias.'))
  const list = element('div', 'video-grid')
  root.append(list)
  const refresh = async () => {
    list.replaceChildren(notice('Carregando…'))
    try {
      const videos = await load()
      list.replaceChildren()
      if (!videos.length) list.append(notice('A lixeira está vazia.'))
      for (const video of videos) {
        const card = element('article', 'video-card video-body')
        const link = element('a', '', 'Abrir no YouTube')
        link.href = validVideoUrl(video.youtube_video_id); link.target = '_blank'; link.rel = 'noopener noreferrer'
        const status = element('p', 'video-meta')
        status.setAttribute('role', 'status')
        const action = button('Restaurar vídeo', () => {
          action.disabled = true
          void restore(video.youtube_video_id).then(refresh).catch(() => {
            status.textContent = 'Não foi possível restaurar. Tente novamente.'; action.disabled = false
          })
        }, 'primary')
        card.append(element('h2', '', video.title), element('p', 'video-meta', video.channel_name), link, action, status)
        list.append(card)
      }
    } catch { list.replaceChildren(notice('Não foi possível carregar a lixeira.', 'error'), button('Tentar novamente', () => { void refresh() }, 'ghost')) }
  }
  void refresh()
  return root
}
