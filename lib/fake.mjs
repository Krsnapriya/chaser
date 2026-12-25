// Stand-in for Sarvam used by tests and by CHASER_FAKE=1. No key, no credits.
export async function transcribe() { return { text: 'Mere bijli bill mein ₹800 zyada kaat liya, refund chahiye', language: 'hi-IN' }; }
export async function speak() { return Buffer.from('ID3fake'); }
export async function translate(text) { return text; }
export async function readDocument() {
  return 'Sunrise Power Distribution Ltd\nConsumer No: 1102345678\nBill date 02-12-2026\nEnergy charges Rs. 1,450.00\nArrears Rs. 800.00\nTotal payable Rs. 2,250.00';
}
export async function chatJSON() {
  return { biller: 'Sunrise Power Distribution', problem: 'an old arrear of ₹800 that was already paid was charged again',
    ask: 'refund', disputed_amount: 800, account_id: '1102345678', missing: [], kind: 'wrong_charge' };
}
export async function startCall() { return { attempt_id: 'fake-attempt-1' }; }
