"""Extract RGBA sprites from refs/sprites_ref.png using Pillow."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
KEY = (19, 17, 28)
BOY_BOX = (296, 58, 410, 244)
BOY_SIZE = (24, 45)
HIP_LINE = 30
INK = "#0d0b14"
NEAR_PANTS = "#2a2538"
FAR_PANTS = "#1b1826"
NEAR_SHOE = "#634a43"
FAR_SHOE = "#463838"
CAT_BOXES = [
    (285, 363, 425, 477),
    (498, 363, 638, 477),
    (711, 363, 851, 477),
    (907, 363, 1067, 477),
]
LAMP_BOX = (1167, 311, 1250, 505)
ASH_BOX = (1165, 583, 1274, 690)


def components(points):
    """Yield four-connected regions from a mutable set of pixel coordinates."""
    while points:
        region = [points.pop()]
        for x, y in region:
            for neighbor in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if neighbor in points:
                    points.remove(neighbor)
                    region.append(neighbor)
        yield region


def keyed(crop, tolerance, speck_size, patch_shading=False):
    """Remove the key and its compression noise from a cropped sprite."""
    width, height = crop.size
    pixels = crop.load()
    foreground = {
        (x, y)
        for y in range(height)
        for x in range(width)
        if max(abs(a - b) for a, b in zip(pixels[x, y], KEY)) > tolerance
    }
    alpha = Image.new("L", crop.size)
    mask = alpha.load()
    for region in components(foreground):
        if len(region) >= speck_size:
            for point in region:
                mask[point] = 255
    if patch_shading:
        # Some dark outfit and lamp pixels share the key color. Mend thin
        # breaks and small enclosed holes without closing gaps between limbs.
        alpha = alpha.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
        mask = alpha.load()
        transparent = {(x, y) for y in range(height) for x in range(width) if not mask[x, y]}
        for region in components(transparent):
            if len(region) <= 110 and all(0 < x < width - 1 and 0 < y < height - 1 for x, y in region):
                for point in region:
                    mask[point] = 255
    result = Image.new("RGBA", crop.size)
    result.paste(crop.convert("RGBA"), mask=alpha)
    return result


def lamp_sprite(sheet):
    crop = sheet.crop(LAMP_BOX)
    # Keep the fixture but leave the painted light spill on the sheet.
    # Points trace the outer edge of the fixture in sheet coordinates.
    outline = [
        (1173, 500), (1172, 486), (1177, 482), (1178, 457),
        (1181, 454), (1181, 344), (1185, 331), (1191, 322),
        (1198, 317), (1216, 315), (1227, 320), (1232, 327),
        (1233, 336), (1246, 348), (1246, 354), (1242, 357),
        (1241, 370), (1236, 379), (1232, 383), (1223, 383),
        (1217, 378), (1213, 366), (1213, 355), (1209, 355),
        (1209, 347), (1222, 337), (1221, 329), (1215, 325),
        (1201, 326), (1195, 332), (1190, 345), (1191, 454),
        (1196, 458), (1197, 482), (1201, 486), (1201, 499),
    ]
    matte = Image.new("L", crop.size)
    ImageDraw.Draw(matte).polygon(
        [(x - LAMP_BOX[0], y - LAMP_BOX[1]) for x, y in outline],
        fill=255,
    )
    result = keyed(crop, tolerance=6, speck_size=4, patch_shading=True)
    alpha = Image.new("L", crop.size)
    alpha.paste(result.getchannel("A"), mask=matte)
    clean = Image.new("RGBA", crop.size)
    clean.paste(result, mask=alpha)
    return clean


def save(sprite, name, output, size):
    bbox = sprite.getbbox()
    if not bbox:
        raise ValueError(f"No foreground found for {name}")
    art = sprite.crop(bbox)
    art.thumbnail(size, Image.Resampling.NEAREST)
    # Shared frame size and bottom-center pivot keep each walk cycle aligned.
    frame = Image.new("RGBA", size)
    frame.paste(art, ((size[0] - art.width) // 2, size[1] - art.height))
    frame.save(output / f"{name}.png", optimize=True)


def boy_torso(sheet):
    source = keyed(sheet.crop(BOY_BOX), tolerance=6, speck_size=9, patch_shading=True)
    art = source.crop(source.getbbox())
    art.thumbnail(BOY_SIZE, Image.Resampling.NEAREST)
    torso = Image.new("RGBA", (BOY_SIZE[0], HIP_LINE))
    torso.paste(art.crop((0, 0, art.width, HIP_LINE)), ((BOY_SIZE[0] - art.width) // 2, 0))
    # Trim the baked-in hands at the hem. The new sleeves swing independently.
    draw = ImageDraw.Draw(torso)
    draw.rectangle((19, 27, 23, 29), fill=(0, 0, 0, 0))
    draw.rectangle((6, 29, 10, 29), fill=(0, 0, 0, 0))
    return torso


def draw_leg(draw, knee, ankle, pants, shoe, bob):
    hip = (13, HIP_LINE - 2 + bob)
    x, y = ankle
    boot = [(x - 2, y - 1), (x + 1, y - 1), (x + 3, y), (x + 3, y + 1), (x - 2, y + 1)]
    draw.line([hip, knee, ankle], fill=INK, width=6, joint="curve")
    draw.polygon(
        [(x - 3, y - 2), (x + 1, y - 2), (x + 4, y), (x + 4, y + 1),
         (x + 3, y + 2), (x - 2, y + 2), (x - 3, y + 1)],
        fill=INK,
    )
    draw.line([hip, knee, ankle], fill=pants, width=4, joint="curve")
    draw.polygon(boot, fill=shoe)
    draw.line((x - 1, y + 1, x + 2, y + 1), fill="#43383c")


def draw_arm(draw, shoulder, elbow, hand, sleeve, skin):
    draw.line([shoulder, elbow, hand], fill=INK, width=4, joint="curve")
    draw.line([shoulder, elbow, hand], fill=sleeve, width=2, joint="curve")
    x, y = hand
    draw.rectangle((x - 1, y - 1, x + 1, y + 1), fill=skin)


def save_boy(sheet, output):
    torso = boy_torso(sheet)
    # Each leg is a knee and ankle. Arms use an elbow and a hand.
    # The passing poses plant alternating feet and tuck the other foot up.
    poses = (
        ("boy_idle", 1, ((11, 36), (10, 42)), ((15, 36), (15, 42)),
         ((17, 25), (18, 31)), ((10, 25), (11, 31))),
        ("boy_walk_0", 1, ((9, 36), (5, 42)), ((16, 35), (19, 42)),
         ((19, 24), (21, 28)), ((9, 25), (7, 29))),
        ("boy_walk_1", 0, ((15, 35), (10, 39)), ((14, 35), (14, 42)),
         ((17, 24), (18, 28)), ((10, 24), (10, 29))),
        ("boy_walk_2", 1, ((16, 35), (19, 42)), ((9, 36), (5, 42)),
         ((15, 24), (14, 28)), ((13, 24), (16, 28))),
        ("boy_walk_3", 0, ((12, 35), (12, 42)), ((16, 35), (9, 39)),
         ((17, 24), (16, 28)), ((12, 24), (12, 29))),
    )
    for name, bob, far_leg, near_leg, far_arm, near_arm in poses:
        frame = Image.new("RGBA", BOY_SIZE)
        draw = ImageDraw.Draw(frame)
        draw_leg(draw, *far_leg, FAR_PANTS, FAR_SHOE, bob)
        draw_leg(draw, *near_leg, NEAR_PANTS, NEAR_SHOE, bob)
        draw_arm(draw, (16, 20 + bob), *far_arm, "#262330", "#bb7f67")
        frame.alpha_composite(torso, (0, bob))
        draw_arm(draw, (10, 20 + bob), *near_arm, "#3c3944", "#e4b18e")
        frame.save(output / f"{name}.png", optimize=True)


def main():
    output = ROOT / "sprites"
    output.mkdir(exist_ok=True)
    with Image.open(ROOT / "refs" / "sprites_ref.png") as source:
        sheet = source.convert("RGB")
    save_boy(sheet, output)
    for number, box in enumerate(CAT_BOXES, start=1):
        sprite = keyed(sheet.crop(box), tolerance=6, speck_size=9, patch_shading=True)
        save(sprite, f"cat-{number}", output, (34, 23))
    save(lamp_sprite(sheet), "lamp", output, (33, 81))
    save(keyed(sheet.crop(ASH_BOX), tolerance=23, speck_size=3), "ash", output, (50, 48))


if __name__ == "__main__":
    main()
