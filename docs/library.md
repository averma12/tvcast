# Your library

The panel opens to **Library**. Videos come from `~/Movies` by default. Manage folders in
**Settings**; Add folder sits above the scrollable folder list. Removing a folder from the catalogue
never deletes its files. Close Settings or Correct match with the close button, Escape, or a click
outside the dialog. New files are found
automatically within a minute. **Rescan** or `tv open` checks immediately.

**Grid** is the default view; the list/grid icons switch views. Search by title or year and choose
a sort: title starts A–Z, runtime shortest first, year newest first, and IMDb rating highest first.
Search shows matching movies directly, including those in collections beneath the current location.
Those results show their collection name; clearing the search restores the chosen folder view.
The direction arrow reverses that order; unknown values remain last. View and sorting preferences
are remembered in this browser. The theme button cycles through **Auto**, **Light** and **Dark**;
Auto follows the Mac's appearance setting, and the chosen mode is remembered.
Icon labels appear on hover or keyboard focus; Escape dismisses the label.

The media-type (`All titles`, `Movies`, `Series`), genre, language, age-rating and film-collection menus and searchable actor/director picker
filter titles at the current location. **No collection** finds entries without a TMDB film
collection, including unmatched files. Language matches any listed language. Age ratings are
TMDB's US movie and TV certifications (`G`, `TV-Y`, `TV-Y7`, `TV-G`, `PG`, `TV-PG`, `PG-13`, `TV-14`, `R`, `TV-MA`, `NC-17`), listed from least to most restrictive and shown
beside the year and runtime/episode count on cards and detail pages. The theatrical rating is preferred over
other releases for movies. **No age rating** finds titles that are unmatched, unrated (NR) or have no US
certification. Cached information that lacks an age-rating check refreshes in the
background to add one. Sort and filter menus follow the
chosen appearance. Clear a person filter with the single
clear button inside its field. Watched status and **Show subfolders as collections** sit beside the
actor/director picker; all controls stay visible as the toolbar wraps in narrow windows. Each
single-select menu shows its current selection without a separate filter chip. Choose its All
option to clear that selection, or use **Clear filters** to reset all filters.
**Needs attention**
groups unmatched or ambiguous films, metadata errors and matched films without posters. Its count
covers the current location and its subfolders; deliberate **Leave unmatched** choices are excluded.
The control stays hidden when no issues remain unless the filter is active. In narrow windows,
collection cards form a compact horizontal strip so movie artwork remains near the top.
On a movie's detail page, selecting a genre, language code, director, cast member or film collection opens a fresh Library browse
for that selection, without retaining a title search that could hide related films. Returning
from details or TV controls otherwise restores the search, filters and scroll position.

### Collections and subfolders

**Show subfolders as collections** is on by default. The current location shows collection folders first,
then its movies. Open a collection to browse its contents and use the breadcrumbs to go back.
Turn this off to show all movies recursively beneath the current location. The choice is remembered.
Opening a collection starts at the top; browser Back restores the previous location's scroll position.
Search and Needs attention show matching movies directly across subfolders in either mode.

A folder containing one main movie is shown as that movie, even when it also contains subtitles
or extras. Grouping folders such as **Saga** and **Trilogy** remain collections. Nested
collections work the same way; a grouping folder with a loose movie and child movie folders keeps
both its own movie and its child collections. These controls change browsing, not files on disk.

### Playback and watched status

The play icon opens the original file in its default macOS application. Set that application in
Finder’s **Get Info → Open with → Change All** for each video type you use. Local playback does
not update TV Cast’s watched status or TV resume point, and does not interrupt casting.

The cast icon switches to **TV** and starts the movie. With no selected TV, choose one or use
**Find TVs**; the requested movie stays pending until selection or cancellation. Failed casts
show **Retry**. The TV tab contains the playback controls and queue, not another catalogue.
The playing title opens its Library detail page. The seek bar shows elapsed / total time on the
left and remaining time on the right.

