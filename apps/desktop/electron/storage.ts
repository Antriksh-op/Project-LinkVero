import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { app, safeStorage } from 'electron';
import {
  DEFAULT_SETTINGS,
  type AuthSession,
  type DeviceIdentity,
  type LinkVeroSettings,
  type RemoteSession,
  type SavedDevice,
} from '@linkvero/shared';
import { createDeviceIdentity } from '@linkvero/security';

export interface StoredIdentityRecord {
  identity: DeviceIdentity;
  privateKeyPkcs8Base64: string;
}

export class LocalStore {
  private readonly baseDir: string;
  private readonly identityPath: string;
  private readonly keyPath: string;
  private readonly settingsPath: string;
  private readonly devicesPath: string;
  private readonly sessionsPath: string;
  private readonly accountPath: string;

  constructor() {
    const profileSuffix = process.env.LINKVERO_PROFILE
      ? `linkvero-store-${process.env.LINKVERO_PROFILE}`
      : 'linkvero-store';
    this.baseDir = path.join(app.getPath('userData'), profileSuffix);
    fs.mkdirSync(this.baseDir, { recursive: true });
    this.identityPath = path.join(this.baseDir, 'identity.json');
    this.keyPath = path.join(this.baseDir, 'identity.key.enc');
    this.settingsPath = path.join(this.baseDir, 'settings.json');
    this.devicesPath = path.join(this.baseDir, 'devices.json');
    this.sessionsPath = path.join(this.baseDir, 'sessions.json');
    this.accountPath = path.join(this.baseDir, 'account.enc');
  }

  public getOrCreateIdentity(): StoredIdentityRecord {
    if (fs.existsSync(this.identityPath) && fs.existsSync(this.keyPath)) {
      try {
        const identity = JSON.parse(
          fs.readFileSync(this.identityPath, 'utf8'),
        ) as DeviceIdentity;
        const rawKey = fs.readFileSync(this.keyPath);
        const privateKeyPkcs8Base64 = safeStorage.isEncryptionAvailable()
          ? safeStorage.decryptString(rawKey)
          : rawKey.toString('utf8');
        return { identity, privateKeyPkcs8Base64 };
      } catch {
        // Fall through to regenerate if corrupted
      }
    }

    return this.regenerateIdentity();
  }

  public regenerateIdentity(): StoredIdentityRecord {
    const settings = this.getSettings();
    const deviceName = settings.general.deviceName || os.hostname();
    const generated = createDeviceIdentity(deviceName, process.platform);

    fs.writeFileSync(
      this.identityPath,
      JSON.stringify(generated.identity, null, 2),
      'utf8',
    );

    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(generated.privateKeyPkcs8Base64);
      fs.writeFileSync(this.keyPath, encrypted);
    } else {
      throw new Error(
        'OS credential encryption (Electron safeStorage) is unavailable. Refusing to store private key in plaintext.',
      );
    }

    return generated;
  }

  public getSettings(): LinkVeroSettings {
    if (!fs.existsSync(this.settingsPath)) {
      const initial: LinkVeroSettings = {
        ...DEFAULT_SETTINGS,
        general: {
          ...DEFAULT_SETTINGS.general,
          deviceName: os.hostname(),
        },
        network: {
          ...DEFAULT_SETTINGS.network,
          signallingServerUrl:
            process.env.LINKVERO_DEFAULT_SIGNALLING_URL ||
            DEFAULT_SETTINGS.network.signallingServerUrl,
        },
      };
      this.saveSettings(initial);
      return initial;
    }

    try {
      const parsed = JSON.parse(
        fs.readFileSync(this.settingsPath, 'utf8'),
      ) as Partial<LinkVeroSettings>;
      const parsedNetwork = { ...DEFAULT_SETTINGS.network, ...parsed.network };
      if (
        !process.env.LINKVERO_LOCAL_DEV &&
        (parsedNetwork.signallingServerUrl === 'ws://localhost:8443' ||
          parsedNetwork.signallingServerUrl === 'ws://127.0.0.1:8443')
      ) {
        parsedNetwork.signallingServerUrl = DEFAULT_SETTINGS.network.signallingServerUrl;
      }
      return {
        general: { ...DEFAULT_SETTINGS.general, ...parsed.general },
        security: { ...DEFAULT_SETTINGS.security, ...parsed.security },
        privacy: { ...DEFAULT_SETTINGS.privacy, ...parsed.privacy },
        display: { ...DEFAULT_SETTINGS.display, ...parsed.display },
        audio: { ...DEFAULT_SETTINGS.audio, ...parsed.audio },
        clipboard: { ...DEFAULT_SETTINGS.clipboard, ...parsed.clipboard },
        network: parsedNetwork,
        auth: { ...DEFAULT_SETTINGS.auth, ...parsed.auth },
        devices: { ...DEFAULT_SETTINGS.devices, ...parsed.devices },
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  public saveSettings(settings: LinkVeroSettings): LinkVeroSettings {
    fs.writeFileSync(this.settingsPath, JSON.stringify(settings, null, 2), 'utf8');
    return settings;
  }

  public getSavedDevices(): SavedDevice[] {
    if (!fs.existsSync(this.devicesPath)) {
      return [];
    }
    try {
      return JSON.parse(fs.readFileSync(this.devicesPath, 'utf8')) as SavedDevice[];
    } catch {
      return [];
    }
  }

  public saveDevices(devices: SavedDevice[]): SavedDevice[] {
    fs.writeFileSync(this.devicesPath, JSON.stringify(devices, null, 2), 'utf8');
    return devices;
  }

  public getSessions(): RemoteSession[] {
    if (!fs.existsSync(this.sessionsPath)) {
      return [];
    }
    try {
      return JSON.parse(fs.readFileSync(this.sessionsPath, 'utf8')) as RemoteSession[];
    } catch {
      return [];
    }
  }

  public saveSessions(sessions: RemoteSession[]): RemoteSession[] {
    fs.writeFileSync(this.sessionsPath, JSON.stringify(sessions, null, 2), 'utf8');
    return sessions;
  }

  public getAuthSession(): AuthSession | null {
    if (!fs.existsSync(this.accountPath) || !safeStorage.isEncryptionAvailable()) {
      return null;
    }
    try {
      const raw = fs.readFileSync(this.accountPath);
      const json = safeStorage.decryptString(raw);
      return JSON.parse(json) as AuthSession;
    } catch {
      return null;
    }
  }

  public saveAuthSession(session: AuthSession | null): void {
    if (!session) {
      if (fs.existsSync(this.accountPath)) fs.unlinkSync(this.accountPath);
      return;
    }
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('OS credential encryption unavailable for storing auth session.');
    }
    fs.writeFileSync(this.accountPath, safeStorage.encryptString(JSON.stringify(session)));
  }
}
