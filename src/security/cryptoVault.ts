/**
 * Local-First Web Crypto AES-256-GCM Secret Vault (Hardened).
 *
 * - Default mode: generates a non-extractable (`extractable: false`) AES-256-GCM
 *   CryptoKey stored in IndexedDB. Raw key bytes cannot be exported by JS.
 * - Master Passphrase mode: derives an AES-256-GCM key via PBKDF2-SHA256
 *   (210,000 iterations, random 16-byte salt).
 * - No hardcoded encryption secret exists anywhere in source code.
 */

const VAULT_STORAGE_KEY = 'maruwrite_vault_v2';
const SALT_STORAGE_KEY = 'maruwrite_vault_salt_v2';
const IDB_NAME = 'maruwrite_keystore_v1';
const IDB_STORE = 'keys';
const DEVICE_KEY_ID = 'device_aes_gcm_key';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateDeviceKey(): Promise<CryptoKey> {
  const db = await openKeyDb();
  const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(DEVICE_KEY_ID);
    req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
    req.onerror = () => reject(req.error);
  });
  if (existing) return existing;

  const newKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable!
    ['encrypt', 'decrypt']
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(newKey, DEVICE_KEY_ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return newKey;
}

function getOrCreateSalt(): Uint8Array {
  const existing = localStorage.getItem(SALT_STORAGE_KEY);
  if (existing) return fromBase64(existing);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(SALT_STORAGE_KEY, toBase64(salt));
  return salt;
}

async function derivePassphraseKey(passphrase: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const salt = getOrCreateSalt();
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 210_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function saveEncryptedSecrets<T>(
  data: T,
  passphrase = ''
): Promise<void> {
  const key = passphrase
    ? await derivePassphraseKey(passphrase)
    : await getOrCreateDeviceKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );
  const payload = {
    v: 2,
    mode: passphrase ? 'passphrase' : 'device-idb',
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(ciphertext)),
  };
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(payload));
}

export async function loadEncryptedSecrets<T>(
  passphrase = ''
): Promise<{ data: T | null; locked: boolean; error?: string }> {
  const raw = localStorage.getItem(VAULT_STORAGE_KEY);
  if (!raw) return { data: null, locked: false };
  try {
    const parsed = JSON.parse(raw) as {
      v: number;
      mode?: 'passphrase' | 'device-idb';
      iv: string;
      ct: string;
    };
    if (parsed.mode === 'passphrase' && !passphrase) {
      return {
        data: null,
        locked: true,
        error: '마스터 암호로 잠긴 금고입니다. 설정에서 마스터 암호를 입력해 잠금을 해제하세요.',
      };
    }
    const key =
      parsed.mode === 'passphrase'
        ? await derivePassphraseKey(passphrase)
        : await getOrCreateDeviceKey();
    const iv = fromBase64(parsed.iv);
    const ct = fromBase64(parsed.ct);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    const decoded = new TextDecoder().decode(plain);
    return { data: JSON.parse(decoded) as T, locked: false };
  } catch {
    return {
      data: null,
      locked: true,
      error: '암호화된 키 금고를 열 수 없습니다. 마스터 암호를 확인하세요.',
    };
  }
}

export async function clearVault(): Promise<void> {
  localStorage.removeItem(VAULT_STORAGE_KEY);
  localStorage.removeItem(SALT_STORAGE_KEY);
  localStorage.removeItem('maruwrite_vault_v1');
  localStorage.removeItem('maruwrite_vault_salt_v1');
  try {
    const db = await openKeyDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(DEVICE_KEY_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup error
  }
}
