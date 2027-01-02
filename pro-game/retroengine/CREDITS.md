# Credits and licenses

**Pro** is a standalone game built with DMB Tech 1 and RetroEngine. It has its own title, menus, saves and URL (`pro/`), and does not open the RetroEngine editor.

Everything in RetroEngine is either original work or released under a license that allows use in games, including commercial use. Each license below was checked on the official source page on 2026-11-20.

## 3D models: enemies (CC0 1.0, public domain)
All by **Quaternius** (https://quaternius.com), downloaded from Poly Pizza. CC0 means no attribution is required, but we credit the author anyway. License: https://creativecommons.org/publicdomain/zero/1.0/

| In game | Original title | File | Source (license shown on page) |
|---|---|---|---|
| Soldier | SWAT | `assets/models/soldier_swat.glb` | https://poly.pizza/m/Btfn3G5Xv4 (CC0 1.0) |
| Gun Drone | Robot Enemy Flying Gun | `assets/models/robot_flying_gun.glb` | https://poly.pizza/m/UDTM6X1y9a (CC0 1.0) |
| Heavy Walker | Robot Enemy Legs Gun | `assets/models/robot_legs_gun.glb` | https://poly.pizza/m/lFZfDh2hzP (CC0 1.0) |
| Titan (boss) | Robot Enemy Large Gun | `assets/models/robot_large_gun.glb` | https://poly.pizza/m/mWojM4i2IH (CC0 1.0) |
| Minotaur (boss) and minotaur statues | Brazen Minotaur by Alice Liu | `assets/models/minotaur_brazen.glb` | https://gobkit.com/s/gyn4rhpenihc (CC0 1.0, Gobkit community). Attribution welcome, not required. 4190 tris, clips idle/move/attack. A procedural stand-in is used if the GLB fails to load. |

## Original procedural weapons
The default starting firearm is a **Pulse Cannon** built in-engine (no third-party model). It is a compact port of the early DYSTOPIA Version 2 default gun (first shipped in that project on 2026-11-10, git commit `16322b7`). The mesh, the cyan pulse projectile, and the synthesized pulse sound are original work and may be used freely (CC0 / public domain). The Quaternius pistol GLB below remains in the repo but is no longer loaded as the default starting weapon.

## 3D models: guns (CC0 1.0, public domain)
All by **Quaternius**, from Poly Pizza.

| In game | Original title | File | Source (license shown on page) |
|---|---|---|---|
| Pistol | Pistol | `assets/models/gun_pistol.glb` | https://poly.pizza/m/J3i9KDQ3kt (CC0 1.0) |
| Combat Shotgun | Shotgun | `assets/models/gun_shotgun.glb` | https://poly.pizza/m/ZmPTnh7njL (CC0 1.0) |
| Assault Rifle | Assault Rifle | `assets/models/gun_rifle.glb` | https://poly.pizza/m/Bgvuu4CUMV (CC0 1.0) |
| Plasma Caster | Scifi Assault Rifle | `assets/models/gun_scifi_rifle.glb` | https://poly.pizza/m/j40c8VDdAQ (CC0 1.0) |
| Rocket Launcher | Rocket Launcher | `assets/models/gun_rocket.glb` | https://poly.pizza/m/GCqUvqleqN (CC0 1.0) |
| Wrench (melee) | | built by RetroEngine's code | original |

Changes made: models are resized, re-coloured darker and rougher for the gritty look, and given a rim light at runtime. Lights and cameras embedded in the files are removed when they load.

## Music (CC BY 4.0, attribution required)
License: Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/
The original five tracks were re-encoded to 112 kbps stereo MP3. The five tracks added in 1.2.0 were re-encoded to 40 kbps mono MP3 to keep the download small. Nothing else was changed.

| Track | Artist | Style | File | Source |
|---|---|---|---|---|
| "Metalmania" | Kevin MacLeod (incompetech.com) | Metal | `assets/music/metalmania.mp3` | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700023 |
| "Aggressor" | Kevin MacLeod (incompetech.com) | Orchestral metal | `assets/music/aggressor.mp3` | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700051 |
| "Lewis and Dekalb" | Kevin MacLeod (incompetech.com) | Trap | `assets/music/lewis_and_dekalb.mp3` | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600027 |
| "Griphop" | Kevin MacLeod (incompetech.com) | Hip-hop | `assets/music/griphop.mp3` | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100413 |
| "Hitman" | Kevin MacLeod (incompetech.com) | Industrial | `assets/music/hitman.mp3` | https://incompetech.com/music/royalty-free/index.html?Search=Hitman |
| "Volatile Reaction" | Kevin MacLeod (incompetech.com) | Industrial rock | `assets/music/volatile_reaction.mp3` | https://incompetech.com/music/royalty-free/index.html?Search=Volatile+Reaction |
| "Industrial Revolution" | Kevin MacLeod (incompetech.com) | Industrial | `assets/music/industrial_revolution.mp3` | https://incompetech.com/music/royalty-free/index.html?Search=Industrial+Revolution |
| "Crypto" | Kevin MacLeod (incompetech.com) | Dark synth | `assets/music/crypto.mp3` | https://incompetech.com/music/royalty-free/index.html?Search=Crypto |
| "Danger Storm" | Kevin MacLeod (incompetech.com) | Action industrial | `assets/music/danger_storm.mp3` | https://incompetech.com/music/royalty-free/index.html?Search=Danger+Storm |
| "Seismic" | Shane Ivers (silvermansound.com) | Trap | `assets/music/seismic.mp3` | https://www.silvermansound.com/free-music/seismic |

Attribution text, as requested by the artists:
- "Metalmania", "Aggressor", "Lewis and Dekalb", "Griphop", "Hitman", "Volatile Reaction", "Industrial Revolution", "Crypto", "Danger Storm": Kevin MacLeod (incompetech.com). Licensed under Creative Commons: By Attribution 4.0 License, http://creativecommons.org/licenses/by/4.0/
- "Seismic": Shane Ivers, https://www.silvermansound.com. Licensed under Creative Commons Attribution 4.0 International.

The game also has synthesized background music, generated live by RetroEngine's code (original). It plays when the tracks can't load.

## Textures: original (made by RetroEngine)
Procedural PBR materials, including the 1.5.4 mid-grey veined marble set (`marble`, `marble_veined`, `marble_stained`, `marble_dark`) and a cheap animated `water` plane for the shrine pool.
All wall, floor and ceiling materials are generated by code inside `dmbtech1.js` when the game starts. No image files or third-party textures are used. The sky scenes are generated the same way. Colour, normal (bump) and glow maps are drawn with procedural noise.

Industrial / dystopian set: Concrete, Bunker Concrete, Grimy Brick, Weathered Brick, Steel Panels, Tech Wall, Rusted Steel, Riveted Bulkhead, Vent Grille, Floor Grate, Hazard Stripes, Hazard Chevrons, Stained Concrete, Ceramic Tile, Industrial Tile, Tread Plate, Asphalt, Asphalt (Lines), Sidewalk, Curb, Wood Planks, Ceiling Panels, Ceiling Lights, Server Racks, Chain-Link Fence, Blast Door, and the Red, Blue and Yellow Key Doors.

Clean / well-lit set (1.2.0): Lab Wall Panels, Office Wall, Med-Bay Wall, Polished Tile, Brushed Aluminium, and Bright Ceiling Lights. These skip the usual grime pass so labs and offices stay bright.

## Environment props (1.2.0): Quaternius, CC0 1.0

Low-poly sci-fi / industrial props by **Quaternius**, from the free Standard versions of the Sci-Fi Essentials Kit and the Modular Sci-Fi MegaKit. License: CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). Official pack pages and the OpenGameArt Standard zips we downloaded:

