import * as THREE from 'three'

// The boards over the shops, drawn once into one picture of 4 x 16 boards. Every name is invented.
// Their order says what is inside the shop (materials.ts, counted from the bottom): medicine, phones and repairs, food, clothes, provisions.
export const SIGN_COLS = 4, SIGN_ROWS = 16
const NAMES = `Zorvi Medical|Chemist & General|+;MEDICAL|Open 24 hours|+;Clinic|Dr. on call 10 to 9|+;Pathology Lab|Home collection|+;Dentovi Dental|Smile care|+;CHEMIST|Free home delivery|+;Chashmo Vision|Lens & frames;Charvik Opticals|Eye testing here
Kavlo Mobile Repair|Screen . Battery . Cover;MOBILE REPAIR|All models;Trisho Computers|Repair & training;Dhavni Electricals|Fans . Lights . Wiring;Photo Rangila|Passport photo 5 min;XEROX|Print . Scan . Binding;CAR ACCESSORIES|Seat covers . Audio;KEY MAKER|Lock repair;Ghadiyo Watch Co.|Sales & repair;Pankhiro Cycle Mart|Sales & service;Jyotira Travels|Bus . Rail . Air;Sangeeto Music|Tabla . Guitar
Meenaro Sweets|Fresh farsan daily;Laziko Snacks|Vada pav . Samosa . Tea;Cake Junction|Birthday cakes in 1 hour;Annavi Pure Veg|Dosa . Thali . Chaat;SWEETS|& Namkeen;Kesaro Juice Centre|Fresh fruit;TEA HOUSE|Cutting chai;Swadiko Bakery|Pav . Khari . Toast;Mirzano Biryani|Family restaurant;COLD DRINKS|Ice cream . Lassi;Navroza Dairy|Milk . Paneer . Ghee;Machliro Fish Point|Fresh catch;RESTAURANT|A/C . Family;Lassiwano|Thick & cold;PAN SHOP|Cold drinks;ICE CREAM|Kulfi . Falooda
Tarkesh Tailors|Suits . Blouse . Alteration;Hirvani Sarees|Wedding collection;Vastrika Garments|Fixed price;Bansuro Footwear|Ladies . Gents . Kids;TAILORS|Ladies & gents;Bagwaro Bags|School . Travel . Office;Sudhvi Laundry|Dry clean . Steam press;Petalo Beauty Parlour|Ladies only;Ruhanto Jewellers|Gold & silver;Gharvi Furniture|Sofa . Bed . Almirah;Saloon Bellavo|A/C hair cutting;SALOON|For men
Pavitro General Store|Daily needs;Tulsaro Kirana|Rice . Dal . Oil;Nuvika Stationery|Xerox . Print . Lamination;Omkavi Hardware|Paints . Pipes . Tools;PROVISION STORE|Free home delivery;Masalo Spices|Ground fresh;Vegetable Mart|Farm fresh;Kitabo Book Depot|Old & new books;STATIONERY|School & office;HARDWARE|Sanitary & tiles;Rangoro Paints|Shade card free;Lohira Steel Centre|Kitchen utensils;Toyvana|Gifts & toys;Gulmo Flowers|Garlands & bouquets;Udvani Estate Agency|Rent . Sale . Lease;Bank of Smiles Toys|Play corner`.split(/[;\n]/)
const INK = [['#b3201d', '#fff6d8', '#f6c437'], ['#f3c62f', '#a11616', '#a11616'], ['#14407c', '#ffffff', '#f4cf4a'], ['#f4f0e4', '#b01f24', '#1c4a86'], ['#0f6a45', '#fffbe6', '#f3d35c'], ['#1c1b20', '#f2c65a', '#c9913a'], ['#e9e6dc', '#17407a', '#d0342c'], ['#d9641c', '#fff8e2', '#5c1d0a'], ['#5b1f56', '#ffe9b8', '#eeb14a'], ['#0e7282', '#ffffff', '#ffe06a'], ['#f2e3b4', '#5a2413', '#8a3a1c'], ['#c2185b', '#ffffff', '#ffd54f'], ['#37322d', '#ffffff', '#e2574c']]
const FONT = ['900 S "Arial Black", Arial, sans-serif', '700 S Georgia, "Times New Roman", serif', '700 S "Trebuchet MS", Verdana, sans-serif', '400 S Impact, "Arial Narrow", sans-serif', 'italic 700 S Georgia, serif', '700 S Arial, Helvetica, sans-serif']
let map: THREE.CanvasTexture | null = null
/** One copy for the whole page. The colours are read as they are painted (no colour space), as the shaders square them themselves. */
export const signMap = () => map ??= (() => {
  const W = 512, H = 128, small = matchMedia('(pointer: coarse)').matches ? .5 : 1, cv = document.createElement('canvas'); cv.width = SIGN_COLS * W * small; cv.height = SIGN_ROWS * H * small
  const g = cv.getContext('2d')!; let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const fit = (t: string, font: string, size: number, room: number) => { do g.font = font.replace('S', size-- + 'px'); while (size > 14 && g.measureText(t).width > room) }
  for (let i = 0; i < SIGN_COLS * SIGN_ROWS; i++) {
    const [name, sub, mark] = NAMES[i % NAMES.length].split('|'), [bg, ink, trim] = mark ? [['#f6f5ef', '#0e7a3c', '#c8242a'], ['#0d7a43', '#ffffff', '#ffffff']][i % 2] : INK[(i * 5 + (i >> 4)) % INK.length], style = i * 7 % 5, long = name.length > 13
    g.setTransform(small, 0, 0, small, i % SIGN_COLS * W * small, (i / SIGN_COLS | 0) * H * small); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, W, H)
    if (style === 1) { g.fillStyle = trim; g.fillRect(0, 98, W, 30) } else if (style === 2) { g.fillStyle = trim; g.beginPath(); g.moveTo(0, 0); g.lineTo(74, 0); g.lineTo(38, H); g.lineTo(0, H); g.fill(); g.beginPath(); g.moveTo(W, 0); g.lineTo(W - 38, 0); g.lineTo(W - 74, H); g.lineTo(W, H); g.fill() }
    const pic = mark || style === 3, x = pic ? 296 : W / 2, room = pic ? 376 : style === 2 ? 350 : 452
    if (mark) { g.fillStyle = trim; g.fillRect(48, 28, 20, 68); g.fillRect(24, 52, 68, 20) } else if (pic) { g.fillStyle = trim; g.beginPath(); g.arc(58, 62, 36, 0, 7); g.fill(); g.fillStyle = bg; g.font = '700 46px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name[0], 58, 66) }
    g.textAlign = 'center'; g.textBaseline = 'middle'; const t = r() < .5 ? name.toUpperCase() : name; fit(t, FONT[i * 3 % FONT.length], long ? 62 : 74, room)
    if (style === 0 || style === 4) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(t, x + 3, 55) } g.fillStyle = ink; g.fillText(t, x, 52)
    fit(sub, FONT[5], 23, room); g.fillStyle = style === 1 ? bg : ink; g.fillText(sub, x, style === 1 ? 113 : 102)
    g.strokeStyle = style % 2 ? ink : trim; g.lineWidth = style === 4 ? 10 : 5; if (style !== 1) g.strokeRect(5, 5, W - 10, H - 10); if (style === 4) { g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(14, 14, W - 28, H - 28) }
    for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(70,55,40,${.03 + r() * .06})`; g.fillRect(r() * W, r() * 60, 2 + r() * 14, 128) } g.restore() // rain has run down every one of them
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return t
})()
