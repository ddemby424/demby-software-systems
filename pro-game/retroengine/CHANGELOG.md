# Changelog

## Pro 3.0.0-rc2 (2027-01-02): rigged prisoners and a sci-fi Pro Music deck

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Pro **3.0.0-rc2** on DMB Tech 1 **1.5.4**. Polish round on the rc1 branch. Maps, collision, 8-player co-op / deathmatch, save slots, rescues, cell locking and the map legend stay in place.

- **Prisoners.** Quaternius Ultimate Modular Men / Women (CC0) replace the procedural block figures. Four variants (two male, two female). Hospital-gown fabric, surgical masks, wristband IDs, paper slippers, electrode patches. Idle / Walk clips plus cower, pace, bang, follow and escape. Matte materials, capped emissive, fresnel rim so bright labs do not wash them out.
- **Phone legend.** On small screens the legend starts collapsed and sits above the touch controls so it does not cover the cell.
- **Pro Music.** Shared deck redesign: glass panels, radial analyser visualizer, spinning disc, rotary knobs, EQ curve, PRO BASS surge toggle, SVG transport, playlist drag-reorder and drop zone, Orbitron (OFL). Overlay pauses the visualizer when closed.
- **Suit and cannon.** Existing meshes only. Dark gunmetal (metalness 0.8, roughness 0.35), cyan and violet seam trim, cyan sergeant chevrons. Cannon barrel lights pulse and shift colour by mode (Pulse cyan, Rockets orange, EMP violet, .50 cal white). First-person arm is closed with a dark bore and wrist cap, double-sided, and drawn after the world so walls do not cut through it.
- **Ion Wave Burst.** Charge meter fills in 90 s; kills add 2%, boss hits add 4%. Q, gamepad button 3, or the WAVE touch button. Lasts 10 s at 2x damage and 4x radius, with a small splash on Pulse and .50 cal. Numbers are in campaign.json `ionWave`.
- **Emergency Ion Wave Shield.** Separate meter fills in 60 s. C (E is USE, F is the flashlight), gamepad button 2, or the SHIELD touch button. Restores 15% max health and adds a 15% shield layer that absorbs damage first and decays after 15 s unused.
- **Ion powers in multiplayer.** Each player has their own meters. Co-op syncs the burst and shield FX. Deathmatch leaves both powers off. Meters reset at chapter start and are not saved.
- **Gyro Aim.** Off by default. Options can turn it on for touch devices. The gyro module loads only then, and a missing or bad sensor turns it off with a "Gyro unavailable" note. Touch look keeps working.
- **High Scores.** Local bests per save slot and a Top 10 with a name prompt. No online leaderboard.
- **Cache-busting:** ?v=3.0.0-rc2, pro-files-3.0.0-rc2, version.json 3.0.0-rc2.

## Pro 3.0.0-rc1 (2027-01-02): map legend, rebuilt prisoners, lockable cells, Pro Music

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Pro **3.0.0-rc1** on DMB Tech 1 **1.5.4**. This is part 1 of the 3.0 release candidate. Maps, collision, 8-player co-op / deathmatch, save slots and required rescues stay in place. In-game intro and ending text are unchanged.

- **Map markers + legend.** Minimap and automap draw clear icons for you, teammates, enemies seen, the exit (sealed or open), prisoner cells (locked or freed), biometric terminals with clearance, badges / keycards, pickups, and stairs. **L** or the LEGEND chip toggles the panel.
- **Better prisoners.** Procedural humanoids with hospital gowns, surgical masks, proper proportions, colour / size variants, and idle animations (cower, pace, bang on the glass). Freed prisoners follow or walk for the exit.
- **Lockable glass cells.** Sliding glass doors and a lock lamp. USE unlocks with the biometric, frees the prisoner, then can lock the cell again. A locked cell stays locked until the biometric is used again. Co-op syncs lock on the existing `fx:r` tags.
- **Signage and therapy wards.** CELL BLOCK, numbered cells, arrows, biohazard / medical-experiment signs. Bright lab and marble rooms stay bright and are signed as Light Desensitization Therapy wards, with clinical fixtures and a flavor line on entry.
- **Pro Music.** Options and pause open the shared player (Tone.js, MIT, bundled). Built-in soundtrack, user tracks in IndexedDB only, transport, 10-band EQ, PRO BASS, spectrum. Standalone PWA at `/pro/music/`.
- **Story bible draft.** `docs/pro3-story-bible.md` for Darcy to approve. Canon stays as in `campaign.json`. Invented beats are marked `[PROPOSED]`.
- **Cache-busting:** ?v=3.0.0-rc1 on every local import, pro-files-3.0.0-rc1 service worker, pro/version.json 3.0.0-rc1 / DMB Tech 1 1.5.4.

## Pro 2.4.0 (2027-01-02): medical prisoners, required rescues, access-terminal codes

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Pro **2.4.0** on DMB Tech 1 **1.5.4**. Maps, collision, marble lighting caps and the 8-player server are unchanged.

- **Medical prisoners.** Each chapter holds 3 or 4 test subjects in cells off the main path (Lab and the boss floors hold 4). They wear a hospital gown and a surgical mask: one simple procedural figure, re-tinted per subject, no face detail.
- **Biometric cells.** Each cell has a handprint / retina scanner. STAFF, SECURITY and BOSS PRINT clearance open higher locks. Every clearance a chapter needs is a guaranteed badge pickup in that chapter, so a floor cannot become unwinnable. Enemy drops and boss prints are extras. USE scans the lock, then frees the prisoner.
- **Required rescues.** The exit stays sealed until every prisoner on that floor is freed. Briefing and HUD show `Free the prisoners 1/3`. Walking onto a locked exit shows a reminder; the compass and maps mark the next prisoner or badge.
- **Rewards.** Freeing a prisoner always awards points. Some also give cannon ammo, a health-capacity bump, or the Bone suit colour. A toast names the reward.
- **Saves and menus.** Rescue counts are stored per save slot and shown on chapter select (`Prisoners 2/3`) and the results screen.
- **Co-op.** Any player can free a prisoner; it counts for the team. Badge, unlock and free ride the existing `fx:` shot tags. Versus ignores prisoners.
- **Access terminal.** The front-menu chip opens an in-world terminal. A valid code unlocks options on the current save slot. The first option opens every floor in Chapter select. Unlocks can be turned off. Wrong codes show ACCESS DENIED. Codes are not printed in the UI. A skipped floor still requires that chapter's prisoner rescues.
- **Cache-busting:** ?v=2.4.0 on every local import, pro-files-2.4.0 service worker (pre-caches rescue.js), pro/version.json 2.4.0 / DMB Tech 1 1.5.4.

## Pro 2.3.0 (2027-01-02): modern visual rebuild, impact debris, three save slots

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Pro **2.3.0** on DMB Tech 1 **1.5.4**. Maps, collision, co-op and the 8-player server are unchanged.

- **PBR materials.** CC0 ambientCG sets (concrete, brick, rusted metal, steel, marble, tile, asphalt, wood) with colour, normal, roughness and, on High, AO. WebP with mips. Low / phone Auto load 256 colour+normal; High loads 1024. Each chapter lazy-loads only the families its walls and floors use. Painted signs, hazard stripes, doors and water stay procedural so the facility still reads as Pandemonium Inc.
- **Lighting.** PMREM environment (canvas on Low / Auto, Poly Haven Machine Shop 02 HDRI on High), ACES kept, High-only sun shadows, cheap additive light shafts, existing bloom / wall AO / per-chapter fog.
- **Wall kit.** Instanced trim, pipes, cables, vents and visual crates. Nothing is solid, so corridors and pathing stay as drawn.
- **Posters.** The 2.2 atlas is redrawn at 1024 with a printed figure, stamp and spray bloom. Fictional slogans only.
- **Impact feedback.** Client-side only: material debris (concrete chunks, metal sparks, marble shards, wood splinters), dust, fading bullet holes / scorch, blast shake. Visual crates can be knocked. Caps drop on Low / phone Auto. Relay traffic is unchanged.
- **Save slots.** New Game and Continue pick one of three slots. Each stores chapter, cleared list, latest checkpoint, score, ammo, keys, difficulty and suit colour, and shows chapter, play time, date and a small thumbnail. The old single save moves into Slot 1. Overwrite and delete ask first.
- **Marble brightness, every marble map.** The shrine, Catacomb Relay and Executive Floor all use marble. The stone albedo is now mid-grey veined marble, not near-white. Exposure, ambient, sun, body light and fixtures are capped on every quality tier. Marble materials clamp their own output, so a phone Auto path that drops the post stack still cannot clip to white. When Auto sheds the post stack, the tighter Low exposure cap is applied again. Bloom and grade gain are capped on marble chapters. The service worker registers as `sw.js?v=2.3.0` with `updateViaCache: 'none'`, campaign.json is fetched with the version, and a newer version.json forces an update reload so an installed app does not keep an old copy.
- **Download budget.** 2.2 first load was code + maps + models (no photo textures). 2.3 adds about 40 KB of Low maps for the Lab, about 0.3 MB at Medium, and about 2.9 MB of High maps plus a 1.7 MB HDRI only on High. Phone Auto never fetches the HDRI.
- **Cache-busting:** ?v=2.3.0 on every local import, pro-files-2.3.0 service worker (pre-caches look.js, kit.js, impact.js, saves.js), pro/version.json 2.3.0 / DMB Tech 1 1.5.4.

## Pro 2.2.0 (2027-01-02): shrine light, co-op respawn, no friendly fire, ranged AI, a sleeker hall

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Pro **2.2.0** on DMB Tech 1 **1.5.3**. Saves and .retro maps are unchanged.

