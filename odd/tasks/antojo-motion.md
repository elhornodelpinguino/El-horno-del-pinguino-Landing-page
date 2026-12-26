# Antojo motion: landing options for El Horno del Pingüino

Standalone animated prototypes in `design/antojo-motion/`. Production site (`src/`, `public/`) is not touched; nothing is published.

## Specs
- S1: "quiero ver otras opciones, usa skill de 3ero para tratar de lelgar a otro estilo"
- S2: "recortes de las iamgenes poco porfesionales hay que centrrarse ahi"
- S3: "darle mas identidad al logo de la marca" (use the real logo and isotype from `public/logo-horizontal.svg`)
- S4: "la animacion del glaseado deberia ser mas WOW, por ejemplo podrias intentar como de la galleta oreo se forme el chesscaaaaaaaaaake"
- S5: "la idea seria crear el flujo para siempre crear lading de calidad" (reusable skill, after the options are approved)

## Tasks
- [x] T0 Option 01 glaze (S1 baseline), uncommitted
- [x] T1 3D look-dev: branded cookie and cheesecake stills (S2, S3, S4), worker
- [x] T2 3D film: cookie becomes cheesecake, transparent frame sequence (S4), worker, after T1 is approved by the parent
- [x] T3 Option 02 page: film scrubbed by scroll, MotionSites "Emberbun" mechanic (S1, S3, S4)
- [x] T4 Option 03 "La vitrina de noche": `03-vitrina/` (S1, S2, S3), uncommitted
- [x] T5 Option 01: real logo and new product images (S2, S3, L5), uncommitted
- [x] T6 First version of the skill (S5): `~/dotfiles/ai-stack/pi/skills/landing-motion-flow`, v0.1
- [x] T7 User compared (L6): combine 01 and 02, drop 03. Was: user compares 01, 02 and 03 and picks one (after T4 and T5)
- [x] T10 Option 04 (uncommitted): film of 02 as the hook on the base of 01 (L6)
- [ ] T8 Test the chosen option on a real phone
- [ ] T9 Skill v0.2 (S5): written (lit-scene reference, night-street example, capturas.mjs). Pending: try it on a second business
- [x] T11 Text layout, light animations, fruit films, compressed video films (L8)
- [x] T12 Home on the real Astro page with catalogue, banners and FAQs from the panel (L9), branch `feat/antojo-home`
- [x] T13 `/negocios` in the same style (L10)
- [x] T14 Unit and e2e tests brought up to date
- [x] T15 Publish: approved ("dale 10/10 me encanto"), PR #32 merged as 9e7ebe6, checked on elhornodelpinguino.com on 2026-12-25

## Resume
Branch `feat/antojo-home`, uncommitted. Home: `SceneLayout` + `src/styles/home.css` + `src/scripts/home.js` (films in `public/home/films/*.v1.bin`, played by `scroll-film.js`). `/negocios`: `negocios.css` + `negocios.js` (one donut, 12, 48 on a canvas; donuts from `3d/donas.py` + `tools/donas.py`). `BaseLayout`, `global.css`, `SiteHeader` and `Contact` now serve only the 404 page, which keeps the old look.
Waiting for: the user's approval of the before/after to commit and publish.

- 04 lives in `04-antojo/` (index.html, main.js, style.css, frames/, assets/). Film: `3d/film04.py` (about 17 min at 1200 px), then `tools/frames04.py <png dir>`.
- Local preview: `systemd-run --user --unit=horno-celu --collect -q python3 -m http.server 4178 --bind 127.0.0.1 --directory <repo>/design/antojo-motion/04-antojo`.
- Public temporary link: unit `horno-tunel` runs `~/.cache/horno-tunel/cloudflared tunnel --no-autoupdate --url http://127.0.0.1:4178`; the URL changes each start (`journalctl --user -u horno-tunel`). Stop: `systemctl --user stop horno-tunel horno-celu`.
- Owner must confirm: the 3D flavours match what is sold; "Torta de nuez" name; new copy (Las de verdad, "rojos: fresa, mora y arándano", ABRE / CRAC / CREMA); use of the name OREO.
- Better photos wanted: passion fruit, donuts one by one, all without packaging.