The watched/unwatched toggle sits on the poster on the detail page. Covers show a green
check corner for watched films and a blue circle corner for unwatched films, with hover labels.
In Library and on movie pages, the corner is a keyboard-accessible button that toggles watched status.
**Undo** appears
for eight seconds after a change and remains available while it has keyboard focus. Press ⌘Z
(Ctrl+Z) outside a text field to undo the change. Toggling or
undoing watched status preserves the TV resume point.
Open a movie’s detail page to reveal its file in Finder, correct its
metadata match, add it to the TV queue, or move its folder/files to the Trash (behind a confirmation
dialog showing the exact paths). Series detail pages offer the same **Delete from disk…** action
for the entire series folder, and episode detail pages can delete a single episode file. IMDb, Letterboxd and TMDB icons open in new tabs and
show their names on hover. Known identifiers link to the film directly; missing identifiers use
a labelled title/year search. A Wikipedia icon appears when the matched film has a verified
English article. Finishing a later TV playback can mark it watched again.
Separate editions are separate entries; renaming or moving a
file gives it a new identity and does not migrate its personal state or manual match.
Film collections from TMDB are independent of folders: their detail-page links show only the
matching movies already in your library, across folders. The breadcrumb names the collection;
use **Library** in the breadcrumb or **Clear filters** to leave it.

**Runtime** is measured from the file with `ffprobe` (`brew install ffmpeg`). Missing file durations stay
unknown rather than borrowing the database or TV playback duration.

### Movie & series information

