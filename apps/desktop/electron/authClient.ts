import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { shell } from 'electron';
import type { AuthSession, LinkVeroSettings } from '@linkvero/shared';

function toHttpBaseUrl(wsUrl: string): string {
  return wsUrl.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://').replace(/\/$/, '');
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function signupWithEmail(
  settings: LinkVeroSettings,
  email: string,
  password: string,
  displayName: string,
): Promise<AuthSession> {
  const base = toHttpBaseUrl(settings.network.signallingServerUrl);
  const res = await fetch(`${base}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, displayName }),
  });
  const data = (await res.json()) as AuthSession & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Sign up failed.');
  return data;
}

export async function loginWithEmail(
  settings: LinkVeroSettings,
  email: string,
  password: string,
): Promise<AuthSession> {
  const base = toHttpBaseUrl(settings.network.signallingServerUrl);
  const res = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json()) as AuthSession & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Sign in failed.');
  return data;
}

export async function loginWithOAuthProvider(
  settings: LinkVeroSettings,
  provider: 'google' | 'github',
): Promise<AuthSession> {
  const clientId =
    provider === 'google'
      ? settings.auth.googleClientId || process.env.LINKVERO_GOOGLE_CLIENT_ID || ''
      : settings.auth.githubClientId || process.env.LINKVERO_GITHUB_CLIENT_ID || '';

  if (!clientId) {
    throw new Error(
      `${provider === 'google' ? 'Google' : 'GitHub'} OAuth Client ID is not configured yet. Add it in Settings → Network/Auth or use Email & Password.`,
    );
  }

  const codeVerifier = base64Url(randomBytes(32));
  const codeChallenge = base64Url(createHash('sha256').update(codeVerifier).digest());

  const { code, redirectUri } = await new Promise<{ code: string; redirectUri: string }>(
    (resolve, reject) => {
      const server = http.createServer((req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        if (url.pathname !== '/auth/callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const authCode = url.searchParams.get('code');
        const err = url.searchParams.get('error');
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(
          '<html><body style="font-family:sans-serif;background:#090d16;color:#f8fafc;display:grid;place-items:center;height:100vh"><div><h2>LinkVero Sign-In Complete</h2><p>You can close this browser tab and return to LinkVero.</p></div></body></html>',
        );
        server.close();
        if (err || !authCode) {
          reject(new Error(err || 'OAuth authorization was cancelled.'));
        } else {
          const addr = server.address();
          const port = typeof addr === 'object' && addr ? addr.port : 0;
          resolve({ code: authCode, redirectUri: `http://127.0.0.1:${port}/auth/callback` });
        }
      });

      const startListening = (portToTry: number) => {
        server.listen(portToTry, '127.0.0.1', () => {
          const addr = server.address();
          const port = typeof addr === 'object' && addr ? addr.port : 0;
          const cbUri = `http://127.0.0.1:${port}/auth/callback`;
          const authUrl =
            provider === 'google'
              ? `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(cbUri)}&response_type=code&scope=openid%20email%20profile&code_challenge=${codeChallenge}&code_challenge_method=S256`
              : `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(cbUri)}&scope=read:user%20user:email&code_challenge=${codeChallenge}&code_challenge_method=S256`;
          void shell.openExternal(authUrl);
        });
      };

      server.on('error', () => startListening(0));
      startListening(43821);

      setTimeout(() => {
        server.close();
        reject(new Error('OAuth sign-in timed out.'));
      }, 120_000);
    },
  );

  const base = toHttpBaseUrl(settings.network.signallingServerUrl);
  const res = await fetch(`${base}/auth/oauth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, code, codeVerifier, redirectUri, clientId }),
  });
  const data = (await res.json()) as AuthSession & { error?: string };
  if (!res.ok) throw new Error(data.error || 'OAuth sign-in failed.');
  return data;
}
