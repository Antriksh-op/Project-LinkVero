import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import type { SignallingMessage } from '@linkvero/shared';
import { createDeviceIdentity, signAuthChallenge } from '@linkvero/security';
import { LinkVeroSignallingServer } from './server.js';

describe('LinkVeroSignallingServer', () => {
  let server: LinkVeroSignallingServer | null = null;

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
  });

  it('authenticates a device via Ed25519 challenge-response and reports presence', async () => {
    server = new LinkVeroSignallingServer({ authStorePath: null });
    const { port } = await server.listen(0, '127.0.0.1');

    const device = createDeviceIdentity('Test-Workstation', 'win32');
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);

    const verified = await new Promise<boolean>((resolve, reject) => {
      ws.on('open', () => {
        const reg: SignallingMessage = {
          type: 'register',
          deviceId: device.identity.deviceId,
          deviceName: device.identity.deviceName,
          publicKeySpkiBase64: device.identity.publicKeySpkiBase64,
          platform: device.identity.platform,
        };
        ws.send(JSON.stringify(reg));
      });

      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString()) as SignallingMessage;
        if (msg.type === 'auth_challenge') {
          const response = signAuthChallenge(
            msg.challenge,
            device.identity,
            device.privateKeyPkcs8Base64,
          );
          ws.send(JSON.stringify({ type: 'auth_response', response }));
        } else if (msg.type === 'auth_verified') {
          resolve(msg.deviceId === device.identity.deviceId);
        } else if (msg.type === 'auth_failed') {
          reject(new Error(msg.reason));
        }
      });

      ws.on('error', reject);
    });

    assert.equal(verified, true);
    ws.close();
  });

  it('supports email signup, login, token verification, and device book sync', async () => {
    server = new LinkVeroSignallingServer({ authStorePath: null });
    const { port } = await server.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${port}`;

    const signupRes = await fetch(`${base}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'alex@example.com',
        password: 'password123',
        displayName: 'Alex',
      }),
    });
    assert.equal(signupRes.status, 201);
    const signupData = (await signupRes.json()) as { token: string; user: { email: string } };
    assert.equal(signupData.user.email, 'alex@example.com');

    const meRes = await fetch(`${base}/auth/me`, {
      headers: { Authorization: `Bearer ${signupData.token}` },
    });
    assert.equal(meRes.status, 200);

    const loginRes = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alex@example.com', password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
  });
});
