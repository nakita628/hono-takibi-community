import { authClient } from '@/app/lib'

/** Sign out through Better Auth, then reload the current page as an anonymous visitor. */
const signOut = async () => {
  await authClient.signOut()
  globalThis.location.reload()
}

/** The header's sign-out button. */
export default function SignOutButton() {
  return (
    <button
      type="button"
      class="text-wiki-link"
      onClick={() => {
        void signOut()
      }}
    >
      Sign out
    </button>
  )
}
