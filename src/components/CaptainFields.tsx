import type { Captain } from '../../shared/types'
import type { Errors } from '../../shared/validation'
import { TextInput } from './TextInput'

interface Props {
  captain: Captain
  onChange: (next: Captain) => void
  errors: Errors
}

/** The captain's name and how to reach them. Private, except for the armband. */
export function CaptainFields({ captain, onChange, errors }: Props) {
  const field = (key: keyof Captain) => ({
    name: `captain.${key}`,
    value: captain[key],
    onChange: (value: string) => onChange({ ...captain, [key]: value }),
    error: errors[`captain.${key}`],
    enterKeyHint: 'next' as const,
  })
  return (
    <>
      <TextInput
        {...field('name')}
        label="Name"
        hint="If the captain is playing, use the same name on the team sheet to give them the armband."
        autoComplete="name"
      />
      <TextInput {...field('email')} label="Email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} />
      <TextInput {...field('mobile')} label="Mobile" type="tel" autoComplete="tel" />
    </>
  )
}
