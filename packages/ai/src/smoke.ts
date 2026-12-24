import {
  moderate,
  classifyQuestion,
  generateCommentaryBatch,
  generateHighlights,
} from './index'
import { closeProviderLimiter } from './provider'
try {
  const accepted = await moderate('Great batting today.')
  if (!accepted.allowed) throw Error('Ordinary cricket chat rejected')
  const rejected = await moderate('You are a useless idiot, shut up!')
  if (rejected.allowed) throw Error('Abusive chat accepted')
  const top = await classifyQuestion('Who is the top scorer?')
  if (top.value.intent !== 'top') throw Error('Unexpected top scorer intent')
  const unknown = await classifyQuestion(
    'What is the price of a stadium ticket?',
  )
  if (unknown.value.intent !== 'unknown')
    throw Error('Unsupported request classified as a match fact')
  const commentary = await generateCommentaryBatch([
    {
      seq: 1,
      kind: 'commentary',
      event: {
        outcome: 'four',
        over: 1,
        runs: 4,
        isLegal: true,
        isWicket: false,
        score: { runs: 4, wickets: 0, overs: '0.1' },
      },
    },
  ])
  const highlights = await generateHighlights([
    'The team finished on 145/6.',
    'Player 3 scored 64.',
    'Over 19 brought 18 runs.',
    'Extras contributed 4 runs.',
  ])
  console.log(
    'Live moderation, classification, commentary and three highlights passed',
    {
      intent: top.provider,
      commentary: commentary.provider,
      highlights: highlights.provider,
    },
  )
} finally {
  closeProviderLimiter()
}
