import type { PaymentDetails } from './types'

/** The ways captains can pay. Organisers fill in a PayID, a bank account, or both. */
export const waysToPay = ({ payId, bsb, accountNumber }: PaymentDetails) => ({
  byPayId: payId !== '',
  byBank: bsb !== '' && accountNumber !== '',
})

/** Reads "BSB: 123456 Acc: 12345678". Null for anything else, such as a real PayID. */
export function bankAccount(text: string): Pick<PaymentDetails, 'bsb' | 'accountNumber'> | null {
  const [, bank, branch, accountNumber] =
    text
      .replace(/(\d)[\s\p{Pd}]+(?=\d)/gu, '$1')
      .match(/^\W*BSB\W*(\d{3})(\d{3})\W*(?:a\/?c|acct?|account)?\W*(?:no|num|number)?\W*(\d{4,10})\W*$/i) ?? []
  return accountNumber ? { bsb: `${bank}-${branch}`, accountNumber } : null
}

export const canPay = (details: PaymentDetails) => Object.values(waysToPay(details)).some(Boolean)
