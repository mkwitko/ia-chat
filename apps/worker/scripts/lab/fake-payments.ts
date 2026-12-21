import { randomUUID } from 'node:crypto';

// H-210 (E): a fake Asaas for the lab; enviar_link_pagamento shows up only for a lab tenant with
// an approved payment account. Nothing leaves the process.

const LAB_INVOICE = 'https://sandbox.asaas.com/i/lab-ficticio';
const LAB_TOKEN_KEY = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';

export const LAB_PAYMENTS = {
  tokenKey: LAB_TOKEN_KEY,
  client: {
    createCharge: () =>
      Promise.resolve({ id: `pay_${randomUUID()}`, status: 'PENDING', invoiceUrl: LAB_INVOICE }),
    cancelCharge: () => Promise.resolve(),
  },
};

/** H-83 as in production (worker wiring): Agenda and Pro offer enviar_link_agendamento. */
const BOOKING_LINK = { webOrigin: 'https://lab.example', key: undefined };

export const LAB_LINK_DEPS = { bookingLink: BOOKING_LINK, payments: LAB_PAYMENTS };
