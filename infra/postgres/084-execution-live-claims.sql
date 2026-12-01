-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
--
-- execution_private.live rebuilds the initiator's claims to re-check authority.
-- A service-initiated execution has no recipient unit, so the rebuilt claims held
-- "human_app_id": null; core.resource_actor tests that key for presence and then
-- refused the backend of a partitioned app. Drop null claims so the rebuilt
-- context matches the original caller.
BEGIN;
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

DO $migration$
DECLARE source text; updated text;
BEGIN
  source := pg_get_functiondef('execution_private.live(execution_private.executions)'::regprocedure);
  updated := replace(replace(source,
    $old$PERFORM set_config('request.jwt.claims',jsonb_build_object('tenant_id',e.tenant_id,$old$,
    $new$PERFORM set_config('request.jwt.claims',jsonb_strip_nulls(jsonb_build_object('tenant_id',e.tenant_id,$new$),
    $old$'human_app_id',CASE WHEN e.recipient_unit IS NOT NULL THEN e.consumer_app_id END)::text,true);$old$,
    $new$'human_app_id',CASE WHEN e.recipient_unit IS NOT NULL THEN e.consumer_app_id END))::text,true);$new$);
  IF updated=source OR position('jsonb_strip_nulls' in updated)=0 OR position('END))::text,true)' in updated)=0 THEN
    RAISE EXCEPTION 'Unexpected execution liveness check';
  END IF;
  EXECUTE updated;
END $migration$;

RESET ROLE;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES(84);
NOTIFY pgrst,'reload schema';
COMMIT;
