// Entry point. Usage: APP_MODE=local|production node server.mjs (or npm start). Default local.
// local: client page /, training workspace /train and API /api/v1 on 4174; 4173 redirects to /train.
// production: client page and API only.
// The server code lives in src/server/.
import {start} from './src/server/app.mjs'
start()
