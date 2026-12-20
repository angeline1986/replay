import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import type { UsageSummary } from '../../src/features/usage/data.ts'
import { usageView } from '../../src/features/usage/view.ts'

const empty: UsageSummary = { day: '2026-12-20', lower: 0, upper: 0,
  channels: 0, attempts: 0, lastCheck: '2026-12-19T22:44:00Z' }
const collected: UsageSummary = { ...empty, lower: 3, upper: 5,
  channels: 2, lastCheck: '2026-12-20T20:00:00Z' }
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

async function withDocument(run: () => Promise<void>): Promise<void> {
  const original = globalThis.document
  const dom = new JSDOM('<!doctype html><html><body></body></html>')
  globalThis.document = dom.window.document
  try { await run() }
  finally { globalThis.document = original; dom.window.close() }
}

test('atualizar consulta novamente e confirma mesmo quando os dados não mudam', async () => {
  await withDocument(async () => {
    let calls = 0
    let finish!: (summary: UsageSummary) => void
    const view = usageView(() => {
      calls++
      return new Promise((resolve) => { finish = resolve })
    })
    const reload = view.querySelector('button')!
    const status = view.querySelector('[role="status"]')!
    assert.equal(calls, 1)
    assert.equal(reload.disabled, true)
    assert.equal(reload.textContent, 'Atualizando…')
    finish(empty)
    await settle()
    assert.equal(reload.disabled, false)
    assert.match(status.textContent ?? '', /Consumo atualizado às \d{2}:\d{2}:\d{2}/)
    assert.match(view.textContent ?? '', /Nenhuma coleta ou tentativa de cadastro registrada/)
    assert.match(view.textContent ?? '', /A coleta de vídeos acontece separadamente/)
    const lastCollection = view.querySelector('.usage-details')!.textContent

    reload.click()
    reload.click()
    assert.equal(calls, 2)
    assert.equal(reload.disabled, true)
    assert.equal(reload.textContent, 'Atualizando…')
    assert.equal(view.querySelector('.usage-body')?.getAttribute('aria-busy'), 'true')
    assert.equal(status.textContent, 'Consultando consumo…')
    assert.equal(view.querySelector('.usage-details')?.textContent, lastCollection)
    finish({ ...empty })
    await settle()
    assert.match(status.textContent ?? '', /Nenhuma alteração desde a consulta anterior/)
    assert.equal(status.getAttribute('aria-live'), 'polite')
    assert.equal(reload.disabled, false)
    assert.equal(reload.textContent, 'Atualizar consumo')
    assert.equal(view.querySelector('.usage-body')?.getAttribute('aria-busy'), 'false')

    reload.click()
    finish(collected)
    await settle()
    assert.equal(calls, 3)
    assert.match(view.querySelector('.usage-metrics')?.textContent ?? '', /3–5/)
    assert.equal(view.querySelector('progress')?.value, 5)
    assert.doesNotMatch(status.textContent ?? '', /Nenhuma alteração/)
    assert.doesNotMatch(view.textContent ?? '', /Nenhuma coleta ou tentativa/)
  })
})

test('falha ao atualizar preserva valores anteriores e permite tentar novamente', async () => {
  await withDocument(async () => {
    let fail = false
    const view = usageView(async () => {
      if (fail) throw new Error('Conexão indisponível.')
      return collected
    })
    await settle()
    const reload = view.querySelector('button')!
    fail = true
    reload.click()
    await settle()
    const alert = view.querySelector('[role="alert"]')!
    assert.match(alert.textContent ?? '', /Não foi possível atualizar o consumo/)
    assert.match(alert.textContent ?? '', /Conexão indisponível/)
    assert.match(alert.textContent ?? '', /valores exibidos são da última consulta bem-sucedida/)
    assert.doesNotMatch(alert.textContent ?? '', /Consumo atualizado às/)
    assert.equal(view.querySelector('progress')?.value, 5)
    assert.equal(reload.disabled, false)

    fail = false
    reload.click()
    await settle()
    assert.equal(view.querySelector('[role="alert"]'), null)
    assert.equal(view.querySelector('.notice.error'), null)
    assert.match(view.querySelector('[role="status"]')?.textContent ?? '', /Consumo atualizado às/)
  })
})

test('erro inicial permite nova consulta e modo demonstração não oferece atualização', async () => {
  await withDocument(async () => {
    let fail = true
    const view = usageView(async () => {
      if (fail) throw new Error('Conexão indisponível.')
      return empty
    })
    await settle()
    assert.match(view.querySelector('[role="alert"]')?.textContent ?? '', /Tente novamente/)
    assert.doesNotMatch(view.textContent ?? '', /última consulta bem-sucedida/)
    assert.equal(view.querySelector('.usage-details'), null)
    fail = false
    view.querySelector('button')!.click()
    await settle()
    assert.equal(view.querySelector('progress')?.value, 0)
    assert.equal(view.querySelector('[role="alert"]'), null)
    const demo = usageView()
    assert.equal(demo.querySelector('button'), null)
    assert.match(demo.textContent ?? '', /indisponível no modo demonstração/)
  })
})
