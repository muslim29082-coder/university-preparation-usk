'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { createClient } from '@/lib/supabase'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState('')

  async function checkConnection() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
    if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) {
      setStatus('ตรวจสอบ URL และ Publishable Key ใน Vercel อีกครั้ง')
      return
    }
    setChecking(true)
    setError('')
    setStatus('กำลังตรวจการเชื่อมต่อ…')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10000)
    try {
      const response = await fetch(new URL('/auth/v1/settings', url), {
        headers: { apikey: key }, credentials: 'omit', cache: 'no-store',
        redirect: 'error', signal: controller.signal,
      })
      if (response.ok) {
        const settings = await response.json()
        setStatus(settings.external?.email === false
          ? 'เชื่อมต่อได้ แต่โปรเจกต์ปิดการเข้าสู่ระบบด้วยอีเมล'
          : 'เชื่อมต่อ Supabase ได้แล้ว ยังไม่ได้ทดสอบบัญชีหรือรหัสผ่าน')
      } else if ([401, 403].includes(response.status)) {
        setStatus('Supabase ปฏิเสธคำขอ ตรวจสอบว่า URL และ Publishable Key มาจากโปรเจกต์เดียวกัน')
      } else {
        setStatus('Supabase ตอบกลับ HTTP ' + response.status + ' ตรวจสอบสถานะโปรเจกต์ใน Dashboard')
      }
    } catch {
      setStatus('ติดต่อ Supabase ไม่สำเร็จ ลองเปลี่ยนเครือข่ายและตรวจสถานะโปรเจกต์ใน Dashboard')
    } finally {
      clearTimeout(timer)
      setChecking(false)
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (checking || loading) return
    setStatus('')

    setError('')
    setLoading(true)

    try {
      const supabase = createClient()

      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })

      if (loginError) {
        setError(loginError.message)
        return
      }

      if (!data.session) {
        setError(
          'Login succeeded, but no session was created. Please try again.'
        )
        return
      }

      // Give the browser a moment to persist the Supabase session.
      await new Promise((resolve) => setTimeout(resolve, 300))

      window.location.href = '/dashboard'
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="card">
          <div className="mb-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-2xl font-bold text-white shadow-glow">
              U
            </div>

            <h1 className="mt-5 text-2xl font-bold text-slate-950 dark:text-white">
              Welcome back
            </h1>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Sign in to your USK Preparation account
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label htmlFor="email" className="label">
                Email
              </label>

              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="field"
                disabled={loading}
              />
            </div>

            <div>
              <label htmlFor="password" className="label">
                Password
              </label>

              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                className="field"
                disabled={loading}
              />
            </div>

            {error && (
              <div className="alert-error" role="alert">
                {/load failed|failed to fetch|networkerror/i.test(error)
                  ? 'เชื่อมต่อระบบสมาชิกไม่สำเร็จ ลองกดตรวจการเชื่อมต่อด้านล่าง'
                  : error}
              </div>
            )}

            <button
              type="submit"
              className="btn-primary w-full"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          <button type="button" className="btn-secondary mt-3 w-full"
            disabled={checking || loading} onClick={checkConnection}>
            ตรวจการเชื่อมต่อ Supabase
          </button>
          <p className="mt-2 text-center text-sm" role="status">
            {status || 'ตรวจได้โดยไม่ต้องกรอกอีเมลหรือรหัสผ่าน'}
          </p>

          <div className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Don&apos;t have an account?{' '}
            <Link
              href="/register"
              className="font-bold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
            >
              Create account
            </Link>
          </div>

          <div className="mt-6 border-t border-slate-200 pt-6 text-center dark:border-slate-800">
            <Link
              href="/"
              className="text-sm font-semibold text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
            >
              ← Back to home
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}
