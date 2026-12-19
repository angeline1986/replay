import { button, element } from '../../shared/dom.ts'
import type { Video } from '../../shared/model.ts'

export interface VideoManagement {
  onRemove?: (video: Video) => void
  onCheck?: (video: Video) => Promise<string>
}

export function videoOptions(video: Video, options: VideoManagement): HTMLElement {
  const root = element('details', 'video-options')
  const summary = element('summary', '', 'Opções do vídeo')
  root.append(summary)
  const status = element('p', 'video-meta')
  status.setAttribute('role', 'status')
  if (options.onCheck) {
    const check = button('Verificar no YouTube', () => {
      check.disabled = true
      status.textContent = 'Verificando…'
      void options.onCheck!(video).then((message) => { status.textContent = message })
        .catch((error: unknown) => { status.textContent = error instanceof Error ? error.message : 'Falha ao verificar.' })
        .finally(() => { check.disabled = false })
    }, 'ghost')
    root.append(check)
  }
  if (options.onRemove) root.append(button('Remover do RePlay', () => options.onRemove!(video), 'ghost'))
  root.append(status)
  root.hidden = !options.onRemove && !options.onCheck
  return root
}
