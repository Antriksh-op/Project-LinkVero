import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AccessMode, Capability } from '@linkvero/shared';
import {
  AccessControlEngine,
  createAuthChallenge,
  createDeviceIdentity,
  createEphemeralEcdhKeyPair,
  createSessionPermissions,
  decryptSessionPayload,
  deriveSessionAesKey,
  encryptSessionPayload,
  signAuthChallenge,
  verifyAuthChallengeResponse,
} from './index.js';

describe('Device Identity & Challenge-Response Auth', () => {
  it('generates a valid LV-XXX-XXX-XXX device ID and Ed25519 keypair', () => {
    const generated = createDeviceIdentity('Test-PC', 'win32');
    assert.match(generated.identity.deviceId, /^LV-\d{3}-\d{3}-\d{3}$/);
    assert.ok(generated.identity.publicKeySpkiBase64.length > 20);
    assert.ok(generated.privateKeyPkcs8Base64.length > 20);
    assert.match(generated.identity.fingerprint, /^[0-9A-F]{4}(:[0-9A-F]{4}){7}$/);
  });

  it('verifies a validly signed auth challenge and rejects tampered signatures', () => {
    const generated = createDeviceIdentity('Test-PC', 'win32');
    const challenge = createAuthChallenge(60_000);
    const response = signAuthChallenge(
      challenge,
      generated.identity,
      generated.privateKeyPkcs8Base64,
    );

    const validResult = verifyAuthChallengeResponse(
      challenge,
      response,
      generated.identity.publicKeySpkiBase64,
    );
    assert.equal(validResult.valid, true);

    const tampered = { ...response, deviceId: 'LV-000-000-000' };
    const invalidResult = verifyAuthChallengeResponse(
      challenge,
      tampered,
      generated.identity.publicKeySpkiBase64,
    );
    assert.equal(invalidResult.valid, false);
  });
});

describe('AccessControlEngine', () => {
  it('denies mouse and keyboard input in VIEW_ONLY mode', () => {
    const perms = createSessionPermissions(AccessMode.VIEW_ONLY);
    assert.equal(AccessControlEngine.check(perms, Capability.VIEW_SCREEN).allowed, true);
    assert.equal(AccessControlEngine.check(perms, Capability.MOUSE_INPUT).allowed, false);
    assert.equal(AccessControlEngine.check(perms, Capability.KEYBOARD_INPUT).allowed, false);
    assert.equal(AccessControlEngine.check(perms, Capability.FILE_TRANSFER_SEND).allowed, false);
  });

  it('keeps clipboard and file transfer opt-in even in CONTROLLING mode', () => {
    const perms = createSessionPermissions(AccessMode.CONTROLLING);
    assert.equal(AccessControlEngine.check(perms, Capability.MOUSE_INPUT).allowed, true);
    assert.equal(AccessControlEngine.check(perms, Capability.CLIPBOARD_READ).allowed, false);
    assert.equal(AccessControlEngine.check(perms, Capability.FILE_TRANSFER_SEND).allowed, false);

    const updated = AccessControlEngine.setCapability(perms, Capability.CLIPBOARD_READ, true);
    assert.equal(AccessControlEngine.check(updated, Capability.CLIPBOARD_READ).allowed, true);
  });

  it('prevents enabling ADMIN capabilities while in CONTROLLING mode', () => {
    const perms = createSessionPermissions(AccessMode.CONTROLLING);
    assert.throws(() => {
      AccessControlEngine.setCapability(perms, Capability.MANAGE_PARTICIPANTS, true);
    });
  });
});

describe('Ephemeral ECDH + AES-256-GCM Session Encryption', () => {
  it('derives identical session keys and encrypts/decrypts payloads', () => {
    const alice = createEphemeralEcdhKeyPair();
    const bob = createEphemeralEcdhKeyPair();
    const sessionId = 'sess-e2ee-test-1';

    const aliceKey = deriveSessionAesKey(
      alice.privateKeyPkcs8Base64,
      bob.publicKeySpkiBase64,
      sessionId,
    );
    const bobKey = deriveSessionAesKey(
      bob.privateKeyPkcs8Base64,
      alice.publicKeySpkiBase64,
      sessionId,
    );

    assert.equal(aliceKey.equals(bobKey), true);

    const envelope = encryptSessionPayload(aliceKey, 'Hello LinkVero E2EE');
    const decrypted = decryptSessionPayload(bobKey, envelope);
    assert.equal(decrypted, 'Hello LinkVero E2EE');

    assert.throws(() => {
      decryptSessionPayload(bobKey, { ...envelope, ciphertextBase64: Buffer.from('tamper').toString('base64') });
    });
  });
});
