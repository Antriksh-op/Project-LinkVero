/**
 * Centralized Access Modes and Granular Capability Permissions.
 *
 * LinkVero enforces three strict access modes:
 * - VIEW_ONLY: Screen viewing, monitor switching, viewing permitted apps/windows.
 * - CONTROLLING: View Only + explicitly authorized mouse, keyboard, clipboard, file transfer.
 * - ADMIN: Controlling + session management (participants, permissions, unattended config).
 *   Admin NEVER bypasses OS security boundaries (UAC, OS auth, permission prompts).
 */

export enum AccessMode {
  VIEW_ONLY = 'VIEW_ONLY',
  CONTROLLING = 'CONTROLLING',
  ADMIN = 'ADMIN',
}

export enum Capability {
  VIEW_SCREEN = 'VIEW_SCREEN',
  SWITCH_MONITOR = 'SWITCH_MONITOR',
  MOUSE_INPUT = 'MOUSE_INPUT',
  KEYBOARD_INPUT = 'KEYBOARD_INPUT',
  CLIPBOARD_READ = 'CLIPBOARD_READ',
  CLIPBOARD_WRITE = 'CLIPBOARD_WRITE',
  FILE_TRANSFER_SEND = 'FILE_TRANSFER_SEND',
  FILE_TRANSFER_RECEIVE = 'FILE_TRANSFER_RECEIVE',
  VOICE_CALL = 'VOICE_CALL',
  SESSION_CHAT = 'SESSION_CHAT',
  MANAGE_PARTICIPANTS = 'MANAGE_PARTICIPANTS',
  CHANGE_PERMISSIONS = 'CHANGE_PERMISSIONS',
  CONFIGURE_UNATTENDED = 'CONFIGURE_UNATTENDED',
}

export interface SessionPermissions {
  mode: AccessMode;
  capabilities: Record<Capability, boolean>;
}

export interface AccessControlDecision {
  allowed: boolean;
  reason?: string;
  requiredMode?: AccessMode;
  missingCapability?: Capability;
}
