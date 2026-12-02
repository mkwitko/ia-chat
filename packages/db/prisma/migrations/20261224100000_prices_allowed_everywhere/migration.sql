-- Owner decision (02/12/2026): every area may state prices; no specialty forbids them anymore.
-- The rule stays in the policy schema (default false) so a future area could still use it.
UPDATE specialty_policies
SET rules = jsonb_set(rules, '{pricesForbidden}', 'false'::jsonb)
WHERE rules ? 'pricesForbidden';
