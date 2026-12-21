import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements, memberAc, ownerAc } from 'better-auth/plugins/organization/access';

// RN-34: owner, professional, receptionist. Receptionist does not see billing
// nor change integrations. Billing is the owner's (hypothesis H-10). Assistant settings
// (autonomy, identity) speak to patients: receptionist only reads them (hypothesis H-14).
// Agenda: the receptionist views and books; availability, blocks and vacation are the owner's
// and the professional's (hypothesis H-18). Connecting the WhatsApp number is the owner's alone:
// it binds the clinic's number to us; the clinic pays Meta with its own card (H-05, E-24).
// Customers: the receptionist reads and updates (stage, consent, packages) but does not export
// the data; results (money, rates) are the owner's and the professional's (hypothesis H-61, M-05).

export const Role = {
  owner: 'owner',
  professional: 'professional',
  receptionist: 'receptionist',
} as const;

export type Role = (typeof Role)[keyof typeof Role];

const Action = {
  read: 'read',
  book: 'book',
  manage: 'manage',
  update: 'update',
  export: 'export',
} as const;

const statement = {
  ...defaultStatements,
  billing: [Action.read, Action.manage],
  integrations: [Action.read, Action.manage],
  assistant: [Action.read, Action.manage],
  agenda: [Action.read, Action.book, Action.manage],
  whatsapp: [Action.manage],
  features: [Action.manage],
  customers: [Action.read, Action.update, Action.export],
  results: [Action.read],
} as const;

export const ac = createAccessControl(statement);

export const roles = {
  [Role.owner]: ac.newRole({
    ...ownerAc.statements,
    billing: [Action.read, Action.manage],
    integrations: [Action.read, Action.manage],
    assistant: [Action.read, Action.manage],
    agenda: [Action.read, Action.book, Action.manage],
    whatsapp: [Action.manage],
    features: [Action.manage],
    customers: [Action.read, Action.update, Action.export],
    results: [Action.read],
  }),
  [Role.professional]: ac.newRole({
    ...memberAc.statements,
    integrations: [Action.read, Action.manage],
    assistant: [Action.read, Action.manage],
    agenda: [Action.read, Action.book, Action.manage],
    customers: [Action.read, Action.update, Action.export],
    results: [Action.read],
  }),
  [Role.receptionist]: ac.newRole({
    ...memberAc.statements,
    integrations: [Action.read],
    assistant: [Action.read],
    agenda: [Action.read, Action.book],
    customers: [Action.read, Action.update],
  }),
};

/**
 * H-209: the platform operator inside a client's panel (active grant, RN-35). Settings only: the
 * assistant, hours and services, feature switches, reading integrations and the plan. Never
 * conversations, customers, results, booking, the WhatsApp number or billing changes.
 */
export const operatorRole = ac.newRole({
  integrations: [Action.read],
  assistant: [Action.read, Action.manage],
  agenda: [Action.read, Action.manage],
  features: [Action.manage],
  billing: [Action.read],
});

export type PermissionRequest = Parameters<(typeof roles)[Role]['authorize']>[0];

export const Permission = {
  billingRead: { billing: [Action.read] },
  billingManage: { billing: [Action.manage] },
  integrationsRead: { integrations: [Action.read] },
  integrationsManage: { integrations: [Action.manage] },
  assistantRead: { assistant: [Action.read] },
  assistantManage: { assistant: [Action.manage] },
  agendaRead: { agenda: [Action.read] },
  agendaBook: { agenda: [Action.book] },
  agendaManage: { agenda: [Action.manage] },
  customersRead: { customers: [Action.read] },
  customersUpdate: { customers: [Action.update] },
  customersExport: { customers: [Action.export] },
  resultsRead: { results: [Action.read] },
  whatsappManage: { whatsapp: [Action.manage] },
  /** Recursos (H-51): which features run is the owner's, like the plan. */
  featuresManage: { features: [Action.manage] },
} as const satisfies Record<string, PermissionRequest>;

export function isRole(value: string): value is Role {
  return Object.values<string>(Role).includes(value);
}
