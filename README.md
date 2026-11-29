# Capsule Studio

A live storefront preview for developers preparing a game listing for Steam. The unbranded desktop preview uses a 940 px content area at full width, with 618 px for the gallery and 308 px for listing information. The artwork checks use Steamworks capsule sizes.

## Run locally

With Node.js 20 or newer, run `npm start` and open [the local editor](http://127.0.0.1:4173). The site is static and has no package dependencies. A static host can serve the `dist` directory directly. Run `npm run check` to check the JavaScript syntax.

## Make a draft

1. Open **Project → Start a blank draft**, or edit the included Verdant Protocol sample.
2. Use **Listing** to change the title, descriptions, tags, credits, review summary, release status and pricing. The review dropdown previews the selected label and its storefront color.
3. Drop images into **Artwork** and select **Edit crop**. Drag to position, zoom, fit, fill, rotate, flip, or choose a matte or transparent edges. **Download PNG** exports the slot dimensions by default. Change the width to scale the same frame proportionally. **Apply crop** updates the draft. The sample title overlay is part of the storefront preview.
4. Use **Media** to upload, crop, or reorder screenshots and to add or reorder trailers.
5. Check **Store page**, **Capsule sizes**, and **Store placements**. The device controls switch between desktop and mobile preview widths. **100% size** shows a capsule at its target CSS pixel size.
6. Use **Export draft** to make a portable JSON backup with your uploaded files and crop settings. Use **Project → Import draft** to restore it. The draft autosaves in this browser and uploads are stored locally in IndexedDB.

| Store artwork | Target size |
| --- | --- |
| Header capsule | 920 × 430 px |
| Small capsule | 462 × 174 px |
| Main capsule | 1232 × 706 px |
| Vertical capsule | 748 × 896 px |
| Optional page background | 1438 × 810 px |

See the [Steamworks store artwork documentation](https://partner.steamgames.com/doc/store/assets/standard) for placement and submission details.

## Sample artwork

The files in `dist/assets` use original Verdant Protocol illustrations made with the built-in ImageGen tool. The first image supplies the four sample capsules and backdrop. The second supplies the four additional gallery frames and the fictional comparison listings.

<details>
<summary>Image generation prompts</summary>

> Single full-bleed 16:9 key art for an ORIGINAL fictional indie exploration game Verdant Protocol. Unlettered artwork, no text or interface. High fidelity cinematic 3D game environment, emerald mossy jungle progressively swallowing a colossal brutalist orbital research gate, a lone small explorer in orange expedition armor on a rock in the lower middle foreground facing the distant ruin, deep shaded dark forest frame, shafts of pale lime sunlight filtering through canopy and cool atmospheric mist, layered mountains and clean depth, sparse warm orange lights, balanced framing with central focal point safe for wide or vertical crop. Detailed photoreal concept art, dramatic natural landscape, medium contrast, vivid luminous greens and brown undertones.

> A game screenshot contact sheet for original indie 3D sci-fi explorer Verdant Protocol. Landscape format 16:9 image with precise 2x2 equal rectangular quadrants, each an independent 16:9 game screenshot. Hard seams exactly at middle of canvas, zero borders or separators, no HUD, no text, no collage overlays. Grounded beautiful AAA videogame rendering with rich, deep cinematic colors. Upper left: a first-person viewpoint from a mossy rock overlook over emerald alpine jungle canyons with ruined concrete antennas and morning haze. Upper right: a cool blue rainy underground research station with industrial concrete tunnel, reflective pools and sparse warm lights. Lower left: close-up orange-suited expedition explorer with dark backpack crossing a sunlit river under overgrown infrastructure. Lower right: teal-light bioluminescent cave with strange ferns, white-water cascade, and worn sci-fi metal bridge. World should feel lush, realistic, original, and navigable.

</details>
