// src/services/google-calendar/auth.ts
// Task 3 (Google Calendar Sync §28): wrapper do Google Sign-In nativo +
// renovação automática do access token. Não é testável no node (módulo nativo).

import Constants from 'expo-constants';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

import { refreshAccessToken } from './backend-client';
import {
  clearTokens,
  isExpired,
  loadTokens,
  saveTokens,
  type GoogleTokens,
} from './token-store';

const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
];

export class AuthReconnectRequired extends Error {
  constructor() {
    super('É necessário reconectar a conta Google.');
    this.name = 'AuthReconnectRequired';
  }
}

interface AppExtra {
  backendUrl?: string;
  googleWebClientId?: string;
}

function getExtra(): AppExtra {
  return (Constants.expoConfig?.extra ?? {}) as AppExtra;
}

export function getBackendUrl(): string {
  return getExtra().backendUrl || 'http://localhost:8787';
}

export function configureGoogleSignIn(): void {
  GoogleSignin.configure({
    webClientId: getExtra().googleWebClientId,
    scopes: CALENDAR_SCOPES,
    offlineAccess: true,
  });
}

export async function signInWithGoogle(): Promise<string> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();

  if (response.type !== 'success') {
    throw new Error('Sign-in com o Google cancelado.');
  }

  const serverAuthCode = response.data.serverAuthCode;
  if (!serverAuthCode) {
    throw new Error('serverAuthCode ausente — confirmar webClientId + offlineAccess.');
  }
  return serverAuthCode;
}

export async function ensureValidAccessToken(): Promise<string> {
  const tokens = await loadTokens();
  if (!tokens) {
    throw new AuthReconnectRequired();
  }
  if (!isExpired(tokens)) {
    return tokens.accessToken;
  }

  try {
    const refreshed = await refreshAccessToken(tokens.refreshToken, {
      backendUrl: getBackendUrl(),
    });
    const next: GoogleTokens = {
      ...tokens,
      accessToken: refreshed.accessToken,
      expiresAt: refreshed.expiresAt,
    };
    await saveTokens(next);
    return next.accessToken;
  } catch {
    await clearTokens();
    throw new AuthReconnectRequired();
  }
}
