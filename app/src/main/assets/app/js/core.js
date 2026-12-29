/* Wölkchen core: language, time, preferences, talking to the phone, fetching and fusing weather data. */
(function (root) {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const N = root.Native || null; // Android bridge, absent in a desktop browser

  /* ---------- preferences ---------- */
  const DEF = {
    places: [], sel: '', gps: null, lang: 'auto', model: 'mix',
    alerts: { on: false, place: 'gps', lead: 30, min: 'any', quiet: true, from: 22, to: 7, bg: false },
    widgetPlace: 'sel', chart: { v: 'temperature_2m', days: 5, off: ['gfs', 'gem'], sum: true }, check: { v: 'temperature_2m', lead: 3, span: 30, m: '' }
  };
  let prefs;
  try { prefs = JSON.parse((N ? N.loadPrefs() : localStorage.getItem('prefs')) || 'null'); } catch (e) { prefs = null; }
  prefs = Object.assign({}, DEF, prefs || {}); prefs.alerts = Object.assign({}, DEF.alerts, prefs.alerts); prefs.chart = Object.assign({}, DEF.chart, prefs.chart); prefs.check = Object.assign({}, DEF.check, prefs.check);
  function save() { const s = JSON.stringify(prefs); try { N ? N.savePrefs(s) : localStorage.setItem('prefs', s); } catch (e) { /* keep going */ } }
  const info = () => { try { return N ? JSON.parse(N.info()) : { lang: navigator.language.slice(0, 2), notif: false, battery: true, loc: false, bg: false, widget: true, version: 'dev', xiaomi: true }; } catch (e) { return {}; } };

  /* ---------- language ---------- */
  const DICT = {
    en: {
      trail: 'Trail', satPic: 'Satellite', satSeen: 'taken', satNoPic: 'No satellite picture right now.', gustsTo: 'gusts to', forecast: 'Forecast', radar: 'Radar', models: 'Models', settings: 'Settings', search: 'Find a place', searchHint: 'City, village, mountain, postcode', here: 'Where I am now', hereSub: 'Uses your phone’s location', saved: 'Saved places', noHit: 'Nothing found. Try another spelling?', feels: 'Feels like', hi: 'High', lo: 'Low', now: 'Now', today: 'Today', tomorrow: 'Tomorrow',
      clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog', drizzle: 'Drizzle', rain: 'Rain', heavy: 'Heavy rain', thunder: 'Thunderstorm', snow: 'Snow', sleet: 'Sleet', sunny: 'Sunny', mostlyclear: 'Mostly clear',
      next2: 'Next two hours', rainIn: '{w} in about {m} min', rainNow: '{w} for at least two more hours', rainStops: '{w}, stops in about {m} min', rainUntil: 'until about {t}', light: 'light', moderate: 'moderate', strong: 'strong', hourly: 'Hour by hour', rainLeg: 'Rain: chance and mm', windLeg: 'Wind, light: gusts, km/h', daily: '16 days', dailyHint: 'Thick bar: forecast. Thin line: where the high and the low will land with about 80 % probability. The longer the line and the paler the bar, the less certain the day.', weeks: 'Weeks and months ahead', weeksHint: 'A tendency compared with the usual weather for the season, not a forecast for single days.', warmer: 'warmer', colder: 'colder', usual: 'as usual', wetter: 'wetter', drier: 'drier', than: 'than usual', rainw: 'rain',
      wind: 'Wind', gusts: 'gusts', humidity: 'Humidity', dew: 'dew point', uv: 'UV index', uvmax: 'max today', sun: 'Sun', pressure: 'Pressure', vis: 'Visibility', moon: 'Moon', rise: 'up', set: 'down', prob: 'chance', sunshine: 'sunshine',
      uv0: 'low', uv1: 'moderate', uv2: 'high', uv3: 'very high', updated: 'Updated {t}', offline: 'No connection. Showing the forecast from {t}.', fail: 'Could not load the weather. Check your connection, then try again.', retry: 'Try again', loading: 'Looking at the sky …',
      m0: 'new moon', m1: 'waxing crescent', m2: 'first quarter', m3: 'waxing gibbous', m4: 'full moon', m5: 'waning gibbous', m6: 'last quarter', m7: 'waning crescent',
      live: 'Rain radar', model48: 'Next 60 hours', measured: 'measured', icon: 'ICON model', loadingR: 'Loading radar …', loadingS: 'Loading satellite …', radarFail: 'Radar did not load.', noData: 'no radar',
      temp: 'Temperature', rainV: 'Rain', windV: 'Wind', cloudV: 'Clouds', agree: 'Models agree', agreeSome: 'Some spread', agreeNo: 'Models disagree', middle: 'Middle of all models', cmpTitle: 'Model comparison', tableT: 'Day by day', tapModel: 'Tap a model to hide or show it in the chart.', use: 'Forecast shown in the app', useHint: 'Changes the Forecast tab, the widget and the alerts.', mix: 'Wölkchen mix', scoreT: 'Who was right lately?', srcModel: 'from the weather model', scoreRun: 'Comparing …', scoreObs: 'the weather station {s} ({d} km away)', scoreAna: 'the later best estimate', hidden: 'hidden', range: 'up to {n}',
      alerts: 'Rain alerts', alertsOn: 'Tell me before it rains', alertsSub: 'Also for snow. Off unless you want it.', forPlace: 'Place', lead: 'How long before', min: '{n} min', strength: 'From', any: 'any rain', mod: 'moderate rain', quiet: 'Quiet at night', quietSub: 'No alerts from {a} to {b}', bg: 'Follow me while the app is closed', bgSub: 'Needs the location setting “Allow all the time”. Without it, alerts use the place where you last opened the app.', reliable: 'So alerts arrive on time', notifOk: 'Notifications', notifFix: 'Allow notifications', batOk: 'Battery: no restrictions', batFix: 'Lift battery restrictions', auto: 'Allow autostart (Xiaomi)', autoSub: 'HyperOS otherwise stops apps in the background.', test: 'Send a test alert', widget: 'Widget', widgetAdd: 'Add to home screen', widgetPlace: 'Widget shows', sameApp: 'Same place as the app', lang: 'Language', auto2: 'Like the phone', sources: 'Where the data comes from', allow: 'Allow', ok: 'on', open: 'Open', locDenied: 'Location is switched off or not allowed.', locFail: 'Could not find your location. Try again outdoors or search for the place.', remove: 'Remove', savep: 'Save',
      src: 'Forecast, models, ensembles and place search: Open-Meteo.com (CC BY 4.0), with data from DWD, ECMWF, NOAA, Météo-France, UK Met Office, MeteoSwiss, ČHMÚ, ECCC and Google. Radar in and around Germany: Deutscher Wetterdienst, partly via Bright Sky. Radar elsewhere: RainViewer, in Europe also EUMETNET OPERA (CC BY 4.0), the forecast from it by Wölkchen. Rain estimated from satellites where there is no radar: LibreWXR (CC BY 4.0) with data from NOAA. Measurements: DWD stations via Bright Sky, airports via Iowa Environmental Mesonet. Satellite pictures: Meteosat, © EUMETSAT, and GOES and Himawari via NASA GIBS. The Tour names its own sources. Map: OpenFreeMap, © OpenMapTiles, data from OpenStreetMap.',
      dryTill: 'Dry until about {t}',
      thenWet: 'then {w}',
      chance: '{p} % chance',
      drySight: 'No rain in sight',
      drySub: 'for at least {n}',
      nowcast: 'forecast from radar',
      flow: 'own forecast from radar',
      flowShort: 'Radar, own forecast',
      rvNote: 'The forecast is worked out by Wölkchen from how the rain moves. Good for about an hour, then only a hint.',
      noFlow: 'Zoom in for a forecast.', satNote: 'There is no radar here. The rain is estimated from satellite pictures, so place and strength can be off.', satName: 'Satellite', satFlow: 'own forecast from satellite', satellite: 'estimated from satellite', otherRadar: 'Compare with {s}',
      to: 'to',
      dirs: 'N,NE,E,SE,S,SW,W,NW',
      sumOn: 'Added up',
      sumOff: 'Per period',
      sumTitle: 'Rain, added up from now (mm)',
      perTitle: 'Rain in {n} h each (mm)',
      before: 'Forecast made',
      before2: 'ahead',
      
      
      last: 'Last',
      measuredS: 'measured',
      laterS: 'later estimate',
      scMax: 'Highest temperature of the day (°C)',
      scRain: 'Rain per day (mm)',
      scWind: 'Wind, mean of the day (km/h)',
      scCloud: 'Clouds, mean of the day (%)',
      scHint: 'Average error, smaller is better. Compared with {s}. Tap a model to see it in the chart.',
      scHintR: 'Days on which “rain or no rain” (from 1 mm) was right, then the average error of the amount. Compared with {s}. Tap a model to see it in the chart.',
      scMiss: '{n} missed',
      scFake: '{n} false alarms', scFake1: '1 false alarm',
      scMixNote: 'The mix counts as it would have been: with what was known on the day of the forecast.',
      how: 'How the mix works',
      howT: 'How the Wölkchen mix works',
      h1: 'Seven models',
      p1: 'Seven weather models from six weather services calculate the weather on their own: ECMWF (two), DWD, UK Met Office, NOAA, Météo-France and Canada. None of them is always the best. A good mix is closer on average than any single one.',
      h2: 'Temperature: learns every day',
      p2: 'Wölkchen compares the forecasts of the last 30 days with {s}. It learns two things: how far a model is usually off here, separately for night, morning, afternoon and evening, and how reliable it is. The usual error is taken off, and reliable models count more.',
      p2t: 'Right now for {p}, three days ahead',
      p2w: 'counts',
      p2b: 'usual error',
      p2n: 'Nothing has been learned for this place yet. Until then the plain average of five models counts, in Central Europe from the day after tomorrow on.',
      h3: 'Rain, clouds and wind',
      p3: 'It rains when at least half of the models see rain in that hour. The chance of rain comes half from many runs of one model (an ensemble) and half from how many of the seven models agree. Without rain, the average cloud cover decides: sun below 50 %, sun and cloud up to 85 %, cloudy above. The symbol of a day sums up its hours of daylight. In Europe, Africa and much of Asia, satellite pictures show the clouds of the last 24 hours and correct the hours ahead. Wind is an average, gusts come from the best local model.',
      h4: 'Today and the next two hours',
      p4: 'Today’s temperature comes from the mix too, corrected by the usual error of the newest calculations. Rain today comes from a fine 2 km model in Central Europe (“Best match” of Open-Meteo), which was as good as the mix there, and from the mix everywhere else. The next two hours come from the rain radar.',
      h5: 'From day 9 on',
      p5: 'Far ahead, the average of 51 slightly different runs (an ensemble) counts more and more. Single days are only a tendency by then.',
      h6: 'The thin line',
      p6: 'It shows where the high and the low will land with about 80 % probability. It comes from the 51 runs, but it is never much shorter than the errors in the test below. Where the runs end, it keeps growing.',
      h7: 'How good is it?',
      p7: 'Tested with 150 days of old forecasts for 9 places in Germany and Czechia, 1 to 7 days ahead. Average error of the temperature:',
      p7a: 'Plain average of five',
      p7b: 'Rain or no rain was right on 87 % of the days, against 83 % for “Best match”. At 14 airports in Southeast Asia and Latin America the temperature was 1.1° off, against 1.6°.',
      youAre: 'You are in {p}',
      showIt: 'Show',
      welcome: 'Hello, I’m Wölkchen!',
      welcomeSub: 'Where shall I look at the sky?',
      useLoc: 'Use my location',
      findPlace: 'Find a place',
      locating: 'Looking for you …',
      widgetGps: 'The widget follows you only with the location setting “Allow all the time”.'
    },
    de: {
      trail: 'Tour', satPic: 'Satellit', satSeen: 'aufgenommen', satNoPic: 'Gerade gibt es kein Satellitenbild.', gustsTo: 'Böen bis', forecast: 'Vorhersage', radar: 'Radar', models: 'Modelle', settings: 'Einstellungen', search: 'Ort suchen', searchHint: 'Stadt, Dorf, Berg, Postleitzahl', here: 'Wo ich gerade bin', hereSub: 'Nutzt den Standort des Handys', saved: 'Gespeicherte Orte', noHit: 'Nichts gefunden. Andere Schreibweise?', feels: 'Gefühlt', hi: 'Max', lo: 'Min', now: 'Jetzt', today: 'Heute', tomorrow: 'Morgen',
      clear: 'Klar', partly: 'Teils bewölkt', cloudy: 'Bewölkt', fog: 'Nebel', drizzle: 'Nieselregen', rain: 'Regen', heavy: 'Starker Regen', thunder: 'Gewitter', snow: 'Schnee', sleet: 'Schneeregen', sunny: 'Sonnig', mostlyclear: 'Meist klar',
      next2: 'Nächste zwei Stunden', rainIn: '{w} in etwa {m} min', rainNow: '{w}, noch mindestens zwei Stunden', rainStops: '{w}, hört in etwa {m} min auf', rainUntil: 'bis etwa {t}', light: 'leicht', moderate: 'mäßig', strong: 'stark', hourly: 'Stunde für Stunde', rainLeg: 'Regen: Risiko und mm', windLeg: 'Wind, hell: Böen, km/h', daily: '16 Tage', dailyHint: 'Dicker Balken: Vorhersage. Dünne Linie: Dort landen Höchst- und Tiefstwert mit etwa 80 % Wahrscheinlichkeit. Je länger die Linie und je blasser der Balken, desto unsicherer der Tag.', weeks: 'Wochen und Monate danach', weeksHint: 'Eine Tendenz im Vergleich zum üblichen Wetter der Jahreszeit, keine Vorhersage für einzelne Tage.', warmer: 'wärmer', colder: 'kälter', usual: 'wie üblich', wetter: 'nasser', drier: 'trockener', than: 'als üblich', rainw: 'Regen',
      wind: 'Wind', gusts: 'Böen', humidity: 'Luftfeuchte', dew: 'Taupunkt', uv: 'UV-Index', uvmax: 'Höchstwert heute', sun: 'Sonne', pressure: 'Luftdruck', vis: 'Sicht', moon: 'Mond', rise: 'auf', set: 'unter', prob: 'Risiko', sunshine: 'Sonne',
      uv0: 'niedrig', uv1: 'mäßig', uv2: 'hoch', uv3: 'sehr hoch', updated: 'Stand {t}', offline: 'Keine Verbindung. Vorhersage von {t}.', fail: 'Das Wetter lässt sich nicht laden. Prüfe die Verbindung und versuch es noch mal.', retry: 'Noch mal', loading: 'Schaue in den Himmel …',
      m0: 'Neumond', m1: 'zunehmende Sichel', m2: 'erstes Viertel', m3: 'zunehmender Mond', m4: 'Vollmond', m5: 'abnehmender Mond', m6: 'letztes Viertel', m7: 'abnehmende Sichel',
      live: 'Regenradar', model48: 'Nächste 60 Stunden', measured: 'gemessen', icon: 'ICON-Modell', loadingR: 'Radar lädt …', loadingS: 'Satellitenbild lädt …', radarFail: 'Radar konnte nicht geladen werden.', noData: 'kein Radar',
      temp: 'Temperatur', rainV: 'Regen', windV: 'Wind', cloudV: 'Wolken', agree: 'Modelle sind sich einig', agreeSome: 'Etwas Streuung', agreeNo: 'Modelle sind uneinig', middle: 'Mitte aller Modelle', cmpTitle: 'Modellvergleich', tableT: 'Tag für Tag', tapModel: 'Modell antippen, um es im Diagramm aus- oder einzublenden.', use: 'Vorhersage in der App', useHint: 'Gilt für die Vorhersage, das Widget und die Warnungen.', mix: 'Wölkchen-Mix', scoreT: 'Wer lag zuletzt richtig?', srcModel: 'aus dem Wettermodell', scoreRun: 'Vergleiche …', scoreObs: 'der Wetterstation {s} ({d} km entfernt)', scoreAna: 'der späteren besten Schätzung', hidden: 'ausgeblendet', range: 'bis zu {n}',
      alerts: 'Regenwarnung', alertsOn: 'Vor Regen Bescheid sagen', alertsSub: 'Auch bei Schnee. Aus, solange du nicht willst.', forPlace: 'Ort', lead: 'Wie lange vorher', min: '{n} min', strength: 'Ab', any: 'jedem Regen', mod: 'mäßigem Regen', quiet: 'Nachts Ruhe', quietSub: 'Keine Warnungen von {a} bis {b}', bg: 'Mir folgen, auch wenn die App zu ist', bgSub: 'Braucht die Standort-Einstellung „Immer zulassen“. Sonst gilt der Ort, an dem du die App zuletzt geöffnet hast.', reliable: 'Damit Warnungen pünktlich kommen', notifOk: 'Benachrichtigungen', notifFix: 'Benachrichtigungen erlauben', batOk: 'Akku: keine Beschränkung', batFix: 'Akku-Beschränkung aufheben', auto: 'Autostart erlauben (Xiaomi)', autoSub: 'HyperOS beendet Apps sonst im Hintergrund.', test: 'Testwarnung senden', widget: 'Widget', widgetAdd: 'Zum Startbildschirm', widgetPlace: 'Widget zeigt', sameApp: 'Gleicher Ort wie die App', lang: 'Sprache', auto2: 'Wie das Handy', sources: 'Woher die Daten kommen', allow: 'Erlauben', ok: 'an', open: 'Öffnen', locDenied: 'Der Standort ist aus oder nicht erlaubt.', locFail: 'Standort nicht gefunden. Versuch es draußen noch mal oder such den Ort.', remove: 'Entfernen', savep: 'Speichern',
      src: 'Vorhersage, Modelle, Ensembles und Ortssuche: Open-Meteo.com (CC BY 4.0), mit Daten von DWD, ECMWF, NOAA, Météo-France, UK Met Office, MeteoSchweiz, ČHMÚ, ECCC und Google. Radar in und um Deutschland: Deutscher Wetterdienst, teils über Bright Sky. Radar anderswo: RainViewer, in Europa auch EUMETNET OPERA (CC BY 4.0), die Prognose daraus von Wölkchen. Regen aus Satellitenbildern, wo es kein Radar gibt: LibreWXR (CC BY 4.0) mit Daten der NOAA. Messwerte: DWD-Stationen über Bright Sky, Flughäfen über Iowa Environmental Mesonet. Satellitenbilder: Meteosat, © EUMETSAT, sowie GOES und Himawari über NASA GIBS. Die Tour nennt ihre Quellen selbst. Karte: OpenFreeMap, © OpenMapTiles, Daten von OpenStreetMap.',
      dryTill: 'Trocken bis etwa {t}',
      thenWet: 'dann {w}',
      chance: 'Risiko {p} %',
      drySight: 'Kein Regen in Sicht',
      drySub: 'mindestens {n} lang',
      nowcast: 'Prognose aus Radar',
      flow: 'eigene Prognose aus Radar',
      flowShort: 'Radar, eigene Prognose',
      rvNote: 'Die Prognose errechnet Wölkchen aus der Bewegung des Regens. Gut für etwa eine Stunde, danach nur ein Anhaltspunkt.',
      noFlow: 'Für eine Prognose näher heranzoomen.', satNote: 'Hier gibt es kein Radar. Der Regen ist aus Satellitenbildern geschätzt, Ort und Stärke können danebenliegen.', satName: 'Satellit', satFlow: 'eigene Prognose aus Satellitenbildern', satellite: 'aus Satellitenbildern geschätzt', otherRadar: 'Mit {s} vergleichen',
      to: 'bis',
      dirs: 'N,NO,O,SO,S,SW,W,NW',
      sumOn: 'Aufsummiert',
      sumOff: 'Je Zeitraum',
      sumTitle: 'Regen, ab jetzt aufsummiert (mm)',
      perTitle: 'Regen in je {n} h (mm)',
      before: 'Vorhersage von',
      before2: 'vorher',
      
      
      last: 'Letzte',
      measuredS: 'gemessen',
      laterS: 'spätere Schätzung',
      scMax: 'Höchstwert des Tages (°C)',
      scRain: 'Regen pro Tag (mm)',
      scWind: 'Wind, Tagesmittel (km/h)',
      scCloud: 'Wolken, Tagesmittel (%)',
      scHint: 'Mittlerer Fehler, kleiner ist besser. Verglichen mit {s}. Modell antippen, um es im Diagramm zu sehen.',
      scHintR: 'Tage, an denen „Regen oder kein Regen“ (ab 1 mm) stimmte, dahinter der mittlere Fehler der Menge. Verglichen mit {s}. Modell antippen, um es im Diagramm zu sehen.',
      scMiss: '{n} verpasst',
      scFake: '{n} Fehlalarme', scFake1: '1 Fehlalarm',
      scMixNote: 'Der Mix zählt so, wie er damals gewesen wäre: nur mit dem Wissen vom Tag der Vorhersage.',
      how: 'So entsteht der Mix',
      howT: 'So entsteht der Wölkchen-Mix',
      h1: 'Sieben Modelle',
      p1: 'Sieben Modelle von sechs Wetterdiensten rechnen das Wetter unabhängig voneinander: ECMWF (zwei), DWD, UK Met Office, NOAA, Météo-France und Kanada. Keines ist immer das beste. Ein guter Mix liegt im Schnitt näher dran als jedes einzelne.',
      h2: 'Temperatur: lernt jeden Tag dazu',
      p2: 'Wölkchen vergleicht die Vorhersagen der letzten 30 Tage mit {s}. Daraus lernt es zwei Dinge: wie weit ein Modell hier üblicherweise danebenliegt, getrennt nach Nacht, Vormittag, Nachmittag und Abend, und wie verlässlich es ist. Der übliche Fehler wird abgezogen, verlässliche Modelle zählen mehr.',
      p2t: 'Gerade für {p}, drei Tage voraus',
      p2w: 'zählt',
      p2b: 'üblicher Fehler',
      p2n: 'Für diesen Ort ist noch nichts gelernt. Bis dahin zählt der einfache Mittelwert von fünf Modellen, in Mitteleuropa ab übermorgen.',
      h3: 'Regen, Wolken und Wind',
      p3: 'Es regnet, wenn in der Stunde mindestens die Hälfte der Modelle Regen sieht. Das Regenrisiko kommt je zur Hälfte aus vielen Läufen eines Modells (Ensemble) und daraus, wie viele der sieben Modelle sich einig sind. Ohne Regen entscheidet die mittlere Bewölkung: unter 50 % Sonne, bis 85 % Sonne mit Wolke, darüber bewölkt. Das Symbol eines Tages fasst seine hellen Stunden zusammen. In Europa, Afrika und großen Teilen Asiens zeigen Satellitenbilder die Wolken der letzten 24 Stunden und korrigieren die nächsten Stunden. Der Wind ist ein Mittelwert, die Böen kommen vom besten lokalen Modell.',
      h4: 'Heute und die nächsten zwei Stunden',
      p4: 'Auch heute kommt die Temperatur aus dem Mix, korrigiert um den üblichen Fehler der neuesten Berechnungen. Der Regen von heute stammt in Mitteleuropa aus einem feinen 2-km-Modell („Best match“ von Open-Meteo), das dort genauso gut war, überall sonst aus dem Mix. Für die nächsten zwei Stunden gilt das Regenradar.',
      h5: 'Ab Tag 9',
      p5: 'Weit voraus zählt immer mehr der Mittelwert von 51 leicht verschiedenen Läufen (Ensemble). Einzelne Tage sind dann nur noch eine Tendenz.',
      h6: 'Die dünne Linie',
      p6: 'Sie zeigt, wo Höchst- und Tiefstwert mit etwa 80 % Wahrscheinlichkeit landen. Sie kommt aus den 51 Läufen, ist aber nie viel kürzer als die Fehler im Test unten. Wo die Läufe enden, wächst sie weiter.',
      h7: 'Wie gut ist das?',
      p7: 'Getestet mit 150 Tagen alter Vorhersagen für 9 Orte in Deutschland und Tschechien, 1 bis 7 Tage voraus. Mittlerer Fehler der Temperatur:',
      p7a: 'Mittelwert von fünf',
      p7b: '„Regen oder kein Regen“ stimmte an 87 % der Tage, bei „Best match“ an 83 %. An 14 Flughäfen in Südostasien und Lateinamerika lag die Temperatur 1,1° daneben, bei „Best match“ 1,6°.',
      youAre: 'Du bist in {p}',
      showIt: 'Anzeigen',
      welcome: 'Hallo, ich bin Wölkchen!',
      welcomeSub: 'Für welchen Ort soll ich in den Himmel schauen?',
      useLoc: 'Meinen Standort nutzen',
      findPlace: 'Ort suchen',
      locating: 'Suche dich …',
      widgetGps: 'Das Widget folgt dir nur mit der Standort-Einstellung „Immer zulassen“.'
    },
    cs: {
trail: 'Túra', satPic: 'Družice', satSeen: 'snímek', satNoPic: 'Teď není žádný družicový snímek.', gustsTo: 'nárazy do', forecast: 'Předpověď', radar: 'Radar', models: 'Modely', settings: 'Nastavení', search: 'Hledat místo', searchHint: 'Město, vesnice, hora, PSČ', here: 'Kde právě jsem', hereSub: 'Použije polohu telefonu', saved: 'Uložená místa', noHit: 'Nic jsem nenašel. Zkusit jiný zápis?', feels: 'Pocitově', hi: 'Max', lo: 'Min', now: 'Teď', today: 'Dnes', tomorrow: 'Zítra',
      clear: 'Jasno', partly: 'Polojasno', cloudy: 'Zataženo', fog: 'Mlha', drizzle: 'Mrholení', rain: 'Déšť', heavy: 'Silný déšť', thunder: 'Bouřka', snow: 'Sníh', sleet: 'Déšť se sněhem', sunny: 'Slunečno', mostlyclear: 'Skoro jasno',
      next2: 'Příští dvě hodiny', dryTill: 'Sucho asi do {t}', thenWet: 'potom {w}', chance: 'pravděpodobnost {p} %', drySight: 'Déšť v nedohlednu', drySub: 'nejméně {n}', rainIn: '{w} asi za {m} min', rainNow: '{w}, ještě nejméně dvě hodiny', rainStops: '{w}, přestane asi za {m} min', rainUntil: 'asi do {t}', light: 'slabý', moderate: 'mírný', strong: 'silný', hourly: 'Hodinu po hodině', rainLeg: 'Déšť: riziko a mm', windLeg: 'Vítr, světle: nárazy, km/h', dailyHint: 'Silný pruh: předpověď. Tenká čára: kde asi s 80% pravděpodobností skončí nejvyšší a nejnižší teplota. Čím delší čára a bledší pruh, tím nejistější den.', weeks: 'Další týdny a měsíce', weeksHint: 'Jen tendence ve srovnání s obvyklým počasím v tomto období, ne předpověď pro jednotlivé dny.', warmer: 'tepleji', colder: 'chladněji', usual: 'jako obvykle', wetter: 'vlhčeji', drier: 'sušeji', than: 'než obvykle', rainw: 'Déšť',
      wind: 'Vítr', gusts: 'nárazy', humidity: 'Vlhkost', dew: 'rosný bod', uv: 'UV index', uvmax: 'dnes nejvýš', sun: 'Slunce', pressure: 'Tlak', vis: 'Viditelnost', moon: 'Měsíc', rise: 'východ', set: 'západ', prob: 'riziko', sunshine: 'slunce',
      uv0: 'nízký', uv1: 'střední', uv2: 'vysoký', uv3: 'velmi vysoký', updated: 'Aktualizováno {t}', offline: 'Bez připojení. Předpověď z {t}.', fail: 'Počasí se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.', retry: 'Zkusit znovu', loading: 'Dívám se na oblohu …',
      m0: 'nov', m1: 'dorůstající srpek', m2: 'první čtvrť', m3: 'dorůstá', m4: 'úplněk', m5: 'couvá', m6: 'poslední čtvrť', m7: 'ubývající srpek',
      live: 'Srážkový radar', model48: 'Příštích 60 hodin', measured: 'naměřeno', nowcast: 'předpověď z radaru', flow: 'vlastní předpověď z radaru', flowShort: 'Radar, vlastní předpověď', icon: 'model ICON', rvNote: 'Předpověď počítá Wölkchen z pohybu srážek. Dobrá asi na hodinu, pak už jen orientační.', noFlow: 'Pro předpověď si mapu přibliž.', satNote: 'Tady žádný radar není. Déšť je odhadnutý ze satelitních snímků, místo i síla nemusí sedět.', satName: 'Satelit', satFlow: 'vlastní předpověď ze satelitu', satellite: 'odhad ze satelitu', otherRadar: 'Porovnat s {s}', loadingR: 'Načítám radar …', loadingS: 'Načítám snímky …', radarFail: 'Radar se nenačetl.', noData: 'bez radaru',
      temp: 'Teplota', rainV: 'Déšť', windV: 'Vítr', cloudV: 'Oblaka', agree: 'Modely se shodují', agreeSome: 'Menší rozptyl', agreeNo: 'Modely se neshodují', middle: 'Střed všech modelů', cmpTitle: 'Srovnání modelů', tableT: 'Den po dni', tapModel: 'Klepnutím na model ho v grafu skryješ nebo zobrazíš.', use: 'Předpověď v aplikaci', useHint: 'Platí pro předpověď, widget i upozornění.', mix: 'Mix Wölkchen', srcModel: 'z modelu počasí', scoreRun: 'Porovnávám …', scoreObs: 'meteostanicí {s} ({d} km daleko)', scoreAna: 'pozdějším nejlepším odhadem', hidden: 'skryto', range: 'až {n}',
      to: 'až', dirs: 'S,SV,V,JV,J,JZ,Z,SZ', sumOn: 'Součet', sumOff: 'Po úsecích', sumTitle: 'Déšť, součet od teď (mm)', perTitle: 'Déšť po {n} h (mm)',
      scoreT: 'Kdo měl v poslední době pravdu?', before: 'Předpověď', before2: 'předem', last: 'Posledních', measuredS: 'naměřeno', laterS: 'pozdější odhad', scMax: 'Nejvyšší teplota dne (°C)', scRain: 'Déšť za den (mm)', scWind: 'Vítr, denní průměr (km/h)', scCloud: 'Oblačnost, denní průměr (%)', scHint: 'Průměrná chyba, menší je lepší. Porovnáno s {s}. Klepni na model a uvidíš ho v grafu.', scHintR: 'Dny, kdy předpověď „prší nebo neprší“ (od 1 mm) vyšla, za nimi průměrná chyba množství. Porovnáno s {s}. Klepni na model a uvidíš ho v grafu.', scMiss: '{n}× zmeškáno', scFake: '{n}× planý poplach', scFake1: '1× planý poplach', scMixNote: 'Mix se počítá tak, jak by tehdy vyšel: jen s tím, co se vědělo v den předpovědi.',
      how: 'Jak mix vzniká', howT: 'Jak vzniká mix Wölkchen', h1: 'Sedm modelů', p1: 'Sedm modelů od šesti meteorologických služeb počítá počasí nezávisle na sobě: ECMWF (dva), DWD, UK Met Office, NOAA, Météo-France a Kanada. Žádný není vždy nejlepší. Dobrý mix je v průměru přesnější než kterýkoli z nich.',
      h2: 'Teplota: učí se každý den', p2: 'Wölkchen porovnává předpovědi za posledních 30 dní s {s}. Učí se z toho dvě věci: o kolik se tu který model obvykle mýlí, zvlášť pro noc, dopoledne, odpoledne a večer, a jak je spolehlivý. Obvyklá chyba se odečte a spolehlivé modely mají větší váhu.', p2t: 'Právě teď pro {p}, tři dny dopředu', p2w: 'váha', p2b: 'obvyklá chyba', p2n: 'Pro toto místo se Wölkchen zatím nic nenaučil. Do té doby platí prostý průměr pěti modelů, ve střední Evropě od pozítří.',
      h3: 'Déšť, oblaka a vítr', p3: 'Prší, když v dané hodině vidí déšť aspoň polovina modelů. Riziko deště vychází napůl z mnoha výpočtů jednoho modelu (ensemble) a napůl z toho, kolik ze sedmi modelů se shodne. Bez deště rozhoduje průměrná oblačnost: do 50 % slunce, do 85 % slunce s mrakem, nad tím zataženo. Symbol dne shrnuje jeho světlé hodiny. V Evropě, Africe a velké části Asie ukazují družicové snímky mraky posledních 24 hodin a opravují hodiny před námi. Vítr je průměr, nárazy jsou z nejlepšího místního modelu.', h4: 'Dnes a příští dvě hodiny', p4: 'I dnešní teplota je z mixu, opravená o obvyklou chybu nejnovějších výpočtů. Dnešní déšť pochází ve střední Evropě z jemného 2km modelu („Best match“ od Open-Meteo), který tam byl stejně dobrý, všude jinde z mixu. Pro příští dvě hodiny platí srážkový radar.', h5: 'Od 9. dne', p5: 'Daleko dopředu má čím dál větší váhu průměr 51 mírně odlišných výpočtů (ensemble). Jednotlivé dny jsou pak už jen tendence.', h6: 'Tenká čára', p6: 'Ukazuje, kde asi s 80% pravděpodobností skončí nejvyšší a nejnižší teplota. Vychází z 51 výpočtů, ale nikdy není o mnoho kratší než chyby v testu níže. Kde výpočty končí, roste dál.', h7: 'Jak je to přesné?', p7: 'Vyzkoušeno na 150 dnech starých předpovědí pro 9 míst v Německu a Česku, 1 až 7 dní dopředu. Průměrná chyba teploty:', p7a: 'Průměr pěti modelů', p7b: '„Prší nebo neprší“ vyšlo v 87 % dní, u „Best match“ v 83 %. Na 14 letištích v jihovýchodní Asii a Latinské Americe se teplota lišila o 1,1°, u „Best match“ o 1,6°.',
      youAre: 'Jsi v místě {p}', showIt: 'Zobrazit', welcome: 'Ahoj, já jsem Wölkchen!', welcomeSub: 'Kde se mám podívat na oblohu?', useLoc: 'Použít moji polohu', findPlace: 'Najít místo', locating: 'Hledám tě …',
      alerts: 'Upozornění na déšť', alertsOn: 'Dát vědět, než začne pršet', alertsSub: 'I když má sněžit. Vypnuto, dokud nechceš.', forPlace: 'Místo', lead: 'Jak dlouho předem', min: '{n} min', strength: 'Od', any: 'každého deště', mod: 'mírného deště', quiet: 'V noci klid', quietSub: 'Bez upozornění od {a} do {b}', bg: 'Sledovat mě, i když je aplikace zavřená', bgSub: 'Potřebuje nastavení polohy „Povolit vždy“. Jinak platí místo, kde byla aplikace naposledy otevřená.', reliable: 'Aby upozornění chodila včas', notifOk: 'Oznámení', notifFix: 'Povolit oznámení', batOk: 'Baterie: bez omezení', batFix: 'Zrušit omezení baterie', auto: 'Povolit automatické spuštění (Xiaomi)', autoSub: 'HyperOS jinak aplikace na pozadí ukončuje.', test: 'Poslat zkušební upozornění', widget: 'Widget', widgetAdd: 'Přidat na plochu', widgetPlace: 'Widget ukazuje', widgetGps: 'Widget tě sleduje jen s nastavením polohy „Povolit vždy“.', sameApp: 'Stejné místo jako aplikace', lang: 'Jazyk', auto2: 'Jako telefon', sources: 'Odkud jsou data', allow: 'Povolit', ok: 'zapnuto', open: 'Otevřít', locDenied: 'Poloha je vypnutá nebo není povolená.', locFail: 'Polohu se nepodařilo zjistit. Zkus to venku nebo místo vyhledej.', remove: 'Odebrat', savep: 'Uložit',
      src: 'Předpověď, modely, ensemble a hledání míst: Open-Meteo.com (CC BY 4.0), s daty DWD, ECMWF, NOAA, Météo-France, UK Met Office, MeteoSwiss, ČHMÚ, ECCC a Google. Radar v Německu a okolí: Deutscher Wetterdienst, částečně přes Bright Sky. Radar jinde: RainViewer, v Evropě také EUMETNET OPERA (CC BY 4.0), předpověď z nich počítá Wölkchen. Déšť odhadnutý ze satelitů tam, kde radar není: LibreWXR (CC BY 4.0) s daty NOAA. Měření: stanice DWD přes Bright Sky, letiště přes Iowa Environmental Mesonet. Družicové snímky: Meteosat, © EUMETSAT, a GOES a Himawari přes NASA GIBS. Túra uvádí své zdroje sama. Mapa: OpenFreeMap, © OpenMapTiles, data z OpenStreetMap.'
    }
  };
  let LANG = 'en';
  const setLang = () => { const l = prefs.lang === 'auto' ? (info().lang || 'en') : prefs.lang; LANG = DICT[l] ? l : l === 'sk' ? 'cs' : 'en'; document.documentElement.lang = LANG; };
  setLang();
  const T = (k, v) => { let s = DICT[LANG][k]; if (s == null) s = DICT.en[k] != null ? DICT.en[k] : k; if (v) for (const q in v) s = s.replace('{' + q + '}', v[q]); return s; };
  const nd = (n) => n + ' ' + (LANG === 'de' ? (n === 1 ? 'Tag' : 'Tage') : LANG === 'cs' ? (n === 1 ? 'den' : n < 5 ? 'dny' : 'dní') : n === 1 ? 'day' : 'days');
  const loc = () => ({ de: 'de-DE', cs: 'cs-CZ' }[LANG] || 'en-GB');
  const num = (x, d) => (x == null || isNaN(x) ? '–' : (Math.abs(x) < 0.5 * Math.pow(10, -(d || 0)) ? 0 : x).toLocaleString(loc(), { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }));
  const deg = (x) => (x == null || isNaN(x) ? '–' : num(x).replace('-', '−') + '°');

  /* ---------- time: everything is a real instant in ms, shown in the place's own time zone ---------- */
  const fcache = {};
  const fmt = (ms, tz, o) => { const k = loc() + tz + JSON.stringify(o); if (!fcache[k]) fcache[k] = new Intl.DateTimeFormat(loc(), Object.assign({ timeZone: tz }, o)); return fcache[k].format(ms); };
  const hm = (ms, tz) => fmt(ms, tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const hh = (ms, tz) => hm(ms, tz).slice(0, 2);
  const dayKey = (ms, tz) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms); return p; };
  const toMs = (iso, off) => Date.parse(iso.length === 10 ? iso + 'T00:00Z' : iso + 'Z') - off * 1000;
  const keyDate = (k) => Date.parse(k + 'T12:00Z'); // noon UTC of a calendar date, format with UTC
  const now = () => (root.__NOW || Date.now());

  /* ---------- weather codes ---------- */
  function kindOf(code, cloud) {
    if (cloud != null && (code == null || code <= 3)) return root.Mix.sky(cloud); if (code == null) return 'partly';
    if (code <= 1) return 'clear'; if (code === 2) return 'partly'; if (code === 3) return 'cloudy';
    if (code === 45 || code === 48) return 'fog'; if (code <= 55) return 'drizzle'; if (code === 56 || code === 57 || code === 66 || code === 67) return 'sleet';
    if (code === 65 || code === 82) return 'heavy'; if (code <= 63 || code === 80 || code === 81) return 'rain';
    if (code <= 77 || code === 85 || code === 86) return 'snow'; return 'thunder';
  }
  const WET = { drizzle: 1, rain: 1, heavy: 1, thunder: 1, snow: 1, sleet: 1 };
  const kindName = (k, night, code) => (k === 'clear' ? (code === 1 ? T(night ? 'mostlyclear' : 'sunny') : T(night ? 'clear' : 'sunny')) : T(k));

  /* ---------- models ---------- */
  // Colour belongs to the model family; regional members of a family share the hue and are dashed.
  const MODELS = [
    { id: 'aifs', api: 'ecmwf_aifs025_single', name: 'ECMWF AIFS', by: 'EU', res: '25 km, AI', n: 15, slot: 1 },
    { id: 'ifs', api: 'ecmwf_ifs', name: 'ECMWF IFS', by: 'EU', res: '9 km', n: 15, slot: 2 },
    { id: 'icon', api: 'icon_seamless', name: 'DWD ICON', by: 'DE', res: '2–11 km', n: 7, slot: 3 },
    { id: 'ch', api: 'meteoswiss_icon_seamless', name: 'MeteoSwiss ICON', by: 'CH', res: '1–2 km', n: 5, slot: 3, dash: 1 },
    { id: 'gfs', api: 'gfs_seamless', name: 'NOAA GFS', by: 'US', res: '13–25 km', n: 16, slot: 4 },
    { id: 'wn', api: 'google_weathernext3_ensemble_mean', name: 'Google WeatherNext', by: 'US', res: '25 km, AI', n: 15, slot: 5, ens: 1 },
    { id: 'ukmo', api: 'ukmo_seamless', name: 'UK Met Office', by: 'GB', res: '2–10 km', n: 7, slot: 6 },
    { id: 'mf', api: 'meteofrance_seamless', name: 'Météo-France', by: 'FR', res: '1–11 km', n: 4, slot: 7 },
    { id: 'cz', api: 'chmi_aladin_central_europe_2km', name: 'ČHMÚ Aladin', by: 'CZ', res: '2 km', n: 3, slot: 7, dash: 1 },
    { id: 'gem', api: 'gem_seamless', name: 'GEM Canada', by: 'CA', res: '15 km', n: 10, slot: 8 }
  ];
  const model = (id) => MODELS.find((m) => m.id === id);

  /* ---------- fetching, with the last good answer kept for offline ---------- */
  const mem = {};
  const put = (k, v) => { mem[k] = v; try { localStorage.setItem('c:' + k, JSON.stringify(v)); } catch (e) { try { Object.keys(localStorage).filter((x) => x.startsWith('c:') && x !== 'c:' + k).forEach((x) => localStorage.removeItem(x)); localStorage.setItem('c:' + k, JSON.stringify(v)); } catch (e2) { /* no storage */ } } };
  const peek = (k) => { if (mem[k]) return mem[k]; try { return (mem[k] = JSON.parse(localStorage.getItem('c:' + k) || 'null')); } catch (e) { return null; } };
  const running = {};
  // Open-Meteo works through one request at a time per address and refuses more than five. So at most two are on their way.
  let busy = 0; const line = [];
  const gate = async (url, f) => { if (!url.includes('open-meteo.com')) return f(); if (busy >= 2) await new Promise((ok) => line.push(ok)); busy++; try { return await f(); } finally { busy--; const n = line.shift(); if (n) n(); } };
  const getJSON = (url, ms) => gate(url, () => ask(url, ms));
  async function browser(url, ms) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
    try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(tm); }
  }
  const asked = {}; let seq = 0;
  const phone = (url, ms) => new Promise((ok, no) => { const id = 'h' + ++seq, tm = setTimeout(() => answer(id, false, 'timeout'), ms); asked[id] = (good, body) => { clearTimeout(tm); if (!good) return no(new Error(body)); try { ok(JSON.parse(body)); } catch (e) { no(e); } }; N.http(id, url); });
  const answer = (id, good, body) => { const f = asked[id]; delete asked[id]; if (f) f(good, body); };
  // Some networks lose single connections without a word. When nothing has come back for a while, the phone asks too, over a connection of its own.
  function ask(url, ms) {
    ms = ms || 20000; if (!N || !N.http) return browser(url, ms);
    return new Promise((ok, no) => {
      let left = 1, done = false, sent = false, tm = 0; const end = (f, v) => { if (done) return; done = true; clearTimeout(tm); f(v); }, win = (v) => end(ok, v), lose = (e) => { if (/^HTTP 4/.test(e.message) || --left <= 0) end(no, e); };
      const second = () => { if (sent || done) return; sent = true; left++; phone(url, Math.max(ms, 20000)).then(win, lose); }; tm = setTimeout(second, url.includes('previous-runs') ? 14000 : 3500);
      browser(url, ms).then(win, (e) => { if (!/^HTTP/.test(e.message)) second(); lose(e); });
    });
  }
  async function cached(key, url, maxAge, force) {
    const c = peek(key); if (!force && c && now() - c.at < maxAge) return c;
    if (!running[key]) running[key] = getJSON(url, 7000).catch(async (e) => { if (/HTTP 4(?!29)/.test(e.message)) throw e; await new Promise((ok) => setTimeout(ok, 1200)); return getJSON(url, 20000); }).then((d) => { const v = { at: now(), d }; put(key, v); return v; }).finally(() => { delete running[key]; });
    try { return await running[key]; } catch (e) { if (c) return Object.assign({ stale: true }, c); throw e; }
  }
  const ll = (p) => `latitude=${p.lat.toFixed(4)}&longitude=${p.lon.toFixed(4)}&timezone=auto`;
  const pk = (p) => p.lat.toFixed(2) + ',' + p.lon.toFixed(2);
  const OM = 'https://api.open-meteo.com/v1/forecast?';
  const HOURLY = 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,dew_point_2m,uv_index,visibility,is_day,pressure_msl,snow_depth';
  const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,snowfall_sum,precipitation_probability_max,wind_gusts_10m_max,wind_speed_10m_max,sunshine_duration,moon_phase';
  const CURRENT = 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m';
  const CMPH = 'temperature_2m,precipitation,wind_speed_10m,cloud_cover,weather_code';
  const CMPD = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max';

  const load = {
    main: (p, f) => cached('m:' + pk(p), `${OM}${ll(p)}&current=${CURRENT}&hourly=${HOURLY}&daily=${DAILY}&minutely_15=precipitation,snowfall&forecast_minutely_15=16&past_days=1&forecast_days=16`, 10 * 6e4, f),
    models: (p, f) => cached('x:' + pk(p), `${OM}${ll(p)}&hourly=${CMPH}&daily=${CMPD}&past_days=1&forecast_days=16&models=${MODELS.filter((m) => !m.ens).map((m) => m.api).join(',')}`, 45 * 6e4, f),
    google: (p, f) => cached('g:' + pk(p), `https://ensemble-api.open-meteo.com/v1/ensemble?${ll(p)}&hourly=temperature_2m,precipitation,wind_speed_10m,cloud_cover&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=15&models=google_weathernext3_ensemble_mean`, 3 * 36e5, f),
    ens: (p, f) => cached('e:' + pk(p), `https://ensemble-api.open-meteo.com/v1/ensemble?${ll(p)}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=16&models=ecmwf_aifs025_ensemble`, 3 * 36e5, f),
    weeks: (p, f) => cached('w:' + pk(p), `https://seasonal-api.open-meteo.com/v1/seasonal?${ll(p)}&weekly=temperature_2m_mean,temperature_2m_anomaly,precipitation_mean,precipitation_anomaly&monthly=temperature_2m_mean,temperature_2m_anomaly,precipitation_mean,precipitation_anomaly&forecast_days=183`, 12 * 36e5, f),
    radar: (p, f) => { const t0 = new Date(Math.floor(now() / 3e5) * 3e5 - 10 * 6e4), t1 = new Date(+t0 + 135 * 6e4); return cached('r:' + pk(p), `https://api.brightsky.dev/radar?lat=${p.lat.toFixed(4)}&lon=${p.lon.toFixed(4)}&distance=1500&format=plain&date=${t0.toISOString().slice(0, 16)}Z&last_date=${t1.toISOString().slice(0, 16)}Z`, 4 * 6e4, f); },
    multi: (ps) => getJSON(`${OM}latitude=${ps.map((p) => p.lat.toFixed(3)).join()}&longitude=${ps.map((p) => p.lon.toFixed(3)).join()}&current=temperature_2m,weather_code,is_day`)
  };

  /* ---------- German radar network: is this place covered? ---------- */
  const SITES = [[54.004, 10.047], [51.125, 13.769], [49.541, 12.403], [53.564, 6.748], [51.406, 6.967], [47.874, 8.004], [51.311, 8.802], [52.46, 9.695], [50.5, 11.135], [50.11, 6.548], [49.985, 8.713], [52.649, 13.858], [48.042, 10.219], [54.176, 12.058], [48.175, 12.102], [48.585, 9.783], [52.16, 11.176]];
  const km = (a, b, c, d) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * 6371; };
  const inRadar = (lat, lon) => SITES.some((s) => km(s[0], s[1], lat, lon) < 172);

  /* ---------- the next two hours ---------- */
  // Returns {src, steps:[{t, mm}], step} with mm = mm per hour.
  async function nowcast(p, main, force) {
    if (inRadar(p.lat, p.lon)) {
      try {
        const r = await load.radar(p, force); if (!r.stale) {
          const st = r.d.radar.map((f) => { const g = f.precipitation_5; let s = 0, n = 0; for (const row of g) for (const v of row) { s += v; n++; } const m = g[g.length >> 1][g[0].length >> 1]; return { t: Date.parse(f.timestamp), mm: n ? ((s / n) * 0.5 + m * 0.5) * 0.12 : 0 }; }).filter((s) => s.t >= now() - 5 * 6e4).slice(0, 25);
          if (st.length >= 12) return { src: 'radar', step: 5, steps: st };
        }
      } catch (e) { /* fall through to the model */ }
    }
    else try { const r = await root.Rain.at(p.lat, p.lon, now()); if (r && r.steps.length >= 12) return { src: 'flow', step: 5, steps: r.steps, speed: Math.hypot(r.u, r.v) }; } catch (e) { /* no picture: the model has an idea too */ }
    const m = main.d.minutely_15; if (!m) return null; const off = main.d.utc_offset_seconds;
    return { src: 'model', step: 15, steps: m.time.map((t, i) => ({ t: toMs(t, off), mm: (m.precipitation[i] || 0) * 4 })).filter((s) => s.t >= now() - 15 * 6e4).slice(0, 9) };
  }
  const WETMM = 0.18; // below that the radar often sees drops that never reach the ground
  function readNowcast(nc, snowish) {
    if (!nc || !nc.steps.length) return null; const s = nc.steps, wet = (x) => x.mm >= WETMM; const hold = nc.step === 5 ? 2 : 1;
    const first = s.findIndex((x, i) => wet(x) && (i + 1 >= s.length || hold === 1 || wet(s[i + 1]))); const nowWet = wet(s[0]);
    const peak = Math.max(...s.map((x) => x.mm)); const level = peak < 2.5 ? 'light' : peak < 10 ? 'moderate' : 'strong';
    if (first < 0 && !nowWet) return { state: 'dry', peak };
    if (nowWet) { let e = -1; for (let i = 1; i < s.length; i++) if (!wet(s[i]) && !wet(s[Math.min(i + 1, s.length - 1)])) { e = i; break; } return { state: e < 0 ? 'wet' : 'stops', at: e < 0 ? null : s[e].t, peak, level, now: s[0].mm }; }
    let e = -1; for (let i = first + 1; i < s.length; i++) if (!wet(s[i]) && !wet(s[Math.min(i + 1, s.length - 1)])) { e = i; break; }
    return { state: 'soon', at: s[first].t, until: e < 0 ? null : s[e].t, peak, level };
  }

  root.W = { answer, $, esc, N, prefs, save, info, T, nd, cached, put, ll, pk, setLang, lang: () => LANG, num, deg, fmt, hm, hh, dayKey, toMs, keyDate, now, kindOf, kindName, WET, MODELS, model, load, peek, getJSON, inRadar, km, nowcast, readNowcast, OM };
})(window);
