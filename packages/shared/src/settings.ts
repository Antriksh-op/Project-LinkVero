import { AccessMode } from './permissions.js';
import type { DisplaySettings } from './session.js';

export interface LinkVeroSettings {
  general: {
    deviceName: string;
    launchOnStartup: boolean;
    minimizeToTray: boolean;
    theme: 'liquid-glass' | 'dark' | 'light';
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
  display: DisplaySettings;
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
    theme: 'liquid-glass',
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
    signallingServerUrl: 'ws://localhost:8443',
    stunServers: ['stun:stun.l.google.com:19302'],
    turnServerUrl: '',
    preferDirectP2P: true,
    reconnectAttempts: 5,
  },
  auth: {
    googleClientId: '',
    githubClientId: '',
  },
  devices: {
    autoRefreshPresence: true,
    presenceIntervalSeconds: 30,
  },
};
