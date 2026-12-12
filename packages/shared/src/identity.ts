/**
 * Device identity and cryptographic authentication types.
 *
 * IMPORTANT: A Device ID (e.g. "LV-482-910-337") is an addressing identifier ONLY.
 * It MUST NEVER be treated as an authentication credential. Authentication relies
 * on Ed25519 asymmetric keypairs and challenge-response verification.
 */

export type DeviceId = string;

export interface DeviceIdentity {
  /** Human-readable unique device identifier (e.g., LV-XXX-XXX-XXX) */
  deviceId: DeviceId;
  /** Friendly local device name */
  deviceName: string;
  /** Base64-encoded SPKI Ed25519 public key */
  publicKeySpkiBase64: string;
  /** SHA-256 hex fingerprint of the public key (formatted for human verification) */
  fingerprint: string;
  /** Platform identifier (win32, darwin, linux) */
  platform: string;
  /** ISO timestamp when identity was created */
  createdAt: string;
}

export interface AuthChallenge {
  challengeId: string;
  nonceBase64: string;
  issuedAt: string;
  expiresAt: string;
}

export interface AuthChallengeResponse {
  challengeId: string;
  deviceId: DeviceId;
  publicKeySpkiBase64: string;
  signatureBase64: string;
}
