import { Field, Form, setErrors, useForm } from '@formisch/honox'
import { DetailedError } from 'hono/client'
import * as v from 'valibot'

import { usePostPages, usePutPagesId } from '@/app/hooks'

/** What the editor accepts. The limits are the ones main.tsp sets on PageCreate / RevisionCreate. */
const EditSchema = v.pipe(
  v.object({
    body: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty('Write something before saving.'),
      v.maxLength(200_000, 'The page is too long (200,000 characters at most).'),
      v.description('The page body (wikitext).'),
      v.examples(['== Overview ==\nHono is a small, fast web framework.']),
    ),
    comment: v.pipe(
      v.string(),
      v.maxLength(500, 'The summary is too long (500 characters at most).'),
      v.description('Edit summary, shown in the page history.'),
      v.examples(['Add a section about supported runtimes']),
    ),
    isMinor: v.pipe(
      v.boolean(),
      v.description('Whether this is a minor edit.'),
      v.examples([false]),
    ),
  }),
  v.description('A page edit'),
  v.examples([
    { body: 'Hono is a small, fast web framework.', comment: 'Create the page', isMinor: false },
  ]),
)

/**
 * The page editor. With no page yet it creates one (`POST /api/pages`); otherwise it saves a new
 * revision on top of `baseRevisionId` (`PUT /api/pages/{id}`), and a 409 means someone else saved
 * first. On success it goes to `redirectTo`.
 */
export default function EditForm({
  pageId,
  title,
  initialBody,
  baseRevisionId,
  redirectTo,
}: {
  pageId: string | null
  title: string
  initialBody: string
  baseRevisionId: string | null
  redirectTo: string
}) {
  const form = useForm({
    schema: EditSchema,
    initialInput: { body: initialBody, comment: '', isMinor: false },
  })
  const create = usePostPages()
  const update = usePutPagesId()
  const submitLabel = pageId === null ? 'Create page' : 'Save changes'

  const save = async (output: v.InferOutput<typeof EditSchema>) => {
    try {
      if (pageId === null || baseRevisionId === null) {
        await create.trigger({ json: { ns: 0, title, ...output } })
      } else {
        await update.trigger({ param: { id: pageId }, json: { ...output, baseRevisionId } })
      }
      globalThis.location.assign(redirectTo)
    } catch (cause) {
      setErrors(form, {
        errors: [
          cause instanceof DetailedError && cause.statusCode === 409
            ? 'Someone else saved this page after you started editing. Reload to get the latest revision.'
            : 'Could not save. Check your input.',
        ],
      })
    }
  }

  return (
    <Form of={form} onSubmit={save}>
      <Field of={form} path={['body']}>
        {(field) => (
          <div>
            <textarea
              {...field.props}
              class="h-96 w-full border border-wiki-border p-2 font-mono text-sm"
              value={field.input}
              placeholder="== Heading ==&#10;You can use '''bold''' and [[internal links]]."
            />
            {field.errors === null ? null : <p class="text-sm text-wiki-red">{field.errors[0]}</p>}
          </div>
        )}
      </Field>
      <div class="mt-2 flex flex-wrap items-center gap-2">
        <Field of={form} path={['comment']}>
          {(field) => (
            <div class="flex min-w-64 flex-1 flex-col">
              <input
                {...field.props}
                class="border border-wiki-border px-2 py-1 text-sm"
                placeholder="Edit summary"
                value={field.input}
              />
              {field.errors === null ? null : (
                <p class="text-sm text-wiki-red">{field.errors[0]}</p>
              )}
            </div>
          )}
        </Field>
        <Field of={form} path={['isMinor']}>
          {(field) => (
            <label class="flex items-center gap-1 text-sm">
              <input {...field.props} type="checkbox" checked={field.input} />
              This is a minor edit
            </label>
          )}
        </Field>
      </div>
      <button
        type="submit"
        disabled={form.isSubmitting}
        class="mt-3 rounded-sm bg-wiki-link px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
      >
        {form.isSubmitting ? 'Saving…' : submitLabel}
      </button>
      {form.errors === null ? null : <p class="mt-2 text-sm text-wiki-red">{form.errors[0]}</p>}
    </Form>
  )
}
