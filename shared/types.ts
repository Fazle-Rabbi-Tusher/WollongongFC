export type Line = 'GK' | 'DEF' | 'MID' | 'FWD'

export type FormationId = '2-3-1' | '3-2-1' | '2-2-2' | '3-1-2' | '2-1-2-1'

export type KitPattern = 'plain' | 'stripes' | 'hoops' | 'halves' | 'sash'

export interface Kit {
  base: string
  trim: string
  pattern: KitPattern
}

export interface Player {
  name: string
  number: number | null
}

export interface Substitute extends Player {
  line: Line
}

/** What a captain fills in about the team itself. */
export interface TeamSheet {
  teamName: string
  kit: Kit
  formation: FormationId
  /** One entry per spot in the formation, goalkeeper first, back to front. */
  starters: (Player | null)[]
  subs: Substitute[]
}

export interface Captain {
  name: string
  email: string
  mobile: string
}

export type RegistrationStatus = 'pending' | 'confirmed' | 'withdrawn'

/** The full private record. Only organisers ever receive this. */
export interface Registration {
  id: string
  /** Unguessable. Opens the captain's own entry page. */
  key: string
  reference: string
  createdAt: string
  updatedAt: string
  status: RegistrationStatus
  confirmedAt: string | null
  amountDue: number | null
  captain: Captain
  sheet: TeamSheet
  group: string | null
  note: string
}

export type Stage = 'group' | 'quarter' | 'semi' | 'third' | 'final'

export interface Side {
  teamId: string | null
  /** Shown until the team is known, for example "Winner Group A". */
  label: string
}

export interface Match {
  id: string
  /** Order of creation. Numbers the knockouts: "Semi-final 1" is the first semi. */
  seq: number
  stage: Stage
  group: string | null
  home: Side
  away: Side
  /** Local kick-off time, "HH:MM", or empty if not set yet. */
  time: string
  pitch: string
  homeScore: number | null
  awayScore: number | null
  homePens: number | null
  awayPens: number | null
  /** True at full time. Only finished group matches count in the table. */
  final: boolean
}

export type KnockoutSize = 0 | 2 | 4 | 8

export interface Settings {
  name: string
  shortName: string
  /** "YYYY-MM-DD", or empty until the date is set. */
  date: string
  startTime: string
  endTime: string
  venue: string
  maxTeams: number
  squadMin: number
  squadMax: number
  earlyFee: number | null
  /** Last day of the early price, "YYYY-MM-DD", Sydney time. */
  earlyUntil: string
  fee: number | null
  prizeWinner: number | null
  prizeRunnerUp: number | null
  prizeNote: string
  registrationOpen: boolean
  /** How many groups the teams are drawn into. */
  groups: number
  /** How many teams reach the knockouts: 8 starts with quarter-finals, 0 means there are none. */
  knockout: KnockoutSize
  /** About the day, for the home page. The first paragraph shows larger. */
  info: string
  contactEmail: string
  contactInstagram: string
  payId: string
  payIdName: string
  alertEmails: string
}

/** Only shown to a captain who has registered, or to organisers. */
export type PrivateSetting = 'payId' | 'payIdName' | 'alertEmails'
export type PublicSettings = Omit<Settings, PrivateSetting>

export interface PublicPlayer extends Player {
  captain?: true
}

export interface PublicTeam {
  id: string
  name: string
  kit: Kit
  formation: FormationId
  starters: (PublicPlayer | null)[]
  subs: (PublicPlayer & { line: Line })[]
  group: string | null
}

export interface PublicData {
  settings: PublicSettings
  teams: PublicTeam[]
  /** Teams that have registered but are not confirmed yet. Never named. */
  held: number
  matches: Match[]
}

/** What a captain sees on their private entry page. */
export interface Entry {
  reference: string
  status: RegistrationStatus
  amountDue: number | null
  captain: Captain
  sheet: TeamSheet
  payId: string
  payIdName: string
  canEdit: boolean
  emailOn: boolean
}

export interface MailLog {
  organisers: 'sent' | 'failed'
  captain: 'sent' | 'failed'
  at: string
}

export interface OrganiserData {
  settings: Settings
  teams: Registration[]
  matches: Match[]
  mail: Record<string, MailLog>
  emailOn: boolean
}
