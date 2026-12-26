const header = document.querySelector('header')
const menu = header.querySelector('.menu')
const dropdowns = [...header.querySelectorAll('.dropdown button')]
const mobile = matchMedia('(max-width: 1023px)')
const roles = header.querySelector('.roles')
const roleButton = roles.querySelector('.role-button')

// A role link can be bookmarked or shared. Keep the choice on internal pages
// without storing a preference for the next visitor.
function applyRole() {
  const requested = new URLSearchParams(location.search).get('focus')
  const options = [...roles.querySelectorAll('a')]
  const selected = options.find(a => a.dataset.role === requested) || options[0]
  selected.setAttribute('aria-current', 'true')
  roles.hidden = false
  const {role, first} = selected.dataset
  if (!first) return

  const label = selected.querySelector('strong').textContent
  roles.dataset.view = role
  roleButton.querySelector('span').textContent = label
  roleButton.setAttribute('aria-label', label + ' · View by role')
  const grid = document.querySelector('#work .projects')
  if (grid) {
    const cards = [...grid.querySelectorAll('[data-study]')]
    const priority = first.split(' ').map(id => cards.find(a => a.dataset.study === id))
    const other = document.querySelector('.other-projects')
    document.getElementById('project-heading').textContent = label + ' projects.'
    grid.replaceChildren(...priority)
    other.querySelector('.projects').replaceChildren(...cards.filter(a => !priority.includes(a)))
    other.hidden = false
    document.querySelectorAll('.project .number').forEach((number, index) => {
      number.textContent = String(index + 1).padStart(2, '0')
    })
  }
  for (const link of document.querySelectorAll('[data-next]')) link.hidden = link.dataset.next !== role
  for (const link of document.querySelectorAll('a[href*=".html"]:not([data-role],[data-reset])')) {
    if (/^[\w-]+\.html(#.*)?$/.test(link.getAttribute('href'))) link.search = '?focus=' + role
  }
}
applyRole()

if (document.getElementById('blog')) {
  function markSection() {
    const active = location.hash || '#home'
    for (const link of header.querySelectorAll('a[href^="#"]')) {
      if (link.hash === active) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    }
  }
  window.addEventListener('hashchange', markSection)
  markSection()
}

function showDropdown(active = null) {
  for (const trigger of dropdowns) {
    trigger.setAttribute('aria-expanded', trigger === active)
    document.getElementById(trigger.getAttribute('aria-controls')).hidden = trigger !== active
  }
}
function showMenu(open) {
  menu.setAttribute('aria-expanded', open)
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
  document.body.classList.toggle('menu-open', open)
  showDropdown()
}
menu.addEventListener('click', () => showMenu(menu.getAttribute('aria-expanded') !== 'true'))
mobile.addEventListener('change', () => showMenu(false))
for (const button of dropdowns) {
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true'
    if (button === roleButton) showMenu(false)
    showDropdown(open ? button : null)
  })
}
document.addEventListener('click', event => {
  if (event.target.closest('a')) showMenu(false)
  else if (!event.target.closest('.dropdown')) showDropdown()
})
document.addEventListener('focusin', event => {
  if (!header.contains(event.target)) showMenu(false)
  const current = event.target.closest('.dropdown')
  if (!current || !current.querySelector('button[aria-expanded=true]')) showDropdown()
})
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  const expanded = dropdowns.find(button => button.getAttribute('aria-expanded') === 'true')
  if (expanded) {
    showDropdown()
    expanded.focus()
  } else if (document.body.classList.contains('menu-open')) {
    showMenu(false)
    menu.focus()
  }
})
function onScroll() { header.classList.toggle('scrolled', scrollY > 12) }
window.addEventListener('scroll', onScroll, { passive: true })
onScroll()

const switches = document.querySelectorAll('.switches button')
for (const choice of switches) {
  choice.addEventListener('click', () => {
    for (const button of switches) {
      button.setAttribute('aria-pressed', button === choice)
      document.getElementById(button.getAttribute('aria-controls')).hidden = button !== choice
    }
  })
}

