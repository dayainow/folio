// @vitest-environment node
import { expect, it } from 'vitest'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readBeaconDb } from '@/lib/beacon'

it('reads a committed Beacon snapshot while it is still in the SQLite WAL', async () => {
  const root = await mkdtemp(join(tmpdir(), 'folio-beacon-'))
  try {
    const dir = join(root, '.beacon')
    await mkdir(dir)
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
    const writer = new DatabaseSync(join(dir, 'beacon.db'))
    try {
      writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0')
      writer.exec('CREATE TABLE project_snapshots (id INTEGER PRIMARY KEY, snapshot_json TEXT)')
      writer.prepare('INSERT INTO project_snapshots(snapshot_json) VALUES (?)').run('{"name":"Preview"}')
      expect(await readBeaconDb({ root })).toMatchObject({
        snapshotCount: 1, latestSnapshot: { name: 'Preview' },
      })
    } finally {
      writer.close()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
