# Maps

Use a map when *where* matters: battles and fronts, treaties, journeys and campaigns, the spread of an idea or a disease, colonies, trade routes, physical geography. The page draws world land outlines (Natural Earth, 1:50m) with no modern borders, so historical maps show no anachronistic states. Draw historical states as areas.

```html
<figure class="map" data-box="LON_W,LAT_S,LON_E,LAT_N"><figcaption>CAPTION</figcaption><ul>
<li data-at="LON,LAT" data-note="WHAT HAPPENED HERE">Place</li>
<li data-at="LON,LAT" class="cloze" data-note="…">Place the student must name</li>
<li data-line="LON,LAT LON,LAT LON,LAT" data-step="1" data-c="3" data-note="1630: …">Route</li>
<li data-area="LON,LAT LON,LAT LON,LAT LON,LAT" data-c="2">Region</li>
</ul></figure>
```

- Coordinates are decimal degrees, **longitude first** (Paris is `2.35,48.86`; west and south are negative). `data-box` frames the map. Leave a margin of a few degrees around the items.
- `data-at` is a point, `data-line` a route (2 or more points, drawn with an arrow), `data-area` a polygon (3 or more points, a rough outline is enough).
- `data-c="1"…"5"` picks one of the section colours; items without it take colours in turn. A legend is built from the labels.
- `data-note` is shown when the student taps the item, and under the map during steps.
- `data-step="N"`: items with steps appear in order with a "Next" button, for campaigns, journeys and phases. Items without a step are always shown.
- `class="cloze"` hides the label until it is tapped. The "🙈 Nascondi i nomi" button hides every label, for a quiz.
- Use 3–12 items per map and at most one map per section. Take the coordinates of well-known places from memory. Check the uncertain ones in one batch of web searches, and only round to 0.1°.
- The build fails on badly formed coordinates. In the Tabellario view, all steps and labels are shown.
