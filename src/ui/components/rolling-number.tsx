import { motion } from 'motion/react'
import { useState, type ReactNode } from 'react'

/** A figure that rolls up or down into place when it changes — never when it first shows. */
export function RollingNumber(props: { value: number; delay?: number; children: ReactNode }) {
  const { value } = props
  const [shown, setShown] = useState({ value, direction: 0 })

  if (shown.value !== value) {
    setShown({ value, direction: value > shown.value ? 1 : -1 })
  }

  return (
    <motion.span
      key={value}
      className="inline-block"
      initial={shown.direction === 0 ? false : { y: `${shown.direction * 60}%`, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.22, delay: props.delay ?? 0, ease: [0.22, 1, 0.36, 1] }}
    >
      {props.children}
    </motion.span>
  )
}
