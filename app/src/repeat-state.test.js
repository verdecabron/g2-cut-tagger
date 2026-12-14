import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addContact, exportFeedback, readState, recordFeedback, saveMemory, storageKey, suggest, writeState,
} from './repeat-state.js'

test('a new visit retains the chosen alias and only that contact’s memory', () => {
  const storage = new Map()
  storage.getItem = storage.get.bind(storage)
  storage.setItem = storage.set.bind(storage)
  const memory = { id: 'first', note: '도예 수업을 시작한다고 했다', question: '' }
  writeState(storage, state => addContact(state, 'one', '엄마'))
  writeState(storage, state => saveMemory(state, 'one', null, memory))
  writeState(storage, state => addContact(state, 'two', '친구'))

  const visit = readState(storage)
  assert.equal(visit.selected, 'two')
  assert.equal(visit.contacts.find(contact => contact.id === visit.selected).memory, null)
  assert.equal(visit.contacts.find(contact => contact.id === 'one').memory.note, memory.note)
  const memoryEditedFromFirstTab = saveMemory(visit, 'one', memory, { ...memory, id: 'second' })
  assert.equal(memoryEditedFromFirstTab.selected, 'two')
  assert.equal(memoryEditedFromFirstTab.contacts[0].memory.id, 'second')
  const back = writeState(storage, state => ({ ...state, selected: 'one' }))
  assert.equal(suggest('어, 오늘 밥 묵었다.', back.contacts[0].memory).text, '‘도예 수업’ 얘기는 어때?')
})

test('an older memory draft cannot replace or remove a newer saved memory', () => {
  const fresh = { id: 'first', note: '도예 수업', question: '도예 수업은 어땠어?' }
  const contact = addContact({ contacts: [], feedback: [] }, 'one', '엄마')
  const current = saveMemory(contact, 'one', null, fresh)
  const replacement = { ...fresh, id: 'replacement' }
  const updated = saveMemory(current, 'one', fresh, replacement)
  assert.throws(() => saveMemory(updated, 'one', fresh, null), /다른 탭/)
  assert.deepEqual(updated.contacts[0].memory, replacement)
  assert.equal(saveMemory(updated, 'one', replacement, null).contacts[0].memory, null)
})

test('a tap uses current context before memory and stays blank on clear endings', () => {
  const memory = { note: '도예 수업을 시작한다고 했다', question: '도예 수업은 어땠어?' }
  assert.deepEqual(suggest('운전을 처음 해봤어.', memory), { text: '해보니까 어땠어?', source: 'current' })
  assert.deepEqual(suggest('밥 묵었다', memory), { text: memory.question, source: 'memory' })
  assert.equal(suggest('밥 묵었다', { note: '지난 번 이야기', question: '' }).source, 'generic')
  for (const phrase of ['', '그만하자', '나중에 얘기하자', '나중에 이야기하자', '끊을게요', '잘 자요', '나중에 얘기해요', '지금 버스 왔다. 나중에 얘기하자.']) {
    assert.equal(suggest(phrase, memory), null)
  }
  assert.equal(suggest('너무 힘들어서 그만 두고 싶어', memory).source, 'current')
  assert.equal(suggest('왜 그렇게 그만하자고 해?', memory).source, 'generic')
})

test('feedback requires an explicit outcome, is idempotent across reloads and exports no free text', () => {
  const storage = {
    raw: null,
    getItem() { return this.raw },
    setItem(key, value) { assert.equal(key, storageKey); this.raw = value },
  }
  writeState(storage, state => addContact(state, 'personal-id', '개인 별명'))
  writeState(storage, state => saveMemory(state, 'personal-id', null, { note: '비공개 기억', question: '대답해 줄래?' }))
  writeState(storage, state => recordFeedback(state, 'abc', 'memory', '', 'natural'))
  assert.deepEqual(exportFeedback(readState(storage)), { records: [] })
  writeState(storage, state => recordFeedback(state, 'abc', 'memory', 'used', 'natural'))
  writeState(storage, state => recordFeedback(state, 'abc', 'current', 'skipped', 'off-topic'))
  writeState(storage, state => recordFeedback(state, 'def', 'generic', 'adapted', ''))
  assert.deepEqual(exportFeedback(readState(storage)), {
    records: [
      { source: 'memory', outcome: 'used', reason: 'natural', questionVersion: 1 },
      { source: 'generic', outcome: 'adapted', reason: null, questionVersion: 1 },
    ],
  })
})

test('corrupt storage can recover and keeps well-formed data from mixed records', () => {
  const storage = {
    raw: '{bad JSON',
    getItem() { return this.raw },
    setItem(key, value) { assert.equal(key, storageKey); this.raw = value },
  }
  assert.deepEqual(readState(storage), { selected: '', contacts: [], feedback: [] })
  writeState(storage, state => addContact(state, 'one', '엄마'))
  assert.equal(readState(storage).selected, 'one')

  const goodFeedback = { conversation: 'abc', source: 'memory', outcome: 'used', reason: null, questionVersion: 1 }
  storage.raw = JSON.stringify({
    selected: 'missing',
    contacts: [
      null,
      { id: 'two', alias: '친구', memory: { id: 'mem', note: '도예 수업을 시작한다고 했다', question: '한글이지만 물음표가 없는 문장' } },
      { id: 'two', alias: '중복' },
      { id: 'three', alias: '동생', memory: { id: 'long', note: '기억 한 줄', question: '나'.repeat(24) + '?' } },
      { id: 'four', alias: '엄마', memory: { id: 'valid', note: '기억 한 줄', question: '잘 지내고 있어?' } },
    ],
    feedback: [
      { ...goodFeedback, source: '개인적인 내용' }, goodFeedback,
      { ...goodFeedback, outcome: 'skipped' },
      { ...goodFeedback, conversation: 'invalid', reason: '자유 입력' },
      { ...goodFeedback, conversation: 'invalid-version', questionVersion: '1' },
    ],
  })
  const restored = readState(storage)
  assert.equal(restored.selected, '')
  assert.deepEqual(restored.contacts.map(contact => contact.memory.question), ['', '', '잘 지내고 있어?'])
  assert.equal(restored.contacts[0].memory.note, '도예 수업을 시작한다고 했다')
  assert.deepEqual(restored.feedback, [goodFeedback])
  const untouched = { ...restored, feedback: [...restored.feedback, { ...goodFeedback, outcome: '비공개 문장' }] }
  assert.deepEqual(exportFeedback(untouched), { records: [{ source: 'memory', outcome: 'used', reason: null, questionVersion: 1 }] })
})
