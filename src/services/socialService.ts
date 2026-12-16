import { supabase, isSupabaseConfigured } from './supabase';
import { SafeStorage } from './storage';
import { User } from '../types';

const getFollowingKey = (userId: string) => `@dailytrack_following_ids_${userId}`;

export class SocialService {
  static async getFollowingIds(userId: string): Promise<string[]> {
    if (!userId) return [];
    const key = getFollowingKey(userId);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('friends')
          .select('following_id')
          .eq('follower_id', userId);
        if (data && !error) {
          const ids = data.map((r: any) => r.following_id);
          await SafeStorage.setItem(key, JSON.stringify(ids));
          return ids;
        }
      } catch {
        // fallback local
      }
    }
    const raw = await SafeStorage.getItem(key);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  static async toggleFollow(followerId: string, targetId: string): Promise<boolean> {
    const current = await this.getFollowingIds(followerId);
    const isFollowing = current.includes(targetId);
    const key = getFollowingKey(followerId);

    if (isSupabaseConfigured() && followerId) {
      try {
        if (isFollowing) {
          await supabase
            .from('friends')
            .delete()
            .eq('follower_id', followerId)
            .eq('following_id', targetId);
        } else {
          await supabase
            .from('friends')
            .insert({ follower_id: followerId, following_id: targetId });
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
      const { data, error } = await supabase
        .from('friends')
        .select('follower_id')
        .eq('following_id', userId);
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
}
