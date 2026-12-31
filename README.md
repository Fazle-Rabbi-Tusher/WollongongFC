# Wollongong Football Cup

The website for a 7-a-side football tournament, live at [wollongongfc.netlify.app](https://wollongongfc.netlify.app).

- **Public site:** table, fixtures, results, top scorers and other stats, and every team with its players on a pitch.
- **Captains:** register a team, get the payment details and a reference, and change the team sheet later from their own private link.
- **Organisers:** a password-protected area at `/organiser` to check payments, make the draw, enter scores and change the settings.

## Put it online

You need this repository on GitHub and a free [Netlify](https://app.netlify.com) account.

1. In Netlify, choose **Add new project**, then **Import an existing project**. Pick GitHub, then this repository. The build settings fill themselves in.
2. Before you deploy, add an environment variable called `ORGANISER_PASSWORD`. Use at least 10 characters that nobody could guess, so not the name of the cup. Everyone who runs the cup shares this password. If you miss this step, add it later under **Project configuration**, then **Environment variables**, and deploy again.
3. Deploy. When it finishes, open the site and add `/organiser` to the address. Sign in.
4. Open **Settings**. Enter your PayID, your bank account or both, the account name banks show, and a contact for captains. Read the game rules and the terms and conditions there too, and change anything that is not your rule.

Teams can now register. New teams show up in the organiser area straight away.

To change the password later, edit `ORGANISER_PASSWORD` and deploy again. Everyone then signs in with the new one.

To get a nicer address, change the project name in Netlify or connect your own domain.

On Netlify's free plan each deploy uses part of a [monthly allowance](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/), enough for about 20, and the site pauses if it runs out. Every change pushed to the live branch is a deploy, so save small changes up and push them together. Teams, scores and settings changed in the organiser area do not count.

### Turn on email

This is optional, and free with a Gmail account. Captains are emailed how to pay when they register, and that they are in when you mark them as paid. You are emailed each new team.

In the organiser area, open **Settings**, then **Set up email**, and follow the steps there. You need a Gmail account with 2-Step Verification and an [app password](https://myaccount.google.com/apppasswords).

A mailbox that is not Gmail goes in Netlify instead. Under **Project configuration**, then **Environment variables**, add `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS`, and `SMTP_PORT` if it is not 465. Then deploy again.

## Run the cup

| Tab | What you do there |
| --- | --- |
| **Teams** | Check your bank for each payment reference and mark the team as paid. It then appears on the public site. Share the sign-up link with teams. Add teams by hand, edit any detail, text or email captains, download everything as a spreadsheet. |
| **Draw** | Choose 1 to 8 groups. Draw at random or place teams yourself. Create the group matches and the knockouts, with your kick-off times and pitches. |
| **Matches** | Enter scores as they happen. The table updates by itself and winners move into the next round. Choose who scored, who set it up, who got a card and who played best, and the Stats page counts them. Move every remaining kick-off if you run late. |
| **Settings** | PayID and bank account, prices, places, squad sizes, date, venue, prizes, home page text, which stats to keep, contacts, game rules, terms and conditions, and email. |

Good to know:

- A team that has registered holds a place, shown publicly as "Place held". Its name stays hidden until you mark it as paid.
- Captains have to tick the terms and conditions before they can register. The terms say that every team plays by the game rules.
- The price is fixed when a team registers. Changing prices later does not change what registered teams owe.
- If a captain's email does not go through, their team says so on the Teams tab, and you can send it again from there.
- Some email apps put the site's emails in spam. Captains are told to look there as soon as they register. Ask anyone who finds one there to mark it as not spam.
- Captains can edit their team sheet until the day before the event.
- Naming scorers is optional and can wait until after full time. The score and the table never depend on it.
- Goals stay with a player when you correct their name on the Teams tab. Put a different name there and that player starts from zero.
- Download the spreadsheet now and then. It is your backup.

## Privacy

Captains' emails and mobiles, payment references and notes only appear in the organiser area and in organiser emails. Player names, shirt numbers, positions, goals and cards are public once a team is paid. Only a captain who has registered sees the PayID or bank account.

The Gmail app password is kept in the site's private storage, and the organiser area never shows it again. Delete it in Google to cut the site off.

Never commit a password, payment details or anybody's details to this repository. It is public.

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
| `shared/` | Tournament rules: tables, draw, schedule, knockouts, stats, prices, validation. Used by the site and the server. |
| `server/` | The private server: registrations, sign-in, storage, email. |
| `netlify/functions/` | Connects the server to Netlify. |
| `src/` | The site. `src/organiser/` is the organiser area, `src/art/` the drawings. |
| `demo/` | The click-through preview and its made-up teams. |

Only the live site uses the real storage. Netlify previews and local runs have their own.

## Credits

Type is [Archivo](https://github.com/Omnibus-Type/Archivo) under the SIL Open Font License, cut down to the characters the site needs. Rarer accented letters are in files of their own, which a browser only fetches for a name that has them. See `src/fonts/OFL.txt`. The crest was redrawn from the event poster. The Instagram logo is from [Simple Icons](https://github.com/simple-icons/simple-icons).
