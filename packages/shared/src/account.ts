export type AuthProvider = 'email' | 'google' | 'github';

export interface UserAccount {
  userId: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  provider: AuthProvider;
  createdAt: string;
}

export interface AuthSession {
  token: string;
  user: UserAccount;
  expiresAt: string;
}
