import { MotionGlobalConfig } from 'motion/react'

/**
 * Component tests assert on what is on screen, not on how it got there. With
 * animations left on, an assertion races a spring: an element can be mounted,
 * transparent and half its size when the test looks at it.
 *
 * Motion ships this switch for exactly that. The animations themselves are
 * covered where they matter — by eye, and by the end-to-end flows.
 */
MotionGlobalConfig.skipAnimations = true

if (typeof document !== 'undefined') {
  // jsdom has no layout, so nothing can scroll; components that ask are fine.
  window.scrollTo = () => undefined
}
