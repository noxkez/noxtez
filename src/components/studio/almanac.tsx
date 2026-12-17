"use client";
import { useState, useMemo } from "react";
import {
  Body,
  Observer,
  SearchRiseSet,
  MoonPhase,
  SearchMoonPhase,
  EclipticGeoMoon,
  SunPosition,
} from "astronomy-engine";
const cities: Record<string, [number, number]> = {
  Hyderabad: [17.385, 78.487],
  Delhi: [28.61, 77.21],
  Mumbai: [19.08, 72.88],
  Chennai: [13.08, 80.27],
  Bengaluru: [12.97, 77.59],
  Kolkata: [22.57, 88.36],
  Pune: [18.52, 73.86],
  Ahmedabad: [23.02, 72.57],
  Jaipur: [26.91, 75.79],
  Visakhapatnam: [17.69, 83.22],
  Vijayawada: [16.51, 80.65],
  Tirupati: [13.63, 79.42],
  Kochi: [9.93, 76.27],
  Varanasi: [25.32, 82.97],
  Lucknow: [26.85, 80.95],
  Guwahati: [26.14, 91.74],
};
const names =
  "Pratipada Dwitiya Tritiya Chaturthi Panchami Shashthi Saptami Ashtami Navami Dashami Ekadashi Dwadashi Trayodashi Chaturdashi".split(
    " ",
  );
const stars =
  "Ashwini Bharani Krittika Rohini Mrigashira Ardra Punarvasu Pushya Ashlesha Magha Purva-Phalguni Uttara-Phalguni Hasta Chitra Swati Vishakha Anuradha Jyeshtha Mula Purva-Ashadha Uttara-Ashadha Shravana Dhanishtha Shatabhisha Purva-Bhadrapada Uttara-Bhadrapada Revati".split(
    " ",
  );
const yogas =
  "Vishkambha Priti Ayushman Saubhagya Shobhana Atiganda Sukarma Dhriti Shula Ganda Vriddhi Dhruva Vyaghata Harshana Vajra Siddhi Vyatipata Variyana Parigha Shiva Siddha Sadhya Shubha Shukla Brahma Indra Vaidhriti".split(
    " ",
  );
const fmt = (d: Date | number, day = false) =>
  new Date(d).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    ...(day ? { day: "numeric", month: "short" } : {}),
  });
export default function Almanac({ rahu }: { rahu: boolean }) {
  const [city, select] = useState("Hyderabad"),
    [date, change] = useState(() => new Date(Date.now() + 19800000).toISOString().slice(0, 10));
  const result = useMemo(() => {
    if (!date || +date.slice(0, 4) < 1900 || +date.slice(0, 4) > 2100)
      return "Select a year from 1900 to 2100.";
    const start = new Date(date + "T00:00:00+05:30"),
      obs = new Observer(...cities[city], 0);
    const dawn = SearchRiseSet(Body.Sun, obs, 1, start, 1)?.date,
      dusk = SearchRiseSet(Body.Sun, obs, -1, start, 1)?.date;
    if (!dawn || !dusk) return "No daylight interval for this date.";
    const weekday = new Date(date).getUTCDay(),
      span = +dusk - +dawn;
    const interval = (n: number, total: number) =>
      fmt(+dawn + (n * span) / total) + " – " + fmt(+dawn + ((n + 1) * span) / total);
    const base =
      dawn.toLocaleDateString("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" }) +
      " · Sunrise " +
      fmt(dawn) +
      " · Sunset " +
      fmt(dusk) +
      " IST";
    if (rahu)
      return (
        base +
        "\nRahu Kaal · " +
        interval([7, 1, 6, 4, 5, 3, 2][weekday], 8) +
        "\nAbhijit Muhurat · " +
        (weekday === 3 ? "Traditionally skipped on Wednesday" : interval(7, 15)) +
        "\nGulika · " +
        interval([6, 5, 4, 3, 2, 1, 0][weekday], 8)
      );
    const phase = MoonPhase(dawn),
      idx = Math.floor(phase / 12),
      half = Math.floor(phase / 6);
    const end = SearchMoonPhase(((idx + 1) * 12) % 360, dawn, 3)?.date;
    const offset = 23.856 + ((+dawn - Date.UTC(2000, 0, 1)) / 31557600000) * 0.013969;
    const moon = EclipticGeoMoon(dawn).lon - offset,
      sun = SunPosition(dawn).elon - offset;
    const sector = (x: number) => Math.floor((((x + 720) % 360) * 27) / 360);
    const karana =
      half === 0
        ? "Kimstughna"
        : half >= 57
          ? ["Shakuni", "Chatushpada", "Naga"][half - 57]
          : ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"][(half - 1) % 7];
    return (
      base +
      "\n" +
      (idx < 15 ? "Shukla" : "Krishna") +
      " Paksha · " +
      (names[idx % 15] ?? (idx === 14 ? "Purnima" : "Amavasya")) +
      (end ? " until " + fmt(end, true) : "") +
      "\nNakshatra · " +
      stars[sector(moon)] +
      "\nYoga · " +
      yogas[sector(moon + sun)] +
      "\nKarana · " +
      karana
    );
  }, [city, date, rahu]);
  return (
    <div className="lab">
      <div className="visual-row">
        <label className="field">
          City
          <select value={city} onChange={(e) => select(e.target.value)}>
            {Object.keys(cities).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Date
          <input
            type="date"
            min="1900-01-01"
            max="2100-12-31"
            value={date}
            onChange={(e) => change(e.target.value)}
          />
        </label>
      </div>
      <output className="answer">{result}</output>
      <p>
        {rahu
          ? "Traditional daylight segments. This gives general intervals only and does not select a personalized auspicious time."
          : "Calculated at local sunrise from the Moon and Sun. Uses an approximate Lahiri offset for nakshatra and yoga."}{" "}
        Local calendars may differ by convention.
      </p>
    </div>
  );
}
