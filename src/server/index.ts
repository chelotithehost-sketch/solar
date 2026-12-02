import express from 'express';
import path from 'node:path';
import { PLANETS, PLUTO, planetKep, smallKep, xyz, jdFromDate, sunLongitude, AU_LIGHT_MIN } from '../shared/ephemeris';

const app = express();
// HTML and JS always revalidate, so a redeploy shows up immediately instead of after the browser cache expires
app.use(express.static(path.join(process.cwd(), 'public'), { etag: true, setHeaders: (res, f) => { if (/\.(js|html)$/.test(f)) res.setHeader('Cache-Control', 'no-cache'); } }));

app.get('/health', (_req, res) => res.json({ ok: true }));

// Heliocentric ecliptic positions (AU) for any date: /api/planets?date=2026-12-21T12:00:00Z
app.get('/api/planets', (req, res) => {
  const d = req.query.date ? new Date(String(req.query.date)) : new Date();
  if (isNaN(d.getTime())) return res.status(400).json({ error: 'Invalid date' });
  const jd = jdFromDate(d);
  const bodies = [...PLANETS.map((p) => ({ name: p.name, k: planetKep(p, jd) })), { name: PLUTO.name, k: smallKep(PLUTO, jd) }];
  res.json({
    date: d.toISOString(),
    julianDay: jd,
    sunEclipticLongitudeDeg: sunLongitude(jd),
    bodies: bodies.map(({ name, k }) => {
      const [x, y, z] = xyz(k);
      const au = Math.hypot(x, y, z);
      return { name, x, y, z, distanceAU: au, lightMinutes: au * AU_LIGHT_MIN };
    }),
  });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, '0.0.0.0', () => console.log(`Solar system running on :${port}`));
