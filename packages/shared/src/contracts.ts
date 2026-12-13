import type { DeviceId } from './identity.js';
import type { AccessMode, Capability, SessionPermissions } from './permissions.js';
import type {
  DisplayInfo,
  DisplaySettings,
  RemoteSession,
  ScreenSourceInfo,
  SharingMode,
} from './session.js';

/**
 * Architectural module contracts for LinkVero.
 * Each module has a single responsibility and communicates through explicit interfaces.
 */

export interface IConnectionManager {
  connect(targetDeviceId: DeviceId, requestedMode: AccessMode, capabilities: Capability[]): Promise<void>;
  acceptRequest(requestId: string, permissions: SessionPermissions): Promise<RemoteSession>;
  rejectRequest(requestId: string, reason?: string): Promise<void>;
  terminateSession(sessionId: string, reason?: string): Promise<void>;
}

export interface IScreenCaptureService {
  listDisplays(): Promise<DisplayInfo[]>;
  listShareableSources(mode: SharingMode): Promise<ScreenSourceInfo[]>;
  selectSource(sessionId: string, mode: SharingMode, sourceId: string): Promise<void>;
  stopSharing(sessionId: string): Promise<void>;
  applyDisplaySettings(sessionId: string, settings: DisplaySettings): Promise<void>;
}

export interface IRemoteInputService {
  sendMouseMove(sessionId: string, normalizedX: number, normalizedY: number): Promise<void>;
  sendMouseClick(sessionId: string, button: 'left' | 'right' | 'middle', action: 'down' | 'up'): Promise<void>;
  sendScroll(sessionId: string, deltaX: number, deltaY: number): Promise<void>;
  sendKeyEvent(sessionId: string, key: string, action: 'down' | 'up', modifiers: string[]): Promise<void>;
}

export interface FileTransferItem {
  transferId: string;
  sessionId: string;
  fileName: string;
  sizeBytes: number;
  bytesTransferred: number;
  direction: 'send' | 'receive';
  status: 'queued' | 'in_progress' | 'completed' | 'cancelled' | 'failed';
  downloadUrl?: string;
  error?: string;
}

export interface IFileTransferService {
  sendFile(sessionId: string, localFilePath: string): Promise<FileTransferItem>;
  cancelTransfer(transferId: string): Promise<void>;
}

export interface IClipboardSyncService {
  setEnabled(sessionId: string, enabled: boolean): Promise<void>;
  pushText(sessionId: string, text: string): Promise<void>;
}

export interface IVoiceService {
  joinVoiceSession(sessionId: string): Promise<void>;
  leaveVoiceSession(sessionId: string): Promise<void>;
  setMuted(sessionId: string, muted: boolean): Promise<void>;
}

export interface ChatMessage {
  messageId: string;
  sessionId: string;
  senderDeviceId: DeviceId;
  senderName: string;
  text: string;
  sentAt: string;
}

export interface ISessionChatService {
  sendMessage(sessionId: string, text: string): Promise<ChatMessage>;
}
