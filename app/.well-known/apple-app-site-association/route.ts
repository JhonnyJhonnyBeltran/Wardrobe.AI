import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

/**
 * Apple Universal Links (AASA) manifest.
 * Hosted at https://klozet.es/.well-known/apple-app-site-association
 * Tells iOS to open https://klozet.es/... links directly inside the native Klozet app
 * when installed, and fall back to Safari automatically when not installed.
 */
export function GET() {
  const aasa = {
    applinks: {
      apps: [],
      details: [
        {
          appIDs: ['QH686PH7MM.es.klozet.app'],
          components: [
            { '/': '/closet*' },
            { '/': '/feed*' },
            { '/': '/profile*' },
            { '/': '/notifications*' },
            { '/': '/post/*' },
            { '/': '/outfit/*' },
            { '/': '/search*' },
            { '/': '/create*' },
          ],
        },
      ],
    },
  };

  return new NextResponse(JSON.stringify(aasa), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
