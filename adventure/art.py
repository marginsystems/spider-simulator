# /// script
# dependencies = ["Pillow>=10"]
# ///
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from fetch_scan import fetch
from PIL import Image
import time,sys
out=Path('adventure/static/path')
def acquire(spec):
    asset,n=spec.split(':')
    dest=out/asset
    for i in range(3):
        try:
            if not dest.exists(): fetch(asset,dest,n+'k',False,False)
            for src in dest.glob("*.jpg"):
                Image.open(src).save(src.with_suffix('.webp'),quality=95,method=4)
                src.unlink()
            print(asset, sum(f.stat().st_size for f in dest.iterdir()),flush=True)
            return True
        except Exception as e:
            print(asset, str(e),flush=True)
            time.sleep(i+1)
    return False
out.mkdir(exist_ok=True,parents=True)
with ThreadPoolExecutor(5) as pool:
    sys.exit(not all(list(pool.map(acquire,sys.argv[1:]))))
