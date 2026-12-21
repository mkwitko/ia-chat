import {
  AUTO_MESSAGE_PLACEHOLDERS,
  TEMPLATE_EXAMPLES,
  TEMPLATE_KINDS,
  TemplateKind,
  defaultText,
  fromMetaBody,
  type AutoMessageKind,
} from '@app/core';
import { TemplateStatus, SUBMIT_COOLDOWN_MS, type Tx } from '@app/db';

// H-214: what the panel shows of each template that goes out after the 24 h window.

type Row = Awaited<ReturnType<Tx['messageTemplateVersion']['findMany']>>[number];

const SHOWN_ATTEMPT: ReadonlySet<TemplateStatus> = new Set([
  TemplateStatus.pending,
  TemplateStatus.rejected,
  TemplateStatus.paused,
]);

export function templateView(rows: Row[]) {
  return {
    examples: TEMPLATE_EXAMPLES,
    messages: Object.values(TemplateKind).map((kind) => kindView(kind, rows)),
  };
}

function kindView(kind: TemplateKind, rows: Row[]) {
  const { variants } = TEMPLATE_KINDS[kind];
  const [first] = variants;
  const suffix = first?.suffix ?? '';
  const own = rows.filter((row) => variants.some((one) => one.baseName === row.baseName));
  const forFirst = own.filter((row) => row.baseName === first?.baseName);
  const active = forFirst.find((row) => row.active);
  const latest = [...forFirst].sort((a, b) => b.version - a.version)[0];
  const attempt =
    latest && latest.id !== active?.id && SHOWN_ATTEMPT.has(latest.status) ? latest : null;
  const last = Math.max(0, ...own.map((row) => row.submittedAt.getTime()));
  return {
    kind,
    defaultText: defaultText(kind),
    /** What goes out now: the active version, or the default when there is none. */
    currentText: active ? fromMetaBody(active, suffix) : defaultText(kind),
    custom: active !== undefined,
    placeholders: AUTO_MESSAGE_PLACEHOLDERS[kind as AutoMessageKind],
    systemLine: suffix.trim() || null,
    buttons: first?.source.buttons ?? null,
    attempt: attempt && {
      text: fromMetaBody(attempt, suffix),
      status: attempt.status,
      reason: attempt.rejectionReason,
      submittedAt: attempt.submittedAt,
    },
    /** One submission per template per hour. */
    nextSubmitAt: last > 0 ? new Date(last + SUBMIT_COOLDOWN_MS) : null,
  };
}
