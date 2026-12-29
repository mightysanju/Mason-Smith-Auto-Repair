import { DateTime } from 'luxon';

const wk = { open: '07:30', close: '17:00' };
export const seedSettings = {
  timezone: 'America/Chicago',
  hours: { 1: wk, 2: wk, 3: wk, 4: wk, 5: wk, 6: null, 7: null },
  slotMinutes: 60,
  carsPerSlot: 1,
  minNoticeHours: 2,
  daysAhead: 60,
  notifyEmail: '',
};

// Services, prices and tire stock are taken from msautorepair.com, December 2026.
export const seedContent = {
  shopName: 'Mason Smith Auto Repair',
  headline: 'Quality repairs for all makes and models',
  subhead: 'Honest work and competitive prices in Rochelle, Illinois. Pick a time online and we will have a bay ready.',
  about: 'Our mission is to provide exceptional auto repair you can trust, and to keep your vehicle running smoothly and safely on the road.',
  phone: '(815) 561-6144',
  email: 'mason@msautorepair.com',
  address: '707 E Flagg Rd, Rochelle, IL 61068',
  mapsUrl: 'https://maps.app.goo.gl/VwzX3hJfeezDxYWz7',
  facebookUrl: 'https://www.facebook.com/MasonSmithAutoRepair',
  accent: '#d9352a',
  seoTitle: 'Auto Repair in Rochelle, IL | Mason Smith Auto Repair',
  seoDescription: 'Auto repair, tires, brakes and oil changes in Rochelle, Illinois. See prices, check open times and book online, or call (815) 561-6144.',
  shareImage: '/og.jpg',
  // Address, hours and price questions are written automatically from the live data. These are the extra ones.
  faq: [
    { q: 'What vehicles do you work on?', a: 'All makes and models.' },
    { q: 'How do I book or change an appointment?', a: 'Pick a service and an open time on this site, or call. Your confirmation has a link to move or cancel the appointment.' },
    { q: 'Can you order tires you do not have in stock?', a: 'Yes. If your size is not listed, call or send a question and we can order it.' },
  ],
  show: { wheel: true, tires: true, reviews: true, enquiry: true },
  services: [
    { group: 'Oil', name: 'Full synthetic oil change', price: '$80+', note: 'Oil filter and multipoint inspection included', part: '' },
    { group: 'Oil', name: 'Diesel oil change', price: '$280+', note: 'Oil filter, fuel filters and multipoint inspection included', part: '' },
    { group: 'Oil', name: 'Pre-paid maintenance, 5 oil changes', price: '$300', note: 'Full synthetic up to 5 qts, filter and inspection included', part: '' },
    { group: 'Tires', name: 'New tires', price: 'Varies', note: 'Up to 20 in rims. Buy 4 and rotations are free for the life of the tires', part: 'tire' },
    { group: 'Tires', name: 'Patch or plug', price: '$30+', note: '', part: 'tire' },
    { group: 'Tires', name: 'Tire rotation', price: '$20', note: '', part: 'rim' },
    { group: 'Tires', name: 'Wheel balance', price: '$75', note: '', part: 'rim' },
    { group: 'Brakes', name: 'Front brake pads and rotors', price: '$450+', note: '', part: 'rotor' },
    { group: 'Brakes', name: 'Rear brake pads and rotors', price: '$450+', note: '', part: 'rotor' },
    { group: 'Brakes', name: 'Drum brakes', price: '$700+', note: 'Varies, and needs a diagnosis first', part: '' },
    { group: 'Diagnosis', name: 'Check engine light', price: '$140+', note: '', part: '' },
    { group: 'Diagnosis', name: 'Noise concern', price: '$140+', note: '', part: 'hub' },
    { group: 'Diagnosis', name: 'Suspension', price: '$140+', note: '', part: 'spring' },
    { group: 'Diagnosis', name: 'Fluid leak', price: '$210+', note: '', part: '' },
    { group: 'Extras', name: 'A/C recharge, R134a', price: '$140+', note: 'UV dye included', part: '' },
    { group: 'Extras', name: 'Battery', price: 'Varies', note: 'Depends on the vehicle', part: '' },
    { group: 'Extras', name: 'Headlight restoration', price: '$30', note: 'We test a small mark first to check the lens can take it', part: '' },
    { group: 'Extras', name: 'Front wiper blades', price: '$15 each', note: '', part: '' },
    { group: 'Extras', name: 'Key fob battery', price: '$5', note: '', part: '' },
  ],
  tires: [
    { size: '255/55R20', name: 'Kumho Crugen', price: '$700', warranty: '70,000 miles', fits: 'Toyota Highlander, Buick Enclave, Ford Explorer, Chevy Colorado and Traverse' },
    { size: '255/60R18', name: 'Yokohama Avid Ascend LX', price: '$880', warranty: '70,000 miles', fits: 'Honda Pilot, Mazda CX-9, Audi Q7' },
    { size: '225/65R17', name: 'Kumho Solus', price: '$770', warranty: '65,000 miles', fits: 'Toyota RAV4, Honda CR-V, Subaru Outback, Jeep Cherokee, Nissan Rogue, Chevy Equinox' },
    { size: '225/60R18', name: 'Kumho Solus', price: '$770', warranty: '65,000 miles', fits: 'Toyota Venza and RAV4, Chevy Equinox LT, Nissan Rogue Sport' },
    { size: '215/55R17', name: 'Kumho Solus', price: '$600', warranty: '65,000 miles', fits: 'Toyota Camry, Honda Accord, Nissan Altima' },
    { size: '195/65R15', name: 'Kumho Solus', price: '$554', warranty: '65,000 miles', fits: 'Toyota Corolla, Honda Civic, VW Jetta and Golf, Ford Focus, Subaru Impreza' },
  ],
  // Shown until live Google sync is connected. Read from the public listing on the date given.
  googleSnapshot: { rating: 4.9, count: 36, asOf: '2026-12-28', topics: [['tires', 7], ['auto maintenance', 4], ['honest work', 3], ['trucks', 3], ['family-owned business', 2]] },
};

export function majorHolidays(year) {
  const d = (m, day) => DateTime.fromObject({ year, month: m, day });
  const nth = (m, wd, n) => { let x = d(m, 1); while (x.weekday !== wd) x = x.plus({ days: 1 }); return x.plus({ weeks: n - 1 }); };
  let mem = d(5, 31); while (mem.weekday !== 1) mem = mem.minus({ days: 1 });
  return [
    [d(1, 1), "New Year's Day"], [mem, 'Memorial Day'], [d(7, 4), 'Independence Day'],
    [nth(9, 1, 1), 'Labor Day'], [nth(11, 4, 4), 'Thanksgiving'], [d(12, 25), 'Christmas Day'],
  ].map(([x, name]) => ({ date: x.toISODate(), name }));
}
