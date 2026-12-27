/** How many floors a school of this height has. Apart from the plans, so that the city can say it without loading them. */
export const floorsIn = (h: number) => Math.max(1, Math.min(8, Math.round(h / 3.6)))
/** How many floors a house with homes has. */
export const storeys = (h: number) => Math.max(1, Math.round((h - .5) / 3.05))
/** Of a high house one can choose among eight floors: which one the k-th of them is, counted from the ground. */
export const nth = (h: number, k: number) => pickOf(storeys(h), k)
/** The same for an office building, whose floors are higher. */
export const deskFloors = (h: number) => Math.max(1, Math.round(h / 3.6)), deskFloor = (h: number, k: number) => pickOf(deskFloors(h), k)
const pickOf = (n: number, k: number) => n <= 8 ? Math.min(k, n - 1) : [0, 1, 2, 3, Math.round(n * .35), Math.round(n * .55), Math.round(n * .78), n - 1][Math.max(0, Math.min(7, k))]
/** Is this the name of a hospital with beds? Doctors with one room, and those for teeth, eyes and animals, are behind the fronts of the shops. */
export const beds = (name: string, kind: number) => /\bhospitals?\b|nursing home|maternity|medical cent(re|er)/i.test(name) && !/\b(dental|dentist|eye|netra|skin|hair|animal|pet|vet(erinary)?|cattle|bus stop|canteen|road|quarters|hostel|gate|parking|pharmacy|medicals?\b(?! cent))\b/i.test(name) && kind !== 14 && kind !== 11
