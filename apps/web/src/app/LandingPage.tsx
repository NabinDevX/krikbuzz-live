import { useEffect } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import {
  ArrowRight,
  Bot,
  MessageCircle,
  Radio,
  Target,
  Trophy,
} from 'lucide-react'
import { Link } from 'react-router-dom'

const features = [
  {
    icon: Radio,
    title: 'Follow every delivery',
    description:
      'Keep up with live scores, ball-by-ball updates, match phases, and recent over action.',
  },
  {
    icon: Target,
    title: 'Make your call',
    description:
      'Predict what happens in the next over, then follow your points and accuracy on the leaderboard.',
  },
  {
    icon: MessageCircle,
    title: 'Join the conversation',
    description:
      'Share the match with other fans through match chat and a connected live experience.',
  },
  {
    icon: Bot,
    title: 'Ask the Match AI',
    description:
      'Get match-aware answers about recent overs, scores, and the players shaping the game.',
  },
]

export function LandingPage() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const root = document.querySelector<HTMLElement>('[data-landing-motion]')
    if (!root) return

    let active = true
    let revert = () => {}
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')])
      .then(([{ gsap }, { ScrollTrigger }]) => {
        if (!active) return
        gsap.registerPlugin(ScrollTrigger)
        const context = gsap.context(() => {
          root
            .querySelectorAll<HTMLElement>('[data-gsap-reveal]')
            .forEach((item) => {
              gsap.fromTo(
                item,
                { autoAlpha: 0, y: 20 },
                {
                  autoAlpha: 1,
                  y: 0,
                  duration: 0.55,
                  ease: 'power2.out',
                  scrollTrigger: {
                    trigger: item,
                    start: 'top 88%',
                    once: true,
                  },
                },
              )
            })
        }, root)
        revert = () => context.revert()
      })
      .catch((error: unknown) => {
        if (active)
          console.error('Landing animations could not initialize.', error)
      })

    return () => {
      active = false
      revert()
    }
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div data-landing-motion className="space-y-12 sm:space-y-16">
        <section className="overflow-hidden rounded-3xl bg-primary-container text-white shadow-sm">
          <div className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:gap-10 lg:p-14">
            <motion.div
              className="space-y-6 lg:col-span-7"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-secondary-container">
                <Radio className="h-4 w-4" aria-hidden="true" />
                Cricket, shared live
              </span>
              <div className="space-y-4">
                <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                  Every ball brings fans closer.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-primary-fixed sm:text-lg">
                  Follow live cricket, track every delivery, predict the next
                  over, and talk through the match with fans and match-aware AI.
                  It all happens in one place.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-secondary-container px-5 py-3 text-sm font-bold text-on-secondary-fixed transition-colors hover:bg-secondary-fixed-dim"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/matches/demo"
                  className="inline-flex items-center justify-center rounded-lg border border-white/25 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  Explore a match
                </Link>
              </div>
              <p className="text-sm text-primary-fixed-dim">
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-white underline underline-offset-4 hover:text-secondary-container"
                >
                  Sign in
                </Link>
              </p>
            </motion.div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur sm:p-6">
                <p className="text-xs font-bold uppercase tracking-widest text-secondary-container">
                  The match-day experience
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold">
                  More than a score.
                </h2>
                <div className="mt-6 space-y-3">
                  {[
                    {
                      icon: Radio,
                      title: 'Live match centre',
                      detail: 'Score, overs, commentary, and match updates',
                    },
                    {
                      icon: Trophy,
                      title: 'Fan predictions',
                      detail: 'Play along and climb the leaderboard',
                    },
                    {
                      icon: MessageCircle,
                      title: 'Chat and Match AI',
                      detail: 'Share reactions and ask about the game',
                    },
                  ].map(({ icon: Icon, title, detail }) => (
                    <div
                      key={title}
                      className="flex items-start gap-3 rounded-xl border border-white/10 bg-primary/35 p-4"
                    >
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary-container text-on-secondary-fixed">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold">{title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-primary-fixed">
                          {detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="features"
          aria-labelledby="features-heading"
          className="scroll-mt-24 space-y-6"
        >
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-secondary">
              Made for the whole match
            </p>
            <h2
              id="features-heading"
              className="font-display text-3xl font-bold text-ink sm:text-4xl"
            >
              Follow it. Play along. Talk cricket.
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
              From the first ball to the final result, Krikbuzz Live brings the
              match and its fan community together.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, description }) => (
              <article
                key={title}
                data-gsap-reveal
                className="match-card p-5 sm:p-6"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-container text-secondary-container">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-display text-lg font-bold text-ink">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="how-it-works"
          data-gsap-reveal
          aria-labelledby="how-heading"
          className="scroll-mt-24 grid gap-8 rounded-2xl border border-border-subtle bg-white p-6 sm:p-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center"
        >
          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-secondary">
              How it works
            </p>
            <h2
              id="how-heading"
              className="font-display text-3xl font-bold text-ink"
            >
              Your next match starts here.
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              Browse the match feed, open a match centre, and join in whenever
              you are ready.
            </p>
            <Link
              to="/fan/"
              className="inline-flex items-center gap-2 pt-2 text-sm font-bold text-primary hover:underline"
            >
              Browse matches
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[
              {
                number: '01',
                title: 'Choose a match',
                detail: 'Find live, upcoming, and completed matches.',
              },
              {
                number: '02',
                title: 'Follow the action',
                detail: 'See scores, deliveries, and match updates together.',
              },
              {
                number: '03',
                title: 'Take part',
                detail:
                  'Predict, chat, check the leaderboard, or ask Match AI.',
              },
            ].map(({ number, title, detail }) => (
              <li
                key={number}
                className="rounded-xl bg-slate-canvas p-4 sm:p-5"
              >
                <span className="font-display text-sm font-bold text-secondary">
                  {number}
                </span>
                <h3 className="mt-2 text-sm font-bold text-ink">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  {detail}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="about"
          data-gsap-reveal
          className="scroll-mt-24 flex flex-col gap-4 rounded-2xl bg-surface-low p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8"
        >
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Ready to get closer to the game?
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Create your fan account and join the next match.
            </p>
          </div>
          <Link
            to="/signup"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary-container px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-primary"
          >
            Get Started
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </MotionConfig>
  )
}
