import { supabase, isSupabaseConfigured } from './supabase';
import { SafeStorage } from './storage';
import { User } from '../types';

const getFollowingKey = (userId: string) => `@dailytrack_following_ids_${userId}`;

export class SocialService {
  static async getFollowingIds(userId: string): Promise<string[]> {
    if (!userId) return [];
    const key = getFollowingKey(userId);
    let localIds: string[] = [];
    const raw = await SafeStorage.getItem(key);
    if (raw) {
      try {
        localIds = JSON.parse(raw);
      } catch {
        localIds = [];
      }
    }

    if (isSupabaseConfigured()) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const effectiveId = sessionData?.session?.user?.id || userId;
        const { data, error } = await supabase
          .from('friends')
          .select('following_id')
          .eq('follower_id', effectiveId);
        if (data && !error) {
          const ids = data.map((r: any) => r.following_id);
          if (ids.length > 0 || localIds.length === 0) {
            await SafeStorage.setItem(key, JSON.stringify(ids));
            return ids;
          }
          return localIds;
        }
      } catch {
        // fallback local
      }
    }
    return localIds;
  }

  static async toggleFollow(followerId: string, targetId: string): Promise<boolean> {
    const current = await this.getFollowingIds(followerId);
    const isFollowing = current.includes(targetId);
    const key = getFollowingKey(followerId);

    if (isSupabaseConfigured() && followerId) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const effectiveId = sessionData?.session?.user?.id || followerId;
        if (isFollowing) {
          await supabase
            .from('friends')
            .delete()
            .eq('follower_id', effectiveId)
            .eq('following_id', targetId);
        } else {
          await supabase
            .from('friends')
            .insert({ follower_id: effectiveId, following_id: targetId });
        }
      } catch {
        // fallback local
      }
    }

    const updated = isFollowing
      ? current.filter(id => id !== targetId)
      : [...current, targetId];
    await SafeStorage.setItem(key, JSON.stringify(updated));
    return !isFollowing;
  }

  static async getFollowersIds(userId: string): Promise<string[]> {
    if (!isSupabaseConfigured() || !userId) return [];
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const effectiveId = sessionData?.session?.user?.id || userId;
      const { data, error } = await supabase
        .from('friends')
        .select('follower_id')
        .eq('following_id', effectiveId);
      if (data && !error) {
        return data.map((r: any) => r.follower_id);
      }
    } catch {
      // ignore
    }
    return [];
  }

  static async getUsersByIds(ids: string[]): Promise<User[]> {
    if (!isSupabaseConfigured() || !ids || ids.length === 0) return [];
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, nome, avatar_url, created_at')
        .in('id', ids);
      if (data && !error) {
        return data.map((u: any) => ({ ...u, email: '' }));
      }
    } catch {
      // ignore
    }
    return [];
  }

  static async getFollowingFeed(followingIds: string[]): Promise<any[]> {
    if (!isSupabaseConfigured() || !followingIds || followingIds.length === 0) return [];
    try {
      const { data, error } = await supabase
        .from('records')
        .select('*, musica:musics(*), usuario:users(id, nome, avatar_url)')
        .in('usuario_id', followingIds)
        .order('data', { ascending: false })
        .limit(15);
      if (data && !error) return data;
    } catch {
      // ignore
    }
    return [];
  }
}
