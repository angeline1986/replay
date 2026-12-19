import { button, element } from '../../shared/dom.ts'

let activeDialog: HTMLDialogElement | null = null

export function confirmVideoRemoval(title: string): Promise<boolean> {
  if (activeDialog) return Promise.resolve(false)
  const dialog = element('dialog', 'remove-dialog')
  activeDialog = dialog
  dialog.setAttribute('aria-labelledby', 'remove-dialog-title')
  dialog.setAttribute('aria-describedby', 'remove-dialog-video')
  const previouslyFocused = document.activeElement as HTMLElement | null
  const previousOverflow = document.documentElement.style.overflow

  return new Promise((resolve) => {
    let confirmed = false
    const finish = (value: boolean) => { confirmed = value; dialog.close() }
    const cancelOnNavigation = () => finish(false)
    const info = element('div', 'remove-dialog-info')
    const heading = element('h2', '', 'Mover para a lixeira?')
    heading.id = 'remove-dialog-title'
    const video = element('p', 'remove-dialog-video', title)
    video.id = 'remove-dialog-video'
    info.append(heading, video)
    const actions = element('div', 'remove-dialog-actions')
    const cancel = button('Não', () => finish(false), 'ghost')
    cancel.autofocus = true
    const remove = button('Sim', () => finish(true), 'primary')
    actions.append(cancel, remove)
    dialog.append(info, actions)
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
