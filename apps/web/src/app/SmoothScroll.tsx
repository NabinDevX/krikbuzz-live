import { useEffect } from 'react'

export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let active = true
    let dispose = () => {}

    async function initialize() {
      try {
        const [{ default: Lenis }, { gsap }, { ScrollTrigger }] =
          await Promise.all([
            import('lenis'),
            import('gsap'),
            import('gsap/ScrollTrigger'),
          ])
        if (!active) return

        gsap.registerPlugin(ScrollTrigger)
        const lenis = new Lenis({
          autoRaf: false,
          anchors: true,
          lerp: 0.12,
        })
        lenis.on('scroll', ScrollTrigger.update)
        const tick = (time: number) => lenis.raf(time * 1000)
        gsap.ticker.add(tick)
        gsap.ticker.lagSmoothing(0)
        ScrollTrigger.refresh()
        dispose = () => {
          gsap.ticker.remove(tick)
          lenis.destroy()
        }
      } catch (error) {
        if (active)
          console.error('Smooth scrolling could not initialize.', error)
      }
    }

    void initialize()
    return () => {
      active = false
      dispose()
    }
  }, [])

  return null
}
