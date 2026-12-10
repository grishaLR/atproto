import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Router } from 'express'
import { sql } from 'kysely'
import type { AppContext } from './context.js'
import type { SpacesMigrationSummary } from './spaces-migration/progress.js'

// protoimsg landing page, kept in a file so its backslashes survive as-is
const banner = fs.readFileSync(
  fileURLToPath(new URL('../banner.txt', import.meta.url)),
  'utf-8',
)

export const createRouter = (ctx: AppContext): Router => {
  const router = Router()

  router.get('/', function (req, res) {
    res.type('text/plain')
    res.send(banner)
  })

  router.get('/robots.txt', function (req, res) {
    res.type('text/plain')
    res.send(
      '# Hello!\n\n# Crawling the public API is allowed\nUser-agent: *\nAllow: /',
    )
  })

  router.get('/xrpc/_health', async function (req, res) {
    const { version } = ctx.cfg.service
    const complete = ctx.cfg.spacesMigration.state === 'complete'
    let summary: SpacesMigrationSummary | undefined
    try {
      await sql`select 1`.execute(ctx.accountManager.db.db)
      // Kept up to date by every write: one row, read by key. Once complete,
      // only the state is reported.
      if (!complete) summary = await ctx.spacesMigration.progress.summary()
    } catch (err) {
      req.log.error({ err }, 'failed health check')
      res.status(503).send({ version, error: 'Service Unavailable' })
      return
    }
    const publisher = ctx.spacesMigration.publisher.state
    res.send({ version, spacesMigration: { publisher, ...summary } })
  })

  return router
}
