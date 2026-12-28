import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { execFile, spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

/**
 * Pictures of an example's pages, drawn by uidx itself.
 *
 * It works on a copy, because opening a project adds the skills and settings
 * that belong in a real one. `edit` can change the text of a file in that copy.
 */
export async function renderPages(site, example, pages, out, port, edit) {
  const cli = resolve(site, '../packages/cli/dist/uidx.js')
  const root = await mkdtemp(join(tmpdir(), 'uidx-site-'))
  await cp(join(example, '.uidx'), join(root, '.uidx'), { recursive: true })
  if (edit) {
    const file = join(root, '.uidx', edit.file)
    await writeFile(file, edit.change(await readFile(file, 'utf8')))
  }
  await writeFile(join(root, 'package.json'), '{ "name": "example", "private": true }\n')
  const server = spawn(process.execPath, [cli, 'dev', '--no-open', '--port', String(port)], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  try {
    await new Promise((ready, fail) => {
      let log = ''
      const listen = (chunk) => {
        log += chunk
        if (log.includes('uidx serving')) ready()
      }
      server.stdout.on('data', listen)
      server.stderr.on('data', listen)
      server.on('exit', () => fail(new Error(`uidx did not start for ${example}:\n${log}`)))
    })
    for (const { file, to, address } of pages) {
      const picture = join(out, to)
      await mkdir(dirname(picture), { recursive: true })
      const args = [cli, 'render', file, '-o', picture, '--scale', '2']
      if (address) args.push('--address', address)
      await run(process.execPath, args, { cwd: root })
    }
  } finally {
    server.removeAllListeners('exit')
    // An open page can keep the server from leaving when it is asked to.
    const force = setTimeout(() => server.kill('SIGKILL'), 2000)
    if (server.exitCode === null) {
      await new Promise((done) => {
        server.on('exit', done)
        server.kill()
      })
    }
    clearTimeout(force)
    await rm(root, { recursive: true, force: true })
  }
}
