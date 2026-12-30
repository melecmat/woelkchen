# Wölkchen

Android weather app with a small cloud who lives in the forecast. GitHub Actions builds every push to this branch;
the **unsigned** APK lands on the branch `android-apk`. It is signed elsewhere: the key is not in this repository and must never be.

**The page** (`app/src/main/assets/app/js`)
- `core.js` texts (en, de, cs), data, next two hours · `ui.js` forecast, search, settings, position · `models.js` comparison, "who was right", "how the mix works" · `radar.js` map · `sea.js` the sea at places on the coast
- `mix.js` the Wölkchen mix (learns from 30 days) · `learn.js` measurements and past forecasts · `flow.js` how the rain moves · `rain.js` + `rainworker.js` radar pictures to amounts and to our own forecast, from RainViewer, from Europe's official radar (`opera.js`) or, without any radar, from satellites (LibreWXR)
- `tour/` the Tour tab, a page of its own in a frame: `land.js` heights from Mapterhorn (AWS terrain tiles when that fails) and names for any area · `live.js` MET Norway, Open-Meteo and what stations just measured · `seen.js` what the satellite sees · `model.js` temperature, wind, rain and clouds at any height, no browser needed · `cloud.js` clouds in 3D · `sun.js` sun and mountain shade · `app.js` picture, tours, panel. It talks to the app with `parent.onTour(…)` and `window.onHost(…)`, see `ui.js`
- `scene.js` animated landscape · `cloud.js` the cloud on its own layer, and what it does when tapped

**The phone side** (`app/src/main/java`)
- `MainActivity` takes shared links and GPX files, `MapySheet` opens a Mapy.cz link and presses the site's own Export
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

**Tests in GitHub Actions** (free, the repository is public): a push that touches the page or `tools/probe` runs `tools/test/tour.py` against the live services for ten places, results on branch `probe`; one that touches `tools/phone` tries the Tour on a virtual phone, results on branch `phone-a` (`tools/phone/mode.txt` says which steps).

Test results, December 2026. Temperature, 150 days, 9 places, 1 to 7 days ahead, mean error: mix 1.29°, mean of five models 1.40°, Open-Meteo best match 1.60°.
Rain or no rain per day: 87 % right, best match 83 %. Own rain forecast for Central Europe (CSI, against "nothing moves"): 10 min 0.72 / 0.59, 30 min 0.51 / 0.39, 60 min 0.38 / 0.30.

**What the tests for 1.2 said** (December 2026)
- Today's temperature, newest run, Germany and Czechia: best match 0.76°, mix that has learned from the newest runs 0.68°. 16 airports in Asia, Latin America, Tenerife: 1.14° / 0.82°. Rain today: in Central Europe best match (ICON-D2, 2 km) was as good as the mix. Until 2.1 it stayed there; since 2.2 the mix counts for rain everywhere, so that amount, chance and symbol belong together.
- Rain hour by hour (CSI at 1 / 3 days ahead): hourly middle of all models, scaled to the day's amount 0.46 / 0.36, before (hours of one model) 0.39 / 0.31, best match 0.42 / 0.29. Overseas the same order.
- Radar against rain reports of 652 European airports, 26 to 27 December: RainViewer 0.37, OPERA reflectivity 0.36, OPERA rain rate 0.32 (misses light rain and snow). So RainViewer stays first (fresher, 15 KB a picture instead of 100 or more), OPERA is the second source: by hand on the map, by itself when RainViewer fails.
- RainViewer's pictures were 3 to 6 minutes older than their time says; the app counts 5.
- Extra models (JMA, CMA) did not help. Open-Meteo has no regional model for South America, Africa or Southeast Asia.

