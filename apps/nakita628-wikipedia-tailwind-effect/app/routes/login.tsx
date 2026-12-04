import { createRoute } from 'honox/factory'

import AuthForm from '@/app/islands/auth-form'

/** Sign in or create an account. A visitor already signed in goes back to the page index. */
export default createRoute((c) => {
  if (c.var.session !== null) {
    return c.redirect('/')
  }
  return c.render(
    <div>
      <h1 class="mb-4 border-b border-wiki-border pb-1 font-serif text-3xl">Sign in</h1>
      <p class="mb-4 text-sm text-wiki-muted">
        Signing in is optional: anyone can edit. A signed-in edit shows your username in the page
        history.
      </p>
      <AuthForm redirectTo="/" />
    </div>,
    { title: 'Sign in' },
  )
})
