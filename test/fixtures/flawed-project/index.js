// Flawed code: duplicate logic, unhandled rejection, unused variables
export function calculateTax(amount) {
  const rate = 0.15;
  const unused = 42;
  return amount * rate;
}

export function calculateTotal(amount) {
  // Duplicate calculation instead of reusing calculateTax
  const rate = 0.15;
  return amount + (amount * rate);
}

export function loadData() {
  // Missing error handling / unhandled promise rejection
  return fetch('http://invalid-domain.xyz/data');
}
