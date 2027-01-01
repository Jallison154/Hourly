import { env } from './config/env'
import app from './app'

app.listen(env.PORT, env.HOST, () => {
  console.log(`Server running on ${env.HOST}:${env.PORT} (${env.NODE_ENV})`)
})
