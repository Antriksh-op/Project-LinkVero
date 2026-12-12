import {
  AccessMode,
  Capability,
  type AccessControlDecision,
  type SessionPermissions,
} from '@linkvero/shared';

const MODE_ALLOWED_CAPABILITIES: Record<AccessMode, Set<Capability>> = {
  [AccessMode.VIEW_ONLY]: new Set([
    Capability.VIEW_SCREEN,
    Capability.SWITCH_MONITOR,
    Capability.VOICE_CALL,
    Capability.SESSION_CHAT,
  ]),
  [AccessMode.CONTROLLING]: new Set([
    Capability.VIEW_SCREEN,
    Capability.SWITCH_MONITOR,
    Capability.MOUSE_INPUT,
    Capability.KEYBOARD_INPUT,
    Capability.CLIPBOARD_READ,
    Capability.CLIPBOARD_WRITE,
    Capability.FILE_TRANSFER_SEND,
    Capability.FILE_TRANSFER_RECEIVE,
    Capability.VOICE_CALL,
    Capability.SESSION_CHAT,
  ]),
  [AccessMode.ADMIN]: new Set(Object.values(Capability)),
};

/**
 * Creates a SessionPermissions object for the given AccessMode.
 * Sensitive capabilities (clipboard, file transfer, unattended config) default
 * to false unless explicitly enabled by the host user.
 */
export function createSessionPermissions(
  mode: AccessMode,
  overrides: Partial<Record<Capability, boolean>> = {},
): SessionPermissions {
  const allowedSet = MODE_ALLOWED_CAPABILITIES[mode];
  const capabilities = {} as Record<Capability, boolean>;

  for (const cap of Object.values(Capability)) {
    if (!allowedSet.has(cap)) {
      capabilities[cap] = false;
      continue;
    }

    if (cap in overrides) {
      capabilities[cap] = Boolean(overrides[cap]);
      continue;
    }

    // Default-on capabilities per mode; clipboard/file/unattended remain opt-in
    const defaultOn =
      cap === Capability.VIEW_SCREEN ||
      cap === Capability.SWITCH_MONITOR ||
      cap === Capability.SESSION_CHAT ||
      (mode !== AccessMode.VIEW_ONLY &&
        (cap === Capability.MOUSE_INPUT || cap === Capability.KEYBOARD_INPUT)) ||
      (mode === AccessMode.ADMIN &&
        (cap === Capability.MANAGE_PARTICIPANTS || cap === Capability.CHANGE_PERMISSIONS));

    capabilities[cap] = defaultOn;
  }

  return { mode, capabilities };
}

/**
 * Centralized AccessControlEngine.
 * All modules (remote input, clipboard, file transfer, session management)
 * must consult this engine rather than implementing ad-hoc checks.
 */
export class AccessControlEngine {
  public static check(
    permissions: SessionPermissions,
    capability: Capability,
  ): AccessControlDecision {
    const modeAllows = MODE_ALLOWED_CAPABILITIES[permissions.mode].has(capability);
    if (!modeAllows) {
      return {
        allowed: false,
        reason: `Capability ${capability} is not permitted in ${permissions.mode} mode.`,
        missingCapability: capability,
      };
    }

    if (!permissions.capabilities[capability]) {
      return {
        allowed: false,
        reason: `Capability ${capability} has not been authorized for this session.`,
        missingCapability: capability,
      };
    }

    return { allowed: true };
  }

  public static setCapability(
    permissions: SessionPermissions,
    capability: Capability,
    enabled: boolean,
  ): SessionPermissions {
    if (enabled && !MODE_ALLOWED_CAPABILITIES[permissions.mode].has(capability)) {
      throw new Error(
        `Cannot enable ${capability} while session mode is ${permissions.mode}.`,
      );
    }

    return {
      mode: permissions.mode,
      capabilities: {
        ...permissions.capabilities,
        [capability]: enabled,
      },
    };
  }

  public static changeMode(
    current: SessionPermissions,
    nextMode: AccessMode,
  ): SessionPermissions {
    const next = createSessionPermissions(nextMode);
    const allowedSet = MODE_ALLOWED_CAPABILITIES[nextMode];

    for (const cap of Object.values(Capability)) {
      if (allowedSet.has(cap) && current.capabilities[cap]) {
        next.capabilities[cap] = true;
      }
    }

    return next;
  }
}
