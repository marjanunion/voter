/**
 * Browser WebAuthn (Touch ID / Face ID / Windows Hello) platform authenticator integration.
 * Gracefully degrades when running on hardware or browsers without a built-in biometric sensor.
 */

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(length);
  const bytes = new Uint8Array(buf);
  crypto.getRandomValues(bytes);
  return bytes;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBuffer(base64Url: string): ArrayBuffer {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = atob(padded);
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return buf;
}

export async function isPlatformBiometricAvailable(): Promise<boolean> {
  if (typeof window === 'undefined' || !('PublicKeyCredential' in window)) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerWebAuthnFingerprint(params: {
  userId: string;
  email: string;
  displayName: string;
}): Promise<{ ok: true; credentialId: string } | { ok: false; error: string }> {
  try {
    if (!window.PublicKeyCredential) {
      return { ok: false, error: 'Device WebAuthn biometrics are unavailable in this browser.' };
    }
    const challenge = randomBytes(32);
    const userIdBytes = new TextEncoder().encode(params.userId.slice(0, 64));
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'VeriVote Civic Election', id: window.location.hostname },
        user: {
          id: userIdBytes,
          name: params.email,
          displayName: params.displayName,
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 45000,
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'Fingerprint registration was canceled.' };
    }
    return { ok: true, credentialId: bufferToBase64Url(credential.rawId) };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to register device fingerprint.';
    return { ok: false, error: message };
  }
}

export async function verifyWebAuthnFingerprint(
  credentialId: string
): Promise<{ ok: true; score: number } | { ok: false; error: string }> {
  try {
    if (!window.PublicKeyCredential) {
      return { ok: false, error: 'Device WebAuthn biometrics are unavailable.' };
    }
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [
          {
            id: base64UrlToBuffer(credentialId),
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 45000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return { ok: false, error: 'Biometric verification was canceled.' };
    }
    return { ok: true, score: 99 };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Biometric verification failed.';
    return { ok: false, error: message };
  }
}
