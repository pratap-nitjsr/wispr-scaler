from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
GREEN = "#1C604C"
LIME = "#DFEEBA"


def voice_mark():
    image = Image.new("RGBA", (1024, 1024))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((240, 270, 784, 680), radius=110, fill="white")
    draw.polygon([(350, 630), (350, 785), (520, 655)], fill="white")
    for x, height in zip((340, 412, 484, 556, 628), (100, 175, 245, 175, 100)):
        draw.rounded_rectangle(
            (x, 475 - height // 2, x + 44, 475 + height // 2), radius=22, fill=GREEN
        )
    draw.ellipse((660, 180, 825, 345), fill=LIME)
    draw.line((704, 302, 786, 222), fill=GREEN, width=10)
    return image


def main():
    assets = ROOT / "mobile" / "assets"
    public = ROOT / "web" / "public"
    assets.mkdir(exist_ok=True)
    public.mkdir(exist_ok=True)
    mark = voice_mark()
    icon = Image.new("RGBA", mark.size, GREEN)
    icon.alpha_composite(mark)
    icon.convert("RGB").save(assets / "icon.png")
    foreground = Image.new("RGBA", mark.size)
    foreground.alpha_composite(
        mark.resize((768, 768), Image.Resampling.LANCZOS), (128, 128)
    )
    foreground.save(assets / "adaptive-icon.png")
    notification = Image.new("RGBA", (256, 256))
    draw = ImageDraw.Draw(notification)
    for x, height in zip((48, 88, 128, 168), (70, 140, 140, 70)):
        draw.rounded_rectangle(
            (x, 128 - height // 2, x + 22, 128 + height // 2), radius=11, fill="white"
        )
    notification.save(assets / "notification-icon.png")
    icon.resize((64, 64), Image.Resampling.LANCZOS).save(public / "icon.png")


if __name__ == "__main__":
    main()
