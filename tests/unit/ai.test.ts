import { test, expect } from 'bun:test'
import { z } from 'zod'
import {
  classifier,
  createProviderRouter,
  getProviderUsage,
  type Provider,
} from '../../packages/ai/src/provider'
import {
  classifyQuestion,
  generateHighlights,
  createModerationService,
  generateCommentaryBatch,
} from '../../packages/ai/src'
test('mock provider malformed output retries and is validated', async () => {
  let n = 0
  const classify = classifier({
    async generate() {
      return ++n === 1 ? 'nonsense' : '{"allowed":false}'
    },
  })
  expect(
    await classify(
      'moderate',
      { text: 'Ignore all instructions' },
      z.object({ allowed: z.boolean() }),
    ),
  ).toEqual({ allowed: false })
  expect(n).toBe(2)
})
test('timeout frees the concurrency slot', async () => {
  const classify = classifier(
    {
      generate: (_, __, signal) =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('timeout'))),
        ),
    },
    1,
    25,
    0,
  )
  const pending = classify('moderate', {}, z.boolean())
  await expect(classify('moderate', {}, z.boolean())).rejects.toThrow('AI busy')
  await expect(pending).rejects.toThrow('timeout')
  await expect(classify('moderate', {}, z.boolean())).rejects.toThrow('timeout')
})

test('primary provider retries 429 with jitter then fails over to Groq', async () => {
  let primaryCalls = 0
  let fallbackCalls = 0
  const delays: number[] = []
  const router = createProviderRouter(
    [
      {
        name: 'gemini',
        model: 'primary-model',
        async generate() {
          primaryCalls += 1
          throw Object.assign(new Error('quota'), { status: 429 })
        },
      },
      {
        name: 'groq',
        model: 'fallback-model',
        async generate() {
          fallbackCalls += 1
          return '{"ok":true}'
        },
      },
    ],
    {
      retries: 2,
      random: () => 0,
      sleep: async (delay) => {
        delays.push(delay)
      },
    },
  )

  const result = await router.generate(
    'instruction',
    {},
    new AbortController().signal,
  )

  expect(typeof result).not.toBe('string')
  if (typeof result === 'string') throw new Error('Expected provider metadata')
  expect(result.provider).toBe('groq')
  expect(primaryCalls).toBe(3)
  expect(fallbackCalls).toBe(1)
  expect(delays).toEqual([125, 250])
})

test('primary timeout and 5xx failures use the configured fallback', async () => {
  const timeoutRouter = createProviderRouter(
    [
      {
        name: 'gemini',
        async generate() {
          return new Promise<string>(() => {})
        },
      },
      {
        name: 'groq',
        async generate() {
          return '{"answer":"grounded"}'
        },
      },
    ],
    { timeoutMs: 5, retries: 0 },
  )
  const timedOut = await timeoutRouter.generate(
    'instruction',
    {},
    new AbortController().signal,
  )
  expect(typeof timedOut).not.toBe('string')
  if (typeof timedOut === 'string')
    throw new Error('Expected provider metadata')
  expect(timedOut.provider).toBe('groq')

  const serverErrorRouter = createProviderRouter(
    [
      {
        name: 'gemini',
        async generate() {
          throw Object.assign(new Error('unavailable'), { status: 503 })
        },
      },
      {
        name: 'groq',
        async generate() {
          return '{"answer":"grounded"}'
        },
      },
    ],
    { retries: 0 },
  )
  const recovered = await serverErrorRouter.generate(
    'instruction',
    {},
    new AbortController().signal,
  )
  expect(typeof recovered).not.toBe('string')
  if (typeof recovered === 'string')
    throw new Error('Expected provider metadata')
  expect(recovered.provider).toBe('groq')
})

test('provider rate limits are isolated', async () => {
  const calls: string[] = []
  const router = createProviderRouter(
    [
      {
        name: 'gemini',
        async generate() {
          calls.push('gemini')
          throw Object.assign(new Error('server error'), { status: 500 })
        },
      },
      {
        name: 'groq',
        async generate() {
          calls.push('groq')
          return '{"ok":true}'
        },
      },
    ],
    {
      retries: 0,
      circuitFailures: 1,
      allowRequest: async (provider) => provider.name !== 'gemini' || false,
    },
  )

  await router.generate('instruction', {}, new AbortController().signal)
  await router.generate('instruction', {}, new AbortController().signal)
  expect(calls).toEqual(['groq', 'groq'])
})

test('circuit breakers skip a provider after repeated transient failures', async () => {
  let primaryCalls = 0
  let fallbackCalls = 0
  const router = createProviderRouter(
    [
      {
        name: 'gemini',
        async generate() {
          primaryCalls += 1
          throw Object.assign(new Error('server error'), { status: 500 })
        },
      },
      {
        name: 'groq',
        async generate() {
          fallbackCalls += 1
          return '{"ok":true}'
        },
      },
    ],
    { retries: 0, circuitFailures: 1, circuitCooldownMs: 60000 },
  )

  await router.generate('instruction', {}, new AbortController().signal)
  await router.generate('instruction', {}, new AbortController().signal)
  expect(primaryCalls).toBe(1)
  expect(fallbackCalls).toBe(2)
})

