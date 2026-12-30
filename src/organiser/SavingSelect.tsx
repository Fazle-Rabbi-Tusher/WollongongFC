import { useState, type ComponentProps } from 'react'

interface Props extends Omit<ComponentProps<'select'>, 'value' | 'onChange'> {
  value: string
  onSave: (value: string) => Promise<unknown>
}

/** A dropdown that saves as soon as something is picked, and shows the pick while it saves. */
export function SavingSelect({ value, onSave, ...rest }: Props) {
  const [picked, setPicked] = useState<string | null>(null)
  return (
    <select
      {...rest}
      value={picked ?? value}
      aria-busy={picked !== null}
      onChange={async (event) => {
        const next = event.target.value
        setPicked(next)
        try {
          await onSave(next)
        } catch {
          // Already reported at the bottom of the screen.
        }
        setPicked(null)
      }}
    />
  )
}
