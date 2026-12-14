"""Search subtitle sites with subliminal and download the subtitle a user picks.

TV Cast's service runs on Apple's Python 3.9, which can't import subliminal (it needs 3.10+), so
the service runs this module in a separate process with the interpreter of TV Cast's own package
environment:

    <venv>/bin/python -I -m tvcast.subfinder search|download|check

It reads one JSON request on stdin and writes one JSON reply on stdout. Failures exit non-zero
with the reason on stderr. Nothing else in the package imports this module.
"""
import inspect
import json
import logging
import os
import pickle
import sys

# opensubtitlescom lists subtitles without an account but refuses to download them without one,
# and TV Cast keeps no credentials.
EXCLUDED_PROVIDERS = {"opensubtitlescom"}
PROVIDER_TIMEOUT = 15  # seconds per request to one site; the service stops waiting at 60 s
FORMATS = {"srt", "ass", "ssa", "vtt"}  # subtitles.SUBTITLE_TYPES without the dots


class Problems(logging.Handler):
    """Keeps the providers' error messages, which subliminal logs rather than raises."""

    def __init__(self):
        super().__init__(logging.ERROR)
        self.messages = []

    def emit(self, record):
        message = record.getMessage()
        if record.exc_info and record.exc_info[1] is not None:
            message += ": %s" % record.exc_info[1]
        self.messages.append(message)


def provider_configs(names):
    from subliminal.extensions import provider_manager

    # Not every provider takes a timeout (tvsubtitles has none).
    return {name: {"timeout": PROVIDER_TIMEOUT} for name in names
            if "timeout" in inspect.signature(provider_manager[name].plugin.__init__).parameters}


def video_for(path, hints):
    """The subliminal video for path, with what the file name doesn't say taken from TV Cast's
    metadata. Only the hash refiner runs: the metadata refiner lists the subtitle tracks inside
    the video, and subliminal then skips those languages, though the TV may not draw them (PGS);
    the online refiners only add time to what TV Cast's metadata already knows."""
    from subliminal import Episode, Movie, refine, scan_video

    video = scan_video(path)
    if hints.get("series") and hints.get("episode") is not None and not isinstance(video, Episode):
        video = Episode(video.name, hints["series"], hints.get("season") or 1, hints["episode"])
    if isinstance(video, Episode):
        video.series = video.series or hints.get("series")
        if video.season is None and hints.get("season") is not None:
            video.season = hints["season"]
        if not video.episodes and hints.get("episode") is not None:
            video.episodes = [hints["episode"]]
    elif isinstance(video, Movie):
        video.title = video.title or hints.get("title")
        video.year = video.year or hints.get("year")
    if hints.get("imdb_id") and not video.external_ids.get("imdb_id"):
        video.external_ids["imdb_id"] = hints["imdb_id"]
    refine(video, refiners=["hash"])
    return video


def search(request, problems):
    from babelfish import Language
    from subliminal import AsyncProviderPool, compute_score, get_scores
    from subliminal.extensions import get_default_providers

    video = video_for(request["path"], request.get("hints") or {})
    languages = {Language.fromietf(code) for code in request["languages"]}
    providers = [p for p in get_default_providers() if p not in EXCLUDED_PROVIDERS]
    with AsyncProviderPool(providers=providers, provider_configs=provider_configs(providers)) as pool:
        found = pool.list_subtitles(video, languages)
        failed = sorted(pool.failed_providers)
    best = get_scores(video)["hash"]
    ranked = sorted(((compute_score(s, video), s) for s in found), key=lambda pair: -pair[0])
    # Download loads the chosen subtitle from this file, so it needn't ask every site again
    # (anonymous use is rate limited). Pickle is safe here only because this module alone writes
    # the file, owner-only, in TV Cast's private state folder, and the service names it by an id
    # it generated; never load results from anywhere else.
    kept = []
    for score, sub in ranked:
        try:
            kept.append((score, pickle.dumps(sub)))
        except Exception as e:  # a provider whose results can't be saved can't be downloaded
            problems.messages.append("%s result not kept: %s" % (sub.provider_name, e))
    fd = os.open(request["results_file"], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "wb") as f:
        pickle.dump([blob for _, blob in kept], f)
    results = []
    for index, (score, blob) in enumerate(kept):
        sub = pickle.loads(blob)
        results.append({
            "index": index,
            "provider": sub.provider_name,
            "language": str(sub.language),
            "release": sub.info or "",
            "hearing_impaired": bool(sub.hearing_impaired),
            "forced": bool(sub.foreign_only),
            "score": round(100 * score / best),
            "hash_match": "hash" in sub.get_matches(video),
        })
    return {"results": results, "failed": failed}


def download(request, problems):
    from subliminal import ProviderPool

    with open(request["results_file"], "rb") as f:
        blobs = pickle.load(f)
    index = request["index"]
    if not 0 <= index < len(blobs):
        raise ValueError("no search result %d; search again" % index)
    sub = pickle.loads(blobs[index])
    with ProviderPool(providers=[sub.provider_name], provider_configs=provider_configs([sub.provider_name])) as pool:
        if not pool.download_subtitle(sub):
            raise ValueError("%s didn't send the subtitles%s" % (
                sub.provider_name, ": " + problems.messages[-1] if problems.messages else ""))
    if sub.subtitle_format not in FORMATS and not sub.convert(output_format="srt"):
        raise ValueError("can't convert %s subtitles to SubRip" % sub.subtitle_format)
    return {"text": sub.text.lstrip("﻿"), "ext": "." + (sub.subtitle_format if sub.subtitle_format in FORMATS else "srt")}


def main():
    command = sys.argv[1] if len(sys.argv) == 2 else None
    if command == "check":
        import subliminal

        print(json.dumps({"subliminal": subliminal.__version__}))
        return
    if command not in ("search", "download"):
        sys.exit("usage: python -m tvcast.subfinder search|download|check < request.json")
    problems = Problems()
    logging.getLogger().addHandler(problems)
    from subliminal import region

    region.configure("dogpile.cache.memory")
    try:
        reply = (search if command == "search" else download)(json.load(sys.stdin), problems)
    except (OSError, ValueError, KeyError) as e:
        sys.exit(str(e))
    print(json.dumps(reply))


if __name__ == "__main__":
    main()
