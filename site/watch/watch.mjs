const player = document.querySelector('#player')
const video = player.querySelector('video')
const button = player.querySelector('button')
const heading = document.querySelector('h1')
const report = document.querySelector('#report')
const status = document.querySelector('[role=status]')

function message(text) {
  player.hidden = true
  status.hidden = false
  status.textContent = text
}

// Only the encrypted record goes on Pages. The key stays in the shared
// URL fragment and is never sent to the site or included in link previews.
async function readVideo(fragment) {
  const match = /^#[a-z0-9-]{1,48}-([a-zA-Z0-9_-]{22})$/.exec(fragment)
  if (!match) throw new Error('Missing link')
  const raw = Uint8Array.from(atob(match[1].replaceAll('-', '+').replaceAll('_', '/') + '=='), x => x.charCodeAt(0))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fragment))
  const id = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('')
  const response = await fetch('./links/' + id + '.bin', { credentials:'omit' })
  if (!response.ok) throw new Error('Unavailable')
  const record = new Uint8Array(await response.arrayBuffer())
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt'])
  const bytes = await crypto.subtle.decrypt({name:'AES-GCM', iv:record.slice(0,12)}, key, record.slice(12))
  const data = JSON.parse(new TextDecoder().decode(bytes))
  const url = new URL(data.src)
  if (url.origin !== 'https://bjbvqvzbzczjbatgmccb.supabase.co' ||
      !url.pathname.startsWith('/storage/v1/object/sign/swishdm-audit-private/') ||
      !url.searchParams.has('token') || !/^\/compare\/[a-z2-7]{20}\/$/.test(data.report) ||
      !Number.isFinite(data.expires) || !data.poster.startsWith('data:image/jpeg;base64,')) {
    throw new Error('Invalid record')
  }
  return data
}

async function openVideo() {
  const data = await readVideo(location.hash)
  if (Date.now() >= data.expires) {
    message('This video link has expired. Reply to the original message for a fresh link.')
    return
  }
  heading.textContent = data.title
  document.title = data.title + ' | SwishDM'
  report.href = data.report
  report.hidden = false
  button.querySelector('small').textContent = data.duration
  video.addEventListener('error', () => {
    message('The video couldn’t load. Try opening the link again, or open your report above.')
  })
  video.setAttribute('aria-label', data.title + ' with captions')
  video.poster = data.poster
  video.controls = false
  video.src = data.src
  status.hidden = true
  player.hidden = false
  button.hidden = false
  button.addEventListener('click', () => {
    button.hidden = true
    video.controls = true
    video.focus({ preventScroll:true })
    video.play().catch(() => {
      // The native controls remain usable if the browser blocks playback.
      video.controls = true
    })
  }, {once:true})
}

window.addEventListener('hashchange', () => location.reload())
openVideo().catch(() => message('Open the full link from your message to watch this video.'))
