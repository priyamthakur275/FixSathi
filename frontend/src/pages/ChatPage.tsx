import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Download, Loader2, Lock, Mic, MicOff, Radio, ShieldCheck, Square, Wrench } from 'lucide-react'
import { ChatThread } from '../components/chat/ChatThread'
import { Composer } from '../components/composer/Composer'
import { Emblem } from '../components/common/Logo'
import { useApp } from '../context/AppContext'
import { usePrefs } from '../context/PrefsContext'
import { useLiveAvailability } from '../hooks/useLiveAvailability'
import { useLiveVoice } from '../hooks/useLiveVoice'
import { repairService, sessionService } from '../services'
import { speech } from '../services/speech'
import { suggestions } from '../constants/prompts'
import { useLanguage, useT } from '../i18n'

export default function ChatPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const t = useT()
  const language = useLanguage()
  const { messages, send, thinking, sessionId, session, openSession, openError, freshReply } = useApp()
  const { speaker, voiceURI, rate, aiVoice } = usePrefs()
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfErr, setPdfErr] = useState<string | null>(null)
  const liveAvailable = useLiveAvailability()
  const live = useLiveVoice(sessionId)
  const liveRunning = live.state !== 'idle' && live.state !== 'error'
  const sessionClosed = session?.status === 'completed' || session?.status === 'cancelled'

  // The URL decides which conversation is open, so a refresh, a bookmark or the back button reopens the same chat.
  const current = useRef(sessionId)
  useEffect(() => { current.current = sessionId }, [sessionId])
  useEffect(() => { if (id && id !== current.current) { live.stop(); speech.stop(); void openSession(id) } }, [id, openSession, live.stop])
  // A brand-new chat gets its own address as soon as the server creates it.
  useEffect(() => { if (!id && sessionId) nav(`/chat/${sessionId}`, { replace: true }) }, [id, sessionId, nav])

  const startLive = async () => {
    speech.stop()
    if (sessionId) {
      void live.start(sessionId, language)
      return
    }
    try {
      const created = await sessionService.create('Live voice consultation')
      nav(`/chat/${created.id}`, { replace: true })
      await openSession(created.id)
      void live.start(created.id, language)
    } catch (e) {
      setPdfErr((e as Error).message)
    }
  }

  // A reply is read aloud by itself only when it answers a voice message and the speaker is on. Typed messages get text
  // only, whatever the speaker setting; replies loaded from history are never spoken. Read aloud is always on request.
  const spoken = useRef<string | null>(null)
  useEffect(() => {
    if (!freshReply || spoken.current === freshReply.id) return
    spoken.current = freshReply.id
    if (freshReply.channel !== 'voice' || !speaker || freshReply.action === 'pdf_report' || !sessionId) return
    speech.speak(freshReply.text, { language, voiceURI, rate, aiVoice, source: { sessionId, messageId: freshReply.id } })
  }, [freshReply, speaker, language, voiceURI, rate, aiVoice, sessionId])
  useEffect(() => () => speech.stop(), [])

  // The power state travels with the conversation: the header shows whether power steps are locked, refreshed after each reply.
  const [unlocked, setUnlocked] = useState<boolean | null>(null)
  const replies = messages.filter(m => m.role === 'assistant').length
  useEffect(() => {
    if (!sessionId) return
    let live = true
    repairService.safety(sessionId).then(st => { if (live) setUnlocked(st.unlocked) }).catch(() => { if (live) setUnlocked(null) })
    return () => { live = false }
  }, [sessionId, replies])

  // The lock matters once there is an appliance to open or the AI has held a step back; on "hey" it is only noise.
  const powerContext = (!!session?.appliance_type && session.appliance_type !== 'unknown') || messages.some(m => m.role === 'assistant' && /power-sensitive step withheld/i.test(m.text))

  const pdf = async () => {
    if (!sessionId) return
    setPdfBusy(true); setPdfErr(null)
    try { await sessionService.downloadPdf(sessionId, session?.reference) } catch (e) { setPdfErr((e as Error).message) } finally { setPdfBusy(false) }
  }

  if (openError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="max-w-sm text-ink-2">{openError === 'not_found' ? t('chat.notFound') : openError}</p>
        <Link to="/" className="btn">{t('chat.backHome')}</Link>
      </div>
    )
  }
  const loading = !!id && !session && messages.length === 0 && !thinking
  const empty = !id && messages.length === 0 && !thinking
  const title = session?.title || messages.find(m => m.role === 'user' && m.text)?.text || t('nav.newChat')

  return (
    <div className="flex min-h-full flex-col">
      {(sessionId || id) && (
        <div className="glass sticky top-0 z-10 border-b border-line">
          <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-3 py-2 md:px-6">
            <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight" title={title}>{loading ? <span className="skeleton inline-block h-4 w-48 align-middle" /> : title}</h1>
            {sessionId && <>
              {unlocked !== null && (unlocked || powerContext) && (
                <Link to={`/session/${sessionId}#safety`} title={unlocked ? 'Safety statements recorded: power steps are released' : 'Power steps are locked until you record both safety statements'}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${unlocked ? 'border-ok/45 bg-ok/10 text-ok hover:bg-ok/15' : 'border-crit/45 bg-crit/10 text-crit hover:bg-crit/15'}`}>
                  {unlocked ? <ShieldCheck size={14} aria-hidden /> : <Lock size={14} aria-hidden />}
                  <span>{unlocked ? 'Isolated' : 'Live · Locked'}</span>
                </Link>
              )}
              <button onClick={() => void pdf()} disabled={pdfBusy} className="btn btn-ghost btn-sm" title={t('chat.downloadPdf')}>{pdfBusy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}<span className="hidden sm:inline">PDF</span></button>
              <button onClick={() => nav(`/session/${sessionId}`)} className="btn btn-sm" title={t('chat.workspace')}><Wrench size={14} /><span className="hidden sm:inline">{t('chat.workspace')}</span></button>
            </>}
          </div>
          {pdfErr && <p role="alert" className="mx-auto max-w-3xl px-4 pb-2 text-xs text-crit md:px-6">{pdfErr}</p>}
        </div>
      )}

      <div className="flex flex-1 flex-col">
        {empty ? (
          <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-5 px-4 py-12 text-center">
            <Emblem height={52} />
            <div>
              <h1 className="font-display text-2xl md:text-[30px]">{t('chat.emptyTitle')}</h1>
              <p className="mt-2 text-ink-2">{t('chat.emptySub')}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">{suggestions.map(s => <button key={s.key} onClick={() => void send(s.prompt, [], s.appliance)} className="chip">{t(s.key)}</button>)}</div>
          </div>
        ) : loading ? (
          <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-10 md:px-6"><div className="skeleton ml-auto h-10 w-2/3" /><div className="skeleton h-24 w-5/6" /><div className="skeleton ml-auto h-10 w-1/2" /></div>
        ) : <ChatThread />}
        {(liveRunning || live.lines.length > 0 || !!live.blocked || !!live.error) && (
          <section aria-label="Gemini Live conversation" className="mx-auto mb-4 w-full max-w-3xl px-4 md:px-6">
            {live.blocked && (
              <div role="alert" className="mb-3 rounded-2xl border border-crit/50 bg-crit/10 px-4 py-3 text-sm text-crit">
                <p className="font-semibold">Power-sensitive step withheld ({live.blocked}).</p>
                <p className="mt-1 text-xs">
                  Confirm both isolation statements (MCB off + checked with your own tester) in the{' '}
                  {sessionId ? <Link to={`/session/${sessionId}#safety`} className="underline">Safety panel</Link> : 'Safety panel'} before anything else is spoken.
                </p>
              </div>
            )}
            {live.error && (
              <p role="alert" className="mb-3 rounded-2xl border border-crit/40 bg-crit/10 px-4 py-2.5 text-sm text-crit">{live.error}</p>
            )}
            {live.lines.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-line bg-surface p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">Live transcript</p>
                {live.lines.map(l => (
                  <div key={l.id} className={`rounded-xl px-3 py-2 text-sm ${l.role === 'user' ? 'ml-6 bg-surface-2 text-ink' : 'mr-6 border border-accent/25 bg-accent/[0.06] text-ink'}`}>
                    <span className="mr-2 text-xs font-semibold text-ink-3">{l.role === 'user' ? 'You' : 'FixSaathi'}</span>
                    <span>{l.text}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      <div className="sticky bottom-0 bg-gradient-to-t from-bg via-bg to-transparent px-4 pb-3 pt-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto w-full max-w-3xl">
          {liveRunning && (
            <div role="status" className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/40 bg-surface px-3.5 py-2 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="rec-pulse h-2.5 w-2.5 rounded-full bg-crit" aria-hidden />
                <Radio size={14} className="text-accent" aria-hidden />
                <span className="text-ink">Live</span>
                <span className="text-ink-2">· {live.state === 'connecting' ? 'Connecting…' : live.state === 'processing' ? 'Thinking…' : live.state === 'responding' ? 'Speaking' : 'Listening'}</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={live.toggleMute} aria-label={live.muted ? 'Unmute microphone' : 'Mute microphone'}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-line bg-surface-2 px-3 text-xs font-medium text-ink hover:bg-surface-3">
                  {live.muted ? <MicOff size={13} /> : <Mic size={13} />}
                  {live.muted ? 'Unmute' : 'Mute'}
                </button>
                <button type="button" onClick={live.stop} aria-label="Stop live"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-crit px-3.5 text-xs font-semibold text-white hover:brightness-110">
                  <Square size={11} fill="currentColor" aria-hidden />Stop
                </button>
              </div>
            </div>
          )}
          <Composer compact placeholder={messages.length ? undefined : t('composer.placeholder')} disabled={thinking || loading || liveRunning || sessionClosed}
            liveAvailable={liveAvailable && !sessionClosed} liveActive={liveRunning} liveState={live.state} onStartLive={() => void startLive()}
            onSend={(text, a, channel) => void send(text, a, undefined, channel)} />
          <p className="mt-2 text-center text-[12px] text-ink-3">{session && (session.status === 'completed' || session.status === 'cancelled') ? 'This repair session is closed. Start a new chat to continue.' : t('chat.disclaimer')}</p>
        </div>
      </div>
    </div>
  )
}
