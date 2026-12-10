import { r2 } from '@/lib/reports';

export function posBillNet(bill) {
  return r2(bill.totalAmount);
}
