import { DIAGNOSIS_QUEUE, type Db } from '@app/db';
import type { Alert } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import type { Deliver } from '../notify/push.ts';
import { sweepDiagnoses } from './sweep.ts';

const HOURLY = '5 * * * *';
const SWEPT = 'diagnosis sweep done';

export interface DiagnosisWiring {
  boss: PgBoss;
  db: Db;
  alert: Alert;
  deliver: Deliver;
  log: (fields: object, message: string) => void;
}

/** H-175: the hourly self-diagnosis. */
export async function startDiagnosis(wiring: DiagnosisWiring): Promise<void> {
  const { boss, db, alert, deliver, log } = wiring;
  await boss.schedule(DIAGNOSIS_QUEUE.name, HOURLY);
  await boss.work(DIAGNOSIS_QUEUE.name, async () => {
    log(await sweepDiagnoses({ db, alert, deliver }), SWEPT);
  });
}
