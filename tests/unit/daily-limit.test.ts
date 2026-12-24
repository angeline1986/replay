import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { decideDailySlot, externalTitle, loadWorkflowRuns, saoPauloDay,
  type WorkflowRun } from '../../scripts/daily-limit.ts'

const manual = (id: number, created_at: string): WorkflowRun =>
  ({ id, event: 'workflow_dispatch', created_at })
const scheduled = (id: number, created_at: string): WorkflowRun =>
  ({ id, event: 'schedule', created_at })
const now = '2026-11-04T20:05:00Z'

test('dia local de São Paulo troca às 03:00 UTC em novembro', () => {
  assert.equal(saoPauloDay('2026-11-04T02:59:59Z'), '2026-11-03')
  assert.equal(saoPauloDay('2026-11-04T03:00:00Z'), '2026-11-04')
})

test('primeira manual e automática ocupam duas vagas; segunda manual é negada', () => {
  const runs = [manual(1, '2026-11-04T12:00:00Z'),
    manual(2, '2026-11-04T13:00:00Z'), scheduled(3, '2026-11-04T20:00:00Z')]
  assert.equal(decideDailySlot(1, 'workflow_dispatch', now, runs).allowed, true)
  assert.match(decideDailySlot(2, 'workflow_dispatch', now, runs).reason, /já utilizada/)
  assert.equal(decideDailySlot(3, 'schedule', now, runs).allowed, true)
})

test('coletas das 09h, 17h e 23h15 têm vagas independentes da manual', () => {
  for (const manualTime of ['11:00:00', '16:00:00', '20:01:00']) {
    const runs = [manual(1, `2026-11-04T${manualTime}Z`),
      scheduled(2, '2026-11-04T12:00:00Z'), scheduled(3, '2026-11-04T20:00:00Z'),
      scheduled(4, '2026-11-05T02:15:00Z')]
    assert.equal(decideDailySlot(1, 'workflow_dispatch', now, runs).allowed, true)
    assert.equal(decideDailySlot(2, 'schedule', now, runs).allowed, true)
    assert.equal(decideDailySlot(3, 'schedule', now, runs).allowed, true)
    assert.equal(decideDailySlot(4, 'schedule', '2026-11-05T02:15:00Z', runs).allowed, true)
  }
})

test('quarta automática e segunda manual são negadas separadamente', () => {
  const runs = [manual(1, '2026-11-04T11:00:00Z'),
    scheduled(2, '2026-11-04T12:00:00Z'), scheduled(3, '2026-11-04T20:00:00Z'),
    scheduled(4, '2026-11-05T02:15:00Z'), scheduled(5, '2026-11-05T02:16:00Z'),
    manual(6, '2026-11-05T02:17:00Z')]
  assert.match(decideDailySlot(5, 'schedule', '2026-11-05T02:16:00Z', runs).reason,
    /três coletas automáticas/)
  assert.match(decideDailySlot(6, 'workflow_dispatch', '2026-11-05T02:17:00Z', runs).reason,
    /manual do dia já utilizada/)
})

test('disparo externo aceita uma execução por horário e não consome a vaga manual', () => {
  const date = '2026-11-04'
  const external = (id: number, slot: string, time: string): WorkflowRun => ({
    ...manual(id, time), display_title: externalTitle(slot, date)
  })
  const runs = [external(1, '09:00', '2026-11-04T12:00:00Z'),
    external(2, '17:00', '2026-11-04T20:00:00Z'),
    external(3, '23:15', '2026-11-05T02:15:00Z'),
    external(4, '09:00', '2026-11-04T12:01:00Z'),
    manual(5, '2026-11-04T20:05:00Z')]
  for (const [id, slot, time] of [[1, '09:00', now], [2, '17:00', now],
    [3, '23:15', '2026-11-05T02:15:00Z']] as const) {
    assert.equal(decideDailySlot(id, 'workflow_dispatch', time, runs, slot, date).allowed, true)
  }
  assert.match(decideDailySlot(4, 'workflow_dispatch', now, runs, '09:00', date).reason,
    /já solicitada/)
  assert.equal(decideDailySlot(5, 'workflow_dispatch', now, runs).allowed, true)
  assert.equal(decideDailySlot(1, 'workflow_dispatch', now, runs, '09:00', '2026-11-03').allowed, false)
})

test('execução de outro dia, ausente ou evento indevido falha fechada', () => {
  const old = [manual(1, '2026-11-04T02:59:59Z')]
  assert.equal(decideDailySlot(1, 'workflow_dispatch', now, old).allowed, false)
  assert.equal(decideDailySlot(99, 'workflow_dispatch', now, old).allowed, false)
  assert.equal(decideDailySlot(1, 'push', now, old).allowed, false)
})

test('API usa token somente no cabeçalho e rejeita falha HTTP', async () => {
  let requested = ''
  const fetcher = (async (input: URL | RequestInfo, init?: RequestInit) => {
    requested = String(input)
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-token')
    return Response.json({ workflow_runs: [manual(1, '2026-11-04T12:00:00Z')] })
  }) as typeof fetch
  const runs = await loadWorkflowRuns('owner/repo', 'test-token', '2026-11-04', fetcher)
  assert.equal(runs.length, 1)
  assert.equal(new URL(requested).searchParams.get('branch'), 'main')
  assert.equal(requested.includes('test-token'), false)
  const failed = (async () => new Response('', { status: 403 })) as typeof fetch
  await assert.rejects(loadWorkflowRuns('owner/repo', 'test-token', '2026-11-04', failed), /HTTP 403/)
})

test('paginação lê todo o dia e limita histórico excessivo', async () => {
  let calls = 0
  const fetcher = (async () => {
    calls++
    const items = Array.from({ length: 100 }, (_, i) =>
      manual(1000 - (calls - 1) * 100 - i, '2026-11-04T12:00:00Z'))
    return Response.json({ workflow_runs: items })
  }) as typeof fetch
  await assert.rejects(loadWorkflowRuns('owner/repo', 'test-token', '2026-11-04', fetcher),
    /limite seguro/)
  assert.equal(calls, 10)
})

test('workflow mantém três horários, limite e concorrência', () => {
  const yaml = readFileSync('.github/workflows/monitor.yml', 'utf8')
  assert.match(yaml, /cron: '0 9,17 \* \* \*'/)
  assert.match(yaml, /cron: '15 23 \* \* \*'\s+timezone: 'America\/Sao_Paulo'/)
  assert.match(yaml, /workflow_dispatch:/)
  assert.match(yaml, /REPLAY_SLOT: \$\{\{ inputs\.slot \}\}/)
  assert.match(yaml, /group: replay-monitor-\$\{\{ github\.ref \}\}/)
  assert.match(yaml, /cancel-in-progress: false/)
  assert.match(yaml, /github\.ref == 'refs\/heads\/main'/)
  assert.match(yaml, /steps\.daily_gate\.outputs\.allowed == 'true'/)
  assert.doesNotMatch(yaml, /17 9,21 \* \* \*/)
})

test('cron do Supabase despacha os horários de São Paulo em GMT', () => {
  const sql = readFileSync('supabase/migrations/20261224120000_monitor_dispatch_cron.sql', 'utf8')
  assert.match(sql, /'replay-monitor-09', '0 12 \* \* \*'/)
  assert.match(sql, /'replay-monitor-17', '0 20 \* \* \*'/)
  assert.match(sql, /'replay-monitor-23-15', '15 2 \* \* \*'/)
  assert.match(sql, /vault\.decrypted_secrets/)
  assert.match(sql, /'local_date', to_char\(now\(\) at time zone 'America\/Sao_Paulo'/)
})
