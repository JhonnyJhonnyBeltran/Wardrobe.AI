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

function normalizePrivateKey(rawKey: string): string {
  let key = rawKey.trim();
  // Support base64-encoded .p8 files in env vars
  if (!key.includes('BEGIN PRIVATE KEY') && /^[A-Za-z0-9+/=\s]+$/.test(key) && key.length > 80) {
    try {
      const decoded = Buffer.from(key, 'base64').toString('utf8');
      if (decoded.includes('BEGIN PRIVATE KEY')) {
        key = decoded;
      }
    } catch {}
  }
  if (key.includes('\\n')) {
    key = key.replace(/\\n/g, '\n');
  }
  return key;
}

function getApnsJwt(): string | null {
  const keyId = (
    process.env.APPLE_APNS_KEY_ID ||
    process.env.APNS_KEY_ID ||
    ''
  ).trim();
  const teamId = (
    process.env.APPLE_APNS_TEAM_ID ||
    process.env.APNS_TEAM_ID ||
    'QH686PH7MM'
  ).trim();
  const rawP8 = (
    process.env.APPLE_APNS_P8_KEY ||
    process.env.APNS_PRIVATE_KEY ||
    process.env.APPLE_APNS_PRIVATE_KEY ||
    ''
  ).trim();

  if (!keyId || !teamId || !rawP8) {
    console.warn('[APNs] Missing APNs credentials (APPLE_APNS_KEY_ID / APPLE_APNS_P8_KEY)');
    return null;
  }

  const p8Key = normalizePrivateKey(rawP8);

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

function sendToHost(
  host: string,
  jwt: string,
  bundleId: string,
  deviceToken: string,
  bodyData: string
): Promise<{ ok: boolean; status?: number; reason?: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: { ok: boolean; status?: number; reason?: string }) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({ ok: false, reason: 'timeout' });
    }, 5000);

    try {
      const client = http2.connect(host);
      client.on('error', (err) => {
        clearTimeout(timer);
        console.warn(`[APNs] HTTP/2 connection error (${host}):`, err.message);
        finish({ ok: false, reason: err.message });
      });

      const req = client.request({
        ':method': 'POST',
        ':path': `/3/device/${deviceToken}`,
        authorization: `bearer ${jwt}`,
        'apns-topic': bundleId,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
      });

      let statusCode: number | undefined;
      let responseBody = '';

      req.on('response', (headers) => {
        statusCode = Number(headers[':status'] || 0);
      });

      req.setEncoding('utf8');
      req.on('data', (chunk) => {
        responseBody += chunk;
      });

      req.on('end', () => {
        clearTimeout(timer);
        try {
          client.close();
        } catch {}
        if (statusCode === 200) {
          finish({ ok: true, status: 200 });
        } else {
          let reason = responseBody;
          try {
            reason = JSON.parse(responseBody)?.reason || responseBody;
          } catch {}
          console.warn(
            `[APNs] Failed (${host}) status=${statusCode} reason=${reason} token=${deviceToken.slice(0, 10)}...`
          );
          finish({ ok: false, status: statusCode, reason });
        }
      });

      req.on('error', (err) => {
        clearTimeout(timer);
        try {
          client.close();
        } catch {}
        console.warn(`[APNs] Request error (${host}):`, err.message);
        finish({ ok: false, reason: err.message });
      });

      req.write(bodyData);
      req.end();
    } catch (e: any) {
      clearTimeout(timer);
      console.warn('[APNs] Execution error:', e?.message || e);
      finish({ ok: false, reason: e?.message });
    }
  });
}

/**
 * Sends an APNs push notification directly to an iOS device token via Apple's HTTP/2 API.
 * Automatically tries sandbox if production rejects with BadDeviceToken (handles debug + TestFlight seamlessly).
 */
export async function sendApnsNotification(deviceToken: string, payload: ApnsPayload): Promise<boolean> {
  const cleanToken = (deviceToken || '').trim();
  // Skip non-APNs tokens (e.g., web push https:// endpoints)
  if (!cleanToken || cleanToken.startsWith('http://') || cleanToken.startsWith('https://')) {
    return false;
  }

  const jwt = getApnsJwt();
  if (!jwt) {
    return false;
  }

  const bundleId = (process.env.APPLE_APNS_BUNDLE_ID || 'es.klozet.app').trim();
  const preferSandbox = process.env.APNS_USE_SANDBOX === 'true' || process.env.NODE_ENV !== 'production';
  const primaryHost = preferSandbox
    ? 'https://api.sandbox.push.apple.com'
    : 'https://api.push.apple.com';
  const fallbackHost = preferSandbox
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
      'mutable-content': 1,
    },
    url: payload.url || '/notifications',
    ...(payload.data || {}),
  });

  const first = await sendToHost(primaryHost, jwt, bundleId, cleanToken, bodyData);
  if (first.ok) return true;

  if (first.reason === 'BadDeviceToken' || first.reason === 'DeviceTokenNotForTopic') {
    const second = await sendToHost(fallbackHost, jwt, bundleId, cleanToken, bodyData);
    return second.ok;
  }

  return false;
}
