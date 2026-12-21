#!/usr/bin/env python3
"""Turn Ergo's shipped default.yaml into the jordanhardee.com chat server config.

Usage: configure.py default.yaml ergo.yaml [extra-origin ...]

Ergo's defaults are good and well commented, so this edits only what differs,
and fails loudly if any expected block is missing (a new Ergo release changed
the file), instead of writing a config that quietly does something else.
"""
import re
import sys

LIB = '/usr/local/lib/jordanhardee-irc'
STATE = '/var/lib/jordanhardee-irc'


def replace_block(text, header, indent, body):
    """Replace a YAML key and every following line that is blank or indented deeper."""
    lines = text.split('\n')
    prefix = ' ' * indent + header
    starts = [i for i, line in enumerate(lines) if line == prefix or line.startswith(prefix + ' ')]
    if len(starts) != 1:
        sys.exit(f'configure.py: expected exactly one "{header}" at indent {indent}, found {len(starts)}')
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


def replace_line(text, old, new):
    if text.count(old) != 1:
        sys.exit(f'configure.py: expected exactly one "{old.strip()}"')
    return text.replace(old, new)


def main():
    source, target, *extra = sys.argv[1:]
    text = open(source, encoding='utf-8').read()
    origins = ['https://jordanhardee.com', 'https://www.jordanhardee.com'] + extra

    text = replace_line(text, '    name: ErgoTest\n', '    name: JordanHardee\n')
    text = replace_line(text, '    name: ergo.test\n', '    name: irc.jordanhardee.com\n')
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
    text = replace_line(text, '    motd: ergo.motd\n', f'    motd: {LIB}/ergo.motd\n')
    text = replace_line(text, '    path: languages\n', f'    path: {LIB}/languages\n')
    text = replace_line(text, '    path: ircd.db\n', f'    path: {STATE}/ircd.db\n')
    text = replace_line(text, 'lock-file: "ircd.lock"\n', f'lock-file: "{STATE}/ircd.lock"\n')
    with open(target, 'w', encoding='utf-8') as handle:
        handle.write(text)


if __name__ == '__main__':
    main()
