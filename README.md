# Solar System, right now

Interactive 3D solar system in Node.js + TypeScript (three.js, Express).

- Planet and Pluto positions computed for the current UTC time from JPL's approximate Keplerian elements (1800–2050).
- Earth spins by its true sidereal angle with its 23.44° axis fixed in space, so the **June / December solstices and equinoxes** look right. Use "Jump to…" to go to the exact instant of each.
- Moons (Moon, Phobos, Deimos, Galilean moons, Enceladus, Rhea, Titan, Iapetus, Miranda, Ariel, Titania, Oberon, Triton, Charon), 5,000 asteroids with Kirkwood gaps, a Kuiper belt, and comets Halley, Encke and Swift-Tuttle with sun-pointing tails.
- Zoom all the way out and the Milky Way appears (70,000 stars in four spiral arms, central bulge, Sagittarius A*). Neighbouring stars are placed at their true direction and distance; click one to fly there and see its planets orbit at their real periods: Proxima Centauri, Alpha Centauri, Barnard's Star, Sirius, Tau Ceti, TRAPPIST-1, 55 Cancri, Kepler-90 and more. The galaxy's arms are a schematic model, not a star catalogue.
- Keep zooming out and the scales keep changing: the Milky Way (with the Sun as one star in the Orion Spur), the Local Group (Andromeda, Triangulum, the Magellanic Clouds), clusters (Virgo, Coma, Perseus, Laniakea, Shapley), a cosmic web of galaxies, and the cosmic microwave background at the edge of the observable universe. Beyond that is a foam of "pocket universes" from eternal-inflation theory, which is a hypothesis with no evidence; clicking one says so. Press X for an automatic voyage outward; the wheel speeds up at larger scales.
- Orbits are soft trails of light that glow brightest just behind each planet or comet. There are no drawn lines.
- No text on screen until you click a body. Click to follow it and open its card (name, distance from the Sun, date, speed). Drag to orbit, scroll to zoom, click empty space to close, double-click empty space for the overview. The cursor also nudges the star field.
- Starts at the real current moment and flows 6 hours per second. Keys: Space pause, Up/Down faster/slower, R reverse, N now, 1-4 jump to the Mar equinox / Jun solstice / Sep equinox / Dec solstice, H overview, X voyage outward, O/B/C/G toggle orbits/belts/comets/galaxy. Click Earth for season buttons.
- API: `GET /api/planets?date=2026-12-21T12:00:00Z` returns heliocentric positions, distances and the Sun's ecliptic longitude.

Distances use sqrt compression and sizes are exaggerated so everything fits on screen. Moon positions other than Earth's Moon use correct periods but arbitrary starting phase.

## Run
```
npm install
npm run build
npm start        # http://localhost:3000
```

## Deploy
Push to GitHub, then:
- **Railway**: New Project → Deploy from GitHub repo. Auto-detected (build `npm run build`, start `npm start`). Uses `PORT`.
- **hcode / any container host**: use the included `Dockerfile` (port 3000, honours `PORT`).