- **Marble Shrine reads as lit stone.** The shrine map still has a lab sky, so the engine kept the white-lab fill even after the blood-sky swap. That fill is off now. Ambient, sun, body light, fixtures, exposure and marble albedo are lower, and Low / Auto (no post stack) pull exposure down one more notch. Desktop, phone, Low and Auto should show veined marble, not a white-out.
- **Co-op respawn stays in the match.** Dying and tapping Respawn no longer reloads the chapter. You come back in the same room, next to a living teammate, with the fight still going. Versus respawns on your pad without leaving the session.
- **No friendly fire in co-op.** Shots, melee, rockets, EMP and splash never hurt a teammate. A stray hit packet is ignored. Versus is unchanged.
- **AI opens fire from range.** Ranged enemies engage as soon as they have line of sight inside about 16 map units, after a difficulty-scaled reaction delay. Melee types still close in.
- **Sleeker, still dystopian.** Stronger material bump, a sharper muzzle flash and impact sparks, a thinner HUD and crosshair, glass menu panels, a cheap vignette, and short UI transitions. Auto still drops the post stack when the frame rate falls. No new texture downloads.
- **In-world wall dressing.** Procedural Pandemonium posters, surveillance notices and resistance graffiti, densest in the Lab, Lobby, Yard and Drains. Fictional slogans only. One 512 atlas, drawn in code.
- **Cache-busting:** ?v=2.2.0 on every local import, pro-files-2.2.0 service worker (pre-caches dress.js), pro/version.json 2.2.0 / DMB Tech 1 1.5.3.

## Pro 2.1.0 (2026-12-15): cheap fix round

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Pro **2.1.0** on DMB Tech 1 **1.5.2**. Every new engine option is opt-in; the editor's look and maps are unchanged and old .retro maps load as before.

- **No eyeball walkers left.** 2.0 swapped only some Heavy Walkers (robot_legs_gun.glb) for the Ballisticus Sentinel; 10 were left (Lab 4, Yard 1, Drains 2, Roof 1, Shrine 2). A new campaign.json "retire" table turns every Heavy Walker into a Sentinel in every chapter, single player and multiplayer, and a retired enemy that still turns up wears the Sentinel model. Count after the swap: 0 heavies, 28 sentinels across the ten chapters.
- **Marble Shrine blowout capped.** New engine option lighting.fixtureMax caps only the brightest fixtures (the shrine's strongest lights reached about 5x on near-white marble, worst on phones where Auto quality drops the post stack). Dimmer fixtures, the body light, exposure and the grade are unchanged, so the hall is not darker.
- **Server-room alarm (pro/atmos.js).** Walk into a server room (Ch 1 Lab, Ch 6 Catacomb Relay, Ch 7 Lobby; found from the server racks in each map) and a red ceiling beacon spins with its beam sweeping the walls, a quiet two-tone siren runs, nearby guards are alerted and the facility PA says "Warning. Intruder detected in the server room." Clear the room and the PA says "Server room secure. Alarm reset." One alarm per server wing per run; one extra light, none on Low quality.
- **Searchlights.** The Lab's yard (4), the Yard (3) and the Roof (3) get tall lamps whose beams sweep the ground: a soft light cone plus a bright pool on the floor, with real light from the two lamps nearest you (none on Low).
- **Lightning soldiers are blue-white.** The energy-demon look lost its violet: a dark electric-blue body, white-hot core, blue-white crackle, white / ice-blue / electric-blue arcs with a soft blue glow riding along each arc, and a blue-white flicker light.
- **Sleeker, cleaner look.** campaign.json "look": film grain 0.035 -> 0.01, edge colour fringing 0.006 -> 0.0015, a lighter vignette, a soft neutral wall-base shadow (wallAO "soft") instead of the brown grime band, and texture grime at half strength (engine option grime). Each chapter keeps its grade and mood.
- **Multiplayer.** Root cause of "stopped working": the dembysoftwaresystems.com relay gained an Origin allow-list in its Site v2 update (Dec 10, 2026) that does not include ddemby424.github.io, where Pro is served, so every Pro player is closed with 1008 "origin" and the lobby showed "Server offline". The game protocol itself still works end to end. The lobby now says "Server refused this site" with a clear line instead of "Server offline". The server needs a one-line allow-list change (not part of this build).
- **Marble colour.** Darcy approved the darker shrine marble. Only the Marble Shrine changes: marble_dark 0.34, marble_veined 0.32, marble_stained 0.20, marble_shrine 0.75, with roughness 0.85 on the shrine's own copies so the stone is more matte. Shared marble in other chapters is unchanged.
- **Room-code join.** The host sees the room code on the waiting screen and in a small ROOM badge. Join with a room code sits at the top of the Pro lobby. A code that has no room shows an error instead of starting a separate game.
- **No extra start screen.** Deploy on the briefing starts the chapter. The extra player-model screen is skipped.
- **Eight suit colours.** The Pro suit is kept, with four more colours: Violet, Orange, Cobalt and White.
- **Cache-busting:** ?v=2.1.0 on every local import, pro-files-2.1.0 service worker (pre-caches atmos.js and the PA lines), pro/version.json 2.1.0 / DMB Tech 1 1.5.2.

## Pro 2.0.0 (2026-12-05): Pandemonium Inc. art direction, a fair Minotaur, post-processing, results and credits

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Pro **2.0.0** is a standalone game built with DMB Tech 1 **1.5.1** and RetroEngine. The editor is unchanged apart from loading the new engine file (every DMB Tech 1 1.4.0 and 1.5.0 feature is opt-in; the only thing the editor gains is a "bloodsky" option in its sky list).

- **One arm cannon, four modes (DMB Tech 1 1.5.0).** The separate guns and the floating hammer/wrench are gone. Sgt. Protagonist carries one cannon that reconfigures with a click-clack, a roll-and-dip animation, a colour glow on its collar and a matching HUD chip with an icon. **PULSE** (cyan) never runs dry. **ROCKETS** (orange) do splash damage and take ammo from pickups. **EMP** (violet) charges for 0.3 s, then releases a short cone blast that stuns drones and lightning soldiers for about 3.6 s, shuts turrets down and barely hurts flesh (each enemy type has its own EMP factor in `campaign.json` → `cannon.emp`). **.50 CAL** (gold) fires fast, hits armoured enemies (sentinels, wardens, heavies, titans, turrets) for 1.9× damage, and builds heat: 34 shots in a row overheat it and lock it for 2.2 s with a vent hiss (only the .50 Cal shows OVERHEAT; other modes fire normally while it vents). Touch: the MODE button opens a radial dial (tap a wedge). Desktop: keys 1–4 or the mouse wheel. Out of ammo falls back to Pulse. Map pickups now feed the modes: shotgun, shell, rocket and LAW pickups become rocket packs (+2), rifles become .50 cal belts (+60), plasma and cells become EMP cells (+20); kills sometimes drop one. No inventory: modes are always there, only their ammo is collected. The Ch 1 field manual, the briefing and multiplayer (same cannon for every player) are updated.
- **No washed-out scenes.** The colour grade gains shadow gamma and highlight roll-off, every chapter's grade has more contrast and deeper shadows, and global ambient and exposure were rebalanced. The Marble Shrine (Ch 10) no longer uses the near-white lab light: a blood-overcast sky, low warm ambient, a dark ground bounce and a low raking sun make the marble read as veined stone with deep shadows. Its pale floor marble is swapped (`floorRetex` in `campaign.json`) for a new darker shrine stone with slab joints, bold dark veins and a few blood-red ones. Its average brightness dropped from about 89 to about 33–48 out of 255 (depending on screen size) with no clipped white.
- **Bigger explosions.** An orange-to-red fireball (fewer, deeper additive layers, so it never blooms to a white blob), thick dark grey-black smoke, a shockwave ring on the floor plus one facing the camera, tumbling debris, embers, a scorch mark, a capped warm light flash, and camera shake that fades with distance. Rocket heads are deep orange with a small nozzle flame and darker trail smoke. Everything is procedural. Sparks are thin additive streaks that fade (no more flat squares), particles right in front of the camera are hidden, and the full-screen red hurt flash is about half as strong so you can still see the fight.
- **Smarter enemies.** Soldiers break line of sight to nearby cover after they fire, then peek out (where there is no cover, they sprint sideways instead). Two soldiers that spot you together split up to flank. If you camp in one spot (9 / 6 / 4.5 s on Easy / Normal / Hard) they lob a frag (1 s flight, 24 damage on Normal, a cooldown of 16 / 10 / 7 s). Below 30% health they fall back to cover. They bark call-outs ("Contact!", "Flank him!", "Frag out!", "Fall back!") as on-screen text with a radio blip. Drones strafe. Every enemy flinches when hit and staggers on heavy hits. Tactics are off in multiplayer.
- **Mid-chapter checkpoints.** Each chapter saves a checkpoint at 40% and 75% of its kills, and again when the boss wakes. When you die, **Retry from checkpoint** puts you back there with your keys, ammo and score, at least 50 health, the fallen still down and pickups still taken. **Restart chapter** starts the chapter over. Checkpoints are campaign-only.
- **Round 3 fixes (DMB Tech 1 1.5.1).** The Catacomb Relay is readable now (more ambient and fixture light, thinner fog, gentler shadows; mean brightness 17 → 31 of 255) while keeping its candle-lit mood; no other chapter changed. Multiplayer: Pro now passes the room's tick and engine events through (the editor always did), so the Ready countdown reaches FIGHT! for the host too, and co-op kills, rockets and boss moves reach the other player; soldier tactics (cover, flanking, frags, retreat, call-outs) now run in co-op, and an enemy frag only hurts you, so enemies and barrels stay in sync across the room. The lobby no longer shows an "Open rooms" tab on narrow screens (join by room code; teammate arrows find each other in game). The blood-overcast sky is hidden from the editor's sky list. Auto quality now also switches the post stack off when even the lowest render scale can't hold the frame rate. Notes on selling (Meshy, Mixamo, CC BY credits) are in `MONETIZATION.md`.


- **Art direction.** One look everywhere: Pandemonium Inc. corporate horror. Near-black, bone white, hazard amber and one blood-red accent; self-hosted SIL OFL fonts (Big Shoulders Display + IBM Plex Mono; no Google Fonts requests). A new front end (`pro/front.js`, `pro/front.css`): poster-style title with the live 3D suit standing in a lit set (sodium light shaft, red emergency strobe, wet floor, hazard band), film grain, scanlines and a tasteful chromatic edge on the logo; numbered menu rows with crisp hover/press animations and synthesised relay-click sounds; one line-icon set.
- **New screens.** Chapter select (ten tiles: cleared ticks, best grade, locked floors open as you reach them or with a code), briefings (objective line, Ch 1 field manual, Easy / Normal / Hard), Options (difficulty, aim assist, master / music / effects volume, look sensitivity, invert look, head bob & shake, touch button size, left-handed touch layout, Auto / Low / High quality, FPS counter), the Access terminal for chapter codes (YARDRUN … MARBLEOX unchanged), a results screen after every chapter (time, kills, accuracy, score, grade S–D with a stamped grade, best grade saved), the broadcast ending and a credits roll. The pause, settings, death and victory menus, the HUD, the touch controls, the install sheet and the multiplayer lobby use the same palette and type.
- **Boss balance.** The Minotaur: 3000 HP (was 3600) and no per-chapter damage ramp (new `toughness.bossDmg`). On Normal a fireball hits 14, a cleave 24, the bull charge 22, a slam ring 10 (1.6.7: 33 / 55 / 43 / 24). Longer wind-ups (0.85 / 0.8 / 1.1 s) with a glowing chest and a rising warning sound. Three phases (fireballs + cleave → adds charge and slam rings below 66% → three-fireball fan and faster cadence below 33%); each phase change knocks him reeling for 2 s and drops a medkit near you. Every 12% of his HP he reels for 1.3 s (at most every 5 s) with his core exposed: 1.5× damage, "CORE EXPOSED" callout. The Wardens (Ch 1 and Ch 9): 600 HP, 14 damage per rocket, 2.2 s cadence.
- **Modern feel (DMB Tech 1 1.4.0).** Opt-in post stack: bloom on emissives, muzzle flashes and energy shots, ACES (unchanged), per-chapter colour grade, vignette, light film grain, a touch of edge chromatic aberration and a red hurt pulse; off on Low quality. Wall-base ambient occlusion with a grime band, hit-stop on kills and boss staggers, per-chapter fog tint. Every chapter has its own mood (Lab cold, Yard sodium, Drains sick green, Factory furnace, Roof night blue, Catacombs candle, Lobby flat daylight, Bullpen fluorescent, Executive warm wood, Shrine bleached marble with blood shadows).
- **Fixes.** A chapter's own lighting (and now its grade) also applies when you continue into it with "Next level" (chapters 7–10 used to keep the previous chapter's lighting). The shrine no longer washes out to white.
- **Hooks.** A disabled "Support the developer" slot in the credits (`campaign.json` → `support`), and `MONETIZATION.md` with options for a solo developer. Nothing is set up.
- **Cache-busting:** every local import carries `?v=2.0.0`, the service worker uses `pro-files-2.0.0` and pre-caches the new front end and fonts, `pro/version.json` reports 2.0.0 / DMB Tech 1 1.4.0.

