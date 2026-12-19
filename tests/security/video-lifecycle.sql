\set ON_ERROR_STOP on
begin;
insert into public.profiles(user_id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');
insert into public.channels(id,owner_id,youtube_channel_id,name) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','11111111-1111-1111-1111-111111111111',
   'UCaaaaaaaaaaaaaaaaaaaaaa','Canal A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','22222222-2222-2222-2222-222222222222',
   'UCbbbbbbbbbbbbbbbbbbbbbb','Canal B');
insert into public.videos(id,channel_id,youtube_video_id,title,url,thumbnail_url,published_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'aaaaaaaaaaa','Obra Distinta Parte 1','https://youtube.com/a','https://youtube.com/a',now()),
  ('aaaaaaaa-0000-0000-0000-000000000002','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'bbbbbbbbbbb','Obra Distinta Parte 2','https://youtube.com/b','https://youtube.com/b',now()),
  ('aaaaaaaa-0000-0000-0000-000000000003','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'ccccccccccc','Obra Distinta Parte 3','https://youtube.com/c','https://youtube.com/c',now()),
  ('bbbbbbbb-0000-0000-0000-000000000001','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'ddddddddddd','Outra Obra Parte 1','https://youtube.com/d','https://youtube.com/d',now()),
  ('bbbbbbbb-0000-0000-0000-000000000002','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'eeeeeeeeeee','Outra Obra Parte 2','https://youtube.com/e','https://youtube.com/e',now());

insert into public.tracked_stories(id,owner_id,seed_video_id,name,canonical_key) values
  ('cccccccc-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111',
   'aaaaaaaa-0000-0000-0000-000000000001','Obra Distinta','obra distinta'),
  ('cccccccc-0000-0000-0000-000000000002','22222222-2222-2222-2222-222222222222',
   'bbbbbbbb-0000-0000-0000-000000000001','Outra Obra','outra obra');
insert into public.story_matches(story_id,video_id,status,score,reason,decided_at) values
  ('cccccccc-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002','confirmed',100,'Teste',now()),
  ('cccccccc-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000003','pending',90,'Teste',null);
insert into public.saved_youtube_videos(user_id,youtube_video_id,youtube_channel_id,channel_name,title,thumbnail_url,published_at,is_queued)
values ('11111111-1111-1111-1111-111111111111','aaaaaaaaaaa','UCaaaaaaaaaaaaaaaaaaaaaa','Canal A','Obra Distinta','https://example.com/a',now(),true);
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
set local role authenticated;
insert into public.user_video_state(user_id,video_id,is_favorite,is_queued) values
  ('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001',true,true);
update public.tracked_stories set completed_at=now(), is_followed=false
where id='cccccccc-0000-0000-0000-000000000001';
do $$
begin
  if (select count(*) from public.user_video_state where is_watched and not is_queued and queued_at is null) <> 2 then
    raise exception 'Conclusão não marcou inicial e confirmado como vistos e fora da fila';
  end if;
  if not (select is_favorite from public.user_video_state where video_id='aaaaaaaa-0000-0000-0000-000000000001') then
    raise exception 'Conclusão perdeu favorito';
  end if;
  if exists (select 1 from public.user_video_state where video_id='aaaaaaaa-0000-0000-0000-000000000003') then
    raise exception 'Conclusão marcou sugestão pendente';
  end if;
  if exists (select 1 from public.saved_youtube_videos where is_queued) then
    raise exception 'Registro legado continuou na fila';
  end if;
end $$;
update public.tracked_stories set completed_at=null, is_followed=true
where id='cccccccc-0000-0000-0000-000000000001';
do $$
begin
  if (select count(*) from public.user_video_state where is_watched) <> 2 then
    raise exception 'Retomada apagou histórico de visto';
  end if;
end $$;
update public.user_video_state set is_queued=true where is_watched;
do $$ begin
  if exists (select 1 from public.user_video_state where is_watched and is_queued) then
    raise exception 'Aceitou visto na fila';
  end if;
end $$;
insert into public.video_trash(user_id,youtube_video_id,title,channel_name)
values ('11111111-1111-1111-1111-111111111111','aaaaaaaaaaa','Obra Distinta','Canal A');
do $$ begin
  if exists (select 1 from public.videos where youtube_video_id='aaaaaaaaaaa') or
     exists (select 1 from public.saved_youtube_videos where youtube_video_id='aaaaaaaaaaa') or
     exists (select 1 from public.user_video_state where video_id='aaaaaaaa-0000-0000-0000-000000000001') then
    raise exception 'Vídeo removido continua visível';
  end if;
  if not exists (select 1 from public.video_trash) then raise exception 'Lixeira vazia'; end if;
end $$;
-- Coleta atualiza metadados, mas nunca restaura o vídeo.
reset role;
update public.videos set title='Título atualizado pela coleta' where youtube_video_id='aaaaaaaaaaa';
set local role authenticated;
do $$ begin
  if exists (select 1 from public.videos where youtube_video_id='aaaaaaaaaaa') then
    raise exception 'Coleta restaurou vídeo removido';
  end if;
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',true);
do $$ begin
  if exists (select 1 from public.video_trash) then raise exception 'Lixeira alheia exposta'; end if;
  delete from public.video_trash where youtube_video_id='aaaaaaaaaaa';
  begin
    insert into public.video_trash(user_id,youtube_video_id,title,channel_name)
    values ('11111111-1111-1111-1111-111111111111','bbbbbbbbbbb','Alheio','Canal');
    raise exception 'Permitiu remover em outra conta';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
do $$ begin
  if not exists (select 1 from public.video_trash) then raise exception 'Outro usuário restaurou vídeo'; end if;
end $$;
delete from public.video_trash where youtube_video_id='aaaaaaaaaaa';
do $$ begin
  if not exists (select 1 from public.videos where youtube_video_id='aaaaaaaaaaa') then raise exception 'Vídeo não restaurado'; end if;
  if not exists (select 1 from public.user_video_state
    where video_id='aaaaaaaa-0000-0000-0000-000000000001' and is_favorite and is_watched and not is_queued) then
    raise exception 'Restauração perdeu estados';
  end if;
  if not exists (select 1 from public.tracked_stories where seed_video_id='aaaaaaaa-0000-0000-0000-000000000001') then
    raise exception 'Restauração perdeu história';
  end if;
end $$;
rollback;
