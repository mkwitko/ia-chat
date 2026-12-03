import * as m from 'motion/react-m';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PRODUCT_NAME } from '@/copy';
import { BrandMark } from '../brand-mark';
import { AuthBrandPanel } from './auth-brand-panel';

interface AuthFrameProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: { to: string; label: string };
}

/** Signed-out frame shared by sign-in, sign-up and password screens. */
export function AuthFrame({ title, subtitle, children, footer }: Readonly<AuthFrameProps>) {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-5xl items-start gap-8 px-4 py-10 sm:items-stretch lg:py-12">
      <AuthBrandPanel />
      <m.div
        className="mx-auto flex w-full max-w-md flex-col justify-center gap-6 lg:mx-0 lg:flex-1"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="flex items-center gap-3 px-1">
          <BrandMark size={40} />
          <span className="text-lg font-semibold">{PRODUCT_NAME}</span>
        </div>
        {/* The form on one soft card over the stone ground (DESIGN.md, "Entrar e convites"). */}
        <div className="flex flex-col gap-6 rounded-3xl bg-card p-5 shadow-card sm:p-8">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </div>
        {footer && (
          <Link
            to={footer.to}
            className="inline-flex min-h-11 items-center self-start px-1 text-sm font-semibold text-primary"
          >
            {footer.label}
          </Link>
        )}
      </m.div>
    </main>
  );
}

export function FormAlert({ message }: Readonly<{ message: string | null }>) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-foreground">
      {message}
    </p>
  );
}

export function FormNote({ message }: Readonly<{ message: string | null }>) {
  if (!message) return null;
  return (
    <p role="status" className="rounded-2xl bg-muted px-4 py-3 text-sm">
      {message}
    </p>
  );
}
