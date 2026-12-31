import { AppScreen } from '../types';

export interface OnlinePlatformUser {
  presenceKey: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string | null;
  zone: string;
  isGuest: boolean;
  screen: AppScreen;
  joinedAt: string;
  gpsVisible?: boolean;
  lat?: number | null;
  lng?: number | null;
}

export interface PlatformGameInvite {
  inviteId: string;
  fromUserId: string;
  fromName: string;
  fromAvatar: string | null;
  toUserId: string;
  game: string;
  gameTitle: string;
  roomCode: string;
  createdAt: string;
}

export const PLATFORM_PRESENCE_CHANNEL = 'vv:platform:presence';

export function getOrCreateTabPresenceKey(userId: string | null): string {
  if (userId) return `u:${userId}`;
  try {
    const key = 'vv_tab_guest_presence_id';
    let existing = sessionStorage.getItem(key);
    if (!existing) {
      existing = `g:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return `g:${Math.random().toString(36).slice(2, 10)}`;
  }
}
