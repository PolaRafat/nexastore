import { useI18n } from '../../lib/i18n';
import type { OrderStatus } from '../../lib/types';
import { cx } from '../ui';

const tones: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  CONFIRMED: 'bg-olive-light text-olive',
  PROCESSING: 'bg-olive-light text-olive',
  SHIPPED: 'bg-sky-100 text-sky-800',
  DELIVERED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-sand-200 text-ink-soft',
  REFUNDED: 'bg-sand-200 text-ink-soft',
};

export function StatusPill({ status }: { status: OrderStatus }) {
  const { t } = useI18n();
  return (
    <span className={cx('inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-medium', tones[status])}>
      {t(`orders.status.${status}` as 'orders.status.PENDING')}
    </span>
  );
}
