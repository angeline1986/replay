import { button, element } from '../../shared/dom.ts'
import { iconGlyph } from './icons.ts'

let activeDialog: HTMLDialogElement | null = null

export function confirmVideoRemoval(title: string): Promise<boolean> {
  if (activeDialog) return Promise.resolve(false)
  const dialog = element('dialog', 'remove-dialog')
  activeDialog = dialog
  dialog.setAttribute('aria-labelledby', 'remove-dialog-title')
  dialog.setAttribute('aria-describedby', 'remove-dialog-video remove-dialog-description')
  const previouslyFocused = document.activeElement as HTMLElement | null
  const previousOverflow = document.documentElement.style.overflow

  return new Promise((resolve) => {
    let confirmed = false
    const finish = (value: boolean) => { confirmed = value; dialog.close() }
    const cancelOnNavigation = () => finish(false)
    const close = button('×', () => finish(false), 'remove-dialog-close')
    close.setAttribute('aria-label', 'Cancelar remoção')
    const icon = element('span', 'remove-dialog-icon')
    icon.append(iconGlyph('trash'))
    const heading = element('h2', '', 'Mover para a lixeira?')
    heading.id = 'remove-dialog-title'
    const video = element('p', 'remove-dialog-video', title)
    video.id = 'remove-dialog-video'
    const description = element('p', 'remove-dialog-description',
      'Você poderá restaurar este vídeo com suas marcações pela Lixeira. O vídeo original permanece no YouTube.')
    description.id = 'remove-dialog-description'
    const actions = element('div', 'remove-dialog-actions')
    const cancel = button('Cancelar', () => finish(false), 'ghost')
    cancel.autofocus = true
    const remove = button('Mover para a lixeira', () => finish(true), 'primary')
    actions.append(cancel, remove)
    dialog.append(close, icon, heading, video, description, actions)
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(false) })
    dialog.addEventListener('close', () => {
      window.removeEventListener('hashchange', cancelOnNavigation)
      window.removeEventListener('pagehide', cancelOnNavigation)
      document.documentElement.style.overflow = previousOverflow
      dialog.remove()
      activeDialog = null
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
      resolve(confirmed)
    }, { once: true })
    window.addEventListener('hashchange', cancelOnNavigation)
    window.addEventListener('pagehide', cancelOnNavigation)
    document.body.append(dialog)
    document.documentElement.style.overflow = 'hidden'
    dialog.showModal()
    cancel.focus()
  })
}
