import { postRepeat } from './repeat-relay-client.js'
import {
  addContact, exportFeedback, outcomes, readState, recordFeedback, saveMemory, storageKey, suggest, validQuestion, writeState,
} from './repeat-state.js'

const byId = id => document.getElementById(id)
const contactSelect = byId('contact')
const memoryControls = byId('memory-controls')
const note = byId('note')
const memoryQuestion = byId('memory-question')
const utterance = byId('utterance')
const voiceFile = byId('voice-file')
const voiceStatus = byId('voice-status')
let transcription
let voiceBlocksSuggestion = false
const lens = byId('lens')
const tap = byId('tap')
const feedback = byId('feedback')
const reason = byId('reason')
const simulatorMode = new URLSearchParams(location.search).get('sim') === '1'
const simulatorStatus = byId('simulator-status')

let prepared
let relayState
let relayEvents
let relayWork = Promise.resolve()
let relayError = false

let state = { selected: '', contacts: [], feedback: [] }
let selected = ''
let conversation
let shown
let memoryDraft = { contact: '', latest: null }

function selectedContact() {
  return state.contacts.find(contact => contact.id === selected)
}

function announce(message) {
  byId('status').textContent = message
}

function clearSuggestion() {
  shown = null
  lens.textContent = ''
  byId('tap-status').textContent = ''
  feedback.hidden = true
  feedback.reset()
  if (simulatorMode) prepareSimulator()
}

function renderSimulator() {
  const waiting = relayState?.revision !== prepared?.revision
  if (relayError) {
    simulatorStatus.textContent = '입력을 연결하지 못했습니다. 말을 다시 입력해 주세요.'
  } else if (!relayState?.ready) {
    simulatorStatus.textContent = '공식 G2 시뮬레이터 연결을 기다립니다.'
  } else if (waiting) {
    simulatorStatus.textContent = '시뮬레이터 입력을 반영하고 있습니다.'
  } else if (!prepared?.suggestion) {
    simulatorStatus.textContent = '시뮬레이터가 연결되었습니다. 질문을 띄울 말이 없습니다.'
  } else {
    simulatorStatus.textContent = 'G2 시뮬레이터에서 탭할 수 있습니다.'
  }
  if (!waiting && relayState?.ready && relayState?.shown && prepared?.suggestion && !relayError) {
    if (!shown) showSuggestion(prepared.suggestion)
  } else if (shown) {
    shown = null
    lens.textContent = ''
    byId('tap-status').textContent = ''
    feedback.hidden = true
    feedback.reset()
  }
}

function prepareSimulator() {
  const draft = {
    revision: crypto.randomUUID(),
    suggestion: !voiceBlocksSuggestion && selectedContact() ? suggest(utterance.value, selectedContact().memory) : null,
  }
  prepared = draft
  relayError = false
  renderSimulator()
  relayWork = relayWork.then(async () => {
    if (prepared !== draft || !relayState) return
    const response = await postRepeat('prepare', {
      revision: draft.revision,
      question: draft.suggestion?.text || '',
    })
    if (!response.ok) throw new Error('Repeat preparation rejected')
  }).catch(() => {
    if (prepared !== draft) return
    relayError = true
    renderSimulator()
  })
}

function cancelTranscription() {
  transcription?.abort()
  transcription = undefined
  voiceBlocksSuggestion = false
  voiceStatus.textContent = ''
}

function resetConversation() {
  cancelTranscription()
  conversation = crypto.randomUUID()
  byId('conversation-form').reset()
  clearSuggestion()
  renderTap()
}

function loadMemoryDraft() {
  const contact = selectedContact()
  memoryDraft = { contact: contact?.id || '', latest: contact?.memory || null }
  note.value = memoryDraft.latest?.note || ''
  memoryQuestion.value = memoryDraft.latest?.question || ''
  renderMemoryDraft()
}

function memoryIsDirty() {
  return note.value !== (memoryDraft.latest?.note || '') || memoryQuestion.value !== (memoryDraft.latest?.question || '')
}

function renderMemoryDraft() {
  const dirty = memoryIsDirty()
  byId('discard-memory').hidden = !dirty
  byId('remove-memory').disabled = dirty || !selectedContact()?.memory
}

function allowContactChange() {
  if (!memoryIsDirty()) return true
  announce('상대를 바꾸려면 작성 중인 기억을 저장하거나 입력을 되돌려 주세요.')
  return false
}

