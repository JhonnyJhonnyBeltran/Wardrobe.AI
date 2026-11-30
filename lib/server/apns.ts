import http2 from 'node:http2';
import crypto from 'node:crypto';

export interface ApnsPayload {
  title: string;
  body: string;
  sound?: string;
  badge?: number;
  url?: string;
  data?: Record<string, any>;
}

let cachedJwtToken: string | null = null;
let cachedJwtExpiry: number = 0;

function getApnsJwt(): string | null {
  const keyId = process.env.APPLE_APNS_KEY_ID;
  const teamId = process.env.APPLE_APNS_TEAM_ID || 'QH686PH7MM';
  let p8Key = process.env.APPLE_APNS_P8_KEY;

  if (!keyId || !teamId || !p8Key) {
    return null;
  }

  // Handle newlines in env vars if escaped
  if (p8Key.includes('\\n')) {
    p8Key = p8Key.replace(/\\n/g, '\n');
  }

  const now = Math.floor(Date.now() / 1000);
  if (cachedJwtToken && now < cachedJwtExpiry - 120) {
    return cachedJwtToken;
  }

  try {
    const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: keyId })).toString('base64url');
    const claims = Buffer.from(JSON.stringify({ iss: teamId, iat: now })).toString('base64url');
    const unsignedToken = `${header}.${claims}`;

    const signer = crypto.createSign('SHA256');
    signer.update(unsignedToken);
    const signature = signer.sign(p8Key, 'base64url');

    cachedJwtToken = `${unsignedToken}.${signature}`;
    cachedJwtExpiry = now + 3000; // 50 mins
    return cachedJwtToken;
  } catch (err) {
    console.warn('[APNs] Error signing JWT token:', err);
    return null;
  }
}

/**
 * Sends an APNs push notification directly to an iOS device token via Apple's HTTP/2 API.
 */
export async function sendApnsNotification(deviceToken: string, payload: ApnsPayload): Promise<boolean> {
  const jwt = getApnsJwt();
  if (!jwt) {
    return false;
  }

  const bundleId = process.env.APPLE_APNS_BUNDLE_ID || 'es.klozet.app';
  const isProduction = process.env.NODE_ENV === 'production' && !process.env.APNS_USE_SANDBOX;
  const host = isProduction
    ? 'https://api.push.apple.com'
    : 'https://api.sandbox.push.apple.com';

  const bodyData = JSON.stringify({
    aps: {
      alert: {
        title: payload.title,
        body: payload.body,
      },
      sound: payload.sound || 'default',
      badge: payload.badge ?? 1,
    },
    url: payload.url || '/notifications',
    ...(payload.data || {}),
  });

  return new Promise<boolean>((resolve) => {
    try {
      const client = http2.connect(host);
      client.on('error', (err) => {
        console.warn('[APNs] HTTP/2 connection error:', err);
        resolve(false);
      });

      const req = client.request({
        ':method': 'POST',
        ':path': `/3/device/${deviceToken}`,
        'authorization': `bearer ${jwt}`,
        'apns-topic': bundleId,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
      });

      req.on('response', (headers) => {
        const status = headers[':status'];
        if (status === 200) {
          resolve(true);
        } else {
          console.warn(`[APNs] Response status ${status} for token ${deviceToken.slice(0, 8)}...`);
          resolve(false);
        }
      });

      req.on('error', (err) => {
        console.warn('[APNs] Request error:', err);
        resolve(false);
      });

      req.write(bodyData);
      req.end();

      req.on('close', () => {
        client.close();
      });
    } catch (e) {
      console.warn('[APNs] Execution error:', e);
      resolve(false);
    }
  });
}
