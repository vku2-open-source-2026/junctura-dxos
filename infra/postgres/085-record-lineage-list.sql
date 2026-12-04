-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
--
-- Read-only listing of record references for lineage. A management principal with
-- audit.read can list, newest first, the references (identifier, creation time,
-- version, archive time, whether a consent subject exists, unit) of one
-- application collection, so a person can pick a record instead of knowing its
-- UUID. Record content and the consent subject identifier are never returned.
-- Same private role and the same unit-scope handling as core.record_lineage.
BEGIN;
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

CREATE OR REPLACE FUNCTION core.record_lineage_list(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE
  c jsonb; tenant text; who text; iss text; client text;
  collection_name text; owner_app uuid; owner_name text;
  page_size integer; from_ts timestamptz; to_ts timestamptz;
  after_ts timestamptz; after_id uuid;
  items jsonb; next_after jsonb;
  stamp text := 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
  cursor_stamp text := 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';
  uuid_re constant text := '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$';
  time_re constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$';
BEGIN
  IF payload IS NULL OR jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN
    RETURN app_private.record_error(400,'invalid_request');
  END IF;
  IF payload - ARRAY['collection','ownerAppId','limit','createdFrom','createdTo','after'] <> '{}'::jsonb THEN
    RETURN app_private.record_error(400,'invalid_request');
  END IF;
  collection_name := payload->>'collection';
  IF coalesce(collection_name,'') !~ '^[a-z][a-z0-9_-]{0,62}$'
     OR coalesce(payload->>'ownerAppId','') !~ uuid_re THEN
    RETURN app_private.record_error(400,'invalid_request');
  END IF;
  owner_app := (payload->>'ownerAppId')::uuid;

  IF payload ? 'limit' THEN
    IF jsonb_typeof(payload->'limit') IS DISTINCT FROM 'number'
       OR (payload->>'limit') !~ '^[0-9]{1,3}$'
       OR (payload->>'limit')::integer NOT BETWEEN 1 AND 100 THEN
      RETURN app_private.record_error(400,'invalid_request');
    END IF;
    page_size := (payload->>'limit')::integer;
  ELSE
    page_size := 50;
  END IF;
  IF payload ? 'createdFrom' THEN
    IF jsonb_typeof(payload->'createdFrom') IS DISTINCT FROM 'string' OR (payload->>'createdFrom') !~ time_re THEN
      RETURN app_private.record_error(400,'invalid_request');
    END IF;
    from_ts := (payload->>'createdFrom')::timestamptz;
  END IF;
  IF payload ? 'createdTo' THEN
    IF jsonb_typeof(payload->'createdTo') IS DISTINCT FROM 'string' OR (payload->>'createdTo') !~ time_re THEN
      RETURN app_private.record_error(400,'invalid_request');
    END IF;
    to_ts := (payload->>'createdTo')::timestamptz;
  END IF;
  IF payload ? 'after' THEN
    IF jsonb_typeof(payload->'after') IS DISTINCT FROM 'object'
       OR (payload->'after') - ARRAY['t','i'] <> '{}'::jsonb
       OR jsonb_typeof(payload->'after'->'t') IS DISTINCT FROM 'string'
       OR jsonb_typeof(payload->'after'->'i') IS DISTINCT FROM 'string'
       OR (payload->'after'->>'t') !~ time_re
       OR (payload->'after'->>'i') !~ uuid_re THEN
      RETURN app_private.record_error(400,'invalid_request');
    END IF;
    after_ts := (payload->'after'->>'t')::timestamptz;
    after_id := (payload->'after'->>'i')::uuid;
  END IF;

  BEGIN c := current_setting('request.jwt.claims',true)::jsonb;
  EXCEPTION WHEN others THEN c := NULL; END;
  IF c IS NULL OR jsonb_typeof(c) <> 'object' THEN
    RETURN app_private.record_error(403,'audit_permission_required');
  END IF;
  IF jsonb_typeof(c->'tenant_id') IS DISTINCT FROM 'string'
     OR jsonb_typeof(c->'sub') IS DISTINCT FROM 'string'
     OR jsonb_typeof(c->'iss') IS DISTINCT FROM 'string'
     OR jsonb_typeof(c->'client_id') IS DISTINCT FROM 'string' THEN
    RETURN app_private.record_error(403,'audit_permission_required');
  END IF;
  tenant := c->>'tenant_id'; who := c->>'sub'; iss := c->>'iss'; client := c->>'client_id';
  IF tenant IS NULL OR tenant !~ '^[a-z][a-z0-9-]{0,62}$' OR coalesce(who,'') = '' OR
     coalesce(iss,'') = '' OR coalesce(client,'') = '' THEN
    RETURN app_private.record_error(403,'audit_permission_required');
  END IF;
  PERFORM 1 FROM app_private.principals p
    WHERE p.tenant_id=tenant AND p.issuer=iss AND p.subject=who
      AND p.management_client=client AND p.enabled
      AND p.permissions @> ARRAY['audit.read']::text[];
  IF NOT FOUND THEN
    RETURN app_private.record_error(403,'audit_permission_required');
  END IF;

  SELECT a.display_name INTO owner_name
    FROM app_private.applications a WHERE a.tenant_id=tenant AND a.app_id=owner_app;
  IF NOT FOUND THEN RETURN app_private.record_error(404,'not_found'); END IF;

  -- The verified management principal may read unit records from every unit in
  -- its tenant; the unit restriction only exempts this maintenance claim.
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('tenant_id',tenant,'role','junctura_search_worker')::text,true);

  WITH page AS (
    SELECT r.id,r.created_at,r.version,r.archived_at,r.resource_unit,r.consent_subject IS NOT NULL AS has_consent
      FROM core.app_records r
      WHERE r.tenant_id=tenant AND r.owner_app_id=owner_app AND r.collection=collection_name
        AND (from_ts IS NULL OR r.created_at>=from_ts)
        AND (to_ts IS NULL OR r.created_at<to_ts)
        AND (after_ts IS NULL OR (r.created_at,r.id)<(after_ts,after_id))
      ORDER BY r.created_at DESC,r.id DESC
      LIMIT page_size+1
  ), numbered AS (
    SELECT p.*,row_number() OVER (ORDER BY p.created_at DESC,p.id DESC) AS n FROM page p
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id',n1.id,
      'createdAt',to_char(n1.created_at AT TIME ZONE 'UTC',stamp),
      'version',n1.version,
      'archivedAt',CASE WHEN n1.archived_at IS NULL THEN NULL
        ELSE to_char(n1.archived_at AT TIME ZONE 'UTC',stamp) END,
      'resourceUnit',n1.resource_unit,
      'hasConsentSubject',n1.has_consent) ORDER BY n1.n) FILTER (WHERE n1.n<=page_size),'[]'::jsonb),
    CASE WHEN count(*)>page_size THEN
      (array_agg(jsonb_build_object('t',to_char(n1.created_at AT TIME ZONE 'UTC',cursor_stamp),'i',n1.id)
        ORDER BY n1.n) FILTER (WHERE n1.n=page_size))[1] END
    INTO items,next_after FROM numbered n1;
  PERFORM set_config('request.jwt.claims',c::text,true);

  RETURN jsonb_build_object('status',200,'value',jsonb_build_object(
    'ownerAppId',owner_app,'ownerAppName',owner_name,'collection',collection_name,
    'items',items,'next',next_after));
END $$;

RESET ROLE;
REVOKE ALL ON FUNCTION core.record_lineage_list(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.record_lineage_list(jsonb) TO junctura_lineage_api;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES(85);
NOTIFY pgrst,'reload schema';
COMMIT;
