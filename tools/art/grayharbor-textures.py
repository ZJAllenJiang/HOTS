"""Build texture maps from the Grayharbor Pathfinder concept and head study.

The checked-in atlas, material map and head image are sufficient for a repeat
GLB export. Pillow and NumPy are required to regenerate the maps themselves.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

TILE = 192
TILES = 4
SAMPLE = Image.Resampling.BICUBIC


def normalized_luminance(image):
    luminance = np.asarray(image.convert("L").resize((TILE, TILE), SAMPLE), dtype=np.float32)
    low, high = np.percentile(luminance, [4, 96])
    return np.clip((luminance - low) / max(high - low, 1), 0, 1)


def palette(concept):
    if concept.size != (1536, 1024):
        raise ValueError("Wardrobe coordinates are authored for the 1536×1024 Grayharbor sheet.")

    cape = concept.transform(
        (TILE, TILE), Image.Transform.QUAD, (713, 219, 585, 479, 701, 466, 757, 222), SAMPLE
    )
    samples = [
        # Base tint lives on the mesh. The samples add painted relief and reflectance.
        (cape, .68, .03, .65, .34),
        (concept.crop((273, 183, 311, 235)), .54, .27, .76, .23),
        (concept.crop((825, 582, 862, 658)), .89, .03, .72, .27),
        (concept.crop((281, 57, 298, 86)), .65, .00, .81, .18),
        (concept.crop((137, 378, 154, 400)), .58, .26, .72, .27),
        (concept.crop((190, 276, 205, 313)), .92, .01, .72, .26),
        (concept.crop((709, 309, 740, 362)), .81, .00, .75, .24),
        (concept.crop((830, 633, 858, 672)), .96, .00, .82, .17),
    ]
    color_atlas = Image.new("RGB", (TILE * TILES, TILE * 2))
    properties = Image.new("RGB", color_atlas.size)
    random = np.random.default_rng(430781)
    v, u = np.mgrid[0:1:complex(TILE), 0:1:complex(TILE)]

    for index, (sample, roughness, metalness, dark, contrast) in enumerate(samples):
        paint = normalized_luminance(sample)
        tonal = dark + contrast * paint
        # Texture grain stays subtle at battle scale.
        bias = random.normal(0, .006, tonal.shape)
        if index in {0, 2, 5, 6, 7}:
            bias += .005 * (np.sin(340 * u + v) + np.cos(270 * v))
        if index in {1, 4}:
            bias += .009 * np.cos(85 * (v + .1 * u) + np.sin(20 * u))
        tonal = np.clip(tonal + bias, 0, 1)
        rgb = np.uint8(255 * np.repeat(tonal[..., None], 3, axis=2))
        mr = np.empty_like(rgb)
        mr[..., 0] = 255
        mr[..., 1] = np.uint8(255 * np.clip(roughness - .10 * (paint - .5), 0, 1))
        mr[..., 2] = round(255 * metalness)

        origin = ((index % TILES) * TILE, (index // TILES) * TILE)
        color_atlas.paste(Image.fromarray(rgb), origin)
        properties.paste(Image.fromarray(mr), origin)
    return color_atlas, properties


def frontal_face(head):
    if head.size != (1254, 1254):
        raise ValueError("Landmarks are authored for the 1254×1254 Grayharbor head study.")
    v, u = np.mgrid[0:1:512j, 0:1:512j]
    position_x = (u - .5) * .35
    position_y = .435 - .429 * v
    # Model-local landmarks register the painting to the lips, nose and brows.
    px = 628 + 146.5 / .070 * position_x
    py = np.interp(position_y, [.006, .045, .113, .175, .249, .290, .372, .435],
                   [1020, 958, 822, 681, 516, 424, 267, 216])
    source = np.asarray(head.convert("RGB"), dtype=np.float32) / 255
    x = np.floor(px).astype(int)
    y = np.floor(py).astype(int)
    dx = (px - x)[..., None]
    dy = (py - y)[..., None]
    upper = (1 - dx) * source[y, x] + dx * source[y, x + 1]
    lower = (1 - dx) * source[y + 1, x] + dx * source[y + 1, x + 1]
    rgb = upper * (1 - dy) + lower * dy

    # A skin-tone fade at the silhouette avoids sampling the study's hair or background.
    halfwidth = np.interp(position_y, [.006, .05, .115, .175, .249, .31, .372, .435],
                          [176, 225, 255, 315, 312, 280, 242, 112])
    distance = np.abs(px - 628)
    boundary = np.clip((halfwidth - distance) / 48, 0, 1)[..., None]
    skin = np.array([.51, .32, .23]) + .09 * position_y[..., None]
    rgb = np.power(np.clip(rgb * boundary + skin * (1 - boundary), 0, 1), 1.07)
    return Image.fromarray(np.uint8(rgb * 255)).filter(ImageFilter.UnsharpMask(radius=1.1, percent=25))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("concept", type=Path)
    parser.add_argument("head_study", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)

    color, mr = palette(Image.open(args.concept))
    head = frontal_face(Image.open(args.head_study))
    color.save(args.output / "grayharbor-cloth-and-metal.jpg", quality=91, optimize=True)
    mr.save(args.output / "grayharbor-roughness-metalness.png", optimize=True)
    head.save(args.output / "grayharbor-face.jpg", quality=93, subsampling=0, optimize=True)


if __name__ == "__main__":
    main()