- Sci-Fi Essentials Kit: https://quaternius.com/packs/scifiessentialskit.html · https://opengameart.org/content/sci-fi-essentials-kit
- Modular Sci-Fi MegaKit: https://quaternius.com/packs/modularscifimegakit.html · https://opengameart.org/content/modular-sci-fi-megakit

Textures were resized to 256px JPEG and normal / ORM maps were dropped so the added files stay under 3 MB. Geometry is the original mesh. Fifteen placeable props use these GLBs. Each keeps a procedural fallback if the file fails to load.

| In-game prop | File | Source model | Pack |
|---|---|---|---|
| Supply Crate | `assets/models/prop_crate.glb` | Prop_Crate | Sci-Fi Essentials Kit (Standard) |
| Crate Stack | `assets/models/prop_crate_tall.glb` | Prop_Crate_Large | Sci-Fi Essentials Kit (Standard) |
| Explosive Barrel | `assets/models/prop_barrel.glb` | Prop_Barrel1 | Sci-Fi Essentials Kit (Standard) |
| Desk | `assets/models/prop_desk.glb` | Prop_Desk_Medium | Sci-Fi Essentials Kit (Standard) |
| Lab Bench | `assets/models/prop_lab_bench.glb` | Prop_Desk_L | Sci-Fi Essentials Kit (Standard) |
| Lockers | `assets/models/prop_locker.glb` | Prop_Locker | Sci-Fi Essentials Kit (Standard) |
| Server Rack | `assets/models/prop_server.glb` | Prop_Shelves_WideTall | Sci-Fi Essentials Kit (Standard) |
| Metal Shelves | `assets/models/prop_shelves.glb` | Prop_Shelves_WideShort | Sci-Fi Essentials Kit (Standard) |
| Steel Pillar | `assets/models/prop_pillar.glb` | Column_Simple | Modular Sci-Fi MegaKit (Standard) |
| Pipe Cluster | `assets/models/prop_pipes.glb` | Column_Pipes | Modular Sci-Fi MegaKit (Standard) |
| Terminal | `assets/models/prop_terminal.glb` | Prop_Computer | Modular Sci-Fi MegaKit (Standard) |
| Control Console | `assets/models/prop_console.glb` | Prop_AccessPoint | Modular Sci-Fi MegaKit (Standard) |
| Chem Vat | `assets/models/prop_vat.glb` | Prop_Barrel_Large | Modular Sci-Fi MegaKit (Standard) |
| Industrial Fan | `assets/models/prop_fan.glb` | Prop_Fan_Small | Modular Sci-Fi MegaKit (Standard) |
| Vent Grille | `assets/models/prop_vent.glb` | Prop_Vent_Big | Modular Sci-Fi MegaKit (Standard) |


