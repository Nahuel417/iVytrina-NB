const ENVELOPE_VERSION = "v1";
const IV_LENGTH = 12;
const KEY_LENGTH = 32;

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("Invalid base64 value");
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function decodeKey(key: string): Uint8Array<ArrayBuffer> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = decodeBase64(key);
  } catch {
    throw new Error("AES-256-GCM key must be a base64-encoded 32-byte value");
  }
  if (bytes.length !== KEY_LENGTH) {
    throw new Error("AES-256-GCM key must be a base64-encoded 32-byte value");
  }
  return bytes;
}

async function importKey(key: string, usage: KeyUsage[]): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", decodeKey(key), { name: "AES-GCM" }, false, usage);
}

export async function seal(token: string, key: string, aad: string): Promise<string> {
  const cryptoKey = await importKey(key, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(aad), tagLength: 128 },
    cryptoKey,
    new TextEncoder().encode(token),
  );
  return `${ENVELOPE_VERSION}.${encodeBase64(iv)}.${encodeBase64(new Uint8Array(encrypted))}`;
}

export async function open(ciphertext: string, key: string, aad: string): Promise<string> {
  const parts = ciphertext.split(".");
  if (parts.length !== 3 || parts[0] !== ENVELOPE_VERSION) {
    throw new Error("Invalid encrypted token format");
  }

  let iv: Uint8Array<ArrayBuffer>;
  let encrypted: Uint8Array<ArrayBuffer>;
  try {
    iv = decodeBase64(parts[1]);
    encrypted = decodeBase64(parts[2]);
  } catch {
    throw new Error("Invalid encrypted token format");
  }
  if (iv.length !== IV_LENGTH || encrypted.length < 16) {
    throw new Error("Invalid encrypted token format");
  }

  const cryptoKey = await importKey(key, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(aad), tagLength: 128 },
    cryptoKey,
    encrypted,
  );
  return new TextDecoder().decode(plaintext);
}
