import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

// وضعیت‌هایی که هنوز نهایی نشده‌اند و باید استعلام شوند
const OPEN_STATUSES = ['submitted', 'under_review', 'approved'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // فقط زمان‌بند داخلی مجاز به اجرا است
  const provided = req.headers.get('x-cron-secret') || '';
  const { data: tokenRow } = await admin
    .from('system_job_tokens')
    .select('token')
    .eq('name', 'etax_auto_sync')
    .maybeSingle();
  if (!tokenRow?.token || provided !== tokenRow.token) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const apiKey = Deno.env.get('ETAX_API_KEY');
  const nowIso = new Date().toISOString();
  const summary: any[] = [];

  try {
    const { data: settingsRows, error: sErr } = await admin
      .from('etax_settings')
      .select('user_id, base_url, taxpayer_id, enabled, auto_sync, sync_interval_minutes, last_auto_sync_at')
      .eq('enabled', true)
      .eq('auto_sync', true);
    if (sErr) return json({ error: sErr.message }, 400);

    for (const s of settingsRows ?? []) {
      const interval = Math.max(15, Number(s.sync_interval_minutes) || 60);
      if (s.last_auto_sync_at) {
        const elapsed = (Date.now() - new Date(s.last_auto_sync_at).getTime()) / 60000;
        if (elapsed < interval) { summary.push({ user_id: s.user_id, skipped: 'not_due' }); continue; }
      }

      const baseUrl = (s.base_url || '').trim().replace(/\/$/, '');
      if (!baseUrl || !apiKey) {
        summary.push({ user_id: s.user_id, skipped: 'not_configured' });
        continue;
      }

      const { data: decls } = await admin
        .from('customs_declarations')
        .select('id, declaration_no, etax_ref_no, etax_status, etax_clearance_no, etax_cleared_at')
        .eq('user_id', s.user_id)
        .in('etax_status', OPEN_STATUSES)
        .limit(200);

      let changed = 0, checked = 0, failed = 0;

      for (const d of decls ?? []) {
        checked++;
        try {
          const resp = await fetch(
            `${baseUrl}/declarations/${encodeURIComponent(d.etax_ref_no || d.declaration_no)}`,
            { headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' } },
          );
          const text = await resp.text();
          if (!resp.ok) {
            failed++;
            await admin.from('etax_events').insert({
              user_id: s.user_id,
              declaration_id: d.id,
              status: d.etax_status,
              ref_no: d.etax_ref_no,
              source: 'auto',
              message: `استعلام خودکار ناموفق (${resp.status})`,
              payload: { status: resp.status, body: text.slice(0, 500) },
            });
            continue;
          }

          let payload: any = {};
          try { payload = JSON.parse(text); } catch { payload = { raw: text }; }

          const newStatus = String(payload.status || d.etax_status);
          const refNo = payload.reference_no || payload.ref_no || d.etax_ref_no || null;
          const clearanceNo = payload.clearance_no ?? d.etax_clearance_no ?? null;
          const clearedAt = payload.cleared_at ?? d.etax_cleared_at ?? null;

          const statusChanged =
            newStatus !== d.etax_status ||
            clearanceNo !== d.etax_clearance_no ||
            clearedAt !== d.etax_cleared_at;

          await admin.from('customs_declarations').update({
            etax_status: newStatus,
            etax_ref_no: refNo,
            etax_clearance_no: clearanceNo,
            etax_cleared_at: clearedAt,
            etax_last_message: payload.message ?? null,
            etax_synced_at: nowIso,
          }).eq('id', d.id);

          // تاریخچه فقط در صورت تغییر واقعی وضعیت ثبت می‌شود
          if (statusChanged) {
            changed++;
            await admin.from('etax_events').insert({
              user_id: s.user_id,
              declaration_id: d.id,
              status: newStatus,
              ref_no: refNo,
              source: 'auto',
              message: payload.message ?? 'به‌روزرسانی خودکار وضعیت از سرویس E-Tax',
              payload,
            });
          }
        } catch (e) {
          failed++;
          console.error('auto-sync declaration error', d.id, e);
        }
      }

      await admin.from('etax_settings')
        .update({ last_auto_sync_at: nowIso })
        .eq('user_id', s.user_id);

      summary.push({ user_id: s.user_id, checked, changed, failed });
    }

    return json({ ok: true, ran_at: nowIso, summary });
  } catch (e) {
    console.error('etax-auto-sync error:', e);
    return json({ error: e instanceof Error ? e.message : 'خطای نامشخص' }, 500);
  }
});
