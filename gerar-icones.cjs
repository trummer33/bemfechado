// Gera os ícones PNG do app instalável a partir dos SVGs da marca. Uso: node scripts/gerar-icones.cjs
// Fontes: app/icon.svg (cantos arredondados) e public/marca/bem-fechado-maskable.svg (fundo até a borda, símbolo na zona segura).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const raiz = path.join(__dirname, '..');
const icone = fs.readFileSync(path.join(raiz, 'app', 'icon.svg'));
const maskable = fs.readFileSync(path.join(raiz, 'public', 'marca', 'bem-fechado-maskable.svg'));

async function png(svg, tamanho, destino) {
  await sharp(svg, { density: 512 }).resize(tamanho, tamanho).png().toFile(path.join(raiz, destino));
  console.log('ok', destino);
}

(async () => {
  await png(icone, 192, 'public/icons/icon-192.png');
  await png(icone, 512, 'public/icons/icon-512.png');
  await png(maskable, 512, 'public/icons/icon-maskable-512.png');
  await png(maskable, 180, 'app/apple-icon.png');
})();
