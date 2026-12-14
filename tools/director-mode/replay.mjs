import { readFileSync } from 'node:fs'

export const windowSize = 30_000
const files = ['고약사', '갈로아'].map(
  name => new URL('../../docs/research/samples/갈로아2_' + name + '.srt', import.meta.url),
)

function parseTime(time) {
  const [hours, minutes, seconds, millis] = time.split(/[:,]/).map(Number)
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis
}

export function parseSrt(srt) {
  return srt.trim().split(/\r?\n(?:[ \t]*\r?\n)+/).flatMap(block => {
    const [sequence, range, ...body] = block.split(/\r?\n/)
    const match = range?.match(/^(\d\d:\d\d:\d\d,\d{3}) --> (\d\d:\d\d:\d\d,\d{3})$/)
    if (!/^\d+$/.test(sequence) || !match || !body.length) return []
    return [{ start: parseTime(match[1]), end: parseTime(match[2]), text: body.join(' ') }]
  })
}

const composition = /함량|비율|단백질|지방|당류|수분|탄수화물/
const denominator = /(?:\d+\s*(?:g|그램)\s*(?:당|기준)|건조\s*(?:중량|무게|상태|기준)|건물\s*기준|수분\s*(?:제외|포함)|생(?:것|물)\s*기준|전체\s*(?:중량|무게)|식품\s*무게)/i
const hypotheticalPercent = /(?:%|퍼센트|프로)\s*(?:라면|이라면|라고\s*가정)/
const percent = /\d+(?:\.\d+)?\s*(?:%|퍼센트|프로)/
const perWeight = /(?:몸무게|체중)\s*(?:1\s*(?:kg|킬로(?:그램)?)|1\s*킬로|1\s*kg당)/i
const explicitWeight = /\d+\s*(?:kg|킬로(?:그램)?)\s*(?:인|일\s*때|이라면|라면|기준)|(?:몸무게|체중)\s*\d+(?:\.\d+)?\s*(?:kg|킬로(?:그램)?)(?!\s*당)/i
const gramTotal = /(?:^|[^\d])(\d{2,}(?:\.\d+)?)\s*(?:g\b|그램)/i
const pieceCount = /\d+\s*(?:마리|개)(?:만|를|로|면|\s|$)/
const quantifiedProtein = /단백질.{0,14}\d+(?:~\d+)?\s*(?:g\b|그램)/
const unfinished = /(?:이라서|여서|니까|인데|면)[,.]?$/u
const quantity = /(길이|무게|용량|분량|농도|거리|온도)\s*(?:는|이|가|는요|로)?\s*\d+(?:\.\d+)?\s*(?:(?:정도|쯤)\s*)?(?:입니다|이에요|예요|돼요)[,.!?。]?$/u

function specifiesUnit(cue, context, measurement) {
  const prior = context.slice(0, context.indexOf(cue)).slice(-3).map(item => item.text).join(' ')
  return new RegExp(measurement + '\\s*(?:의\\s*)?단위(?:는|가|로)\\s*[가-힣A-Za-z%]+').test(prior)
}

export function findQuestion(current, context, { calculationsOnly = false } = {}) {
  const nearby = context.map(cue => cue.text).join(' ')
  const hasPerWeight = perWeight.test(nearby)
    || /(?:몸무게|체중)\s*1\s*.{0,8}(?:당|에)\s*1\s*g/i.test(nearby)
  const total = current.map(cue => cue.text.match(gramTotal)).find(Boolean)
  if (hasPerWeight && total && !explicitWeight.test(nearby)) {
    const question = `${total[1]}g은 체중 몇 kg 기준인가요?`
    return { kind: 'body-weight', question: question.length <= 24 ? question : '체중 몇 kg 기준인가요?' }
  }
  if (percent.test(nearby) && pieceCount.test(nearby) && !denominator.test(nearby)
    && current.some(cue => quantifiedProtein.test(cue.text))) {
    return { kind: 'denominator', question: '한 마리 몇 그램으로 잡았어요?' }
  }
  if (calculationsOnly) return null
  for (const cue of current) {
    if (percent.test(cue.text) && composition.test(cue.text)
      && !hypotheticalPercent.test(cue.text) && !unfinished.test(cue.text) && !denominator.test(nearby)) {
      return { kind: 'denominator', question: '그 비율은 어떤 기준인가요?' }
    }
    const measured = cue.text.match(quantity)
    if (measured && !specifiesUnit(cue, context, measured[1])) {
      return { kind: 'unit', question: '그 수치의 단위는 뭔가요?' }
    }
  }
  return null
}

export function buildReplay(cues) {
  const ordered = [...cues].sort((a, b) => a.end - b.end)
  const last = ordered.at(-1)?.end || 0
  let previousKind = null
  let previousWindow = -2
  return Array.from({ length: Math.ceil(last / windowSize) }, (_, index) => {
    const end = (index + 1) * windowSize
    const completed = ordered.filter(cue => cue.end <= end)
    const current = completed.filter(cue => cue.end > end - windowSize)
    const context = completed.filter(cue => cue.end > end - 2 * windowSize)
    let result = findQuestion(current, context)
    if (result?.kind === previousKind && index - previousWindow <= 1) result = null
    if (result) {
      previousKind = result.kind
      previousWindow = index
    }
    return { end, question: result?.question || '', kind: result?.kind || null }
  })
}

function loadCues() {
  const cues = files.flatMap(file => parseSrt(readFileSync(file, 'utf8')))
  if (!cues.length) throw new Error('촬영장 자막을 읽지 못했습니다.')
  return cues.sort((a, b) => a.end - b.end)
}

export function loadReplay() {
  return buildReplay(loadCues())
}

export function loadLiveScene(id, finishedAt) {
  const range = { portion: [417_000, 429_000], body: [732_000, 746_000] }[id]
  if (!Array.isArray(range)) return null
  const [start, end] = range
  const cues = loadCues()
  const events = cues.filter(cue => cue.end >= start && cue.end <= end)
  if (finishedAt === undefined) return { start, end, events: [...new Set(events.map(cue => cue.end))] }
  const completed = events.filter(cue => cue.end === finishedAt)
  if (!completed.length) return null
  const context = cues.filter(cue => cue.end <= finishedAt && cue.end > finishedAt - 60_000)
  return { end: finishedAt, question: findQuestion(completed, context, { calculationsOnly: true })?.question || '' }
}
