"""Subset Laura Cursive (壱城ラウラフォント) to the glyphs used by --font-display.

Brand-font contexts in this site (see src/styles/main.css --font-brand / --font-display):
  * .brand-text  -> navbarTitle.text  ("Yujing")
  * .home-hero h1 -> siteConfig.title ("YuJing的记忆终端")
Everything else renders in --font-body / --font-cjk.

So we keep: printable ASCII + kana (font's native script, cheap) + the CJK glyphs that
actually appear in those two strings + common CJK punctuation. Missing glyphs fall back
to the rest of the --font-display stack, exactly as the CSS comment promises.
"""

import sys
from fontTools import subset
from fontTools.ttLib import TTFont

# 用法: python scripts/build-brand-font.py [源字体.otf] [输出.woff2]
# 源字体不入库（17MB 且授权禁止再分发），需要时从 喵闪字库 / 壱城ラウラ 处重新下载。
DEFAULT_SRC = r"C:\Users\28036\Downloads\Laura Cursive-1.zip"  # 见下方解压提示
SRC = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\28036\AppData\Local\Temp\laurafont\Laura Cursive\Laura Cursive.otf"
OUT = sys.argv[2] if len(sys.argv) > 2 else r"D:\codex\Blog\final\public\fonts\laura-title-2.woff2"

BRAND_TEXT = (
    "Yujing"          # navbarTitle.text
    "YuJing的记忆终端"  # siteConfig.title
    "欢迎访问开始阅读"    # hero note / cta (kept for headroom)
    "，。、？！：；「」（）《》—…·"  # CJK punctuation
)

KANA = [chr(c) for c in range(0x3040, 0x3100)]  # hiragana + katakana
ASCII = [chr(c) for c in range(0x20, 0x7F)]      # latin, digits, punctuation

font = TTFont(SRC, fontNumber=0)
cmap = font.getBestCmap()

candidates = list(dict.fromkeys("".join(ASCII) + BRAND_TEXT + "".join(KANA)))
chars = [c for c in candidates if ord(c) in cmap]
missing = [c for c in dict.fromkeys(BRAND_TEXT) if ord(c) not in cmap]
print(f"keeping {len(chars)} chars; missing from source font: {[hex(ord(c)) for c in missing]}")

opts = subset.Options()
opts.flavor = "woff2"
opts.layout_features = ["*"]
opts.name_IDs = ["*"]
opts.name_legacy = True
opts.notdef_outline = True
opts.recalc_bounds = True
opts.drop_tables += ["DSIG"]

sub = subset.Subsetter(options=opts)
sub.populate(text="".join(chars))
sub.subset(font)
font.flavor = "woff2"
font.save(OUT)

check = TTFont(OUT)
print("out glyphs:", check["maxp"].numGlyphs)
import os
print("out bytes:", os.path.getsize(OUT))
