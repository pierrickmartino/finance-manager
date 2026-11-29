import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // `pg` uses Node built-ins; keep it out of the server bundle.
  serverExternalPackages: ['pg'],
  // Memoizes components at build time, so new code needn't write `useMemo`/`useCallback` by hand.
  reactCompiler: true,
  experimental: {
    // Bank files are uploaded through a server action. The service caps a file at 5 MB
    // (MAX_IMPORT_FILE_BYTES); this leaves room for the multipart overhead.
    serverActions: { bodySizeLimit: '6mb' },
  },
  // Dashboards and Widgets are gone (ADR-0023): their old links and bookmarks open Analytics,
  // except a Drill-down, which moved to /drill. Next carries the query string over on a redirect.
  async redirects() {
    return [
      { source: '/widgets/drill', destination: '/drill', permanent: true },
      { source: '/reports/drill', destination: '/drill', permanent: true },
      ...['/dashboards', '/widgets', '/reports'].flatMap((page) => [
        { source: page, destination: '/analytics', permanent: false },
        { source: `${page}/:path*`, destination: '/analytics', permanent: false },
      ]),
    ];
  },
};

export default nextConfig;
