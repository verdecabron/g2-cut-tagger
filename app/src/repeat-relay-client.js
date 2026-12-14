export function postRepeat(path, body) {
  return fetch(`/repeat-relay/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
