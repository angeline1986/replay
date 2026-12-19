import type { Video } from '../../shared/model.ts'
import { iconButton } from './icons.ts'

export interface VideoManagement {
  onRemove?: (video: Video) => void
}

export function appendRemoveButton(actions: HTMLElement, video: Video, options: VideoManagement): void {
  if (!options.onRemove) return
  const remove = iconButton('Remover do RePlay', 'trash', () => options.onRemove!(video))
  remove.removeAttribute('aria-pressed')
  actions.append(remove)
}