## 1.6.7 (2026-11-29): standalone Pro, a metallic suit, steel drones, lightning soldiers, in-game multiplayer

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Pro is a standalone game built with DMB Tech 1 **1.3.7** and RetroEngine **1.6.7**. The editor is RetroEngine **1.6.7**, on the same engine. Pro has its own title, menus, saves and URL, and does not open the editor.

- **Pro is its own game.** Title → menu → play, with **Quit to Title** on the pause menu. Multiplayer opens inside Pro (`pro/index.html`) and no longer jumps into the RetroEngine editor. Bookmarks of `index.html?mode=pro#multiplayer` redirect to Pro. Continue, New Game, Chapter Select (chapters 1–10, with a tick on cleared chapters) and per-chapter saves (save format v3: current chapter, cleared list, farthest reached, last multiplayer prefs) work in both single-player and multiplayer.
- **Sgt. Protagonist's suit.** The Mixamo rifle-aim idle was bunching the cannon into the chest, opening a gap in the waist and lumping the helmet. The title, story cards and multiplayer avatars now stand in the clean rest pose, with a procedural breathe/stride. The glow look is gone: the armour is a **solid, vibrant, reflective** metal (MeshPhysicalMaterial, clearcoat PBR) in Cyan, Crimson, Gold or Emerald.
- **Steel drones.** The round Dystopia drones use a small CC0 scratched-steel PBR set (ambientCG Metal032: color, roughness, metalness).
- **Lightning soldiers.** Stock silhouette soldiers (the zap-firing grunts) are energy demons: a deep electric-blue/violet body, a white-hot core, an animated crackle across the mesh, brighter branching arcs, a fresnel rim and a blue point light, on the existing SWAT rig.
- **Multiplayer polish.** The campaign dash button and Pro HUD are in multiplayer too. 1–4 players (co-op can start solo vs AI). Join a friend with the short **room code** the `/ws` relay already issues (the public room list is hidden in Pro; no server changes). Host, join, player cap, chapter pick and ready-up all use **Pro-styled menus** inside `pro/` (Pro’s own lobby sheet — not the RetroEngine lobby page or its styling). In a match, **teammate arrows** (like the exit arrow, with a name and suit colour) help you find each other. A small **text chat** with touch preset phrases rides on the existing `shot` messages (HTML escaped, 80-character cap). Voice chat is out of scope for now; a later WebRTC data/media channel could sit beside the relay without replacing it.
- **Chapter codes.** One hashed skip code per chapter 2–10, entered from the title menu, jumps straight to that chapter like an old-school password. Codes are stored as SHA-256 hashes in the JS (no plaintext).
- **Cache-busting:** every page, stylesheet and local module import carries `?v=1.6.7`, the service worker uses `pro-files-1.6.7`, and `pro/version.json` reports 1.6.7 / DMB Tech 1 1.3.7.
- Everything from 1.6.6 is unchanged: the ten chapters, office floors, security guards, props and the shuffled soundtrack.


## 1.6.6 (2026-11-28): ten chapters with three office floors, rifle-armed security guards, set-dressing props, a bigger shuffled soundtrack

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.6.6**), powered by DMB Tech 1 **1.3.6**.

- **Ten chapters.** Three new office floors sit between the Catacomb Relay and the shrine: **7 · The Lobby** (find the red keycard in the server room), **8 · The Bullpen** (an open-plan cubicle farm: clear every security guard to unlock the lift) and **9 · The Executive Floor** (red keycard from the east offices, then kill the Warden who holds the boardroom lift). **The Marble Shrine and the Minotaur are now Chapter 10, the finale.** The maps are 56×40, 64×44 and 64×48 cells (`maps/tower-lobby.retro`, `tower-bullpen.retro`, `tower-executive.retro`), built from the same `Map` builder as the trial pack, and every exit, key and pickup is flood-fill checked. Floors are polished tile, wood and dark marble with cubicles, reception counters, benches, vending machines and boardroom tables. Enemies are the new guards plus the existing Dystopia drones (`ddrone`, same `bot_drone.glb`), and from Chapter 8 sentinels, troopers and the Warden. Difficulty keeps ramping per chapter (the existing 1.6.4 ramp now runs over ten chapters).
- **Saves keep working.** Progress is stored by map name (the 1.6.1 format), so an older save still opens the chapter it was on (an old Chapter 7 save now opens Chapter 10). Chapter Select lists all ten.
- **Security guards (new enemy, `guard`).** A rigged human in a navy security uniform (Quaternius SWAT rig, CC0) holding a **semi-auto rifle** (Quaternius Sci-Fi Essentials Kit sniper-style rifle, CC0) in both hands, with Mixamo rifle idle / run / fire / die clips and the SWAT hit-react. He **patrols** a short beat (walks, stops, turns round), and the moment he sees or hears you he **aims and fires 3-round semi-auto bursts** (each shot re-kicks the fire clip, with a muzzle flash at the rifle tip, a tracer and a rifle crack), then dies when shot. 70 HP, skinned with `SkeletonUtils.clone` like every other rigged enemy (`pro/assets/pro_guard.glb`, 1.79 MB). 3 in The Lab, 3 in The Yard, 1 in The Drains, 3 in The Factory, 3 in The Roof, and 6 / 8 / 9 on the office floors.
- **DMB Tech 1 1.3.6 engine options** (all optional, off by default): enemy `burst` / `burstGap` (semi-auto bursts), `patrol` / `patrolSpeed` (walk a beat while idle), `sfx` (the shot sound), a `bullet` projectile (small yellow tracer shot), and `opts.musicShuffle` (below).
- **Props through the chapters.** Eight CC0 low-poly props (benches, reception counters, cabinets, two vending machines, chairs, footlockers, tarp crates; 640 KB in total) are placed in chapters 1 to 9. Props in chapters 1 to 6 sit on flat floor next to walls and never in a corridor or doorway (a flood fill checks that every route stays open), so no path is blocked. They are registered at runtime in Pro only: the editor's prop palette is unchanged.
- **Soundtrack.** Darcy's three songs (Old School Flavor, Bass Angel, Jungle Slap) stay, but they are now flagged `rare` and **play about once in every 4 to 5 tracks**. Ten gritty CC0 / CC BY tracks join them (trap, hip-hop, industrial and dark cyberpunk). A shuffle (`opts.musicShuffle`) deals from shuffled decks, never plays the same track twice in a row and keeps its place from chapter to chapter. Chapters 1 to 6 no longer have a fixed track, so the shuffle plays; the fights still have their own music: the Chapter 1 Warden (Volatile Reaction), the Chapter 4 Warden (**Bass Angel**), the Chapter 9 Warden (Industrial Revolution) and the Minotaur (**Jungle Slap**). Credits for every track are in the music player and in `CREDITS.md`.
- **Office floors look pass.** Chapters 7–9 use dark office-panel walls, a dirty carpet floor and a drop-ceiling (tile + some fluorescent panels). Beige counters and cabinets are tinted darker. Extra desk / terminal / chair rows fill the emptier rooms (especially the Chapter 9 atrium). A per-chapter lighting trim keeps the campaign brightness boost from washing them out. Paths were re-checked, including solid props in 1-wide corridors.
- **Cache-busting:** every page, stylesheet and local module import carries `?v=1.6.6`, the service worker uses `pro-files-1.6.6`, and `pro/version.json` reports 1.6.6.
- Everything from 1.6.5 is unchanged: the Mixamo-rigged models, the Minotaur and his wake-up, the tougher campaign and the update check.

