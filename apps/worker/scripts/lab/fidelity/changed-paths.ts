import { execFileSync } from 'node:child_process';

// H-174: the files `--changed <ref>` reads: changed since the merge base with the ref, plus what
// is not committed yet. Paths only, never content.

// An absolute path: the lab never resolves git through PATH.
const GIT = '/usr/bin/git';
const NEW_LINE = '\n';
const NAME_ONLY = ['diff', '--name-only'];

const lines = (args: string[]): string[] =>
  execFileSync(GIT, [...NAME_ONLY, ...args], { encoding: 'utf8' }).split(NEW_LINE);

export function changedPaths(ref: string): string[] {
  return [...new Set([...lines([`${ref}...HEAD`]), ...lines(['HEAD'])].filter(Boolean))];
}
