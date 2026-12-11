'use client'
import { useState } from 'react'
import Link from 'next/link'
import api from '@/lib/api'
import { KeyRound } from 'lucide-react'

export default function ForgotPasswordPage() {
  const [username, setUsername] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/auth/forgot-password', { username })
      setSubmitted(true)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not request a reset code')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-slate-900 dark:bg-sky-600 rounded-xl mb-4">
            <KeyRound size={22} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Forgot Password</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">Enter your username to request a reset code</p>
        </div>

        {submitted ? (
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 space-y-2 text-sm text-amber-800 dark:text-amber-300">
              <p className="font-medium">If this account exists, a reset code (valid 15 min) has been written to the server log.</p>
              <p>
                For security the code is not shown here. Ask whoever runs the server to read it, for example with{' '}
                <code className="font-mono text-xs bg-amber-100 dark:bg-amber-900/50 px-1 rounded">docker compose logs backend</code>.
                Another admin can also reset your password from Settings → Users.
              </p>
            </div>
            <Link href={`/reset-password?username=${encodeURIComponent(username)}`}
              className="block w-full bg-slate-900 dark:bg-sky-600 text-white text-center rounded-xl py-2.5 text-sm font-medium hover:bg-slate-800 dark:hover:bg-sky-500 transition">
              Continue to Reset Password →
            </Link>
            <Link href="/login" className="block text-center text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition">
              Back to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            {error && (
              <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 rounded-xl px-4 py-3 text-sm">{error}</div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                placeholder="your-username"
                required
                autoComplete="username"
              />
            </div>
            <button type="submit" disabled={loading}
              className="w-full bg-slate-900 dark:bg-sky-600 text-white rounded-xl py-2.5 text-sm font-medium hover:bg-slate-800 dark:hover:bg-sky-500 transition disabled:opacity-50">
              {loading ? 'Requesting...' : 'Request Reset Code'}
            </button>
            <Link href="/login" className="block text-center text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition">
              Back to login
            </Link>
          </form>
        )}
      </div>
    </div>
  )
}