## 1.6.5 (2026-11-27): Mixamo-rigged models with real skeletal animation, a Minotaur who wakes when you come close

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.6.5**), powered by DMB Tech 1 **1.3.5**.

- **Rigged, animated models.** Pro's suit, the sentinel / Warden, the twin-cannon trooper and the Minotaur now carry a Mixamo skeleton (22 joints, clean weights, fused weapons bound to the forearm / hand) and baked clips, with every PBR texture kept:
  - suit, sentinel and trooper: **idle / run / attack / die** (Mixamo rifle set, gun arm aimed forward);
  - the Minotaur: **idle / run / attack / roar / die** (Mixamo mutant set).
  The GLBs stay uncompressed (no Draco): suit 2.48 MB, sentinel 1.66 MB, trooper 1.59 MB, Minotaur 1.66 MB.
- **AnimationMixer in the engine (DMB Tech 1 1.3.5).** Every skinned model is cloned with `SkeletonUtils` and gets its own mixer: enemies, the Minotaur, remote multiplayer suits and the 3D preview. Clips crossfade (0.3 s): idle, run (scaled by real speed), attack (re-triggered on every shot), roar and die (play once and hold). Each unit starts at a random point in its idle clip. On skinned models the procedural bob, sway and breathing are toned down to a light touch, so they no longer fight the skeleton. The 1.6.4 armour flare during a wind-up is fainter too, because the clip already shows the wind-up. Non-skinned enemies (drones, turrets, the editor's models) are unchanged. Muzzle flashes, lightning, the Minotaur's eyes and chest flare, and the preview's cannon charge are pinned to the moving bones.
- **Chapter 7: the Minotaur wakes up.** Before, he stayed seated until every minion was dead, so he was easy to miss. Now he rises when you come within about 25 m (14 units) of the throne, step onto the dais, or hit him from anywhere, or when the minions are all gone. While he sits, a dimmed **MINOTAUR · DORMANT ON HIS THRONE** bar shows and his eyes pulse slowly. He is now 2.8 units tall (about 4.9 m) and towers over the 1.95-unit statues. His dark armour is drawn without fog and with a softer rim light, so it stays crisp against the white marble. When he wakes he roars, rises and turns to face you.
- **Cache-busting:** every page, stylesheet and local module import carries `?v=1.6.5`, the service worker uses `pro-files-1.6.5`, and `pro/version.json` reports 1.6.5.
- Everything from 1.6.4 is unchanged: the tougher campaign, the boss move set, the brighter lighting and the update check.

## 1.6.4 (2026-11-26): tougher campaign, a 4× Minotaur with boss animations, brighter lighting, live update check

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.6.4**), powered by DMB Tech 1 **1.3.4**.

- **Tougher campaign** (Pro only, new engine option `opts.toughness`, set in `campaign.json`). On top of the player's difficulty setting, enemies get 1.3× HP, 1.25× damage, fire 20% more often, react 35% faster, move 10% faster, flank more, and their shots fly 15% faster. Each chapter adds a little more, up to about 1.5× HP and 1.43× damage in chapter 7. The safe GET READY window at each chapter start is unchanged.
- **The Minotaur, 4× stronger:** 3600 HP (was 900), harder fireballs (22) and cleaves (36), faster, with a shorter cooldown and more frequent warps. New attacks and animations (engine 1.3.4, `opts.lively`):
  - glowing eyes and a chest flare that burn brighter before every attack;
  - a **roar** (he rears back and shudders) into a head-down **bull charge** that knocks you back and crashes into walls;
  - a deep rear-up **cleave** that lunges forward and **slams a shockwave ring** across the floor (jump or dash it);
  - he **staggers** after every 7% of his HP;
  - below half HP he throws **three fireballs at once**;
  - a 2.6-second **death collapse**: he reels back, his knees buckle and he crashes forward with a shake and a dust ring.
- **Brighter lighting** in all 7 chapters (new engine option `opts.lighting`, multipliers on each map's own light, so every chapter keeps its mood): ambient ×1.9, floor/wall bounce +0.18, moonlight ×1.4, the light around you ×2 reaching 1.8× as far, room fixtures ×1.35 reaching 1.35× as far, exposure ×1.15, glowing panels / strips ×1.4, and fog 30% thinner with its colour lifted a touch, so corridors no longer fade to black. A chapter can tune its own (`levels[i].lighting`): the white marble shrine (chapter 7) keeps its own daylight and only gets the fixture / glow boost, so it never washes out. Measured on screen: chapter 1 about 2.4× brighter, the chapter 6 corridors about 2×.
- **Download / Install App checks for the latest version.** The sheet fetches `pro/version.json?t=…` (no-store, and the service worker never caches it) and asks the service worker to look for a new `sw.js`. It then shows **Up to date · v1.6.4** or **Update available · vX (you have v1.6.4)**. **Update now** lets the new service worker take over, deletes older Pro caches and reloads the page as `?v=<latest>`. With no connection it says so and keeps playing the saved copy.
- **Fixes:** the frame timer could run backwards for a few frames after a chapter started on a slow device (`begin()` stamped the clock after the frame had begun), which built up a fake orange explosion glow and a red hurt vignette over the first seconds of a chapter; the step is now never negative. The Minotaur's charge can start from 3 m (warps that land him right at the old 3.4 m minimum never charged).
- **Cache-busting:** every page, stylesheet and local module import carries `?v=1.6.4`.

## 1.6.3 (2026-11-26): install button, lively enemies, crackling lightning, safe starts, points / score, Pro multiplayer, visor HUD

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.6.3**), powered by DMB Tech 1 **1.3.3**.

- **Download / Install App, always there.** A chip on Pro's splash (top-right, before anything loads), a button on the title card, and one in the pause menu. If the browser offered its install dialog, one tap opens it; otherwise a clean sheet shows this browser's 1-tap steps ("Install to Home Screen") and an **offline-ready** badge. The service worker (`pro-files-1.6.3`) now saves the game code at install and every map, model and texture as it loads (network first, so updates always win): after one online session the installed app plays offline.
- **Multiplayer from Pro's title screen.** Opens RetroEngine's lobby with Pro's preset (`index.html?mode=pro#multiplayer`): Sgt. Protagonist's suit in **4 colours** (Cyan, Crimson, Gold, Emerald) on the 3D turntable, Pro's 7 chapters as maps, and a mode toggle:
  - **Player vs Player** (as before);
  - **2 Players vs AI** (co-op, 2-player rooms): both players fight the chapter's enemies and bosses together. Hits on enemies are shared over the relay (a kill on one screen is a kill on both), the host drives the boss, and players never damage each other.
  The suit colour rides in the player's model id, so everyone sees your colour in the lobby and in game. The mode rides in the room name (`[CO-OP] …` / `[PVP] …`, shown as a badge), so the existing relay at `dembysoftwaresystems.com/ws` needs no change. Back returns to Pro. The editor's own lobby is unchanged.
- **No cardboard cut-outs.** Every enemy type (soldiers, troopers, drones, heavy walkers, turrets, sentinels, the Warden, the Minotaur) is procedurally animated: a stride bob and hip sway that follow its real speed, banking and pitching hover units, a heavy stomp for walkers, a sentry sweep for turrets, breathing and a slow look-around when idle, a charge-up lean with a glowing muzzle, then a recoil kick, flash and torso twist on every shot, and a flinch when hit. Turning is eased with a top turn rate (no snapping), movement is smoothed (no sliding), mobile enemies sidestep while winding up, and a chaser that gets stuck wanders to a new angle instead of freezing.
- **Crackling blue lightning.** Soldiers' zaps are a jagged multi-segment bolt (midpoint displacement) with a white-hot core, blue glow and a wide halo, side forks, and electric spark arcs at the muzzle and the impact; it re-jags and flickers every frame. Soldiers crackle at the muzzle while they charge.
- **Safe "get ready" start.** Each chapter starts in a staging spot no enemy can see: anyone who could see the start is moved out of sight (the search walks through doors to the next room), with a 4-second GET READY window where nothing can hurt you. Moving or firing ends it early.
- **Points / score** (Pro, `opts.pack`): points for kills (by tier, bosses most), pickups and chapter clears, on the HUD (with +N pops) and every chapter summary, carried between chapters.
  - Pro plays **points only**: no health regeneration, no armor rebuild and no inventory Pack (`campaign.json` `pack: { inventory: false, regen: false }`).
  - The engine keeps those as opt-in switches (`inventory: true` adds the Pack, Suit Rebuild and item drops; `regen: true` adds health regen); the editor's games are unchanged.
