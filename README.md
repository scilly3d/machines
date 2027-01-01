# machines

Connects exercise machines to a web page over Bluetooth, and runs training sessions on them. Used by [Scilly Gigs](https://github.com/scilly3d/row). It uses no other repository and no library.

The Connect panel finds a machine and can show what it sends ("Check what it sends"). It needs a browser with Web Bluetooth, such as Chrome or Edge.
<https://scilly3d.github.io/machines/> is the same check on a page of its own, for working on an adapter.

## Machines

| Machine | How |
|---|---|
| Concept2 with a PM5 | its own Bluetooth service, for each stroke's power |
| Rowers, cross trainers, indoor bikes and treadmills with FTMS | the standard Fitness Machine Service |
| Heart rate belts | the standard Heart Rate Service |
| None | a simulated machine, for trying things |

[docs/trainers.md](docs/trainers.md) says which have been tried on a real machine, and how to add one.

## Working on it

```bash
npm install
npm run dev      # the check, at http://localhost:5173
npm test
```

```js
import { ConnectPanel, driveMachine } from '@scilly3d/machines/src/trainers/index.js';
import { Workout } from '@scilly3d/machines/src/workout/engine.js';
```

| Folder | What | Read |
|---|---|---|
| `src/trainers/` | an adapter for each kind of machine, and the Connect panel; a page sees only power, rate, distance and strokes | [trainers.md](docs/trainers.md) |
| `src/workout/` | sessions by time, distance, intervals and stroke rate; riders and the rules for under-14s; the spoken guide; the log of every row, with bests, zones, plans, stickers and files for Strava | [workouts.md](docs/plans/workouts.md) |

Every pull request is tested. A merge to main gets a version (`v1`, `v2` ...), which row takes up by itself.

## Licence

[MIT](LICENSE).
