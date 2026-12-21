import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { sidebarView } from '../../src/app/shell.ts'
import { mobileToolbars } from '../../src/app/mobile-toolbar.ts'

function withDocument(run: (dom: JSDOM) => void): void {
  const original = globalThis.document
  const dom = new JSDOM('<!doctype html><html><body></body></html>')
  globalThis.document = dom.window.document
  try { run(dom) } finally { globalThis.document = original; dom.window.close() }
}

test('menu do celular abre, fecha por Escape e fecha ao navegar', () => {
  withDocument((dom) => {
    const sidebar = sidebarView('videos', true, () => {})
    document.body.append(sidebar)
    const toggle = sidebar.querySelector<HTMLButtonElement>('.mobile-menu-toggle')!
    assert.equal(toggle.getAttribute('aria-expanded'), 'false')
    assert.equal(toggle.getAttribute('aria-controls'), sidebar.querySelector('nav')?.id)
    assert.equal(sidebar.querySelectorAll('nav a').length, 10)
    toggle.click()
    assert.equal(toggle.getAttribute('aria-expanded'), 'true')
    assert.ok(sidebar.classList.contains('menu-open'))
    sidebar.querySelector<HTMLAnchorElement>('nav a')!.focus()
    sidebar.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    assert.equal(toggle.getAttribute('aria-expanded'), 'false')
    assert.equal(document.activeElement, toggle)
    toggle.click()
    sidebar.querySelector<HTMLAnchorElement>('[href="#channels"]')!.click()
    assert.equal(toggle.getAttribute('aria-expanded'), 'false')
    assert.ok(sidebar.querySelector('.sidebar-logout'))
    assert.equal(sidebarView('videos', false).querySelector('.mobile-menu-toggle'), null)
  })
})

test('filtros preservam expansão após redesenhar e não escondem ações de canal ou sequência', () => {
  withDocument(() => {
    const make = () => {
      const root = document.createElement('section')
      root.innerHTML = '<div><h1>Página de teste</h1><div class="favorite-toolbar-controls"><input></div></div>' +
        '<div><form class="favorite-toolbar-controls channel-toolbar-form"></form></div>' +
        '<div><div class="favorite-toolbar-controls sequence-toolbar-actions"></div></div>'
      mobileToolbars(root)
      return root
    }
    const first = make()
    const toggle = first.querySelector<HTMLButtonElement>('.mobile-filters-toggle')!
    assert.equal(first.querySelectorAll('.mobile-filters-toggle').length, 1)
    toggle.click()
    assert.equal(toggle.getAttribute('aria-expanded'), 'true')
    const second = make()
    assert.ok(second.querySelector('.filters-expanded'))
    const next = second.querySelector<HTMLButtonElement>('.mobile-filters-toggle')!
    assert.equal(next.getAttribute('aria-controls'), second.querySelector('.favorite-toolbar-controls')?.id)
    next.click()
    assert.equal(make().querySelector('.filters-expanded'), null)
  })
})
