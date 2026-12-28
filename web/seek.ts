type Paint = () => Promise<void>
type Request<T> = { find: () => T | undefined; commands: (() => void)[] }

/** Scrubbing supersedes pending targets. Relative steps depend on the previous frame's timestamp and duration. */
export function navigation<T>(
  locate: (target: T, current: () => boolean) => Promise<Paint | undefined>,
  fail: (error: unknown) => void,
) {
  const line: Request<T>[] = []
  let running: Promise<void> | undefined

  async function drain() {
    try {
      while (line.length) {
        const job = line[0]!
        const target = job.find()
        const show = target === undefined ? undefined : await locate(target, () => line[0] === job)
        if (job !== line[0]) continue
        line.shift()
        if (!show) { cancel(); break }
        for (const command of job.commands) command()
        if (!line.length) await show()
      }
    } catch (error) {
      cancel()
      fail(error)
    } finally {
      running = undefined
    }
  }

  function cancel() { line.length = 0 }
  function relative(find: Request<T>['find']) {
    line.push({ find, commands: [] })
    return running ??= Promise.resolve().then(drain)
  }
  function look(target: T) {
    cancel()
    return relative(() => target)
  }
  function ready(command: () => void) {
    const last = line.at(-1)
    if (last) last.commands.push(command)
    else command()
  }
  // Undo and redo must follow edits already requested, but don't need a frame themselves.
  function afterCommands(command: () => void) {
    const last = line.findLast(job => job.commands.length)
    if (last) last.commands.push(command)
    else command()
  }
  return { look, relative, ready, afterCommands, cancel }
}
