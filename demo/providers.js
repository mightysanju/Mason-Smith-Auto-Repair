// Stands in for lib/providers.js. The showcase never connects to an email or calendar account.
export const BASE = location.origin;
export const connection = () => null;
export const send = async () => { throw new Error('The showcase does not send email'); };
export const syncCalendar = async () => null;
