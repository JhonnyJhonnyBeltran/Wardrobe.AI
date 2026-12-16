'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Flag, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import { haptics } from '@/lib/haptic';
import { supabase } from '@/lib/supabase/client';
import { useModerationStore } from '@/store/moderationStore';
import { useTranslation } from '@/lib/i18n';

const REPORT_REASONS = [
  'Contenido inapropiado',
  'Spam o estafa',
  'Acoso o discurso de odio',
  'Suplantación o derechos de autor',
  'Otro',
];

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: 'post' | 'comment' | 'user';
  targetId: string;
  reportedUserId?: string;
  reportedUsername?: string;
  onReported?: () => void;
}

export function ReportModal({
  isOpen,
  onClose,
  targetType,
  targetId,
  reportedUserId,
  reportedUsername,
  onReported,
}: ReportModalProps) {
  const { tr } = useTranslation();
  const hidePost = useModerationStore((s) => s.hidePost);
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      try { haptics.tap(); } catch {}
      const { data: { session } } = await supabase.auth.getSession();

      const res = await fetch('/api/moderation/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          targetType,
          targetId,
          reportedUserId,
          reportedUsername,
          reason: selectedReason,
          details: details.trim(),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || 'No se pudo enviar el reporte.');
      }

      if (targetType === 'post') {
        hidePost(targetId);
      }

      try { haptics.success(); } catch {}
      toast.success(
        targetType === 'post'
          ? tr('Reporte enviado. Ya no verás esta publicación.')
          : tr('Reporte enviado correctamente.')
      );
      setDetails('');
      onClose();
      onReported?.();
    } catch (err: any) {
      try { haptics.error(); } catch {}
      toast.error(err?.message || tr('No se pudo enviar el reporte.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="report-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[10060] flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
        >
          <motion.div
            key="report-modal-card"
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[28px] bg-[var(--background)] border border-[var(--border-color)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center">
                  <Flag className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-[var(--foreground)]">
                  {tr('Reportar contenido')}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={tr('Cerrar')}
                className="w-8 h-8 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] flex items-center justify-center text-[var(--foreground-secondary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 pb-5 space-y-3">
              <div className="space-y-1.5">
                {REPORT_REASONS.map((reason) => {
                  const active = selectedReason === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => {
                        try { haptics.selection(); } catch {}
                        setSelectedReason(reason);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-2xl text-left text-xs sm:text-sm font-medium flex items-center justify-between border transition-all cursor-pointer ${
                        active
                          ? 'bg-[var(--brand-pink)]/10 border-[var(--brand-pink)] text-[var(--foreground)]'
                          : 'bg-[var(--background-secondary)] border-transparent text-[var(--foreground-secondary)] hover:text-[var(--foreground)]'
                      }`}
                    >
                      <span>{tr(reason)}</span>
                      {active && <Check className="w-4 h-4 text-[var(--brand-pink)] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={2}
                maxLength={400}
                placeholder={tr('Añade detalles (opcional)...')}
                className="w-full rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] px-3.5 py-2.5 text-xs sm:text-sm text-[var(--foreground)] placeholder:text-[var(--foreground-tertiary)] outline-none focus:border-[var(--brand-pink)] resize-none"
              />

              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="w-full h-11 rounded-full bg-red-500 hover:bg-red-600 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Flag className="w-4 h-4" />}
                <span>{submitting ? tr('Enviando...') : tr('Enviar reporte')}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
