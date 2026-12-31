export type Line = 'GK' | 'DEF' | 'MID' | 'FWD'

export type FormationId = '2-3-1' | '3-2-1' | '2-2-2' | '3-1-2' | '2-1-2-1'

export type KitPattern = 'plain' | 'stripes' | 'hoops' | 'halves' | 'sash'

export interface Kit {
  base: string
  trim: string
  pattern: KitPattern
}

export interface Player {
  /** Set by the server, so goals stay with a player whose name is corrected. Empty on a sheet that has not been saved yet. */
  id: string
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
  /** The captain ticked that the team agrees to the terms and the game rules. Missing if an organiser added the team, or there were neither. */
  agreed?: true
}

export type Stage = 'group' | 'quarter' | 'semi' | 'third' | 'final'

export interface Side {
  teamId: string | null
  /** Shown until the team is known, for example "Winner Group A". */
  label: string
}

/** A player, named as they were at the time, in case they leave the team sheet later. */
export interface PlayerRef {
  id: string
  teamId: string
  name: string
}

export interface Goal {
  /** Null while nobody has said who scored. "own" is an own goal by the other team. */
  by: PlayerRef | 'own' | null
  assist: PlayerRef | null
}

/** What one team's players did in a match. */
export interface SideReport {
  /** In the order they went in. Can be shorter than the score, never longer. */
  goals: Goal[]
  yellow: PlayerRef[]
  red: PlayerRef[]
}

/** Who scored, who was booked and who played best. Organisers can leave out any of it. */
export interface Report {
  home: SideReport
  away: SideReport
  best: PlayerRef | null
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
  /** Missing until somebody adds to it. */
  report?: Report
}

/** The lists on the Stats page. */
export type StatId = 'goals' | 'assists' | 'best' | 'cleanSheets' | 'teamGoals' | 'cards'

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
  /** The lists on the Stats page. The score cards ask only for what these need. */
  stats: StatId[]
  /** About the day, for the home page. The first paragraph shows larger. */
  info: string
  contactEmail: string
  contactInstagram: string
  /** On the Game rules page, which says "Coming soon" while this is empty. */
  rules: string
  /** Has its own page. Empty takes the page and every link to it away. */
  terms: string
  payId: string
  /** "123-456", or empty. Never set without the account number. */
  bsb: string
  /** Digits only. */
  accountNumber: string
  /** The name banks show, for the PayID and the bank account alike. */
  payIdName: string
  alertEmails: string
}

/** Only shown to a captain who has registered, or to organisers. */
export type PaymentDetails = Pick<Settings, 'payId' | 'bsb' | 'accountNumber' | 'payIdName'>
export type PrivateSetting = keyof PaymentDetails | 'alertEmails'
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
export interface Entry extends PaymentDetails {
  reference: string
  status: RegistrationStatus
  amountDue: number | null
  captain: Captain
  sheet: TeamSheet
  canEdit: boolean
  /** The captain has been sent the link to this page, or is about to be. */
  emailed: boolean
}

/** What became of the emails about a team. A missing one was never sent. */
export interface MailLog {
  /** The organisers' alert. */
  organisers?: MailOutcome
  /** How to pay, when the team registered. */
  captain?: MailOutcome | 'sending'
  /** The place is confirmed, when an organiser marked the team as paid. */
  confirmed?: MailOutcome
  at: string
}
export type MailOutcome = 'sent' | 'failed'

/** The Gmail account that sends the site's email, and the app password that opens it. */
export interface Mailbox {
  address: string
  password: string
}

export interface OrganiserData {
  settings: Settings
  teams: Registration[]
  matches: Match[]
  mail: Record<string, MailLog>
  /** Where email is sent from. Null while email is off. Its password never leaves the server. */
  mailbox: { address: string; setInNetlify: boolean } | null
}
