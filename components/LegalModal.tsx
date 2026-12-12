'use client';

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Shield, Scale } from 'lucide-react';

export type LegalDocumentType = 'privacy' | 'terms' | null;

interface LegalModalProps {
  type: LegalDocumentType;
  onClose: () => void;
}

export default function LegalModal({ type, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!type) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [type, onClose]);

  const isPrivacy = type === 'privacy';

  return (
    <AnimatePresence>
      {type && (
        <div className="fixed inset-0 z-[7200] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 14 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 8 }}
            transition={{ type: 'spring', damping: 26, stiffness: 360 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-lg max-h-[84dvh] flex flex-col bg-[var(--card-bg)] rounded-3xl border border-[var(--border-color)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-color)]/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] flex items-center justify-center shrink-0">
                  {isPrivacy ? <Shield className="w-4.5 h-4.5" /> : <Scale className="w-4.5 h-4.5" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[var(--foreground)] tracking-tight truncate">
                    {isPrivacy ? 'Política de Privacidad' : 'Términos de Servicio'}
                  </h3>
                  <p className="text-[11px] text-[var(--foreground-tertiary)]">
                    {isPrivacy ? 'RGPD & LOPDGDD · Versión 2.4' : 'Condiciones de Uso · Versión 2.2'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:text-[var(--foreground)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 text-xs sm:text-[13px] leading-relaxed text-[var(--foreground-secondary)] space-y-5">
              {isPrivacy ? (
                <>
                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">1. Responsable del Tratamiento</h4>
                    <p>
                      El responsable del tratamiento de los datos recabados a través de la plataforma web y móvil Klozet (&quot;Klozet&quot; o el &quot;Servicio&quot;) es el equipo titular de Klozet con sede en España (correo de contacto:{' '}
                      <a href="mailto:klozet.enterprise@gmail.com" className="text-[var(--foreground)] font-medium underline">
                        klozet.enterprise@gmail.com
                      </a>
                      ).
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">2. Datos Recabados y Finalidad</h4>
                    <ul className="list-disc pl-4 space-y-1.5">
                      <li><strong>Identificación y Cuenta:</strong> Correo electrónico, nombre de usuario y credenciales cifradas para autenticación y gestión de perfil.</li>
                      <li><strong>Fotografías de Prendas y Armario:</strong> Imágenes subidas voluntariamente para digitalización, etiquetado y creación de outfits.</li>
                      <li><strong>Preferencias de Estilo y Colorimetría:</strong> Respuestas del cuestionario de bienvenida utilizadas exclusivamente para personalizar las sugerencias de Kloe.</li>
                      <li><strong>Ubicación (opcional):</strong> Coordenadas GPS aproximadas únicamente cuando activas la ubicación para mostrar el clima local en tu calendario y widget.</li>
                      <li><strong>Datos Técnicos:</strong> Datos mínimos de sesión y dispositivo para estabilidad y seguridad.</li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">3. Base Jurídica del Tratamiento</h4>
                    <p>
                      La base legal es la ejecución de la relación contractual (Términos de Servicio) para prestar las funciones del armario virtual y la red social, así como tu consentimiento explícito para funciones opcionales como notificaciones push o ubicación GPS.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">4. Proveedores Encargados del Tratamiento</h4>
                    <p>
                      Klozet no vende datos personales a terceros. Solo trabajamos con proveedores de infraestructura auditados:
                    </p>
                    <ul className="list-disc pl-4 space-y-1.5">
                      <li><strong>Supabase Inc.:</strong> Base de datos, autenticación y almacenamiento cifrado.</li>
                      <li><strong>Stripe Inc. / Apple App Store:</strong> Gestión segura de suscripciones y pagos.</li>
                      <li><strong>Google Cloud (Gemini API):</strong> Análisis visual de prendas y estilismo con Kloe, sin retención para entrenamiento de modelos de terceros.</li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">5. Derechos del Usuario (ARCO-POL)</h4>
                    <p>
                      Conforme al RGPD y la LOPDGDD tienes derecho de acceso, rectificación, supresión (&quot;Derecho al Olvido&quot;), limitación y portabilidad. Puedes eliminar tu cuenta en cualquier momento desde Ajustes o escribiendo a{' '}
                      <a href="mailto:soporte@klozet.es" className="text-[var(--foreground)] font-medium underline">
                        soporte@klozet.es
                      </a>
                      .
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">6. Conservación de los Datos</h4>
                    <p>
                      Tus datos se conservan mientras mantengas tu cuenta activa. Al solicitar la eliminación de tu cuenta, se suprimen de forma irrevocable en un plazo máximo de 30 días, salvo obligaciones legales aplicables.
                    </p>
                  </section>
                </>
              ) : (
                <>
                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">1. Aceptación y Objeto del Servicio</h4>
                    <p>
                      El acceso y uso de Klozet (klozet.es y sus aplicaciones móviles) implica la aceptación plena de estos Términos de Servicio. Klozet ofrece un armario virtual, red social de moda y asistencia de estilismo con Kloe.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">2. Registro, Cuenta y Seguridad</h4>
                    <ul className="list-disc pl-4 space-y-1.5">
                      <li>Aportar información verídica y mantener actualizado tu correo electrónico.</li>
                      <li>Custodiar tus credenciales de acceso y ser responsable de la actividad de tu cuenta.</li>
                      <li>Tener al menos 14 años o contar con consentimiento de tus tutores legales.</li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">3. Propiedad Intelectual y Contenido</h4>
                    <p>
                      Conservas en todo momento la titularidad sobre tus fotografías, outfits y comentarios. Al publicar contenido de forma pública, otorgas a Klozet una licencia no exclusiva y gratuita para mostrarlo dentro de la plataforma. El código, diseño, logotipos y marca Klozet son propiedad exclusiva de sus creadores.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">4. Normas de Convivencia</h4>
                    <p>
                      Queda prohibido publicar contenido ofensivo, violento, con desnudez explícita o que vulnere la intimidad de terceros, acosar a otros usuarios, suplantar identidades o extraer datos de forma automatizada. Klozet podrá retirar contenido infractor y suspender cuentas que incumplan estas normas.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">5. Suscripciones Premium y Cancelación</h4>
                    <ul className="list-disc pl-4 space-y-1.5">
                      <li><strong>Renovación Automática:</strong> Las suscripciones mensuales o anuales se renuevan automáticamente salvo cancelación previa a la fecha de cobro.</li>
                      <li><strong>Cancelación:</strong> Puedes cancelar en cualquier momento desde Ajustes (Stripe o suscripciones de Apple ID / Google Play), manteniendo acceso hasta el fin del periodo abonado.</li>
                      <li><strong>Suscripciones Permanentes:</strong> Las membresías permanentes concedidas por Klozet no tienen cobros ni renovaciones periódicas.</li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">6. Limitación de Responsabilidad y Legislación</h4>
                    <p>
                      Klozet se presta &quot;tal cual&quot; y &quot;según disponibilidad&quot;. Estas condiciones se rigen por la legislación española y los Juzgados y Tribunales competentes conforme a la normativa de protección de consumidores.
                    </p>
                  </section>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-[var(--border-color)]/70 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-full bg-[var(--background-secondary)] text-[var(--foreground)] text-xs font-bold hover:bg-[var(--border-color)] transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
