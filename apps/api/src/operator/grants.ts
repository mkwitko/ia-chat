import { ActorType, type Prisma, type Tx } from '@app/db';

// H-209 (21/12/2026): the owner waived the grant for the operator's debug view (RN-35). What stays
// is one audit row per opening and per change, in the tenant's append-only log (RN-07).

export const OperatorAction = {
  tenantRead: 'operator.tenant_read',
  qualityReview: 'operator.quality_review',
  courtesy: 'operator.courtesy',
} as const;
export const OPERATOR_ENTITY = 'operator_access';

export interface OperatorAudit {
  tenantId: string;
  operatorId: string;
  action: string;
  details: Prisma.InputJsonValue;
}

export function auditOperator(tx: Tx, entry: OperatorAudit) {
  return tx.auditLog.create({
    data: {
      tenantId: entry.tenantId,
      actorType: ActorType.operator,
      actorId: entry.operatorId,
      action: entry.action,
      entity: OPERATOR_ENTITY,
      after: entry.details,
    },
  });
}
