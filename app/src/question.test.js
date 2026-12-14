import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { demoDialogue, demoNextUtterance } from './demo.js'
import { generateQuestions } from './question.js'

function assistantResponse(text, status = 'completed') {
  return Response.json({
    status,
    output: [{
      type: 'message',
      role: 'assistant',
      content: [{ type: 'output_text', text }],
    }],
  })
}

test('compares an identical next utterance with and without the selected fictional memory', async () => {
  for (const memory of [undefined, ...demoDialogue]) {
    const currentQuestion = '오늘 뭐 묵었어?'
    const rememberedQuestion = memory === demoDialogue[0] ? '무슨 도예 수업 들어?' : '어느 도서관에 가?'
    const expected = memory ? [rememberedQuestion, currentQuestion] : [currentQuestion]
    let calls = 0
    const result = await generateQuestions(demoNextUtterance, memory, {
      apiKey: 'test-key',
      fetchResponse(url, request) {
        calls += 1
        assert.equal(url, 'https://api.openai.com/v1/responses')
        assert.equal(request.method, 'POST')
        assert.equal(request.headers.Authorization, 'Bearer test-key')
        const payload = JSON.parse(request.body)
        assert.equal(payload.model, 'gpt-6-luna')
        assert.deepEqual(JSON.parse(payload.input), {
          currentUtterance: demoNextUtterance,
          ...(memory && { savedUtterance: memory }),
        })
        assert.equal(payload.store, false)
        assert.equal(payload.previous_response_id, undefined)
        return assistantResponse(expected.join('\n'))
      },
    })
    assert.equal(calls, 1)
    assert.deepEqual(result, { questions: expected })
  }
})

test('the conversation-closing marker leaves both displays blank', async () => {
  const result = await generateQuestions('이제 가 봐야겠다. 잘 가!', demoDialogue[0], {
    apiKey: 'test-key',
    fetchResponse: () => assistantResponse('NO_QUESTION'),
  })
  assert.deepEqual(result, { questions: [] })
})

test('uses the saved fictional utterance if both model questions concern the current utterance', async () => {
  const result = await generateQuestions(demoNextUtterance, demoDialogue[0], {
    apiKey: 'test-key',
    fetchResponse: () => assistantResponse('오늘 밥은 뭐 묵었어?\n어디서 먹었어?'),
  })
  assert.deepEqual(result, { questions: ['다음 주 도예 수업은 어때?', '어디서 먹었어?'] })
})

test('requires the expected number of distinct, short one-line Korean questions and a completed response', async () => {
  const samples = [
    [demoDialogue[0], '어떤 꽃이야?'],
    [undefined, '도예 수업 들어?\n어떤 꽃이야?'],
    [demoDialogue[0], '도예 수업 들어?\n어떤 꽃이야?\n물은 얼마나 줘?'],
    [demoDialogue[0], '도예 수업 들어?\n어떤 꽃이야？ 물도 줘?'],
    [undefined, '꽃을 키우다가 제일 힘들게 느꼈던 일은 어떤 일이었어?'],
    [undefined, 'What kind of plant?'],
    [demoDialogue[0], '도예 수업 들어?\n도예 수업 들어?'],
    [undefined, '어떤 꽃이야?', 'incomplete'],
  ]
  for (const [memory, text, status] of samples) {
    const result = await generateQuestions('화분 키워.', memory, {
      apiKey: 'test-key',
      fetchResponse: () => assistantResponse(text, status),
    })
    assert.deepEqual(result, { error: 'invalid_output' })
  }
})

test('rejects missing keys locally and hides upstream errors', async () => {
  assert.deepEqual(await generateQuestions('화분 키워.', undefined, {
    apiKey: '',
    fetchResponse: () => assert.fail('should not call OpenAI'),
  }), { error: 'missing_key' })

  const upstreamError = await generateQuestions('화분 키워.', undefined, {
    apiKey: 'test-key',
    fetchResponse: () => Response.json({ error: 'sensitive details' }, { status: 401 }),
  })
  assert.deepEqual(upstreamError, { error: 'invalid_key' })
})
