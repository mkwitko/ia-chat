import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LoadingCopy } from '@/copy';
import { MetricGridSkeleton } from '../../app/results/metric';
import { AppBootSkeleton, PageBootSkeleton } from '../../app/shell/boot-skeleton';
import {
  AgendaSkeleton,
  CardSkeleton,
  ListSkeleton,
  StatSkeleton,
  SummaryRowsSkeleton,
  ThreadSkeleton,
} from './skeleton';

const SKELETONS = {
  ListSkeleton,
  CardSkeleton,
  SummaryRowsSkeleton,
  ThreadSkeleton,
  AgendaSkeleton,
  StatSkeleton,
  MetricGridSkeleton,
  AppBootSkeleton,
  PageBootSkeleton,
};

describe('skeletons (RN-53)', () => {
  it.each(Object.entries(SKELETONS))(
    '%s is a busy status with text for screen readers',
    (_, Skeleton) => {
      const html = renderToStaticMarkup(<Skeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain(`<span class="sr-only">${LoadingCopy}</span>`);
    },
  );

  it('keeps the space but hides the blocks until the delay has passed (no flash)', () => {
    expect(renderToStaticMarkup(<ListSkeleton />)).toContain('invisible');
  });

  it('stops the pulse for people who ask for less motion', () => {
    expect(renderToStaticMarkup(<CardSkeleton />)).toContain('motion-reduce:animate-none');
  });
});