In **Settings**, paste a **TMDB API Read Access Token** from your
[TMDB API settings](https://www.themoviedb.org/settings/api). The token stays in an owner-only file
beside TV Cast’s metadata cache and is never returned to the browser after saving. Requests send
titles and years for matching, not paths or video contents. A saved credential appears as
a read-only masked field; **Replace token** opens an editable field with **Save token** and
**Cancel**. **Remove token** clears the saved credential while retaining downloaded information.

TV and anime series collapse into a single **Series** card in the combined Library alongside movies.
Opening a series shows its poster, synopsis, cast, studios, season tabs, and an episode-by-episode list
with episode titles, synopses, still images (when available), watched toggles, **Play next**, and
**Queue season**. Series metadata uses TMDB TV first (reusing the same TMDB token) and automatically
falls back to keyless **MyAnimeList (via Jikan)** for anime not on TMDB or when no TMDB token is set.
TMDB-matched anime also fetch additional MyAnimeList info (MAL score, rank, studios and direct link)
in the background whenever available. **IMDb** remains the sole rating and sort metric across movies
and series; missing IMDb ratings stay blank and sort last, while MAL info is shown additionally where
available. In a series' **Correct match** dialog, switch between **TMDB TV** and **MyAnimeList (Jikan)**
(with an optional season number override for single-season folders on TMDB TV).

Movie information and posters download in the background and remain available offline. Matching
checks complete search results for a unique title/original-title and year, including verified
alternate titles and explicit edition labels. An adjacent release year is accepted only when
TMDB records a release in the filename’s year. Ambiguous movies show the reason on their detail
page and need a manual choice. Use **Correct match** to
search by title and optional year, select a result, or **Leave unmatched**. Manual choices survive
rescans. **Refresh metadata**, beside Rescan in the Library heading, refreshes the library's
information and posters without replacing manual matches or explicit Leave unmatched choices.
**Refresh metadata** on a movie's detail page refreshes only that movie. Change an explicit
Leave unmatched choice through Correct match first.

Downloads use three background workers and share cached results for editions of the same film.
TMDB outages and rate limits pause fetching and retry automatically after a delay. Other
fetch failures retry after five minutes; unmatched titles are checked again daily and when the
matching rules change. Cached information stays available throughout. **Refresh metadata** retries
immediately, subject to provider rate limits. Replace an invalid token in Settings. Successfully
cached TMDB information has no automatic expiry.

Genres, synopsis, film languages, collections, director and leading cast with character names
come from TMDB. Film language codes appear beneath the year, runtime and rating on the detail
page; hover or focus a code for its name, or select it to filter the library. These describe the film, not the audio tracks in your
local file. Actor names still open an actor filter. Ratings and vote counts come from
[IMDb's non-commercial datasets](https://data.imdb.com/non-commercial-datasets/), for personal and
non-commercial use under IMDb's terms. No additional API key is needed: movie matches supply the
IMDb IDs. A separate background worker downloads the compressed ratings dataset when needed,
at most once per day after a successful download, and caches scores for matched films. New
matches reuse the local dataset. Browsing reads only cached ratings; download failures preserve
existing scores, appear in the Library, and retry after five minutes. Missing IMDb ratings stay
blank and sort last, with no TMDB fallback. Vote counts appear beside the rating in the detail heading. Runtime is
measured from the local file. Without a token, files remain searchable and playable
using their filename titles and locally measured runtime.

Wikipedia links use TMDB's Wikidata ID and Wikidata's English Wikipedia sitelink, without title
searches or another API key. Only that ID is sent to Wikidata, without the TMDB token. Background
lookups cache both article links and missing articles; older caches are filled automatically.
Failed lookups keep cached information and verified links available, report an error, and retry
after five minutes. **Refresh metadata** checks the link again.

**Skipped Movies/TV — macOS restricted access** means that subfolder could not be read.
Other folders are still scanned. Keep ordinary video files in a separate readable folder.

## Folder layout

```
Movies/
├── Some Film (2001)/                 one video in a folder: the folder name is the title
│   ├── some.film.2001.1080p.mkv
│   └── some.film.2001.1080p.srt      subtitles: named like the video
├── Some Saga/                        a folder of movie folders is a collection
│   ├── Part One (1999)/part.one.mp4
│   └── Part Two (2002)/part.two.mp4
├── Example Show/                     multi-season series (Season folders or release-named season folders)
│   ├── Example Show S01 1080p .../S01E01-Pilot [A1B2C3D4].mkv
│   └── Example Show S02 1080p .../[Group] Example Show S2 - 01.mkv
├── Single Season S01 1080p .../      standalone single-season release folder
│   └── S01E01.mkv
└── Another.Film.2010.mp4             a loose file: the file name is the title
```

- **Titles:** dots and `[tags]` are cleaned up, and a year like `(2001)` is pulled out.
- **Subtitles:** see [Subtitles](#subtitles).
- **Skipped:** samples, extras folders (Featurettes, Extras, Trailers, …) and hidden files.
- **File types:** mp4, m4v, mov, mkv, avi, webm, ts, m2ts, mpg, mpeg, wmv.

## Subtitles

Subtitle files work on Samsung TVs: `.srt`, `.ass`, `.ssa` and `.vtt`, in any language. TV Cast
also sends them the ways Android TV renderers (Sony, Philips, Kodi) read them. Some TVs show
none of them; for those TV Cast burns the subtitles into the picture (see
[TVs that show no subtitle files](#tvs-that-show-no-subtitle-files)). TV Cast lists these files for a video:

- files named like it, beside it or in `Subs/`: `Film.srt`, `Film.en.srt`, `Film.fr.forced.srt`, `Film.en.sdh.ass`;
- files in `Subs/Film/` (episode packs);
- for a video alone in its folder, every other subtitle file beside it and in `Subs/`.

The language and SDH, forced and commentary flags come from the file name. The language can be
a code (`en`, `eng`) or a name (`English`). `hi` straight after a language means
hearing-impaired; on its own it means Hindi.

**What plays by default:**

1. the subtitles you last chose for that movie, including Off;
2. otherwise, subtitles inside the video file, which the TV shows by itself;
3. otherwise, a file beside the video named exactly like it (`Film.srt`, `Film.ass`, …);
4. otherwise, none. Choose one in the panel or with `tv subs`.

**While a movie plays:** the panel's **Subtitles** menu switches files instantly on a Samsung;
other TVs reload the video where it is, with a pause of a few seconds. **Add file…**
attaches any subtitle file on your Mac to the movie; TV Cast remembers it, and **Remove** detaches
it. From the terminal:

```sh
tv subs                     # list them; * marks the one showing
tv subs french              # switch by language, number or part of the name
tv subs off                 # or on
tv subs --add ~/Downloads/film.en.srt
tv open dune --subs ~/Downloads/dune.srt    # or --subs french, --subs off
```

**Subtitles inside the video** (MKV and MP4 tracks) are shown and switched by the TV itself:
use its own subtitle menu. A subtitle file chosen in TV Cast replaces them, and TV Cast's
**Off** doesn't hide them.

**Blu-ray image subtitles** (PGS) inside the video may not show at all. Find a text file online
(below), convert them with an OCR tool such as Subtitle Edit, or burn them into the picture.
Burning in re-encodes the whole video:

```sh
ffmpeg -i in.mkv -filter_complex "[0:v][0:s:0]overlay[v]" -map "[v]" -map 0:a:0 -c:a copy out.mp4
```

Text files in other encodings (Windows-1252, UTF-16) work. If a file shows the wrong
characters, save it as UTF-8.

### Finding subtitles online

**Find subtitles** on a movie's or episode's page searches subtitle sites in the language you
pick and lists what they have, best match first. Each result shows how well its release matches
your file; **Matches this file** means the site has subtitles for this exact file (by its hash,
for files over 10 MB), so they should be in sync. **Download** saves the file beside the video
as `Film.en.srt` (`Film.en.hi.srt` for SDH; a number is added rather than replacing a file) and
makes it the movie's subtitles, shown at once if the movie is playing. Where TV Cast can't write
to the folder, the file goes to its own folder in Application Support instead.

From the terminal, for the playing video:

```sh
tv subs --download              # English; lists results and asks which to download
tv subs --download french
```

The search uses [subliminal](https://github.com/Diaoul/subliminal), which TV Cast installs with
itself, and needs no account: it asks OpenSubtitles.org, Addic7ed, Gestdown, Podnapisi,
TVsubtitles and a few language-specific sites. A site that is down or blocks the request is
named as unreachable and the rest still answer. OpenSubtitles.com is not used: it requires an
account to download.

The video's file name, the title and year (or series and episode) TV Cast knows, and for files
over 10 MB hashes of parts of the file are sent to those sites. Nothing is sent until you
search.

### TVs that show no subtitle files

Some TVs' players show no subtitle file in any form TV Cast can send, nor the tracks inside
videos. Tested: a Philips Smart 4 Google TV, whose renderer is "Skyworth Media Renderer". On
such TVs TV Cast draws the chosen subtitle file into the picture. That re-encodes the video
(HEVC, on the Mac's media engine), so it needs `ffmpeg` (`brew install ffmpeg`) and the Command
Line Tools. Dolby Vision becomes HDR10.

`tv tvs` shows how each TV gets subtitles. TV Cast picks it for known TVs; change it with
`tv subs --mode auto|file|burn` or **Subtitles on this TV** in the panel.

There are two ways to play burned-in subtitles, both seekable with the TV's remote:

- **HLS** starts in seconds. TV Cast encodes four-second segments a little ahead of
  playback. A seek waits a few seconds for its segment. Audio is re-encoded as Dolby
  Digital Plus at 48 kHz so each segment holds whole audio frames. For 4K video
  (long edge of at least 3840 pixels), the encoder targets 14 Mbps with a 17 Mbps
  video rate limit to reduce buffering on busy scenes. Audio and stream overhead
  add to that rate. The picture may lose some fine detail in fast motion.
- **Copy** is the whole movie written once, in the background, in about a third of its running
  time. It then plays like any file: no waiting and no work for the Mac. The audio is kept, except
  TrueHD and DTS, which MP4 or most TVs can't take; those become Dolby Digital Plus. Copies are
  about as big as the movie and stay in `~/Movies/TV Cast subtitles` (which the library skips)
  until you delete them. A copy cut short when TV Cast stops is deleted the next time it starts.

`tv open` plays the copy when there is one, otherwise HLS:

```sh
tv burn dune                # make a copy in the background; tv status shows how far
tv open dune                # the copy if it's ready, else HLS
tv open dune --hls          # HLS even if there is a copy
tv open dune --copy         # the copy only (starts making one if there's none)
tv burn --list              # copies and the space they take
tv burn --delete dune       # delete the copy; the movie stays
```

In the panel, **Make copy** and **Delete copy** sit under the subtitles while a movie plays.

## Resume and queue

- **Play on TV** resumes a few seconds before where you stopped. Use **Start over** in the TV tab
  or `tv open … --from-start` to begin again.
- While nothing is casting, the TV tab shows the last played movie with **Resume** and
  **Start over**. **History** under the queue lists the other recently played movies, one row each.
- Use the cross beside a history entry to remove it, or **Clear history** to clear all entries.
  Movie files, resume positions and watched status are kept. Continued playback records history again.
- Progress is saved once a movie plays past 30 seconds, so a brief open neither joins History nor
  replaces a resume point. **Start over** replaces it at once.
- Past 95% counts as watched.
- **Add to TV queue** on the detail page adds a movie without starting it. Use **Play queue** to
  start, **Play next** to skip, the arrows to reorder, or the cross to remove an entry. **Clear**
  leaves the current movie playing.
- The next queued movie starts when the current cast finishes. Stop, TV changes and disconnections
  leave the remaining queue intact. An empty queue ends playback.
- The queue survives restarts. Unavailable videos stay listed; reconnect their folder and rescan,
  or remove them. Failed playback keeps the entry for retry.
- The Mac stays awake while a movie plays. Closing the lid still puts it to sleep.

## Videos the TV can't play

With `ffprobe` installed (`brew install ffmpeg`), each video is checked once. A video the TV likely
can't decode shows a compatibility note on its detail page and asks before trying to cast.

The most common case is DTS or TrueHD audio on Samsung TVs, which plays silent. To fix a file,
convert just its audio:

```sh
ffmpeg -i in.mkv -map 0:v:0 -map 0:a:0 -c:v copy -c:a ac3 -b:a 640k out.mkv
```
