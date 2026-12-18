import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { FeatureState } from '../features/features-api';

// Mirrors apps/api/src/growth/*-routes.ts (the web does not import server code).

export const GrowthPath = {
  leadFollowUp: '/api/growth/lead-follow-up',
  reviewRequest: '/api/growth/review-request',
  returnAlert: '/api/growth/return-alert',
} as const;
const PUT = 'PUT';

export interface LeadFollowUpView {
  /** On/off is the feature switch (H-56); shown here. */
  feature: FeatureState;
  days: number;
  /** Null until the owner approves a text. */
  text: string | null;
  defaultText: string;
  defaultDays: number;
}

export type LeadFollowUpInput = Pick<LeadFollowUpView, 'days'> & { text: string };

export const useLeadFollowUp = () =>
  useQuery({
    queryKey: [GrowthPath.leadFollowUp],
    queryFn: () => api<LeadFollowUpView>(GrowthPath.leadFollowUp),
  });

export function useSaveLeadFollowUp() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: LeadFollowUpInput) =>
      api<LeadFollowUpView>(GrowthPath.leadFollowUp, { method: PUT, body }),
    onSuccess: (data) => client.setQueryData([GrowthPath.leadFollowUp], data),
  });
}

export interface ReviewRequestView {
  /** On/off is the feature switch (H-56); shown here. */
  feature: FeatureState;
  delayHours: number;
  /** From the business profile; null means nothing goes out. */
  reviewLink: string | null;
  defaultDelayHours: number;
}

export type ReviewRequestInput = Pick<ReviewRequestView, 'delayHours'>;

export const useReviewRequest = () =>
  useQuery({
    queryKey: [GrowthPath.reviewRequest],
    queryFn: () => api<ReviewRequestView>(GrowthPath.reviewRequest),
  });

export function useSaveReviewRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ReviewRequestInput) =>
      api<ReviewRequestView>(GrowthPath.reviewRequest, { method: PUT, body }),
    onSuccess: (data) => client.setQueryData([GrowthPath.reviewRequest], data),
  });
}

export interface ReturnAlertView {
  feature: FeatureState;
  days: number;
  defaultDays: number;
}

export const useReturnAlert = () =>
  useQuery({
    queryKey: [GrowthPath.returnAlert],
    queryFn: () => api<ReturnAlertView>(GrowthPath.returnAlert),
  });

export function useSaveReturnAlert() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Pick<ReturnAlertView, 'days'>) =>
      api<ReturnAlertView>(GrowthPath.returnAlert, { method: PUT, body }),
    onSuccess: (data) => client.setQueryData([GrowthPath.returnAlert], data),
  });
}
