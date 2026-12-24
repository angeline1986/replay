-- O cron do Supabase usa GMT neste projeto. Horários de São Paulo: 09h, 17h e 23h15.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create schema if not exists replay_private;
revoke all on schema replay_private from public, anon, authenticated, service_role;

create or replace function replay_private.dispatch_monitor(slot text)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  github_token text;
begin
  if slot not in ('09:00', '17:00', '23:15') then
    raise exception 'Horário de coleta inválido.';
  end if;
  select decrypted_secret into github_token
    from vault.decrypted_secrets where name = 'replay_github_actions_token';
  if github_token is null then
    raise exception 'Segredo replay_github_actions_token ausente no Vault.';
  end if;
  return net.http_post(
    url := 'https://api.github.com/repos/angeline1986/replay/actions/workflows/monitor.yml/dispatches',
    headers := jsonb_build_object(
      'Accept', 'application/vnd.github+json',
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || github_token,
      'X-GitHub-Api-Version', '2026-03-10'
    ),
    body := jsonb_build_object('ref', 'main', 'inputs', jsonb_build_object(
      'slot', slot,
      'local_date', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')
    ))
  );
end;
$$;

revoke all on function replay_private.dispatch_monitor(text)
  from public, anon, authenticated, service_role;

select cron.schedule('replay-monitor-09', '0 12 * * *',
  $$select replay_private.dispatch_monitor('09:00')$$);
select cron.schedule('replay-monitor-17', '0 20 * * *',
  $$select replay_private.dispatch_monitor('17:00')$$);
select cron.schedule('replay-monitor-23-15', '15 2 * * *',
  $$select replay_private.dispatch_monitor('23:15')$$);
