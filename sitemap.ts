import type { MetadataRoute } from 'next';
import { PRESTADORES, RAMOS_SITE } from '@/lib/site/conteudo';
import { URL_SITE } from '@/lib/site/marca';

export default function sitemap(): MetadataRoute.Sitemap {
  const atualizado = new Date('2026-12-05T12:00:00-04:00');
  const rotas: { caminho: string; prioridade: number }[] = [
    { caminho: '', prioridade: 1 },
    { caminho: '/recursos', prioridade: 0.9 },
    { caminho: '/precos', prioridade: 0.9 },
    { caminho: '/para-quem', prioridade: 0.8 },
    { caminho: `/para-quem/${PRESTADORES.slug}`, prioridade: 0.7 },
    ...RAMOS_SITE.map((r) => ({ caminho: `/para-quem/${r.slug}`, prioridade: 0.7 })),
    { caminho: '/ajuda', prioridade: 0.6 },
    { caminho: '/sobre', prioridade: 0.5 },
    { caminho: '/privacidade', prioridade: 0.3 },
    { caminho: '/termos', prioridade: 0.3 },
  ];
  return rotas.map((r) => ({
    url: `${URL_SITE}${r.caminho}`,
    lastModified: atualizado,
    changeFrequency: 'monthly',
    priority: r.prioridade,
  }));
}
