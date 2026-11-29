-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
-- Participant-scoped case discovery and durable deadlines for delegated starts.
BEGIN;
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

-- Existing rows use a stable epoch. Setting the volatile default afterward
-- keeps the migration from rewriting the existing execution ledger.
ALTER TABLE app_private.workflow_executions
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT 'epoch'::timestamptz;
ALTER TABLE app_private.workflow_executions
  ALTER COLUMN created_at SET DEFAULT clock_timestamp();

-- The list page narrows by tenant and application and then applies the live
-- participation check before LIMIT; this partial index matches that page and
-- its newest-first keyset order.
CREATE INDEX workflow_executions_delegated_page
  ON app_private.workflow_executions (tenant_id, delegated_app_id, created_at DESC, business_key DESC)
  WHERE delegated_app_id IS NOT NULL AND execution_id IS NOT NULL;
-- A public case key identifies one reservation within its tenant and app.
CREATE UNIQUE INDEX workflow_executions_delegated_case_id
  ON app_private.workflow_executions (tenant_id, delegated_app_id, business_key)
  WHERE delegated_app_id IS NOT NULL;

-- operation 'list' selects a bounded keyset page of delegated executions from
-- the durable reservation ledger after the same live checks as a delegated
-- detail read: the exact app/client from the verified exchange, the assigned
-- unit, and the Directory participation in workflow_delegated_participant.
-- Candidates are ordered newest first by the reservation creation time and the
-- stable ledger case key (business_key), which gives existing and future rows
-- one deterministic total order. Only confirmed executions can appear.
CREATE OR REPLACE FUNCTION core.workflow_delegated_command(operation text, payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, app_private, pg_temp
SET lock_timeout = '2s' SET timezone = 'UTC' AS $$
DECLARE
  tenant text := record_tenant();
  claims jsonb := current_setting('request.jwt.claims', true)::jsonb;
  scope bytea;
  request_id uuid;
  request_digest bytea;
  policy workflow_delegated_policies;
  run workflow_executions;
  steps jsonb;
  default_unit text;
  selected_unit text := claims->>'app_unit';
  actor uuid := workflow_delegated_app();
  receipt jsonb;
  items jsonb;
  case_id uuid;
  after_created timestamptz := 'infinity';
  after_key uuid := '00000000-0000-0000-0000-000000000000';
  due_in_days integer;
BEGIN
  IF operation = 'list' THEN
    IF jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN RETURN record_error(400,'invalid_request'); END IF;
    IF coalesce(payload->>'limit','') !~ '^[0-9]{1,3}$'
        OR (payload->>'limit')::integer NOT BETWEEN 1 AND 101 THEN
      RETURN record_error(400,'invalid_request');
    END IF;
    IF payload ? 'after' AND payload->'after' IS DISTINCT FROM 'null'::jsonb THEN
      IF jsonb_typeof(payload->'after') IS DISTINCT FROM 'array' THEN RETURN record_error(400,'invalid_request'); END IF;
      IF jsonb_array_length(payload->'after') <> 2
          OR coalesce(payload->'after'->>0,'')
            !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|\+00:00)$'
          OR coalesce(payload->'after'->>1,'')
            !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RETURN record_error(400,'invalid_request');
      END IF;
      BEGIN
        after_created := (payload->'after'->>0)::timestamptz;
        after_key := (payload->'after'->>1)::uuid;
      EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
        RETURN record_error(400,'invalid_request');
      END;
    END IF;
    IF payload ? 'caseId' AND coalesce(payload->>'caseId','')
        !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RETURN record_error(400,'invalid_request');
    END IF;
    IF actor IS NULL OR NOT coalesce(claims->'units' ? selected_unit, false)
        OR NOT workflow_delegated_assigned(actor, selected_unit) THEN
      RETURN jsonb_build_object('status',200,'value','[]'::jsonb);
    END IF;
    case_id := CASE WHEN payload ? 'caseId' THEN (payload->>'caseId')::uuid END;
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'caseId', page.business_key,
        'executionId', page.execution_id,
        'definitionId', page.definition_id,
        'definitionKey', page.definition_key,
        'dueAt', page.due_at,
        'createdAt', page.created_at,
        'senderUnit', page.sender_unit,
        -- Use the external destination when a case also has local preparation steps.
        'receiverUnit', (SELECT CASE count(DISTINCT unit) FILTER (WHERE unit <> page.sender_unit)
          WHEN 0 THEN min(unit)
          WHEN 1 THEN min(unit) FILTER (WHERE unit <> page.sender_unit)
        END FROM (SELECT step.value->>'unit' AS unit FROM jsonb_each(page.steps) AS step) routing)
      ) ORDER BY page.created_at DESC, page.business_key DESC),'[]'::jsonb) INTO items
    FROM (
      SELECT r.business_key, r.execution_id, r.definition_id, r.definition_key, r.due_at,
        r.created_at, r.sender_unit, r.steps
      FROM workflow_executions r
      WHERE r.tenant_id=tenant
        AND r.delegated_app_id=actor
        AND r.delegated_client_id=claims->>'client_id'
        AND r.execution_id IS NOT NULL
        AND workflow_delegated_participant(r)
        AND (case_id IS NULL OR r.business_key=case_id)
        AND (r.created_at, r.business_key) < (after_created, after_key)
      ORDER BY r.created_at DESC, r.business_key DESC LIMIT (payload->>'limit')::integer
    ) page;
    RETURN jsonb_build_object('status',200,'value',items);
  END IF;

  IF operation IN ('access','history') THEN
    IF jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN RETURN record_error(400,'invalid_request'); END IF;
    SELECT * INTO run FROM workflow_executions
      WHERE tenant_id=tenant AND execution_id=payload->>'executionId';
    IF NOT FOUND OR run.delegated_app_id IS NULL OR NOT workflow_delegated_participant(run) THEN
      RETURN record_error(404,'not_found');
    END IF;
    IF operation='access' THEN
      RETURN jsonb_build_object('status',200,'value',jsonb_build_object(
        'allowed',true,'executionId',run.execution_id,'caseId',run.business_key,
        'appId',run.delegated_app_id,
        'senderUnit',run.sender_unit,'senderGroup',run.sender_group,'dueAt',run.due_at));
    END IF;
    IF run.steps = '{}'::jsonb OR run.definition_key = 'junctura_checkpoint' THEN
      RETURN jsonb_build_object('status',200,'value','[]'::jsonb);
    END IF;
    IF payload ? 'after' AND payload->'after' IS DISTINCT FROM 'null'::jsonb
        AND jsonb_typeof(payload->'after') IS DISTINCT FROM 'array' THEN
      RETURN record_error(400,'invalid_request');
    END IF;
    IF coalesce(payload->>'limit','') !~ '^[0-9]{1,3}$'
        OR (payload->>'limit')::integer NOT BETWEEN 1 AND 101 THEN
      RETURN record_error(400,'invalid_request');
    END IF;
    SELECT coalesce(jsonb_agg(entry ORDER BY completed_at DESC, task_id DESC),'[]'::jsonb) INTO items
    FROM (
      SELECT completed_at, task_id, jsonb_build_object('taskId', task_id, 'stepKey', o.step_key,
        'unit', o.unit, 'group', candidate_group, 'actorSubject', o.actor_subject,
        'decision', o.decision, 'reason', o.reason, 'completedAt', completed_at) AS entry
      FROM workflow_completion_outbox o
      WHERE o.tenant_id=tenant AND o.execution_id=payload->>'executionId' AND o.state='applied'
        AND (payload->'after' IS NULL OR payload->'after' = 'null'::jsonb
          OR (completed_at, task_id) <
            ((payload->'after'->>0)::timestamptz, payload->'after'->>1))
      ORDER BY completed_at DESC, task_id DESC LIMIT (payload->>'limit')::integer
    ) page;
    RETURN jsonb_build_object('status',200,'value',items);
  END IF;

  IF operation NOT IN ('reserve','confirm') THEN RETURN record_error(400,'invalid_request'); END IF;
  IF NOT core.resource_writer() THEN RETURN record_error(403,'write_forbidden'); END IF;
  IF nullif(claims->>'client_id','') IS NULL THEN RETURN record_error(403,'verified_client_required'); END IF;
  IF actor IS NULL OR selected_unit IS NULL OR NOT (claims->'units' ? selected_unit) THEN
    RETURN record_error(403,'delegation_not_allowed');
  END IF;
  IF payload ? 'dueInDays' THEN
    IF payload ? 'dueAt' OR jsonb_typeof(payload->'dueInDays') IS DISTINCT FROM 'number'
        OR (payload->>'dueInDays') !~ '^([1-9]|[1-8][0-9]|90)$' THEN
      RETURN record_error(400,'invalid_request');
    END IF;
    due_in_days := (payload->>'dueInDays')::integer;
  END IF;
  scope := workflow_delegated_scope();
  request_id := (payload->>'requestKey')::uuid;
  IF scope IS NULL OR request_id IS NULL THEN RETURN record_error(400,'invalid_request'); END IF;
  request_digest := decode(payload->>'digest','hex');
  IF request_digest IS NULL THEN RETURN record_error(400,'invalid_request'); END IF;

  -- The exact operator row is required even for a replay. Retiring the policy or
  -- losing the current sender membership therefore denies further starts.
  SELECT * INTO policy FROM workflow_delegated_policies p
    WHERE p.tenant_id=tenant AND p.app_id=actor AND p.oauth_client_id=claims->>'client_id'
      AND p.definition_id=payload->>'definitionId' AND p.sender_unit=selected_unit FOR SHARE;
  IF NOT FOUND THEN RETURN record_error(403,'workflow_unit_required'); END IF;
  IF NOT workflow_delegated_assigned(actor,policy.sender_unit)
      OR NOT workflow_delegated_group_member(policy.sender_unit,policy.sender_group) THEN
    RETURN record_error(403,'workflow_unit_required');
  END IF;

  -- Serialize the same synthetic key across replicas before reading or creating
  -- the reservation. Only the reserving request may invoke the engine start.
  PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(
    'workflow-delegated', tenant, encode(scope,'hex'), request_id)::text,0));
  SELECT * INTO run FROM workflow_executions
    WHERE tenant_id=tenant AND caller_scope=scope AND request_key=request_id;
  IF FOUND THEN
    -- The same durable key is bound to the original app and sender unit.
    IF run.delegated_app_id IS DISTINCT FROM actor
        OR run.delegated_client_id IS DISTINCT FROM claims->>'client_id'
        OR run.sender_unit IS DISTINCT FROM selected_unit THEN
      RETURN record_error(404,'not_found');
    END IF;
    IF NOT workflow_delegated_sender_current(run) THEN
      RETURN record_error(403,'workflow_unit_required');
    END IF;
    IF run.digest <> request_digest THEN RETURN record_error(422,'idempotency_key_reused'); END IF;
    IF run.start_result IS NOT NULL THEN
      -- Receipts stored before this migration are projected with the row's
      -- durable caseId so every confirmed POST and replay reports it.
      receipt := CASE WHEN jsonb_typeof(run.start_result->'value') = 'object'
        THEN jsonb_set(run.start_result, '{value,caseId}', to_jsonb(run.business_key))
        ELSE run.start_result END;
    ELSIF operation='confirm' AND payload->'execution'->>'definitionId'=run.definition_id THEN
      receipt := jsonb_build_object('status',201,'value',
        payload->'execution' || jsonb_build_object('dueAt',run.due_at,'caseId',run.business_key));
      UPDATE workflow_executions SET execution_id=payload->'execution'->>'id', start_result=receipt
        WHERE tenant_id=tenant AND caller_scope=scope AND request_key=request_id;
    ELSE
      RETURN jsonb_build_object('status',200,'value',
        jsonb_build_object('reserved',false,'businessKey',run.business_key));
    END IF;
    RETURN receipt;
  END IF;
  IF operation <> 'reserve' THEN RETURN record_error(409,'execution_pending_reconciliation'); END IF;

  default_unit := coalesce(payload->>'unit', policy.default_unit);
  SELECT coalesce(jsonb_object_agg(key, value || jsonb_build_object('unit',
    coalesce(value->>'unit', default_unit))), '{}'::jsonb)
    INTO steps FROM jsonb_each(payload->'steps');
  IF EXISTS (
    SELECT FROM (
      SELECT default_unit AS unit UNION SELECT value->>'unit' FROM jsonb_each(steps)
    ) AS needed
    WHERE NOT (needed.unit = ANY(policy.allowed_units)
      AND EXISTS (SELECT FROM applications a WHERE a.tenant_id=tenant AND a.app_id=actor
        AND a.state='active' AND needed.unit=ANY(a.deployment_units))
      AND EXISTS (SELECT FROM directory_units u WHERE u.tenant_id=tenant AND u.unit=needed.unit
        AND NOT u.pending_delete AND u.confirmed_value IS NOT NULL))
  ) THEN RETURN record_error(403,'workflow_unit_required'); END IF;
  IF EXISTS (
    SELECT FROM jsonb_each(steps) AS step,
      LATERAL jsonb_array_elements_text(coalesce(step.value->'groups','[]'::jsonb)) AS candidate(name)
    WHERE NOT EXISTS (
      SELECT FROM directory_groups g WHERE g.tenant_id=tenant AND g.unit=step.value->>'unit'
        AND g.unit_group=candidate.name AND NOT g.pending_delete AND g.confirmed_value IS NOT NULL)
  ) THEN RETURN record_error(403,'workflow_unit_required'); END IF;

  INSERT INTO workflow_executions (tenant_id, caller_scope, request_key, digest,
    definition_id, definition_key, unit, due_at, steps,
    delegated_app_id, delegated_client_id, sender_unit, sender_group, sender_subject)
  VALUES (tenant, scope, request_id, request_digest, payload->>'definitionId', payload->>'definitionKey',
    default_unit, CASE WHEN due_in_days IS NOT NULL THEN clock_timestamp() + make_interval(days => due_in_days)
      ELSE (payload->>'dueAt')::timestamptz END, steps,
    actor, claims->>'client_id', selected_unit, policy.sender_group, claims->>'sub')
  ON CONFLICT (tenant_id, caller_scope, request_key) DO NOTHING
  RETURNING * INTO run;
  IF NOT FOUND THEN
    SELECT * INTO run FROM workflow_executions
      WHERE tenant_id=tenant AND caller_scope=scope AND request_key=request_id;
    IF NOT FOUND THEN RETURN record_error(409,'execution_pending_reconciliation'); END IF;
    IF run.delegated_app_id IS DISTINCT FROM actor
        OR run.delegated_client_id IS DISTINCT FROM claims->>'client_id'
        OR run.sender_unit IS DISTINCT FROM selected_unit THEN
      RETURN record_error(404,'not_found');
    END IF;
    IF NOT workflow_delegated_sender_current(run) THEN
      RETURN record_error(403,'workflow_unit_required');
    END IF;
    IF run.digest <> request_digest THEN RETURN record_error(422,'idempotency_key_reused'); END IF;
    IF run.start_result IS NOT NULL THEN
      receipt := CASE WHEN jsonb_typeof(run.start_result->'value') = 'object'
        THEN jsonb_set(run.start_result, '{value,caseId}', to_jsonb(run.business_key))
        ELSE run.start_result END;
      RETURN receipt;
    END IF;
    RETURN jsonb_build_object('status', 200, 'value',
      jsonb_build_object('reserved',false,'businessKey',run.business_key));
  END IF;
  RETURN jsonb_build_object('status', 200, 'value',
    jsonb_build_object('reserved', true, 'businessKey', run.business_key));
END $$;

REVOKE ALL ON FUNCTION core.workflow_delegated_command(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.workflow_delegated_command(text,jsonb) TO junctura_workflow_api;

RESET ROLE;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES (77);
NOTIFY pgrst, 'reload schema';
COMMIT;
