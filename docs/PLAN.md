# Nightwatch: plan

**Goal.** Answer three questions for one place, quickly: *Should I go out? When? Where do I look?*

## What exists, and the gap

Read on 25 December 2026. "Not seen" means the page I read did not show it, not proof that it is absent.

| Tool | Strong at | Horizon | Single best window | Where to look |
|---|---|---|---|---|
| Clear Outside | Hourly cloud by layer, darkness, Moon, Bortle estimate | 7 days | Only Bad/OK/Good per hour | Not seen |
| Astrospheric | Transparency with smoke, ISS, Kp; ensemble cloud is Pro ($2.99/month) | about 84 h | Not seen | Not seen |
| meteoblue Seeing | Seeing in arcseconds, cloud layers, planet positions | about 3-5 days | Not seen | Raw azimuth and altitude |
| Clear Sky Chart | Compact expert chart | about 48 h | Not seen (page refused automated reading) | Not seen |
| Telescopius, Good To Stargaze | Not assessed: their pages returned no readable content | - | - | - |

The gap: the forecast sites leave the reader to combine cloud, Moon, haze and darkness, and stop short of
telling them what to look at. Nightwatch does the combining, explains it, and joins it to the sky.

## Principles

1. **Answer first, evidence below.** A verdict and a time window, then the hours behind it.
2. **Honest about range.** Hourly detail to 15 days with a confidence label. Days 16 to 34 show chances only.
3. **Every score is explained** in plain sentences. No unexplained index.
4. **Private.** No account, server, analytics or key. Settings stay in the browser. Coordinates are rounded
   to about 1 km before being sent to the weather service, which is the only place they go.
5. **Degrades, never blanks.** If a source fails, the app says which and carries on.

## Data

| Need | Source | Checked live |
|---|---|---|
| Cloud by layer, visibility, humidity, wind, upper air | Open-Meteo Forecast | about 15.5 days, hourly |
| Agreement between forecasts | Open-Meteo Ensemble, ECMWF, 51 members | about 15.5 days |
| Weeks 3 to 5 | Open-Meteo Ensemble, GFS 0.5 degree, 31 members, six-hourly | about 34 days |
| Haze, smoke, dust | Open-Meteo Air Quality (CAMS aerosol optical depth) | about 5.5 days |
| Place search | Open-Meteo Geocoding | yes |
| Aurora | NOAA SWPC planetary K forecast | 3 days |
| Space station | CelesTrak orbital elements | yes |
| Sun, Moon, planets, eclipses | astronomy-engine, on the device | any date |
| Meteor showers | IMO 2027 calendar, Table 5; peaks from solar longitude | any year |

All of these allow direct browser access, so no backend is needed. Open-Meteo's free tier is for
non-commercial use, and requires attribution.

## Score

Per hour, 0-100. Cloud and darkness multiply, because a perfect Moon cannot rescue an overcast sky.

- **Clear:** layered cloud; thin high cloud counts for less than low cloud. Beyond day 2 it blends towards the ensemble mean.
- **Dark:** estimated sky brightness from twilight, light pollution (Bortle) and moonlight (Krisciunas and Schaefer, 1991).
- **Transparency:** aerosols, plus water vapour. Past the aerosol horizon it is inferred, and labelled so.
- **Seeing:** a labelled estimate from the jet stream, ground wind and stability.
- **Goal:** planets barely care about moonlight but need steady air; faint objects are the reverse.

## Shape

```
src/shared   types (the contract), time zones, compass words
src/astro    nights, targets, events, ISS passes      pure, no network
src/weather  fetch, validate, merge, cache
src/scoring  hour, night and outlook scores           pure
src/ui       React views
```

## Stages

1. **Now:** location, tonight's answer, hourly view, 15 nights plus outlook, sky map, targets, events, ISS, aurora, red night mode.
2. **Next:** installable offline app, several saved sites compared side by side, calendar export, custom horizon and obstructions.
3. **Later:** forecast accuracy log for your site, comets and brighter satellites, equipment-aware target planning.

## Delivery

Pull requests and pushes run types, lint, unit tests, build and browser tests as parallel jobs. A push to
`main` that passes all of them deploys to GitHub Pages. Locally, `npm run check` runs the same gates together.
