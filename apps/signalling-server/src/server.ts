import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  AuthChallenge,
  DeviceId,
  DevicePresenceStatus,
  SavedDevice,
  SignallingMessage,
} from '@linkvero/shared';
import {
  createAuthChallenge,
  verifyAuthChallengeResponse,
} from '@linkvero/security';
import { AuthService } from './auth.js';

interface ClientConnection {
  ws: WebSocket;
  deviceId: DeviceId | null;
  deviceName: string | null;
  publicKeySpkiBase64: string | null;
  authenticated: boolean;
  pendingChallenge: AuthChallenge | null;
  busy: boolean;
}

export interface SignallingServerOptions {
  port?: number;
  host?: string;
  authStorePath?: string | null;
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  });
  res.end(JSON.stringify(body));
}

export class LinkVeroSignallingServer {
  private readonly httpServer: http.Server;
  private readonly wss: WebSocketServer;
  private readonly auth: AuthService;
  private readonly clientsBySocket = new Map<WebSocket, ClientConnection>();
  private readonly authenticatedSocketsByDevice = new Map<DeviceId, ClientConnection>();
  private readonly registeredKeysByDevice = new Map<DeviceId, string>();

  constructor(options: SignallingServerOptions = {}) {
    this.auth = new AuthService({ storePath: options.authStorePath });
    this.httpServer = http.createServer((req, res) => {
      void this.handleHttpRequest(req, res);
    });

    this.wss = new WebSocketServer({ server: this.httpServer });
    this.wss.on('connection', (ws) => this.handleConnection(ws));
  }

