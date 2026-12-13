import { AccessMode } from './permissions.js';
import type { DisplaySettings } from './session.js';

export type LinkVeroTheme =
  | 'liquid-obsidian'
  | 'liquid-sapphire'
  | 'liquid-emerald'
  | 'obsidian-gold'
  | 'dark'
  | 'light';

export interface LinkVeroSettings {
  general: {
    deviceName: string;
    launchOnStartup: boolean;
    minimizeToTray: boolean;
    theme: LinkVeroTheme;
    accentColor: string;
  };
  security: {
    defaultIncomingMode: AccessMode;
    requireExplicitApproval: boolean;
    allowUnattendedAccess: boolean;
    autoLockOnDisconnect: boolean;
    sessionTimeoutMinutes: number;
  };
  privacy: {
    privacyModeEnabled: boolean;
    showActiveSessionBanner: boolean;
    hideDesktopWallpaperDuringSession: boolean;
    allowScreenCapturePreview: boolean;
  };
  display: DisplaySettings & {
    remoteCursor?: 'default' | 'crosshair' | 'pointer' | 'none';
  };
  audio: {
    microphoneEnabledByDefault: boolean;
    selectedInputDeviceId: string | null;
    selectedOutputDeviceId: string | null;
    noiseSuppression: boolean;
    echoCancellation: boolean;
  };
  clipboard: {
    syncEnabled: boolean;
    allowOutgoingSync: boolean;
    allowIncomingSync: boolean;
    maxPayloadSizeKb: number;
  };
  network: {
    signallingServerUrl: string;
    stunServers: string[];
    turnServerUrl: string;
    preferDirectP2P: boolean;
    reconnectAttempts: number;
  };
  auth: {
    googleClientId: string;
    githubClientId: string;
  };
  devices: {
    autoRefreshPresence: boolean;
    presenceIntervalSeconds: number;
  };
}

export const DEFAULT_SETTINGS: LinkVeroSettings = {
  general: {
    deviceName: 'My Workstation',
    launchOnStartup: false,
    minimizeToTray: true,
    theme: 'liquid-obsidian',
    accentColor: '#6366f1',
  },
  security: {
    defaultIncomingMode: AccessMode.VIEW_ONLY,
    requireExplicitApproval: true,
    allowUnattendedAccess: false,
    autoLockOnDisconnect: false,
    sessionTimeoutMinutes: 60,
  },
  privacy: {
    privacyModeEnabled: false,
    showActiveSessionBanner: true,
    hideDesktopWallpaperDuringSession: false,
    allowScreenCapturePreview: true,
  },
  display: {
    resolution: '1080p',
    frameRate: 30,
    quality: 'balanced',
    selectedMonitorId: null,
    remoteCursor: 'default',
  },
  audio: {
    microphoneEnabledByDefault: false,
    selectedInputDeviceId: null,
    selectedOutputDeviceId: null,
    noiseSuppression: true,
    echoCancellation: true,
  },
  clipboard: {
    syncEnabled: false,
    allowOutgoingSync: false,
    allowIncomingSync: false,
    maxPayloadSizeKb: 512,
  },
  network: {
    signallingServerUrl: 'wss://linkvero-signalling.onrender.com',
    stunServers: ['stun:stun.l.google.com:19302'],
    turnServerUrl: '',
    preferDirectP2P: true,
    reconnectAttempts: 5,
  },
  auth: {
    googleClientId: '653160696537-mgjkkh8a1k771boc5i9s7faj45ojop2g.apps.googleusercontent.com',
    githubClientId: 'Ov23libAVZYwF6iokCYD',
  },
  devices: {
    autoRefreshPresence: true,
    presenceIntervalSeconds: 30,
  },
};
