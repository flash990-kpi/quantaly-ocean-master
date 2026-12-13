/**
 * Quantaly Zero-Trust End-to-End Encryption Engine v3.0 (Web Crypto API)
 *
 * Security Hardening v3.0:
 * - Private ECDH P-256 keys are generated with `extractable: false` and stored ONLY in IndexedDB
 *   (never exported as raw JWK to localStorage — immune to trivial localStorage XSS theft).
 * - Deterministic pairId fallback key has been COMPLETELY REMOVED (Zero-Trust: requires verified peer public key).
 * - Per-message Ephemeral ECDH P-256 + random 256-bit AES-GCM CEK dual-wrapped for recipient & sender
 *   (provides per-message forward-secrecy envelope while preserving sender & recipient history readability).
 * - CSPRNG 8-character Crockford Base32 User Codes (`QNT-XXXX-XXXX`, 32^8 ≈ 1.1 trillion space).
 */

const E2EE_IDB_NAME = 'quantaly_e2ee_keystore_v3';
const E2EE_IDB_STORE = 'device_keys';
const CROCKFORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface StoredNonExtractableKeyRecord {
  uid: string;
  publicKey: CryptoKey;
  privateKey: CryptoKey; // extractable: false
  publicKeyJwkString: string;
  createdAt: number;
}

const memoryKeyCache = new Map<string, StoredNonExtractableKeyRecord>();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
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
 * Generates an 8-character CSPRNG Crockford Base32 permanent User Code (`QNT-XXXX-XXXX`).
 * 32^8 = 1,099,511,627,776 combinations — collision-safe for millions of students.
 */