  private async handleHttpRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {});
      return;
    }

    if (req.url === '/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'linkvero-signalling',
        connectedDevices: this.authenticatedSocketsByDevice.size,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    try {
      if (req.url === '/auth/signup' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const session = this.auth.signupEmail(
          String(body.email ?? ''),
          String(body.password ?? ''),
          String(body.displayName ?? ''),
        );
        sendJson(res, 201, session);
        return;
      }

      if (req.url === '/auth/login' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const session = this.auth.loginEmail(
          String(body.email ?? ''),
          String(body.password ?? ''),
        );
        sendJson(res, 200, session);
        return;
      }

      if (req.url === '/auth/oauth/exchange' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const provider = body.provider === 'github' ? 'github' : 'google';
        const session = await this.auth.exchangeOAuthCode({
          provider,
          code: String(body.code ?? ''),
          codeVerifier: String(body.codeVerifier ?? ''),
          redirectUri: String(body.redirectUri ?? ''),
          clientId: body.clientId ? String(body.clientId) : undefined,
        });
        sendJson(res, 200, session);
        return;
      }

      if (req.url === '/auth/me' && req.method === 'GET') {
        const token = req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '';
        const user = this.auth.verifyToken(token);
        if (!user) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
        sendJson(res, 200, { user });
        return;
      }

      if (req.url === '/auth/devices') {
        const token = req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '';
        const user = this.auth.verifyToken(token);
        if (!user) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
        if (req.method === 'GET') {
          sendJson(res, 200, { devices: this.auth.getSyncedDevices(user.userId) });
          return;
        }
        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          const devices = Array.isArray(body.devices) ? (body.devices as SavedDevice[]) : [];
          sendJson(res, 200, { devices: this.auth.setSyncedDevices(user.userId, devices) });
          return;
        }
      }

      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : 'Authentication request failed',
      });
    }
  }

  public listen(port = 8443, host = '127.0.0.1'): Promise<{ port: number; host: string }> {
    return new Promise((resolve) => {
      this.httpServer.listen(port, host, () => {
        const addr = this.httpServer.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : port;
        resolve({ port: actualPort, host });
      });
    });
  }

  public close(): Promise<void> {
    return new Promise((resolve, reject) => {
      for (const ws of this.clientsBySocket.keys()) {
        ws.close();
      }
      this.wss.close(() => {
        this.httpServer.close((err) => (err ? reject(err) : resolve()));
      });
    });
  }

  private handleConnection(ws: WebSocket): void {
    const state: ClientConnection = {
      ws,
      deviceId: null,
      deviceName: null,
      publicKeySpkiBase64: null,
      authenticated: false,
      pendingChallenge: null,
      busy: false,
    };
    this.clientsBySocket.set(ws, state);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as SignallingMessage;
        this.handleMessage(state, msg);
      } catch {
        this.send(ws, {
          type: 'error',
          code: 'INVALID_JSON',
          message: 'Malformed signalling payload.',
        });
      }
    });

    ws.on('close', () => {
      this.clientsBySocket.delete(ws);
      if (state.deviceId && this.authenticatedSocketsByDevice.get(state.deviceId) === state) {
        this.authenticatedSocketsByDevice.delete(state.deviceId);
      }
    });
  }

  private handleMessage(client: ClientConnection, msg: SignallingMessage): void {
    if (msg.type === 'register') {
      const existingKey = this.registeredKeysByDevice.get(msg.deviceId);
      if (existingKey && existingKey !== msg.publicKeySpkiBase64) {
        this.send(client.ws, {
          type: 'auth_failed',
          reason: 'Device ID is already bound to a different public key.',
        });
        return;
      }

      const challenge = createAuthChallenge(60_000);
      client.deviceId = msg.deviceId;
      client.deviceName = msg.deviceName;
      client.publicKeySpkiBase64 = msg.publicKeySpkiBase64;
      client.pendingChallenge = challenge;
      client.authenticated = false;

      this.send(client.ws, { type: 'auth_challenge', challenge });
      return;
    }

    if (msg.type === 'auth_response') {
      if (!client.pendingChallenge || !client.deviceId || !client.publicKeySpkiBase64) {
        this.send(client.ws, {
          type: 'auth_failed',
          reason: 'No active authentication challenge.',
        });
        return;
      }

      const verification = verifyAuthChallengeResponse(
        client.pendingChallenge,
        msg.response,
        client.publicKeySpkiBase64,
      );
      client.pendingChallenge = null;

      if (!verification.valid) {
        this.send(client.ws, {
          type: 'auth_failed',
          reason: verification.reason ?? 'Authentication failed.',
        });
        return;
      }

      client.authenticated = true;
      this.registeredKeysByDevice.set(client.deviceId, client.publicKeySpkiBase64);
      this.authenticatedSocketsByDevice.set(client.deviceId, client);

      this.send(client.ws, {
        type: 'auth_verified',
        deviceId: client.deviceId,
        serverTime: new Date().toISOString(),
      });
      return;
    }

    if (!client.authenticated || !client.deviceId) {
      this.send(client.ws, {
        type: 'error',
        code: 'UNAUTHENTICATED',
        message: 'Device must complete challenge-response authentication first.',
      });
      return;
    }

    switch (msg.type) {
      case 'presence_query': {
        const statuses: Record<DeviceId, DevicePresenceStatus> = {};
        for (const id of msg.deviceIds) {
          const peer = this.authenticatedSocketsByDevice.get(id);
          if (!peer) {
            statuses[id] = 'offline';
          } else {
            statuses[id] = peer.busy ? 'busy' : 'online';
          }
        }
        this.send(client.ws, { type: 'presence_result', statuses });
        break;
      }

      case 'connect_request':
      case 'connect_response':
      case 'webrtc_signal':
      case 'session_terminate': {
        const target = this.authenticatedSocketsByDevice.get(msg.targetDeviceId);
        if (!target) {
          this.send(client.ws, {
            type: 'error',
            code: 'TARGET_OFFLINE',
            message: `Device ${msg.targetDeviceId} is currently offline or unreachable.`,
          });
          return;
        }
        this.send(target.ws, msg);
        break;
      }

      default:
        this.send(client.ws, {
          type: 'error',
          code: 'UNSUPPORTED_MESSAGE',
          message: 'Unsupported signalling message type.',
        });
    }
  }

  private send(ws: WebSocket, msg: SignallingMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('server.js') || process.argv[1].endsWith('server.ts'));

if (isDirectRun) {
  const port = Number(process.env.PORT ?? process.env.LINKVERO_SIGNALLING_PORT ?? 8443);
  const host = process.env.LINKVERO_SIGNALLING_HOST ?? '0.0.0.0';
  const server = new LinkVeroSignallingServer();
  server.listen(port, host).then(({ port: boundPort, host: boundHost }) => {
    console.log(`[LinkVero Signalling] Listening on ws://${boundHost}:${boundPort}`);
  });
}
