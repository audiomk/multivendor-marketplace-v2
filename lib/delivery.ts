// Delivery timing, in Zimbabwe time. A delivery option's `daysToDeliver` counts
// weekdays (Mon–Fri): 0 = same day, 1 = next weekday. Same day is only offered
// on weekdays before the cutoff. Public holidays are not accounted for.

export const SAME_DAY_CUTOFF_HOUR = 13

// Africa/Harare is UTC+2 all year (no daylight saving).
const HARARE_OFFSET_MS = 2 * 60 * 60 * 1000

// A date whose getUTC* methods read as Harare wall-clock time.
const inHarare = (now: Date) => new Date(now.getTime() + HARARE_OFFSET_MS)
const isWeekday = (d: Date) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6

export function isDeliveryOptionAvailable(daysToDeliver: number, now = new Date()) {
  if (daysToDeliver > 0) return true
  const local = inHarare(now)
  return isWeekday(local) && local.getUTCHours() < SAME_DAY_CUTOFF_HOUR
}

export function expectedDeliveryDateFor(daysToDeliver: number, now = new Date()) {
  const local = inHarare(now)
  let left = daysToDeliver
  while (left > 0) {
    local.setUTCDate(local.getUTCDate() + 1)
    if (isWeekday(local)) left--
  }
  // By 5pm Zimbabwe time on that day.
  local.setUTCHours(17, 0, 0, 0)
  return new Date(local.getTime() - HARARE_OFFSET_MS)
}

// The chosen option if it can still be offered, otherwise the default (last).
export function pickDeliveryIndex(
  options: { daysToDeliver: number }[],
  index: number | undefined,
  now = new Date()
) {
  const chosen = index === undefined ? undefined : options[index]
  return chosen && isDeliveryOptionAvailable(chosen.daysToDeliver, now)
    ? index!
    : options.length - 1
}
