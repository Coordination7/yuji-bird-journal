"""Build a JPEG with realistic camera + GPS EXIF as an upload test fixture."""
from pathlib import Path
from PIL import Image, ImageOps
from PIL.ExifTags import GPS
from PIL.TiffImagePlugin import IFDRational as R

root = Path(__file__).resolve().parent.parent
out = root / "tests" / "fixtures"
out.mkdir(parents=True, exist_ok=True)

source = root / "public" / "images" / "photos" / "common-kingfisher-branch-1280.webp"
im = ImageOps.exif_transpose(Image.open(source)).convert("RGB")
exif = Image.Exif()
exif[0x010F] = "NIKON CORPORATION"
exif[0x0110] = "NIKON Z 8"
exif[0x0131] = "Adobe Lightroom Classic 14.1"
exif[0x8769] = {
    0x829A: R(1, 1250),         # ExposureTime
    0x829D: R(56, 10),          # FNumber 5.6
    0x8822: 3,                  # ExposureProgram: aperture priority
    0x8827: 640,                # ISO
    0x9003: "2026:11:02 07:35:00",  # DateTimeOriginal
    0x9204: R(-1, 3),           # ExposureCompensation
    0x9207: 3,                  # MeteringMode: spot
    0x920A: R(840, 1),          # FocalLength
    0xA001: 1,                  # ColorSpace: sRGB
    0xA002: im.width,
    0xA003: im.height,
    0xA403: 0,                  # WhiteBalance: auto
    0xA405: 840,                # FocalLengthIn35mmFormat
    0xA434: "NIKKOR Z 600mm f/4 TC VR S",  # LensModel
}
exif[0x8825] = {
    GPS.GPSLatitudeRef: "N",
    GPS.GPSLatitude: (R(30, 1), R(16, 1), R(192, 100)),
    GPS.GPSLongitudeRef: "E",
    GPS.GPSLongitude: (R(120, 1), R(3, 1), R(4968, 100)),
    GPS.GPSAltitudeRef: 0,
    GPS.GPSAltitude: R(83, 10),
}

dest = out / "test-kingfisher-exif.jpg"
im.save(dest, "JPEG", quality=88, exif=exif, optimize=True)
print(dest, dest.stat().st_size, "bytes", im.size)
