import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAnonClient } from '@supabase/supabase-js';
import { sendContentReportEmail } from '@/lib/email/emailService';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zitsnkacbmkeqnkjasbr.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const targetType = body?.targetType;
    const targetId = typeof body?.targetId === 'string' ? body.targetId.trim() : '';
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    const details = typeof body?.details === 'string' ? body.details.trim().slice(0, 500) : '';
    const reportedUserId = typeof body?.reportedUserId === 'string' ? body.reportedUserId.trim() : undefined;
    const reportedUsername = typeof body?.reportedUsername === 'string' ? body.reportedUsername.trim() : undefined;

    if (!['post', 'comment', 'user'].includes(targetType) || !targetId || !reason) {
      return NextResponse.json({ error: 'Datos de reporte incompletos.' }, { status: 400 });
    }

    // Authenticate reporter
    let reporterUser: any = null;
    const serverSupabase = await createServerClient();
    try {
      const { data } = await serverSupabase.auth.getUser();
      if (data?.user) reporterUser = data.user;
    } catch {}

    const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
    if (!reporterUser && authHeader.toLowerCase().startsWith('bearer ') && supabaseAnonKey) {
      const token = authHeader.slice(7).trim();
      const tokenClient = createAnonClient(supabaseUrl, supabaseAnonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      try {
        const { data } = await tokenClient.auth.getUser(token);
        if (data?.user) reporterUser = data.user;
      } catch {}
    }

    if (!reporterUser) {
      return NextResponse.json({ error: 'Debes iniciar sesión para reportar contenido.' }, { status: 401 });
    }

    let reporterUsername: string | undefined;
    try {
      const { data: prof } = await serverSupabase
        .from('profiles')
        .select('username')
        .eq('id', reporterUser.id)
        .maybeSingle();
      reporterUsername = prof?.username || undefined;
    } catch {}

    // Best-effort DB insert if content_reports table exists
    try {
      await (serverSupabase.from('content_reports') as any).insert({
        reporter_id: reporterUser.id,
        target_type: targetType,
        target_id: targetId,
        reported_user_id: reportedUserId || null,
        reason,
        details: details || null,
      });
    } catch {
      // Optional table — email delivery is the primary moderation alert
    }

    // Send moderation report email directly to klozet.enterprise@gmail.com
    await sendContentReportEmail({
      reporterId: reporterUser.id,
      reporterEmail: reporterUser.email,
      reporterUsername,
      targetType,
      targetId,
      reportedUserId,
      reportedUsername,
      reason,
      details,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[ModerationReport] Error:', err);
    return NextResponse.json({ error: 'No se pudo procesar el reporte.' }, { status: 500 });
  }
}