**What the tests for 2.3 said** (December 2026)
- Sun: `tour/js/sun.js` agrees with an ephemeris within 0.02° above the horizon. Mountain shade against measured sunshine (10 minutes) of 18 Austrian valley stations, 159 windows in December, February and June: first and last ray 0 minutes off in the middle, 85 % within 10 minutes, 89 % within 20. The quick shadow of the 3D picture agrees with exact rays for 97.5 to 99.4 % of the points. Trees and houses are not in it.
- Warmth in the sun ("feels like") after Steadman, at most 8°, a rough estimate that nobody measured here.
- Exposed ridges: 11 of 12 known summits and ridges found, all tested valleys and slopes left alone, 0.8 to 3.7 % of the land marked. The app warns when the free air there blows with 30 km/h or more and shows no gusts of its own, because nothing could check them.
- Sea (`js/sea.js`) against 39 buoys: waves 0.26 m mean error, never more than one class too low; water 0.48°. Currents and tides have not been checked (Open-Meteo itself calls them limited near the coast). The grades follow the limits of Canoeing Ireland; wind from land to sea counts one force more, the second strongest of six wind models decides.
- Closed trails, warnings and avalanches are links to the official places, never our own calculation.
- The virtual phone hangs now and then under the 3D picture, its own home screen too. Drawing one picture costs as much as in 2.2.

**What the tests for 2.2 said** (December 2026; 15 German stations, 10 to 14 days in each season, forecasts one day ahead, measured sunshine and rain)
- Symbols: the middle of the models' weather codes was badly wrong (sun for cloudy or the other way round) in 11.4 % of the hours of daylight, their mean cloud cover with the limits 50 and 85 % in 3.6 %. Measured sunshine per symbol: 87, 53 and 12 % of the time. The day's symbol from its hours of daylight: 0.7 % badly wrong.
- Chance of rain per hour (Brier skill): ensembles 0.40, share of the seven models that see rain 0.46, the mean of both 0.50 (April only). For a whole day the highest hour is far too low (0.47); the share of models with 0.1, 0.3 and 1 mm, read off with a curve that flattens with the days ahead, reaches 0.72, 0.62, 0.41 and 0.11 for 1, 3, 5 and 7 days.
- Gusts: best match 5.3 km/h mean error, the mean of four models 5.9 and much too weak in storms, so gusts stay with best match.
- `tools/probe/record.py` keeps all answers of a moment, `tools/test/same.py` plays them back and compares page and widget line by line.

**What the tests for 2.0 said** (December 2026)
- Temperature at 101 Austrian stations, 12 days: Open-Meteo at the station's height 0.8° to 1.5° mean error, worst in narrow valleys. On free summits a part of the free air (soundings of the model) helps, in high valleys at the same height it hurts, so `land.js` measures how free a place stands.
- Between the points that are asked the error grows from 1.3° to 1.6°, so a tour asks along its way. Measurements bring back 0.1° on a normal day and more than 1° on days with cold air in the valleys (Ötztal, 29 December: 2.3° to 1.2°, each station predicted without itself).
- Amount of clouds, 12 days, 7 models against the cloud mask of EUMETSAT: on the Canaries every model saw too little (12 to 22 points of 100). Since 2.1 `seen.js` corrects amount and top with the satellite: error 29 to 20 points after 2 hours and to 25 after 24 hours on islands, inland 18 to 15 after 2 hours and nothing after 8. Five models instead of two miss less often by more than 50 points (21 % to 17 %).
- Top of the clouds: where mountains look out, the satellite picture and the land give it to about 100 m; the height layer agrees within about 200 m, the humidity profile within about 200 m on average too.
- At night the mask takes cold valleys for clouds. Without a cloud height at the same place it is ignored.
- Bottom of the clouds against 26 airports: 76 % within 300 m on islands, 46 % in Central Europe, 37 % in Alpine valleys.

Data: MET Norway (CC BY 4.0), Mapterhorn and Terrain Tiles on AWS, GeoSphere Austria, Lawinenwarndienst Tirol, MeteoSwiss, ČHMÚ, Aviation Weather Center, Waymarked Trails, EUMETSAT, NASA GIBS, Open-Meteo (CC BY 4.0, free for non-commercial use), Deutscher Wetterdienst, Bright Sky, EUMETNET OPERA (CC BY 4.0), LibreWXR (CC BY 4.0), RainViewer (personal use), Iowa Environmental Mesonet, OpenFreeMap / OpenMapTiles / OpenStreetMap.
Fonts: Fredoka and Nunito (SIL OFL). Map library: MapLibre GL JS (BSD).
