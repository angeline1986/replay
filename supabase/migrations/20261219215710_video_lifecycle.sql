-- Remoção reversível por proprietário e ID do YouTube: novas coletas não a desfazem.
create table public.video_trash (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  youtube_video_id text not null check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (length(title) between 1 and 500),
  channel_name text not null check (length(channel_name) between 1 and 200),
  removed_at timestamptz not null default now(),
  primary key (user_id, youtube_video_id)
);
alter table public.video_trash enable row level security;
revoke all on public.video_trash from public, anon, authenticated;
grant select, insert, update, delete on public.video_trash to authenticated;
create policy video_trash_owner on public.video_trash for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy videos_not_trashed on public.videos as restrictive for select to authenticated
using (not exists (select 1 from public.video_trash t
  where t.user_id = (select auth.uid()) and t.youtube_video_id = videos.youtube_video_id));
create policy saved_videos_not_trashed on public.saved_youtube_videos as restrictive for select to authenticated
using (not exists (select 1 from public.video_trash t
  where t.user_id = (select auth.uid()) and t.youtube_video_id = saved_youtube_videos.youtube_video_id));

create function public.normalize_watched_video() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.is_watched then
    new.is_queued := false;
    new.queued_at := null;
    new.watched_at := coalesce(new.watched_at, now());
    -- Um registro legado salvo à parte não deve reaparecer na fila.
    update public.saved_youtube_videos set is_queued = false
    where user_id = new.user_id and is_queued and youtube_video_id = (
      select youtube_video_id from public.videos where id = new.video_id
    );
  else
    new.watched_at := null;
  end if;
  return new;
end;
$$;
-- Executar antes do trigger que calcula queued_at.
create trigger user_video_state_00_watched before insert or update on public.user_video_state
for each row execute function public.normalize_watched_video();
revoke all on function public.normalize_watched_video() from public, anon, authenticated;

create function public.completed_story_watched() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.completed_at is not null then
    if tg_op = 'UPDATE' then
      if new.completed_at is not distinct from old.completed_at then return new; end if;
    end if;
    insert into public.user_video_state (user_id, video_id, is_watched, watched_at)
    select new.owner_id, v.id, true, new.completed_at
    from public.videos v
    where v.id = new.seed_video_id or exists (
      select 1 from public.story_matches m
      where m.story_id = new.id and m.video_id = v.id and m.status = 'confirmed'
    )
    on conflict (user_id, video_id) do update
      set is_watched = true, watched_at = coalesce(public.user_video_state.watched_at, excluded.watched_at);
  end if;
  return new;
end;
$$;
create trigger tracked_stories_completed_watched after insert or update of completed_at on public.tracked_stories
for each row execute function public.completed_story_watched();
revoke all on function public.completed_story_watched() from public, anon, authenticated;

-- Corrige também conclusões e marcações anteriores, preservando favoritos e demais estados.
insert into public.user_video_state (user_id, video_id, is_watched, watched_at)
select s.owner_id, v.id, true, min(s.completed_at)
from public.tracked_stories s join public.videos v on v.id = s.seed_video_id or exists (
  select 1 from public.story_matches m where m.story_id = s.id and m.video_id = v.id and m.status = 'confirmed'
)
where s.completed_at is not null
group by s.owner_id, v.id
on conflict (user_id, video_id) do update
  set is_watched = true, watched_at = coalesce(public.user_video_state.watched_at, excluded.watched_at);
update public.user_video_state set is_queued = false, queued_at = null where is_watched and is_queued;
