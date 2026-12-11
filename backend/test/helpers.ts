import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'

export const api = () => request(app)

export async function resetDb() {
  await prisma.assignment.deleteMany()
  await prisma.customValue.deleteMany()
  await prisma.customField.deleteMany()
  await prisma.device.deleteMany()
  await prisma.category.deleteMany()
  await prisma.brand.deleteMany()
  await prisma.personnel.deleteMany()
  await prisma.department.deleteMany()
  await prisma.user.deleteMany()
}

// Creates the first admin through the setup endpoint and returns a logged-in agent.
export async function setupAdmin(username = 'admin', password = 'Sup3rSecret!') {
  await api().post('/api/setup').send({ name: 'Admin', username, password }).expect(201)
  const agent = request.agent(app)
  await agent.post('/api/auth/login').send({ username, password }).expect(200)
  return agent
}

