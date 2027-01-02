import { isRename, renamedProblem, renameProblem, type UidxDocument } from '@uidx/format'
import type { PagePatch, ServerMessage } from './protocol.js'
import type { FileSession } from './session.js'

export interface PatchDeskOptions {
  session(page: string): FileSession | undefined
  /** Every page that parses, by the name clients know it by. */
  pages(): ReadonlyMap<string, UidxDocument>
}

/**
 * Takes the edits clients send to their pages.
 *
 * A page guards itself: its session writes one edit at a time and refuses one
 * made against an older revision. Two kinds of edit need more than that.
 *
 * - A token's or component's name belongs to the whole document. Two windows can
 *   each be right about the page they see and still give two components one name.
 * - An edit over several pages is only right when all of it lands. Refused on one
 *   page, it leaves instances of a component that is called something else now.
 *
 * So these take turns here, with their pages held still. All of it is worked out
 * before any of it is written, and when one part can't go through none does.
 * Only a disk that fails halfway can still split such an edit.
 */
export class PatchDesk {
  private turn: Promise<unknown> = Promise.resolve()

  constructor(private readonly options: PatchDeskOptions) {}

  /** Applies the parts of one edit in order, answering each through `reply`. */
  async apply(parts: readonly PagePatch[], reply: (message: ServerMessage) => void): Promise<void> {
    const [only] = parts
    if (only && parts.length === 1 && !only.patches.some(isRename)) {
      const session = this.options.session(only.file)
      reply(session ? await session.patch(only) : this.refusal(only, noPage(only.file)))
      return
    }
    const run = this.turn.then(() => this.applyTogether(parts, reply))
    this.turn = run.catch(() => undefined)
    return run
  }

  private async applyTogether(
    parts: readonly PagePatch[],
    reply: (message: ServerMessage) => void,
  ): Promise<void> {
    const sessions = new Set(parts.flatMap((part) => this.options.session(part.file) ?? []))
    const releases = await Promise.all([...sessions].map((session) => session.hold()))
    try {
      const ready = this.prepare(parts)
      if (!Array.isArray(ready)) {
        // On its own, a page's answer stands: a stale one is sent again.
        if (parts.length === 1) return reply(ready)
        for (const part of parts) {
          reply(
            ready.type === 'patch:stale'
              ? { ...ready, ...this.addressed(part) }
              : this.refusal(part, ready.type === 'patch:rejected' ? ready.reason : ''),
          )
        }
        return
      }
      for (const commit of ready) reply(await commit())
    } finally {
      for (const release of releases) release()
    }
  }

  /** What writes each part, or the first answer that refuses one. */
  private prepare(parts: readonly PagePatch[]): (() => Promise<ServerMessage>)[] | ServerMessage {
    const before = this.options.pages()
    const after = new Map(before)
    const seen = new Set<string>()
    const ready: (() => Promise<ServerMessage>)[] = []
    for (const part of parts) {
      const session = this.options.session(part.file)
      if (!session) return this.refusal(part, noPage(part.file))
      if (seen.has(part.file)) return this.refusal(part, `${part.file} is in this edit twice`)
      seen.add(part.file)
      const prepared = session.prepare(part)
      if ('type' in prepared) {
        // "That name is taken" says more than "the page changed", and both are
        // true for the second of two windows.
        const taken = prepared.type === 'patch:stale' && parts.length > 1 && this.taken(parts)
        return taken || prepared
      }
      after.set(part.file, prepared.doc)
      ready.push(() => session.commit(part, prepared.doc))
    }
    for (const part of parts) {
      for (const patch of part.patches) {
        const problem = renamedProblem(before, after, part.file, patch)
        if (problem) return this.refusal(part, problem)
      }
    }
    return ready
  }

  /** The refusal of a name somebody holds already, or null. */
  private taken(parts: readonly PagePatch[]): ServerMessage | null {
    const pages = this.options.pages()
    for (const part of parts) {
      for (const patch of part.patches) {
        const problem = renameProblem(pages, part.file, patch)
        if (problem) return this.refusal(part, problem)
      }
    }
    return null
  }

  private refusal(part: PagePatch, reason: string): ServerMessage {
    return { type: 'patch:rejected', ...this.addressed(part), reason }
  }

  private addressed(part: PagePatch): { file: string; patchId: string; revision: number } {
    return {
      file: part.file,
      patchId: part.patchId,
      revision: this.options.session(part.file)?.revision ?? 0,
    }
  }
}

const noPage = (file: string): string => `no page "${file}" in this document`
