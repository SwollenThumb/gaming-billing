import QRCode from 'qrcode';

const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';

// 生成设备二维码URL
export function getDeviceQRUrl(qrToken) {
  return `${BASE_URL}/mobile/scan/${qrToken}`;
}

// 生成二维码图片 (Buffer)
export async function generateQRImage(qrToken) {
  const url = getDeviceQRUrl(qrToken);
  return QRCode.toBuffer(url, {
    width: 300,
    margin: 2,
    color: { dark: '#000000', light: '#ffffff' },
  });
}

// 生成二维码 Data URL (用于前端显示)
export async function generateQRDataUrl(qrToken) {
  const url = getDeviceQRUrl(qrToken);
  return QRCode.toDataURL(url, { width: 300, margin: 2 });
}
