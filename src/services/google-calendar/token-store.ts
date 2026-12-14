// src/services/google-calendar/token-store.ts
// Task 2 (Google Calendar Sync §28): persistência segura dos tokens Google
// via expo-secure-store. Nunca logar estes valores.

import * as SecureStore from 'expo-secure-store';

export interface GoogleTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
}

const TOKENS_KEY = 'google_calendar_tokens';

export async function saveTokens(tokens: GoogleTokens): Promise<void> {
  await SecureStore.setItemAsync(TOKENS_KEY, JSON.stringify(tokens));
}

export async function loadTokens(): Promise<GoogleTokens | null> {
  const raw = await SecureStore.getItemAsync(TOKENS_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GoogleTokens;
  } catch {
    return null;
  }
}

export async function clearTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKENS_KEY);
}

export function isExpired(tokens: GoogleTokens, now: number = Date.now()): boolean {
  return now >= tokens.expiresAt;
}
