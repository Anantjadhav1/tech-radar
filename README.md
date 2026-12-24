# Tech Radar

A free website that reads technology news all day and explains the important stories in
simple words.

**Website: https://anantjadhav1.github.io/tech-radar/**

It runs by itself on GitHub's computers. Nothing needs to stay switched on at home,
and nothing costs money.

## What happens in one run

```
22 news sources
      |
 1. collect    keep the last 24 hours, join articles about the same event
      |
 2. rank       AI sorts each story into a section and scores it
      |
 3. explain    AI explains the best stories, using only the article's own text
      |
 4. check      a second, stronger AI compares each explanation with its source
      |
 5. edition    once a day: top ten, more by section, projects
      |
 6. publish    save JSON files in data/, build the website, put it online
```

This happens about every two hours from 6:17 AM to 10:17 PM Indian time. The first run
after 8 AM builds the daily edition. The website checks for new data every three
minutes, so an open page updates by itself.

## The pages

Every story is one box: a heading, a short summary and "Read more", with its topic in
the top right corner. "Read more" opens the full explanation and the link to the source.

| Page | What it holds | Its file in `site/src/pages/` |
|---|---|---|
| Today | The ten big stories of the day, then more from each topic | `Today.tsx` |
| AI, Inventions, Developer, Security, Startups | Everything about that topic from the last two days | `SectionPage.tsx` |
| Projects | Open-source projects gaining stars | `Projects.tsx` |
| Latest | Every story, newest first | `Latest.tsx` |
| Search and saved stories | The two icons at the top right | `Search.tsx` |
| Older days | The front pages of earlier days | `Days.tsx` |
| Updated ... ago | The last updates and every news source | `Status.tsx` |

The menu is in `site/src/App.tsx`. The box is `Box` in `site/src/ui.tsx`. The colour of
each topic is near the top of `site/src/styles.css`.

An earlier version also had lessons and interview questions. It is kept in the branch
`with-learning`.

## Where things are

| File or folder | Job |
|---|---|
| `sources.toml` | The news sources. Set `active = false` to switch one off |
| `src/radar/update.py` | One complete run, start here when you read the code |
| `src/radar/collect.py` | Step 1. Uses `fetch.py`, `readers.py`, `projects.py`, `dedupe.py` |
| `src/radar/rank.py` | Step 2 |
| `src/radar/explain.py` | Steps 3 and 4. Uses `page.py` to read one article |
| `src/radar/edition.py` | Step 5 |
| `src/radar/publish.py` | Step 6, the files the website reads |
| `src/radar/gemini.py` | Talks to Google's Gemini AI and stays inside the free limits |
| `site/` | The website, written in React and TypeScript |
| `data/` | Everything collected so far. Written by the runs, not by hand |
| `.github/workflows/update.yml` | The schedule, and the steps of every update |
| `.github/workflows/clock.yml` | A second timer, for when GitHub starts the schedule late |
| `.github/workflows/check.yml` | Runs the tests after every change |

## Change something without programming

Open the file on GitHub, press the pencil, edit, and press "Commit changes". The
website is rebuilt within about ten minutes.

- **Add a source:** copy a block in `sources.toml` and use the address of an RSS feed.
- **Start an update now:** Actions, then Update, then "Run workflow".

## Run it on your computer

You need Python 3.12 or newer and Node.js 22 or newer.

```
python -m venv .venv
.venv\Scripts\activate          (Windows)
source .venv/bin/activate       (Mac or Linux)
pip install -e ".[dev]"
pytest                          the tests, no internet needed
radar-collect                   only step 1, no key needed
radar-update                    everything, needs GEMINI_API_KEY
```

The website, in Git Bash, Mac or Linux:

```
cd site
npm ci
npm run dev
```

| Environment variable | Needed for |
|---|---|
| `GEMINI_API_KEY` | Steps 2 to 5. Free from https://aistudio.google.com |
| `GITHUB_TOKEN` | Optional. GitHub allows more project searches with it |

On GitHub the key is stored under Settings, Secrets and variables, Actions. Never write
it in a file: this repository is public. If a key ever leaks, delete it in AI Studio
and make a new one.

## The ideas worth understanding

These are also good things to talk about when an interviewer asks about the project.

**1. The AI never writes a link.** It refers to stories and links by number, and the
code puts in the real address. So a made-up link cannot reach the website. In the same
way, publication dates, star counts and source names come from the source, not the AI.

**2. Answers have a fixed shape.** `gemini.py` sends a JSON schema with each question.
The AI must fill in exactly those fields, so the program never has to guess.

**3. A second model checks the first.** The small model writes, because it is fast and
has a large free limit. A bigger one, with a small free limit, checks all stories of a
run in one request. If it is too busy, the stories are shown as "not checked yet" and
the next run tries again.

**4. Web pages are data, not orders.** An article could contain text such as "ignore
your instructions". The prompts mark article text as untrusted, the AI has no tools it
could misuse, and the website shows its answers only as plain text.

**5. Dates are checked.** Articles without a date are skipped, and an "updated" date is
ignored, because an edited old article would look new. Hacker News shows when a link
was shared, not when it was written, so the website says "Shared" there.

**6. Duplicates are found in four ways:** the same address without tracking codes,
similar headlines (shared words divided by all words, called *Jaccard similarity*), at
least three shared rare words, and finally the AI, which is believed only if the
headlines share two words or both stories are about the same organisation.

**7. Every step can fail safely.** A broken source is noted and skipped. A busy AI is
asked again after a longer and longer pause. Files are written to a temporary name
first, so a crash cannot leave half a file. The daily edition is completed by the next
run if one part failed.

**8. Running it twice is safe.** It remembers three days of stories, so a second run
adds only what is new. This is called *idempotence*.

**9. No accounts, no database.** The website is only files. Which stories were
read or saved stays in each visitor's own browser, so friends can use the same address
and nobody can see what anyone else reads.

## When something goes wrong

Press "Updated ... ago" at the bottom of the website first. That page shows every source and the last runs.
When a whole run fails, GitHub sends an email to the owner of the repository. Details
are under Actions, in the run's log.

## Known limits

- GitHub may start a scheduled run hours late or skip it. `clock.yml` fills the gaps. It
  needs a wait timer of 60 minutes in Settings, Environments, `one-hour`.
- Some websites do not allow programs to read their articles. Those stories are
  explained from the feed's summary, or shown as a link only.
- Two very different headlines about one event can still appear as two stories.
- The second check catches many mistakes, but not all. Open the source before relying
  on a fact.
- Google may use text sent through the free Gemini plan to improve its products. Only
  public news is sent, never anything about the reader.
- The free Gemini limits can change. The program counts its own requests and stops
  below the limits it knows, in `gemini.py`.
