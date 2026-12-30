import { locales, routes, locale } from '../data/siteContent';
import type { APIRoute } from 'astro';
export const GET: APIRoute = ({ site }) =>
  new Response(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      locales
        .flatMap((lang) =>
          routes.map(
            (route) => '<url><loc>' + new URL(locale(lang).path(route), site).href + '</loc></url>',
          ),
        )
        .join('') +
      '</urlset>',
    { headers: { 'Content-Type': 'application/xml' } },
  );
