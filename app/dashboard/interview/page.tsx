'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'

const questions = {
  th: ['ทำไมคุณจึงอยากเป็นแพทย์ที่ USK?', 'คุณจะปรับตัวกับการเรียนที่อินโดนีเซียอย่างไร?', 'เล่าเหตุการณ์ที่คุณรับฟังคนที่เห็นต่าง', 'ถ้าเพื่อนเปิดเผยข้อมูลผู้ป่วย คุณจะรับมืออย่างไร?', 'คุณอยากนำความรู้ทางการแพทย์กลับมาช่วยชุมชนอย่างไร?'],
  en: ['Why do you want to study medicine at USK?', 'How will you adapt to life in Indonesia?', 'Tell us about a time you learned from a mistake.', 'How would you protect patient privacy?', 'How do you plan to serve your community?'],
  id: ['Mengapa Anda ingin belajar kedokteran di USK?', 'Bagaimana Anda akan beradaptasi di Indonesia?', 'Ceritakan pengalaman belajar dari kesalahan.', 'Bagaimana Anda menjaga kerahasiaan pasien?', 'Bagaimana Anda ingin membantu masyarakat?']
}
type Lang = keyof typeof questions
type Metrics = { seconds: number; audible: number; pauses: number; movement: number | null }
type Active = { stream: MediaStream; context?: AudioContext; timer?: ReturnType<typeof setInterval>; recorder?: MediaRecorder; chunks: Blob[]; started: number; samples: number; audible: number; pauses: number; quiet: number; frames: number; movement: number; previous?: Uint8ClampedArray }
const blank: Metrics = { seconds: 0, audible: 0, pauses: 0, movement: null }

