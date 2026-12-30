# Wollongong Football Cup

The website for a 7-a-side football tournament, live at [wollongongfc.netlify.app](https://wollongongfc.netlify.app).

- **Public site:** table, fixtures, results, and every team with its players on a pitch.
- **Captains:** register a team, get the PayID and a payment reference, and change the team sheet later from their own private link.
- **Organisers:** a password-protected area at `/organiser` to check payments, make the draw, enter scores and change the settings.

## Put it online

You need this repository on GitHub and a free [Netlify](https://app.netlify.com) account.

1. In Netlify, choose **Add new project**, then **Import an existing project**. Pick GitHub, then this repository. The build settings fill themselves in.
2. Before you deploy, add an environment variable called `ORGANISER_PASSWORD`. Use at least 10 characters that nobody could guess, so not the name of the cup. Everyone who runs the cup shares this password. If you miss this step, add it later under **Project configuration**, then **Environment variables**, and deploy again.
3. Deploy. When it finishes, open the site and add `/organiser` to the address. Sign in.
4. Open **Settings** and enter your PayID, the account name your bank shows for it, and a contact for captains.

Teams can now register. New teams show up in the organiser area straight away.

To change the password later, edit `ORGANISER_PASSWORD` and deploy again. Everyone then signs in with the new one.

To get a nicer address, change the project name in Netlify or connect your own domain.

On Netlify's free plan each deploy uses part of a [monthly allowance](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/), enough for about 20, and the site pauses if it runs out. Every change pushed to the live branch is a deploy, so save small changes up and push them together. Teams, scores and settings changed in the organiser area do not count.

### Get an email for every new team

This is optional. It also emails captains their payment details and tells them when their payment has arrived.

1. Pick the Gmail account that should send the emails. Turn on 2-Step Verification for it, then create an [app password](https://myaccount.google.com/apppasswords).
2. In Netlify, go to **Project configuration**, then **Environment variables**. Add `SMTP_USER` (the Gmail address) and `SMTP_PASS` (the app password).
3. Deploy again so the change takes effect.
4. In the organiser area, open **Settings**, choose who gets the alerts, and send a test.

For a mailbox that is not Gmail, also set `SMTP_HOST`, and `SMTP_PORT` if it is not 465.

## Run the cup

| Tab | What you do there |
| --- | --- |
| **Teams** | Check your bank for each payment reference and mark the team as paid. It then appears on the public site. Copy the sign-up link to send to teams. Add teams by hand, edit any detail, text or email captains, download everything as a spreadsheet. |
| **Draw** | Choose 1 to 8 groups. Draw at random or place teams yourself. Create the group matches and the knockouts, with your kick-off times and pitches. |
| **Matches** | Enter scores as they happen. The table updates by itself and winners move into the next round. Move every remaining kick-off if you run late. |
| **Settings** | PayID, prices, places, squad sizes, date, venue, prizes, home page text, contacts and email alerts. |

Good to know:

- A team that has registered holds a place, shown publicly as "Place held". Its name stays hidden until you mark it as paid.
- The price is fixed when a team registers. Changing prices later does not change what registered teams owe.
- Captains can edit their team sheet until the day before the event.
- Download the spreadsheet now and then. It is your backup.

## Privacy

Captains' emails and mobiles, payment references and notes only appear in the organiser area and in organiser emails. Player names, shirt numbers and positions are public once a team is paid.

Never commit the password, the PayID or anybody's details to this repository. It is public.

## Change the code

Needs Node 22.12 or later.

```sh
npm install
cp .env.example .env   # then set ORGANISER_PASSWORD
npm run dev            # the site and its server, with separate test storage
npm test               # rules, validation and server tests
npm run build
npm run demo           # a click-through preview with made-up teams, in dist-demo/
```

| Folder | Holds |
| --- | --- |
| `shared/` | Tournament rules: tables, draw, schedule, knockouts, prices, validation. Used by the site and the server. |
| `server/` | The private server: registrations, sign-in, storage, email. |
| `netlify/functions/` | Connects the server to Netlify. |
| `src/` | The site. `src/organiser/` is the organiser area, `src/art/` the drawings. |
| `demo/` | The click-through preview and its made-up teams. |

Only the live site uses the real storage. Netlify previews and local runs have their own.

## Credits

Type is [Archivo](https://github.com/Omnibus-Type/Archivo) under the SIL Open Font License, cut down to the characters the site needs. See `src/fonts/OFL.txt`. The crest was redrawn from the event poster.
