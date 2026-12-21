import { button } from '../shared/dom.ts'

const expanded = new Set<string>()
let nextId = 0

export function mobileToolbars(root: HTMLElement): void {
  for (const controls of root.querySelectorAll<HTMLElement>('.favorite-toolbar-controls')) {
    if (controls.matches('.channel-toolbar-form, .sequence-toolbar-actions')) continue
    const heading = controls.parentElement!
    const key = heading.querySelector('h1')?.textContent ?? ''
    const id = `mobile-filters-${++nextId}`
    controls.id = id
    heading.classList.add('mobile-filter-toolbar')
    heading.classList.toggle('filters-expanded', expanded.has(key))
    const toggle = button('Filtros', () => {
      const open = heading.classList.toggle('filters-expanded')
      if (open) expanded.add(key); else expanded.delete(key)
      toggle.setAttribute('aria-expanded', String(open))
    }, 'ghost mobile-filters-toggle')
    toggle.setAttribute('aria-controls', id)
    toggle.setAttribute('aria-expanded', String(expanded.has(key)))
    toggle.setAttribute('aria-label', `Mostrar ou ocultar filtros de ${key}`)
    controls.before(toggle)
  }
}
