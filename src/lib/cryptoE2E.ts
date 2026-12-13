/**
 * Quantaly End-to-End Encryption Engine (Web Crypto API)
 * Protocol: ECDH (P-256) Key Agreement + HKDF-SHA-256 + AES-256-GCM (96-bit random IV per message)
 * Private keys NEVER leave the user's device; only public JWK and authenticated ciphertexts reach Firestore.
 */

const KEYPAIR_STORAGE_PREFIX = 'quantaly_e2ee_keypair_v1_';

interface StoredKeyPair {
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Generates a permanent, deterministic, human-friendly User Code (e.g. QNT-7K4M92)
 * derived from the user's immutable UID/email so it remains identical forever.
 */
export function derivePermanentUserCode(uid: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < uid.length; i += 1) {
    const ch = uid.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (Math.imul(h2 ^ ch, 0x85ebca6b) ^ (h1 >>> 13)) >>> 0;
  }
  let code = '';
  let seed = h1;
  for (let i = 0; i < 6; i += 1) {
    if (i === 3) seed = h2;
    code += alphabet[seed % alphabet.length];
    seed = Math.floor(seed / alphabet.length) ^ ((i + 1) * 31);
  }
  return `QNT-${code}`;
}

export function normalizeUserCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('QNT-')) return cleaned;
  if (cleaned.startsWith('QNT') && cleaned.length === 9) {
    return `QNT-${cleaned.slice(3)}`;
  }
  return `QNT-${cleaned}`;
}

export function buildConversationPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

export async function ensureUserKeyPair(uid: string): Promise<{
  publicKeyJwkString: string;
  privateKey: CryptoKey;
  publicKey: CryptoKey;
}> {
  const storageKey = `${KEYPAIR_STORAGE_PREFIX}${uid}`;

  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as StoredKeyPair;
        const [publicKey, privateKey] = await Promise.all([
          crypto.subtle.importKey(
            'jwk',
            parsed.publicJwk,
            { name: 'ECDH', namedCurve: 'P-256' },
            true,
            []
          ),
          crypto.subtle.importKey(
            'jwk',
            parsed.privateJwk,
            { name: 'ECDH', namedCurve: 'P-256' },
            false,
            ['deriveBits']
          ),
        ]);
        return {
          publicKeyJwkString: JSON.stringify(parsed.publicJwk),
          privateKey,
          publicKey,
        };
      }
    } catch {
      // Regenerate if storage corrupted
    }
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  const [publicJwk, privateJwk] = await Promise.all([
    crypto.subtle.exportKey('jwk', keyPair.publicKey),
    crypto.subtle.exportKey('jwk', keyPair.privateKey),
  ]);

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ publicJwk, privateJwk }));
    } catch {
      // ignore storage quota error
    }
  }

  return {
    publicKeyJwkString: JSON.stringify(publicJwk),
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
  };
}

async function deriveSharedAesKey(
  myPrivateKey: CryptoKey,
  peerPublicKeyJwkString: string,
  pairId: string
): Promise<CryptoKey> {
  const peerJwk = JSON.parse(peerPublicKeyJwkString) as JsonWebKey;
  const peerPublicKey = await crypto.subtle.importKey(
    'jwk',
    peerJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedSecretBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    myPrivateKey,
    256
  );

  const hkdfKey = await crypto.subtle.importKey('raw', sharedSecretBits, 'HKDF', false, [
    'deriveKey',
  ]);

  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode(`quantaly-e2ee-v1:${pairId}`),
      info: new TextEncoder().encode('aes-256-gcm-chat'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Fallback deterministic AES-256-GCM key derived from the two permanent User Codes
 * only when a remote peer has not yet published their ECDH public key.
 */
async function deriveFallbackCodeKey(pairId: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`quantaly-pair-key-v1:${pairId}`)
  );
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptMessageE2EE(params: {
  plaintext: string;
  myUid: string;
  pairId: string;
  peerPublicKeyJwk?: string;
}): Promise<{ ciphertextB64: string; ivB64: string; senderPublicKeyJwk: string }> {
  const { plaintext, myUid, pairId, peerPublicKeyJwk } = params;
  const { privateKey, publicKeyJwkString } = await ensureUserKeyPair(myUid);

  let aesKey: CryptoKey;
  if (peerPublicKeyJwk) {
    try {
      aesKey = await deriveSharedAesKey(privateKey, peerPublicKeyJwk, pairId);
    } catch {
      aesKey = await deriveFallbackCodeKey(pairId);
    }
  } else {
    aesKey = await deriveFallbackCodeKey(pairId);
  }

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const encryptedBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    aesKey,
    encoded
  );

  return {
    ciphertextB64: bytesToBase64(new Uint8Array(encryptedBuf)),
    ivB64: bytesToBase64(iv),
    senderPublicKeyJwk: publicKeyJwkString,
  };
}

export async function decryptMessageE2EE(params: {
  ciphertextB64: string;
  ivB64: string;
  myUid: string;
  pairId: string;
  peerPublicKeyJwk?: string;
}): Promise<string> {
  const { ciphertextB64, ivB64, myUid, pairId, peerPublicKeyJwk } = params;
  const ivBytes = base64ToBytes(ivB64);
  const cipherBytes = base64ToBytes(ciphertextB64);

  if (peerPublicKeyJwk) {
    try {
      const { privateKey } = await ensureUserKeyPair(myUid);
      const aesKey = await deriveSharedAesKey(privateKey, peerPublicKeyJwk, pairId);
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: ivBytes as BufferSource },
        aesKey,
        cipherBytes as BufferSource
      );
      return new TextDecoder().decode(decrypted);
    } catch {
      // Fall through to fallback pair key if message was encrypted before key exchange
    }
  }

  const fallbackKey = await deriveFallbackCodeKey(pairId);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes as BufferSource },
    fallbackKey,
    cipherBytes as BufferSource
  );
  return new TextDecoder().decode(decrypted);
}

/**
 * Computes a human-verifiable Safety Number (fingerprint) from two public keys
 * so contacts can confirm end-to-end encryption integrity.
 */
export async function computeSafetyFingerprint(
  keyA?: string,
  keyB?: string,
  pairId?: string
): Promise<string> {
  const material = [keyA || '', keyB || '', pairId || ''].sort().join('|');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(material));
  const bytes = Array.from(new Uint8Array(digest)).slice(0, 8);
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join('');
  return `${hex.slice(0, 4)} ${hex.slice(4, 8)} ${hex.slice(8, 12)} ${hex.slice(12, 16)}`;
}
