import {
  CreateStartUpPageContainer,
  OsEventTypeList,
  TextContainerProperty,
  TextContainerUpgrade,
  waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import { demoDialogue, demoNextUtterance } from './demo.js'
import './style.css'

const profileSelect = document.querySelector('#profile')
const utterance = document.querySelector('#utterance')
const status = document.querySelector('#status')
const display = document.querySelector('#display')
const questionSource = document.querySelector('#question-source')
const comparisonContext = document.querySelector('#comparison-context')
const comparisonBefore = document.querySelector('#comparison-before')
const comparisonMemory = document.querySelector('#comparison-memory')
const comparisonAfter = document.querySelector('#comparison-after')
const dialogue = document.querySelector('#dialogue')
const saveMemory = document.querySelector('#save-memory')
const clearMemory = document.querySelector('#clear-memory')
const memoryStatus = document.querySelector('#memory-status')
const profileLabel = document.querySelector('#profile-label')
const rename = document.querySelector('#rename')
const initialState = {
  revision: -1, profile: '', profiles: { mom: '엄마', dad: '친구' }, memories: {},
  input: '', visible: '', index: null, count: 0, phase: 'idle', comparison: null,
}

for (const [index, line] of demoDialogue.entries()) {
  const label = document.createElement('label')
  const radio = document.createElement('input')
  radio.type = 'radio'
  radio.name = 'memory'
  radio.value = String(index)
  label.append(radio, line)
  dialogue.append(label)
}
const generationErrors = {
  missing_key: 'OpenAI API 키를 설정하고 로컬 서버를 다시 시작해 주세요.',
  invalid_request: 'OpenAI가 질문 생성 요청 형식을 받아들이지 않았어요.',
  invalid_key: 'OpenAI가 키를 인증하지 못했어요. RALPH_GLASS 키를 확인해 주세요.',
  access_denied: '이 키로 모델을 호출할 수 없어요. 프로젝트의 모델 권한을 확인해 주세요.',
  model_unavailable: '이 프로젝트에서 질문 생성 모델을 찾을 수 없어요.',
  usage_limited: 'API 사용량이 제한됐어요. 남은 크레딧과 키의 지출 한도를 확인해 주세요.',
  timeout: '질문을 만드는 데 시간이 오래 걸렸어요. 입력을 바꾼 뒤 다시 탭해 주세요.',
  unavailable: '질문 생성 서비스에 연결하지 못했어요. 연결을 확인하고 새 문장으로 시도해 주세요.',
  invalid_output: '안경에 표시할 수 있는 질문을 받지 못했어요. 새 문장으로 시도해 주세요.',
}
let state = initialState
let edits = Promise.resolve()
let pendingEdits = 0
let editVersion = 0
let localError = ''
let glassesError = ''
let connected = false
let clearGlasses = () => {}

function render() {
  const visible = pendingEdits || localError || glassesError ? '' : state.visible
  display.textContent = visible
  questionSource.hidden = !visible
  questionSource.textContent = visible
    ? `${state.count === 2 && state.index === 0 ? '저장한 말' : '지금 한 말'} · ${state.index + 1}/${state.count}`
    : ''

  const memory = state.memories[state.profile]
  const comparison = state.comparison
  const profile = comparison?.profile ?? state.profile
  const input = comparison?.input ?? state.input
  comparisonContext.textContent = profile && input.trim()
    ? `${state.profiles[profile]} · “${input}”`
    : '가상 상대와 비교할 대사를 입력하세요.'
  comparisonBefore.textContent = comparison?.before
    || (memory ? '기억을 지운 뒤 첫 탭' : '첫 탭 대기')
  comparisonMemory.textContent = comparison?.memory || '기억 선택 대기'
  comparisonAfter.textContent = comparison?.after || '저장 후 탭 대기'

  const canEditMemory = connected && !pendingEdits && !!state.profile
  dialogue.disabled = !canEditMemory
  saveMemory.disabled = !canEditMemory || !dialogue.querySelector(':checked')
  clearMemory.disabled = !canEditMemory || !memory
  profileLabel.disabled = rename.disabled = !canEditMemory
  memoryStatus.textContent = !state.profile ? '대화 상대를 먼저 고르세요.' : memory
    ? `저장된 기억 · ${memory}`
    : '저장된 기억이 없습니다.'

  if (localError || glassesError) {
    status.textContent = localError || glassesError
  } else if (!connected) {
    status.textContent = '로컬 리허설에 연결 중…'
  } else if (pendingEdits) {
    status.textContent = '입력 반영 중…'
  } else if (!state.profile) {
    status.textContent = '대화 상대를 선택하세요.'
  } else if (!state.input.trim()) {
    status.textContent = '상대가 한 말을 입력하세요.'
  } else if (state.phase === 'generating' || state.phase === 'ready') {
    status.textContent = '질문을 준비하고 있어요…'
  } else if (state.phase === 'error') {
    status.textContent = generationErrors[state.error]
  } else if (state.phase === 'empty') {
    status.textContent = '이 말에는 질문을 띄우지 않았어요.'
  } else {
    status.textContent = !visible ? 'G2 시뮬레이터에서 한 번 탭하세요.'
      : state.count > 1 ? 'G2에서 위아래로 스와이프해 질문을 바꿀 수 있어요.'
      : 'G2에 지금 한 말에서 이어지는 질문을 보냈어요.'
  }
}

async function post(path, data) {
  return fetch(`/rehearsal/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

function updateSession(path, data, failure) {
  const version = ++editVersion
  pendingEdits += 1
  localError = ''
  clearGlasses()
  render()

  edits = edits.then(async () => {
    const response = await post(path, data)
    if (!response.ok) throw new Error('change rejected')
    const next = await response.json()
    if (next.revision > state.revision) state = next
  }).catch(() => {
    if (version === editVersion) localError = failure
  }).then(() => {
    pendingEdits -= 1
    if (!pendingEdits) syncFields()
    render()
  })
}

function updateInput() {
  updateSession('input', { input: utterance.value, profile: profileSelect.value },
    '입력을 반영하지 못했어요. 다시 입력해 주세요.')
}

function syncFields() {
  for (const [id, name] of Object.entries(state.profiles)) {
    profileSelect.querySelector(`option[value="${id}"]`).textContent = name
  }
  profileSelect.value = state.profile
  if (utterance !== document.activeElement) utterance.value = state.input
  if (profileLabel !== document.activeElement) profileLabel.value = state.profiles[state.profile] ?? ''
}

utterance.addEventListener('input', updateInput)
profileSelect.addEventListener('change', () => {
  const selected = dialogue.querySelector(':checked')
  if (selected) selected.checked = false
  profileLabel.value = state.profiles[profileSelect.value] ?? ''
  updateInput()
})
dialogue.addEventListener('change', render)
saveMemory.addEventListener('click', () => {
  const selected = dialogue.querySelector(':checked')
  if (!selected) return
  updateSession('memory', { revision: state.revision, index: Number(selected.value) },
    '기억을 저장하지 못했어요. 다시 시도해 주세요.')
})
clearMemory.addEventListener('click', () => {
  updateSession('memory', { revision: state.revision, index: null },
    '기억을 지우지 못했어요. 다시 시도해 주세요.')
})
document.querySelector('#profile-form').addEventListener('submit', (event) => {
  event.preventDefault()
  updateSession('profile', { revision: state.revision, label: profileLabel.value },
    '이름을 바꾸지 못했어요. 다시 시도해 주세요.')
})
document.querySelector('#next-utterance').addEventListener('click', () => {
  utterance.value = demoNextUtterance
  updateInput()
})
document.querySelector('#reset').addEventListener('click', () => {
  utterance.value = ''
  updateInput()
  utterance.focus()
})

const events = new EventSource('/rehearsal/events')
events.onmessage = ({ data }) => {
  connected = true
  const next = JSON.parse(data)
  if (next.revision < state.revision) return
  if (next.revision > state.revision) clearGlasses()
  if (next.profile !== state.profile) {
    const selected = dialogue.querySelector(':checked')
    if (selected) selected.checked = false
  }
  state = next
  if (!pendingEdits) syncFields()
  render()
}
events.onerror = () => {
  connected = false
  state = initialState
  clearGlasses()
  render()
}

const glassesPage = new URLSearchParams(location.search).has('g2')
if (glassesPage) startGlasses().catch((error) => {
  glassesError = 'G2 시뮬레이터 화면을 열지 못했어요.'
  console.error(error)
  render()
})

async function startGlasses() {
  const bridge = await waitForEvenAppBridge()
  const container = { containerID: 1, containerName: 'question' }
  const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
    containerTotalNum: 1,
    textObject: [new TextContainerProperty({
      ...container,
      xPosition: 24,
      yPosition: 118,
      width: 528,
      height: 52,
      paddingLength: 4,
      // Keep the container present when its visible line is blank.
      content: ' ',
      isEventCapture: 1,
    })],
  }))
  if (result !== 0) throw new Error(`G2 startup failed (${result})`)

  let displayWork = Promise.resolve()
  let displayVersion = 0
  const write = (content) => bridge.textContainerUpgrade(new TextContainerUpgrade({
    ...container,
    content: content || ' ',
  }))

  function enqueue(work) {
    displayWork = displayWork.then(work).catch((error) => {
      glassesError = 'G2 화면을 갱신하지 못했어요. 시뮬레이터를 다시 열어 주세요.'
      console.error(error)
      render()
    })
  }

  clearGlasses = () => {
    displayVersion += 1
    enqueue(async () => {
      if (!await write('')) throw new Error('G2 clear failed')
    })
  }

  function showQuestion({ revision, questions }, index, version) {
    enqueue(async () => {
      if (version !== displayVersion) return
      if (!await write(questions[index])) throw new Error('G2 text update failed')
      if (version !== displayVersion) return
      const shown = await post('shown', { revision, index })
      if (shown.status === 409) {
        if (!await write('')) throw new Error('G2 clear failed')
      } else if (!shown.ok) {
        throw new Error('mirror update failed')
      }
    })
  }

  let tappedVersion
  let candidate
  const unsubscribe = bridge.onEvenHubEvent(async ({ sysEvent, textEvent }) => {
    if (!sysEvent && !textEvent) return
    const type = sysEvent
      ? sysEvent.eventType ?? OsEventTypeList.CLICK_EVENT
      : textEvent.eventType
    if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) {
      enqueue(() => bridge.shutDownPageContainer(1))
      return
    }
    if (type === OsEventTypeList.SYSTEM_EXIT_EVENT || type === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
      displayVersion += 1
      unsubscribe()
      return
    }
    if (!connected || pendingEdits || !state.profile || !state.input.trim()) return
    const version = displayVersion
    if (type === OsEventTypeList.SCROLL_TOP_EVENT || type === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
      if (!candidate || candidate.questions.length < 2 || candidate.revision !== state.revision || state.phase !== 'shown') return
      const index = type === OsEventTypeList.SCROLL_TOP_EVENT ? 1 : 0
      showQuestion(candidate, index, version)
      return
    }
    if (type !== OsEventTypeList.CLICK_EVENT) return
    if (tappedVersion === version) return
    tappedVersion = version

    try {
      const response = await post('candidate', { revision: state.revision })
      if (response.status === 409 || version !== displayVersion) return
      if (!response.ok) throw new Error('candidate unavailable')
      const result = await response.json()
      if (!result.questions?.length || version !== displayVersion) return
      candidate = result
      showQuestion(candidate, 0, version)
    } catch {
      if (version !== displayVersion) return
      localError = '질문 요청을 처리하지 못했어요. 로컬 서버 연결을 확인해 주세요.'
      render()
    }
  })
}
