import QRCode from 'qrcode'
import os from 'os'

// First non-internal IPv4 address of this machine, or null.
export function getNetworkIP(): string | null {
  const interfaces = os.networkInterfaces()
  for (const name of Object.keys(interfaces)) {
    for (const iface of (interfaces[name] || [])) {
      if (iface.family === 'IPv4' && !iface.internal) return iface.address
    }
  }
  return null
}

export function getServerIP(): string {
  // If explicitly configured, use that
  if (process.env.PUBLIC_APP_URL) return process.env.PUBLIC_APP_URL

  const port = process.env.PUBLIC_APP_PORT || '3002'
  return `http://${getNetworkIP() || 'localhost'}:${port}`
}

export async function generateDeviceQR(deviceId: string): Promise<string> {
  const base = getServerIP()
  const url = `${base}/device/${deviceId}`
  return QRCode.toDataURL(url, {
    width: 300,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  })
}