- **Modern menus and a helmet-visor HUD.** Pro's cards, pause, music player, chapter summary, death and victory screens and the install sheet use the lobby's graphite-glass style (1px hairlines, frosted backing). The HUD and touch controls get thin translucent cyan visor glow edges and a faint visor frame, light enough never to block the view.
- **Fixes:** PvP hits now land (the engine handle was missing `damagePlayer`, so other players' shots never hurt you); survival events reached the host twice; on phones the touch look-zone covered the top HUD buttons (pause, light, fullscreen), so taps on them did nothing.
- **Cache-busting.** Every page, stylesheet and local module import carries `?v=1.6.3`.

## 1.6.2 (2026-11-26): life-sized enemies, the Warden's shooting animation, enemy powers, and Darcy's boss music

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.6.2**), powered by DMB Tech 1 **1.3.2**.

- **Enemies fit the rooms.** Wall and ceiling heights were measured in every chapter (ceilings are 1.55–1.9 units; the Shrine is open sky). With 1 unit ≈ 1.76 m (a 1.7 ceiling ≈ 3 m):
  - the Warden is about 2.2 m and clears the Lab ceiling with room to spare;
  - Ballisticus sentinels are about 1.8 m;
  - twin-cannon troopers are about 1.75 m with a lower, gentler hover;
  - Dystopia drones are about 0.75 m;
  - the Minotaur is about 3.1 m, towering over his throne (the Shrine is open sky, so there is no ceiling to hit). He now stops about 2.3 units away (new `closeR`, with `meleeR` 2.4 so his long arms still reach), so his horns stay on screen below the HUD when he walks up to you.
- **The Warden and sentinels shoot properly** (procedural, no new animation files): they lean forward while a glow charges at the muzzle, then kick back with a fiery flash, a muzzle light and a tracer, and settle again. They breathe when idle and flinch when hit. The flash reuses the existing explosion light, so no light is added.
- **Enemy powers:**
  - Grunts fire **blue lightning** (a jagged bolt with a zap sound). The aim locks when they wind up, so strafing dodges it.
  - Turrets fire crisp **red/orange lasers** with a zip sound.
  - Heavy and titan walkers send out a random **radial floor shockwave** that glows as it spreads. It hurts only if you are on the ground: jump or dash over it.
- **Handedness.** Pro's right-arm cannon stays on the right; every other weapon is now held in the left hand (mirrored view model, muzzle and shell ejection).
- **Minimap is the map button.** The lower-left touch MAP button and the top-row map button are gone. Tap or click the top-right minimap to open the full map; tap again or press M to close it.
- **Music by Darcy D. Demby (DembySoftwareSystems):**
  - **Old School Flavor** replaces the old track on chapters 1, 3 and 5.
  - **Bass Angel** crossfades in when you meet a boss (the Warden, titans) in chapters 1–6, and a toast names the track. Chapter 7 keeps **Jungle Slap**.
  - The music player lists Bass Angel, Old School Flavor and Jungle Slap.
- **No 404s.** The optional community-prop drop-in (`pro_prop.glb`) is disabled in `campaign.json`, so it is no longer requested.
- **Cache-busting.** Every page, stylesheet and local module import carries `?v=1.6.2`; the Pro service worker cache is `pro-shell-1.6.2`.

## 1.6.1 (2026-11-26): fixes from Darcy's Fold play-test, a fresh multiplayer lobby, and lighting

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.6.1**), powered by DMB Tech 1 **1.3.1**.

- **Pro starts on Chapter 1 again.** A 1.5.x/1.6.0 save stored a bare chapter number. When the campaign grew from 4 to 7 chapters, the old "level 2" (the Factory) became chapter 3 (The Drains), so an old save dropped you mid-campaign. Saves now go under a new key (`retroengine.pro.campaign.v2`) as `{ version: 2, slug, done }`, where the slug is the chapter's map name. A re-ordered campaign can't point at the wrong chapter any more. Anything that isn't a version-2 save starts fresh on Chapter 1, and the old key is deleted.
- **Pro's title card** now opens with a two-way choice:
  - **Play Online** plays in the browser and continues your save if you have one. Otherwise it starts Chapter 1.
  - **Download / Install App** opens the browser's one-tap install dialog (`beforeinstallprompt`) on Chrome, Edge and Android. On Safari/iOS, Firefox, or after the dialog was turned down, it shows a two-line tip with the exact steps for that browser instead, for example Share → Add to Home Screen. The button is hidden when Pro already runs as an installed app.
  - **Chapter Select** is a dropdown for chapters 1–7 with a Play chapter button. Next to it is **Start Chapter 1**.
- **Pro is installable.** `pro/sw.js` is a tiny service worker that only makes the install work: every request still goes to the network, so the game can't get stuck on an old version. Only the page itself is kept, as an offline fallback. The manifest gained `id` and `display_override`.
- **Multiplayer lobby redesign** (`mp/lobby.css`, `mp/lobby.js`, `mp/avatar-picker.js`). It uses flat graphite surfaces, hairline dividers, Inter or the system font, mixed-case titles and white primary buttons, with no neon outlines and no uppercase monospace labels.
  - **Play** pane: a live 3D preview of your character with the miniature grid under it. Next to them are your name, a **Character** dropdown that shows the miniatures, and **New room** (room name, **Map** dropdown, Create room).
  - **Open rooms** pane: clean rows with players and a Join button.
  - Wide screens show both panes side by side. Phones get **Play | Open rooms** tabs. On the Fold, folded or open and upright or sideways, the miniatures, preview and dropdowns are all on screen without scrolling.
  - Thumbnail and model paths now resolve from the picker's own file, so they load from any page. They load eagerly, and the preview shows the miniature at once, then fades in the 3D model.
  - Socket errors only change the status dot. They no longer print "WebSocket error" under Create.
- **Cache-busting.** Every page, stylesheet and local module import carries `?v=1.6.1`, so a phone that cached 1.5.1/1.6.0 files fetches the new ones.
- **Lighting (DMB Tech 1 1.3.1, phone-friendly, no shadow maps):**
  - **Contact shadows.** Each enemy gets a soft dark disc on the floor (one shared 64 px texture on a flat quad). Hovering troopers and drones get a wider, fainter one that fades with height. Corpses lose it after a few seconds.
  - **Corner shading.** Inner wall-to-wall corners now darken, as well as the floor-to-wall and ceiling-to-wall bands. This uses the same wall-occupancy texture as before, with one extra texture read per wall pixel.
  - **Shot lighting.** Firing lights the room in front of you (cyan for Pro's ring cannon) and the cannon itself. Between explosions, the explosion light becomes a travelling light: it follows the nearest glowing shot (cyan rings, crimson rings, plasma, rockets), or flickers orange under the nearest thruster when nothing is in the air. No light is added, so it works on every quality tier at no extra per-pixel cost, and the light count never changes mid-level, so there are no shader recompiles.
  - **Enemy models.** Besides the cool rim light, enemies now get a soft overhead key light and a fake glint on armor plates. These are done in the shader, with no extra lights or env maps. A real environment map halved the frame rate in testing, so it was left out.

## 1.6.0 (2026-11-26): Pro grows to seven chapters, with new enemies and a new boss

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.6.0**), powered by DMB Tech 1 **1.3.0**.

- **Sgt. chevrons on Pro's suit.** Both shoulder plates now carry classic three-stripe sergeant chevrons in glowing ion blue, the same blue as his visor and cannon charge. They are real geometry fitted to the armor (`pro/assets/pro_suit.glb`, now 31,232 triangles and 1.83 MB) and they breathe slowly on the splash screen, the story cards and the preview.
- **Modern feel in Pro** (`pro/juice.js`, Pro only, nothing to download):
  - **Gun feel.** A hitmarker tick and flash on every hit, red when it kills. The arm cannon kicks harder, impacts throw bright sparks, and a red wedge on the edge of the screen shows which way a hit came from.
  - **Thruster dash.** Press **Shift** or **Q**, or tap the **DASH** button on a phone. You get a 0.18 s burst with a 0.9 s cooldown and a speed-line flash, which is enough to sidestep twin-cannon fire. Holding Shift still runs.
  - **Combo rush.** DOUBLE KILL, TRIPLE KILL, QUAD KILL and RAMPAGE callouts, a kill feed, a crimson shatter burst when an enemy dies, and glowing health and shield orbs (+10) that pop out of the fallen. Orbs don't count toward the map's item total.
  - **Pro HUD.** Slim health and shield bars, ammo pips under the crosshair (a recharge bar for the endless cannon), and a compass bar at the top with an objective marker. Under it, a waypoint arrow shows the distance to the next key, target, boss or exit. The engine's light, map, full-screen and pause buttons move to a row under the minimap.
  - **Audio punch.** Web Audio sounds made in code: ring-cannon fire and recharge, a thruster hum when hovering enemies are close, the hitmarker tick, a dash whoosh, and a low thump on heavy hits. They follow your volume and SFX settings.
