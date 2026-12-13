import type { DeviceId } from './identity.js';
import type { DevicePresenceStatus } from './protocol.js';

export interface SavedDevice {
  id: string;
  deviceId: DeviceId;
  customName: string;
  notes?: string;
  fingerprint?: string;
  addedAt: string;
  lastConnectedAt?: string;
  status: DevicePresenceStatus;
}

export interface NetworkDiagnostics {
  signallingConnected: boolean;
  signallingConnecting?: boolean;
  signallingServerUrl: string;
  latencyMs: number | null;
  packetLossPercent: number | null;
  networkQuality: 'excellent' | 'good' | 'fair' | 'poor' | 'disconnected';
  transportType: 'direct-p2p' | 'turn-relay' | 'none';
  lastError: string | null;
  checkedAt: string;
}
