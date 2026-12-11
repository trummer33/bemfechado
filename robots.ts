import type { MetadataRoute } from 'next';
import { URL_SITE } from '@/lib/site/marca';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Painel, API e links de orçamento de clientes não devem aparecer em buscadores.
        disallow: ['/dashboard', '/configuracoes', '/admin', '/api/', '/auth/', '/o/'],
      },
    ],
    sitemap: `${URL_SITE}/sitemap.xml`,
  };
}
