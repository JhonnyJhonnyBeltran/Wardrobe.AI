import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedServerClients } from '@/lib/server/notificationDispatch';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { client, userClient, user } = await getAuthenticatedServerClients(req);

    const body = await req.json().catch(() => ({}));
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const platform = typeof body.platform === 'string' ? body.platform : 'ios';
    const userId = user?.id || (typeof body.userId === 'string' ? body.userId.trim() : '');

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!token) {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();

    // 1. Primary resilient persistence: profiles.notification_preferences.apns_tokens
    // Works with authenticated userClient (RLS auth.uid() = id) and is readable by server without service role key
    const profileClient = user && user.id === userId ? userClient : client;
    try {
      const { data: currentProfile } = await profileClient
        .from('profiles')
        .select('notification_preferences')
        .eq('id', userId)
        .maybeSingle();

      const existingPrefs =
        currentProfile?.notification_preferences &&
        typeof currentProfile.notification_preferences === 'object'
          ? currentProfile.notification_preferences
          : {};

      const prevTokens: Array<{ token: string; platform: string; updatedAt: string }> =
        Array.isArray(existingPrefs.apns_tokens) ? existingPrefs.apns_tokens : [];

      const deduped = [
        { token, platform, updatedAt: nowIso },
        ...prevTokens.filter((entry) => entry && entry.token && entry.token !== token),
      ].slice(0, 6);

      await profileClient
        .from('profiles')
        .update({
          notification_preferences: {
            ...existingPrefs,
            apns_tokens: deduped,
          },
          updated_at: nowIso,
        })
        .eq('id', userId);
    } catch (profErr) {
      console.warn('[API /api/notifications/register-device] profile token save notice:', profErr);
    }

    // 2. Also upsert into device_tokens if table exists
    try {
      await client
        .from('device_tokens')
        .upsert(
          {
            user_id: userId,
            token,
            platform,
            updated_at: nowIso,
          },
          { onConflict: 'user_id,token' }
        );
    } catch {}

    // 3. Also upsert into push_subscriptions if table exists
    try {
      await client
        .from('push_subscriptions')
        .upsert(
          {
            user_id: userId,
            endpoint: token,
            platform,
            updated_at: nowIso,
          },
          { onConflict: 'endpoint' }
        );
    } catch {}

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[API /api/notifications/register-device] Error:', err);
    return NextResponse.json({ error: err?.message || 'Server error' }, { status: 500 });
  }
}
