import { bundle, unpack } from './bundle.ts'
import { ask } from './files.ts'
import { forget, preservePending, recall, type Kept } from './keep.ts'
import { beforeLeave } from './film.ts'
import { encodeProject, fileNames, MAX_PROJECT, parseProject } from './project.ts'
import { download } from './save.ts'

interface Editor {
  pause(): void
  afterEdit(command: () => void): () => void
  snapshot(): Kept
  media(): File[]
  load(project: Kept, media?: File[]): Promise<boolean>
  tell(message: string): void
  text: Record<string, string>
}

const button = (id: string) => document.getElementById(id) as HTMLButtonElement

export function onLeave(unsaved: () => boolean, refresh: () => void, close: () => void): void {
  addEventListener('beforeunload', event => {
    beforeLeave(refresh)
    if (unsaved()) event.preventDefault()
  })
  addEventListener('pagehide', event => {
    preservePending()
    if (!event.persisted) close()
  })
}

export async function offerToGoOn(
  goOn: (saved: Kept, trigger?: HTMLButtonElement) => Promise<boolean>,
  summary: (names: readonly string[]) => string,
  describe: (error: unknown) => void,
): Promise<void> {
  const element = (id: string) => document.getElementById(id)!
  const [last, previous] = await recall()
  if (!last || document.body.classList.contains('working')) return
  element('last').hidden = false
  element('last-name').textContent = summary(last.files.map(({ name }) => name))
  button('go-on').onclick = () => void goOn(last).catch(describe)
  const backup = button('resume-backup')
  backup.hidden = !previous
  if (previous) backup.onclick = () => void goOn(previous, backup).catch(describe)
  button('forget').onclick = async () => {
    for (const id of ['go-on', 'resume-backup', 'forget']) {
      button(id).disabled = true
      button(id).onclick = null
    }
    try { await forget() }
    catch { element('forget-failed').hidden = false }
    element('last-name').textContent = ''
    element('last').hidden = true
  }
}

export function projects(editor: Editor) {
  const { tell, text } = editor
  const panel = document.getElementById('project-files')!
  const relink = button('relink')
  const select = button('load-project')
  const cancel = button('cancel-project')
  const failed = () => tell(text.invalidProject!)
  let pending: Kept | undefined

  button('save-project').onclick = editor.afterEdit(() => {
    try {
      const project = editor.snapshot()
      const json = encodeProject(project)
      const name = project.files[0]!.name.replace(/\.[^.]*$/, '').slice(0, 160)
      download(name + '.seamcut.json', new Blob([json], { type: 'application/json' }))
      tell(text.projectSaved!)
    } catch {
      tell(text.projectFailed!)
    }
  })

  button('save-bundle').onclick = editor.afterEdit(() => {
    try {
      const project = editor.snapshot()
      const name = project.files[0]!.name.replace(/\.[^.]*$/, '').slice(0, 160)
      download(name + '.seamcut', bundle(project, editor.media()))
      tell(text.bundleSaved!)
    } catch { tell(text.projectFailed!) }
  })

  const clear = () => {
    pending = undefined
    panel.hidden = true
    document.getElementById('project-names')!.textContent = ''
  }
  cancel.onclick = () => { clear(); tell(''); select.focus() }
  select.onclick = async () => {
    editor.pause()
    clear()
    select.disabled = true
    try {
      const [file] = await ask(document.getElementById('project-input') as HTMLInputElement)
      if (!file) return
      if (/\.seamcut$/i.test(file.name)) {
        const { project, media } = await unpack(file)
        if (await editor.load(project, media)) tell(text.projectLoaded!)
        return
      }
      if (file.size > MAX_PROJECT) return failed()
      pending = parseProject(await file.text())
      document.getElementById('project-names')!.textContent = fileNames(pending).join(', ')
      panel.hidden = false
      relink.focus()
      tell('')
    } catch {
      failed()
    } finally {
      select.disabled = false
    }
  }
  relink.onclick = async () => {
    if (!pending) return
    editor.pause()
    select.disabled = relink.disabled = cancel.disabled = true
    try {
      if (await editor.load(pending)) {
        clear()
        tell(text.projectLoaded!)
      }
    } catch {
      failed()
    } finally {
      select.disabled = relink.disabled = cancel.disabled = false
    }
  }
}
