const simulator = new URLSearchParams(location.search).get('g2') === '1'
if (simulator) {
  document.getElementById('repeat-controls').hidden = true
  document.getElementById('repeat-simulator').hidden = false
  const status = document.getElementById('g2-status')
  import('./repeat-g2.js').then(({ startRepeatGlasses }) => startRepeatGlasses(status)).catch(() => {
    status.textContent = 'G2 시뮬레이터 화면을 열지 못했습니다.'
  })
} else {
  import('./repeat.js')
}
