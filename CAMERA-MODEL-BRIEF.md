# 3D model commission: Sony α7C II for a real-time web hero

**Client:** Melody Photography (portrait and cosplay photographer, Ho Chi Minh City)
**Use:** the opening sequence of the photographer's website, rendered live in the browser with three.js (WebGL). The camera is the photographer's own working camera.
**Status:** brief v1, 4 Dec 2026. Budget and deadline to agree: _[fill in]_

---

## 1. What we are making

A faithful, real-time model of a **Sony α7C II** body with the photographer's portrait lens: _[lens to confirm, e.g. FE 85 mm F1.8]_.

On the website the camera:

1. Comes out of darkness, lit from behind by a rim light, in a rear three-quarter view with the rear screen flipped out to the side.
2. Turns about 150° to face the visitor while the studio lights stay fixed. Every side of the body is seen in close-up.
3. Ends with the lens pointing straight at the visitor; the camera moves in until the front element fills about a third of the screen. We animate an aperture inside the lens in code.

The model is seen up close on large, high-resolution screens, so surface detail and material accuracy matter more than polygon count. It is lit like a portrait sitter (soft key light, deep shadows), not on a white packshot background.

## 2. Accuracy

- **Dimensions:** body 124.0 × 71.1 × 63.4 mm (W × H × D), within 1 %. Lens to the manufacturer's published dimensions.
- **Reference:** manufacturer product photos and published drawings, plus photos of the photographer's own camera, which we can provide. _[Owner: shoot 8 views of your camera: front, back, top, bottom, both sides, two three-quarters. Plain background, even light.]_
- **Must read correctly:** EVF at the top-left corner (rangefinder style); front and rear dials; the shutter button with its power-switch collar; mode dial with exposure-compensation dial; grip shape and leather texture; fully articulating rear screen; hot shoe; port doors; lens mount ring; lens focus ring and any switches; front element with its coating colour.
- **Simplify:** screws under 1 mm, the inside of port doors, the battery compartment, anything on the bottom plate beyond its outline and tripod socket.

## 3. Brand markings (important)

Sony wordmark, α logo, model name, lens markings and any other printed or engraved text must be **separable**:

- on their own mesh(es) under the `brand_marks` node (decals floating ≈ 0.05 mm above the surface), **and**
- **not** baked into the base colour, normal or occlusion maps of other meshes.

Hiding `brand_marks` must leave clean, unmarked surfaces. The markings **will be shown** on the website, so they must be as accurate as the body: correct typeface, position, size, colour and print/engrave finish, matching the photographer's own camera.

## 4. Scene structure

- **Format:** glTF 2.0 binary (`.glb`). Y-up, metres, real-world scale. Origin at the centre of the lens mount; the lens points along **+Z**.
- **Node names (exact):**

| Node            | What                                                                                                       | Pivot                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `camera_root`   | Parent of everything                                                                                       | Lens mount centre                                                                |
| `body`          | Body shell, dials, buttons, EVF                                                                            | Lens mount centre                                                                |
| `rear_screen`   | Screen glass + panel; separate material `screen_display` with 0–1 UVs covering the 3:2 active area exactly | —                                                                                |
| `screen_hinge`  | Parent of `screen_swivel` and the screen arm; swings the screen out to the side                            | On the real side-hinge axis (vertical, at the body's left edge seen from behind) |
| `screen_swivel` | Child of `screen_hinge`, parent of `rear_screen`; turns the screen about its long axis                     | On the real swivel axis (horizontal, through the screen's long side)             |
| `mount`         | Lens mount ring                                                                                            | —                                                                                |
| `lens_barrel`   | Lens body                                                                                                  | Optical axis                                                                     |
| `focus_ring`    | Focus ring alone                                                                                           | Optical axis (we rotate it)                                                      |
| `front_element` | Front glass as its own mesh, material `lens_glass`                                                         | —                                                                                |
| `iris_anchor`   | **Empty**, at the aperture plane on the optical axis, +Z forward                                           | —                                                                                |
| `brand_marks`   | All printed or engraved markings (§3)                                                                      | —                                                                                |

- **Inside the lens:** behind the front element the barrel is hollow and matte black down to `iris_anchor`, with room for an aperture of the lens's real maximum diameter. Do not model aperture blades; we add them in code. One or two simplified internal glass elements are welcome.

## 5. Materials and textures

- **PBR metallic-roughness only** (glTF core plus `KHR_materials_clearcoat` where useful; no other extensions). Separate materials at least for: body paint, grip leather, rubber, bare metal (mount), plastic buttons, lens barrel, `focus_ring`, `lens_glass`, `screen_display`, `brand_marks`.
- **Texture sets:** one atlas for the body and one for the lens is ideal. Desktop 2048 px, mobile 1024 px. Base colour in sRGB; all others linear.
- **Compression:** KTX2 (UASTC for normal maps, ETC1S for others) via `gltf-transform` or `gltfpack`; geometry compressed with `EXT_meshopt_compression`.
- **Baked ambient occlusion** in the occlusion channel. No lighting baked into base colour.
- **Colour sign-off:** body and lens base colours checked against the photographer's own camera under daylight.

## 6. Budgets (hard limits)

|                  | Desktop  | Mobile   |
| ---------------- | -------- | -------- |
| Triangles        | ≤ 40,000 | ≤ 15,000 |
| Draw calls       | ≤ 12     | ≤ 8      |
| Texture size     | 2048     | 1024     |
| GLB file (final) | ≤ 1.2 MB | ≤ 450 KB |

Both versions share node names, pivots and UV layout for `rear_screen`.

## 7. Milestones

1. **Blockout** (grey, correct proportions, node structure, `screen_hinge` and `screen_swivel` working): sign-off on silhouette and scale.
2. **Look** (materials and textures on the desktop model; turntable render under a neutral studio HDRI, 8 frames + 1 close-up of the grip and the lens front): sign-off on colour and detail.
3. **Final:** both GLBs, sources, written check against §8.

## 8. Delivery checklist

- [ ] `camera-desktop.glb`, `camera-mobile.glb`
- [ ] Source `.blend` (or native file + FBX), textures at 4096 px (archive)
- [ ] Turntable renders from milestone 2, final version
- [ ] `gltf-transform inspect` output for both files, within §6 limits
- [ ] Node names and pivots exactly as §4; `iris_anchor` on the optical axis at the aperture plane
- [ ] With `brand_marks` hidden: no marking visible anywhere, including in normal maps
- [ ] Body dimensions within 1 % of 124.0 × 71.1 × 63.4 mm
- [ ] Opens without errors or warnings in the [three.js glTF viewer](https://gltf-viewer.donmccurdy.com/)

We run `node scripts/check-camera-model.mjs` on every delivery. It checks file size, triangles, node names, extensions, real-world dimensions (metres), the `iris_anchor` position and the `screen_display` material automatically. Running it before sending saves a round trip.

## 9. Rights

The photographer receives exclusive, perpetual, worldwide rights to the model, sources and renders, with the right to modify, and the artist assigns copyright. The artist may show turntable renders in their portfolio after the website launches, crediting the photographer, and may not sell or redistribute the model.

Sony and α are trademarks of Sony Group Corporation. The model shows the photographer's own equipment. It implies no sponsorship or endorsement, and it may not be used to advertise Sony products.
