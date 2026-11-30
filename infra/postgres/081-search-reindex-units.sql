-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
--
-- A new collection schema revision queues every record of the collection for
-- search reindexing. The trigger selected those records with tenant-only
-- claims, so the unit RLS on core.app_records hid every unit record: only the
-- app-global records were requeued, the unit records kept index documents of
-- the old schema revision, and the search ACL then rejected them as stale.
-- The requeue now runs with the search worker role that the unit RLS already
-- exempts for maintenance reads; it only enqueues ids, never returns data.
BEGIN;
SET LOCAL ROLE junctura_app_owner;

DO $migration$
DECLARE source text; updated text;
BEGIN
  source := pg_get_functiondef('app_private.search_enqueue()'::regprocedure);
  updated := replace(source, $old$  IF TG_TABLE_NAME='record_collections' THEN
    INSERT INTO search_index_jobs$old$,
    $new$  IF TG_TABLE_NAME='record_collections' THEN
    PERFORM set_config('request.jwt.claims',
      jsonb_build_object('tenant_id',tenant,'role','junctura_search_worker')::text,true);
    INSERT INTO search_index_jobs$new$);
  IF updated = source THEN RAISE EXCEPTION 'Unexpected search_enqueue definition'; END IF;
  EXECUTE updated;
END $migration$;

RESET ROLE;
INSERT INTO core.schema_migrations(version) VALUES(81);
NOTIFY pgrst,'reload schema';
COMMIT;