const copy = document.querySelector('.copy')
copy.addEventListener('click', async () => {
  const address = document.querySelector('.address a')
  const status = document.querySelector('.direct [role="status"]')
  try {
    await navigator.clipboard.writeText(address.textContent)
    status.textContent = 'Email address copied.'
    copy.textContent = 'Copied'
    setTimeout(() => {
      copy.textContent = 'Copy email'
      status.textContent = ''
    }, 2500)
  } catch {
    const range = document.createRange()
    range.selectNodeContents(address)
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    status.textContent = 'The address is selected. Use your device’s Copy command.'
  }
})

// Drafts use the same browser-only format as the original portfolio blog.
function setupNotes(editor) {
  const prefix = 'prashant-portfolio-note-v1.'
  const button = document.getElementById('new-note')
  const title = document.getElementById('note-title')
  const body = document.getElementById('note-body')
  const status = document.getElementById('note-status')
  const list = document.getElementById('notes-list')
  let editing
  function renderNotes() {
    list.replaceChildren()
    let notes
    try {
      notes = Object.keys(localStorage).filter(key => key.startsWith(prefix)).flatMap(key => {
        try {
          const note = JSON.parse(localStorage.getItem(key))
          if (typeof note?.title === 'string' && typeof note.body === 'string') return [{...note, key}]
        } catch { /* Ignore a malformed draft without hiding other notes. */ }
        return []
      }).sort((a,b) => b.created - a.created)
    } catch {
      status.textContent = 'Browser storage is unavailable. You can still download a Markdown copy.'
      return
    }
    for (const note of notes) {
      const item = document.createElement('article')
      const heading = document.createElement('h3')
      const text = document.createElement('p')
      const edit = document.createElement('button')
      heading.textContent = note.title
      text.textContent = note.body
      edit.className = 'more'
      edit.textContent = 'Edit local note'
      edit.addEventListener('click', () => openEditor(note))
      item.append(heading, text, edit)
      list.append(item)
    }
  }
  function openEditor(note = {}) {
    editing = note
    title.value = note.title || ''
    body.value = note.body || ''
    for (const field of [title,body]) field.setCustomValidity('')
    document.getElementById('editor-title').textContent = note.key ? 'Edit note' : 'Write a note'
    status.textContent = ''
    button.setAttribute('aria-expanded','true')
    button.hidden = list.hidden = true
    editor.hidden = false
    title.focus()
  }
  function closeEditor() {
    editor.hidden = true
    button.hidden = list.hidden = false
    button.setAttribute('aria-expanded','false')
    status.textContent = ''
    renderNotes()
    button.focus()
  }
  function readNote() {
    title.setCustomValidity(title.value.trim() ? '' : 'Enter a title.')
    body.setCustomValidity(body.value.trim() ? '' : 'Enter your thoughts.')
    if (editor.reportValidity()) return {title: title.value.trim(), body: body.value.trim()}
  }
  for (const field of [title,body]) field.addEventListener('input', () => field.setCustomValidity(''))
  button.addEventListener('click', () => openEditor())
  document.getElementById('cancel-note').addEventListener('click', closeEditor)
  editor.addEventListener('submit', event => {
    event.preventDefault()
    const note = readNote()
    if (!note) return
    try {
      const key = editing.key || prefix + crypto.randomUUID()
      localStorage.setItem(key, JSON.stringify({...note, created: editing.created || Date.now()}))
      closeEditor()
      status.textContent = 'Note saved in this browser.'
    } catch {
      status.textContent = 'Could not save in this browser. Download a Markdown copy to keep your note.'
    }
  })
  document.getElementById('download-note').addEventListener('click', () => {
    const note = readNote()
    if (!note) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['# ' + note.title + '\n\n' + note.body + '\n'], {type:'text/markdown;charset=utf-8'}))
    link.download = (note.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0,80) || 'note') + '.md'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  })
  window.addEventListener('storage', () => { if (editor.hidden) renderNotes() })
  button.hidden = false
  renderNotes()
}
const editor = document.getElementById('editor')
if (editor) setupNotes(editor)

// Keep content readable without scripting and when jump links skip sections.
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const reveals = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      entry.target.classList.remove('waiting')
      reveals.unobserve(entry.target)
    }
  })
  for (const node of document.querySelectorAll('.reveal')) {
    if (node.getBoundingClientRect().top > innerHeight) {
      node.classList.add('waiting')
      reveals.observe(node)
    }
  }
}
