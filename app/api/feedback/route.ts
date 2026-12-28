import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import crypto from 'crypto';

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const LOCAL_FEEDBACK_FILE = path.join(process.cwd(), 'data', 'local_feedback.json');
const KLOZET_SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'soporte@klozet.es';
const KLOZET_ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'klozet.enterprise@gmail.com';

function saveToLocalFallback(feedbackItem: any) {
  try {
    const dir = path.dirname(LOCAL_FEEDBACK_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    let items = [];
    if (fs.existsSync(LOCAL_FEEDBACK_FILE)) {
      const content = fs.readFileSync(LOCAL_FEEDBACK_FILE, 'utf-8');
      items = JSON.parse(content || '[]');
    }
    items.unshift(feedbackItem);
    fs.writeFileSync(LOCAL_FEEDBACK_FILE, JSON.stringify(items, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[FeedbackAPI] Could not save to local file fallback:', err);
  }
}

/**
 * Creates email transporter based on available environment variables:
 * - SMTP (host, port, user, pass)
 * - Gmail App Password (GMAIL_USER, GMAIL_APP_PASSWORD)
 */
function createTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER || process.env.GMAIL_USER || 'klozet.enterprise@gmail.com';
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD;

  if (!pass) return null;

  if (host) {
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
  }

  // Default to Gmail service if user/pass present
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass }
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { category, message, username, metadata } = body;

    if (!message || typeof message !== 'string' || message.trim().length < 3 || message.trim().length > 2000) {
      return NextResponse.json({ error: 'El mensaje es obligatorio (3-2000 caracteres)' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user: authUser } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    const verifiedUserId = authUser?.id || null;
    const verifiedEmail = authUser?.email || null;
    const safeCategory = typeof category === 'string' ? category.trim().slice(0, 60) : 'bug';

    const feedbackRecord = {
      id: `fb_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      user_id: verifiedUserId,
      username: typeof username === 'string' ? username.trim().slice(0, 60) : null,
      email: verifiedEmail,
      category: safeCategory,
      message: message.trim(),
      metadata: metadata && typeof metadata === 'object' ? metadata : {},
      status: 'pending',
      created_at: new Date().toISOString()
    };

    // 1. Save to local JSON archive
    saveToLocalFallback(feedbackRecord);

    // 2. Save to Supabase database using service-role client when available (bypasses RLS for anonymous/expired reports)
    try {
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (serviceKey && supabaseUrl) {
        const { createClient: createAdminClient } = await import('@supabase/supabase-js');
        const admin = createAdminClient(supabaseUrl, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { error: dbErr } = await admin.from('user_feedback').insert([feedbackRecord]);
        if (dbErr) console.error('[FeedbackAPI] Admin DB insert error:', dbErr);
      } else {
        const { error: dbErr } = await supabase.from('user_feedback').insert([feedbackRecord]);
        if (dbErr) console.error('[FeedbackAPI] DB insert error:', dbErr);
      }
    } catch (dbErr) {
      console.error('[FeedbackAPI] DB insert exception:', dbErr);
    }

    // 3. Automated Email Dispatch (skip email noise for silent auto_crash telemetry; it stays in DB)
    const transporter = safeCategory === 'auto_crash' ? null : createTransporter();
    let emailSent = false;

    const confirmationText = `Hola,\n\nHemos recibido tu reporte. Nuestro equipo ya está trabajando duro para solucionarlo.\n\nMuchas gracias por seguir ayudando a la aplicación a crecer.\n\nAtentamente,\nEl equipo de Klozet\n${KLOZET_SUPPORT_EMAIL}`;

    const confirmationHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111113; line-height: 1.6;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h2 style="color: #FF66C4; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Klozet</h2>
          <p style="color: #666; font-size: 13px; margin: 4px 0 0 0;">Soporte y Asistencia</p>
        </div>
        <div style="background-color: #f9f9fa; border: 1px solid #eaeaea; border-radius: 16px; padding: 24px; margin-bottom: 24px;">
          <p style="font-size: 15px; margin-top: 0;">Hola,</p>
          <p style="font-size: 15px; font-weight: 600; color: #111113;">
            Hemos recibido tu reporte. Nuestro equipo ya está trabajando duro para solucionarlo.
          </p>
          <p style="font-size: 14px; color: #555;">
            Muchas gracias por seguir ayudando a la aplicación a crecer. Si necesitamos algún dato adicional sobre lo sucedido, te responderemos directamente a este correo.
          </p>
          <div style="margin-top: 20px; padding: 12px 16px; background: #ffffff; border-radius: 10px; border-left: 3px solid #FF66C4; font-size: 13px; color: #666;">
            <strong>Categoría:</strong> ${escapeHtml(safeCategory)}<br/>
            <strong>Mensaje:</strong> "${escapeHtml(message.trim())}"
          </div>
        </div>
        <p style="font-size: 13px; color: #888; text-align: center; margin: 0;">
          El equipo de Klozet · <a href="https://klozet.es" style="color: #FF66C4; text-decoration: none;">klozet.es</a>
        </p>
      </div>
    `;

    if (transporter) {
      try {
        // Send auto-reply ONLY to the authenticated user's verified email (prevents open relay)
        if (verifiedEmail && verifiedEmail.includes('@')) {
          await transporter.sendMail({
            from: `"Klozet Soporte" <${KLOZET_SUPPORT_EMAIL}>`,
            to: verifiedEmail,
            replyTo: KLOZET_SUPPORT_EMAIL,
            subject: 'Hemos recibido tu reporte - Klozet',
            text: confirmationText,
            html: confirmationHtml,
          });
          emailSent = true;
        }

        // Forward to Klozet admin team
        await transporter.sendMail({
          from: `"Klozet Feedback Bot" <${KLOZET_SUPPORT_EMAIL}>`,
          to: KLOZET_ADMIN_EMAIL,
          subject: `[Reporte Klozet] ${safeCategory}: ${feedbackRecord.username || verifiedEmail || 'Usuario'}`,
          text: `Nuevo reporte recibido:\n\nUsuario: ${feedbackRecord.username || 'N/A'}\nEmail: ${verifiedEmail || 'N/A'}\nCategoría: ${safeCategory}\nMensaje: ${message.trim()}\nMetadata: ${JSON.stringify(feedbackRecord.metadata, null, 2)}`
        });
      } catch (mailErr) {
        console.warn('[FeedbackAPI] Mail send notice:', mailErr);
      }
    } else {
      console.log('[FeedbackAPI] SMTP not configured. Feedback recorded in database and local archive.');
    }

    return NextResponse.json({
      success: true,
      item: feedbackRecord,
      emailSent,
      confirmationMessage: 'Hemos recibido tu reporte. Nuestro equipo está trabajando duro para solucionarlo. Muchas gracias por seguir ayudando a la aplicación a crecer.'
    });
  } catch (err: any) {
    console.error('[FeedbackAPI] Error:', err);
    return NextResponse.json({ error: 'Error procesando el reporte' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    // Strictly admin-only: require x-admin-secret OR authenticated ADMIN_EMAIL session
    const adminSecret = process.env.ADMIN_API_SECRET || process.env.CRON_SECRET || '';
    const providedSecret = request.headers.get('x-admin-secret') || '';
    let isAdmin = false;
    if (adminSecret && providedSecret) {
      const a = Buffer.from(adminSecret, 'utf8');
      const b = Buffer.from(providedSecret, 'utf8');
      isAdmin = a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    if (!isAdmin) {
      const supabaseAuth = await createClient();
      const { data: { user } } = await supabaseAuth.auth.getUser().catch(() => ({ data: { user: null } }));
      if (user?.email?.toLowerCase() === KLOZET_ADMIN_EMAIL.toLowerCase()) {
        isAdmin = true;
      }
    }
    if (!isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const status = searchParams.get('status');

    let items: any[] = [];

    // Try Supabase first with service-role client (required by RLS policy)
    try {
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      let dbClient: any = await createClient();
      if (serviceKey && supabaseUrl) {
        const { createClient: createAdminClient } = await import('@supabase/supabase-js');
        dbClient = createAdminClient(supabaseUrl, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
      }
      let query = dbClient.from('user_feedback').select('*').order('created_at', { ascending: false });
      if (category) query = query.eq('category', category);
      if (status) query = query.eq('status', status);

      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        items = data;
      }
    } catch (dbErr) {
      console.warn('[FeedbackAPI] DB query notice, reading local fallback');
    }

    // Merge or fallback to local JSON file
    if (fs.existsSync(LOCAL_FEEDBACK_FILE)) {
      try {
        const localContent = fs.readFileSync(LOCAL_FEEDBACK_FILE, 'utf-8');
        const localItems = JSON.parse(localContent || '[]');
        if (items.length === 0) {
          items = localItems;
        } else {
          const existingIds = new Set(items.map(i => i.id));
          for (const li of localItems) {
            if (!existingIds.has(li.id)) {
              items.push(li);
            }
          }
        }
      } catch (fileErr) {
        console.warn('[FeedbackAPI] Could not read local file fallback');
      }
    }

    return NextResponse.json({ items });
  } catch (err: any) {
    console.error('[FeedbackAPI] Error fetching feedback:', err);
    return NextResponse.json({ error: 'Error obteniendo feedback' }, { status: 500 });
  }
}
