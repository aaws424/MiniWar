# Builds dist/miniwar-crazygames.zip: only the files the browser needs
# (no server, tools or git). Upload that zip in the CrazyGames Developer Portal.
# Run:  python tools/package_crazygames.py
import os, zipfile
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
INCLUDE = ['index.html', 'boot.js', 'style.css', 'manifest.webmanifest', 'src', 'maps', 'icons']
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
out = os.path.join(root, 'dist', 'miniwar-crazygames.zip')
n = size = 0
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for item in INCLUDE:
        p = os.path.join(root, item)
        files = [p] if os.path.isfile(p) else [os.path.join(d, f) for d, _, fs in os.walk(p) for f in fs]
        for f in files:
            z.write(f, os.path.relpath(f, root).replace(os.sep, '/')); n += 1; size += os.path.getsize(f)
print(f'{out}\n{n} files, {size / 1e6:.2f} MB uncompressed, {os.path.getsize(out) / 1e6:.2f} MB zipped')