## Player models (1.2.0)

Third-person / remote-player models. Each GLB is **lazy-loaded only when that model is used** (`RT.createRemotePlayer(modelId)` or the play handle). The in-game character picker does not prefetch them. A procedural fallback is used if a file fails to load. `setPose(x, y, z, yaw, anim)` plays Idle / Walk / Shoot / Hit / Death. Each model has a distinct team tint applied at runtime. Not ripped from Quake or any id Software game.

### Quaternius Animated Mech Pack — CC0 1.0

George, Leela, Mike and Stan. Official pack: https://quaternius.com/packs/animatedmech.html · OpenGameArt Standard zip: https://opengameart.org/content/animated-mech-pack (License.txt in the zip is CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/). Official albedo textures were attached, resized to 512px JPEG. Unused clips were dropped.

### SWAT — CC0 1.0

The same Quaternius SWAT already used as the enemy grunt, also offered as a player model. https://poly.pizza/m/Btfn3G5Xv4

### Sci Fi Character — CC-BY (attribution required)

By **Quaternius**, from Poly Pizza. License: Creative Commons Attribution (CC-BY). Please credit Quaternius when you use this model. Source: https://poly.pizza/m/4pUXv5V8kq · https://creativecommons.org/licenses/by/4.0/

| Player id | File | Source | License | Team tint |
|---|---|---|---|---|
| george | `assets/models/player_george.glb` | Animated Mech Pack · George | CC0 1.0 | cyan |
| leela | `assets/models/player_leela.glb` | Animated Mech Pack · Leela | CC0 1.0 | orange |
| mike | `assets/models/player_mike.glb` | Animated Mech Pack · Mike | CC0 1.0 | red |
| stan | `assets/models/player_stan.glb` | Animated Mech Pack · Stan | CC0 1.0 | lime |
| swat | `assets/models/soldier_swat.glb` (shared with the enemy grunt) | SWAT, Poly Pizza | CC0 1.0 | violet |
| scifi | `assets/models/player_scifi.glb` | Sci Fi Character, Poly Pizza | CC-BY | magenta |

