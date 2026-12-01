"""Render the driver-specific vector icon, preserving the original GoPark wordmark."""
import base64
import json
from pathlib import Path

import cairosvg

root = Path(__file__).resolve().parents[1]
app = root / "apps/driver-app"
icons = app / "ios/Runner/Assets.xcassets/AppIcon.appiconset"
manifest = json.loads((icons / "Contents.json").read_text())
source = (app / "assets/app-icon.svg").read_text().replace(
    'xlink:href="gopark-logo.png"',
    'xlink:href="data:image/png;base64,'
    + base64.b64encode((app / "assets/gopark-logo.png").read_bytes()).decode()
    + '"',
)
for entry in manifest["images"]:
    size = round(float(entry["size"].split("x")[0]) * float(entry["scale"][:-1]))
    cairosvg.svg2png(
        bytestring=source.encode(),
        write_to=str(icons / entry["filename"]),
        output_width=size,
        output_height=size,
    )
