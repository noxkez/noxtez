"use client";
import { useState, useEffect, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Copy, save, type EditorProps } from "./common";
const Almanac = dynamic(() => import("./almanac"), { ssr: false });
const blood = ["O−", "O+", "A−", "A+", "B−", "B+", "AB−", "AB+"];
const names = [
  "Asha · hope · Sanskrit",
  "Anand · joy · Sanskrit",
  "Arya · noble · Sanskrit",
  "Arun · dawn glow · Sanskrit",
  "Aditi · boundless · Sanskrit",
  "Bela · white · Slavic",
  "Chandra · moon · Sanskrit",
  "Diya · lamp · Hindi",
  "Deepak · lamp · Sanskrit",
  "Esha · wish · Sanskrit",
  "Farah · joy · Arabic",
  "Felix · fortunate · Latin",
  "Grace · favour · English",
  "Hari · tawny · Sanskrit",
  "Iris · rainbow · Greek",
  "Jaya · victory · Sanskrit",
  "Kiran · ray of light · Sanskrit",
  "Kavya · poetry · Sanskrit",
  "Luna · moon · Latin",
  "Mira · peace · Slavic",
  "Megha · cloud · Sanskrit",
  "Noor · light · Arabic",
  "Nila · blue · Sanskrit",
  "Oliver · associated with olive tree · English",
  "Priya · beloved · Sanskrit",
  "Ravi · sun · Sanskrit",
  "Rose · flower · English",
  "Rohan · ascending · Sanskrit",
  "Shanti · peace · Sanskrit",
  "Sofia · wisdom · Greek",
  "Surya · sun · Sanskrit",
  "Tara · star · Sanskrit",
  "Uma · a name of Parvati · Sanskrit",
  "Vijay · victory · Sanskrit",
  "Wafa · loyalty · Arabic",
  "Yuki · snow with the character 雪 · Japanese",
  "Zahra · radiant · Arabic",
];
const prompts = [
  "Who made an ordinary task easier today? Write a thank-you in one sentence.",
  "Which sound would you miss if you moved away?",
  "What did you do today that once felt difficult?",
  "Describe a moment when you felt understood.",
  "What made you smile before noon?",
  "What can you take off tomorrow’s list?",
  "What did a friend teach you this week?",
  "Which small expense brought you lasting joy?",
  "Who gave you the benefit of the doubt?",
  "What part of today would you like to repeat?",
  "When did you notice yourself being brave?",
  "What did you create that someone else enjoyed?",
  "Which place has felt like home lately?",
  "What kindness could you pass on tomorrow?",
];
const notes = {
  Focus: [
    "I can give one task my full attention.",
    "One quiet minute is enough to begin.",
    "I can choose what deserves my next hour.",
    "An unfinished page gives me a place to start.",
  ],
  Confidence: [
    "My questions belong in the room.",
    "I can learn while I try.",
    "A first draft is a decision to begin.",
    "I can take up space and make space for others.",
  ],
  Rest: [
    "I can leave some work for tomorrow.",
    "I have permission to pause.",
    "A slower afternoon still counts.",
    "I can make time to breathe before I answer.",
  ],
};
const wishes = {
  Birthday: "May this year bring you good surprises and time for the things you love.",
  Anniversary: "Here’s to the memories you share and all the adventures still ahead.",
  Wedding: "Wishing you a home full of laughter and a lifetime of friendship.",
  "Thank you": "I’m grateful for your kindness and the time you made for me.",
  Congratulations: "You worked hard for this moment. I’m so glad to celebrate it with you!",
  "New Year": "Wishing you fresh possibilities and familiar faces around the table.",
};
function Planner() {
  const [birth, set] = useState(""),
    [years, limit] = useState(85),
    [items, update] = useState<{ title: string; done: boolean }[]>([]),
    [text, write] = useState(""),
    [msg, warn] = useState("");
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("noxtez:bucket") || "[]");
      if (Array.isArray(stored)) update(stored.filter((x) => typeof x?.title === "string"));
    } catch {
      warn("Cannot open your saved goals.");
    }
  }, []);
  function persist(next: typeof items) {
    update(next);
    try {
      localStorage.setItem("noxtez:bucket", JSON.stringify(next));
    } catch {
      warn("Goals are only available in this tab.");
    }
  }
  const weeks = Math.floor((Date.now() - Date.parse(birth)) / 604800000),
    total = Math.round((years * 365.2425) / 7);
  return (
    <div className="lab">
      <div className="visual-row">
        <label className="field">
          Birthday
          <input type="date" value={birth} onChange={(e) => set(e.target.value)} />
        </label>
        <label className="field">
          Planning horizon in years
          <select value={years} onChange={(e) => limit(+e.target.value)}>
            {[50, 60, 70, 80, 85, 90, 95, 100, 110, 120].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {birth &&
        (weeks >= 0 ? (
          <>
            <output>
              {weeks.toLocaleString()} weeks lived · {Math.max(0, total - weeks).toLocaleString()} weeks to your
              chosen horizon
            </output>
            <svg
              viewBox={"0 0 520 " + 10 * Math.ceil(total / 52)}
              width="100%"
              style={{ maxHeight: 290 }}
              aria-label="Each dot represents one week"
            >
              <defs>
                <pattern id="dots" width="10" height="10" patternUnits="userSpaceOnUse">
                  <circle cx="5" cy="5" r="3.6" fill="white" />
                </pattern>
                <mask id="weeks">
                  <rect width="100%" height="100%" fill="url(#dots)" />
                </mask>
              </defs>
              <g mask="url(#weeks)">
                {[total, Math.min(weeks, total)].map((n, i) => (
                  <path
                    key={i}
                    fill={i ? "var(--accent)" : "var(--strong-line)"}
                    d={"M0 0 H520 V" + 10 * Math.floor(n / 52) + " H" + 10 * (n % 52) + " v10 H0 Z"}
                  />
                ))}
              </g>
            </svg>
          </>
        ) : (
          <p>Choose a past date.</p>
        ))}
      <form
        className="visual-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) {
            persist([...items, { title: text.trim(), done: false }]);
            write("");
          }
        }}
      >
        <label className="field">
          Goal on this device
          <input maxLength={150} value={text} onChange={(e) => write(e.target.value)} />
        </label>
        <button className="button button-primary">Add goal</button>
      </form>
      {msg}
      {items.map((x, i) => (
        <div className="visual-row" key={i}>
          <label>
            <input
              type="checkbox"
              checked={x.done}
              onChange={() => persist(items.map((y, j) => (i === j ? { ...y, done: !y.done } : y)))}
            />{" "}
            {x.title}
          </label>
          <button className="button button-outline" onClick={() => persist(items.filter((_, j) => i !== j))}>
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
export default function Life({ id }: EditorProps) {
  const [day, today] = useState(0);
  useEffect(() => today(Math.floor(Date.now() / 86400000)), []);
  const [values, change] = useState<Record<string, string>>({}),
    [index, next] = useState(0);
  const get = (k: string, initial = "") => values[k] ?? initial;
  const set = (k: string, v: string) =>
    change((o) => {
      const out = { ...o, [k]: v };
      if (k === "Measure in" && v !== (o[k] ?? "cm")) {
        for (const [key, n] of Object.entries({
          "Snug underbust": 81,
          "Full bust": 92,
          "Head circumference": 57,
          "Palm circumference": 20,
        }))
          out[key] = String(+(+(o[key] ?? n) * (v === "cm" ? 2.54 : 1 / 2.54)).toFixed(2));
      }
      return out;
    });
  const num = (k: string, n: number) => (get(k, String(n)).trim() === "" ? NaN : +get(k, String(n)));
  function field(k: string, initial = "", type = "text", step = "any") {
    return (
      <label className="field">
        {k}
        <input
          type={type}
          step={step}
          maxLength={150}
          value={get(k, initial)}
          onChange={(e) => set(k, e.target.value)}
        />
      </label>
    );
  }
  function select(k: string, options: string[]) {
    return (
      <label className="field">
        {k}
        <select value={get(k, options[0])} onChange={(e) => set(k, e.target.value)}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
    );
  }
  function area(k: string) {
    return (
      <label className="field">
        {k}
        <textarea rows={4} value={get(k)} maxLength={12000} onChange={(e) => set(k, e.target.value)} />
      </label>
    );
  }
  const spin = (
    <button className="button button-primary" onClick={() => next(index + 1)}>
      Another idea
    </button>
  );
  let inputs: ReactNode,
    extra: ReactNode,
    answer = "",
    footer: ReactNode,
    printable = false;
  if (id === "panchang" || id === "rahu-kaal") return <Almanac rahu={id === "rahu-kaal"} />;
  if (id === "life-weeks") return <Planner />;
  if (id === "bra-size" || id === "hat-glove") {
    const inches = get("Measure in", "cm") === "inches",
      bra = id === "bra-size",
      unit = inches ? 2.54 : 1;
    const k = bra ? "Snug underbust" : "Head circumference",
      j = bra ? "Full bust" : "Palm circumference";
    const x = num(k, bra ? 81 : 57) * unit,
      y = num(j, bra ? 92 : 20) * unit;
    inputs = (
      <>
        {select("Measure in", ["cm", "inches"])}
        {field(k, bra ? "81" : "57", "number")}
        {field(j, bra ? "92" : "20", "number")}
      </>
    );
    if (bra) {
      const band = Math.round(x / 5.08) * 2,
        letter = ["AA", "A", "B", "C", "D", "DD", "E", "F", "FF", "G", "GG", "H", "HH", "J", "JJ", "K"][
          Math.round(y / 2.54 - band)
        ];
      answer =
        band >= 24 && band <= 60 && letter && y >= x
          ? "Estimated UK size · " + band + letter
          : "Check your measurements and units. The chart covers bands 24–60 and cups AA–K.";
      footer =
        "Round the snug underbust to an even inch band and use the bust difference as a starting point. Fit varies by brand and style.";
    } else {
      const label = (n: number, a: number) =>
        ["XS", "S", "M", "L", "XL", "XXL"][Math.floor((n - a) / 2)] ?? "Outside chart";
      answer =
        "Hat · " +
        label(x, 52) +
        "     Glove · " +
        label(y, 15) +
        "\n\nSize    Head (cm)    Palm (cm)\n" +
        ["XS", "S", "M", "L", "XL", "XXL"]
          .map(
            (l, i) =>
              l.padEnd(9) +
              (52 + i * 2) +
              "–<" +
              (54 + i * 2) +
              "         " +
              (15 + i * 2) +
              "–<" +
              (17 + i * 2),
          )
          .join("\n");
      footer =
        "Approximate adult chart. Measure just above your ears and around your knuckles excluding the thumb. Check the seller’s chart.";
    }
  } else if (id === "journal") {
    answer = prompts[(day + index) % prompts.length];
    inputs = spin;
    extra = (
      <>
        {area("Today’s reflection")}
        <button
          className="button button-outline"
          disabled={!get("Today’s reflection").trim()}
          onClick={() => save("journal.txt", answer + "\n\n" + get("Today’s reflection"))}
        >
          Download private entry
        </button>
      </>
    );
    footer = "Your entry stays in this tab until you download it.";
  } else if (id === "affirmations") {
    inputs = (
      <>
        {select("Focus", Object.keys(notes))}
        {spin}
      </>
    );
    const options = notes[get("Focus", "Focus") as keyof typeof notes];
    answer = options[index % options.length];
  } else if (id === "gift-finder") {
    inputs = (
      <>
        {field("Budget (₹)", "1000", "number")}
        {select("Occasion", Object.keys(wishes))}
        {spin}
      </>
    );
    const list: Record<string, string[]> = {
      Birthday: [
        "A memory jar with handwritten notes",
        "A paperback by a favorite author",
        "A beginner hobby kit",
        "A pottery class together",
      ],
      Anniversary: [
        "A handwritten menu and home picnic",
        "A small framed photograph",
        "A custom photo book",
        "A dinner for two",
      ],
      Wedding: [
        "A family recipe collection",
        "A pair of ceramic cups",
        "An engraved serving board",
        "A cooking class for two",
      ],
      "Thank you": ["A handwritten letter", "A potted herb", "An artisan snack box", "A local café voucher"],
      Congratulations: [
        "A collection of messages from friends",
        "A desk plant",
        "A personalized notebook",
        "A leather folio",
      ],
      "New Year": [
        "A playlist of the past year",
        "A wall calendar",
        "A planner and pen set",
        "A weekend workshop",
      ],
    };
    const budget = num("Budget (₹)", 1000),
      ideas = list[get("Occasion", "Birthday")]
        .map((t, i) => t + " · around ₹" + [0, 300, 800, 2000][i])
        .filter((_, i) => [0, 300, 800, 2000][i] <= budget)
        .reverse();
    answer = ideas.length
      ? ideas
          .slice(index % ideas.length)
          .concat(ideas.slice(0, index % ideas.length))
          .join("\n")
      : "Enter a nonnegative budget.";
    footer = "Indicative budgets only. Actual prices vary.";
  } else if (id === "greeting-card" || id === "wedding-invite" || id === "emergency-card") {
    printable = true;
    if (id === "greeting-card") {
      inputs = (
        <>
          {select("Occasion", Object.keys(wishes))}
          {field("Recipient")}
          {field("From")}
        </>
      );
      extra = area("Personal message");
      answer =
        (get("Recipient") || "Dear friend") +
        ",\n\n" +
        wishes[get("Occasion", "Birthday") as keyof typeof wishes] +
        "\n" +
        get("Personal message") +
        "\n" +
        get("From");
    } else if (id === "wedding-invite") {
      inputs = (
        <>
          {field("First partner")}
          {field("Second partner")}
          {field("Date and time", "", "datetime-local")}
          {field("Venue")}
          {field("RSVP")}
          {select("Tone", ["Formal", "Casual"])}
        </>
      );
      answer =
        (get("Tone") === "Casual"
          ? "We’re getting married! Come celebrate with"
          : "Together with their families, you are warmly invited to the wedding of") +
        "\n\n" +
        (get("First partner") || "[Name]") +
        " & " +
        (get("Second partner") || "[Name]") +
        "\n\n" +
        (get("Date and time")
          ? new Date(get("Date and time")).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" })
          : "[Date and time]") +
        "\n" +
        (get("Venue") || "[Venue]") +
        "\nRSVP · " +
        (get("RSVP") || "[Contact]");
    } else {
      inputs = (
        <>
          {field("Full name")}
          {field("Contact 1")}
          {field("Phone 1", "", "tel")}
          {field("Contact 2")}
          {field("Phone 2", "", "tel")}
          {field("Important notes")}
        </>
      );
      answer =
        "EMERGENCY CONTACTS\n" +
        get("Full name") +
        "\n\n" +
        get("Contact 1") +
        "   " +
        get("Phone 1") +
        "\n" +
        get("Contact 2") +
        "   " +
        get("Phone 2") +
        "\n" +
        get("Important notes");
      footer = "Check both phone numbers before printing. Include only details you want others to see.";
    }
  } else if (id === "baby-names") {
    inputs = (
      <>
        {field("Starts with")}
        {field("Meaning or language")}
      </>
    );
    answer =
      names
        .filter(
          (x) =>
            x.toLowerCase().startsWith(get("Starts with").trim().toLowerCase()) &&
            x
              .split("·")
              .slice(1)
              .join(" ")
              .toLowerCase()
              .includes(get("Meaning or language").trim().toLowerCase()),
        )
        .join("\n") || "No match in this collection.";
    footer = "A small collection of traditional associations. Meanings can vary by spelling and language.";
  } else if (id === "numerology") {
    inputs = field("Name in Latin letters");
    const digits = [
      ...get("Name in Latin letters")
        .toUpperCase()
        .normalize("NFD")
        .replace(/[^A-Z]/g, ""),
    ].map((c) => ((c.charCodeAt(0) - 65) % 9) + 1);
    let total = digits.reduce((a, b) => a + b, 0);
    answer = digits.length ? digits.join(" + ") + " = " + total : "";
    while (total > 9 && ![11, 22, 33].includes(total)) {
      total = [...String(total)].reduce((n, c) => n + +c, 0);
      answer += " → " + total;
    }
    if (total) answer += "\nName number · " + total;
    footer = "For entertainment. Letters cycle from 1 to 9, retaining 11, 22 and 33.";
  } else if (id === "zodiac") {
    inputs = field("Birth date", "", "date");
    const [, m, d] = get("Birth date").split("-").map(Number);
    if (m && d)
      answer =
        "Capricorn Aquarius Pisces Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn".split(
          " ",
        )[m - 1 + Number(d >= [20, 19, 21, 20, 21, 21, 23, 23, 23, 23, 22, 22][m - 1])] +
        " · " +
        [
          "Garnet",
          "Amethyst",
          "Aquamarine or bloodstone",
          "Diamond",
          "Emerald",
          "Pearl, alexandrite or moonstone",
          "Ruby",
          "Peridot, spinel or sardonyx",
          "Sapphire",
          "Opal or tourmaline",
          "Topaz or citrine",
          "Turquoise, tanzanite or zircon",
        ][m - 1];
    footer = "Conventional Western dates. Exact transition dates vary.";
  } else if (id === "vastu") {
    const deg = num("Heading", 0);
    inputs = (
      <>
        {field("Heading", "0", "number")}
        <input
          aria-label="Compass angle"
          type="range"
          min={0}
          max={359}
          value={deg || 0}
          onChange={(e) => set("Heading", e.target.value)}
        />
      </>
    );
    const part = Math.round(deg / 45) % 8;
    answer =
      deg >= 0 && deg <= 360
        ? [
            "North · entry",
            "North-east · meditation",
            "East · light",
            "South-east · kitchen",
            "South · storage",
            "South-west · bedroom",
            "West · dining",
            "North-west · guest room",
          ][part]
        : "Enter 0–360 degrees.";
    extra = (
      <div style={{ margin: "auto", textAlign: "center" }}>
        N
        <div
          style={{
            border: "3px solid var(--accent)",
            borderRadius: "50%",
            width: 128,
            lineHeight: "120px",
            fontSize: 70,
            transform: "rotate(" + (deg || 0) + "deg)",
            color: "var(--accent)",
          }}
        >
          ↑
        </div>
        S
      </div>
    );
    footer =
      "Enter a compass bearing measured clockwise from north. Traditional associations only. This dial does not use a device sensor.";
  } else if (id === "blood-group") {
    inputs = (
      <>
        {select("Red cell donor", blood)}
        {select("Recipient", blood)}
      </>
    );
    const donor = blood.indexOf(get("Red cell donor", blood[0])),
      recipient = blood.indexOf(get("Recipient", blood[0]));
    const compatible = (a: number, b: number) => (a & b) === a;
    answer =
      (compatible(donor, recipient)
        ? "ABO/Rh compatible in this simplified red cell chart"
        : "Outside standard ABO/Rh red cell compatibility") +
      "\nRed cell groups for " +
      blood[recipient] +
      " · " +
      blood.filter((_, i) => compatible(i, recipient)).join(", ");
    footer = (
      <>
        Educational only. Never use this for a transfusion decision. Other antigens, antibody testing and
        clinical crossmatching matter. Plasma and platelets follow different rules.{" "}
        <a
          className="button button-outline"
          href="https://professionaleducation.blood.ca/en/transfusion/clinical-guide/blood-administration"
        >
          Canadian Blood Services
        </a>
      </>
    );
  } else if (id === "eye-power") {
    inputs = (
      <>
        {select("Eye", ["Right (OD)", "Left (OS)"])}
        {field("SPH", "", "number")}
        {field("CYL", "", "number")}
        {field("Axis", "", "number")}
        {field("ADD", "", "number")}
      </>
    );
    const axis = num("Axis", 0);
    answer =
      get("Eye", "Right (OD)") +
      "\nSPH · " +
      (get("SPH") ? get("SPH") + " D" : "sphere power") +
      "\nCYL · " +
      (get("CYL") ? get("CYL") + " D of cylinder power" : "astigmatism correction") +
      "\nAxis · " +
      (get("Axis")
        ? axis >= 0 && axis <= 180 && Number.isInteger(axis)
          ? axis + "° cylinder orientation"
          : "Check axis against your prescription (0–180°)"
        : "orientation in degrees") +
      "\nADD · " +
      (get("ADD") ? get("ADD") + " D additional power" : "additional near power");
    footer = (
      <>
        This explains the fields on an existing glasses prescription. Confirm all values with your optometrist
        before ordering lenses.{" "}
        <a
          className="button button-outline"
          href="https://www.specsavers.com.au/eye-care/eye-tests/your-prescription-explained"
        >
          Prescription guide
        </a>
      </>
    );
  } else if (id === "digital-detox") {
    inputs = (
      <>
        {field("Daily minutes", "240", "number")}
        {field("Goal in minutes", "120", "number")}
        {field("Days to target", "14", "number")}
      </>
    );
    const a = num("Daily minutes", 240),
      b = num("Goal in minutes", 120),
      d = num("Days to target", 14);
    answer =
      a <= 1440 && a >= b && b >= 0 && d >= 1 && d <= 365 && Number.isInteger(d)
        ? "Reduce by " +
          ((a - b) / d).toFixed(1) +
          " minutes each day for " +
          d +
          " days.\nAt your target, recover " +
          (((a - b) * 7) / 60).toFixed(1) +
          " hours each week."
        : "Choose 0–1440 daily minutes, a lower goal and 1–365 whole days.";
  }
  return (
    <div className="lab">
      <div className="visual-row">{inputs}</div>
      {extra}
      <output
        className={"answer" + (printable ? " print-card" : "")}
        style={id === "hat-glove" ? { fontFamily: "monospace", fontSize: 14 } : undefined}
      >
        {answer}
      </output>
      {answer && (
        <div className="visual-row">
          <Copy text={answer} />
          {printable && (
            <button className="button button-primary" onClick={() => window.print()}>
              Print or save PDF
            </button>
          )}
        </div>
      )}
      {footer && <div>{footer}</div>}
    </div>
  );
}
