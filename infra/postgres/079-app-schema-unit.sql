-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
--
-- An enrolled backend of a partitioned application may keep operating in the
-- app-global scope without selecting a unit. Collection schemas, masking and
-- records or objects written with a NULL resource_unit belong to that scope;
-- record and object reads and writes stay restricted by the unit RLS, so a
-- no-unit backend never sees or changes a unit's rows. A backend that needs a
-- particular unit still selects it with the junctura_unit attribute.
BEGIN;
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

DO $migration$
DECLARE source text; updated text;
BEGIN
  source := pg_get_functiondef('core.resource_actor()'::regprocedure);
  updated := replace(source, $old$    AND (coalesce(claims.c->>'resource_unit'=ANY(a.deployment_units),false)
         OR cardinality(a.deployment_units)=0 AND claims.c->>'resource_unit' IS NULL)$old$,
    $new$    AND (coalesce(claims.c->>'resource_unit'=ANY(a.deployment_units),false)
         OR cardinality(a.deployment_units)=0 AND claims.c->>'resource_unit' IS NULL
         OR claims.c->>'resource_unit' IS NULL AND e.resource_subject=claims.c->>'sub'
           AND NOT (claims.c ? 'human_app_id'))$new$);
  IF updated=source THEN RAISE EXCEPTION 'Unexpected resource actor unit rule'; END IF;
  EXECUTE updated;

  source := pg_get_functiondef('core.app_access_check(jsonb)'::regprocedure);
  updated := replace(source, $old$    ELSIF backend THEN
      IF requested_unit=ANY(a.deployment_units) AND EXISTS (
        SELECT FROM directory_units u WHERE u.tenant_id=tenant AND u.unit=requested_unit AND NOT u.pending_delete
          AND u.confirmed_value IS NOT NULL) THEN selected_unit := requested_unit;
      ELSE code := 'unit_mismatch'; END IF;$old$,
    $new$    ELSIF backend THEN
      IF requested_unit=ANY(a.deployment_units) AND EXISTS (
        SELECT FROM directory_units u WHERE u.tenant_id=tenant AND u.unit=requested_unit AND NOT u.pending_delete
          AND u.confirmed_value IS NOT NULL) THEN selected_unit := requested_unit;
      ELSIF requested_unit IS NULL AND coalesce((payload->>'userRoute')::boolean,false) THEN
        -- The app's own backend stays in the app-global, NULL-unit scope unless
        -- it names one. Unit-scoped routes still require a unit below.
        selected_unit := NULL;
      ELSE code := 'unit_mismatch'; END IF;$new$);
  IF updated=source THEN RAISE EXCEPTION 'Unexpected app access check'; END IF;
  EXECUTE updated;
END $migration$;

RESET ROLE;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES(79);
NOTIFY pgrst,'reload schema';
COMMIT;
