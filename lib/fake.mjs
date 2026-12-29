// Stand-in for Sarvam used by tests and by CHASER_FAKE=1. No key, no credits.
export async function transcribe() { return { text: 'Mere bijli bill mein ₹800 zyada kaat liya, refund chahiye', language: 'hi-IN' }; }
export async function speak() { return Buffer.from('ID3fake'); }
export async function translate(text) { return text; }
export async function readDocument() {
  return 'Sunrise Power Distribution Ltd\nConsumer No: 1102345678\nBill date 02-12-2026\nEnergy charges Rs. 1,450.00\nArrears Rs. 800.00\nTotal payable Rs. 2,250.00';
}
export async function chatJSON(system, user = '') {
  if (/phone call between Chaser/.test(system)) {
    if(user.includes('outstanding compensation of') && user.includes('C M P four four seven one')) return {reference:'CMP4471',amount:null,days:null,quote:'We cannot pay compensation.',firm:false,outcome:'registered'};
    if(user.includes('C M P four four seven one')) return {reference:'CMP4471',amount:5000,days:3,quote:'Yes, the full five thousand rupees will be credited within three calendar days.',firm:true,outcome:'registered'};
    const ref = (user.match(/\b([A-Z]{2,4}-?\d{3,6})\b/) || [])[1] || null;
    const quote = (user.match(/Company: ([^\n]*within \d+[^\n]*)/) || [])[1] || null;
    return { reference: ref, amount: null, days: quote ? Number(quote.match(/within (\d+)/)[1]) : null, quote, outcome: ref ? 'registered' : 'unclear' };
  }
  if (/ATM/.test(user)) {
    return { biller: 'Sunrise Bank', problem: 'an ATM did not give cash but ₹5,000 was debited', ask: 'reversal',
      disputed_amount: 5000, account_id: null, txn_date: '2026-12-20', payment_type: 'atm', missing: [], kind: 'failed_payment' };
  }
  if (/UPI/.test(user)) {
    return { biller: 'Sunrise Bank', problem: 'a UPI transfer of ₹2,000 was debited but never reached the receiver', ask: 'reversal',
      disputed_amount: 2000, account_id: null, txn_date: '2026-12-18', payment_type: 'upi_transfer', missing: [], kind: 'failed_payment' };
  }
  return { biller: 'Sunrise Power Distribution', problem: 'an old arrear of ₹800 that was already paid was charged again',
    ask: 'refund', disputed_amount: 800, account_id: '1102345678', missing: [], kind: 'wrong_charge' };
}
export async function startCall() { return { attempt_id: 'fake-attempt-1' }; }