function renderTap() {
  const hasContact = Boolean(selectedContact())
  tap.disabled = simulatorMode || voiceBlocksSuggestion || !hasContact || !utterance.value.trim()
  byId('tap-hint').textContent = hasContact
    ? simulatorMode ? '음성 파일을 고르거나 말을 직접 적고 G2 시뮬레이터에서 탭하세요.' : '음성 파일을 고르거나 말을 직접 적으면 탭할 수 있습니다.'
    : '대화 상대를 먼저 선택해 주세요.'
}

function render() {
  const placeholder = new Option('상대를 선택하세요', '')
  contactSelect.replaceChildren(placeholder, ...state.contacts.map(contact => new Option(contact.alias, contact.id)))
  contactSelect.value = selected
  const contact = selectedContact()
  memoryControls.disabled = !contact
  renderMemoryDraft()
  byId('saved-memory').textContent = contact?.memory
    ? `저장한 기억 · ${contact.memory.note}`
    : '저장한 기억이 없습니다.'
  utterance.disabled = !contact
  voiceFile.disabled = !contact
  renderTap()
  const counts = Object.fromEntries(outcomes.map(outcome => [outcome, 0]))
  for (const { outcome } of state.feedback) counts[outcome] += 1
  byId('counts').textContent = `그대로 말함 ${counts.used} · 바꿔 말함 ${counts.adapted} · 건너뜀 ${counts.skipped}`
  byId('export').disabled = state.feedback.length === 0
}

function update(action) {
  try {
    state = writeState(window.localStorage, action)
  } catch (error) {
    announce(error instanceof DOMException ? '브라우저 저장소에 쓸 수 없습니다.' : error.message)
    return false
  }
  return true
}

byId('add-contact').addEventListener('submit', event => {
  event.preventDefault()
  if (!allowContactChange()) return
  const input = byId('alias')
  const alias = input.value.trim()
  if (!alias) {
    announce('별명을 입력해 주세요.')
    return
  }
  const id = crypto.randomUUID()
  if (update(latest => {
    if (latest.contacts.some(contact => contact.alias === alias)) throw new Error('같은 별명이 있습니다. 다른 별명을 입력해 주세요.')
    return addContact(latest, id, alias)
  })) {
    selected = id
    event.currentTarget.reset()
    loadMemoryDraft()
    resetConversation()
    render()
    announce(`${alias} 상대를 추가했습니다.`)
  }
})

contactSelect.addEventListener('change', () => {
  const id = contactSelect.value
  if (!allowContactChange()) {
    contactSelect.value = selected
    return
  }
  if (update(latest => ({ ...latest, selected: id }))) {
    selected = id
    loadMemoryDraft()
    resetConversation()
    announce('')
  }
  render()
})

function commitMemory(memory) {
  if (update(latest => saveMemory(latest, memoryDraft.contact, memoryDraft.latest, memory))) {
    loadMemoryDraft()
    clearSuggestion()
    render()
    announce(memory ? '기억을 저장했습니다.' : '기억을 지웠습니다.')
  }
}

byId('memory-form').addEventListener('submit', event => {
  event.preventDefault()
  const rawQuestion = memoryQuestion.value.trim()
  const question = rawQuestion ? rawQuestion.replace(/[?？.]$/, '') + '?' : ''
  if (!note.value.trim() || (question && !validQuestion(question))) {
    announce('기억할 말과 24자 이내의 한글 질문 하나를 입력해 주세요.')
    return
  }
  commitMemory({ id: crypto.randomUUID(), note: note.value.trim(), question })
})

byId('memory-form').addEventListener('input', renderMemoryDraft)
byId('discard-memory').addEventListener('click', () => {
  loadMemoryDraft()
  announce('작성 중인 기억 입력을 되돌렸습니다.')
  note.focus()
})

byId('remove-memory').addEventListener('click', () => commitMemory(null))

