import { useTournament } from '../lib/tournament'
import { InstagramLink } from './InstagramLink'

/** "To ask about a late place, email x or message @y on Instagram." Empty until a contact is set. */
export function Contact({ lead }: { lead: string }) {
  const { contactEmail, contactInstagram } = useTournament().settings
  if (!contactEmail && !contactInstagram) return null
  return (
    <>
      {lead}{' '}
      {contactEmail && (
        <>
          email <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
        </>
      )}
      {contactEmail && contactInstagram && ' or '}
      {contactInstagram && (
        <>
          message <InstagramLink handle={contactInstagram} /> on Instagram
        </>
      )}
      .
    </>
  )
}
