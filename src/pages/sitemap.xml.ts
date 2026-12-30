import type { APIRoute } from "astro";

const SITE_FALLBACK = "https://mukunda6751.github.io";

export const GET = (({ site }) => {
  const origin = (site?.toString() ?? SITE_FALLBACK).replace(/\/$/, "");
  const lastmod = new Date().toISOString().split("T")[0];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
}) satisfies APIRoute;