- DMB Tech 1 1.3.0 host hooks for this: `'hit'`, `'hurt'`, `'shot'` and `'dash'` events, and `handle.dash()`, `handle.spawnPickup()` and `handle.sparks()`. Nothing changes unless a host uses them.
- **Seven chapters.** The Lab → The Yard → The Drains → The Factory → The Roof → **Catacomb Relay** (new) → The Marble Shrine, each with its own brief and between-chapter card.
- **New map: Catacomb Relay** (`maps/catacomb-relay.retro`, 64×64). A start crypt, a bone corridor, an ossuary hall with pillars, a relay room full of servers and vats, and a marble antechamber that leads to the Shrine. The exit stays sealed until every twin-cannon trooper is dead. It is used by Pro only and isn't added to the editor's map pack.
- **Twin-cannon troopers** (`pro/assets/pro_enemy.glb`, 19,865 triangles, 1.08 MB). Built from Pro's own suit in red and black. They hover on a glowing thruster under the down-pointing cannon, bob as they float, and fire crimson rings from the raised cannon.
- **Dystopia drones** (`pro/assets/bot_drone.glb`, 104 KB, the site's "Bot Drone" by Dave404, CC BY 3.0). They fly at mid height, weave and fire plasma, and replace the gun drones in every chapter.
- **Ballisticus sentinels** ("Ballisticus, the Living Armory" by Andfx, CC0, Meshy community; `pro/assets/pro_sentinel.glb`, 14,986 triangles, 1.16 MB, cut down from 3.1 M faces and 169 MB). They take over from the heavy walkers, with more of them in the Lab, the Factory and the Relay. The Warden in the Lab and the Factory's titan are now a big Ballisticus too.
- **The Minotaur is AntiLegend's avatar** (`pro/assets/pro_minotaur.glb`, 21,708 triangles, 1.06 MB, cut down from 1.36 M faces and 53 MB). He stands 2.8 m tall in front of his throne in the Marble Shrine.
- **Drop-in model slots.** Add `pro/assets/pro_prop.glb` and it shows up as the community model in the Relay. If the file isn't there, the slot is skipped.
- Pro's enemies are registered on Pro's own runtime, and campaign.json decides which stock enemies get swapped out in each map. The editor's enemy list and maps don't change.
- **DMB Tech 1 1.3.0.** Enemy defs can set `lift` (float above the floor with a full-height hitbox) and `bob`. A `jet_anchor` node in an enemy GLB gets a flickering thruster flame. Emissive textures in GLBs glow instead of being switched off. There is a new `redring` projectile.
- **Multiplayer character picker previews.** Each model in the lobby now has a miniature card with a pre-rendered thumbnail (`assets/thumbs/*.webp`, about 6–12 KB each). The one you pick spins live in a small turntable, and only that model's GLB is loaded. The turntable stops when the lobby closes. If WebGL is off, a large thumbnail is shown instead.
- **Darcy's own music in Pro.** "Jungle Slap" plays in the Minotaur fight (chapter 7), and a second track plays in chapters 1, 3 and 5 (replaced by "Old School Flavor" in 1.6.2). Both are in Pro's music player (`pro/assets/music/`, 128 kbps). The editor's music list is unchanged.
- `pro/preview.html?part=enemy|drone|minotaur|sentinel` shows each new model.

## 1.5.1 (2026-11-25): Pro stands on its own, powered by DMB Tech 1

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.5.1**), powered by DMB Tech 1 **1.2.4**.

- **Pro has its own splash screen.** The title **PRO** is spray-painted on screen one stroke at a time, with soft overspray, speckle and a few paint drips (`pro/spray.js`, a 2D canvas, no sound). Next to it, the slim Sgt. Protagonist suit spins while a **blue ion charge** keeps building in his arm cannon: a pulsing cyan glow, a light on the barrel and 24 sparks pulled into the muzzle. A still image shows first while the 3D model loads. A cyan loading bar fills as the campaign, the four maps, the suit and the cannon load. When the paint is done, the **Powered by DMB Tech 1** engine badge and a small Darcy D. Demby · DembySoftwareSystems credit appear, then **TAP TO CONTINUE** takes you to the campaign menu.
- **Pro loads as a standalone game.** The page title is just "Pro", and the menu's RetroEngine button is gone. The game's own screens (pause, quit, music player, no-WebGL notice) name Pro and DMB Tech 1, never the editor.
- **Add to Home screen.** `pro/manifest.webmanifest` and icons open it full screen in landscape as **Pro**.
- DMB Tech 1 1.2.4 adds `opts.gameName`. When a host sets it, the engine's built-in screens use that name and "DMB Tech 1" instead of "RetroEngine". The editor doesn't set it and looks the same.
- The editor, map pack, multiplayer and the Marble Shrine are unchanged.


## 1.5.0 (2026-11-25): PRO, the first story campaign

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.5.0**), powered by DMB Tech 1 **1.2.3**.

- **New campaign: PRO** (`pro/`). You are Sgt. Protagonist (nicknames: "Protag", "Pro", "Sgt Taggs"), an elite weapons specialist and mechatronics engineer. You're breaking out of Pandemonium Inc. HQ, where New Age cultists want your brain to seed a self-growing AI soldier chip and plan to sacrifice the rest of you to their horned god AntiLegend. Four linked chapters use the pack maps: **The Lab** (Site 12: Dataworks) → **The Yard** (Cellblock Yard) → **The Factory** (Plant 4: Lockdown) → **The Marble Shrine** (the minotaur is AntiLegend's avatar). The campaign ends with a pirate-TV **ending broadcast**.
- **Story cards.** An intro card, a mission brief before each chapter, a short card between chapters, and the ending broadcast. All the text is in `pro/campaign.json`.
- **Exits stay sealed until each chapter's goal is met.** Lab: kill the Warden (Titan). Yard: get the red sally-port key. Factory: get the red keycard. Shrine: kill the minotaur (the 1.4.2 rule). Stepping on a sealed pad tells you what is missing.
- **Saved progress.** Your chapter is saved in this browser (`localStorage`, key `retroengine.pro.campaign.v1`). If you reload, you get **Continue** at the chapter you reached. Your guns and ammo carry over inside one session. After a reload, the chapter starts with the default loadout.
- **Pro's suit.** Darcy's Meshy model, slimmed on the box for phones: 30,656 triangles and 1.8 MB, down from 1.58 M faces and 57 MB, with 1024 JPEG textures. It spins on the intro and ending cards. Inspect it at `pro/preview.html`, and see just the cannon at `?part=cannon`.
- **Pro's arm cannon is your first-person gun.** The right forearm cannon was cut out of the same model (5,034 triangles, 390 KB) and aimed down the barrel. It replaces the Pulse Cannon view model in the lower right, in the campaign only. It **fires glowing cyan energy rings** (a shared 216-triangle torus), with a ring-shaped muzzle flash, a cyan barrel light, a short coil glow and the usual recoil kick. Damage, speed and hits are the same as the Pulse Cannon.
- DMB Tech 1 1.2.3 adds three small host hooks, and the editor and other modes don't use them. `opts.exitGate(G)` returns a reason the exit is sealed, or ''. `opts.ringShots` turns on ring projectiles for the player's Pulse Cannon. `opts.quitLabel` renames the quit button. A project model can now be an object `{ src, len, flip, off }`, so a host can size a view model.
- The editor, trial map pack, multiplayer and the Marble Shrine are unchanged.


## 1.4.2 (2026-11-25): Shrine exit stays sealed until the minotaur falls

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.4.2**), powered by DMB Tech 1 **1.2.2**.

- **The Marble Shrine exit pad stays locked** until the minotaur boss is dead. A seated or rising boss still counts as alive, so clearing the minions (or loading a multiplayer room, where minion bots are skipped) no longer opens the portal. Stepping on the pad early shows "THE EXIT IS SEALED — the minotaur still lives." The beam stays dim until the boss falls, then you can walk out. Maps with no boss are unchanged.


## 1.4.1 (2026-11-25): Marble Shrine white-lab lighting

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.4.1**), powered by DMB Tech 1 **1.2.1**.

- **The Marble Shrine is brighter**, in a clean white-lab look: pale marble (no grime pass), high ambient light, a new **White Lab** sky (no night city), light far-away fog, and extra fill lights at the top of the stair. Gold trim and the glowing sigils stay readable. Other maps are unchanged — these are per-level settings (`lightPreset: lab`, `sky: lab`) plus marble textures that only this map uses.
- Editor: **White lab** lighting preset and **White Lab** sky in the Level tab. Optional level keys `exposure`, `hemiI`, `sunI`, and `hemiGround` if you want to fine-tune one map.


## 1.4.0 (2026-11-25): The Marble Shrine, minotaur boss, warp and palm shot

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.4.0**), powered by DMB Tech 1 **1.2.0**.

- **New map: The Marble Shrine** (`maps/marble-shrine.retro`, 80×96). A larger, gritty white-marble shrine under a night sky: a tall stair (16 steps, 2.4 units) up to a high plaza, then steps down into a sunken ankle-deep pool with a border walkway, a throne at the back, occult sigils, dim flickering braziers, and fog. Marble is procedural (veined, stained, dark). Single-player: clear 19 stock minions (grunts, drones, heavies, turrets), then the boss rises from the throne. The exit pad is behind the throne. Music: Crypto (Kevin MacLeod, CC BY 4.0).
- **Minotaur boss.** A realistic minotaur (Brazen Minotaur by Alice Liu, CC0, Gobkit — see CREDITS) sits on the throne until every minion is dead, then rises and attacks. Big health bar, melee, a **warp** (fades out and reappears near a player with a telegraph ring and pillar), and a glowing **palm projectile** aimed at the nearest player, slow enough to dodge. If the GLB fails to load, a procedural stand-in is used. Statues around the shrine use the same model, stone-tinted and unanimated.
- **Victory.** When the minotaur falls, the game shows "THE MINOTAUR FALLS — the shrine is quiet" (the level script also notes that the way behind the throne is open). Walk to the exit pad to finish.
- **Multiplayer sync (host-driven, no new relay messages).** Shared rooms still skip minion bots so they cannot desync. The minotaur still spawns. Only the **host** runs its AI (`driveBoss`). The boss stays seated until **FIGHT!** (`setCombat`). Warp, rise, pose and the palm bolt ride on the existing `shot` message as `fx:` tags (`p:palm`, `w`, `u`, `s`); pose is throttled to about 4 Hz. Damage the boss deals to players is shooter-authoritative on the existing `hit` message, the same as other weapons. The host targets the nearest player (any peer). Joiner machines apply the visuals and do not run combat AI.
- **Outdoor shots.** Projectiles over a sky ceiling can travel up to height 12, so a palm bolt on the 2.4 plaza is not clipped by the old wall-height cap.
- **Gold trim and columns.** The shrine hall has worn, slightly metallic gold trim on baseboards, cornices, stair edges, the pool border and the throne, plus rows of instanced white-marble columns with a carved, faintly glowing occult sigil. Shared geometry and materials, so it stays light on a phone.
- **Floors taller than 1.** `normalizeLevel` now allows floor height up to 6, so grand stairs and raised plazas stay intact.
- Editor: minotaur enemy (`!`), minotaur statue, throne, brazier and sigil props; marble and water textures; height presets 1.2 / 1.8 / 2.4.
- Memory: pool and dispose stay in line with 1.3.0 (water planes and materials are disposed when a level unloads).


