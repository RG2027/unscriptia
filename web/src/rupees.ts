/** Rupees as people in India write them: ₹1,20,000. The server writes them the same way (prices.py). */
export const rs = (n: number) => `${n < 0 ? '-' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
