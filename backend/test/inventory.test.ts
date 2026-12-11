import { describe, it, expect, beforeEach } from 'vitest'
import { api, resetDb, setupAdmin } from './helpers'

beforeEach(resetDb)

async function createDevice(agent: Awaited<ReturnType<typeof setupAdmin>>) {
  const category = await agent.post('/api/categories').send({ name: 'Laptop' }).expect(201)
  const device = await agent
    .post('/api/devices')
    .send({ name: 'MacBook', serialNumber: 'SN-1', categoryId: category.body.id })
    .expect(201)
  return device.body
}

describe('devices and assignments', () => {
  it('assigns a device and exposes no personnel data on the public page', async () => {
    const admin = await setupAdmin()
    const device = await createDevice(admin)
    expect(device.qrCodeUrl).toMatch(/^data:image\/png;base64,/)

    const dept = await admin.post('/api/departments').send({ name: 'IT' }).expect(201)
    const person = await admin
      .post('/api/personnel')
      .send({ name: 'Ayşe Yılmaz', email: 'ayse@example.com', departmentId: dept.body.id })
      .expect(201)
    await admin.post('/api/assignments').send({ deviceId: device.id, personnelId: person.body.id }).expect(201)

    const pub = await api().get(`/api/public/devices/${device.id}`).expect(200)
    expect(pub.body.name).toBe('MacBook')
    expect(JSON.stringify(pub.body)).not.toContain('Ayşe')
    expect(JSON.stringify(pub.body)).not.toContain('ayse@example.com')
  })

  it('rejects a duplicate serial number', async () => {
    const admin = await setupAdmin()
    const device = await createDevice(admin)
    const dup = await admin
      .post('/api/devices')
      .send({ name: 'Other', serialNumber: 'SN-1', categoryId: device.categoryId })
    expect(dup.status).toBe(409)
  })
})

describe('backup', () => {
  it('downloads a valid SQLite snapshot and restores it', async () => {
    const admin = await setupAdmin()
    await createDevice(admin)

    const backup = await admin
      .get('/api/admin/backup/download')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => cb(null, Buffer.concat(chunks)))
      })
      .expect(200)
    const file = backup.body as Buffer
    expect(file.subarray(0, 15).toString('ascii')).toBe('SQLite format 3')

    // Change data, then restore the snapshot and see the change undone.
    const list = await admin.get('/api/devices').expect(200)
    const devices = Array.isArray(list.body) ? list.body : list.body.data ?? list.body.devices
    await admin.delete(`/api/devices/${devices[0].id}`).expect(200)

    await admin.post('/api/admin/backup/restore').attach('file', file, 'backup.db').expect(200)
    const after = await admin.get('/api/devices').expect(200)
    const restored = Array.isArray(after.body) ? after.body : after.body.data ?? after.body.devices
    expect(restored).toHaveLength(1)
  })

  it('rejects files that are not IMS databases', async () => {
    const admin = await setupAdmin()
    const res = await admin
      .post('/api/admin/backup/restore')
      .attach('file', Buffer.from('not a database at all'), 'x.db')
    expect(res.status).toBe(400)

    const fakeHeader = Buffer.concat([Buffer.from('SQLite format 3\0'), Buffer.alloc(200)])
    const res2 = await admin.post('/api/admin/backup/restore').attach('file', fakeHeader, 'x.db')
    expect(res2.status).toBe(400)
  })
})
