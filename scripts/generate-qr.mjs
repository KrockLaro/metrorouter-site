import QRCode from 'qrcode';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const out = path.join(ROOT, 'public', 'assets', 'qr.png');

await QRCode.toFile(out, 'https://metrorouter.ru/install/', {
  errorCorrectionLevel: 'M',
  width: 512,
  margin: 2,
  color: { dark: '#0F1115', light: '#FFFFFF' },
});
console.log('QR → public/assets/qr.png');