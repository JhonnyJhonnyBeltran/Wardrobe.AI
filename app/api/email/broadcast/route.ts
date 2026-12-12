import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { sendNewVersionEmail, sendLegalUpdateEmail } from '@/lib/email/emailService';

export const dynamic = 'force-dynamic';

const ADMIN_EMAILS = new Set(['klozet.enterprise@gmail.com']);
const ADMIN_USERNAMES = new Set(['ethan']);

async function isAuthorizedAdmin(request: NextRequest): Promise<boolean> {
  const secret = process.env.ADMIN_BROADCAST_SECRET;
  const headerSecret = request.headers.get('x-admin-secret');
  if (secret && headerSecret && headerSecret === secret) {
    return true;
  }

  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    if (user.email && ADMIN_EMAILS.has(user.email.toLowerCase())) {
      return true;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.username && ADMIN_USERNAMES.has(String(profile.username).toLowerCase())) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * POST /api/email/broadcast
 * Dispatches Klozet Enterprise emails to all users (or a single `testEmail`):
 *
 * 1) New Version Release:
 * {
 *   "type": "release",
 *   "version": "1.1.0",
 *   "summary": "Opcional...",
 *   "changes": ["Cambio 1", "Cambio 2"],
 *   "testEmail": "opcional@correo.com"
 * }
 *
 * 2) Privacy Policy / Terms of Service Update:
 * {
 *   "type": "legal",
 *   "document": "privacy" | "terms" | "both",
 *   "summary": "Resumen breve...",
 *   "changes": ["Qué ha cambiado 1"],
 *   "additions": ["Qué hemos añadido 1"],
 *   "effectiveDate": "15 de enero de 2027",
 *   "testEmail": "opcional@correo.com"
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const allowed = await isAuthorizedAdmin(request);
    if (!allowed) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const type = body?.type as 'release' | 'legal';

    if (type !== 'release' && type !== 'legal') {
      return NextResponse.json(
        { error: 'Invalid type. Expected "release" or "legal".' },
        { status: 400 }
      );
    }

    if (type === 'release') {
      if (!body.version || !Array.isArray(body.changes) || body.changes.length === 0) {
        return NextResponse.json(
          { error: 'Release broadcast requires "version" and non-empty "changes" array.' },
          { status: 400 }
        );
      }
    }

    if (type === 'legal') {
      if (!body.summary || (!Array.isArray(body.changes) && !Array.isArray(body.additions))) {
        return NextResponse.json(
          { error: 'Legal broadcast requires "summary" and "changes" or "additions".' },
          { status: 400 }
        );
      }
    }

    const recipients: Array<{ email: string; name?: string }> = [];

    if (typeof body.testEmail === 'string' && body.testEmail.includes('@')) {
      recipients.push({ email: body.testEmail.trim(), name: body.testName || 'Ethan' });
    } else {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
      if (!supabaseUrl || !serviceKey) {
        return NextResponse.json(
          { error: 'SUPABASE_SERVICE_ROLE_KEY is required to list all users for full broadcast (or pass testEmail).' },
          { status: 500 }
        );
      }

      const admin = createAdminClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      let page = 1;
      const perPage = 200;
      while (true) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
        if (error) throw error;
        const users = data?.users || [];
        for (const u of users) {
          if (u.email) {
            recipients.push({
              email: u.email,
              name: (u.user_metadata?.full_name || u.user_metadata?.name || undefined) as string | undefined,
            });
          }
        }
        if (users.length < perPage) break;
        page++;
      }
    }

    let sent = 0;
    let failed = 0;

    for (const recipient of recipients) {
      const ok =
        type === 'release'
          ? await sendNewVersionEmail({
              to: recipient.email,
              name: recipient.name,
              version: String(body.version),
              summary: body.summary ? String(body.summary) : undefined,
              changes: body.changes.map(String),
              appUrl: body.appUrl ? String(body.appUrl) : undefined,
            })
          : await sendLegalUpdateEmail({
              to: recipient.email,
              name: recipient.name,
              document:
                body.document === 'privacy' || body.document === 'terms' || body.document === 'both'
                  ? body.document
                  : 'both',
              summary: String(body.summary),
              changes: Array.isArray(body.changes) ? body.changes.map(String) : [],
              additions: Array.isArray(body.additions) ? body.additions.map(String) : [],
              effectiveDate: body.effectiveDate ? String(body.effectiveDate) : undefined,
              appUrl: body.appUrl ? String(body.appUrl) : undefined,
            });

      if (ok) sent++;
      else failed++;
    }

    return NextResponse.json({
      success: true,
      type,
      totalRecipients: recipients.length,
      sent,
      failed,
    });
  } catch (err: any) {
    console.error('[API /api/email/broadcast] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Broadcast error' },
      { status: 500 }
    );
  }
}
