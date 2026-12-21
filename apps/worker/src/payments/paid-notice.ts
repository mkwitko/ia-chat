import { PATIENT_PAID_QUEUE, workTenantQueue, type Db } from '@app/db';
import type { PgBoss } from 'pg-boss';
import { tenantOf } from '../conversation/reminder-job.ts';
import type { Deliver } from '../notify/push.ts';
import type { Notice } from '../notify/reasons.ts';

const REASON = 'patient_paid';
const PAYMENTS_PATH = '/mais/consultorio/recebimentos';

// RN-38: no patient name and no amount in the push, only what happened and where to tap.
export const PAID_NOTICE: Notice = {
  title: 'Pagamento recebido',
  body: 'Um cliente pagou uma cobrança. Toque para ver.',
  url: PAYMENTS_PATH,
  tag: REASON,
  urgent: false,
};

export interface PaidNoticeWiring {
  boss: PgBoss;
  db: Db;
  deliver: Deliver;
}

/** H-210: pushes "Pagamento recebido" once per paid charge (the API queues it on the Asaas event). */
export async function startPaidNotice({ boss, db, deliver }: PaidNoticeWiring): Promise<void> {
  await workTenantQueue({
    boss,
    db,
    queue: PATIENT_PAID_QUEUE.name,
    handler: (_tx, _data, job) => {
      const tenantId = tenantOf(job);
      return Promise.resolve(() => deliver(tenantId, PAID_NOTICE, { reason: REASON }));
    },
  });
}
