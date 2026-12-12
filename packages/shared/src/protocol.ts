import type { DeviceId, AuthChallenge, AuthChallengeResponse } from './identity.js';
import type { AccessMode, Capability } from './permissions.js';

export type DevicePresenceStatus = 'online' | 'offline' | 'busy' | 'unknown';

export type SignallingMessage =
  | {
      type: 'register';
      deviceId: DeviceId;
      deviceName: string;
      publicKeySpkiBase64: string;
      platform: string;
    }
  | {
      type: 'auth_challenge';
      challenge: AuthChallenge;
    }
  | {
      type: 'auth_response';
      response: AuthChallengeResponse;
    }
  | {
      type: 'auth_verified';
      deviceId: DeviceId;
      serverTime: string;
    }
  | {
      type: 'auth_failed';
      reason: string;
    }
  | {
      type: 'presence_query';
      deviceIds: DeviceId[];
    }
  | {
      type: 'presence_result';
      statuses: Record<DeviceId, DevicePresenceStatus>;
    }
  | {
      type: 'connect_request';
      requestId: string;
      targetDeviceId: DeviceId;
      fromDeviceId: DeviceId;
      fromDeviceName: string;
      fromFingerprint: string;
      requestedMode: AccessMode;
      requestedCapabilities: Capability[];
    }
  | {
      type: 'connect_response';
      requestId: string;
      targetDeviceId: DeviceId;
      fromDeviceId: DeviceId;
      accepted: boolean;
      grantedMode?: AccessMode;
      grantedCapabilities?: Capability[];
      reason?: string;
    }
  | {
      type: 'webrtc_signal';
      sessionId: string;
      targetDeviceId: DeviceId;
      fromDeviceId: DeviceId;
      payload: {
        kind: 'offer' | 'answer' | 'ice-candidate';
        data: unknown;
      };
    }
  | {
      type: 'session_terminate';
      sessionId: string;
      targetDeviceId: DeviceId;
      fromDeviceId: DeviceId;
      reason: string;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    };
