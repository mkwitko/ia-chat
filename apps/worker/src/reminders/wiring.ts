import { createChannelSender, createTemplateSender, wahaConfig } from '@app/channels';
import {
  NodeEnv,
  channelTokenReader,
  googleCalendarConfig,
  googleCalendarEnvSchema,
} from '@app/core';
import { REMINDER_SWEEP_QUEUE, createCalendarResolver, type Db } from '@app/db';
import type { Alert } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import type { Notifier } from '../notify/index.ts';
import { sweepAnamnesisLinks } from '../leads/anamnesis-link.ts';
import { sweepLeadFollowUps } from '../leads/lead-follow-up.ts';
import { sweepReturnAlerts } from '../leads/return-alert.ts';
import { sweepReviewRequests } from '../leads/review-request.ts';
import { sweepSatisfaction } from '../leads/satisfaction.ts';
import { sweepNoShows } from '../waitlist/no-show.ts';
import { sweepWaitlist } from '../waitlist/offer-sweep.ts';
import { sweepScheduledMessages } from './sweep.ts';
import { sweepDeposits } from '../deposit/deposit-sweep.ts';

const EVERY_MINUTE = '* * * * *';
const SWEPT = 'reminder sweep done';
const FOLLOWED = 'waitlist and no-show sweep done';

export interface ReminderWiring {
  boss: PgBoss;
  db: Db;
  alert: Alert;
  /** M-09: the professional hears about a waitlist offer or no-show message that could not go out. */
  notify: Notifier;
  nodeEnv: string;
  accessToken: string | undefined;
  /** META_TOKEN_KEY: reads each channel's own token (E-24). */
  tokenKey: string | undefined;
  log: (fields: object, message: string) => void;
  /** H-81: the panel origin of the questionnaire link; the link goes out only with HEALTH_DATA_KEY. */
  anamnesis: { webOrigin: string; keySet: boolean };
}

/**
 * E-22: the minute sweep of due confirmations and reminders, through the same channel as turns.
 * M-09 rides on it: waitlist offers and the message after a no-show; H-52: Pix deposits.
 */
export async function startReminderSweep(wiring: ReminderWiring): Promise<void> {
  const { boss, db, alert, log } = wiring;
  const config = {
    accessToken: wiring.accessToken,
    readChannelToken: channelTokenReader(wiring.tokenKey),
    waha: wahaConfig(process.env),
    devFallback: wiring.nodeEnv !== NodeEnv.production,
    log,
  };
  const channel = { send: createChannelSender(config), sendTemplate: createTemplateSender(config) };
  // H-52: releasing an expired deposit also removes its Google event.
  const google = googleCalendarConfig(googleCalendarEnvSchema.parse(process.env));
  const calendar = google ? createCalendarResolver({ db, config: google, alert }) : undefined;
  await boss.schedule(REMINDER_SWEEP_QUEUE.name, EVERY_MINUTE);
  await boss.work(REMINDER_SWEEP_QUEUE.name, async () => {
    const now = new Date();
    const result = await sweepScheduledMessages({ db, channel, alert, now });
    if (Object.values(result).some(Boolean)) log(result, SWEPT);
    const follow = { db, channel, alert, notify: wiring.notify, now };
    const waitlist = await sweepWaitlist(follow);
    const noShows = await sweepNoShows(follow);
    const leads = await sweepLeadFollowUps(follow);
    const reviews = await sweepReviewRequests(follow);
    const returns = await sweepReturnAlerts(follow);
    const satisfaction = await sweepSatisfaction(follow);
    const deposits = await sweepDeposits({ ...follow, calendar });
    const { webOrigin, keySet } = wiring.anamnesis;
    const anamnesis = keySet ? await sweepAnamnesisLinks({ ...follow, webOrigin }) : 0;
    const { asked: surveys, answered: surveyAnswers } = satisfaction;
    const done = { ...waitlist, noShows, leads, reviews, returns, deposits, anamnesis };
    const counts = { ...done, surveys, surveyAnswers };
    if (Object.values(counts).some((count) => count > 0)) log(counts, FOLLOWED);
  });
}
