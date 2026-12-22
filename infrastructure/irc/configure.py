#!/usr/bin/env python3
"""Turn Ergo's default config into the jordanhardee.com chat server config.

Usage: configure.py default.yaml ergo.yaml --motd PATH --state DIR
                    [--languages DIR] [--origin URL ...]

The source is the default.yaml that Debian's ergochat package ships (Ergo's
own, well-commented defaults). This edits only what differs, and fails loudly
if any expected setting is missing (a new release changed the file) instead
of writing a config that quietly does something else.
"""
import argparse
import re
import sys


def fail(message):
    sys.exit(f'configure.py: {message}')


def replace_block(text, header, indent, body):
    """Replace a YAML key and every following line that is blank or indented deeper."""
    lines = text.split('\n')
    prefix = ' ' * indent + header
    starts = [i for i, line in enumerate(lines) if line == prefix or line.startswith(prefix + ' ')]
    if len(starts) != 1:
        fail(f'expected exactly one "{header}" at indent {indent}, found {len(starts)}')
    start = starts[0]
    end = start + 1
    while end < len(lines):
        line = lines[end]
        if line.strip() and (len(line) - len(line.lstrip(' '))) <= indent:
            break
        end += 1
    # Keep trailing blank or comment lines that belong to the next key.
    while end - 1 > start and (not lines[end - 1].strip() or lines[end - 1].lstrip().startswith('#')):
        end -= 1
    return '\n'.join(lines[:start] + body.rstrip('\n').split('\n') + lines[end:])


def set_in_section(text, section, key, value):
    """Set `    key: value` inside the top-level `section:`, whatever it was before."""
    match = re.search(rf'^{re.escape(section)}:[^\n]*\n((?:[ \t#][^\n]*\n|\n)*)', text, re.M)
    if not match:
        fail(f'no top-level "{section}:" section')
    body = match.group(1)
    pattern = re.compile(rf'^    {re.escape(key)}:[^\n]*$', re.M)
    if len(pattern.findall(body)) != 1:
        fail(f'expected exactly one "{key}:" directly under "{section}:"')
    body = pattern.sub(lambda _: f'    {key}: {value}', body, count=1)
    return text[:match.start(1)] + body + text[match.end(1):]


def set_path(text, path, value):
    """Set a nested key, e.g. ['accounts', 'registration', 'enabled'], following indentation."""
    lines = text.split('\n')
    start, end, indent = 0, len(lines), -1
    for depth, name in enumerate(path):
        want = ' ' * (4 * depth) + name + ':'
        found = [i for i in range(start, end)
                 if lines[i].startswith(want) and (len(lines[i]) == len(want) or lines[i][len(want)] == ' ')]
        if len(found) != 1:
            fail(f'expected exactly one "{".".join(path[:depth + 1])}", found {len(found)}')
        start, indent = found[0], 4 * depth
        end = start + 1
        while end < len(lines) and (not lines[end].strip() or lines[end].lstrip().startswith('#')
                                    or len(lines[end]) - len(lines[end].lstrip(' ')) > indent):
            end += 1
        if depth < len(path) - 1:
            start += 1
    lines[start] = ' ' * indent + path[-1] + ': ' + value
    return '\n'.join(lines)


def set_top(text, key, value):
    pattern = re.compile(rf'^{re.escape(key)}:[^\n]*$', re.M)
    if len(pattern.findall(text)) != 1:
        fail(f'expected exactly one top-level "{key}:"')
    return pattern.sub(lambda _: f'{key}: {value}', text, count=1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('target')
    parser.add_argument('--motd', required=True)
    parser.add_argument('--state', required=True)
    parser.add_argument('--languages')
    parser.add_argument('--origin', action='append', default=[])
    parser.add_argument('--allow-room-creation', action='store_true',
                        help='let anyone create rooms (only until #lobby is registered)')
    parser.add_argument('--allow-registration', action='store_true',
                        help="keep account sign-ups open (only until the owner's account exists)")
    args = parser.parse_args()
    text = open(args.source, encoding='utf-8').read()
    origins = ['https://jordanhardee.com', 'https://www.jordanhardee.com'] + args.origin

    text = set_in_section(text, 'network', 'name', 'JordanHardee')
    text = set_in_section(text, 'server', 'name', 'irc.jordanhardee.com')
    # One listener: WebSocket on localhost only. Caddy serves it to the web as
    # wss://irc.jordanhardee.com/ with HTTPS; no raw IRC port is opened.
    text = replace_block(text, 'listeners:', 4,
                         '    listeners:\n        "127.0.0.1:8097":\n            websocket: true')
    # Only pages on jordanhardee.com may open a chat connection.
    text = replace_block(text, 'allowed-origins:', 8,
                         '        allowed-origins:\n' + '\n'.join(f'            - "{o}"' for o in origins))
    # No WEBIRC gateways and no IRC operators until the owner adds one.
    text = replace_block(text, 'webirc:', 4, '    webirc: []')
    text = replace_block(text, 'opers:', 0, 'opers: {}')
    text = set_in_section(text, 'server', 'motd', args.motd)
    text = set_in_section(text, 'datastore', 'path', f'{args.state}/ircd.db')
    text = set_top(text, 'lock-file', f'"{args.state}/ircd.lock"')
    if args.languages:
        text = set_in_section(text, 'languages', 'path', args.languages)
    else:
        text = set_in_section(text, 'languages', 'enabled', 'false')
    # Keep only the last 25 messages per room (and per private conversation);
    # older ones are dropped, and the site shows those 25 when you join.
    text = set_in_section(text, 'history', 'channel-length', '25')
    text = set_in_section(text, 'history', 'client-length', '25')
    # Abuse limits, per visitor address (Caddy passes the real one; a visitor
    # can't fake it): at most 4 connections at once and 10 new ones per 10
    # minutes, and at most 10 rooms each. Ergo's flood control (fakelag) stays on.
    text = set_path(text, ['server', 'ip-limits', 'max-concurrent-connections'], '4')
    text = set_path(text, ['server', 'ip-limits', 'max-connections-per-window'], '10')
    text = set_path(text, ['channels', 'max-channels-per-client'], '10')
    # Visitors can't create rooms: only registered rooms (#lobby) exist.
    if not args.allow_room_creation:
        text = set_path(text, ['channels', 'operator-only-creation'], 'true')
    # Nobody else can create accounts (so bots can't fill the database); the
    # owner's account already exists. Visitors chat without one.
    if not args.allow_registration:
        text = set_path(text, ['accounts', 'registration', 'enabled'], 'false')
    # Push notifications make the server call out to other sites; keep them off.
    if re.search(r'^webpush:', text, re.M):
        text = set_in_section(text, 'webpush', 'enabled', 'false')
    with open(args.target, 'w', encoding='utf-8') as handle:
        handle.write(text)


if __name__ == '__main__':
    main()
