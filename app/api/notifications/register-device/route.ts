import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 
                   process.env.SUPABASE_SERVICE_KEY || 
                   process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key';

const adminClient = createAdminClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function POST(req: NextRequest) {
  try {
    let authUser: any = null;
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      authUser = user;
    } catch {}

    const body = await req.json().catch(() => ({}));
    const token = body.token?.trim();
    const platform = body.platform || 'ios';
    const userId = authUser?.id || body.userId;

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!token) {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 });
    }

    // Try inserting into device_tokens
    try {
      await adminClient
        .from('device_tokens')
        .upsert(
          {
            user_id: userId,
            token,
            platform,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,token' }
        );
    } catch {}

    // Fallback: also save to push_subscriptions
    try {
      await adminClient
        .from('push_subscriptions')
        .upsert(
          {
            user_id: userId,
            endpoint: token,
            platform,
            updated_at: new Date().toISOString(),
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
