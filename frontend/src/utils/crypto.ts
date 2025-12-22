const encoder = new TextEncoder();

function bufferToBase64(buffer: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}

function base64ToBuffer(value: string) {
  const binaryString = atob(value);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(secret: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptBody(secret: string, content: string) {
  const key = await deriveKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(content));
  return `${bufferToBase64(iv)}:${bufferToBase64(cipher)}`;
}

export async function decryptBody(secret: string, payload: string) {
  const [ivBase64, cipherBase64] = payload.split(":");
  if (!ivBase64 || !cipherBase64) {
    throw new Error("Encrypted body is not formatted correctly");
  }

  const key = await deriveKey(secret);
  const iv = base64ToBuffer(ivBase64);
  const cipherBytes = base64ToBuffer(cipherBase64);
  const plainBuffer = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipherBytes);

  return new TextDecoder().decode(plainBuffer);
}

export function formatAddress(value?: string, size = 4) {
  if (!value) return "";
  return `${value.slice(0, 2 + size)}…${value.slice(-size)}`;
}
