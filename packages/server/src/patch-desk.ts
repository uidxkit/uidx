import { isRename, renameProblem, type UidxDocument } from '@uidx/format'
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
 * made against an older revision. A token's or component's name belongs to the
 * whole document, though, and two windows can each be right about the page they
 * see and still give two components one name. So renames take turns here, and
 * each is checked against every page as the one before it left them. One that
 * can't go through is refused in full, before any of its pages is written.
 */
export class PatchDesk {
  private renames: Promise<unknown> = Promise.resolve()

  constructor(private readonly options: PatchDeskOptions) {}

  /** Applies the parts of one edit in order, answering each through `reply`. */
  apply(parts: readonly PagePatch[], reply: (message: ServerMessage) => void): Promise<void> {
    if (!parts.some((part) => part.patches.some(isRename))) return this.write(parts, reply)
    const run = this.renames.then(async () => {
      const problem = await this.problemWith(parts)
      if (problem === null) return this.write(parts, reply)
      for (const part of parts) reply(this.refusal(part, problem))
    })
    this.renames = run.catch(() => undefined)
    return run
  }

  private async write(
    parts: readonly PagePatch[],
    reply: (message: ServerMessage) => void,
  ): Promise<void> {
    for (const part of parts) {
      const session = this.options.session(part.file)
      reply(
        session
          ? await session.patch(part)
          : this.refusal(part, `no page "${part.file}" in this document`),
      )
    }
  }

  private async problemWith(parts: readonly PagePatch[]): Promise<string | null> {
    // What is already on its way to these pages lands first.
    for (const part of parts) await this.options.session(part.file)?.settled()
    const pages = this.options.pages()
    for (const part of parts) {
      const renames = part.patches.filter(isRename)
      if (!renames.length) continue
      // On its own, a page answers for its revision, and the client can send the
      // edit again. Here the other pages would be written by then.
      if (parts.length > 1 && part.baseRevision !== this.options.session(part.file)?.revision) {
        return `${part.file} changed while this was being renamed, so nothing was. Try again.`
      }
      for (const patch of renames) {
        const problem = renameProblem(pages, part.file, patch)
        if (problem) return problem
      }
    }
    return null
  }

  private refusal(part: PagePatch, reason: string): ServerMessage {
    return {
      type: 'patch:rejected',
      file: part.file,
      patchId: part.patchId,
      revision: this.options.session(part.file)?.revision ?? 0,
      reason,
    }
  }
}
