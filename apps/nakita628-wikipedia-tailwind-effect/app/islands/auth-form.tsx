import { Field, Form, setErrors, useForm } from '@formisch/honox'
import { useState } from 'hono/jsx'
import * as v from 'valibot'

import { authClient } from '@/app/lib'

/** The email address an account signs in with. */
const EmailSchema = v.pipe(
  v.string(),
  v.trim(),
  v.nonEmpty('Enter your email address.'),
  v.email('Enter a valid email address.'),
  v.description('The email address the account signs in with.'),
  v.examples(['alice@example.com']),
)

/** Sign-in input. Better Auth accepts passwords of 8 to 128 characters by default. */
const SignInSchema = v.pipe(
  v.object({
    email: EmailSchema,
    password: v.pipe(
      v.string(),
      v.nonEmpty('Enter your password.'),
      v.description('The account password.'),
      v.examples(['correct-horse-battery']),
    ),
  }),
  v.description('Sign-in input'),
  v.examples([{ email: 'alice@example.com', password: 'correct-horse-battery' }]),
)

/** Sign-up input: the sign-in fields plus the display name shown as the author of edits. */
const SignUpSchema = v.pipe(
  v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty('Enter a username.'),
      v.maxLength(40, 'The username is too long (40 characters at most).'),
      v.description('Display name, shown as the author of edits.'),
      v.examples(['Alice']),
    ),
    email: EmailSchema,
    password: v.pipe(
      v.string(),
      v.minLength(8, 'Use at least 8 characters.'),
      v.maxLength(128, 'Use at most 128 characters.'),
      v.description('The account password (8 to 128 characters).'),
      v.examples(['correct-horse-battery']),
    ),
  }),
  v.description('Sign-up input'),
  v.examples([{ name: 'Alice', email: 'alice@example.com', password: 'correct-horse-battery' }]),
)

const inputClass = 'border border-wiki-border px-2 py-1 text-sm focus:border-wiki-link'

/**
 * Sign in, or create an account, with email and password through Better Auth. Both forms are
 * validated with Formisch before anything is sent; a refusal from Better Auth is shown as a form
 * error. On success the browser goes to `redirectTo`, so the server renders the signed-in header.
 */
export default function AuthForm({ redirectTo }: { redirectTo: string }) {
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn')
  const signInForm = useForm({ schema: SignInSchema })
  const signUpForm = useForm({ schema: SignUpSchema })

  const signIn = async (output: v.InferOutput<typeof SignInSchema>) => {
    const result = await authClient.signIn.email(output)
    if (result.error !== null) {
      setErrors(signInForm, { errors: ['The email address or password is incorrect.'] })
      return
    }
    globalThis.location.assign(redirectTo)
  }
  const signUp = async (output: v.InferOutput<typeof SignUpSchema>) => {
    const result = await authClient.signUp.email(output)
    if (result.error !== null) {
      setErrors(signUpForm, {
        errors: [result.error.message ?? 'Could not create the account. Check your input.'],
      })
      return
    }
    globalThis.location.assign(redirectTo)
  }

  return (
    <div class="flex w-full max-w-sm flex-col gap-3">
      <div class="flex gap-3 text-sm">
        <button
          type="button"
          onClick={() => {
            setMode('signIn')
          }}
          class={mode === 'signIn' ? 'font-bold' : 'text-wiki-link'}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signUp')
          }}
          class={mode === 'signUp' ? 'font-bold' : 'text-wiki-link'}
        >
          Create account
        </button>
      </div>
      {mode === 'signIn' ? (
        <Form of={signInForm} onSubmit={signIn} method="post" class="flex flex-col gap-3">
          <Field of={signInForm} path={['email']}>
            {(field) => (
              <label class="flex flex-col gap-1 text-sm">
                Email address
                <input {...field.props} class={inputClass} type="email" value={field.input} />
                {field.errors === null ? null : (
                  <span class="text-wiki-red">{field.errors[0]}</span>
                )}
              </label>
            )}
          </Field>
          <Field of={signInForm} path={['password']}>
            {(field) => (
              <label class="flex flex-col gap-1 text-sm">
                Password
                <input {...field.props} class={inputClass} type="password" value={field.input} />
                {field.errors === null ? null : (
                  <span class="text-wiki-red">{field.errors[0]}</span>
                )}
              </label>
            )}
          </Field>
          {signInForm.errors === null ? null : (
            <p class="text-sm text-wiki-red">{signInForm.errors[0]}</p>
          )}
          <button
            type="submit"
            disabled={signInForm.isSubmitting}
            class="rounded-sm bg-wiki-link px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
          >
            Sign in
          </button>
        </Form>
      ) : (
        <Form of={signUpForm} onSubmit={signUp} method="post" class="flex flex-col gap-3">
          <Field of={signUpForm} path={['name']}>
            {(field) => (
              <label class="flex flex-col gap-1 text-sm">
                Username (shown as the author of your edits)
                <input {...field.props} class={inputClass} type="text" value={field.input} />
                {field.errors === null ? null : (
                  <span class="text-wiki-red">{field.errors[0]}</span>
                )}
              </label>
            )}
          </Field>
          <Field of={signUpForm} path={['email']}>
            {(field) => (
              <label class="flex flex-col gap-1 text-sm">
                Email address
                <input {...field.props} class={inputClass} type="email" value={field.input} />
                {field.errors === null ? null : (
                  <span class="text-wiki-red">{field.errors[0]}</span>
                )}
              </label>
            )}
          </Field>
          <Field of={signUpForm} path={['password']}>
            {(field) => (
              <label class="flex flex-col gap-1 text-sm">
                Password (8 characters or more)
                <input {...field.props} class={inputClass} type="password" value={field.input} />
                {field.errors === null ? null : (
                  <span class="text-wiki-red">{field.errors[0]}</span>
                )}
              </label>
            )}
          </Field>
          {signUpForm.errors === null ? null : (
            <p class="text-sm text-wiki-red">{signUpForm.errors[0]}</p>
          )}
          <button
            type="submit"
            disabled={signUpForm.isSubmitting}
            class="rounded-sm bg-wiki-link px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
          >
            Create account
          </button>
        </Form>
      )}
    </div>
  )
}
