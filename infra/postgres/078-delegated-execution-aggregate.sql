-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
-- Participant-scoped execution rows for the delegated workflow aggregate.
-- Authorization runs in this function before the engine status is read or a
-- group is counted, mirroring the migration 077 case list.
BEGIN;
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

CREATE OR REPLACE FUNCTION core.workflow_delegated_aggregate(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, app_private, pg_temp
SET timezone = 'UTC' AS $$
DECLARE
  tenant text := record_tenant();
  claims jsonb := current_setting('request.jwt.claims',true)::jsonb;
  actor uuid := workflow_delegated_app();
  selected_unit text := claims->>'app_unit';
  definition_filter text;
  items jsonb;
BEGIN
  IF payload IS NULL OR jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN
    RETURN record_error(400,'invalid_request');
  END IF;
  IF EXISTS (SELECT FROM jsonb_object_keys(payload) AS entry(name) WHERE entry.name <> 'definitionKey') THEN
    RETURN record_error(400,'invalid_request');
  END IF;
  definition_filter := payload->>'definitionKey';
  IF definition_filter IS NOT NULL AND definition_filter !~ '^[a-z][a-z0-9_]{2,63}$' THEN
    RETURN record_error(400,'invalid_request');
  END IF;
  IF actor IS NULL OR selected_unit IS NULL OR NOT coalesce(claims->'units' ? selected_unit,false)
      OR NOT workflow_delegated_assigned(actor, selected_unit) THEN
    RETURN jsonb_build_object('status',200,'value','[]'::jsonb);
  END IF;

  -- Only rows passing the exact application/client, assigned-unit and live
  -- Directory participation checks can contribute to a count. Definition
  -- filtering happens in the same authorized predicate.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'executionId', page.execution_id,
      'definitionId', page.definition_id,
      'definitionKey', page.definition_key,
      'senderUnit', page.sender_unit,
      -- The same external-destination rule as the delegated case list.
      'receiverUnit', (SELECT CASE count(DISTINCT unit) FILTER (WHERE unit <> page.sender_unit)
        WHEN 0 THEN min(unit)
        WHEN 1 THEN min(unit) FILTER (WHERE unit <> page.sender_unit)
      END FROM (SELECT step.value->>'unit' AS unit FROM jsonb_each(page.steps) AS step) routing)
    ) ORDER BY page.created_at DESC, page.business_key DESC),'[]'::jsonb)
  INTO items
  FROM (
    SELECT r.business_key, r.execution_id, r.definition_id, r.definition_key,
      r.sender_unit, r.steps, r.created_at
    FROM workflow_executions r
    WHERE r.tenant_id=tenant
      AND r.delegated_app_id=actor
      AND r.delegated_client_id=claims->>'client_id'
      AND r.execution_id IS NOT NULL
      AND (definition_filter IS NULL OR r.definition_key=definition_filter)
      AND workflow_delegated_participant(r)
    ORDER BY r.created_at DESC, r.business_key DESC
    LIMIT 10001
  ) page;
  IF jsonb_array_length(items) > 10000 THEN RETURN record_error(400,'invalid_query'); END IF;
  RETURN jsonb_build_object('status',200,'value',items);
END $$;

REVOKE ALL ON FUNCTION core.workflow_delegated_aggregate(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.workflow_delegated_aggregate(jsonb) TO junctura_workflow_api;

RESET ROLE;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES (78);
NOTIFY pgrst, 'reload schema';
COMMIT;