export default function InterviewRoom() {
  const router = useRouter()
  const video = useRef<HTMLVideoElement>(null)
  const active = useRef<Active | null>(null)
  const mounted = useRef(false)
  const clipRef = useRef('')
  const generation = useRef(0)
  const request = useRef<AbortController | null>(null)
  const [ready, setReady] = useState(false)
  const [language, setLanguage] = useState<Lang>('th')
  const [index, setIndex] = useState(0)
  const [camera, setCamera] = useState(true)
  const [microphone, setMicrophone] = useState(true)
  const [record, setRecord] = useState(false)
  const [running, setRunning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [metrics, setMetrics] = useState<Metrics>(blank)
  const [answer, setAnswer] = useState('')
  const [consent, setConsent] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [clip, setClip] = useState('')
  const [level, setLevel] = useState(0)
  const [sent, setSent] = useState(false)
  const question = questions[language][index]

  function release(a: Active) {
    clearInterval(a.timer)
    if (a.recorder?.state === 'recording') a.recorder.stop()
    a.stream.getTracks().forEach(track => track.stop())
    if (a.context) void a.context.close().catch(() => {})
  }
  useEffect(() => {
    mounted.current = true
    createClient().auth.getUser().then(({ data, error }) => {
      if (!mounted.current) return
      if (error || !data.user) router.replace('/login?redirect=/dashboard/interview')
      else setReady(true)
    }).catch(() => { if (mounted.current) setError('ตรวจสอบบัญชีไม่สำเร็จ กรุณาโหลดหน้าใหม่') })
    return () => {
      mounted.current = false
      const a = active.current
      active.current = null
      if (a) release(a)
      if (clipRef.current) URL.revokeObjectURL(clipRef.current)
      request.current?.abort()
      window.speechSynthesis?.cancel()
    }
  }, [router])

  function finish(a: Active) {
    if (active.current !== a) return
    active.current = null
    release(a)
    if (video.current) video.current.srcObject = null
    setRunning(false)
    setLevel(0)
  }
  function reset() {
    generation.current++
    window.speechSynthesis?.cancel()
    if (active.current) finish(active.current)
    if (clipRef.current) URL.revokeObjectURL(clipRef.current)
    clipRef.current = ''
    setClip(''); setMetrics(blank); setAnswer(''); setFeedback(''); setConsent(false); setSent(false); setError('')
  }
  async function start() {
    if (running || busy || active.current) return
    if (!camera && !microphone) { setError('เลือกกล้องหรือไมโครโฟนอย่างน้อยหนึ่งอย่าง หรือฝึกแบบพิมพ์คำตอบได้'); return }
    reset(); setBusy(true)
    const take = generation.current
    let stream: MediaStream | undefined
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('ไม่รองรับกล้องและไมค์')
      stream = await navigator.mediaDevices.getUserMedia({ video: camera ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false, audio: microphone })
      if (!mounted.current) { stream.getTracks().forEach(t => t.stop()); return }
      const a: Active = { stream, chunks: [], started: performance.now(), samples: 0, audible: 0, pauses: 0, quiet: 0, frames: 0, movement: 0 }
      active.current = a
      if (video.current && camera) { video.current.srcObject = stream; await video.current.play().catch(() => {}) }
      let analyser: AnalyserNode | undefined
      if (microphone) {
        a.context = new AudioContext()
        await a.context.resume()
        if (!mounted.current || active.current !== a) return
        analyser = a.context.createAnalyser()
        analyser.fftSize = 1024
        a.context.createMediaStreamSource(stream).connect(analyser)
      }
      if (record && typeof MediaRecorder !== 'undefined') {
        try {
          a.recorder = new MediaRecorder(stream)
          const recorder = a.recorder
          recorder.ondataavailable = e => { if (e.data.size) a.chunks.push(e.data) }
          recorder.onstop = () => {
            if (!mounted.current || generation.current !== take || active.current || a.chunks.length === 0) return
            if (clipRef.current) URL.revokeObjectURL(clipRef.current)
            clipRef.current = URL.createObjectURL(new Blob(a.chunks, { type: recorder.mimeType }))
            setClip(clipRef.current)
          }
          recorder.start(1000)
        } catch { setError('ไม่รองรับการบันทึกคลิป แต่ยังฝึกและดูข้อมูลสดได้') }
      }
      const canvas = document.createElement('canvas')
      canvas.width = 32; canvas.height = 24
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      a.started = performance.now()
      let audio = analyser ? new Float32Array(analyser.fftSize) : null
      a.timer = setInterval(() => {
        if (active.current !== a) return
        const seconds = Math.min(180, Math.floor((performance.now() - a.started) / 1000))
        if (analyser && audio && a.context?.state === 'running') {
          analyser.getFloatTimeDomainData(audio)
          const rms = Math.sqrt(audio.reduce((sum, n) => sum + n * n, 0) / audio.length)
          setLevel(Math.min(100, Math.round(rms * 500)))
          a.samples++
          if (rms > 0.025) { a.audible++; a.quiet = 0 }
          else if (a.audible > 0 && ++a.quiet === 4) a.pauses++
        }
        if (ctx && camera && video.current && video.current.readyState >= 2) {
          ctx.drawImage(video.current, 0, 0, 32, 24)
          const frame = ctx.getImageData(0, 0, 32, 24).data
          if (a.previous) {
            let sum = 0
            for (let i = 0; i < frame.length; i += 4) sum += Math.abs(frame[i] - a.previous[i]) + Math.abs(frame[i+1] - a.previous[i+1]) + Math.abs(frame[i+2] - a.previous[i+2])
            a.movement += sum / (32 * 24 * 3 * 255) * 100
            a.frames++
          }
          a.previous = frame
        }
        setMetrics({ seconds, audible: a.samples ? Math.round(a.audible/a.samples*100) : 0, pauses: a.pauses, movement: a.frames ? Math.round(a.movement/a.frames*10)/10 : null })
        if (seconds >= 180) finish(a)
      }, 250)
      setRunning(true)
    } catch {
      const a = active.current
      if (a) { active.current = null; release(a) }
      else stream?.getTracks().forEach(t => t.stop())
      if (mounted.current) setError('เปิดกล้องหรือไมค์ไม่สำเร็จ ลองอนุญาตจากเบราว์เซอร์ หรือใช้โหมดพิมพ์คำตอบ')
    } finally { if (mounted.current) setBusy(false) }
  }

  async function analyze() {
    if (!consent || !answer.trim() || sent || busy || running) return
    setBusy(true); setError(''); setFeedback('')
    const controller = new AbortController()
    request.current = controller
    try {
      const res = await fetch('/api/interview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language, index, answer: answer.trim(), consent: true }), signal: controller.signal })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'ระบบ AI ยังไม่พร้อม')
      setFeedback(data.feedback); setSent(true)
    } catch (e) { if (mounted.current && !controller.signal.aborted) setError(e instanceof Error ? e.message : 'ติดต่อ AI ไม่สำเร็จ') }
    finally { if (mounted.current) setBusy(false) }
  }

  if (!ready) return <main className="page-container">{error || 'กำลังตรวจสอบสมาชิก…'}</main>
  return (
    <main className="page-container">
      <Link className="text-sm font-semibold text-emerald-600" href="/dashboard">← กลับ Dashboard</Link>
      <header className="page-header mt-4">
        <h1 className="page-title">Interview Studio</h1>
        <p className="page-description">ฝึกสัมภาษณ์แพทย์ USK ด้วยกล้อง ไมค์ และคำแนะนำสำหรับปรับปรุงคำตอบ</p>
      </header>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-4">
          <div className="flex items-center justify-between"><h2 className="font-bold">ห้องซ้อม</h2><span className="font-mono text-xl">{Math.floor(metrics.seconds/60)}:{String(metrics.seconds%60).padStart(2,'0')} / 3:00</span></div>
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-950">
            <video ref={video} muted playsInline className="h-full w-full object-contain" />
            {(!running || !camera) && <div className="absolute inset-0 grid place-items-center text-slate-300">{running ? 'โหมดไมโครโฟน' : 'กล้องปิดอยู่'}</div>}
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label><input type="checkbox" checked={camera} disabled={running || busy} onChange={e => setCamera(e.target.checked)} /> กล้อง</label>
            <label><input type="checkbox" checked={microphone} disabled={running || busy} onChange={e => setMicrophone(e.target.checked)} /> ไมโครโฟน</label>
            <label><input type="checkbox" checked={record} disabled={running || busy} onChange={e => setRecord(e.target.checked)} /> เก็บคลิปชั่วคราวเพื่อดูเอง</label>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-2 rounded-full bg-emerald-500" style={{width: level+'%'}} /></div>
          <div className="flex flex-wrap gap-2">{running ? <button className="btn-danger" onClick={() => active.current && finish(active.current)}>หยุดซ้อม</button> : <button className="btn-primary" disabled={busy} onClick={start}>เริ่มซ้อม</button>}<button disabled={running || busy} className="btn-secondary" onClick={reset}>ล้างผล</button></div>
          <p className="text-xs leading-5 text-slate-500">ภาพและเสียงประมวลผลบนเครื่อง คลิปชั่วคราวอยู่ในหน้านี้เท่านั้น ไม่มีการอัปโหลด</p>
          {clip && (camera ? <video src={clip} controls playsInline className="w-full rounded-xl" /> : <audio src={clip} controls className="w-full" />)}
        </section>
        <section className="card space-y-4">
          <div className="flex items-center justify-between gap-3"><h2 className="font-bold">คำถาม {index+1}/5</h2><select className="btn-secondary" value={language} disabled={running || busy} onChange={e => { reset(); setLanguage(e.target.value as Lang); setIndex(0) }}><option value="th">ไทย</option><option value="en">English</option><option value="id">Indonesia</option></select></div>
          <p className="rounded-xl bg-emerald-50 p-4 text-xl font-semibold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100">{question}</p>
          <div className="flex gap-2"><button className="btn-secondary" disabled={running || busy} onClick={() => {if ('speechSynthesis' in window) {window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(question); u.lang = language === 'en' ? 'en-US' : language === 'id' ? 'id-ID' : 'th-TH'; window.speechSynthesis.speak(u)}}}>อ่านคำถาม</button><button className="btn-secondary" disabled={running || busy} onClick={() => {reset(); setIndex((index+1)%5)}}>ข้อถัดไป →</button></div>
          <label className="label" htmlFor="answer">คำตอบที่คุณพูด (พิมพ์สรุปหรือถอดเสียงเอง)</label>
          <textarea id="answer" className="textarea-field" maxLength={2500} value={answer} disabled={busy} onChange={e => {setAnswer(e.target.value);setSent(false);setFeedback('')}} placeholder="เขียนใจความสำคัญของคำตอบ…" />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> ยินยอมส่งเฉพาะข้อความคำตอบไปยัง OpenAI เพื่อขอคำแนะนำ กรุณาไม่ใส่ชื่อจริง ตัวระบุ หรือข้อมูลส่วนตัว</label>
          <button className="btn-primary w-full" disabled={!consent || !answer.trim() || busy || running || sent} onClick={analyze}>{busy ? 'กรุณารอสักครู่…' : 'ขอคำแนะนำจาก AI'}</button>
          {error && <p role="alert" className="alert-error">{error}</p>}
        </section>
      </div>
      <section className="card mt-5 space-y-4"><h2 className="text-lg font-bold">ข้อมูลสังเกตระหว่างการซ้อม</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['เวลาที่ฝึก', metrics.seconds+' วินาที'], ['ช่วงที่มีเสียงเหนือเกณฑ์', microphone ? metrics.audible+'%' : '—'], ['ช่วงเสียงเบาอย่างน้อย 1 วินาที', microphone ? String(metrics.pauses) : '—'], ['การเปลี่ยนแปลงของภาพ', metrics.movement === null ? '—' : metrics.movement+'%']].map(([label,value]) => <div key={label} className="rounded-xl bg-slate-100 p-4 dark:bg-slate-800"><p className="text-xs text-slate-500 dark:text-slate-300">{label}</p><p className="mt-2 text-xl font-semibold">{value}</p></div>)}</div>
        <p className="text-sm text-slate-500">เสียงรบกวนและแสงอาจกระทบตัวเลข การเปลี่ยนแปลงภาพไม่สามารถระบุท่าทางหรือสายตาได้ ใช้คลิปทบทวนด้วยตัวเอง ลองเว้นจังหวะระหว่างเหตุผลและยกตัวอย่างที่ชัดเจน</p>
        {feedback && <div aria-live="polite" className="rounded-xl bg-emerald-50 p-5 dark:bg-emerald-950"><h3 className="mb-3 font-bold">คำแนะนำจาก AI</h3><div className="whitespace-pre-wrap text-sm leading-7">{feedback}</div><p className="mt-3 text-xs">เพื่อฝึกซ้อมเท่านั้น ไม่มีผลต่อการคัดเลือกจริง</p></div>}
      </section>
    </main>
  )
}
