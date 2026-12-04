-- H-72 matrix: failure kinds for messy patients and configuration checks (eval/taxonomy.ts).
ALTER TYPE "FailureKind" ADD VALUE 'unwanted_handoff';
ALTER TYPE "FailureKind" ADD VALUE 'ignored_date_time';
ALTER TYPE "FailureKind" ADD VALUE 'closed_day_offered';
ALTER TYPE "FailureKind" ADD VALUE 'repeated';
ALTER TYPE "FailureKind" ADD VALUE 'wrong_identity';
