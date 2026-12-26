/**
 * Local-First Web Crypto AES-256-GCM Secret Vault.
 * Keys are encrypted in the browser before persisting to localStorage.
 * No key ever leaves the user's device except to the user-selected AI provider.
 */

const VAULT_STORAGE_KEY = 'maruwrite_vault_v1';
const SALT_STORAGE_KEY = 'maruwrite_vault_salt_v1';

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

function getOrCreateSalt(): Uint8Array {
  const existing = localStorage.getItem(SALT_STORAGE_KEY);
  if (existing) return fromBase64(existing);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(SALT_STORAGE_KEY, toBase64(salt));
  return salt;
}

async function deriveKey(passphrase: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase || 'maruwrite-local-device-key-v1'),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const salt = getOrCreateSalt();
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120_000,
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
  const key = await deriveKey(passphrase);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );
  const payload = {
    v: 1,
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(ciphertext)),
    locked: Boolean(passphrase),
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
      iv: string;
      ct: string;
      locked?: boolean;
    };
    const key = await deriveKey(passphrase);
    const iv = fromBase64(parsed.iv);
    const ct = fromBase64(parsed.ct);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    const decoded = new TextDecoder().decode(plain);
    return { data: JSON.parse(decoded) as T, locked: Boolean(parsed.locked) };
  } catch {
    return {
      data: null,
      locked: true,
      error: '암호화된 키 금고를 열 수 없습니다. 마스터 암호를 확인하세요.',
    };
  }
}

export function clearVault(): void {
  localStorage.removeItem(VAULT_STORAGE_KEY);
}
