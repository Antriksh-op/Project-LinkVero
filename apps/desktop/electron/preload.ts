import { contextBridge, ipcRenderer } from 'electron';
import type {
  AccessMode,
  AuthSession,
  Capability,
  ConnectionRequest,
  DeviceId,
  DeviceIdentity,
  DevicePresenceStatus,
  DisplayInfo,
  LinkVeroSettings,
  NetworkDiagnostics,
  RemoteSession,
  SavedDevice,
  ScreenSourceInfo,
  SharingMode,
} from '@linkvero/shared';

export interface LinkVeroBridge {
  getIdentity: () => Promise<DeviceIdentity>;
  regenerateIdentity: () => Promise<DeviceIdentity>;
  getSettings: () => Promise<LinkVeroSettings>;
  updateSettings: (settings: LinkVeroSettings) => Promise<LinkVeroSettings>;
  listDevices: () => Promise<SavedDevice[]>;
  addDevice: (input: { deviceId: string; customName: string; notes?: string }) => Promise<SavedDevice[]>;
  removeDevice: (id: string) => Promise<SavedDevice[]>;
  refreshDevicePresence: () => Promise<void>;
  listDisplays: () => Promise<DisplayInfo[]>;
  listShareableSources: (mode: SharingMode) => Promise<ScreenSourceInfo[]>;
  listSessions: () => Promise<RemoteSession[]>;
  terminateSession: (sessionId: string, reason?: string) => Promise<RemoteSession[]>;
  getDiagnostics: () => Promise<NetworkDiagnostics>;
  reconnectSignalling: () => Promise<NetworkDiagnostics>;
  sendConnectRequest: (
    targetDeviceId: DeviceId,
    requestedMode: AccessMode,
    requestedCapabilities: Capability[],
  ) => Promise<{ requestId: string }>;
  sendWebRtcSignal: (
    sessionId: string,
    targetDeviceId: DeviceId,
    payload: { kind: 'offer' | 'answer' | 'ice-candidate'; data: unknown },
  ) => Promise<void>;
  injectRemoteInput: (
    sessionId: string,
    event:
      | { kind: 'mouse_move'; x: number; y: number }
      | { kind: 'mouse_click'; button: 'left' | 'right' | 'middle'; action: 'down' | 'up' }
      | { kind: 'mouse_scroll'; deltaX: number; deltaY: number }
      | { kind: 'key'; key: string; action: 'down' | 'up' },
  ) => Promise<{ allowed: boolean; reason?: string }>;
  readClipboardText: (sessionId: string) => Promise<{ allowed: boolean; text?: string }>;
  writeClipboardText: (sessionId: string, text: string) => Promise<{ allowed: boolean }>;
  getAuthSession: () => Promise<AuthSession | null>;
  signupEmail: (email: string, password: string, displayName: string) => Promise<AuthSession>;
  loginEmail: (email: string, password: string) => Promise<AuthSession>;
  loginOAuth: (provider: 'google' | 'github') => Promise<AuthSession>;
  logoutAccount: () => Promise<null>;
  respondToRequest: (
    requestId: string,
    accepted: boolean,
    grantedMode?: AccessMode,
    grantedCapabilities?: Capability[],
    reason?: string,
  ) => Promise<RemoteSession | null>;
  onDiagnostics: (cb: (diag: NetworkDiagnostics) => void) => () => void;
  onIncomingRequest: (cb: (req: ConnectionRequest) => void) => () => void;
  onPresenceUpdate: (cb: (statuses: Record<DeviceId, DevicePresenceStatus>) => void) => () => void;
  onSessionsChanged: (cb: (sessions: RemoteSession[]) => void) => () => void;
  onWebRtcSignal: (
    cb: (msg: {
      sessionId: string;
      targetDeviceId: DeviceId;
      fromDeviceId: DeviceId;
      payload: { kind: 'offer' | 'answer' | 'ice-candidate'; data: unknown };
    }) => void,
  ) => () => void;
  onSignallingError: (cb: (err: { code: string; message: string }) => void) => () => void;
}

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api: LinkVeroBridge = {
  getIdentity: () => ipcRenderer.invoke('identity:get'),
  regenerateIdentity: () => ipcRenderer.invoke('identity:regenerate'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (settings) => ipcRenderer.invoke('settings:update', settings),
  listDevices: () => ipcRenderer.invoke('devices:list'),
  addDevice: (input) => ipcRenderer.invoke('devices:add', input),
  removeDevice: (id) => ipcRenderer.invoke('devices:remove', id),
  refreshDevicePresence: () => ipcRenderer.invoke('devices:refreshPresence'),
  listDisplays: () => ipcRenderer.invoke('displays:list'),
  listShareableSources: (mode) => ipcRenderer.invoke('sources:list', mode),
  listSessions: () => ipcRenderer.invoke('sessions:list'),
  terminateSession: (sessionId, reason) => ipcRenderer.invoke('sessions:terminate', sessionId, reason),
  getDiagnostics: () => ipcRenderer.invoke('signalling:diagnostics'),
  reconnectSignalling: () => ipcRenderer.invoke('signalling:reconnect'),
  sendConnectRequest: (targetDeviceId, requestedMode, requestedCapabilities) =>
    ipcRenderer.invoke('signalling:connectRequest', targetDeviceId, requestedMode, requestedCapabilities),
  sendWebRtcSignal: (sessionId, targetDeviceId, payload) =>
    ipcRenderer.invoke('signalling:webrtcSignal', sessionId, targetDeviceId, payload),
  injectRemoteInput: (sessionId, event) =>
    ipcRenderer.invoke('input:inject', sessionId, event),
  readClipboardText: (sessionId) => ipcRenderer.invoke('clipboard:readText', sessionId),
  writeClipboardText: (sessionId, text) =>
    ipcRenderer.invoke('clipboard:writeText', sessionId, text),
  getAuthSession: () => ipcRenderer.invoke('auth:getSession'),
  signupEmail: (email, password, displayName) =>
    ipcRenderer.invoke('auth:signup', email, password, displayName),
  loginEmail: (email, password) => ipcRenderer.invoke('auth:login', email, password),
  loginOAuth: (provider) => ipcRenderer.invoke('auth:oauthLogin', provider),
  logoutAccount: () => ipcRenderer.invoke('auth:logout'),
  respondToRequest: (requestId, accepted, grantedMode, grantedCapabilities, reason) =>
    ipcRenderer.invoke(
      'signalling:respondRequest',
      requestId,
      accepted,
      grantedMode,
      grantedCapabilities,
      reason,
    ),
  onDiagnostics: (cb) => subscribe('event:diagnostics', cb),
  onIncomingRequest: (cb) => subscribe('event:incomingRequest', cb),
  onPresenceUpdate: (cb) => subscribe('event:presenceUpdate', cb),
  onSessionsChanged: (cb) => subscribe('event:sessionsChanged', cb),
  onWebRtcSignal: (cb) => subscribe('event:webrtcSignal', cb),
  onSignallingError: (cb) => subscribe('event:signallingError', cb),
};

contextBridge.exposeInMainWorld('linkvero', api);
