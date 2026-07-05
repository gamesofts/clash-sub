export function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.trim().replace(/-/g, "+").replace(/_/g, "/");
  if (!normalized || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error("Base64 内容无效");
  }

  const withoutPadding = normalized.replace(/=+$/, "");
  const padding = (4 - (withoutPadding.length % 4)) % 4;
  let binary: string;
  try {
    binary = atob(withoutPadding + "=".repeat(padding));
  } catch {
    throw new Error("Base64 内容无效");
  }

  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function decodeBase64Text(value: string): string {
  const bytes = decodeBase64Url(value);
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(
      bytes,
    );
  } catch {
    throw new Error("Base64 内容不是有效的 UTF-8 文本");
  }
}

export function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
