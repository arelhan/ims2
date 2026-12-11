import 'dotenv/config'
import { config } from './lib/config'
import app from './app'
import { getNetworkIP } from './lib/qr'

app.listen(config.port, '0.0.0.0', () => {
  const ip = getNetworkIP()
  console.log('')
  console.log('  ▲ IMS Backend')
  console.log('')
  console.log(`  - Local:   http://localhost:${config.port}`)
  if (ip) console.log(`  - Network: http://${ip}:${config.port}`)
  console.log('')
})