## PRO campaign: Sgt. Protagonist's suit
| Asset | File | Source | License |
|---|---|---|---|
| Pro's armored suit (and the arm cannon cut from it) | `pro/assets/pro_suit.glb`, `pro/assets/pro_cannon.glb` | Generated by Darcy D. Demby with Meshy AI (image to 3D), then slimmed with glTF-Transform (MIT) | Darcy D. Demby's own asset |
| Pandemonium twin-cannon trooper (1.6.0) | `pro/assets/pro_enemy.glb` | Built on the box from Pro's suit above: recolored red and black, right cannon aimed forward, a mirrored cannon pointing down as a thruster. glTF-Transform (MIT) | Darcy D. Demby's own asset |
| The Minotaur, AntiLegend's avatar (1.6.0, Marble Shrine boss in Pro) | `pro/assets/pro_minotaur.glb` | Generated with Meshy AI for Darcy D. Demby, slimmed with glTF-Transform from 1.36 M to 21,708 triangles (1.06 MB, 1024 JPEG) | Darcy D. Demby's own asset |
| "Ballisticus, the Living Armory" (1.6.0, Pro's sentinel and the Warden) | `pro/assets/pro_sentinel.glb` | by **Andfx**, Meshy community, https://www.meshy.ai/posts/ballisticus-the-living-armory-019ffc5a-1d0b-7126-9447-6f98fd523f7c, slimmed with glTF-Transform from 3.1 M to 14,986 triangles (1.16 MB, 1024 JPEG) | CC0 |
| Dystopia drone (1.6.0, Pro's flying enemy) | `pro/assets/bot_drone.glb` | "Bot Drone" (decimated) by **Dave404**, https://poly.pizza/m/2iyQx2YscRq (same file as the site's `models/bot_drone.glb`) | CC BY 3.0 |

The glowing Sgt. chevrons on Pro's suit, the trooper's thruster flame, the crimson ring shots, the Catacomb Relay map and the multiplayer picker thumbnails (`assets/thumbs/*.webp`, rendered from the player models listed above) are original work (1.6.0).

The ring projectiles, story cards, broadcast screen, splash screen, spray-paint title animation, ion-charge effect, splash art (rendered from the suit above) and home-screen icons are original work. The splash title and engine badge use **Black Ops One** (James Grieshaber, SIL Open Font License 1.1, Google Fonts: https://fonts.google.com/specimen/Black+Ops+One).

## PRO campaign music (1.6.2, expanded in 1.6.6)
Pro's music list is Darcy's three songs plus ten CC0 / CC BY tracks. Darcy's songs are flagged `rare` and come up about once in every 4 to 5 tracks; nothing plays twice in a row.

| Track | File | Artist | License | Source |
|---|---|---|---|---|
| Bass Angel (boss music for the Chapter 4 Warden) | `pro/assets/music/bass_angel.mp3` | **Darcy D. Demby (DembySoftwareSystems)** | © Darcy D. Demby. All rights reserved, used in Pro with his permission | his own song |
| Old School Flavor | `pro/assets/music/old_school_flavor.mp3` | **Darcy D. Demby (DembySoftwareSystems)** | © Darcy D. Demby. All rights reserved, used in Pro with his permission | his own song |
| Jungle Slap (boss music for the Minotaur, Chapter 10) | `pro/assets/music/jungle_slap.mp3` | **Darcy D. Demby (DembySoftwareSystems)** | © Darcy D. Demby. All rights reserved, used in Pro with his permission | his own song |
| "Pyro" (1.6.6) | `pro/assets/music/pyro.mp3` | **cinameng (James Gargette)** | CC0 1.0 | https://opengameart.org/content/pyro |
| "endochde" (1.6.6) | `pro/assets/music/endochde.mp3` | **cinameng (James Gargette)** | CC0 1.0 | https://opengameart.org/content/endochde |
| "Corrupt Data Stream" (1.6.6) | `pro/assets/music/corrupt_data_stream.mp3` | **Tsorthan Grove** | CC0 1.0 | https://opengameart.org/content/corrupt-data-stream |
| "Seismic" | `assets/music/seismic.mp3` | **Shane Ivers** (silvermansound.com) | CC BY 4.0 | https://www.silvermansound.com/free-music/seismic |
| "Lewis and Dekalb" | `assets/music/lewis_and_dekalb.mp3` | **Kevin MacLeod** (incompetech.com) | CC BY 4.0 | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600027 |
| "Griphop" | `assets/music/griphop.mp3` | **Kevin MacLeod** | CC BY 4.0 | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100413 |
| "Hitman" | `assets/music/hitman.mp3` | **Kevin MacLeod** | CC BY 4.0 | https://incompetech.com/music/royalty-free/index.html?Search=Hitman |
| "Volatile Reaction" (boss music for the Chapter 1 Warden) | `assets/music/volatile_reaction.mp3` | **Kevin MacLeod** | CC BY 4.0 | https://incompetech.com/music/royalty-free/index.html?Search=Volatile+Reaction |
| "Industrial Revolution" (boss music for the Chapter 9 Warden) | `assets/music/industrial_revolution.mp3` | **Kevin MacLeod** | CC BY 4.0 | https://incompetech.com/music/royalty-free/index.html?Search=Industrial+Revolution |
| "Danger Storm" | `assets/music/danger_storm.mp3` | **Kevin MacLeod** | CC BY 4.0 | https://incompetech.com/music/royalty-free/index.html?Search=Danger+Storm |

CC BY attribution (required): "Lewis and Dekalb", "Griphop", "Hitman", "Volatile Reaction", "Industrial Revolution" and "Danger Storm" by Kevin MacLeod (incompetech.com), and "Seismic" by Shane Ivers (silvermansound.com), licensed under Creative Commons: By Attribution 4.0 License, http://creativecommons.org/licenses/by/4.0/ . The CC BY files are the same ones the editor already ships. The three CC0 files were downloaded from OpenGameArt on 2026-11-28 and re-encoded with ffmpeg to 56 kbps mono MP3, loudness-normalised (loudnorm, -15 LUFS) to sit with the others (1.33 to 1.50 MB each).

## PRO 1.6.6: security guard and office props (all CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/)
| Asset | File | Author and source | License |
|---|---|---|---|
| Security guard body and rig | `pro/assets/pro_guard.glb` | Quaternius SWAT (`assets/models/soldier_swat.glb`, https://poly.pizza/m/Btfn3G5Xv4), recoloured navy, re-rigged with Blender 4.2 | CC0 1.0 |
| Guard's semi-auto rifle (sniper-style) | in `pro/assets/pro_guard.glb` | Quaternius, Sci-Fi Essentials Kit, `Gun_Sniper` (https://quaternius.com/packs/scifiessentialskit.html · https://opengameart.org/content/sci-fi-essentials-kit), rigid-skinned to the right hand | CC0 1.0 |
| Guard's idle / run / fire / die clips | in `pro/assets/pro_guard.glb` | Mixamo "Rifle Aiming Idle", "Rifle Run", "Firing Rifle", "Dying" (https://www.mixamo.com, the same clips and terms as the 1.6.5 models), retargeted onto the SWAT skeleton; hit-react is the SWAT's own | Mixamo terms (free for use in projects) |
| Bench, reception counter, cabinet | `pro/assets/props/prop_bench.glb`, `prop_counter.glb`, `prop_cabinet.glb` | **Kenney**, Furniture Kit (1.0) (https://kenney.nl/assets/furniture-kit · https://opengameart.org/content/furniture-kit), models `bench`, `kitchenBar`, `kitchenCabinet` | CC0 1.0 |
| Drink and food vending machines | `pro/assets/props/prop_vending.glb`, `prop_vending_food.glb` | **tiko479**, "Vending Machines (Low Poly Style)" (https://opengameart.org/content/vending-machines-low-poly-style) | CC0 1.0 |
| Chair, footlocker (chest), tarp crate | `pro/assets/props/prop_chair.glb`, `prop_footlocker.glb`, `prop_crate_tarp.glb` | **Quaternius**, Sci-Fi Essentials Kit, `Prop_Chair`, `Prop_Chest`, `Prop_Crate_Tarp` (https://quaternius.com/packs/scifiessentialskit.html · https://opengameart.org/content/sci-fi-essentials-kit) | CC0 1.0 |
| Office floors (Lobby, Bullpen, Executive Floor) | `maps/tower-lobby.retro`, `tower-bullpen.retro`, `tower-executive.retro` | Original work (built with the trial-map builder) | Original |

Every prop was converted with Blender 4.2 (glTF export, JPEG textures) and tinted darker in-engine so it fits Pro's gritty look. The Dystopia drones on the office floors are the existing `pro/assets/bot_drone.glb` (see above).

## Props, pickups, turret, effects and sound: original
The **med cabinet**, **extinguisher**, **generator**, **floor lamp**, traffic cone, debris and sandbags, plus every pickup, keycard, the Sentry Turret, the fallback enemy robots, particles and every sound effect, are built or synthesized by DMB Tech 1 (WebAudio for sound). Those procedural prop meshes also stay on screen if a GLB above fails to load. No sound files are used except the music above.

## Code and fonts
| Component | License | Source |
|---|---|---|
| Three.js r128 (3D engine, loaded from cdnjs) | MIT | https://github.com/mrdoob/three.js/blob/r128/LICENSE |
| GLTFLoader and SkeletonUtils (Three.js examples, from jsDelivr) | MIT | https://github.com/mrdoob/three.js/tree/r128/examples/js |
| Chakra Petch font (Cadson Demak, from Google Fonts) | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Chakra+Petch |
| RetroEngine editor, engine, starter levels, help and tests | Original work | |

## Your own content
If you add your own models in Project → Custom 3D models, or share levels that use them, use only assets whose license allows it (for example CC0 or CC BY), and credit their authors.

## PRO 1.6.7: metal drones and energy-demon soldiers
| Asset | File | Author and source | License |
|---|---|---|---|
| Scratched steel (color, roughness, metalness) on the Dystopia drones | `pro/assets/tex/metal032_color.jpg`, `metal032_rough.jpg`, `metal032_metal.jpg` | **ambientCG** (Lennart Demes), Metal032, https://ambientcg.com/view?id=Metal032 · https://creativecommons.org/publicdomain/zero/1.0/ | CC0 1.0 |
| Energy-demon look (blue-white body, crackle arcs, point light) on the lightning soldiers | applied at runtime to `assets/models/soldier_swat.glb` | Original procedural work in DMB Tech 1 | original |

The reflective Pro suit colours (metallic clearcoat, no body glow) are original work over Darcy D. Demby's existing Meshy suit (`pro/assets/pro_suit.glb`).

## PRO 2.0: art direction, fonts and post-processing
| Asset | File | Source | License |
|---|---|---|---|
| Big Shoulders Display (display type: title, menus, HUD numbers) | `pro/assets/fonts/BigShouldersDisplay-var.woff2` | The Big Shoulders Project Authors (Patric King / XOTypeCo), Google Fonts https://fonts.google.com/specimen/Big+Shoulders+Display, self-hosted | SIL Open Font License 1.1 (`pro/assets/fonts/OFL-BigShouldersDisplay.txt`) |
| IBM Plex Mono (body text, labels, terminal) | `pro/assets/fonts/IBMPlexMono-400.woff2`, `IBMPlexMono-600.woff2` | IBM Corp., Google Fonts https://fonts.google.com/specimen/IBM+Plex+Mono, self-hosted | SIL Open Font License 1.1 (`pro/assets/fonts/OFL-IBMPlexMono.txt`) |
| Chakra Petch, Black Ops One (still used by the 1.6.x splash and lobby fallbacks) | `../fonts/*.woff2` (repo root) | Google Fonts, now self-hosted instead of loaded from fonts.googleapis.com | SIL Open Font License 1.1 |

Original work (2.0): the Pandemonium Inc. front end (lit CSS set, film grain generated in code, scanlines, line icons), the synthesised UI sounds and boss warning sounds, the results screen and grade stamp, the credits roll, DMB Tech 1 1.4.0's post stack (bloom, colour grade, vignette, grain, chromatic aberration), wall-base AO / grime shader and the boss phase rules. No new third-party models, textures or music were added in 2.0.

Original work (2.0, DMB Tech 1 1.5.0): the arm cannon's four mode icons, collar glow and reconfigure animation, the radial mode selector, the click/clack, EMP charge and discharge, .50 Cal, overheat and vent sounds (all synthesised in code), the new explosion layers (fireball sprite and spark textures drawn on a canvas, shockwave rings, debris, embers, scorch, light flash), the shrine's blood-overcast sky, enemy call-out barks (on-screen text with a synthesised radio blip) and the checkpoint system. No new third-party assets.

## PRO 2.4: medical prisoners

The gowned, masked prisoner figure, cell bars, biometric scanner, ID badges and the access-terminal screen are original procedural work in `pro/rescue.js` and the front end. No new third-party models or textures. Gown tints reuse the same mesh.

## PRO 3.0.0-rc1 / rc2: prisoners, map, Pro Music

| Component | File | License | Source |
|---|---|---|---|
| Tone.js 14.8.49 (Pro Music engine, bundled locally) | `pro-game/music/vendor/Tone.js` | MIT | https://github.com/Tonejs/Tone.js · `vendor/TONE-LICENSE.txt` |
| Orbitron (Pro Music display type) | `pro-game/music/fonts/Orbitron-Variable.ttf` | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Orbitron · `fonts/OFL-Orbitron.txt` |
| Prisoner bodies and rigs (Casual 2, Worker, female Casual, female Worker) | `pro/assets/prisoners/*.glb` | CC0 1.0 | Quaternius Ultimate Modular Men / Women, https://quaternius.com/packs/ultimatemodularcharacters.html · https://quaternius.com/packs/ultimatemodularwomen.html. GLB mirrors: Papyszoo CC0-Public-Domain-Models. Recoloured to gown fabric; Idle / Walk kept. Notes: `pro/assets/prisoners/SOURCE.txt`. |
| Masks, wristbands, electrodes, glass cells, signs, map icons, therapy-ward fixtures | `pro/prisoner.js`, `pro/rescue.js`, `pro/map.js` | Original work | — |
| Pro Music player UI and PWA shell | `pro-game/music/` | Original work | — |

User-added tracks stay in the browser's IndexedDB and are never uploaded. Built-in soundtrack licences are unchanged (see PRO campaign music above). No new third-party 3D models.

## PRO 2.3: PBR textures, HDRI, visual kit

| Asset | File | Author and source | License |
|---|---|---|---|
| Concrete016 colour / normal / roughness / AO | `pro/assets/pbr/concrete_*` | **ambientCG** (Lennart Demes), https://ambientcg.com/view?id=Concrete016 | CC0 1.0 |
| Bricks085 | `pro/assets/pbr/brick_*` | ambientCG, https://ambientcg.com/view?id=Bricks085 | CC0 1.0 |
| Metal021 (rusted steel) | `pro/assets/pbr/metal_*` | ambientCG, https://ambientcg.com/view?id=Metal021 | CC0 1.0 |
| Metal032 (steel) | `pro/assets/pbr/steel_*` | ambientCG, https://ambientcg.com/view?id=Metal032 | CC0 1.0 |
| Marble006 / Marble012 (albedo pulled to mid-grey veined stone) | `pro/assets/pbr/marble_*`, `marble_pale_*` | ambientCG, https://ambientcg.com/view?id=Marble006 · https://ambientcg.com/view?id=Marble012 | CC0 1.0 |
| Tiles036 | `pro/assets/pbr/tile_*` | ambientCG, https://ambientcg.com/view?id=Tiles036 | CC0 1.0 |
| Asphalt010 | `pro/assets/pbr/asphalt_*` | ambientCG, https://ambientcg.com/view?id=Asphalt010 | CC0 1.0 |
| WoodFloor043 | `pro/assets/pbr/wood_*` | ambientCG, https://ambientcg.com/view?id=WoodFloor043 | CC0 1.0 |
| Machine Shop 02 HDRI (High only) | `pro/assets/pbr/env_shop_1k.hdr` | **Poly Haven**, https://polyhaven.com/a/machine_shop_02 | CC0 1.0 |

Maps were resized and re-encoded to WebP (256 / 512 / 1024). Marble012 and Tiles036 / WoodFloor043 albedos were tinted to sit in the Pandemonium palette. Wall trim, pipes, vents, impact debris, bullet-hole decals and the richer poster atlas are original procedural work. Full notes: `pro/assets/pbr/SOURCE.txt`.

## PRO 2.2: wall dressing

Procedural posters, surveillance notices and resistance graffiti (`pro/dress.js`). Drawn on a canvas atlas at run time. No third-party image files. All slogans are fictional Pandemonium Inc. / in-world text. Floor paper scraps are the same procedural work.

## PRO 2.1: facility PA voice

- "Warning. Intruder detected in the server room." and "Server room secure. Alarm reset." (pro/assets/vo/pa_intruder.mp3, pa_clear.mp3): generated with Piper TTS (MIT, https://github.com/rhasspy/piper), voice en_US "kristin" (medium), https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/kristin/medium. Its model card lists the dataset as LibriVox recordings, licence: public domain. Filtered (band-pass, light echo) to sound like a PA.
- Siren: synthesised at run time (Web Audio). Beacon, light cones and floor pools: procedural.
