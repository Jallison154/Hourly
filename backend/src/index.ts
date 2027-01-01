import { env } from './config/env'
import app from './app'
import { ensureFirstAdmin } from './utils/firstAdmin'

async function start() {
  try {
    await ensureFirstAdmin()
  } catch (error) {
    // Never keep people from clocking in because of this
    console.error('Could not check for an administrator:', error)
  }
  app.listen(env.PORT, env.HOST, () => {
    console.log(`Server running on ${env.HOST}:${env.PORT} (${env.NODE_ENV})`)
  })
}

void start()
