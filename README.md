# Tech Radar

Collects technology news from about 20 public sources, keeps only the last 24
hours, and merges articles about the same event into one story. It is step 1 of
a free, self-updating technology news and interview preparation website.

## Run it

You need Python 3.12 or newer. In a terminal inside this folder:

```
python -m venv .venv
.venv\Scripts\activate          (Windows)
source .venv/bin/activate       (Mac or Linux)
pip install -e ".[dev]"
radar-collect
```

It prints one line per source, then saves its results in `data/`:

| File | What it holds |
|---|---|
| `data/stories/2026-12-24.json` | Stories first seen on that date in India |
| `data/projects.json` | New GitHub projects, ranked by stars per day |
| `data/status.json` | What each source returned, and any errors |

Run the automated tests with `pytest`. They use made-up web pages, so they work
without internet.

No environment variables are needed. If `GITHUB_TOKEN` is set, GitHub allows
more searches.

## How it works

```
sources.toml -> readers.py -> collect.py -> dedupe.py -> store.py -> data/
               read each      keep last     merge same   save as
               website        24 hours      news         JSON
```

| File | Job |
|---|---|
| `sources.toml` | The list of websites. Set `active = false` to switch one off |
| `models.py` | The shapes of a Source, an Article and a Story |
| `fetch.py` | Downloads a page, and tries again if the site is busy |
| `readers.py` | Turns RSS, Hacker News and Hugging Face data into Articles |
| `projects.py` | Finds new GitHub projects |
| `dedupe.py` | Decides whether two articles are the same news |
| `store.py` | Saves and loads the JSON files |
| `collect.py` | Runs everything in order |

## The ideas worth understanding

**1. Dates are checked, not trusted.** An article without a publication date is
skipped. An "updated" date is ignored, because an edited old article would look
new. Everything is converted to UTC, then filed by the date in India. Some blogs
give only a day and no time, so those count until 24 hours after that day ends.

**2. Hacker News dates are different.** They say when someone posted a link, not
when the article was written. Those articles are marked `listed` instead of
`published`, so the website can say so honestly.

**3. Duplicates are found in three steps** (`dedupe.py`):

- The same address, after removing tracking codes such as `utm_source`.
- Similar headlines: shared words divided by all words (called *Jaccard
  similarity*) is at least 0.5.
- At least three shared rare words. "Bounce bags $27M from Sofina" and "Bounce
  raises $27 Mn led by Sofina" share few words overall, but the shared ones are
  unusual.

Headlines with completely different numbers are never merged, so Python 3.14 and
Python 3.15 stay separate.

**4. Every story says how well it is supported:** `official` (the organisation
announced it), `multiple` (two or more news outlets) or `single`. Hacker News
never counts as confirmation.

**5. One broken website does not stop the rest.** Its error is written to
`status.json`. If more than half of the sources fail, the whole run is marked as
failed.

**6. Running it twice is safe.** It remembers three days of stories, so a second
run adds only what is new. This property is called *idempotence*, and it is a
common interview topic.

## Known limits

- Very different headlines for the same event can still appear as two stories.
- Stars per day is an average since a project was created, and stars can be
  bought, so it measures attention and not quality.
