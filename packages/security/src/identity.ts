import {
  createHash,
  createPublicKey,
  createPrivateKey,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign,
  verify,
} from 'node:crypto';
import type {
  AuthChallenge,
  AuthChallengeResponse,
  DeviceId,
  DeviceIdentity,
} from '@linkvero/shared';

export interface GeneratedKeyPairIdentity {
  identity: DeviceIdentity;
  privateKeyPkcs8Base64: string;
}

/**
 * Formats a SHA-256 hex digest into human-readable colon-separated 4-char groups
 * (first 32 hex chars = 128-bit visual fingerprint).
 */
export function formatFingerprint(publicKeySpkiBase64: string): string {
  const der = Buffer.from(publicKeySpkiBase64, 'base64');
  const hash = createHash('sha256').update(der).digest('hex').toUpperCase();
  const shortHex = hash.slice(0, 32);
  return shortHex.match(/.{1,4}/g)?.join(':') ?? shortHex;
}

/**
 * Generates a unique, human-readable Device ID (LV-XXX-XXX-XXX) from the
 * public key hash + random entropy. Device IDs are addressing identifiers only
 * and never serve as authentication credentials.
 */
export function generateDeviceId(publicKeySpkiBase64: string): DeviceId {
  const hash = createHash('sha256')
    .update(Buffer.from(publicKeySpkiBase64, 'base64'))
    .update(randomBytes(8))
    .digest();
  const num = hash.readUIntBE(0, 5) % 1_000_000_000;
  const padded = num.toString().padStart(9, '0');
  return `LV-${padded.slice(0, 3)}-${padded.slice(3, 6)}-${padded.slice(6, 9)}`;
}

/**
 * Generates a new Ed25519 device identity and keypair using Node's standard crypto.
 * Callers MUST store privateKeyPkcs8Base64 encrypted (e.g. via Electron safeStorage),
 * never in plaintext.
 */
export function createDeviceIdentity(
  deviceName: string,
  platform: string = process.platform,
): GeneratedKeyPairIdentity {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const publicKeySpkiBase64 = publicKey
    .export({ type: 'spki', format: 'der' })
    .toString('base64');
  const privateKeyPkcs8Base64 = privateKey
    .export({ type: 'pkcs8', format: 'der' })
    .toString('base64');

  const identity: DeviceIdentity = {
    deviceId: generateDeviceId(publicKeySpkiBase64),
    deviceName,
    publicKeySpkiBase64,
    fingerprint: formatFingerprint(publicKeySpkiBase64),
    platform,
    createdAt: new Date().toISOString(),
  };

  return { identity, privateKeyPkcs8Base64 };
}

export function createAuthChallenge(ttlMs: number = 60_000): AuthChallenge {
  const now = Date.now();
  return {
    challengeId: randomUUID(),
    nonceBase64: randomBytes(32).toString('base64'),
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
  };
}

export function signAuthChallenge(
  challenge: AuthChallenge,
  identity: DeviceIdentity,
  privateKeyPkcs8Base64: string,
): AuthChallengeResponse {
  const payload = Buffer.from(
    `${challenge.challengeId}:${challenge.nonceBase64}:${identity.deviceId}`,
    'utf8',
  );
  const privateKey = createPrivateKey({
    key: Buffer.from(privateKeyPkcs8Base64, 'base64'),
    format: 'der',
    type: 'pkcs8',
  });
  const signature = sign(null, payload, privateKey);

  return {
    challengeId: challenge.challengeId,
    deviceId: identity.deviceId,
    publicKeySpkiBase64: identity.publicKeySpkiBase64,
    signatureBase64: signature.toString('base64'),
  };
}

export function verifyAuthChallengeResponse(
  challenge: AuthChallenge,
  response: AuthChallengeResponse,
  expectedPublicKeySpkiBase64?: string,
): { valid: boolean; reason?: string } {
  if (Date.now() > Date.parse(challenge.expiresAt)) {
    return { valid: false, reason: 'Authentication challenge expired' };
  }
  if (challenge.challengeId !== response.challengeId) {
    return { valid: false, reason: 'Challenge ID mismatch' };
  }
  if (
    expectedPublicKeySpkiBase64 &&
    expectedPublicKeySpkiBase64 !== response.publicKeySpkiBase64
  ) {
    return { valid: false, reason: 'Public key does not match registered device' };
  }

  try {
    const payload = Buffer.from(
      `${challenge.challengeId}:${challenge.nonceBase64}:${response.deviceId}`,
      'utf8',
    );
    const publicKey = createPublicKey({
      key: Buffer.from(response.publicKeySpkiBase64, 'base64'),
      format: 'der',
      type: 'spki',
    });
    const sig = Buffer.from(response.signatureBase64, 'base64');
    const ok = verify(null, payload, publicKey, sig);
    return ok ? { valid: true } : { valid: false, reason: 'Invalid Ed25519 signature' };
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : 'Signature verification error',
    };
  }
}
