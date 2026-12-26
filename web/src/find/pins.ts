import type { Pins } from './search'

/** The main delivery PIN codes beside each station, East and West. Only those on which two public lists agree (Wikipedia and one more, December 2026). An empty one is not known for sure. */
export const PINS: Pins = {
  Andheri: ['400069', '400058'], Jogeshwari: ['400060', '400102'], Goregaon: ['400063', '400104'], Malad: ['400097', '400064'], Kandivali: ['400101', '400067'], Borivali: ['400066', '400092'], Dahisar: ['400068', '400068'],
  'Mira Road': ['401107', '401107'], Bhayandar: ['401105', ''], Naigaon: ['401208', '401207'], 'Vasai Road': ['401208', '401202'], Nallasopara: ['401209', '401203'], Virar: ['401305', '401303'],
}
