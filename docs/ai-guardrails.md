# AI boundaries

For Ask the Match, unambiguous common intents such as current score, top scorer, run rate and recent deliveries use local rules. Clearly unrelated prompts are refused without a provider call. Other cricket questions are classified by Gemini or Groq into an allowlisted intent and optional player name. The API queries a repeatable-read PostgreSQL snapshot and renders the answer and sequence. Player lookups require the supplied name to appear in the question. Unsupported intents and unavailable records return a refusal. Provider failure for questions requiring classification returns 503. Classification errors can still select an irrelevant statistic.

The worker batches committed delivery facts and checks the returned sequences, line lengths and numerical references. This validation cannot guarantee the meaning of every sentence. For summaries the worker computes facts from the final innings, overs and team records. The model selects three distinct fact indices. The worker persists the original facts in the chosen order.

A provider failure defers a job with bounded retries and marks it failed after eight attempts. After a successful batch the worker reopens up to four failed jobs for the same match whose cooldown has elapsed. It gives current deliveries priority and preserves the attempt count. Monitor failed jobs and queue age. An ongoing outage can leave a commentary gap. Live scoring and publication run separately.

Chat validates a structured moderation decision before inserting a message. Abuse returns 422, unavailable moderation returns 503 and a sixth attempt in ten seconds returns 429. See [API behavior](api.md) for provider routing.
