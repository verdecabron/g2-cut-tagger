export const storageKey = 'muddukdduk-repeat-v1'
export const questionVersion = 1
export const outcomes = ['used', 'adapted', 'skipped']
export const reasons = ['natural', 'off-topic', 'wrong-timing', 'wording']
const sources = ['current', 'memory', 'generic']
const ending = /(?:^|[\s,.!?])(?:이만|끊을게요?|끊자|그만(?:하자|할게요?)|잘\s?자요?|안녕히 가세요|(?:다음에|나중에)\s+(?:얘기|이야기|통화)(?:하자|해요)|이제 가봐야 해요?)[\s,.!?]*$/
const smallTalk = /^(?:(?:어|응)[,.]?\s+)?(?:오늘\s+)?(?:밥\s*(?:묵었다|묵었나|먹었어|먹었나)|응|어|그래|그냥|별일 없어|잘 지내|뭐 그냥|모르겠어)(?:[\s,.!?]*)$/
const currentCues = [
  [/(?:처음|시작했|시작했어)/, '해보니까 어땠어?'],
  [/(?:끝났|마쳤|다녀왔|갔다 왔)/, '어땠어?'],
  [/(?:고민|어렵|힘들|지쳤|피곤)/, '뭐가 제일 힘들었어?'],
  [/(?:바뀌|달라졌|생각보다)/, '어떤 게 달랐어?'],
  [/(?:갈까|할까|해볼|시작할|배울|가려고|하려고)/, '뭐가 제일 궁금해?'],
  [/(?:좋았|재밌었|재미있었|즐거웠)/, '뭐가 제일 좋았어?'],
]

function validText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0
    && value.length <= maxLength && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)
}

export function validQuestion(value) {
  return validText(value, 24) && value.endsWith('?')
    && /[가-힣]/.test(value) && !/[?？]/.test(value.slice(0, -1))
}

function feedbackRecord(record) {
  if (!sources.includes(record?.source) || !outcomes.includes(record.outcome)
    || (record.reason !== null && !reasons.includes(record.reason))
    || !Number.isInteger(record.questionVersion) || record.questionVersion < 1
    || record.questionVersion > questionVersion) return null
  const { source, outcome, reason, questionVersion: version } = record
  return { source, outcome, reason, questionVersion: version }
}

function uniqueRecords(records, key, validate) {
  const result = []
  const seen = new Set()
  if (!Array.isArray(records)) return result
  for (const record of records) {
    const clean = validate(record)
    if (!clean || seen.has(clean[key])) continue
    seen.add(clean[key])
    result.push(clean)
  }
  return result
}

export function readState(storage) {
  const raw = storage.getItem(storageKey)
  let saved
  try {
    saved = JSON.parse(raw)
  } catch {
    saved = null
  }
  const contacts = uniqueRecords(saved?.contacts, 'id', contact => {
    if (!validText(contact?.id, 64) || !validText(contact.alias, 24)) return null
    const { id, alias, memory } = contact
    const cleanMemory = validText(memory?.id, 64) && validText(memory.note, 120)
      ? { id: memory.id, note: memory.note, question: validQuestion(memory.question) ? memory.question : '' }
      : null
    return { id, alias, memory: cleanMemory }
  })
  const feedback = uniqueRecords(saved?.feedback, 'conversation', record => {
    const clean = feedbackRecord(record)
    return clean && validText(record.conversation, 64) ? { conversation: record.conversation, ...clean } : null
  })
  const selected = contacts.some(contact => contact.id === saved?.selected) ? saved.selected : ''
  return { selected, contacts, feedback }
}

export function writeState(storage, update) {
  const next = update(readState(storage))
  storage.setItem(storageKey, JSON.stringify(next))
  return next
}

export function addContact(state, id, alias) {
  return { ...state, selected: id, contacts: [...state.contacts, { id, alias, memory: null }] }
}

export function saveMemory(state, id, expected, memory) {
  const contact = state.contacts.find(contact => contact.id === id)
  if (!contact || JSON.stringify(contact.memory) !== JSON.stringify(expected)) {
    throw new Error('다른 탭에서 이 상대의 기억을 바꿨습니다. 다시 확인해 주세요.')
  }
  return {
    ...state,
    contacts: state.contacts.map(contact => contact.id === id ? { ...contact, memory } : contact),
  }
}

function questionFromMemory(memory) {
  if (!memory) return ''
  if (validQuestion(memory.question)) return memory.question
  const topic = memory.note.match(/^([가-힣0-9 ]{1,13}?)(?:을|를|이|가|은|는)?\s+(?:시작|배우|가기로|다녀오기로|준비|신청|예약|있다|있다고)/)?.[1].trim()
  return topic && /[가-힣]/.test(topic) ? `‘${topic}’ 얘기는 어때?` : ''
}

export function suggest(input, memory) {
  const utterance = input.trim()
  if (!utterance || ending.test(utterance)) return null
  if (smallTalk.test(utterance)) {
    const question = questionFromMemory(memory)
    return question ? { text: question, source: 'memory' } : { text: '오늘 하루 어땠어?', source: 'generic' }
  }
  const cue = currentCues.find(([pattern]) => pattern.test(utterance))
  return cue ? { text: cue[1], source: 'current' } : { text: '그 얘기 조금 더 해줄래?', source: 'generic' }
}

export function recordFeedback(state, conversation, source, outcome, reason) {
  if (!sources.includes(source) || !outcomes.includes(outcome) || (reason && !reasons.includes(reason))) return state
  if (state.feedback.some(record => record.conversation === conversation)) return state
  return {
    ...state,
    feedback: [...state.feedback, { conversation, source, outcome, reason: reason || null, questionVersion }],
  }
}

export function exportFeedback(state) {
  return {
    records: state.feedback.map(feedbackRecord).filter(Boolean),
  }
}
