// Fills a TEST database through the public API. Usage: node test/demo.mjs http://localhost:4311
const B = process.argv[2]; if (!B) throw new Error('Pass the address of a test server');
const j = async (p, body, headers = {}) => { const r = await fetch(B + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) }); return [await r.json(), r]; };
const [, r] = await j('/api/admin/setup', { password: process.env.TEST_PASSWORD || 'test-only-password' }); console.log('owner account', r.status);
const [days] = await j('/api/availability?days=9'); const free = days.flatMap(d => d.slots.filter(s => s.free).filter((_, i) => i % 4 === 1));
const who = [['Test Alder', '2016 Ford F-150', 'Front brake pads and rotors', 'Grinding when I stop'], ['Test Birch', '2012 Honda CR-V', 'Tire rotation', ''], ['Test Cedar', '2019 Chevy Equinox', 'Check engine light', 'Light came on Sunday']];
for (const [i, [name, vehicle, service, notes]] of who.entries()) console.log(name, (await j('/api/bookings', { name, vehicle, service, notes, email: `t${i}@example.com`, phone: '555-0100', start: free[i].start }))[1].status);
await j('/api/enquiries', { name: 'Test Dogwood', email: 'dogwood@example.com', message: 'Do you have two tires for a 2014 Corolla, and could you fit them this week?' });
await j('/api/reviews', { name: 'Test Elm', rating: 5, body: 'Sample review used for testing.' });
