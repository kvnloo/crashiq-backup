// The map's fonts and icons ship inside the @aitt/map package. Copy them into public/map so the app serves them
// from its own address (the tile host has only the basemap file). Runs before `npm run dev` and `npm run build`.
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const from = join(root, 'node_modules', '@aitt', 'map', 'public')
const to = join(root, 'public', 'map')
if (!existsSync(from)) throw new Error('@aitt/map is not installed: run npm ci in frontend/')
rmSync(to, { recursive: true, force: true })
mkdirSync(to, { recursive: true })
for (const dir of ['fonts', 'sprites']) cpSync(join(from, dir), join(to, dir), { recursive: true })
console.log('map fonts and icons copied to public/map')
