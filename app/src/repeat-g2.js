import {
  CreateStartUpPageContainer, OsEventTypeList, TextContainerProperty, TextContainerUpgrade, waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import { postRepeat } from './repeat-relay-client.js'

export async function startRepeatGlasses(status) {
  const bridge = await waitForEvenAppBridge()
  const container = { containerID: 1, containerName: 'repeat-question' }
  const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
    containerTotalNum: 1,
    textObject: [new TextContainerProperty({
      ...container, xPosition: 24, yPosition: 118, width: 528, height: 52,
      paddingLength: 4, content: ' ', isEventCapture: 1,
    })],
  }))
  if (result !== 0) throw new Error(`G2 startup failed (${result})`)

  let current = null
  let tapped = null
  let pending = Promise.resolve()
  let lastWrite = 0
  const events = new EventSource('/repeat-relay/simulator')

  async function write(text, expected) {
    const delay = 120 - (performance.now() - lastWrite)
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
    if (current !== expected) return false
    lastWrite = performance.now()
    if (!await bridge.textContainerUpgrade(new TextContainerUpgrade({ ...container, content: text || ' ' }))) {
      throw new Error('G2 text update failed')
    }
    return true
  }

  function enqueue(work) {
    pending = pending.then(work).catch(() => {
      status.textContent = 'G2 시뮬레이터 화면을 갱신하지 못했습니다.'
    })
  }

  function replace(next) {
    current = next
    tapped = null
    enqueue(() => write('', next))
  }

  events.onmessage = ({ data }) => {
    const next = JSON.parse(data)
    if (next.revision === current?.revision && next.lease === current.lease) return
    replace(next)
    status.textContent = 'G2 시뮬레이터가 연결되었습니다.'
  }
  events.onerror = () => {
    replace(null)
    status.textContent = 'G2 시뮬레이터 연결을 다시 시도합니다.'
  }

  const unsubscribe = bridge.onEvenHubEvent(({ sysEvent, textEvent }) => {
    if (!sysEvent && !textEvent) return
    const type = (sysEvent || textEvent).eventType ?? OsEventTypeList.CLICK_EVENT
    if (type !== OsEventTypeList.CLICK_EVENT || !current?.revision || tapped === current) return
    const expected = current
    tapped = expected
    enqueue(async () => {
      let displayed = false
      let acknowledged = false
      try {
        if (current !== expected) return
        const candidate = await postRepeat('candidate', expected)
        if (candidate.status === 409 || current !== expected) return
        if (!candidate.ok) throw new Error('Repeat question unavailable')
        const { question } = await candidate.json()
        if (!question) return
        displayed = await write(question, expected)
        if (!displayed || current !== expected) return
        const acknowledgement = await postRepeat('shown', expected)
        acknowledged = acknowledgement.ok
        if (!acknowledged && acknowledgement.status !== 409) throw new Error('Repeat mirror unavailable')
      } finally {
        if (!acknowledged && current === expected) {
          tapped = null
          if (displayed) await write('', expected)
        }
      }
    })
  })

  window.addEventListener('pagehide', () => {
    unsubscribe()
    events.close()
    replace(null)
  }, { once: true })
}
