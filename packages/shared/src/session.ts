import type { DeviceId } from './identity.js';
import type { AccessMode, Capability, SessionPermissions } from './permissions.js';

export enum SharingMode {
  ENTIRE_DESKTOP = 'ENTIRE_DESKTOP',
  APPLICATION = 'APPLICATION',
  WINDOW = 'WINDOW',
}

export enum SessionStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  CONNECTING = 'CONNECTING',
  ACTIVE = 'ACTIVE',
  RECONNECTING = 'RECONNECTING',
  PAUSED_PRIVACY = 'PAUSED_PRIVACY',
  ENDED = 'ENDED',
  REJECTED = 'REJECTED',
  ERROR = 'ERROR',
}

export interface ScreenSourceInfo {
  id: string;
  name: string;
  kind: 'screen' | 'window';
  displayId?: string;
  appIconDataUrl?: string;
  thumbnailDataUrl?: string;
}

export interface DisplayInfo {
  id: string;
  label: string;
  width: number;
  height: number;
  scaleFactor: number;
  isPrimary: boolean;
}

export interface DisplaySettings {
  resolution: 'native' | '1080p' | '720p' | '480p';
  frameRate: 15 | 30 | 60;
  quality: 'lossless' | 'high' | 'balanced' | 'low-bandwidth';
  selectedMonitorId: string | null;
}

export interface ConnectionRequest {
  requestId: string;
  fromDeviceId: DeviceId;
  fromDeviceName: string;
  fromFingerprint: string;
  requestedMode: AccessMode;
  requestedCapabilities: Capability[];
  receivedAt: string;
}

export interface RemoteSession {
  sessionId: string;
  peerDeviceId: DeviceId;
  peerDeviceName: string;
  peerFingerprint: string;
  direction: 'incoming' | 'outgoing';
  status: SessionStatus;
  permissions: SessionPermissions;
  sharingMode: SharingMode;
  selectedSourceId: string | null;
  startedAt: string;
  endedAt?: string;
  isEncrypted: boolean;
  errorMessage?: string;
}
