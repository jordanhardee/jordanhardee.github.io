#!/usr/bin/env python3
"""Fetch the creator-provided boot videos for the site's optional boot sequence."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

PLAYLIST = 'https://www.youtube.com/playlist?list=PLUWtDgXOcS87QDX7fY9yjP8RbFotTJdUF'
DEST = Path(__file__).resolve().parents[1] / 'assets' / 'hackers-boot'


def choose(entries, label, pattern):
    matches = [e for e in entries if e and re.search(pattern, e.get('title') or '', re.I)]
    if len(matches) != 1:
        print(f'Could not uniquely identify {label} in the playlist.', file=sys.stderr)
        for e in entries:
            if e:
                print(f"  {e.get('title', '(untitled)')}: https://www.youtube.com/watch?v={e.get('id', '')}", file=sys.stderr)
        sys.exit('Pass the exact individual video URL with --cereal-url or --crash-url.')
    item = matches[0]
    print(f"Selected {label}: {item['title']}", flush=True)
    return 'https://www.youtube.com/watch?v=' + item['id']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cereal-url', help='Exact Cereal Killer/Joey recreation URL (overrides playlist lookup)')
    parser.add_argument('--crash-url', help='Exact Crash Override recreation URL (overrides playlist lookup)')
    args = parser.parse_args()
    if not shutil.which('yt-dlp') or not shutil.which('ffmpeg'):
        sys.exit('Install yt-dlp and ffmpeg first (on macOS: brew install yt-dlp ffmpeg).')
    if not args.cereal_url or not args.crash_url:
        result = subprocess.check_output(['yt-dlp', '--flat-playlist', '--dump-single-json', '--no-warnings', PLAYLIST], text=True)
        entries = json.loads(result).get('entries', [])
        args.cereal_url = args.cereal_url or choose(entries, 'Cereal Killer/Joey', r'\b(?:cereal\s*killer|serial\s*killer|joey)\b')
        args.crash_url = args.crash_url or choose(entries, 'Crash Override', r'\bcrash\s*override\b')
    DEST.mkdir(parents=True, exist_ok=True)
    for name, url in [('cereal-killer', args.cereal_url), ('crash-override', args.crash_url)]:
        subprocess.run([
            'yt-dlp', '--no-playlist', '--no-overwrites',
            '-f', 'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b',
            '--merge-output-format', 'mp4', '--remux-video', 'mp4',
            '-o', str(DEST / (name + '.%(ext)s')), url,
        ], check=True)
        path = DEST / (name + '.mp4')
        if not path.is_file() or not path.stat().st_size:
            sys.exit(f'Expected video not created: {path}')
        subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name', '-of', 'default=nw=1', str(path)], check=True)
        print(f'Ready: {path}', flush=True)


if __name__ == '__main__':
    main()
