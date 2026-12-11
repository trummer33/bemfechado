import type { MetadataRoute } from 'next';

/** Manifesto do app instalável (PWA). Sem service worker: nada fica guardado em cache. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/dashboard',
    name: 'Bem Fechado',
    short_name: 'Bem Fechado',
    description: 'Orçamento com link, Pix e lembrete no WhatsApp. Orçou, recebeu, bem fechado.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'pt-BR',
    background_color: '#FAF7F2',
    theme_color: '#0E5A43',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}