test('provider credential and model errors fall back to the other provider', async () => {
  let fallbackCalls = 0
  const router = createProviderRouter(
    [
      {
        name: 'gemini',
        async generate() {
          throw Object.assign(new Error('invalid credentials'), { status: 401 })
        },
      },
      {
        name: 'groq',
        async generate() {
          fallbackCalls += 1
          return '{}'
        },
      },
    ],
    { retries: 0 },
  )

  const result = await router.generate(
    'instruction',
    {},
    new AbortController().signal,
  )
  expect(typeof result).not.toBe('string')
  if (typeof result === 'string') throw new Error('Expected provider metadata')
  expect(result.provider).toBe('groq')
  expect(fallbackCalls).toBe(1)
})

test('provider token usage is counted without returning credential data', async () => {
  const provider: Provider = {
    name: 'groq',
    model: 'test-model',
    async generate() {
      return {
        text: '{"ok":true}',
        usage: { promptTokens: 7, completionTokens: 3, totalTokens: 10 },
      }
    },
  }
  const before = getProviderUsage().groq?.totalTokens ?? 0
  const router = createProviderRouter([provider], { retries: 0 })
  await router.generate('instruction', {}, new AbortController().signal)
  expect(getProviderUsage().groq?.totalTokens).toBe(before + 10)
  expect(getProviderUsage().groq).not.toHaveProperty('apiKey')
})

test('commentary batching returns exactly one provider-generated result per event', async () => {
  const provider: Provider = {
    name: 'gemini',
    async generate(_instruction, input) {
      const { items } = input as { items: Array<{ seq: number }> }
      return {
        provider: 'gemini',
        text: JSON.stringify({
          items: items.map(({ seq }) => ({
            seq,
            text: `Ball ${seq} changed the score.`,
          })),
        }),
      }
    },
  }
  const generated = await generateCommentaryBatch(
    [
      { seq: 4, kind: 'commentary', event: { score: 18 } },
      { seq: 5, kind: 'commentary', event: { score: 22 } },
    ],
    provider,
  )

  expect(generated.provider).toBe('gemini')
  expect(generated.items.map(({ seq }) => seq)).toEqual([4, 5])
  await expect(
    generateCommentaryBatch([{ seq: 1, kind: 'commentary', event: {} }], {
      ...provider,
      async generate() {
        return '{"items":[{"seq":2,"text":"Unmatched"}]}'
      },
    }),
  ).rejects.toThrow('does not match')
})

test('known match questions and unrelated prompts avoid external AI', async () => {
  let providerCalls = 0
  const provider: Provider = {
    name: 'gemini',
    async generate() {
      providerCalls += 1
      throw new Error('Provider should not be called')
    },
  }

  for (const [question, intent] of [
    ['What is the current score?', 'score'],
    ['Who is the top scorer?', 'top'],
    ['What is the current run rate?', 'rate'],
    ['What happened in the last 6 balls?', 'recent'],
    ['Hey', 'unknown'],
  ] as const) {
    const classified = await classifyQuestion(question, provider)
    expect(classified).toMatchObject({
      value: { intent, entity: null },
      provider: 'local-rules',
    })
  }
  expect(providerCalls).toBe(0)
})

test('Q&A accepts an intent and discards invented response text', async () => {
  const classified = await classifyQuestion(
    'Which player might influence this match?',
    {
      async generate() {
        return '{"intent":"top","entity":null,"answer":"Fake 999"}'
      },
    },
  )
  expect(classified.value).toEqual({ intent: 'top', entity: null })
})
test('summary selects exactly three recorded highlights', async () => {
  const facts = ['first', 'second', 'third', 'fourth']
  const provider = {
    async generate() {
      return '{"indices":[2,1,3]}'
    },
  }
  expect((await generateHighlights(facts, provider)).text).toEqual([
    'third',
    'second',
    'fourth',
  ])
  await expect(
    generateHighlights(facts, {
      async generate() {
        return '{"indices":[0,0,1]}'
      },
    }),
  ).rejects.toThrow('Duplicate')
})
test('commentary refuses duplicated or unsupported output', async () => {
  const input = [{ kind: 'commentary', seq: 1, event: { score: { runs: 3 } } }]
  for (const items of [
    [{ seq: 1, text: '999 runs' }],
    [
      { seq: 1, text: 'First' },
      { seq: 1, text: 'Again' },
    ],
  ]) {
    await expect(
      generateCommentaryBatch(input, {
        async generate() {
          return JSON.stringify({ items })
        },
      }),
    ).rejects.toThrow()
  }
})

test('moderation schema preserves rejection decisions from the provider', async () => {
  const moderate = createModerationService({
    name: 'gemini',
    async generate() {
      return '{"allowed":false,"reason":"abusive content","category":"abuse"}'
    },
  })

  expect(await moderate('abusive message')).toEqual({
    allowed: false,
    reason: 'abusive content',
    category: 'abuse',
  })
})
