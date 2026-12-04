# Fathom

**A seven-round rarity quiz. Any correct answer counts, but the rarer it is, the deeper you dive.**

You pick a theme and get seven open questions, like *"Name a country in Africa"*. Type one answer per round.
A common answer (Egypt) keeps you near the surface. A correct answer few people would think of
(Comoros, São Tomé and Príncipe) sends you down through the ocean's zones toward the bottom of
the Mariana Trench. Your score is the total depth of your seven dives, in metres.

When you finish, you get a **challenge link**. Anyone who opens it plays the same seven questions,
sees the depth you reached after each round, and tries to beat you.

## Themes

| Theme | Example questions |
|---|---|
| Geography | Countries in Africa, US states, landlocked countries, countries bordering China |
| Science & Space | Chemical elements, bones, constellations, moons, cloud types |
| Animals & Nature | Dog breeds, wild cats, sharks, flightless birds, Australian animals |
| Food & Drink | Fruits, cheeses, pasta shapes, cocktails, Indian dishes |
| Sports | Olympic sports, NBA and NFL teams, F1 champions, Premier League clubs |
| Screen & Stage | Instruments, Shakespeare plays, Pixar and Ghibli films, Harry Potter characters |
| Mixed Depths | Seven questions drawn from all of the above |

There are 50 questions in total. Each game draws 7, so replays feel different.

## How scoring works

1. **Validity.** Every question has a chart of accepted answers with their aliases
   (e.g. *Ivory Coast / Côte d'Ivoire*). Matching ignores case, accents, punctuation, a leading
   "the", plurals and small typos (one letter for most words, two for long ones). An answer that's
   not on the chart scores 0 m.
2. **Rarity.** Each accepted answer has a popularity weight: an estimate of how many people in a
   broad group of players would give it. A game like this normally learns that from thousands of
   real players. This prototype has none yet, so **the weights were estimated by an AI (Claude)**
   from how famous, commonly taught and talked-about each answer is. An answer's share is its
   weight divided by the question's total.
3. **Depth.** Share becomes depth on a log scale:

   ```
   r     = log10(100 / share%) / log10(100 / 0.01)      (clamped to 0..1)
   depth = 10,994 m × r^2.4
   ```

   So roughly:

   | Zone | Depth | Share of players |
   |---|---|---|
   | Sunlight | 0–200 m | more than 18% |
   | Twilight | 200–1,000 m | 3.4% to 18% |
   | Midnight | 1,000–4,000 m | 0.24% to 3.4% |
   | Abyssal | 4,000–6,000 m | 0.08% to 0.24% |
   | Hadal | 6,000–10,994 m | less than 0.08% |

4. **Rank.** Your seven-dive total earns a title, from *Beachcomber* to *Trench Legend* (55,000 m+).

## Playing with friends

When you finish, the results screen shows a link like:

```
https://<your-site>/#vs1-geo-jybg9-Ishu-13-d-0-0-0-0-0
```

The part after `#` holds the theme, the random seed that picked the questions, your name and which
answer you gave each round. There's no server, so the link works on any static host. A friend can
also paste the code on the home screen under *"Got a challenge code from a friend?"*.

## Run it

It's plain HTML, CSS and JavaScript with no build step and no dependencies.

```bash
npm start            # or: python3 -m http.server 8000
# open http://localhost:8000
npm test             # engine + data checks (Node 18+)
```

Opening `index.html` straight from disk also works.

## Put it online (shareable link)

The game is live at **https://ishwinder03.github.io/Midterms/**.

GitHub Pages serves the `gh-pages` branch, which holds only the site files
(`index.html`, `css/`, `js/`). To publish changes, copy those files onto `gh-pages` and push it:

```bash
git checkout gh-pages
git checkout <your-branch> -- index.html css js
git commit -m "Update site" && git push
git checkout <your-branch>
```

Challenge links always point to that address (`PUBLIC_URL` in `js/app.js`), even when you play a
copy that runs elsewhere, such as inside Claude or from a file on your computer.
`.github/workflows/tests.yml` runs the tests on every push.

## Project layout

```
index.html              the page: home, play and results screens
css/style.css           styles (one night-ocean palette, responsive down to 360px)
js/data.js              question bank and AI-estimated answer weights
js/engine.js            matching, rarity-to-depth scoring, seeded games, challenge codes
js/app.js               UI: timer, depth gauge, reveals, results, sharing
tests/engine.test.js    data integrity and scoring tests
.github/workflows/      runs the tests on every push
```

## Adding questions

Add an object to a theme in `js/data.js`:

```js
{ q: 'Name a planet', a: `Mars:30|Jupiter:25|Earth/Terra:15|Neptune` }
```

Each answer is `Name/Alias/Alias:weight`, separated by `|`. A missing weight uses the question's
default `d` (0.3 if not set). **Add new questions and answers at the end of their lists:**
challenge links store positions, so reordering breaks links already shared.

## Ideas for later

- Record real answers (a tiny backend or a hosted database) and blend them into the weights, so
  the charts move from AI estimates toward real player data.
- Live rooms where friends answer the same question at the same time.
- Daily puzzle: one shared seed per day.
