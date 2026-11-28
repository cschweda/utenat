import { librariesOn } from '../core/libraries.ts'
import utenat from '../utenat.config.ts'

/** Every library on the site, in order, as [id, library]: those not in librariesOff (utenat.config.ts). */
export const libraries = () => librariesOn(utenat.libraries, utenat.librariesOff)
