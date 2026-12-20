import { button, element, notice } from '../../shared/dom.ts'
import type { UsageSummary } from './data.ts'

const dailyLimit = 10_000

function metric(label: string, value: string): HTMLElement {
  const card = element('div', 'usage-metric')
  card.append(element('span', '', label), element('strong', '', value))
  return card
}

function details(summary: UsageSummary): HTMLElement {
  const content = element('div', 'usage-details')
  const estimate = summary.lower === summary.upper ? String(summary.lower)
    : `${summary.lower}–${summary.upper}`
  const cards = element('div', 'usage-metrics')
  cards.append(metric('Unidades estimadas', estimate),
    metric('Verificações de canais', String(summary.channels)),
    metric('Tentativas de cadastro', String(summary.attempts)))
  const quota = element('div', 'usage-quota')
  const quotaHead = element('div', 'usage-quota-head')
  quotaHead.append(element('strong', '', 'Limite diário'),
    element('span', '', `${dailyLimit.toLocaleString('pt-BR')} unidades`))
  const progress = element('progress')
  progress.max = dailyLimit
  progress.value = Math.min(summary.upper, dailyLimit)
  progress.setAttribute('aria-label', 'Parcela estimada da cota diária')
  quota.append(quotaHead, progress)
  const day = summary.day.split('-').reverse().join('/')
  const last = summary.lastCheck ? new Date(summary.lastCheck).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short'
  }) : 'Nenhuma coleta registrada'
  const info = element('p', 'usage-note',
    `Dia da cota: ${day} (horário do Pacífico). Última coleta registrada: ${last}.`)
  const caveat = element('p', 'usage-note',
    'Estimativa das coletas e cadastros registrados pelo RePlay. Buscas avulsas e outros usos da chave não entram neste cálculo; o total exato fica no Google Cloud.')
  const cloud = element('a', 'usage-cloud', 'Ver total exato no Google Cloud ↗')
  cloud.href = 'https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas'
  cloud.target = '_blank'
  cloud.rel = 'noopener noreferrer'
  content.append(cards, quota)
  if (!summary.channels && !summary.attempts) {
    content.append(element('p', 'usage-note', 'Nenhuma coleta ou tentativa de cadastro registrada neste dia da cota.'))
  }
  content.append(info, caveat, cloud)
  return content
}

export function usageView(load?: () => Promise<UsageSummary>): HTMLElement {
  const root = element('section', 'content usage-page')
  const heading = element('div', 'favorites-toolbar')
  const title = element('div', 'favorite-page-title')
  title.append(element('h1', '', 'Consumo do YouTube'))
  heading.append(title)
  const body = element('div', 'usage-body')
  if (!load) body.append(notice('Consumo indisponível no modo demonstração.'))
  else {
    let previous: UsageSummary | undefined
    const status = notice('')
    status.setAttribute('aria-live', 'polite')
    status.setAttribute('aria-atomic', 'true')
    const reload = button('Atualizar consumo', () => { void refresh() }, 'ghost usage-refresh')
    heading.append(reload)
    root.append(heading, status, body, element('p', 'usage-note',
      'Atualizar consumo consulta os registros disponíveis no RePlay. A coleta de vídeos acontece separadamente.'))
    async function refresh(): Promise<void> {
      if (reload.disabled) return
      reload.disabled = true
      reload.textContent = 'Atualizando…'
      body.setAttribute('aria-busy', 'true')
      status.className = 'notice'
      status.setAttribute('role', 'status')
      status.textContent = 'Consultando consumo…'
      try {
        const summary = await load!()
        const unchanged = previous && (Object.keys(summary) as (keyof UsageSummary)[])
          .every((key) => summary[key] === previous![key])
        body.replaceChildren(details(summary))
        const time = new Date().toLocaleTimeString('pt-BR')
        status.textContent = `Consumo atualizado às ${time}.` +
          (unchanged ? ' Nenhuma alteração desde a consulta anterior.' : '')
        previous = summary
      } catch (error) {
        status.className = 'notice error'
        status.setAttribute('role', 'alert')
        status.textContent = 'Não foi possível atualizar o consumo.' +
          (error instanceof Error ? ` ${error.message}` : '') +
          (previous ? ' Os valores exibidos são da última consulta bem-sucedida.' : '') + ' Tente novamente.'
      } finally {
        reload.disabled = false
        reload.textContent = 'Atualizar consumo'
        body.setAttribute('aria-busy', 'false')
      }
    }
    void refresh()
    return root
  }
  root.append(heading, body)
  return root
}
