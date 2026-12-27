import { makeHall, type Order } from './hall'
import { makeHome } from './home'
import { makeSchool } from './school'
import { makeShop } from './shop'
import type { Plan } from './shell'

/** The rooms behind a door, made on the spot: `floor` counts from the ground up. */
export const make = (q: Order, floor: number): Plan => q.what === 'school' || q.what === 'college' ? makeSchool(q, floor) : q.what === 'home' ? makeHome(q, floor) : q.what === 'shop' ? makeShop(q) : makeHall(q)
