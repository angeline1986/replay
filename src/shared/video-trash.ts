import type { SupabaseClient } from '@supabase/supabase-js'
import type { Video } from './model.ts'

export interface TrashedVideo {
  youtube_video_id: string
  title: string
  channel_name: string
  removed_at: string
}

export async function trashVideo(db: SupabaseClient, userId: string, video: Video): Promise<void> {
  const { error } = await db.from('video_trash').upsert({ user_id: userId,
    youtube_video_id: video.youtube_video_id, title: video.title,
    channel_name: video.channel?.name ?? 'Canal', removed_at: new Date().toISOString()
  }, { onConflict: 'user_id,youtube_video_id' })
  if (error) throw new Error(error.message)
}

export async function restoreVideo(db: SupabaseClient, userId: string, youtubeId: string): Promise<void> {
  const { error } = await db.from('video_trash').delete()
    .eq('user_id', userId).eq('youtube_video_id', youtubeId)
  if (error) throw new Error(error.message)
}

export async function loadTrash(db: SupabaseClient, userId: string): Promise<TrashedVideo[]> {
  const rows: TrashedVideo[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db.from('video_trash')
      .select('youtube_video_id,title,channel_name,removed_at').eq('user_id', userId)
      .order('removed_at', { ascending: false }).order('youtube_video_id').range(offset, offset + 499)
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if (!data || data.length < 500) return rows
  }
}
