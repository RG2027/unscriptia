/** How many floors a school of this height has. Apart from the plans, so that the city can say it without loading them. */
export const floorsIn = (h: number) => Math.max(1, Math.min(8, Math.round(h / 3.6)))