voiceFile.addEventListener('change', async () => {
  const file = voiceFile.files[0]
  voiceFile.value = ''
  if (!file || !selectedContact()) return
  cancelTranscription()
  voiceBlocksSuggestion = true
  clearSuggestion()
  renderTap()

  const controller = new AbortController()
  transcription = controller
  voiceStatus.textContent = '음성 파일을 전사하고 있습니다.'
  try {
    const response = await fetch('/repeat-voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
      signal: controller.signal,
    })
    if (transcription !== controller) return
    if (!response.ok) {
      voiceStatus.textContent = {
        408: '파일 전송 시간이 초과되었습니다. 다시 골라 주세요.',
        413: '20초 및 5MB 이내의 음성 파일을 골라 주세요.',
        422: '읽을 수 있는 한국어 음성을 찾지 못했습니다. 다른 파일을 골라 주세요.',
        429: '앞선 전사를 정리하고 있습니다. 잠시 후 같은 파일을 다시 골라 주세요.',
        503: '로컬 전사를 실행하지 못했습니다. Whisper 모델과 실행 도구를 확인해 주세요.',
        504: '로컬 전사 시간이 초과되었습니다. 더 짧은 파일을 골라 주세요.',
      }[response.status] || '음성 파일을 전사하지 못했습니다.'
      if (utterance.value.trim()) voiceStatus.textContent += ' 직접 적은 말을 사용하려면 입력을 수정해 주세요.'
      return
    }
    const { transcript } = await response.json()
    if (transcription !== controller) return
    voiceBlocksSuggestion = false
    utterance.value = transcript
    voiceStatus.textContent = '전사한 말을 확인한 뒤 탭하세요. 다르게 들렸다면 아래에서 수정할 수 있습니다.'
    clearSuggestion()
    renderTap()
  } catch {
    if (transcription === controller) {
      voiceStatus.textContent = '음성 파일을 전사하지 못했습니다.'
      if (utterance.value.trim()) voiceStatus.textContent += ' 직접 적은 말을 사용하려면 입력을 수정해 주세요.'
    }
  } finally {
    if (transcription === controller) transcription = undefined
  }
})

window.addEventListener('pagehide', cancelTranscription)

utterance.addEventListener('input', () => {
  cancelTranscription()
  clearSuggestion()
  renderTap()
})

byId('conversation-form').addEventListener('submit', event => {
  event.preventDefault()
  if (tap.disabled || shown) return
  showSuggestion(suggest(utterance.value, selectedContact()?.memory))
})

function showSuggestion(suggestion) {
  shown = suggestion
  lens.textContent = shown?.text || ''
  const recorded = state.feedback.some(record => record.conversation === conversation)
  feedback.hidden = !shown || recorded
  byId('tap-status').textContent = shown
    ? (recorded ? '이 대화의 사용 여부를 이미 저장했습니다.' : { memory: '저장한 기억에서 가져왔습니다.', current: '방금 한 말에 이어 묻는 질문입니다.', generic: '지금 대화에 이어 물을 수 있습니다.' }[shown.source])
    : '대화를 끝내려는 말이어서 질문을 띄우지 않았습니다.'
}

byId('next').addEventListener('click', () => {
  resetConversation()
  announce('새 대화를 시작했습니다.')
  utterance.focus()
})

feedback.addEventListener('submit', event => {
  event.preventDefault()
  if (!shown || feedback.hidden || !event.submitter) return
  if (update(latest => recordFeedback(latest, conversation, shown.source, event.submitter.value, reason.value))) {
    feedback.hidden = true
    render()
    byId('tap-status').textContent = '이 대화의 사용 여부를 저장했습니다.'
    if (simulatorMode) byId('next').focus()
    else tap.focus()
  }
})

byId('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(exportFeedback(state), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'muddukdduk-feedback.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
})

function refreshStorage() {
  try {
    state = readState(window.localStorage)
    return true
  } catch {
    announce('브라우저 저장소를 읽을 수 없습니다.')
    return false
  }
}

window.addEventListener('pageshow', event => {
  if (!event.persisted) return
  if (refreshStorage()) {
    selected = state.selected
    loadMemoryDraft()
  }
  resetConversation()
  render()
  if (simulatorMode) connectRelay()
})

window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return
  const previous = selectedContact()
  if (!refreshStorage()) return
  const current = selectedContact()
  if (previous && !current) {
    selected = ''
    resetConversation()
    if (!memoryIsDirty()) loadMemoryDraft()
  } else if (previous?.memory?.id !== current?.memory?.id) {
    clearSuggestion()
    if (!memoryIsDirty()) {
      loadMemoryDraft()
    } else {
      announce('다른 탭에서 기억을 바꿨습니다. 입력을 되돌리면 바뀐 기억을 불러옵니다.')
    }
  }
  render()
})

function connectRelay() {
  const events = new EventSource('/repeat-relay/events')
  relayEvents = events
  events.onmessage = ({ data }) => {
    if (relayEvents !== events) return
    const reconnecting = !relayState
    relayState = JSON.parse(data)
    if (reconnecting) prepareSimulator()
    else renderSimulator()
  }
  events.onerror = () => {
    if (relayEvents !== events) return
    relayState = null
    renderSimulator()
  }
}

if (simulatorMode) {
  tap.hidden = true
  simulatorStatus.hidden = false
  byId('mirror-title').textContent = '안경에 보낸 문장'
  connectRelay()
  window.addEventListener('pagehide', () => {
    relayEvents?.close()
    relayEvents = null
    relayState = null
  })
}

refreshStorage()
selected = state.selected
loadMemoryDraft()
resetConversation()
render()