## 1.3.0 (2026-11-24): map, LAW launcher, big explosions, grenades, signs

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.3.0**), powered by DMB Tech 1 **1.1.0**.

- **In-game map.** Press **M** (or **Tab**), or tap the big **MAP** button on a phone. An overhead map shows the walls, you (orange arrow, pointing where you face) and, in multiplayer, the other players. It is see-through and the game keeps running, so you can still move and shoot. Press or tap again to close.
- **LAW rocket launcher** (weapon **7**, or Q to cycle). Uses rockets. Pickups on maps (two on Site 12). The rocket flies with a sidewinder smoke trail (a spiraling, wobbling smoke line with a flame glow) that hangs in the air for about 4 seconds and fades out, so it reads in long hallways and open yards.
- **Bigger explosions.** Bigger fireball, rolling fire, a slow column of dark smoke, a light flash, camera shake for anyone nearby, and a burn mark on the floor or wall. Damage falls off with distance and walls block it. Barrels set each other off.
- **Grenades.** Press **T**, or tap **NADE** on a phone. They arc, bounce off walls, floors and players, and go off after about 2.5 seconds. You start with 2, carry up to 5, and find more in pickups (three on Site 12). The count shows next to your ammo (◆).
- **Multiplayer.** Rockets, grenades and blasts show up on every player's screen. The player who fired works out who is in the blast and sends the damage, the same as bullets. No blast damage before **FIGHT!**. Your own blasts still hurt you at half strength. The server is unchanged (the effects ride on the existing shot message).
- **Signs.** A few sector markers ("SECTOR 7-B" with arrows), glowing green running-man fire exit signs, and weathered plates for made-up companies, drawn by the game itself. Every player sees the same signs in the same places.
- Editor: **w_law** (map key 9) and **grenades** (map key 7) pickups in the palette.
- Fixed: rockets kicked their own aim upward (the recoil was applied before the rocket left), so they climbed into the ceiling in long halls.

## 1.2.6 (2026-11-24): host can see the joiner

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.2.6**), powered by DMB Tech 1 **1.1.0**.

- **Fixed: the host couldn't see the other player** (but the other player could see the host). Multiplayer only ran while the game was in its "playing" state. When the host's game paused (the Waiting panel released the mouse, which pauses on PC; on a phone, switching apps to send the room code pauses too), the host stopped drawing other players, so a friend who joined then stayed stuck, hidden in the map's corner wall. Multiplayer now keeps sending your position and drawing other players while paused or on a menu.
- In a multiplayer room, letting go of the mouse no longer pauses the game (a network match can't pause anyway), so freeing the mouse for the Ready/Start buttons is safe. If the game does pause (Esc, or a phone switching apps), the Waiting panel steps aside so **Resume** is never covered. The Y (Ready) and G (Start) keys still work.
- A late joiner after FIGHT no longer gets a stray FIGHT! banner.
- Opening Multiplayer from the in-game Play screen now closes that single-player game first, so the room starts on the room's map with no bots (before, the host kept the old game with 38 enemies).
- A new remote player stays hidden until it is placed at its real position.

## 1.2.5 (2026-11-24): see if everyone is in before the match

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.2.5**), powered by DMB Tech 1 **1.1.0**.

- **No automatic start.** After joining a room you get a **Waiting for players** panel: everyone in the room with their character, **Ready** or **Not ready**, and a count like "1/2 ready". If someone leaves, the list updates.
- **Big Ready button** (phone-sized; **Y** on a keyboard). The host (★, the room creator; if they leave, the next player in) also gets **Start now** (**G**), which works once at least 2 players are in.
- When every player (2 or more) is Ready, or the host presses Start, the host sends the 10-second countdown and the usual **FIGHT!** flow runs. No PvP damage while waiting or counting down.
- Late joiners during the countdown join it; after FIGHT they just spawn in.
- Ready rides on the relay's existing shot message (weapon "ready"), like the countdown, so the server is unchanged. Leaving a match now tells the room right away instead of after the relay's ~2 s timeout.

## 1.2.4 (2026-11-24): multiplayer shared start, countdown, true remote positions

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.2.4**), powered by DMB Tech 1 **1.1.0**.

- **Everyone starts together.** In a multiplayer room every player now spawns on the host's pad (Site 12: 20.5, 8.5; one-start maps use that start), nudged a step apart so nobody stacks. The old join-order pads (which put a friend 40+ cells away) stay in code as `spawnMode: 'fixed'`; `'random'` is kept for later and will pick an unoccupied pad, Doom deathmatch style.
- **10-second countdown.** "Deathmatch begins in 10…" shows on screen; you can move and spread out, but PvP hits are ignored until **FIGHT!**. The room host owns the clock and re-sends the time left whenever someone joins, so late joiners land in the same countdown. It rides on the relay's existing shot message, so the server is unchanged.
- **Remote players sit where the player really is.** Other players are drawn at real player size (body height matched to the first-person eye height; they were twice too big, so they poked through walls). A remote never slides across a wall between updates: if two updates are far apart or a wall is between them, the model snaps, like Doom. Remotes stay hidden until their first real position arrives (the join message said 0,0, the corner wall).

## 1.2.1 (2026-11-24): Site 12 stock enemy bots

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.2.1**), powered by DMB Tech 1 **1.1.0**.

- **Site 12: Dataworks now has a single-player fight.** The 128×128 compound keeps its eight multiplayer spawns and exit pad, and is stocked with the engine's existing CC0 Quaternius enemies (no new downloads): Heavy Walkers and Gun Drones featured throughout, plus Soldiers, Sentry Turrets, and a Titan guarding the clean lab annex. Hostiles are spread in groups through the yard, data halls, factory, warehouse, catwalks and lab, kept off the eight spawns. Extra rifle, rocket and ammo/health pickups support the fight. The HUD Hostiles counter and the south-yard exit pad are the win condition, same as the other trial maps.
- **Enemies stay single-player.** Bots are simulated locally and are not sent over the multiplayer relay, so they would desync in a shared room. Multiplayer rooms skip enemy spawns (`skipEnemies` on `RT.play` / `playtest`); everyone still loads the same map, spawns and pickups. Single-player Play and `#pack=` links are unchanged.

## 1.2.0 (2026-11-24): editor IDE layout, properties, assets and lighting

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

Editor (RetroEngine **1.2.0**), powered by DMB Tech 1 **1.1.0**.

- **Status readout:** the bottom status bar (and a floating readout on phones) shows the grid coordinates under the cursor or finger plus what is on that cell: wall or floor texture, ceiling, height, door type, thing name (Soldier, Exit pad, and so on), light level and the current map layer.
- **Property dropdowns:** a Properties inspector at the top of the right panel edits wall, floor, ceiling, height, door type and light level. A Select-tool rectangle applies the same change to every cell in the selection.
- **IDE-style layout** on PC and tablets: left Explorer (project, levels, models, scripts), centre map, right inspector and tabs, bottom status bar, dark gritty chrome. On phones (including a Galaxy Z Fold folded or unfolded) the explorer and panel still collapse to sheets.
- **More textures and props** in a retro sci-fi / industrial FPS style: riveted bulkheads, vent grilles, stained concrete, hazard chevrons, plus a **clean well-lit set** (lab wall panels, office wall, med-bay wall, polished tile, brushed aluminium, bright ceiling lights). Fifteen placeable props now use real CC0 GLBs by Quaternius (Sci-Fi Essentials Kit and Modular Sci-Fi MegaKit, Standard), with procedural fallbacks: crates, barrels, desks, lab benches, lockers, server racks, shelves, pillars, pipes, terminals, consoles, vats, fans and vents. Med cabinets, extinguishers, generators and floor lamps stay procedural (no fitting CC0 model in those packs).
- **Lighting presets** on the Level tab: Gritty, Clean bright, and Emergency red. Clean bright is tuned so labs stay well-lit without washing out. Stamp **Clean Lab** or **Med Bay** from the Rooms tab for a ready well-lit room.
- **Five more music tracks** (Kevin MacLeod, CC BY 4.0): Hitman, Volatile Reaction, Industrial Revolution, Crypto, Danger Storm. Re-encoded to 40 kbps mono to keep the download small. Never uses Darcy's own songs.
- **Remote player models** for third-person multiplayer, with an in-game / settings character picker of six models: George, Leela, Mike, Stan (Animated Mech Pack, CC0), SWAT (CC0), and Sci Fi Character (CC-BY, credit Quaternius). Each has a distinct team tint. GLBs lazy-load only when that model is used. `RT.createRemotePlayer(modelId)` (also on the play handle) returns `setPose(x, y, z, yaw, anim)` and plays Idle / Walk / Shoot / Hit / Death. A procedural fallback is used if a GLB fails to load.
- **Multiplayer lobby** (local / optional relay): Menu → Multiplayer opens a room browser. Character dropdown lists all six player models (shared with the Settings picker). Level picker lists the project's levels plus official trial pack maps. Joining a room loads that level and attaches the WebSocket layer (`mp/`). If the relay is unreachable, the lobby shows **Server offline** and single-player is unchanged. Default server: `wss://dembysoftwaresystems.com/ws` on https, `ws://localhost:8080/ws` on localhost, overridable with `?mp=URL`. Not published until you say go.
- **Site 12: Dataworks** (`maps/site12-dataworks.retro`): a 128×128 factory and data-center compound for multiplayer — outdoor yard, indoor halls, raised catwalks, a clean bright lab wing (Clean Lab / Med Bay rooms), cover blocks, the 15 CC0 Quaternius props, and eight spread-out spawns. Music: "Industrial Revolution" by Kevin MacLeod (CC BY 4.0). Listed on the trial pack page, in the editor Explorer, and in the lobby room-creation list. Gritty areas are slightly brightened so props stay readable.



