import type { Metadata } from 'next';
import Link from 'next/link';
import LandingPageClient from '@/components/landing/LandingPageClient';

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://klozet.es';

export const metadata: Metadata = {
  title: 'Klozet — Tu Armario Digital, Outfits e Inspo de Moda con IA',
  description:
    'Digitaliza tu ropa en segundos, combina prendas en el lienzo interactivo, planifica tus outfits y viajes en el calendario y pregúntale a Kloe, tu estilista IA.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Klozet — Tu Armario Digital con Estilista IA',
    description:
      'Digitaliza tu ropa real, crea outfits en segundos, planifica tu calendario de looks y descubre inspiración de moda.',
    url: SITE_URL,
    type: 'website',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Klozet — Tu armario digital con estilista IA',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Klozet — Tu Armario Digital con Estilista IA',
    description:
      'Digitaliza tu ropa real, crea outfits en segundos y pregúntale a Kloe qué ponerte hoy.',
    images: ['/og-image.png'],
  },
};

export default function LandingPage() {
  return (
    <>
      <LandingPageClient />

      {/* Semantic SSR mirror of the 5 interactive slides + footer links for crawlers & screen readers */}
      <section className="sr-only" aria-label="Resumen de Klozet y enlaces principales">
        <h2>Armario lleno, nada que ponerte</h2>
        <p>
          Organiza tu ropa real en un armario virtual inteligente, recorta prendas automáticamente
          y crea outfits cada mañana sin perder tiempo.
        </p>
        <h2>Toda tu ropa en un toque</h2>
        <p>
          Sube una foto de tus prendas: Klozet elimina el fondo al instante, detecta color,
          categoría y marca y guarda cada pieza lista para combinar.
        </p>
        <h2>¿Qué me pongo? Kloe te ayuda</h2>
        <p>
          Kloe es tu estilista personal con IA. Analiza tu armario real, el clima de tu ciudad o
          tu próximo viaje y te propone outfits completos con tu propia ropa.
        </p>
        <h2>Monta tu fit, listo para hoy</h2>
        <p>
          Combina prendas en el lienzo libre, guarda tus looks en el calendario diario, mantén tu
          racha de estilo y compártelo con la comunidad.
        </p>
        <nav aria-label="Navegación pública de Klozet">
          <Link href="/trends">Guías de estilo y tendencias</Link>
          <Link href="/about">Sobre Klozet</Link>
          <Link href="/contact">Contacto</Link>
          <Link href="/terms">Términos y condiciones</Link>
          <Link href="/privacy">Política de privacidad</Link>
          <Link href="/cookies">Política de cookies</Link>
        </nav>
      </section>
    </>
  );
}
