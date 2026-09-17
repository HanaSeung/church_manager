import re, io, sys
src = io.open(r'D:\MyApp\church_manager\bible.html', encoding='utf-8').read()
blocks = re.findall(r'<script>(.*?)</script>', src, re.S)
if not blocks:
    print('NO SCRIPT'); sys.exit(1)
js = '\n;\n'.join(blocks)
io.open(r'D:\MyApp\church_manager\tools\_chk_bible.mjs', 'w', encoding='utf-8').write(js)
print('EXTRACTED', len(blocks), 'blocks', len(js), 'chars')