## 1.1.3 (2026-11-23): Pulse Cannon projectile spawn

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

- Fix: Pulse Cannon (and other projectile) shots no longer spawn a large white box over the first-person gun. Projectiles start 0.85 units ahead of the camera, and projectile meshes (player pulses and incoming enemy bolts) stay small or hidden until they leave the near field. The world muzzle light sits further down the barrel so it does not bleach the near floor into a white card. DMB Tech 1 **1.0.2**.



## 1.1.2 (2026-11-23): stairs lesson, Cellblock Yard, outdoor assets

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

- New tutorial **Lesson 15 — Stairs, catwalks and jumping**: floor heights (`fh`, `STEP_H` 0.36), the Height tool (U), Floor height buttons, Stairs Up / Guard Tower templates, `HEIGHT_CHARS`, jumping, and a two-minute watchtower build. Also covers the new outdoor textures.
- New trial map **Cellblock Yard** (`maps/cellblock-yard.retro`): a 52×40 outdoor prison-yard / secured compound with sidewalks, curbs, chain-link and weathered brick, guard towers, a sniper catwalk, keys, about twenty enemies, and a Titan on the sally-port exit pad. Music: "Aggressor" by Kevin MacLeod (CC BY 4.0).
- DMB Tech 1 **1.0.1** adds procedural outdoor textures: `sidewalk`, `curb`, `fence` (see-through chain-link with razor wire), `brick_weathered`, and `asphalt_lines`.


## 1.1.1 (2026-11-23): powered by standalone DMB Tech 1

RetroEngine play mode now imports the standalone **DMB Tech 1** library (`dmbtech1.js`) instead of keeping a private copy of the runtime. The editor, trial maps, and tutorial are unchanged in gameplay.

- One engine: map loading, renderer, movement, weapons, enemies, pickups, keys/doors, exit pads, level scripts, audio, touch, and aim assist live in DMB Tech 1 1.0.0.
- `index.html` loads Three.js r128 through a pinned import map and runs `app.js` as an ES module.
- `build.py` copies `dmbtech1.js` into the published `retroengine/` folder. `retroengine.html` is a module launcher (no longer a fully inlined single file).
- Tutorial lessons that pointed at engine tables in `app.js` now point at `dmbtech1.js`.
- Standalone HTML export imports `dmbtech1.js` rather than inlining `DFRuntime.toString()`.


## 1.1.0 (2026-11-23): Tutorial & Tinkerer release

Darcy D. Demby, Chief Software Architect, DembySoftwareSystems.

This is the tutorial and tinkerer release. It emphasizes code, simple coding techniques, and modding: how to add assets, make and pack maps, save and share files, change engine code, and — in the advanced lessons — write level scripts and call APIs.

- New **Tutorial** (Menu → Tutorial, also linked from Help and the map pack page) at `tutorial/`. Fourteen lessons with copyable example code and where to put it, plus an advanced section on scripts and APIs.
- Default starting firearm is the **Pulse Cannon**, a compact procedural port of the early DYSTOPIA Version 2 default gun (commit 16322b7; original mesh and synthesized pulse sound, CC0). Infinite ammo, automatic, tight cyan pulses. Pickup slots and map format are unchanged.
- Light **aim assist** (shot magnetism in a tight cone) is on by default for touch. Strength is a slider in Game settings; an optional checkbox also enables it for mouse.
- RetroEngine **movement and turning** were retuned to feel freer: higher default look sensitivity (1.25), slightly wider pitch, faster touch-drag turning, a small joystick deadzone, and snappier ground/air acceleration (less friction and stiffness, freer strafing). This is a tune of RetroEngine’s own controls, not a copy of DYSTOPIA’s control code.


## 1.0.2 (2026-11-23): trial map pack
- Added three full-size escape-pad trial maps (Plant 4: Lockdown, Drainworks: Overflow, Nightwatch: Helipad). Each has multiple rooms, guards along the route, a Titan boss, pickups, and an exit pad.
- New Map Pack page (`maps/`) so a visitor can tap a map and play it in RetroEngine. Maps also download as `.retro` files.
- Official pack links use `#pack=maps/name.retro` (same-origin files only). Their level scripts stay on. Share links and dropped files are unchanged: scripts stay off until you review them.
- Menu → Trial map pack opens the pack page.


## 1.0.1 (2026-11-21): tutorial fix
- Fixed the tutorial seeming to freeze on phones. After you picked the right tool, nothing showed the next action (drag on the map, pick a room, tap a wall), and "Next" stayed greyed out with no way forward.
- New pointer: a white arrow cursor bobs next to the exact button or map spot to touch at every step, including the drag for drawing a room. It follows the screen when you rotate, never blocks taps, and pulses bigger if you sit idle for about 6 seconds.
- A "Skip step" button appears if you are stuck on a step for a while.
- On wide screens (unfolded Fold, tablets) the tutorial card no longer covers the side-panel tabs. In landscape on phones it moves to the side so the map stays visible.
- Added the DMB TECH splash screen to the source build.

## 1.0.0 (2026-11-20): first RetroEngine release
RetroEngine is the release-ready successor of DOOMFORGE IDE 2.0.

**New name and data**
- Renamed everything to RetroEngine. Old DOOMFORGE saves, settings, project slots and project files carry over automatically.
- New loading splash screen and About & credits page.

**Characters and weapons**
- Rigged, animated CC0 enemies (soldier, gun drone, heavy walker, Titan boss) with smooth cross-faded animations (idle, run, shoot, hit, death). Animation detail drops for far-away enemies to keep phones fast.
- First-person guns from CC0 models: per-weapon magazines, reload animation, recoil, sway, bob, muzzle flash and ejected shell casings. The HUD shows *loaded / reserve* ammo.
- A rim light helps enemies stand out from dark walls.

**Smarter bots**
- They alert nearby squadmates, even ones who can't see you.
- They strafe while reloading, and flankers circle round to your side.
- Hurt bots take cover out of your line of fire, then pop back out.
- *Easy / Normal / Hard* difficulty scales health, speed, damage, reaction time, fire rate and the share of flankers (15% / 40% / 65%).

**Look and sound**
- New gritty lighting:
  - Filmic tone mapping with capped lights, so close walls no longer blow out to white.
  - Shadowed corners (floors darken next to walls, and walls darken at the base and top).
  - Dimmer ceiling panels and less shiny steel and tile.
- Music player with 5 CC BY 4.0 tracks (metal, trap, hip-hop). Each level can pick a track, you can skip tracks in game, and synth music plays as an offline fallback.

**Sharing**
- **Share link:** the level is compressed into the URL (`#map=…`). The native share sheet opens on phones. Opening a link starts the level in Playtest, with *Back to editor*.
- **.retro level files** (versioned JSON, including custom models). Import with the file picker or drag and drop. Files are checked for size, map dimensions and entities.
- Imported level scripts stay switched off until reviewed.

**Mobile and browsers**
- Works in Chrome, Samsung Internet, Firefox, Safari on iOS and in-app webviews.
- Screen fit: safe areas for notches and home bars, dynamic viewport sizing, and handling for rotation and address-bar changes.
- Touch: pinch and double-tap zoom blocked on the game, tap-to-fire never missed, and a compact HUD on short landscape screens.
- Sound unlocks on the first tap (iOS, and Firefox's asynchronous start).
- Fullscreen (with landscape lock on Android), vibration, Web Share and the clipboard are used only when available.
- Saving files on phones uses the share sheet, which also works in webviews.
- WebGL1 fallback, and a friendly message when WebGL is missing.
- New **Auto** graphics quality with live resolution scaling.

**Help**
- Tabbed in-app help: Quick start, an interactive tutorial ("build your first level"), and the Manual.
- `help.html` manual, with new sections on sharing maps and on phones and tablets.

**Fixed**
- Lights hidden inside the downloaded 3D models made every level glaringly bright. They are now stripped on load.
- Flankers' flank route was overwritten by pathfinding, so they rarely flanked.
- Cover spots could still be visible from the player, so hurt bots left cover instantly. Cover is now checked a body-width around the spot.
- A quick tap on FIRE did nothing if it began and ended within one frame.
- Short landscape phone screens: the HUD overlapped the RUN and USE buttons. Narrow screens: the top buttons overlapped the level title.
- A script error could appear when closing Playtest.

**Tests**
- Automated suites:
  - `tests/test_retroengine.py`: editor, game, models, weapons, music, help and export (71 checks).
  - `tests/test_mobile_share.py`: Chromium, WebKit and Firefox phone, foldable and tablet profiles, plus sharing (321 checks).
  - `tests/test_ai.py`: bot behaviors and difficulty (16 checks).

## 2.0.0 (DOOMFORGE IDE, 2026-11-20)
The full editor and engine rework that RetroEngine builds on: responsive editor for desktop, tablet and Galaxy Fold, Rooms library, multi-level projects, standalone HTML export, 20 procedural textures, 6 weapons, 5 enemy types, touch controls, synth sound and three starter levels.
