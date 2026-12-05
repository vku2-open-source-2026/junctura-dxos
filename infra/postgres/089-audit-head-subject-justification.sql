-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
BEGIN;
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

DO $$
DECLARE change record; definition text;
BEGIN
  FOR change IN SELECT * FROM (VALUES
    ('core.audit_verify(jsonb)',
      $old$'chainSeq',head.last_seq,'eventId',NULL,$old$,
      $new$'chainSeq',seq + CASE WHEN head.last_seq>seq THEN 1 ELSE 0 END,
      'eventId',CASE WHEN head.last_seq<=seq THEN r.event_id END,$new$),
    ('core.audit_verify(jsonb)',
      $old$'chainSeq',seq,'eventId',NULL,'reason','head_mismatch'$old$,
      $new$'chainSeq',seq,'eventId',r.event_id,'reason','head_mismatch'$new$),
    ('core.audit_verify(jsonb)',
      $old$CASE WHEN broken IS NULL AND seq>0 THEN 'sha256:' || prev ELSE NULL END$old$,
      -- Prefer the verified prefix, then a stored checksum when no entry could be verified.
      $new$'sha256:' || CASE WHEN seq>0 THEN prev
      WHEN broken IS NOT NULL THEN coalesce(r.stored,head.last_hash) END$new$),
    ('core.subject_access_command(text,jsonb)',
      $old$WHERE v.tenant_id=x.tenant_id AND v.version_id=e.version_id))) AS entry,$old$,
      $new$WHERE v.tenant_id=x.tenant_id AND v.version_id=e.version_id)))
            || CASE WHEN x.emergency AND x.justification IS NOT NULL
              THEN jsonb_build_object('justification', left(x.justification, 500))
              ELSE '{}'::jsonb END AS entry,$new$)
  ) AS v(signature,old_text,new_text) LOOP
    definition:=pg_get_functiondef(change.signature::regprocedure);
    IF strpos(definition,change.old_text)=0 THEN
      RAISE EXCEPTION 'Unexpected function definition for %',change.signature;
    END IF;
    EXECUTE replace(definition,change.old_text,change.new_text);
  END LOOP;
END $$;

RESET ROLE;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES (89);
NOTIFY pgrst,'reload schema';
COMMIT;
