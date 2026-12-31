export const players = ['Ana Ruiz', 'Ben Cole', 'Cai Morgan', 'Dev Shah', 'Eli Ward', 'Finn Ortiz', 'Gus Hale']
export const entry = () => ({
  captain: { name: 'Ana Ruiz', email: 'ana@example.com', mobile: '0412 345 678' },
  sheet: {
    teamName: 'Coastal Kings',
    kit: { base: '#1d4ed8', trim: '#ffffff', pattern: 'stripes' },
    formation: '2-3-1',
    starters: players.map((name, i) => ({ name, number: String(i + 1) })),
    subs: [{ name: 'Hana Lee', number: '', line: 'MID' }] as { name: string; number: string; line: string }[],
  },
  agreed: true,
})
