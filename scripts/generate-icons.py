import subprocess
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    subprocess.run(
        [sys.executable, "-m", "pip", "install", "--break-system-packages", "-q", "Pillow"],
        check=False,
    )
    from PIL import Image

icon_src = Path("src/app/icon.png")
if icon_src.exists():
    img = Image.open(icon_src).convert("RGBA")
    sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    res_dir = Path("android/app/src/main/res")
    for folder, sz in sizes.items():
        d = res_dir / folder
        d.mkdir(parents=True, exist_ok=True)
        resized = img.resize((sz, sz), Image.Resampling.LANCZOS)
        resized.save(d / "ic_launcher.png")
        resized.save(d / "ic_launcher_round.png")
        resized.save(d / "ic_launcher_foreground.png")
    bg = Image.new("RGBA", (1080, 1920), (11, 14, 20, 255))
    logo = img.resize((420, 420), Image.Resampling.LANCZOS)
    bg.paste(logo, ((1080 - 420) // 2, (1920 - 420) // 2), logo)
    (res_dir / "drawable").mkdir(parents=True, exist_ok=True)
    bg.convert("RGB").save(res_dir / "drawable/splash.png")
    print("Generated Android launcher icons & splash screen.")