## Log
- L1 (2026-12-25, user): "si dale me convence mucho, pero quiero ver otras opciones, usa skill de 3ero para tratar de lelgar a otro estilo, lo que si veo es recortes de las iamgenes poco porfesionales hay que centrrarse ahi, darle mas identidad al logo de la marca. y la animacion del glaseado deberia ser mas WOW, por ejemplo podrias intentar como de la galleta oreo se forme el chesscaaaaaaaaaake y cosaas aaaaaasi"
- Decision: the cookie is embossed with the brand isotype, not the Oreo trademark pattern.
- Decision: third-party skills read from a temp clone, not installed: Motionsites-AI/claude-skill, greensock/gsap-skills. alexbatista/blender-product-render discarded (electronics only, no licence file).
- Constraint: machine is short on memory and shared with a VM and a CI runner. Heavy processes run with `choom -n 1000` so they are the first to be killed, one at a time.
- Evidence (2026-12-25): option 02 checked in Chromium at 1440x900, 390x844, 768, 1920, 844x390, 360: no console errors, no overflow, no external requests; frame time median 16.7 ms, max 33.3 ms; reduced motion stacks the lines with the final still. Not tested on a real phone.
- L2 (2026-12-25, user): "ve con la opcion 3 y luego comparo con las 3"
- L3 (2026-12-25, user): "mejor la opcion 3 en otra sesion, guarda lo que esta pendiente de este plan de crear la skill y el flujo"
- L4 (2026-12-25, user): "continua con las lading" (resume at T4)
- Decision (T4): no cut-outs. Night facade rendered in Blender (glazed tiles, wet pavement, logo as lit sign); each real photo stands whole inside a shop window; scroll walks along the street and the penguin switches on each light.
- L5 (2026-12-25, user): "y por la pregunta anterior, si quiero en la v0.1 mejores los recortes y de ahi recien comparo"
- Evidence (2026-12-25): 03 checked in Chromium at 1440x900, 1920x1080, 1024x768, 768x1024, 844x390, 390x844, 390x664, 360x640: no console errors, no overflow; frame time median 16.7 ms, max 16.8 ms on the integrated GPU; 1.2 MB desktop, 1.0 MB phone; reduced motion and no-WebGL fallback seen. Not tested on a real phone.
- Evidence (2026-12-25): 01 rebuilt by a worker, before/after reviewed by the parent; 1.6 MB, no console errors, no overflow; one 100 ms frame during a full scroll.
- L6 (2026-12-25, user): "quisiera que uses como engache lo de la oreo pero que tenga la base de la 1, seria una combinación entre 1 y 2, la 3 no me gusto mucho"
- Decision: 03 discarded. New option 04 `04-antojo/`: the cookie film (02) opens the page and ends as the Oreo scene of 01; the glaze then pours frutos rojos and maracuyá; the rest is 01.
- L7 (2026-12-25, user): "cuando termines lo subes un cloudflare temporal para revisar en el celu"
- Evidence (2026-12-25): 04 in Chromium at 1440x900, 1920x1080, 768x1024, 390x844, 390x664, 360x640, 844x390 and reduced motion: no console errors, no overflow; full scroll frame time median 16.7 ms, max 50 ms; 7.3 MB desktop at most, 5.4 to 5.9 MB phone. Landscape phones and reduced motion show the finished cake without the film.
- L8 (2026-12-25, user): "esta buenismo hay que cuidar como se presenta el texto en unos lados muy tapados y otro muy amontonado, asi mismo quisera una animación para la torta y las donas algo menos cargado pero que todo tengo su animación"
- L9 (2026-12-25, user): "quiero actualizar realmente la del pinguino"; "me muestras un antes y un despues"
- L10 (2026-12-25, user): "también fíjate en las secciones que tenía la anterior página, entiendo que en la principal sólo mantengamos estas, pero también tengo la de negocios entonces también quiero pasar esa al nuevo estilo"
- Evidence (2026-12-25): built site served with the production CSP; home and /negocios walked at 1440x900 and 390x664: no console errors, no overflow. Final 300-frame Oreo film: about 215 frames painted in 4 s with the CPU slowed 1x, 4x and 6x. Not measured on a real phone.
- Decision: the donuts of /negocios are 3D models after the glazes in the shop's photos; the photo cut-outs carried leftovers of their neighbours.
- Evidence (T14): npm test 283 passed; e2e 116 passed with the film and 116 with WebCodecs disabled (static home). Defects found by the tests and fixed: Tab order, 320 px overflow, 44 px nav links, title flash on phones, contrast of flavour names, dead link on the 404, still cake when a film fails to load.
- L11 (2026-12-25, user): "dale 10/10 me encanto" (approval to publish as shown, OREO included)
