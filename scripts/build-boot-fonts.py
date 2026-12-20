#!/usr/bin/env python3
"""Build assets/libreboot/boot-fonts.json for the Libreboot boot screen.

The boot screen draws text exactly as the 2016 machines did, glyph for glyph:

* GRUB text uses Libreboot's own bitmap font, resources/grub/font/dejavusansmono.pf2
  from Libreboot r20160907 (DejaVu Sans Mono, converted by grub-mkfont).
* The Linux console uses the kernel's built-in VGA 8x16 font,
  lib/fonts/font_8x16.c from Linux v4.7.

Only the glyphs the screen uses are kept. Usage:

    python3 scripts/build-boot-fonts.py dejavusansmono.pf2 font_8x16.c assets/libreboot/boot-fonts.json

where the inputs come from:
    git show r20160907:resources/grub/font/dejavusansmono.pf2   (libreboot.git, 2016)
    https://raw.githubusercontent.com/torvalds/linux/v4.7/lib/fonts/font_8x16.c
"""
import base64
import json
import re
import struct
import sys

# ASCII plus the box-drawing and arrow characters GRUB's menu uses
# (GRUB_UNICODE_CORNER_UL ... GRUB_UNICODE_UPDOWNARROW in include/grub/unicode.h).
GRUB_EXTRA = [0x2500, 0x2502, 0x250C, 0x2510, 0x2514, 0x2518, 0x2191, 0x2192, 0x2193, 0x2195]
ASCII = list(range(0x20, 0x7F))


def read_pf2(path):
    data = open(path, 'rb').read()
    pos, sections, index = 0, {}, {}
    while pos < len(data):
        name = data[pos:pos + 4].decode('ascii')
        length = struct.unpack('>I', data[pos + 4:pos + 8])[0]
        pos += 8
        if name == 'DATA':
            break
        body = data[pos:pos + length]
        pos += length
        if name == 'CHIX':
            for i in range(0, len(body), 9):
                code, _flags, offset = struct.unpack('>IBI', body[i:i + 9])
                index[code] = offset
        else:
            sections[name] = body
    if sections.get('FILE') != b'PFF2':
        raise SystemExit(f'{path} is not a GRUB PFF2 font')
    metric = {k: struct.unpack('>H', sections[k])[0] for k in ('PTSZ', 'MAXW', 'MAXH', 'ASCE', 'DESC')}

    def glyph(code):
        off = index[code]
        w, h, xo, yo, dw = struct.unpack('>HHhhh', data[off:off + 10])
        bits = data[off + 10:off + 10 + (w * h + 7) // 8]
        return [w, h, xo, yo, dw, base64.b64encode(bits).decode('ascii')]

    missing = [hex(c) for c in ASCII + GRUB_EXTRA if c not in index]
    if missing:
        raise SystemExit(f'pf2 font lacks {missing}')
    return {
        'name': sections['NAME'].rstrip(b'\0').decode('utf-8'),
        'pointSize': metric['PTSZ'], 'maxWidth': metric['MAXW'], 'maxHeight': metric['MAXH'],
        'ascent': metric['ASCE'], 'descent': metric['DESC'],
        'glyphs': {str(c): glyph(c) for c in ASCII + GRUB_EXTRA},
    }


def read_linux_font(path):
    source = open(path, encoding='latin-1').read()
    body = source[source.index('fontdata_8x16[FONTDATAMAX] = {'):]
    body = re.sub(r'/\*.*?\*/', '', body, flags=re.S)  # glyph headers such as /* 65 0x41 'A' */
    values = [int(v, 16) for v in re.findall(r'0x([0-9a-fA-F]{2})', body)][:4096]
    if len(values) != 4096:
        raise SystemExit('font_8x16.c did not contain 256 glyphs of 16 bytes')
    a = values[0x41 * 16:0x42 * 16]
    if a[2:8] != [0x10, 0x38, 0x6c, 0xc6, 0xc6, 0xfe]:  # the top of the VGA 'A'
        raise SystemExit(f'unexpected glyph data for A: {a}')
    rows = bytes(values[0x20 * 16:0x7F * 16])  # ASCII 32..126, 16 rows each, MSB = left pixel
    return {'width': 8, 'height': 16, 'first': 0x20, 'last': 0x7E,
            'bits': base64.b64encode(rows).decode('ascii')}


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    fonts = {
        'grub': read_pf2(sys.argv[1]),
        'vga': read_linux_font(sys.argv[2]),
        'sources': {
            'grub': 'Libreboot r20160907 resources/grub/font/dejavusansmono.pf2 (DejaVu Sans Mono; Bitstream Vera license, DejaVu changes public domain)',
            'vga': 'Linux v4.7 lib/fonts/font_8x16.c (GPL-2.0)',
        },
    }
    with open(sys.argv[3], 'w', encoding='utf-8') as out:
        json.dump(fonts, out, separators=(',', ':'))
        out.write('\n')
    g = fonts['grub']
    print(f"grub: {g['name']} size {g['pointSize']} max {g['maxWidth']}x{g['maxHeight']} ascent {g['ascent']} descent {g['descent']}, {len(g['glyphs'])} glyphs")


if __name__ == '__main__':
    main()
