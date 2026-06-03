export function formatPrice(amount: number, symbol = '$'): string {
  const [intPart, decPart = '00'] = amount.toFixed(2).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${symbol} ${grouped}.${decPart}`;
}
