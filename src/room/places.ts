// Where the room is. The device already knows its time zone, and every zone is named after a city:
// that is close enough for the sun, without asking for a location or looking anything up online.
import type { Place } from "./plan";

const list = `Europe/London 51.5 -0.1|Europe/Dublin 53.3 -6.3|Europe/Lisbon 38.7 -9.1|Europe/Madrid 40.4 -3.7|Europe/Paris 48.9 2.3|Europe/Brussels 50.8 4.3|Europe/Amsterdam 52.4 4.9|Europe/Berlin 52.5 13.4|Europe/Zurich 47.4 8.5|Europe/Vienna 48.2 16.3|Europe/Rome 41.9 12.5|Europe/Prague 50.1 14.4|Europe/Warsaw 52.3 21|Europe/Budapest 47.5 19.1|Europe/Copenhagen 55.7 12.6|Europe/Oslo 59.9 10.8|Europe/Stockholm 59.3 18.1|Europe/Helsinki 60.2 25|Europe/Athens 38 23.7|Europe/Bucharest 44.4 26.1|Europe/Sofia 42.7 23.3|Europe/Belgrade 44.8 20.5|Europe/Istanbul 41 29|Europe/Kiev 50.4 30.5|Europe/Moscow 55.8 37.6|Europe/Minsk 53.9 27.6|Europe/Riga 57 24.1|Europe/Vilnius 54.7 25.3|Europe/Tallinn 59.4 24.8|Atlantic/Reykjavik 64.1 -21.9|Africa/Casablanca 33.6 -7.6|Africa/Algiers 36.8 3.1|Africa/Tunis 36.8 10.2|Africa/Cairo 30.1 31.3|Africa/Lagos 6.5 3.4|Africa/Abidjan 5.3 -4|Africa/Nairobi -1.3 36.8|Africa/Addis_Ababa 9 38.7|Africa/Johannesburg -26.3 28|Asia/Jerusalem 31.8 35.2|Asia/Beirut 33.9 35.5|Asia/Riyadh 24.6 46.7|Asia/Dubai 25.3 55.3|Asia/Baghdad 33.4 44.4|Asia/Tehran 35.7 51.4|Asia/Tbilisi 41.7 44.8|Asia/Yerevan 40.2 44.5|Asia/Baku 40.4 49.9|Asia/Tashkent 41.3 69.3|Asia/Almaty 43.3 77|Asia/Karachi 24.9 67.1|Asia/Kolkata 22.5 88.4|Asia/Colombo 6.9 79.9|Asia/Kathmandu 27.7 85.3|Asia/Dhaka 23.7 90.4|Asia/Bangkok 13.8 100.5|Asia/Ho_Chi_Minh 10.8 106.7|Asia/Jakarta -6.2 106.8|Asia/Singapore 1.3 103.9|Asia/Kuala_Lumpur 3.2 101.7|Asia/Manila 14.6 121|Asia/Hong_Kong 22.3 114.2|Asia/Shanghai 31.2 121.5|Asia/Taipei 25.1 121.5|Asia/Seoul 37.6 127|Asia/Tokyo 35.7 139.7|America/New_York 40.7 -74|America/Chicago 41.9 -87.7|America/Denver 39.7 -105|America/Phoenix 33.4 -112.1|America/Los_Angeles 34.1 -118.2|America/Anchorage 61.2 -149.9|America/Toronto 43.7 -79.4|America/Vancouver 49.3 -123.1|America/Halifax 44.7 -63.6|America/Winnipeg 49.9 -97.2|America/Edmonton 53.6 -113.5|America/Mexico_City 19.4 -99.2|America/Bogota 4.6 -74.1|America/Lima -12.1 -77.1|America/Caracas 10.5 -66.9|America/La_Paz -16.5 -68.2|America/Santiago -33.5 -70.7|America/Buenos_Aires -34.6 -58.5|America/Montevideo -34.9 -56.2|America/Sao_Paulo -23.5 -46.6|Pacific/Honolulu 21.3 -157.9|Pacific/Auckland -36.9 174.8|Australia/Sydney -33.9 151.2|Australia/Melbourne -37.8 145|Australia/Brisbane -27.5 153|Australia/Perth -32 115.9|Australia/Adelaide -34.9 138.6|Australia/Darwin -12.5 130.8`;

export const places: readonly Place[] = list.split("|").map((entry) => {
  const [zone, lat, lon] = entry.split(" ");
  return { zone, lat: Number(lat), lon: Number(lon) };
});

/** Browsers still disagree about a few names. */
const others: Record<string, string> = {
  "Europe/Kyiv": "Europe/Kiev",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Katmandu": "Asia/Kathmandu",
  "America/Argentina/Buenos_Aires": "America/Buenos_Aires",
};

/** What maps write differently from the names of the time zones. */
const names: Record<string, string> = { Bogota: "Bogotá", "Ho Chi Minh": "Ho Chi Minh City", Kiev: "Kyiv", "Sao Paulo": "São Paulo" };
export const cityOf = (zone: string): string => {
  const name = (zone.split("/").at(-1) ?? "").replaceAll("_", " ");
  return names[name] ?? name;
};
export const placeOf = (zone: string): Place | undefined => places.find((one) => one.zone === (others[zone] ?? zone));

/** The city of the time zone this device is set to, or Paris when it says nothing useful. */
export function guessPlace(zone = Intl.DateTimeFormat().resolvedOptions().timeZone): Place {
  return placeOf(zone) ?? (placeOf("Europe/Paris") as Place);
}

/** Cities by name, for a menu. */
export const byName: readonly Place[] = [...places].sort((a, b) => cityOf(a.zone).localeCompare(cityOf(b.zone), "en"));
