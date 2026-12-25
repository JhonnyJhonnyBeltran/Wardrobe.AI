import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Acceder a Klozet',
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
