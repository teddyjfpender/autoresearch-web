// Written out by hand, because browsers and the server do not word a date in the same way, and React
// builds the whole page again when they differ. All times are UTC.
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")
const two = (value: number) => String(value).padStart(2, "0")

const month = (at: Date) => MONTHS[at.getUTCMonth()] ?? ""

/** "10:38" */
export const formatClock = (iso: string): string => {
  const at = new Date(iso)
  return `${two(at.getUTCHours())}:${two(at.getUTCMinutes())}`
}
/** "Oct 2" */
export const formatDate = (iso: string): string => {
  const at = new Date(iso)
  return `${month(at)} ${String(at.getUTCDate())}`
}
/** "2 Oct" */
export const formatDay = (iso: string): string => {
  const at = new Date(iso)
  return `${String(at.getUTCDate())} ${month(at)}`
}
/** "Oct 2, 10:38 AM UTC" */
export const formatDateTime = (iso: string): string => {
  const at = new Date(iso)
  const hours = at.getUTCHours()
  return `${formatDate(iso)}, ${String(((hours + 11) % 12) + 1)}:${two(at.getUTCMinutes())} ${hours < 12 ? "AM" : "PM"} UTC`
}
