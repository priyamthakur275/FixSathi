import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../context/AuthContext'
import { AppProvider } from '../context/AppContext'
import { PrefsProvider } from '../context/PrefsContext'
import ChatPage from '../pages/ChatPage'
import * as services from '../services'
import { tokens } from '../services/api'
import { speech } from '../services/speech'
import type { RepairSession } from '../types'

const sessionStub = (id = 's1') => ({
  id,
  reference: 'FS-LIVE01',
  title: 'Split AC live check',
  appliance_type: 'split_ac',
  appliance_label: 'Split AC',
  issue_description: 'CH38',
  status: 'active',
  technician_id: 'u1',
  technician_name: 'Ravi',
  first_time_fix: null,
  started_at: new Date().toISOString(),
  completed_at: null,
}) as unknown as RepairSession

function renderChat(id = 's1') {
  return render(
    <AuthProvider>
      <PrefsProvider>
        <AppProvider>
          <MemoryRouter initialEntries={[`/chat/${id}`]}>
            <Routes>
              <Route path="/chat/:id" element={<ChatPage />} />
              <Route path="/chat" element={<ChatPage />} />
            </Routes>
          </MemoryRouter>
        </AppProvider>
      </PrefsProvider>
    </AuthProvider>,
  )
}

function setupLiveApis() {
  class FakeAudioWorkletNode {
    port = { onmessage: null as ((e: { data: ArrayBuffer }) => void) | null }
  }
  class FakeAudioContext {
    currentTime = 0
    destination = {}
    audioWorklet = { addModule: vi.fn().mockResolvedValue(undefined) }
    createMediaStreamSource = () => ({ connect: vi.fn() })
    createBuffer = () => ({ duration: 0.1, getChannelData: () => new Float32Array(2400) })
    createBufferSource = () => ({ buffer: null, connect: vi.fn(), start: vi.fn(), onended: null })
    close = vi.fn().mockResolvedValue(undefined)
  }
  const stopTrack = vi.fn()
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] }) },
  })
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('AudioWorkletNode', FakeAudioWorkletNode)

  const sockets: FakeSocket[] = []
  class FakeSocket {
    static OPEN = 1
    readyState = 1
    sent: string[] = []
    onopen: (() => void) | null = null
    onmessage: ((ev: { data: string }) => void) | null = null
    onerror: (() => void) | null = null
    onclose: (() => void) | null = null
    url: string
    constructor(url: string) {
      this.url = url
      sockets.push(this)
      queueMicrotask(() => this.onopen?.())
    }
    send(msg: string) {
      this.sent.push(msg)
    }
    close() {
      this.readyState = 3
      this.onclose?.()
    }
  }
  vi.stubGlobal('WebSocket', FakeSocket)
  return sockets
}

describe('Gemini Live chat integration and TTS device fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    speech.stop()
  })

  it('hides Talk live button when /health reports Live is unavailable', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ai: { configured: true, models: { live: false }, models_available: ['gemini-3.5-flash-lite'] } }), { status: 200 }),
    )
    vi.spyOn(services.sessionService, 'get').mockResolvedValue(sessionStub())
    vi.spyOn(services.chatService, 'history').mockResolvedValue({ items: [], total: 0, limit: 200, offset: 0 })
    vi.spyOn(services.repairService, 'safety').mockResolvedValue({ unlocked: false } as never)

    renderChat()
    await screen.findByText('Split AC live check')
    expect(screen.queryByRole('button', { name: 'Talk live' })).toBeNull()
  })

  it('starts and stops a Live session over fake WebSocket and shows safety_blocked lock note', async () => {
    const u = userEvent.setup()
    tokens.set('test-access', 'test-refresh')
    const sockets = setupLiveApis()

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ai: { configured: true, models: { live: true }, models_available: ['gemini-3.8-live'] } }), { status: 200 }),
    )
    vi.spyOn(services.sessionService, 'get').mockResolvedValue(sessionStub())
    vi.spyOn(services.chatService, 'history').mockResolvedValue({ items: [], total: 0, limit: 200, offset: 0 })
    vi.spyOn(services.repairService, 'safety').mockResolvedValue({ unlocked: false } as never)

    renderChat()
    const talkBtn = await screen.findByRole('button', { name: 'Talk live' })
    await u.click(talkBtn)

    await waitFor(() => expect(sockets.length).toBe(1))
    expect(sockets[0].url).toContain('/api/v1/live/s1')
    await waitFor(() => expect(sockets[0].sent.some(m => JSON.parse(m).type === 'auth')).toBe(true))

    act(() => {
      sockets[0].onmessage?.({ data: JSON.stringify({ type: 'session_ready', model: 'gemini-3.8-live' }) })
      sockets[0].onmessage?.({ data: JSON.stringify({ type: 'transcription', role: 'user', text: 'AC not cooling' }) })
      sockets[0].onmessage?.({ data: JSON.stringify({ type: 'transcription', role: 'assistant', text: 'Check error code first.' }) })
    })

    expect(screen.getByText('Live')).toBeTruthy()
    expect(screen.getByText('AC not cooling')).toBeTruthy()
    expect(screen.getByText('Check error code first.')).toBeTruthy()

    act(() => {
      sockets[0].onmessage?.({ data: JSON.stringify({ type: 'safety_blocked', step_title: 'Open control box' }) })
    })
    expect(screen.getByRole('alert').textContent).toContain('Power-sensitive step withheld (Open control box)')

    await u.click(screen.getByRole('button', { name: 'Stop live' }))
    expect(sockets[0].sent.some(m => JSON.parse(m).type === 'end_session')).toBe(true)
    tokens.clear()
  })

  it('falls back to browser device voice when server TTS returns 503', async () => {
    const speakSpy = vi.fn()
    class Utterance {
      text: string
      lang = ''
      rate = 1
      pitch = 1
      volume = 1
      onend: (() => void) | null = null
      constructor(t: string) { this.text = t }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ name: 'Google Indian English', lang: 'en-IN', voiceURI: 'g-en-in', localService: false }],
        speak: (u: Utterance) => { speakSpy(u.text); u.onend?.() },
        cancel: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
      },
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'PROVIDER_UNAVAILABLE', message: 'Busy' } }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      }),
    )

    speech.speak('Switch off the MCB before checking.', { language: 'English', source: { sessionId: 's1', messageId: 'm1' } })
    await waitFor(() => expect(speakSpy).toHaveBeenCalled())
    expect(speakSpy.mock.calls[0][0]).toContain('Switch off the MCB')
  })
})
