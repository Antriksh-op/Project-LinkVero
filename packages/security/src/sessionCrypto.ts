import {
  createCipheriv,
  createDecipheriv,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  createPublicKey,
  createPrivateKey,
} from 'node:crypto';

export interface EphemeralSessionKeyPair {
  publicKeySpkiBase64: string;
  privateKeyPkcs8Base64: string;
}

/**
 * Generates an ephemeral ECDH (P-256) keypair for per-session forward secrecy.
 */
export function createEphemeralEcdhKeyPair(): EphemeralSessionKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return {
    publicKeySpkiBase64: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    privateKeyPkcs8Base64: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
  };
}

/**
 * Derives a 256-bit AES-GCM session key from ECDH shared secret via HKDF-SHA256.
 */
export function deriveSessionAesKey(
  localPrivateKeyPkcs8Base64: string,
  remotePublicKeySpkiBase64: string,
  sessionId: string,
): Buffer {
  const priv = createPrivateKey({
    key: Buffer.from(localPrivateKeyPkcs8Base64, 'base64'),
    format: 'der',
    type: 'pkcs8',
  });
  const pub = createPublicKey({
    key: Buffer.from(remotePublicKeySpkiBase64, 'base64'),
    format: 'der',
    type: 'spki',
  });

  const sharedSecret = diffieHellman({ privateKey: priv, publicKey: pub });
  const derived = hkdfSync(
    'sha256',
    sharedSecret,
    Buffer.from(sessionId, 'utf8'),
    Buffer.from('linkvero-e2ee-v1', 'utf8'),
    32,
  );
  return Buffer.from(derived);
}

export interface EncryptedEnvelope {
  ivBase64: string;
  ciphertextBase64: string;
  tagBase64: string;
}

export function encryptSessionPayload(key: Buffer, plaintextUtf8: string): EncryptedEnvelope {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintextUtf8, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ivBase64: iv.toString('base64'),
    ciphertextBase64: ciphertext.toString('base64'),
    tagBase64: tag.toString('base64'),
  };
}

export function decryptSessionPayload(key: Buffer, envelope: EncryptedEnvelope): string {
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(envelope.ivBase64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(envelope.tagBase64, 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertextBase64, 'base64')),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}
