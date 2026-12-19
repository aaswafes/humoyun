import { Coordinates, CalculationMethod, PrayerTimes, Madhab, SunnahTimes } from "adhan";
import { PRAYER_LABELS, type PrayerName } from "./types";
import { fromISO, weekday } from "./date";

export interface PrayerConfig {
  latitude: number;
  longitude: number;
  method: string;
  madhab: string;
}

export const CALC_METHODS = [
  { id: "MuslimWorldLeague", label: "Muslim World League" },
  { id: "Egyptian", label: "Egyptian General Authority" },
  { id: "Karachi", label: "Univ. of Islamic Sciences, Karachi" },
  { id: "UmmAlQura", label: "Umm al-Qura, Makkah" },
  { id: "Dubai", label: "Dubai" },
  { id: "Qatar", label: "Qatar" },
  { id: "Kuwait", label: "Kuwait" },
  { id: "MoonsightingCommittee", label: "Moonsighting Committee" },
  { id: "Singapore", label: "Singapore" },
  { id: "Turkey", label: "Diyanet, Turkey" },
  { id: "Tehran", label: "Tehran" },
  { id: "NorthAmerica", label: "ISNA, North America" },
] as const;

export const CITY_PRESETS = [
  { name: "Tashkent", latitude: 41.2995, longitude: 69.2401, timezone: "Asia/Tashkent" },
  { name: "Samarkand", latitude: 39.627, longitude: 66.975, timezone: "Asia/Samarkand" },
  { name: "Bukhara", latitude: 39.7676, longitude: 64.4231, timezone: "Asia/Samarkand" },
  { name: "Andijan", latitude: 40.7821, longitude: 72.3442, timezone: "Asia/Tashkent" },
  { name: "Namangan", latitude: 40.9983, longitude: 71.6726, timezone: "Asia/Tashkent" },
  { name: "Istanbul", latitude: 41.0082, longitude: 28.9784, timezone: "Europe/Istanbul" },
  { name: "Makkah", latitude: 21.3891, longitude: 39.8579, timezone: "Asia/Riyadh" },
  { name: "Madinah", latitude: 24.5247, longitude: 39.5692, timezone: "Asia/Riyadh" },
  { name: "Dubai", latitude: 25.2048, longitude: 55.2708, timezone: "Asia/Dubai" },
  { name: "London", latitude: 51.5074, longitude: -0.1278, timezone: "Europe/London" },
  { name: "New York", latitude: 40.7128, longitude: -74.006, timezone: "America/New_York" },
  { name: "Kuala Lumpur", latitude: 3.139, longitude: 101.6869, timezone: "Asia/Kuala_Lumpur" },
];

function methodFor(id: string) {
  const table: Record<string, () => ReturnType<typeof CalculationMethod.MuslimWorldLeague>> = {
    MuslimWorldLeague: CalculationMethod.MuslimWorldLeague,
    Egyptian: CalculationMethod.Egyptian,
    Karachi: CalculationMethod.Karachi,
    UmmAlQura: CalculationMethod.UmmAlQura,
    Dubai: CalculationMethod.Dubai,
    Qatar: CalculationMethod.Qatar,
    Kuwait: CalculationMethod.Kuwait,
    MoonsightingCommittee: CalculationMethod.MoonsightingCommittee,
    Singapore: CalculationMethod.Singapore,
    Turkey: CalculationMethod.Turkey,
    Tehran: CalculationMethod.Tehran,
    NorthAmerica: CalculationMethod.NorthAmerica,
  };
  return (table[id] ?? CalculationMethod.MuslimWorldLeague)();
}

const toMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Minute of the day a moment falls on in an IANA zone (for the server, which runs in UTC). */
function minutesIn(timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false });
  return (d: Date) => {
    const [h, m] = fmt.format(d).split(":").map(Number);
    return (h % 24) * 60 + m;
  };
}

export interface DayPrayerTimes {
  fajr: number;
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
  /** Midpoint of the night — the start of the last third is more useful for tahajjud. */
  lastThird: number;
}

/** Calculated locally — works offline, no API call. */
export function prayerTimesFor(iso: string, config: PrayerConfig, timeZone?: string): DayPrayerTimes {
  const at = timeZone ? minutesIn(timeZone) : toMinutes;
  const coords = new Coordinates(config.latitude, config.longitude);
  const params = methodFor(config.method);
  params.madhab = config.madhab === "hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  const date = fromISO(iso);
  date.setHours(0, 0, 0, 0);
  const times = new PrayerTimes(coords, date, params);
  const sunnah = new SunnahTimes(times);
  return {
    fajr: at(times.fajr),
    sunrise: at(times.sunrise),
    dhuhr: at(times.dhuhr),
    asr: at(times.asr),
    maghrib: at(times.maghrib),
    isha: at(times.isha),
    lastThird: at(sunnah.lastThirdOfTheNight),
  };
}

/** Which prayer is currently in its window, and how long until the next one. */
export function currentPrayer(times: DayPrayerTimes, minutesNow: number): {
  current: PrayerName | "sunrise" | "night";
  next: PrayerName;
  nextAt: number;
  minutesUntil: number;
} {
  const order: Array<[PrayerName | "sunrise", number]> = [
    ["fajr", times.fajr],
    ["sunrise", times.sunrise],
    ["dhuhr", times.dhuhr],
    ["asr", times.asr],
    ["maghrib", times.maghrib],
    ["isha", times.isha],
  ];

  for (let i = order.length - 1; i >= 0; i--) {
    if (minutesNow >= order[i][1]) {
      const nextEntry = order.slice(i + 1).find(([n]) => n !== "sunrise");
      if (nextEntry) {
        return {
          current: order[i][0] === "sunrise" ? "sunrise" : (order[i][0] as PrayerName),
          next: nextEntry[0] as PrayerName,
          nextAt: nextEntry[1],
          minutesUntil: nextEntry[1] - minutesNow,
        };
      }
      return { current: "isha", next: "fajr", nextAt: times.fajr, minutesUntil: 1440 - minutesNow + times.fajr };
    }
  }
  return { current: "night", next: "fajr", nextAt: times.fajr, minutesUntil: times.fajr - minutesNow };
}

/**
 * Jumu'ah replaces Dhuhr, and only Dhuhr. It is the Friday congregation in
 * Dhuhr's window — not a sixth prayer, and never a rename of Asr or any other.
 */
export function isJumuah(iso: string, name: PrayerName): boolean {
  return name === "dhuhr" && weekday(iso) === 5;
}

/**
 * The name a prayer goes by on one particular day.
 *
 * Only for surfaces showing a single dated day. Anything that sums across days
 * — stats tables, settings, the pattern grid — keeps using PRAYER_LABELS: a
 * column that is Dhuhr six days in seven is not a Jumu'ah column.
 */
export function prayerLabel(name: PrayerName, iso: string): string {
  return isJumuah(iso, name) ? "Jumu'ah" : PRAYER_LABELS[name];
}
