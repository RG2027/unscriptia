import { makeAirport } from './airport'
import { CARE } from './care'
import { makeCentre } from './centre'
import { civil } from './civic'
import { makeClub } from './club'
import { makeFactory } from './factory'
import { firm } from './firm'
import { inn } from './inn'
import { makeHall, type Order } from './hall'
import { makeHome } from './home'
import { makeSchool, makeWing } from './school'
import { makeShop } from './shop'
import { makeSite } from './site'
import { makeVenue } from './venue'
import { VENUES } from '../venues'
import type { Plan } from './shell'

/** The rooms behind a door, made on the spot: `floor` counts from the ground up. */
export const make = (q: Order, floor: number): Plan => q.what === 'school' || q.what === 'college' ? makeSchool(q, floor) : q.what === 'hospital' ? makeWing(q, floor, CARE) : q.what === 'office' ? makeWing(q, floor, firm(q)) : q.what === 'hotel' ? makeWing(q, floor, inn(q, floor)) : q.what === 'civic' ? q.civic === 'centre' ? makeCentre(q, floor) : q.civic === 'works' ? q.known === 'z' ? makeSite(q, floor) : makeFactory(q, floor) : q.civic === 'airport' ? makeAirport(q) : q.civic === 'club' ? makeClub(q, floor) : VENUES.includes(q.civic!) ? makeVenue(q, floor) : makeWing(q, floor, civil(q)) : q.what === 'home' ? makeHome(q, floor) : q.what === 'shop' ? makeShop(q) : makeHall(q)
