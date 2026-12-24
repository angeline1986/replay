# Agendamento da coleta

O coletor continua no GitHub Actions. O Supabase Cron cria os disparos nos horários
09:00, 17:00 e 23:15 de `America/Sao_Paulo`. O banco hospedado usa `cron.timezone=GMT`;
por isso os três cron jobs são `0 12 * * *`, `0 20 * * *` e `15 2 * * *` em UTC.
O disparo das 02:15 UTC pertence à noite do dia anterior em São Paulo.

A migração `20261224120000_monitor_dispatch_cron.sql` habilita `pg_cron` e `pg_net`,
cria uma função privada de despacho e registra os três jobs. A função chama a API
`workflow_dispatch` com o horário e a data local. O gate do workflow permite somente
o primeiro disparo de cada horário e mantém uma coleta manual independente por dia.

## Ativação

1. Crie um token GitHub de acesso específico ao repositório `angeline1986/replay`,
   com permissão de repositório `Actions: Read and write`. Defina validade e rotação.
2. No Vault do projeto Supabase `fxbivwcfwqdvotohzrwg`, salve o token com o nome
   `replay_github_actions_token`. Não coloque o valor no repositório, no terminal
   compartilhado ou nesta documentação.
3. Publique a versão do workflow que aceita `slot` e `local_date`. Confirme o CI.
4. Aplique a migração ao projeto vinculado e confirme os três jobs em `cron.job`.
5. Confira a resposta HTTP do `pg_net` e um run `Coleta externa ...` com a etapa
   `Coletar vídeos públicos` concluída. Só então remova o gatilho `schedule` do
   GitHub para evitar coletas duplicadas.

O GitHub ainda executa o job depois do despacho e pode enfileirá-lo brevemente.
O cron externo evita os atrasos de horas observados no gatilho `schedule`, mas não
promete início no segundo exato. Se o token expirar, os jobs continuam registrados,
mas a API do GitHub rejeitará os disparos; confira `net._http_response` e rotacione
o segredo no Vault.
