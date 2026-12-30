import { centsToInput } from '@/lib/money';
import { OFFER_TEMPLATES } from './offer-templates';
import { cents, NAME, OFF, ON, PRICE, serviceChoices } from './service-fields';
import type { ChatOptions } from './templates-api';
import { listOf } from './template-model';
import { FieldKind, type Field, type Template, type Values } from './template-types';

// H-291: Serviços e preços.

const MAX_MINUTES = 600;
const DEFAULT_MINUTES = '60';
const NO_SERVICE = 'Você ainda não tem serviço cadastrado. Comece por "Cadastrar um serviço".';

const serviceOf = (options: ChatOptions, { service }: Values) =>
  options.services.find((one) => one.id === service);
const noService = ({ services }: ChatOptions) => (services.length > 0 ? undefined : NO_SERVICE);
const chosen = (_: ChatOptions, { service }: Values) => Boolean(service);

const SERVICE: Field = {
  id: 'service',
  label: 'Qual serviço?',
  kind: FieldKind.select,
  choices: serviceChoices,
};
const MINUTES: Field = {
  id: 'minutes',
  label: 'Duração em minutos',
  kind: FieldKind.number,
  max: MAX_MINUTES,
  start: () => DEFAULT_MINUTES,
};

const servicePrice: Template = {
  id: 'service-price',
  label: 'Mudar preço ou duração',
  empty: noService,
  fields: [
    SERVICE,
    {
      ...PRICE,
      when: chosen,
      start: (options, values) => centsToInput(serviceOf(options, values)?.priceCents ?? 0),
    },
    {
      ...MINUTES,
      when: chosen,
      start: (options, values) => String(serviceOf(options, values)?.durationMinutes ?? ''),
    },
  ],
  build: (values, options) => {
    const now = serviceOf(options, values);
    const priceCents = cents(values.price);
    const durationMinutes = Number(values.minutes);
    const changed = {
      ...(priceCents === now?.priceCents ? {} : { priceCents }),
      ...(durationMinutes === now?.durationMinutes ? {} : { durationMinutes }),
    };
    return Object.keys(changed).length > 0
      ? [{ kind: 'service', serviceId: values.service, ...changed }]
      : [];
  },
};

const serviceAdd: Template = {
  id: 'service-add',
  label: 'Cadastrar um serviço',
  fields: [NAME, PRICE, MINUTES],
  build: ({ name = '', price, minutes }) => [
    {
      kind: 'service_add',
      name: name.trim(),
      priceCents: cents(price),
      durationMinutes: Number(minutes),
    },
  ],
};

const serviceVisible: Template = {
  id: 'service-visible',
  label: 'Escolher o que o assistente oferece',
  empty: noService,
  fields: [
    {
      id: 'shown',
      label: 'Deixe marcados os serviços que ele pode oferecer',
      kind: FieldKind.checks,
      optional: true,
      choices: serviceChoices,
      start: ({ services }) =>
        services
          .filter((one) => one.visibleToPatient)
          .map(({ id }) => id)
          .join(','),
    },
  ],
  build: ({ shown }, { services }) =>
    services
      .filter((one) => one.visibleToPatient !== listOf(shown).includes(one.id))
      .map(({ id, visibleToPatient }) => ({
        kind: 'service_detail',
        serviceId: id,
        field: 'visibleToPatient',
        value: visibleToPatient ? OFF : ON,
      })),
};

const serviceRemove: Template = {
  id: 'service-remove',
  label: 'Tirar um serviço',
  empty: noService,
  fields: [SERVICE],
  build: ({ service }) => [{ kind: 'remove', what: 'service', target: service }],
};

export const SERVICE_TEMPLATES: readonly Template[] = [
  servicePrice,
  serviceAdd,
  serviceVisible,
  serviceRemove,
  ...OFFER_TEMPLATES,
];
