-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
--
-- Registering a collection schema rebuilds the indexed-field projection of its
-- records. That rebuild reads core.app_records under the unit RLS, so it only
-- sees the records of the caller's own scope, but it deleted the projection of
-- every record in the collection. Re-registering an unchanged schema from the
-- app-global backend scope therefore dropped the indexed values of every unit
-- record, and `where[...]` queries silently stopped matching them. The rebuild
-- now replaces only the projection of the records the caller can see; other
-- units keep theirs, and each record's projection is still refreshed on write.
BEGIN;
SET LOCAL ROLE junctura_app_owner;

DO $migration$
DECLARE source text; updated text;
BEGIN
  source := pg_get_functiondef('app_private.record_register(uuid,text,jsonb)'::regprocedure);
  updated := replace(source, $old$  DELETE FROM record_field_values
    WHERE tenant_id = tenant AND owner_app_id = p_owner_app AND collection = p_collection;$old$,
    $new$  DELETE FROM record_field_values f
    WHERE f.tenant_id = tenant AND f.owner_app_id = p_owner_app AND f.collection = p_collection
      AND EXISTS (SELECT FROM core.app_records r
        WHERE (r.tenant_id, r.owner_app_id, r.collection, r.id) = (f.tenant_id, f.owner_app_id, f.collection, f.record_id));$new$);
  IF updated = source THEN RAISE EXCEPTION 'Unexpected record_register definition'; END IF;
  EXECUTE updated;
END $migration$;

RESET ROLE;
INSERT INTO core.schema_migrations(version) VALUES(80);
NOTIFY pgrst,'reload schema';
COMMIT;
