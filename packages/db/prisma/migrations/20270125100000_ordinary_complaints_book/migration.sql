-- H-264 (owner, 26/12/2026): the area's ordinary complaint ("formigamento na mão, vocês tratam?")
-- is why people book; it no longer gets the emergency answer. Real red flags stay, and the signs
-- that made the broad words worth keeping are written out (saddle numbness, one side of the face).
UPDATE "specialty_policies" AS policy
SET "rules" = jsonb_set(policy."rules", '{urgencyTerms}', pruned.terms::jsonb)
FROM (VALUES
  ('quiropraxia', '["perda de força", "dormência na virilha", "formigamento no rosto", "não consigo segurar a urina", "não consigo segurar o xixi"]'),
  ('fisioterapia', '["perda de força", "dormência na virilha", "formigamento no rosto", "não consigo segurar a urina", "não consigo segurar o xixi"]'),
  ('massoterapia', '["dor no peito", "perda de força", "dormência na virilha", "formigamento no rosto"]'),
  ('pilates', '["dor no peito", "tontura forte"]'),
  ('odontologia', '["inchaço no rosto", "sangramento que não para"]'),
  ('podologia', '["ferida que não cicatriza", "pé roxo"]'),
  ('estetica', '["inchaço no rosto", "queimadura", "falta de ar"]'),
  ('terapia-ocupacional', '["perda de força", "me machucar"]'),
  ('medicina', '["dor no peito", "falta de ar", "desmaio", "sangramento que não para"]'),
  ('nutricao', '["desmaio", "tontura forte", "vomitando sangue"]')
) AS pruned(specialty, terms)
WHERE policy."specialty" = pruned.specialty;
