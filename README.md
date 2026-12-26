# Nightwatch

A private stargazing planner that runs in your browser. It says when to go out, why, and where to look.

## Run it

Double-click `Start Nightwatch.cmd`, or:

```
npm ci
npm start
```

It opens at http://localhost:4173. You need Node.js 22 or newer.

## Privacy

There is no server, account or tracking. Your place and settings stay in this browser. Coordinates, rounded
to about 1 km, go to Open-Meteo to fetch the weather. Place names you search for go there too.
A content security policy in the built page blocks every host except the weather, aurora and orbit services.

## Develop

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run check` | Types, lint, unit tests and build, all at once |
| `npm run e2e` | Browser tests on desktop and phone sizes |

[docs/PLAN.md](docs/PLAN.md) covers the design, data sources, scoring and roadmap.

## Publish (optional)

Create a GitHub repository, choose *Settings > Pages > Source: GitHub Actions*, and push `main`. Every push
that passes the checks then goes live. Pages sites are normally public, even from a private repository. The
site holds none of your data, but anyone with the address can use it.

## Limits

- Hourly detail ends about 15 days ahead. Later nights show only the chance of clear sky.
- Haze is forecast about 5 days ahead, then inferred and marked with an asterisk.
- Air steadiness is an estimate from wind and stability.
- Open-Meteo's free service is for non-commercial use.
