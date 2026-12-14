판정: FIX

1. `app/src/tagger-state.js:tagFromEvent`는 `textEvent`의 `eventType`이 undefined일 때(CLICK의 0은 직렬화에서 빠집니다) null을 돌려줍니다. 사양은 undefined를 PICK으로 보는데, 입력을 받는 컨테이너가 텍스트라서 실기기에서는 클릭이 `textEvent`로 올 가능성이 높고, 그러면 PICK이 전부 버려집니다. 테스트는 `sysEvent: {}`만 확인합니다.
2. 같은 함수는 `sysEvent`가 있으면 PICK 외 값을 모두 null로 만듭니다. 시뮬레이터가 스크롤을 `sysEvent`로 보내면 POINT와 TAKE가 사라지고, 첫 TAKE가 없으니 t0도 시작되지 않습니다. 세 이벤트 경로를 모두 받도록 고치고 테스트에 `textEvent {}`와 `sysEvent`의 1·2를 추가해야 합니다.
3. `tagger-state.js:applyTag`의 `take: state.take || next.take`는 두 번째 TAKE부터 이전 번호를 씁니다. T2를 누르면 플래시가 `[ TAKE ] S1 T1`로 나가고 이벤트의 take 값도 틀립니다. TAKE일 때는 `next.take`를 써야 합니다.
4. `tagger-state.test.js`의 갈로아 테스트는 `state.take`만 비교하고 `result.event.take`와 플래시 문구는 보지 않아 위 결함을 통과시킵니다. 이벤트의 scene·take와 플래시 줄을 단언해야 합니다.
5. `app/src/tagger-client.js:flush`는 `/start` 전의 409나 400 같은 영구 오류에도 항목을 큐에 남기고 `relay?`만 반복합니다. 리허설 중 `/start` 전에 누른 TAKE가 큐 맨 앞에 막혀 이후 태그가 전부 전송되지 않으니, 4xx는 버리거나 따로 표시해야 합니다.
6. 같은 `flush`는 큐를 다음 `postTag` 때만 비웁니다. 릴레이가 복구돼도 누르지 않으면 큐가 남으므로, 실패 후 주기적 재시도가 필요합니다.
