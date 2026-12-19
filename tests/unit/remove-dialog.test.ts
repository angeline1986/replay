import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { confirmVideoRemoval } from '../../src/features/videos/remove-dialog.ts'

test('remoção exige confirmação explícita e permite cancelar com segurança', async () => {
  const previousDocument = globalThis.document, previousWindow = globalThis.window
  const dom = new JSDOM('<!doctype html><button id="trigger">Remover</button>')
  globalThis.document = dom.window.document
  globalThis.window = dom.window as unknown as Window & typeof globalThis
  // JSDOM não implementa a top layer; simula apenas abertura e fechamento.
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  dom.window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new dom.window.Event('close'))
  }
  try {
    const trigger = document.querySelector<HTMLButtonElement>('#trigger')!
    const open = () => {
      trigger.focus()
      return confirmVideoRemoval('<img src=x onerror=alert(1)> Título do vídeo')
    }
    for (const action of ['cancel', 'escape', 'navigate', 'confirm']) {
      const pending = open()
      const dialog = document.querySelector<HTMLDialogElement>('dialog')!
      assert.equal(dialog.open, true)
      assert.equal(document.querySelectorAll('dialog').length, 1)
      assert.equal(dialog.querySelector('img'), null)
      assert.match(dialog.querySelector('.remove-dialog-video')?.textContent ?? '', /<img/)
      assert.equal(dialog.querySelector('.ghost')?.textContent, 'Não')
      assert.equal(dialog.querySelector('.primary')?.textContent, 'Sim')
      assert.equal(document.activeElement, dialog.querySelector('.ghost'))
      assert.equal(document.documentElement.style.overflow, 'hidden')
      assert.equal(await confirmVideoRemoval('Segundo clique'), false)
      let settled = false
      void pending.then(() => { settled = true })
      await Promise.resolve()
      assert.equal(settled, false, 'abrir a confirmação não autoriza remover')
      if (action === 'escape') dialog.dispatchEvent(new dom.window.Event('cancel', { cancelable: true }))
      else if (action === 'navigate') window.dispatchEvent(new dom.window.Event('hashchange'))
      else dialog.querySelector<HTMLButtonElement>(action === 'confirm' ? '.primary' : '.ghost')!.click()
      assert.equal(await pending, action === 'confirm')
      assert.equal(document.querySelector('dialog'), null)
      assert.equal(document.documentElement.style.overflow, '')
      assert.equal(document.activeElement, trigger)
    }
  } finally {
    globalThis.document = previousDocument; globalThis.window = previousWindow
    dom.window.close()
  }
})
