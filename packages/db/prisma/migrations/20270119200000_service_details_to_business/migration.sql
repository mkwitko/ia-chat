-- Owner, 19/12/2026: preparo, o que levar, roupa e política de cancelamento deixam o formulário de
-- serviço (um texto por assunto, no consultório). O que já estava preenchido por serviço passa para
-- o texto do consultório (Sua área > preparo; Pagamento e desmarcação > regra), sem repetir o que
-- já está lá, e os campos do serviço ficam vazios.

-- services forces RLS, which the migrator also obeys: lifted around the data move.
alter table "services" no force row level security;

WITH extra AS (
  SELECT s.tenant_id,
         string_agg(DISTINCT trim(txt), '. ') AS prep
    FROM services s,
         LATERAL unnest(ARRAY[s.what_to_bring, s.preparation, s.attire]) AS txt
   WHERE txt IS NOT NULL AND trim(txt) <> ''
   GROUP BY s.tenant_id
)
UPDATE tenants t
   SET business_profile = jsonb_set(
         COALESCE(t.business_profile, '{}'::jsonb),
         '{preparation}',
         to_jsonb(left(concat_ws('. ', NULLIF(trim(t.business_profile->>'preparation'), ''), extra.prep), 600)))
  FROM extra
 WHERE extra.tenant_id = t.id;

WITH policy AS (
  SELECT DISTINCT ON (s.tenant_id) s.tenant_id, trim(s.cancellation_policy) AS txt
    FROM services s
   WHERE s.cancellation_policy IS NOT NULL AND trim(s.cancellation_policy) <> ''
   ORDER BY s.tenant_id, s.created_at
)
UPDATE tenants t
   SET business_profile = jsonb_set(
         COALESCE(t.business_profile, '{}'::jsonb), '{cancellationPolicy}', to_jsonb(left(policy.txt, 600)))
  FROM policy
 WHERE policy.tenant_id = t.id
   AND COALESCE(trim(t.business_profile->>'cancellationPolicy'), '') = '';

UPDATE services
   SET what_to_bring = NULL, preparation = NULL, attire = NULL, cancellation_policy = NULL
 WHERE what_to_bring IS NOT NULL OR preparation IS NOT NULL
    OR attire IS NOT NULL OR cancellation_policy IS NOT NULL;

alter table "services" force row level security;
