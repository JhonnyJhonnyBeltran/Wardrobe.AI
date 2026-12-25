import type { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://klozet.es';

export const metadata: Metadata = {
  title: 'Sobre Nosotros — La Historia de Klozet',
  description: 'Conoce la historia detrás de Klozet: la red social de moda y armario virtual inteligente para organizar tu ropa y descubrir inspiración diaria.',
  alternates: {
    canonical: '/about',
  },
  openGraph: {
    title: 'Sobre Nosotros — La Historia de Klozet',
    description: 'De saltar entre Pinterest, Instagram y Zara a tener tu armario en el bolsillo. Conoce a los creadores de Klozet.',
    url: `${SITE_URL}/about`,
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Sobre Klozet' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sobre Nosotros — La Historia de Klozet',
    description: 'Conoce la historia detrás de Klozet: tu armario digital con estilista IA.',
    images: ['/og-image.png'],
  },
};

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: 'Sobre Klozet',
    url: `${SITE_URL}/about`,
    mainEntity: { '@id': `${SITE_URL}/#organization` },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {children}
    </>
  );
}
