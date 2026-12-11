/**
 * Reduz a foto no navegador antes de enviar para a leitura automática:
 * lado maior até 1600 px, JPEG, abaixo de ~3,5 MB. A foto original não sai do aparelho.
 */

export const LIMITE_ORIGINAL_BYTES = 20 * 1024 * 1024;
const LIMITE_ENVIO_BYTES = 3.5 * 1024 * 1024;

export class ErroImagem extends Error {}

async function carregar(file: File): Promise<{ fonte: CanvasImageSource; largura: number; altura: number; liberar: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { fonte: bmp, largura: bmp.width, altura: bmp.height, liberar: () => bmp.close() };
    } catch {
      // tenta pelo <img>
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error('decode'));
      i.src = url;
    });
    return { fonte: img, largura: img.naturalWidth, altura: img.naturalHeight, liberar: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new ErroImagem('Não consegui abrir essa imagem. Tente uma foto em JPG ou PNG.');
  }
}

export async function reduzirImagem(file: File, maxLado = 1600): Promise<string> {
  if (!file.type.startsWith('image/') && file.type !== '') throw new ErroImagem('Escolha uma foto ou print do orçamento.');
  if (file.size > LIMITE_ORIGINAL_BYTES) throw new ErroImagem('A foto passa de 20 MB. Escolha outra.');
  const img = await carregar(file);
  try {
    if (img.largura < 16 || img.altura < 16) throw new ErroImagem('A imagem é pequena demais para ler.');
    let lado = maxLado;
    let qualidade = 0.82;
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const escala = Math.min(1, lado / Math.max(img.largura, img.altura));
      const w = Math.max(1, Math.round(img.largura * escala));
      const h = Math.max(1, Math.round(img.altura * escala));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new ErroImagem('Seu navegador não conseguiu preparar a foto.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img.fonte, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', qualidade);
      canvas.width = 0;
      canvas.height = 0;
      if (dataUrl.length * 0.75 <= LIMITE_ENVIO_BYTES) return dataUrl;
      lado = Math.round(lado * 0.8);
      qualidade = Math.max(0.6, qualidade - 0.08);
    }
    throw new ErroImagem('A foto está grande demais. Tente outra.');
  } finally {
    img.liberar();
  }
}

/** Recorta no centro em quadrado e reduz para 512 px (WEBP, ou JPEG se o aparelho não tiver WEBP). */
export async function prepararLogoEmpresa(file: File, limiteBytes = 2 * 1024 * 1024): Promise<Blob> {
  const tipo = (file.type || '').toLowerCase();
  if (tipo && !tipo.startsWith('image/')) throw new ErroImagem('Use uma imagem PNG, JPG ou WEBP.');
  if (file.size > limiteBytes) throw new ErroImagem('A foto pode ter no máximo 2 MB.');
  const img = await carregar(file);
  try {
    const lado = Math.min(img.largura, img.altura);
    if (lado < 32) throw new ErroImagem('A imagem é pequena demais. Use uma foto mais nítida.');
    const sx = Math.floor((img.largura - lado) / 2);
    const sy = Math.floor((img.altura - lado) / 2);
    const dest = 512;
    const canvas = document.createElement('canvas');
    canvas.width = dest;
    canvas.height = dest;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ErroImagem('Seu navegador não conseguiu preparar a foto.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.fonte, sx, sy, lado, lado, 0, 0, dest, dest);

    const blobDe = (mime: string, qualidade: number) =>
      new Promise<Blob | null>((ok) => canvas.toBlob(ok, mime, qualidade));

    let blob = await blobDe('image/webp', 0.9);
    if (!blob || blob.size === 0) blob = await blobDe('image/jpeg', 0.9);
    canvas.width = 0;
    canvas.height = 0;
    if (!blob || blob.size === 0) throw new ErroImagem('Não consegui preparar essa imagem. Tente PNG ou JPG.');
    if (blob.size > limiteBytes) throw new ErroImagem('A foto ficou grande demais. Tente outra, mais simples.');
    return blob;
  } finally {
    img.liberar();
  }
}
