import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import type {
  AccessMode,
  Capability,
  ConnectionRequest,
  DeviceId,
  DeviceIdentity,
  DevicePresenceStatus,
  NetworkDiagnostics,
  SignallingMessage,
} from '@linkvero/shared';
import { signAuthChallenge } from '@linkvero/security';

export interface SignallingEvents {
  onDiagnostics: (diag: NetworkDiagnostics) => void;
  onIncomingRequest: (req: ConnectionRequest) => void;
  onPresenceUpdate: (statuses: Record<DeviceId, DevicePresenceStatus>) => void;
  onConnectResponse: (msg: Extract<SignallingMessage, { type: 'connect_response' }>) => void;
  onWebRtcSignal: (msg: Extract<SignallingMessage, { type: 'webrtc_signal' }>) => void;
  onSessionTerminated: (sessionId: string, reason: string) => void;
  onError: (code: string, message: string) => void;
}

export class SignallingClient {
  private ws: WebSocket | null = null;
  private serverUrl = 'wss://linkvero-signalling.onrender.com';
  private authenticated = false;
  private connecting = false;
  private lastError: string | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private intentionalDisconnect = false;

  constructor(
    private readonly getIdentity: () => {
      identity: DeviceIdentity;
      privateKeyPkcs8Base64: string;
    },
    private readonly events: SignallingEvents,
  ) {}

  public connect(serverUrl: string): void {
    this.serverUrl = serverUrl;
    this.disconnect();
    this.intentionalDisconnect = false;
    this.connecting = true;
    this.emitDiagnostics();

    try {
      const ws = new WebSocket(serverUrl);
      this.ws = ws;

      ws.on('open', () => {
        const { identity } = this.getIdentity();
        this.lastError = null;
        this.send({
          type: 'register',
          deviceId: identity.deviceId,
          deviceName: identity.deviceName,
          publicKeySpkiBase64: identity.publicKeySpkiBase64,
          platform: identity.platform,
        });
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as SignallingMessage;
          this.handleMessage(msg);
        } catch {
          this.events.onError('PARSE_ERROR', 'Invalid message from signalling server.');
        }
      });

      ws.on('close', () => {
        this.authenticated = false;
        this.connecting = false;
        this.emitDiagnostics();
        this.scheduleReconnect();
      });

      ws.on('error', (err) => {
        this.authenticated = false;
        this.connecting = false;
        this.lastError = err.message || 'Signalling connection failed';
        this.emitDiagnostics();
        this.scheduleReconnect();
      });
    } catch (err) {
      this.authenticated = false;
      this.connecting = false;
      this.lastError = err instanceof Error ? err.message : 'Unable to connect to signalling server';
      this.emitDiagnostics();
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionalDisconnect || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionalDisconnect && !this.authenticated) {
        this.connect(this.serverUrl);
      }
    }, 5000);
  }

  public disconnect(): void {
    this.intentionalDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const oldWs = this.ws;
      this.ws = null;
      oldWs.removeAllListeners();
      oldWs.on('error', () => {});
      try {
        if (oldWs.readyState === WebSocket.OPEN) {
          oldWs.close();
        } else if (oldWs.readyState === WebSocket.CONNECTING) {
          oldWs.terminate();
        }
      } catch {
        // Ignore close/terminate errors during teardown
      }
    }
    this.authenticated = false;
    this.connecting = false;
  }

  public getDiagnostics(): NetworkDiagnostics {
    return {
      signallingConnected: this.authenticated,
      signallingConnecting: this.connecting,
      signallingServerUrl: this.serverUrl,
      latencyMs: this.authenticated ? 1 : null,
      packetLossPercent: null,
      networkQuality: this.authenticated ? 'excellent' : 'disconnected',
      transportType: 'none',
      lastError: this.lastError,
      checkedAt: new Date().toISOString(),
    };
  }

  public queryPresence(deviceIds: DeviceId[]): void {
    if (!this.authenticated || deviceIds.length === 0) return;
    this.send({ type: 'presence_query', deviceIds });
  }

  public sendConnectRequest(
    targetDeviceId: DeviceId,
    requestedMode: AccessMode,
    requestedCapabilities: Capability[],
  ): string {
    const { identity } = this.getIdentity();
    const requestId = randomUUID();
    this.send({
      type: 'connect_request',
      requestId,
      targetDeviceId,
      fromDeviceId: identity.deviceId,
      fromDeviceName: identity.deviceName,
      fromFingerprint: identity.fingerprint,
      requestedMode,
      requestedCapabilities,
    });
    return requestId;
  }

  public sendConnectResponse(
    requestId: string,
    targetDeviceId: DeviceId,
    accepted: boolean,
    grantedMode?: AccessMode,
    grantedCapabilities?: Capability[],
    reason?: string,
  ): void {
    const { identity } = this.getIdentity();
    this.send({
      type: 'connect_response',
      requestId,
      targetDeviceId,
      fromDeviceId: identity.deviceId,
      accepted,
      grantedMode,
      grantedCapabilities,
      reason,
    });
  }

  public sendSessionTerminate(sessionId: string, targetDeviceId: DeviceId, reason: string): void {
    const { identity } = this.getIdentity();
    this.send({
      type: 'session_terminate',
      sessionId,
      targetDeviceId,
      fromDeviceId: identity.deviceId,
      reason,
    });
  }

  public sendWebRtcSignal(
    sessionId: string,
    targetDeviceId: DeviceId,
    payload: { kind: 'offer' | 'answer' | 'ice-candidate'; data: unknown },
  ): void {
    const { identity } = this.getIdentity();
    this.send({
      type: 'webrtc_signal',
      sessionId,
      targetDeviceId,
      fromDeviceId: identity.deviceId,
      payload,
    });
  }

  private handleMessage(msg: SignallingMessage): void {
    switch (msg.type) {
      case 'auth_challenge': {
        const { identity, privateKeyPkcs8Base64 } = this.getIdentity();
        const response = signAuthChallenge(msg.challenge, identity, privateKeyPkcs8Base64);
        this.send({ type: 'auth_response', response });
        break;
      }
      case 'auth_verified': {
        this.authenticated = true;
        this.connecting = false;
        this.lastError = null;
        this.emitDiagnostics();
        break;
      }
      case 'auth_failed': {
        this.authenticated = false;
        this.connecting = false;
        this.lastError = msg.reason;
        this.emitDiagnostics();
        this.events.onError('AUTH_FAILED', msg.reason);
        break;
      }
      case 'presence_result': {
        this.events.onPresenceUpdate(msg.statuses);
        break;
      }
      case 'connect_request': {
        this.events.onIncomingRequest({
          requestId: msg.requestId,
          fromDeviceId: msg.fromDeviceId,
          fromDeviceName: msg.fromDeviceName,
          fromFingerprint: msg.fromFingerprint,
          requestedMode: msg.requestedMode,
          requestedCapabilities: msg.requestedCapabilities,
          receivedAt: new Date().toISOString(),
        });
        break;
      }
      case 'connect_response': {
        this.events.onConnectResponse(msg);
        break;
      }
      case 'webrtc_signal': {
        this.events.onWebRtcSignal(msg);
        break;
      }
      case 'session_terminate': {
        this.events.onSessionTerminated(msg.sessionId, msg.reason);
        break;
      }
      case 'error': {
        this.lastError = msg.message;
        this.emitDiagnostics();
        this.events.onError(msg.code, msg.message);
        break;
      }
    }
  }

  private emitDiagnostics(): void {
    this.events.onDiagnostics(this.getDiagnostics());
  }

  private send(msg: SignallingMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }
}
