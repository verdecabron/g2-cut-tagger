import { postRepeat } from '../../app/src/repeat-relay-client.js'

const byId = id => document.getElementById(id)
if (new URLSearchParams(location.search).has('g2')) {
  const status = byId('simulator')
  status.hidden = false
  status.textContent = '공식 G2 시뮬레이터에 연결하는 중입니다.'
  try {
    const { startRepeatGlasses } = await import('../../app/src/repeat-g2.js')
    await startRepeatGlasses(status)
  } catch {
    status.textContent = '공식 시뮬레이터를 종료한 뒤 다시 열어 주세요.'
  }
} else {
  startLaptop()
}

function startLaptop() {
  const mode = byId('mode')
  const position = byId('position')
  const mirror = byId('mirror')
  const status = byId('status')
  const next = byId('next')
  const play = byId('play')
  const reset = byId('reset')
  const sceneSelect = byId('scene')
  const livePlay = byId('live-play')
  byId('laptop').hidden = false

  let index = 0
  let count = 1
  let playing
  let draft = null
  let relay = null
  let work = Promise.resolve()
  let busy = false
  let connected = false
  let failed = false
  let live = null
  const isLive = () => mode.value === 'live'

  function render() {
    const isInterview = mode.value === 'interview'
    const liveMode = isLive()
    const matching = draft && relay?.revision === draft.revision
    const visible = (isInterview || liveMode) && matching && relay.ready && relay.shown
    mirror.textContent = visible ? draft.question : ''
    if (visible && liveMode && !mirror.dataset.shownAt) mirror.dataset.shownAt = String(performance.now())
    if (liveMode && draft?.question && matching && relay.ready && !mirror.dataset.readyAt) {
      mirror.dataset.readyAt = String(performance.now())
    }
    byId('live-controls').hidden = !liveMode
    for (const button of [next, reset, play]) button.hidden = liveMode
    livePlay.disabled = !connected || Boolean(live) || busy
    const label = live?.current ? (live.current / 1000).toFixed(3) + '초 지점' : '장면을 선택해 재생합니다.'
    position.textContent = liveMode ? label : `${index + 1} / ${count} 구간 · ${(index + 1) * 30}초 지점`
    next.disabled = busy || !isInterview || index >= count - 1
    reset.disabled = busy || !isInterview
    play.disabled = !playing && (busy || !isInterview || index >= count - 1)
    play.textContent = playing ? '일시 정지' : '자동 재생'
    if (failed) status.textContent = '재생하지 못했습니다. 모드를 다시 선택해 주세요.'
    else if (!connected || !relay?.ready) status.textContent = '공식 G2 시뮬레이터 연결을 기다립니다.'
    else if (busy || !matching) status.textContent = '현재 구간을 반영하는 중입니다.'
    else if (!isInterview && !liveMode) status.textContent = '대기 중입니다.'
    else if (draft.question) status.textContent = '수치를 확인할 질문이 있습니다. 안경을 탭해 주세요.'
    else status.textContent = liveMode ? '계산 발화가 끝나면 질문을 준비합니다.' : '이 구간에는 표시할 질문이 없습니다.'
  }

  function update() {
    const revision = crypto.randomUUID()
    const requested = index
    const isInterview = mode.value === 'interview'
    const current = { revision, question: '' }
    draft = current
    busy = true
    failed = false
    render()
    work = work.then(async () => {
      if (!connected || draft !== current) return
      // Clear the previous question before resolving the next window.
      const cleared = await postRepeat('prepare', { revision: crypto.randomUUID(), question: '' })
      if (!cleared.ok) throw new Error('Relay unavailable')
      if (draft !== current) return
      if (!isLive()) {
        const response = await fetch(`/director-window?index=${requested}`)
        if (!response.ok) throw new Error('Window unavailable')
        const result = await response.json()
        if (draft !== current) return
        count = result.count
        current.question = isInterview ? result.question : ''
      }
      const prepared = await postRepeat('prepare', { revision, question: current.question })
      if (!prepared.ok) throw new Error('Relay unavailable')
    }).catch(() => {
      if (draft === current) failed = true
    }).finally(() => {
      if (draft === current) {
        busy = false
        render()
      }
    })
  }

  function pause() {
    clearInterval(playing)
    playing = undefined
  }

  function advance() {
    if (busy || mode.value !== 'interview' || index >= count - 1) return
    index += 1
    if (index >= count - 1) pause()
    update()
  }


  function stopLive() {
    for (const timer of live?.timers ?? []) clearTimeout(timer)
    live = null
  }

  async function playLive() {
    if (!isLive() || live) return
    const run = { timers: [], current: 0, question: '' }
    live = run
    delete mirror.dataset.endedAt
    delete mirror.dataset.readyAt
    delete mirror.dataset.shownAt
    update()
    const path = '/director-live?scene=' + encodeURIComponent(sceneSelect.value)
    try {
      const response = await fetch(path)
      if (!response.ok) throw new Error('Scene unavailable')
      const scene = await response.json()
      if (live !== run) return
      const started = performance.now()
      for (const end of scene.events) {
        const due = started + end - scene.start
        run.timers.push(setTimeout(async () => {
          if (live !== run) return
          run.current = end
          render()
          if (run.question) return
          try {
            const response = await fetch(path + '&end=' + end)
            if (!response.ok) throw new Error('Cue unavailable')
            const result = await response.json()
            if (live !== run || run.question || !result.question) return
            run.question = result.question
            if (draft && busy) await work
            if (live !== run) return
            mirror.dataset.endedAt = String(due)
            const candidate = { revision: crypto.randomUUID(), question: result.question }
            draft = candidate
            const prepared = await postRepeat('prepare', candidate)
            if (!prepared.ok) throw new Error('Relay unavailable')
          } catch {
            if (live === run) { failed = true; render() }
          }
        }, Math.max(0, due - performance.now())))
      }
      run.timers.push(setTimeout(() => {
        if (live !== run) return
        stopLive()
        update()
      }, scene.end - scene.start + 250))
    } catch {
      if (live === run) { stopLive(); failed = true; render() }
    }
  }

  const events = new EventSource('/repeat-relay/events')
  events.onmessage = ({ data }) => {
    relay = JSON.parse(data)
    if (!connected) {
      connected = true
      update()
    } else {
      render()
    }
  }
  events.onerror = () => {
    connected = false
    relay = null
    pause()
    stopLive()
    render()
  }
  mode.addEventListener('change', () => { pause(); stopLive(); update() })
  sceneSelect.addEventListener('change', () => { stopLive(); update() })
  livePlay.addEventListener('click', playLive)
  next.addEventListener('click', advance)
  reset.addEventListener('click', () => { pause(); index = 0; update() })
  play.addEventListener('click', () => {
    if (playing) pause()
    else playing = setInterval(advance, 30_000)
    render()
  })
  render()
}
