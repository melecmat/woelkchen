# Wölkchen

Android weather app with a small cloud who lives in the forecast. Built by GitHub Actions on push to this branch;
the signed APK lands on the `woelkchen-apk` branch.

**The page** (`app/src/main/assets/app/js`)
- `core.js` texts (en, de, cs), data, next two hours · `ui.js` forecast, search, settings, position · `models.js` comparison, "who was right", "how the mix works" · `radar.js` map
- `mix.js` the Wölkchen mix (learns from 30 days) · `learn.js` measurements and past forecasts · `flow.js` how the rain moves · `rain.js` + `rainworker.js` radar pictures to amounts and to our own forecast, from RainViewer, from Europe's official radar (`opera.js`) or, without any radar, from satellites (LibreWXR)
- `scene.js` animated landscape · `cloud.js` the cloud on its own layer, and what it does when tapped

**The phone side** (`app/src/main/java`)
- `WeatherWidget` + `WidgetPainter`, `Alerts` (rain notifications), `Locator`, `Words` (languages)
- `Weather` (small forecast for both) with `Mix`, `WorldRadar`, `Opera`, `Flow`: the same rules as `ui.js` (blend), `mix.js`, `rain.js`, `opera.js`, `flow.js`. **Change both sides together.**

**The web version** for iPhones (`web/`, built with `python3 tools/web.py OUTDIR`)
- The same page plus `web.js` (position, place names, install hint, updates), `web.css` and `sw.js` (starts offline). No widget, no alerts. Meant for the public repo `woelkchen`, GitHub Pages.
- Tested with `tools/test/web.py`; change `tools/test/web.txt` to run it in WebKit with live weather.

**Tools**
- `tools/art.py` widget landscapes and icons from the same drawings · `tools/font.py` adds Czech, Polish … letters to Fredoka
- `tools/test/ui.py` pictures of the page with recorded data · `live.py` against the live services · `phone.py` on a virtual phone (change `phone.txt` to start it; `first.txt` runs the first start on five phones at once)
- `tools/test/jvm` draws the widget on a normal computer at thousands of sizes and looks for overlapping words; compares mix and radar with the page; `TryOpera` + `opera_test.js` do the same for Europe's radar
- `tools/test/mix_test.js` and `flow_test.js` how good are mix and rain forecast? (needs recorded data from `tools/data`)

**GitHub Actions minutes are limited** in this private repo (they ran out in December 2026): the virtual phone takes about 20 minutes a run, a build 2, collecting data up to 12. Test locally first (`ui.py`, `web.py` in Chromium, `jvm`), then start the virtual phone once, at the end.

Test results, December 2026. Temperature, 150 days, 9 places, 1 to 7 days ahead, mean error: mix 1.29°, mean of five models 1.40°, Open-Meteo best match 1.60°.
Rain or no rain per day: 87 % right, best match 83 %. Own rain forecast for Central Europe (CSI, against "nothing moves"): 10 min 0.72 / 0.59, 30 min 0.51 / 0.39, 60 min 0.38 / 0.30.

**What the tests for 1.2 said** (December 2026)
- Today's temperature, newest run, Germany and Czechia: best match 0.76°, mix that has learned from the newest runs 0.68°. 16 airports in Asia, Latin America, Tenerife: 1.14° / 0.82°. Rain today: in Central Europe best match (ICON-D2, 2 km) was as good as the mix, so it stays there (`Mix.local`).
- Rain hour by hour (CSI at 1 / 3 days ahead): hourly middle of all models, scaled to the day's amount 0.46 / 0.36, before (hours of one model) 0.39 / 0.31, best match 0.42 / 0.29. Overseas the same order.
- Radar against rain reports of 652 European airports, 26 to 27 December: RainViewer 0.37, OPERA reflectivity 0.36, OPERA rain rate 0.32 (misses light rain and snow). So RainViewer stays first (fresher, 15 KB a picture instead of 100 or more), OPERA is the second source: by hand on the map, by itself when RainViewer fails.
- RainViewer's pictures were 3 to 6 minutes older than their time says; the app counts 5.
- Extra models (JMA, CMA) did not help. Open-Meteo has no regional model for South America, Africa or Southeast Asia.

Data: Open-Meteo (CC BY 4.0, free for non-commercial use), Deutscher Wetterdienst, Bright Sky, EUMETNET OPERA (CC BY 4.0), LibreWXR (CC BY 4.0), RainViewer (personal use), Iowa Environmental Mesonet, OpenFreeMap / OpenMapTiles / OpenStreetMap.
Fonts: Fredoka and Nunito (SIL OFL). Map library: MapLibre GL JS (BSD).
