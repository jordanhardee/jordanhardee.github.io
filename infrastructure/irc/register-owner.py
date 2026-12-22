#!/usr/bin/env python3
"""Claim the owner's screen name and the public room on the chat server.

Run on the VPS (it connects to the server on this machine, like the website
does through Caddy). It asks for a password without showing it, then:
  1. registers the account JordanHardee with NickServ (or logs in to it if it
     already exists),
  2. joins #lobby and registers it with ChanServ, with JordanHardee as founder,
  3. sets the room's topic.

Ergo accounts and channel registrations don't expire, and the server's
default strict nickname protection renames anyone who uses JordanHardee
without the password. Uses only Python's standard library.
"""
import base64
import getpass
import os
import socket
import struct
import sys
import time

HOST, PORT = '127.0.0.1', 8097
ORIGIN = 'https://jordanhardee.com'
NICK = 'JordanHardee'
ROOM = '#lobby'
TOPIC = 'Welcome to the jordanhardee.com chat! Be nice. /join #room makes your own room.'


class WebSocket:
    """Just enough of RFC 6455 for one text-mode IRC session."""

    def __init__(self):
        self.sock = socket.create_connection((HOST, PORT), timeout=10)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((
            f'GET / HTTP/1.1\r\nHost: irc.jordanhardee.com\r\nUpgrade: websocket\r\n'
            f'Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n'
            f'Sec-WebSocket-Protocol: text.ircv3.net\r\nOrigin: {ORIGIN}\r\n\r\n').encode())
        head = b''
        while b'\r\n\r\n' not in head:
            chunk = self.sock.recv(4096)
            if not chunk:
                sys.exit('The chat server closed the connection during the handshake.')
            head += chunk
        status, _, self.buffer = head.partition(b'\r\n\r\n')
        if b' 101 ' not in status.split(b'\r\n')[0]:
            sys.exit('The chat server refused the connection:\n' + status.decode(errors='replace'))

    def send(self, line):
        data = line.encode()
        mask = os.urandom(4)
        if len(data) < 126:
            header = struct.pack('!BB', 0x81, 0x80 | len(data))
        else:
            header = struct.pack('!BBH', 0x81, 0x80 | 126, len(data))
        self.sock.sendall(header + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def _read(self, n):
        while len(self.buffer) < n:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise ConnectionError('closed')
            self.buffer += chunk
        out, self.buffer = self.buffer[:n], self.buffer[n:]
        return out

    def recv(self):
        first, second = self._read(2)
        length = second & 0x7F
        if length == 126:
            length = struct.unpack('!H', self._read(2))[0]
        elif length == 127:
            length = struct.unpack('!Q', self._read(8))[0]
        mask = self._read(4) if second & 0x80 else None
        payload = self._read(length)
        if mask:
            payload = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        opcode = first & 0x0F
        if opcode == 8:
            raise ConnectionError('closed')
        if opcode == 9:  # ping
            self.sock.sendall(struct.pack('!BB', 0x8A, 0x80) + os.urandom(4))
            return ''
        return payload.decode(errors='replace')


def parse(line):
    rest = line.split(' ', 1)[1] if line.startswith('@') else line
    prefix = ''
    if rest.startswith(':'):
        prefix, _, rest = rest[1:].partition(' ')
    trailing = None
    if ' :' in rest:
        rest, _, trailing = rest.partition(' :')
    params = rest.split()
    command = params.pop(0).upper() if params else ''
    if trailing is not None:
        params.append(trailing)
    return prefix.split('!')[0], command, params


def main():
    print(f'This registers the screen name {NICK} and makes it the owner of {ROOM}.')
    password = getpass.getpass(f'Choose a password for {NICK} (not shown): ')
    if len(password) < 8:
        sys.exit('Use at least 8 characters. Nothing was changed.')
    if ' ' in password:
        sys.exit("Passwords can't contain spaces here. Nothing was changed.")
    if getpass.getpass('Type it again: ') != password:
        sys.exit("The two passwords didn't match. Nothing was changed.")

    ws = WebSocket()
    ws.send(f'NICK {NICK}')
    ws.send(f'USER owner 0 * :{NICK}')
    state = {'step': 'connect'}

    def say(text):
        print('   ' + text)

    def wait(until, seconds=15):
        """Read lines until `until(from, command, params)` returns True."""
        end = time.time() + seconds
        ws.sock.settimeout(1)
        while time.time() < end:
            try:
                text = ws.recv()
            except socket.timeout:
                continue
            for line in text.split('\r\n'):
                if not line:
                    continue
                who, command, params = parse(line)
                if command == 'PING':
                    ws.send(f'PONG :{params[0] if params else ""}')
                    continue
                if command == 'NOTICE' and who in ('NickServ', 'ChanServ'):
                    say(f'{who}: {params[-1]}')
                if command in ('433', '432', '435', '437'):
                    sys.exit(f'{NICK} is in use right now (someone is signed on with it). Sign them off and run this again.')
                if until(who, command, params):
                    return True
        return False

    if not wait(lambda w, c, p: c == '001'):
        sys.exit('The chat server never finished signing on. Nothing was changed.')
    print(f'1/3 Registering the account {NICK}...')
    ws.send(f'PRIVMSG NickServ :REGISTER {password}')
    replies, logged = [], []

    def nickserv(w, c, p):
        if c == '900':
            logged.append(True)  # RPL_LOGGEDIN
        if w == 'NickServ' and c == 'NOTICE':
            replies.append(p[-1].lower())
        return bool(logged) or bool(replies)
    wait(nickserv)
    wait(lambda w, c, p: nickserv(w, c, p) and False, 2)  # collect the rest of the reply
    text = ' '.join(replies)
    if logged or 'created' in text:
        say(f'Account {NICK} created and logged in.')
    elif 'already' in text or 'exists' in text:
        say('The account already exists; logging in to it instead.')
        logged.clear(); replies.clear()
        ws.send(f'PRIVMSG NickServ :IDENTIFY {NICK} {password}')
        wait(lambda w, c, p: nickserv(w, c, p) or c == '904')
        wait(lambda w, c, p: nickserv(w, c, p) and False, 2)
        if not logged:
            sys.exit('That password is not the one the account was registered with. Nothing else was changed.')
    else:
        sys.exit('NickServ did not confirm the registration (see above). Nothing else was changed.')

    print(f'2/3 Joining {ROOM} and registering it to {NICK}...')
    ws.send(f'JOIN {ROOM}')
    wait(lambda w, c, p: c == 'JOIN' and w.lower() == NICK.lower())
    ws.send(f'PRIVMSG ChanServ :REGISTER {ROOM}')
    done = wait(lambda w, c, p: w == 'ChanServ' and c == 'NOTICE'
                and any(k in p[-1].lower() for k in ('registered', 'already', 'must', 'not', 'denied')))
    if not done:
        print('   ChanServ did not answer; check the room with: /msg ChanServ INFO #lobby')

    print('3/3 Setting the topic...')
    ws.send(f'TOPIC {ROOM} :{TOPIC}')
    wait(lambda w, c, p: c in ('TOPIC', '482'), 5)
    ws.send('QUIT :Owner set up')
    print(f'Done. {NICK} is registered and owns {ROOM}.')
    print(f'On the website: click Chat Now, then type  /msg NickServ IDENTIFY {NICK} yourpassword')
    print(f'and the server switches you to {NICK}.')


if __name__ == '__main__':
    try:
        main()
    except (ConnectionError, OSError) as error:
        sys.exit(f'Lost the connection to the chat server ({error}).')
