import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { app, BrowserWindow, clipboard, desktopCapturer, ipcMain, Menu, screen, session } from 'electron';
import {
  AccessMode,
  Capability,
  SessionStatus,
  SharingMode,
  type ConnectionRequest,
  type DisplayInfo,
  type LinkVeroSettings,
  type RemoteSession,
  type ScreenSourceInfo,
} from '@linkvero/shared';
import { AccessControlEngine, createSessionPermissions } from '@linkvero/security';
import { LocalStore, type StoredIdentityRecord } from './storage';
import { SignallingClient } from './signallingClient';
import { WindowsRemoteInputInjector, type RemoteInputEvent } from './remoteInput';
import { loginWithEmail, loginWithOAuthProvider, signupWithEmail } from './authClient';

let mainWindow: BrowserWindow | null = null;
let store: LocalStore;
let identityRecord: StoredIdentityRecord;
let signalling: SignallingClient;
const inputInjector = new WindowsRemoteInputInjector();
const pendingIncomingRequests = new Map<string, ConnectionRequest>();

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow(): void {
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: 'LinkVero',
    icon: path.join(__dirname, '../public/linkvero-logo.jpg'),
    backgroundColor: '#090d16',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: '#94a3b8',
      height: 38,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('identity:get', () => identityRecord.identity);

  ipcMain.handle('identity:regenerate', () => {
    identityRecord = store.regenerateIdentity();
    const settings = store.getSettings();
    signalling.connect(settings.network.signallingServerUrl);
    return identityRecord.identity;
  });

  ipcMain.handle('settings:get', () => store.getSettings());

  ipcMain.handle('settings:update', (_e, nextSettings: LinkVeroSettings) => {
    const prev = store.getSettings();
    const saved = store.saveSettings(nextSettings);
    if (prev.network.signallingServerUrl !== saved.network.signallingServerUrl) {
      signalling.connect(saved.network.signallingServerUrl);
    }
    return saved;
  });

  ipcMain.handle('devices:list', () => store.getSavedDevices());

  ipcMain.handle(
    'devices:add',
    (_e, input: { deviceId: string; customName: string; notes?: string }) => {
      const devices = store.getSavedDevices();
      const newDevice = {
        id: randomUUID(),
        deviceId: input.deviceId.trim().toUpperCase(),
        customName: input.customName.trim(),
        notes: input.notes?.trim() || undefined,
        addedAt: new Date().toISOString(),
        status: 'unknown' as const,
      };
      const updated = [newDevice, ...devices];
      store.saveDevices(updated);
      signalling.queryPresence(updated.map((d) => d.deviceId));
      return updated;
    },
  );

  ipcMain.handle('devices:remove', (_e, id: string) => {
    const updated = store.getSavedDevices().filter((d) => d.id !== id);
    return store.saveDevices(updated);
  });

  ipcMain.handle('devices:refreshPresence', () => {
    const devices = store.getSavedDevices();
    signalling.queryPresence(devices.map((d) => d.deviceId));
  });

  ipcMain.handle('displays:list', (): DisplayInfo[] => {
    const primaryId = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d, idx) => ({
      id: String(d.id),
      label: d.label || `Display ${idx + 1}`,
      width: d.bounds.width,
      height: d.bounds.height,
      scaleFactor: d.scaleFactor,
      isPrimary: d.id === primaryId,
    }));
  });

  ipcMain.handle('sources:list', async (_e, mode: SharingMode): Promise<ScreenSourceInfo[]> => {
    const types: Array<'screen' | 'window'> =
      mode === SharingMode.ENTIRE_DESKTOP ? ['screen'] : ['window'];
    const sources = await desktopCapturer.getSources({
      types,
      thumbnailSize: { width: 320, height: 180 },
      fetchWindowIcons: true,
    });

    return sources.map((src) => ({
      id: src.id,
      name: src.name,
      kind: src.id.startsWith('screen:') ? 'screen' : 'window',
      displayId: src.display_id || undefined,
      appIconDataUrl: src.appIcon ? src.appIcon.toDataURL() : undefined,
      thumbnailDataUrl: src.thumbnail ? src.thumbnail.toDataURL() : undefined,
    }));
  });

  ipcMain.handle('sessions:list', () => store.getSessions());

  ipcMain.handle('sessions:terminate', (_e, sessionId: string, reason = 'Terminated by user') => {
    const sessions = store.getSessions();
    const target = sessions.find((s) => s.sessionId === sessionId);
    if (target) {
      signalling.sendSessionTerminate(sessionId, target.peerDeviceId, reason);
    }
    const updated = sessions.map((s) =>
      s.sessionId === sessionId
        ? { ...s, status: SessionStatus.ENDED, endedAt: new Date().toISOString() }
        : s,
    );
    store.saveSessions(updated);
    sendToRenderer('event:sessionsChanged', updated);
    return updated;
  });

  ipcMain.handle('signalling:diagnostics', () => signalling.getDiagnostics());

  ipcMain.handle('signalling:reconnect', () => {
    const settings = store.getSettings();
    signalling.connect(settings.network.signallingServerUrl);
    return signalling.getDiagnostics();
  });

  ipcMain.handle(
    'signalling:connectRequest',
    (_e, targetDeviceId: string, requestedMode: AccessMode, requestedCapabilities: Capability[]) => {
      const requestId = signalling.sendConnectRequest(
        targetDeviceId.trim().toUpperCase(),
        requestedMode,
        requestedCapabilities,
      );
      return { requestId };
    },
  );

  ipcMain.handle(
    'signalling:webrtcSignal',
    (
      _e,
      sessionId: string,
      targetDeviceId: string,
      payload: { kind: 'offer' | 'answer' | 'ice-candidate'; data: unknown },
    ) => {
      signalling.sendWebRtcSignal(sessionId, targetDeviceId, payload);
    },
  );

  ipcMain.handle(
    'input:inject',
    (_e, sessionId: string, event: RemoteInputEvent): { allowed: boolean; reason?: string } => {
      const session = store.getSessions().find((s) => s.sessionId === sessionId);
      if (!session || session.direction !== 'incoming') {
        return { allowed: false, reason: 'No active incoming host session' };
      }
      const requiredCap =
        event.kind === 'key' ? Capability.KEYBOARD_INPUT : Capability.MOUSE_INPUT;
      const decision = AccessControlEngine.check(session.permissions, requiredCap);
      if (!decision.allowed) {
        return { allowed: false, reason: decision.reason };
      }
      inputInjector.inject(event);
      return { allowed: true };
    },
  );

  ipcMain.handle('clipboard:readText', (_e, sessionId: string): { allowed: boolean; text?: string } => {
    const session = store.getSessions().find((s) => s.sessionId === sessionId);
    if (!session) return { allowed: false };
    const decision = AccessControlEngine.check(session.permissions, Capability.CLIPBOARD_READ);
    if (!decision.allowed) return { allowed: false };
    return { allowed: true, text: clipboard.readText() };
  });

  ipcMain.handle('clipboard:writeText', (_e, sessionId: string, text: string): { allowed: boolean } => {
    const session = store.getSessions().find((s) => s.sessionId === sessionId);
    if (!session) return { allowed: false };
    const decision = AccessControlEngine.check(session.permissions, Capability.CLIPBOARD_WRITE);
    if (!decision.allowed) return { allowed: false };
    clipboard.writeText(text);
    return { allowed: true };
  });

  ipcMain.handle('auth:getSession', () => store.getAuthSession());

  ipcMain.handle(
    'auth:signup',
    async (_e, email: string, password: string, displayName: string) => {
      const session = await signupWithEmail(store.getSettings(), email, password, displayName);
      store.saveAuthSession(session);
      return session;
    },
  );

  ipcMain.handle('auth:login', async (_e, email: string, password: string) => {
    const session = await loginWithEmail(store.getSettings(), email, password);
    store.saveAuthSession(session);
    return session;
  });

  ipcMain.handle('auth:oauthLogin', async (_e, provider: 'google' | 'github') => {
    const session = await loginWithOAuthProvider(store.getSettings(), provider);
    store.saveAuthSession(session);
    return session;
  });

  ipcMain.handle('auth:logout', () => {
    store.saveAuthSession(null);
    return null;
  });

  ipcMain.handle(
    'signalling:respondRequest',
    (
      _e,
      requestId: string,
      accepted: boolean,
      grantedMode: AccessMode = AccessMode.VIEW_ONLY,
      grantedCapabilities: Capability[] = [],
      reason?: string,
    ): RemoteSession | null => {
      const req = pendingIncomingRequests.get(requestId);
      if (!req) return null;
      pendingIncomingRequests.delete(requestId);

      signalling.sendConnectResponse(
        requestId,
        req.fromDeviceId,
        accepted,
        grantedMode,
        grantedCapabilities,
        reason,
      );

      if (!accepted) {
        return null;
      }

      const overrides: Partial<Record<Capability, boolean>> = {};
      for (const cap of grantedCapabilities) {
        overrides[cap] = true;
      }

      const session: RemoteSession = {
        sessionId: requestId,
        peerDeviceId: req.fromDeviceId,
        peerDeviceName: req.fromDeviceName,
        peerFingerprint: req.fromFingerprint,
        direction: 'incoming',
        status: SessionStatus.CONNECTING,
        permissions: createSessionPermissions(grantedMode, overrides),
        sharingMode: SharingMode.ENTIRE_DESKTOP,
        selectedSourceId: null,
        startedAt: new Date().toISOString(),
        isEncrypted: false,
      };

      const updated = [session, ...store.getSessions()];
      store.saveSessions(updated);
      sendToRenderer('event:sessionsChanged', updated);
      return session;
    },
  );
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media' || permission === 'fullscreen');
  });
  store = new LocalStore();
  identityRecord = store.getOrCreateIdentity();

  signalling = new SignallingClient(() => identityRecord, {
    onDiagnostics: (diag) => sendToRenderer('event:diagnostics', diag),
    onIncomingRequest: (req) => {
      pendingIncomingRequests.set(req.requestId, req);
      sendToRenderer('event:incomingRequest', req);
    },
    onPresenceUpdate: (statuses) => {
      const devices = store.getSavedDevices().map((d) => ({
        ...d,
        status: statuses[d.deviceId] ?? d.status,
      }));
      store.saveDevices(devices);
      sendToRenderer('event:presenceUpdate', statuses);
    },
    onConnectResponse: (msg) => {
      if (!msg.accepted) {
        sendToRenderer('event:signallingError', {
          code: 'REQUEST_REJECTED',
          message: msg.reason || `Connection request to ${msg.fromDeviceId} was declined.`,
        });
        return;
      }
      const mode = msg.grantedMode ?? AccessMode.VIEW_ONLY;
      const overrides: Partial<Record<Capability, boolean>> = {};
      for (const cap of msg.grantedCapabilities ?? []) {
        overrides[cap] = true;
      }
      const session: RemoteSession = {
        sessionId: msg.requestId,
        peerDeviceId: msg.fromDeviceId,
        peerDeviceName: msg.fromDeviceId,
        peerFingerprint: '',
        direction: 'outgoing',
        status: SessionStatus.CONNECTING,
        permissions: createSessionPermissions(mode, overrides),
        sharingMode: SharingMode.ENTIRE_DESKTOP,
        selectedSourceId: null,
        startedAt: new Date().toISOString(),
        isEncrypted: false,
      };
      const updated = [session, ...store.getSessions()];
      store.saveSessions(updated);
      sendToRenderer('event:sessionsChanged', updated);
    },
    onWebRtcSignal: (msg) => sendToRenderer('event:webrtcSignal', msg),
    onSessionTerminated: (sessionId) => {
      const updated = store.getSessions().map((s) =>
        s.sessionId === sessionId
          ? { ...s, status: SessionStatus.ENDED, endedAt: new Date().toISOString() }
          : s,
      );
      store.saveSessions(updated);
      sendToRenderer('event:sessionsChanged', updated);
    },
    onError: (code, message) => sendToRenderer('event:signallingError', { code, message }),
  });

  registerIpcHandlers();
  createWindow();

  const settings = store.getSettings();
  signalling.connect(settings.network.signallingServerUrl);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  inputInjector.dispose();
  signalling?.disconnect();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
