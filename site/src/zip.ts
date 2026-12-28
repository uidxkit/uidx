/**
 * A small zip writer: stored, not compressed. The projects it packs are a few
 * kilobytes of text, and it runs both in the build and in the browser.
 */
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = table[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function zip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encode = new TextEncoder()
  const parts: Uint8Array[] = []
  const directory: Uint8Array[] = []
  let offset = 0
  let directorySize = 0
  for (const [path, text] of Object.entries(files)) {
    const name = encode.encode(path)
    const data = encode.encode(text)
    // Everything the two headers share: UTF-8 names, stored, 1 January 2026.
    const common = new DataView(new ArrayBuffer(26))
    common.setUint16(0, 20, true)
    common.setUint16(2, 0x0800, true)
    common.setUint16(8, ((2026 - 1980) << 9) | (1 << 5) | 1, true)
    common.setUint32(10, crc32(data), true)
    common.setUint32(14, data.length, true)
    common.setUint32(18, data.length, true)
    common.setUint16(22, name.length, true)
    const shared = new Uint8Array(common.buffer)

    const local = new Uint8Array(30 + name.length)
    local.set([0x50, 0x4b, 3, 4])
    local.set(shared, 4)
    local.set(name, 30)

    const entry = new Uint8Array(46 + name.length)
    entry.set([0x50, 0x4b, 1, 2, 20, 0])
    entry.set(shared, 6)
    new DataView(entry.buffer).setUint32(42, offset, true)
    entry.set(name, 46)

    parts.push(local, data)
    directory.push(entry)
    offset += local.length + data.length
    directorySize += entry.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, directory.length, true)
  end.setUint16(10, directory.length, true)
  end.setUint32(12, directorySize, true)
  end.setUint32(16, offset, true)

  const all = [...parts, ...directory, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((size, part) => size + part.length, 0))
  let at = 0
  for (const part of all) {
    out.set(part, at)
    at += part.length
  }
  return out
}

/** A project someone can unzip, install and open. */
export function projectFiles(
  id: string,
  version: string,
  pages: Record<string, string>,
): Record<string, string> {
  const folder = id.replaceAll('/', '-')
  const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`
  return {
    [`${folder}/package.json`]: json({
      name: folder,
      private: true,
      scripts: { uidx: 'uidx dev', 'uidx:mcp': 'uidx mcp' },
      devDependencies: { '@uidxkit/uidx': `^${version}` },
    }),
    [`${folder}/README.md`]: `# ${folder}\n\nA uidx project from https://uidxkit.github.io/uidx/\n\n    npm install\n    npm run uidx\n`,
    [`${folder}/.gitignore`]: 'node_modules\n',
    [`${folder}/.uidx/config.json`]: json({ port: 4400 }),
    [`${folder}/.uidx/uidx.json`]: json({
      id: folder,
      files: ['**/*.uidx'],
      assets: ['assets/**'],
    }),
    [`${folder}/.uidx/.gitignore`]:
      '.uidx-server.json\n.uidx-agent/*\n!.uidx-agent/skills/\n!.uidx-agent/memory/\n',
    ...Object.fromEntries(
      Object.entries(pages).map(([file, source]) => [`${folder}/.uidx/${file}`, source]),
    ),
  }
}
