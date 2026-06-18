# API Route Generator

Generate typed HTTP API routes with input validation and consistent error
handling. Use when the user asks to "add an endpoint", "create an API route",
or "expose X over HTTP".

## When to use

- Adding a new REST endpoint (Express, Fastify) or Next.js route handler.
- Wiring request validation, auth checks, and structured error responses.
- Converting an existing handler to validated, typed input.

## Principles

1. **Validate at the boundary.** Every request body, query, and param is parsed
   with a `zod` schema before any business logic runs. Reject with `400` on failure.
2. **Type flows from the schema.** Use `z.infer<typeof Schema>` — never hand-write
   a parallel TypeScript type.
3. **Consistent envelope.** Success → `{ data }`. Failure → `{ error: { code, message, details? } }`.
4. **Correct status codes.** `400` validation, `401` unauthenticated, `403`
   forbidden, `404` missing, `409` conflict, `422` semantic, `500` unexpected.
5. **No leaking internals.** Never return stack traces or raw DB errors to clients;
   log them server-side with a request id.

## Next.js App Router template

```ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const CreateUserBody = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(120),
  role: z.enum(['admin', 'member']).default('member'),
});

export async function POST(req: NextRequest) {
  const json = await req.json().catch(() => null);
  const parsed = CreateUserBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'INVALID_BODY', message: 'Validation failed', details: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  try {
    const user = await createUser(parsed.data);
    return NextResponse.json({ data: user }, { status: 201 });
  } catch (err) {
    console.error('POST /users failed', err);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Something went wrong' } },
      { status: 500 },
    );
  }
}
```

## Express template

```ts
import { Router } from 'express';
import { z } from 'zod';

const router = Router();
const Query = z.object({ page: z.coerce.number().int().min(1).default(1) });

router.get('/items', (req, res) => {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      error: { code: 'INVALID_QUERY', message: 'Validation failed', details: parsed.error.flatten() },
    });
  }
  // ... fetch using parsed.data.page
  return res.json({ data: [] });
});

export default router;
```

## Checklist

- [ ] Request input validated with zod; types inferred, not duplicated.
- [ ] Handles malformed/empty JSON without throwing.
- [ ] Correct status codes for each outcome.
- [ ] Errors logged server-side, sanitized in the response.
- [ ] Auth/permission check present where the resource requires it.