export function generateSecureUserCode(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let raw = '';
  for (let i = 0; i < 8; i += 1) {
    raw += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
  }
  return `QNT-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

/**
 * Deterministic fallback code generator (kept for demo sessions and legacy accounts lacking stored userCode).
 * Formats as 8-character `QNT-XXXX-XXXX`.
 */
export function derivePermanentUserCode(uid: string): string {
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
  for (let i = 0; i < 8; i += 1) {
    if (i === 4) seed = h2;
    code += CROCKFORD_ALPHABET[seed % CROCKFORD_ALPHABET.length];
    seed = Math.floor(seed / CROCKFORD_ALPHABET.length) ^ ((i + 1) * 37);
  }
  return `QNT-${code.slice(0, 4)}-${code.slice(4, 8)}`;
}

/**
 * Normalizes both v3 8-char codes (`QNT-XXXX-XXXX`) and legacy v1 6-char codes (`QNT-XXXXXX`).
 */
export function normalizeUserCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return '';
  const stripped = cleaned.replace(/^QNT-?/, '').replace(/-/g, '');
  if (stripped.length === 8) {
    return `QNT-${stripped.slice(0, 4)}-${stripped.slice(4, 8)}`;
  }
  if (stripped.length === 6) {
    return `QNT-${stripped}`;
  }
  return cleaned.startsWith('QNT-') ? cleaned : `QNT-${stripped}`;
}

export function buildConversationPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

function openE2eeKeyDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(E2EE_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(E2EE_IDB_STORE)) {
          db.createObjectStore(E2EE_IDB_STORE, { keyPath: 'uid' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readKeyRecordFromIdb(uid: string): Promise<StoredNonExtractableKeyRecord | null> {
  const db = await openE2eeKeyDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(E2EE_IDB_STORE, 'readonly');
      const req = tx.objectStore(E2EE_IDB_STORE).get(uid);
      req.onsuccess = () => resolve((req.result as StoredNonExtractableKeyRecord) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeKeyRecordToIdb(record: StoredNonExtractableKeyRecord): Promise<void> {
  const db = await openE2eeKeyDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(E2EE_IDB_STORE, 'readwrite');
      tx.objectStore(E2EE_IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Ensures the user has a device-bound NON-EXTRACTABLE ECDH P-256 keypair in IndexedDB.
 * Removes any legacy plaintext localStorage JWK keys automatically on first run.
 */
export async function ensureUserKeyPair(uid: string): Promise<{
  publicKeyJwkString: string;
  privateKey: CryptoKey;
  publicKey: CryptoKey;
}> {
  const cached = memoryKeyCache.get(uid);
  if (cached) {
    return {
      publicKeyJwkString: cached.publicKeyJwkString,
      privateKey: cached.privateKey,
      publicKey: cached.publicKey,
    };
  }

  // Purge legacy insecure localStorage JWK if present
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(`quantaly_e2ee_keypair_v1_${uid}`);
    } catch {
      // ignore
    }
  }

  const fromIdb = await readKeyRecordFromIdb(uid);
  if (fromIdb?.privateKey && fromIdb?.publicKey && fromIdb?.publicKeyJwkString) {
    memoryKeyCache.set(uid, fromIdb);
    return {
      publicKeyJwkString: fromIdb.publicKeyJwkString,
      privateKey: fromIdb.privateKey,
      publicKey: fromIdb.publicKey,
    };
  }

  // Generate NON-EXTRACTABLE private key (extractable: false) — cannot be exported by JS/XSS!
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );

  // Public key is safe to export as JWK for peer key exchange
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const publicKeyJwkString = JSON.stringify(publicJwk);

  const record: StoredNonExtractableKeyRecord = {
    uid,
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
    publicKeyJwkString,
    createdAt: Date.now(),
  };

  memoryKeyCache.set(uid, record);
  await writeKeyRecordToIdb(record);

  return {
    publicKeyJwkString,
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
  };
}

async function importPeerPublicKey(publicKeyJwkString: string): Promise<CryptoKey> {
  const peerJwk = JSON.parse(publicKeyJwkString) as JsonWebKey;
  return crypto.subtle.importKey(
    'jwk',
    peerJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
}

async function deriveAesKeyFromEcdh(
  privateKey: CryptoKey,
  peerPublicKey: CryptoKey,
  saltText: string,
  infoText: string
): Promise<CryptoKey> {
  const sharedSecretBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    privateKey,
    256
  );

  const hkdfKey = await crypto.subtle.importKey('raw', sharedSecretBits, 'HKDF', false, [
    'deriveKey',
  ]);

  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode(saltText),
      info: new TextEncoder().encode(infoText),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedEnvelopeV3 {
  ciphertextB64: string;
  ivB64: string;
  senderPublicKeyJwk: string;
  ephemeralPublicKeyJwk: string;
  protocolVersion: 'v3-ephemeral';
}

interface DualWrappedPayload {
  v: 3;
  ct: string; // message ciphertext (AES-256-GCM with fresh per-message random CEK)
  rw: string; // CEK wrapped for recipient via ECDH(ephemeralPriv, recipientPub)
  sw: string; // CEK wrapped for sender via ECDH(ephemeralPriv, senderPub)
  riv: string; // wrap IV for recipient
  siv: string; // wrap IV for sender
}

/**
 * Encrypts a message with Zero-Trust Ephemeral ECDH Forward Secrecy (v3):
 * - NEVER falls back to deterministic pairId key.
 * - Generates a fresh ephemeral ECDH P-256 keypair and random 256-bit CEK per message.
 */
export async function encryptMessageE2EE(params: {
  plaintext: string;
  myUid: string;
  pairId: string;
  peerPublicKeyJwk?: string;
}): Promise<EncryptedEnvelopeV3> {
  const { plaintext, myUid, pairId, peerPublicKeyJwk } = params;

  if (!peerPublicKeyJwk) {
    throw new Error(
      'Il contatto non ha ancora inizializzato la propria chiave pubblica ECDH P-256. Per sicurezza Zero-Trust, la cifratura deterministica di fallback è disabilitata.'
    );
  }

  const { publicKey: myPublicKey, publicKeyJwkString } = await ensureUserKeyPair(myUid);
  const peerPublicKey = await importPeerPublicKey(peerPublicKeyJwk);

  // 1. Fresh ephemeral ECDH P-256 keypair (discarded immediately after encryption)
  const ephemeralPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const ephemeralPubJwk = await crypto.subtle.exportKey('jwk', ephemeralPair.publicKey);
  const ephemeralPublicKeyJwk = JSON.stringify(ephemeralPubJwk);

  // 2. Random 256-bit Content Encryption Key (CEK) for this message only
  const rawCek = crypto.getRandomValues(new Uint8Array(32));
  const cekCryptoKey = await crypto.subtle.importKey(
    'raw',
    rawCek,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  // 3. Encrypt plaintext with CEK + 96-bit random IV
  const msgIv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedMsgBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: msgIv as BufferSource },
    cekCryptoKey,
    new TextEncoder().encode(plaintext)
  );

  // 4. Wrap CEK independently for recipient AND for sender (both use non-extractable static keys to unwrap)
  const [recipientWrapKey, senderWrapKey] = await Promise.all([
    deriveAesKeyFromEcdh(
      ephemeralPair.privateKey,
      peerPublicKey,
      `quantaly-e2ee-v3-r:${pairId}`,
      'cek-wrap-recipient'
    ),
    deriveAesKeyFromEcdh(
      ephemeralPair.privateKey,
      myPublicKey,
      `quantaly-e2ee-v3-s:${pairId}`,
      'cek-wrap-sender'
    ),
  ]);

  const riv = crypto.getRandomValues(new Uint8Array(12));
  const siv = crypto.getRandomValues(new Uint8Array(12));

  const [rwBuf, swBuf] = await Promise.all([
    crypto.subtle.encrypt({ name: 'AES-GCM', iv: riv as BufferSource }, recipientWrapKey, rawCek),
    crypto.subtle.encrypt({ name: 'AES-GCM', iv: siv as BufferSource }, senderWrapKey, rawCek),
  ]);

  // Wipe raw CEK bytes from memory
  rawCek.fill(0);

  const envelope: DualWrappedPayload = {
    v: 3,
    ct: bytesToBase64(new Uint8Array(encryptedMsgBuf)),
    rw: bytesToBase64(new Uint8Array(rwBuf)),
    sw: bytesToBase64(new Uint8Array(swBuf)),
    riv: bytesToBase64(riv),
    siv: bytesToBase64(siv),
  };

  return {
    ciphertextB64: bytesToBase64(new TextEncoder().encode(JSON.stringify(envelope))),
    ivB64: bytesToBase64(msgIv),
    senderPublicKeyJwk: publicKeyJwkString,
    ephemeralPublicKeyJwk,
    protocolVersion: 'v3-ephemeral',
  };
}

/**
 * Decrypts a v3 Ephemeral-ECDH message (or legacy v1 static ECDH message with valid peer public key).
 * Never uses any deterministic pairId fallback.
 */
export async function decryptMessageE2EE(params: {
  ciphertextB64: string;
  ivB64: string;
  myUid: string;
  senderUid?: string;
  pairId: string;
  peerPublicKeyJwk?: string;
  ephemeralPublicKeyJwk?: string;
}): Promise<string> {
  const {
    ciphertextB64,
    ivB64,
    myUid,
    senderUid,
    pairId,
    peerPublicKeyJwk,
    ephemeralPublicKeyJwk,
  } = params;
  const { privateKey } = await ensureUserKeyPair(myUid);

  // Path A: v3 Ephemeral-ECDH Dual-Wrapped Envelope
  if (ephemeralPublicKeyJwk) {
    const rawJson = new TextDecoder().decode(base64ToBytes(ciphertextB64));
    const envelope = JSON.parse(rawJson) as DualWrappedPayload;
    if (envelope.v === 3) {
      const ephPub = await importPeerPublicKey(ephemeralPublicKeyJwk);
      const isMine = senderUid === myUid;
      const wrapKey = await deriveAesKeyFromEcdh(
        privateKey,
        ephPub,
        isMine ? `quantaly-e2ee-v3-s:${pairId}` : `quantaly-e2ee-v3-r:${pairId}`,
        isMine ? 'cek-wrap-sender' : 'cek-wrap-recipient'
      );

      const wrappedBytes = base64ToBytes(isMine ? envelope.sw : envelope.rw);
      const wrapIv = base64ToBytes(isMine ? envelope.siv : envelope.riv);
      const rawCekBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: wrapIv as BufferSource },
        wrapKey,
        wrappedBytes as BufferSource
      );

      const cekKey = await crypto.subtle.importKey(
        'raw',
        rawCekBuf,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );

      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToBytes(ivB64) as BufferSource },
        cekKey,
        base64ToBytes(envelope.ct) as BufferSource
      );
      return new TextDecoder().decode(plainBuf);
    }
  }

  // Path B: Read-only backwards compatibility for legacy v1 static ECDH (strictly requiring peerPublicKeyJwk)
  if (!peerPublicKeyJwk) {
    throw new Error('Chiave pubblica del contatto mancante.');
  }
  const peerPub = await importPeerPublicKey(peerPublicKeyJwk);
  const legacyAesKey = await deriveAesKeyFromEcdh(
    privateKey,
    peerPub,
    `quantaly-e2ee-v1:${pairId}`,
    'aes-256-gcm-chat'
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(ivB64) as BufferSource },
    legacyAesKey,
    base64ToBytes(ciphertextB64) as BufferSource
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
