import fs from 'node:fs';
import path from 'node:path';
import {
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import type { AuthProvider, AuthSession, SavedDevice, UserAccount } from '@linkvero/shared';

interface StoredUser extends UserAccount {
  passwordHash?: string;
  passwordSalt?: string;
  syncedDevices: SavedDevice[];
}

interface PersistedAccountStore {
  secretHex: string;
  users: StoredUser[];
}

export class AuthService {
  private readonly usersByEmail = new Map<string, StoredUser>();
  private readonly usersById = new Map<string, StoredUser>();
  private readonly secret: Buffer;
  private readonly storePath: string | null;

  constructor(options: { storePath?: string | null } = {}) {
    this.storePath = options.storePath === undefined
      ? path.join(process.cwd(), 'linkvero-accounts.json')
      : options.storePath;

    if (this.storePath && fs.existsSync(this.storePath)) {
      const data = JSON.parse(fs.readFileSync(this.storePath, 'utf8')) as PersistedAccountStore;
      this.secret = Buffer.from(data.secretHex, 'hex');
      for (const u of data.users) {
        this.usersByEmail.set(u.email.toLowerCase(), u);
        this.usersById.set(u.userId, u);
      }
    } else {
      const envSecret = process.env.LINKVERO_AUTH_SECRET;
      this.secret = envSecret ? Buffer.from(envSecret, 'utf8') : randomBytes(32);
      this.persist();
    }
  }

  public signupEmail(email: string, password: string, displayName: string): AuthSession {
    const normEmail = email.trim().toLowerCase();
    if (!normEmail || !normEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    if (this.usersByEmail.has(normEmail)) {
      throw new Error('An account with this email already exists.');
    }

    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    const user: StoredUser = {
      userId: randomUUID(),
      email: normEmail,
      displayName: displayName.trim() || normEmail.split('@')[0] || 'LinkVero User',
      provider: 'email',
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
      syncedDevices: [],
    };
    this.usersByEmail.set(normEmail, user);
    this.usersById.set(user.userId, user);
    this.persist();
    return this.issueSession(user);
  }

  public loginEmail(email: string, password: string): AuthSession {
    const normEmail = email.trim().toLowerCase();
    const user = this.usersByEmail.get(normEmail);
    if (!user || !user.passwordHash || !user.passwordSalt) {
      throw new Error('Invalid email or password.');
    }
    const candidate = scryptSync(password, user.passwordSalt, 64);
    const expected = Buffer.from(user.passwordHash, 'hex');
    if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) {
      throw new Error('Invalid email or password.');
    }
    return this.issueSession(user);
  }

  public async exchangeOAuthCode(input: {
    provider: 'google' | 'github';
    code: string;
    codeVerifier: string;
    redirectUri: string;
    clientId?: string;
  }): Promise<AuthSession> {
    if (input.provider === 'google') {
      const clientId = input.clientId || process.env.LINKVERO_GOOGLE_CLIENT_ID || '';
      const clientSecret = process.env.LINKVERO_GOOGLE_CLIENT_SECRET || '';
      if (!clientId) {
        throw new Error('Google OAuth Client ID is not configured.');
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: input.code,
          redirect_uri: input.redirectUri,
          client_id: clientId,
          code_verifier: input.codeVerifier,
          ...(clientSecret ? { client_secret: clientSecret } : {}),
        }),
      });
      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(
          tokenJson.error_description || tokenJson.error || 'Google token exchange failed.',
        );
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const profile = (await profileRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };
      if (!profile.email) {
        throw new Error('Google account did not return an email address.');
      }
      return this.upsertOAuthUser('google', profile.email, profile.name || profile.email, profile.picture);
    }

    const clientId = input.clientId || process.env.LINKVERO_GITHUB_CLIENT_ID || '';
    const clientSecret = process.env.LINKVERO_GITHUB_CLIENT_SECRET || '';
    if (!clientId) {
      throw new Error('GitHub OAuth Client ID is not configured.');
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        ...(clientSecret ? { client_secret: clientSecret } : {}),
        code: input.code,
        redirect_uri: input.redirectUri,
        code_verifier: input.codeVerifier,
      }),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(
        tokenJson.error_description || tokenJson.error || 'GitHub token exchange failed.',
      );
    }

    const profileRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'User-Agent': 'LinkVero-Auth',
      },
    });
    const profile = (await profileRes.json()) as {
      login?: string;
      name?: string;
      email?: string;
      avatar_url?: string;
    };
    const email = profile.email || `${profile.login || 'github-user'}@users.noreply.github.com`;
    return this.upsertOAuthUser(
      'github',
      email,
      profile.name || profile.login || 'GitHub User',
      profile.avatar_url,
    );
  }

  public verifyToken(token: string): UserAccount | null {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [userId, expiresMsStr, sigHex] = parts;
    if (!userId || !expiresMsStr || !sigHex) return null;
    if (Date.now() > Number(expiresMsStr)) return null;

    const expectedSig = createHmac('sha256', this.secret)
      .update(`${userId}.${expiresMsStr}`)
      .digest('hex');
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

    const user = this.usersById.get(userId);
    return user ? this.toPublicUser(user) : null;
  }

  public getSyncedDevices(userId: string): SavedDevice[] {
    return this.usersById.get(userId)?.syncedDevices ?? [];
  }

  public setSyncedDevices(userId: string, devices: SavedDevice[]): SavedDevice[] {
    const user = this.usersById.get(userId);
    if (!user) return [];
    user.syncedDevices = devices;
    this.persist();
    return devices;
  }

  private upsertOAuthUser(
    provider: AuthProvider,
    email: string,
    displayName: string,
    avatarUrl?: string,
  ): AuthSession {
    const normEmail = email.trim().toLowerCase();
    let user = this.usersByEmail.get(normEmail);
    if (!user) {
      user = {
        userId: randomUUID(),
        email: normEmail,
        displayName,
        avatarUrl,
        provider,
        createdAt: new Date().toISOString(),
        syncedDevices: [],
      };
      this.usersByEmail.set(normEmail, user);
      this.usersById.set(user.userId, user);
    } else {
      user.displayName = displayName || user.displayName;
      if (avatarUrl) user.avatarUrl = avatarUrl;
    }
    this.persist();
    return this.issueSession(user);
  }

  private issueSession(user: StoredUser): AuthSession {
    const expiresMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
    const sigHex = createHmac('sha256', this.secret)
      .update(`${user.userId}.${expiresMs}`)
      .digest('hex');
    return {
      token: `${user.userId}.${expiresMs}.${sigHex}`,
      user: this.toPublicUser(user),
      expiresAt: new Date(expiresMs).toISOString(),
    };
  }

  private toPublicUser(user: StoredUser): UserAccount {
    return {
      userId: user.userId,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      provider: user.provider,
      createdAt: user.createdAt,
    };
  }

  private persist(): void {
    if (!this.storePath) return;
    const payload: PersistedAccountStore = {
      secretHex: this.secret.toString('hex'),
      users: Array.from(this.usersById.values()),
    };
    fs.writeFileSync(this.storePath, JSON.stringify(payload, null, 2), 'utf8');
  }
}
