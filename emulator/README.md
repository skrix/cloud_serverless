# Sensor emulator

Three sensors (temperature, humidity, light) send measurements by HTTP `POST`, each at its own
interval from [`sensors.json`](sensors.json) (20–100 ms). Every 5 s the emulator logs how many
messages were sent and how many failed. Node.js 24, no dependencies.

```json
{
  "sensor_id": "temperature-01",
  "sensor_type": "temperature",
  "value": 21.37,
  "unit": "Cel",
  "location": { "lat": 50.4501, "lon": 30.5234 },
  "measured_at": "2026-12-12T20:44:54.912Z"
}
```

## Configuration

| Variable           | Default        |                                  |
|--------------------|----------------|----------------------------------|
| `INGEST_URL`       | required       | where measurements are sent      |
| `API_KEY`          | required       | sent in the `x-api-key` header   |
| `DURATION_SECONDS` | `0`            | stop after this many seconds; `0` = until Ctrl+C |
| `SENSORS_FILE`     | `sensors.json` | sensor ids, types, intervals, locations |

## Run

Locally, against the mock receiver:

```sh
cd emulator
cp .env.example .env
npm run mock            # terminal 1: receiver on PORT from .env
npm start               # terminal 2
```

With Docker Compose, emulator and mock together:

```sh
cd emulator
docker compose up --build                  # DURATION_SECONDS=60 docker compose up for a shorter run
```

Against the cloud endpoint:

```sh
docker compose run --rm --no-deps -e INGEST_URL=<url> -e API_KEY=<key> emulator
```

Emulator logs every request with its response, and totals every 5 s:

```
2026-12-12T21:07:48.134Z humidity-01 44.76 % -> 202 19 ms {"message_id":"15072de2-..."}
2026-12-12T21:07:48.136Z light-01 304.36 lx -> 202 6 ms {"message_id":"e6d582ec-..."}
2026-12-12T21:07:49.238Z temperature-01 21.05 Cel -> ERROR 30 ms fetch failed
2026-12-12T21:07:53.030Z total: sent=190 errors=1
2026-12-12T21:07:55.080Z done: sent=262 errors=1
```

Mock receiver logs every request it gets:

```
2026-12-12T21:07:48.130Z 202 #1 id=15072de2-... {"sensor_id":"humidity-01","sensor_type":"humidity","value":44.76,...}
2026-12-12T21:07:50.002Z 401 POST /measurements invalid x-api-key
```
