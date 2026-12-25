import type { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://klozet.es';

export const metadata: Metadata = {
  title: 'Contacto y Soporte',
  description: '¿Tienes dudas, sugerencias o necesitas soporte en Klozet? Contacta directamente con nuestro equipo de atención al usuario.',
  alternates: {
    canonical: '/contact',
  },
  openGraph: {
    title: 'Contacto y Soporte | Klozet',
    description: 'Estamos aquí para ayudarte. Escríbenos sobre tu cuenta, sugerencias o colaboraciones.',
    url: `${SITE_URL}/contact`,
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Contacto Klozet' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Contacto y Soporte | Klozet',
    description: 'Contacta directamente con el equipo de soporte de Klozet.',
    images: ['/og-image.png'],
  },
};

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    name: 'Contacto y Soporte — Klozet',
    url: `${SITE_URL}/contact`,
    mainEntity: { '@id': `${SITE_URL}/#organization` },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {children}
    </>
  );
}
