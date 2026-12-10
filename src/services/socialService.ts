import { supabase, isSupabaseConfigured } from './supabase';
import { SafeStorage } from './storage';

const FOLLOWING_KEY = '@dailytrack_following_ids';

export class SocialService {
  static async getFollowingIds(userId: string): Promise<string[]> {
    if (isSupabaseConfigured() && userId) {
      try {
        const { data, error } = await supabase
          .from('friends')
          .select('following_id')
          .eq('follower_id', userId);
        if (data && !error) {
          const ids = data.map((r: any) => r.following_id);
          await SafeStorage.setItem(FOLLOWING_KEY, JSON.stringify(ids));
          return ids;
        }
      } catch {
        // fallback local
      }
    }
    const raw = await SafeStorage.getItem(FOLLOWING_KEY);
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
    await SafeStorage.setItem(FOLLOWING_KEY, JSON.stringify(updated));
    return !isFollowing;
  }
}
