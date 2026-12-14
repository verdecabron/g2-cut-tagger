#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

function check() {
  const { values } = parseArgs({ options: {
    stage: { type: 'string' },
    session: { type: 'string' },
    judge: { type: 'boolean' },
    fallback: { type: 'boolean' },
    package: { type: 'string' },
  } });
  const { stage, session, judge, fallback } = values;
  if (!['1', '2', '3', '4', '4b', '4c', '5', '6', '7', '8', '9', '10', 'final'].includes(stage)) {
    throw new Error('--stage <항목 번호|final>이 필요합니다.');
  }
  if (judge && !['9', 'final'].includes(stage)) throw new Error('--judge는 9번과 최종 점검에만 씁니다.');
  if (fallback && !['5', 'final'].includes(stage)) throw new Error('--fallback은 5번과 최종 점검에만 씁니다.');
  if (session && !/^[\w-]+$/.test(session)) throw new Error('잘못된 세션 ID입니다.');

  let failed = 0;
  function run(label, verify) {
    try {
      console.log(`PASS ${label} · ${verify()}`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL ${label} · ${error.message}`);
    }
  }
  function artifact(name) {
    if (!session) throw new Error('이 단계의 --session <세션 ID>가 필요합니다.');
    return readFileSync(join('out', session, name), 'utf8');
  }
  const verify = (condition, message) => {
    if (!condition) throw new Error(message);
  };

  if (['2', '3', '4', '4b', '4c', '5', '9', '10', 'final'].includes(stage)) {
    run('세션 산출물 다섯', () => {
      for (const name of ['events.jsonl', 'tags.json', 'markers.xml', 'markers.csv', 'shotlog.md']) artifact(name);
      verify(JSON.parse(artifact('tags.json')).session_id === session, 'tags.json의 세션이 다릅니다.');
      return session;
    });
    run('markers.xml 구조', () => {
      const xml = artifact('markers.xml');
      verify(/<sequence[\s>]/.test(xml) && /<timebase>\s*60\s*<\/timebase>/.test(xml) &&
        /<ntsc>\s*TRUE\s*<\/ntsc>/i.test(xml) && /<marker>/.test(xml), 'sequence, timebase 60, ntsc TRUE, marker가 필요합니다.');
      return '59.94 시퀀스';
    });
    run('shotlog 절 셋', () => {
      const headings = artifact('shotlog.md').split('\n').filter(line => /^#+\s/.test(line)).join(' ');
      verify(['테이크', '훅', '용어'].every(heading => headings.includes(heading)), '테이크·훅·용어 절이 필요합니다.');
      return '테이크·훅·용어';
    });
  }
  if (stage === '3') {
    run('PD 발신 프레임', () => {
      const rawEvents = artifact('events.jsonl').trim().split('\n').map(line => JSON.parse(line));
      const events = rawEvents.filter(event => event.status === 'recorded' && event.source === 'pd');
      const t0 = events[0];
      verify(t0?.tag === 'TAKE' && typeof t0.clockId === 'string' && t0.clockId.length > 0, '첫 PD TAKE와 clockId가 필요합니다.');
      const markers = [...artifact('markers.xml').matchAll(/<marker>\s*([\s\S]*?)<\/marker>/g)];
      verify(markers.length === events.length, 'PD 원장과 XML 마커 건수가 다릅니다.');
      const labels = events.map(event => event.tag);
      verify(labels.join(' ') === 'TAKE TAKE PICK POINT', 'PD 시연의 TAKE 두 건, PICK, POINT 순서가 다릅니다.');
      for (const [index, event] of events.entries()) {
        verify(event.clockId === t0.clockId && Number.isFinite(event.sentMs) && event.sentMs >= t0.sentMs, 'PD 발신 시계 또는 epoch가 다릅니다.');
        const expected = Math.floor((event.sentMs - t0.sentMs) * 60 / 1001);
        const xml = markers[index][1];
        const actual = xml.match(/<in>\s*(\d+)\s*<\/in>/)?.[1];
        const label = xml.match(/<name>\s*(TAKE|PICK|POINT)\s*<\/name>/)?.[1];
        verify(label === labels[index] && Number(actual) === expected,
          `마커 ${index + 1}, 기대 ${labels[index]} ${expected}, 실제 ${label} ${actual}`);
      }
      // markers.csv(Premiere 내보내기 형식, HH;MM;SS;FF 59.94 논드롭)도 같은 원장 계산과 맞아야 한다(12/14 밤 Vooy V8).
      const csvPath = `out/${session}/markers.csv`;
      const csvLines = existsSync(csvPath) ? readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '').trim().split('\n') : [];
      const csvIsPremiere = (csvLines[0] || '').split(',').length >= 3; // 견본 demo/premiere-marker-export.csv 와 같은 여섯 열일 때만 검사
      if (csvIsPremiere) {
        const rows = csvLines.slice(1)
          .map(line => line.split(',')).filter(cells => /^(TAKE|PICK|POINT)$/.test(cells[0] || ''));
        verify(rows.length === events.length, `CSV 마커 ${rows.length}건, 원장 ${events.length}건`);
        for (const [index, cells] of rows.entries()) {
          const parts = (cells[2] || '').split(/[;:]/).map(Number);
          const frames = parts.length === 4 ? ((parts[0] * 60 + parts[1]) * 60 + parts[2]) * 60 + parts[3] : NaN;
          const expected = Math.floor((events[index].sentMs - t0.sentMs) * 60 / 1001);
          verify(cells[0] === labels[index] && frames === expected, `CSV ${index + 1}, 기대 ${labels[index]} ${expected}, 실제 ${cells[0]} ${frames}`);
        }
      }
      return `${markers.length}개 모두 일치${csvIsPremiere ? ', CSV 일치' : ''}`;
    });
  }
  if (stage === '10') {
    run('호스트 입력과 충돌', () => {
      const events = artifact('events.jsonl').trim().split('\n').map(line => JSON.parse(line));
      verify(events.some(event => event.source === 'pd' && event.tag === 'TAKE' && event.status === 'recorded'),
        '기준 PD TAKE가 필요합니다.');
      verify(events.some(event => event.source === 'host' && event.tag === 'TAKE' &&
        event.status === 'dup' && event.reason === 'cross-role-take'), '역할 간 TAKE 충돌 근거가 필요합니다.');
      verify(!events.some(event => event.source === 'host' && event.tag === 'PICK' && event.status === 'recorded'),
        '호스트 PICK이 기록됐습니다.');
      const tags = JSON.parse(artifact('tags.json')).events;
      verify(!events.some(event => event.source === 'host' && event.tag === 'POINT' && event.status === 'recorded'),
        '호스트 POINT가 기록됐습니다(호스트는 다시·다음뿐).');
      verify(tags.some(event => event.source === 'host' && event.tag === 'NEXT'), '호스트 NEXT의 역할 기록이 필요합니다.');
      return '역할 간 TAKE 충돌과 호스트 NEXT';
    });
  }
  if (stage === '4b') {
    run('용어 풀이 형식', () => {
      const terms = JSON.parse(artifact('terms.json'));
      const list = Array.isArray(terms) ? terms : Object.entries(terms).map(([term, value]) =>
        typeof value === 'string' ? { term, text: value } : { ...value, term });
      verify(list.length > 0, '풀이가 비어 있습니다.');
      for (const item of list) {
        const term = item.term ?? item.display ?? item.name;
        const explanation = (item.text ?? item.explain ?? item.explanation ?? '').trim();
        const sentences = explanation.match(/[.!?。！？]+/g) ?? [];
        verify(term && explanation && [...explanation].length <= 20 && sentences.length <= 1 &&
          !explanation.includes(term), `풀이가 형식에 맞지 않습니다 (${term ?? '표시명 없음'}).`);
      }
      return `${list.length}개`;
    });
  }
  if (['5', 'final'].includes(stage)) {
    run('데모 캡처', () => {
      const captures = fallback ? ['pick', 'stop'] : ['pick', 'term', 'scene', 'stop'];
      for (const name of captures) {
        const file = `ralph/demo-${name}.png`;
        verify(readFileSync(file).subarray(0, 8).toString('hex') === '89504e470d0a1a0a', `${file}의 PNG 서명이 잘못되었습니다.`);
      }
      return `${captures.length}개`;
    });
    run('데모 PICK·POINT', () => {
      const tags = JSON.parse(artifact('tags.json')).events;
      verify(['PICK', 'POINT'].every(tag => tags.some(event => event.tag === tag)), 'PICK과 POINT가 각각 한 건 이상 필요합니다.');
      return session;
    });
    if (!fallback) run('데모 훅 전사', () => {
      const section = artifact('shotlog.md').match(/^#+\s+.*훅.*\n([\s\S]*?)(?=^#+\s|(?![\s\S]))/m)?.[1] ?? '';
      verify(/만악의\s*근원|몸에\s*독을\s*쌓고/.test(section), '38초 또는 91초 훅 전사가 필요합니다.');
      return '훅 절의 데모 문구';
    });
  }
  if (stage === '1') {
    run('웹앱과 상태 테스트', () => {
      for (const path of ['app/tagger.html', 'app/src/tagger.js', 'app/src/tagger-state.test.js']) {
        verify(readFileSync(path, 'utf8').trim(), `${path}이 비어 있습니다.`);
      }
      return '안경 진입점과 상태 테스트';
    });
  }
  if (['6', 'final'].includes(stage)) {
    run('제출 설명문', () => {
      const submission = readFileSync('ralph/submission.md', 'utf8');
      const headings = [...submission.matchAll(/^#+\s+(?:\*\*)?([①②③④])/gm)].map(match => match[1]);
      verify(headings.join('') === '①②③④', '①~④ 절 제목을 순서대로 적습니다.');
      verify([...submission].length <= 3000, '3000자 이내로 씁니다.');
      verify(submission.includes('markers.xml'), 'Premiere XML 가져오기 경로가 필요합니다.');
      const plan = readFileSync('ralph/fix_plan.md', 'utf8');
      const hostAccepted = /^\| \[x\] \| 10\. /m.test(plan);
      verify(submission.includes(hostAccepted ? '호스트 모드: 시뮬레이터 검증' : '호스트 모드: 미검증'),
        '검토된 호스트 상태를 적습니다.');
      return `${[...submission].length}자`;
    });
  }
  if (stage === '7') {
    run('Premiere 샘플', () => {
      verify(/<marker>/.test(readFileSync('ralph/sample-markers.xml', 'utf8')), 'XML 마커가 필요합니다.');
      verify(readFileSync('ralph/sample-markers.csv', 'utf8').trim().split('\n').length >= 2, 'CSV 예시 행이 필요합니다.');
      return 'XML·CSV';
    });
  }
  if (stage === '8') {
    run('Even Hub 패키지', () => {
      const manifest = JSON.parse(readFileSync('app/app.json', 'utf8'));
      verify(Array.isArray(manifest.network) && manifest.network.length, '매니페스트에 network 항목이 필요합니다.');
      verify(values.package?.endsWith('.ehpk') && statSync(values.package).size > 0,
        '이번 실행에서 만든 .ehpk가 필요합니다.');
      return '.ehpk';
    });
  }
  if (judge) {
    run('풀었나 판정', () => {
      const result = spawnSync(process.execPath, ['tools/judge-eval.mjs'], { cwd: 'app', encoding: 'utf8', timeout: 120_000 });
      verify(!result.error && result.status === 0 && !result.signal,
        `judge-eval 실행 실패 (exit ${result.status ?? '-'}, signal ${result.signal ?? '-'}, ${result.error?.code ?? '-'})`);
      const scores = [...result.stdout.matchAll(/^일치\s+([0-9]+)\s*\/\s*([0-9]+)\s*$/gm)];
      const score = Number(scores[0]?.[1]);
      verify(scores.length === 1 && scores[0][2] === '9' && score >= 7 && score <= 9, '일치 n/9 한 줄과 7점 이상이 필요합니다.');
      return `일치 ${score}/9`;
    });
  }
  if (!failed) console.log(`check-good PASS · 항목 ${stage}`);
  return failed ? 1 : 0;
}

try {
  process.exitCode = check();
} catch (error) {
  console.error(`FAIL check-good · ${error.message}`);
  process.exitCode = 1;
}
