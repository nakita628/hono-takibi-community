import { createRoute } from 'honox/factory'

import { sessionMiddleware } from '@/app/api/middleware'

/** Resolve the session for every page, so the header and the editor know who is signed in. */
export default createRoute(sessionMiddleware)
