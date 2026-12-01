-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
--
-- Read-only lineage for one application record. Management principals with
-- audit.read see the owning application, read shares, the data subject's
-- consents and the audit events that name the record. Record content and any
-- consent subject identifier stay private. The function reads the record with
-- the search worker claim so unit-scoped records are visible to the management
-- view; every other table keeps its tenant policy.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='junctura_lineage_api') THEN
    CREATE ROLE junctura_lineage_api NOLOGIN NOBYPASSRLS;
  END IF;
END $$;
GRANT junctura_lineage_api TO junctura_data;
GRANT USAGE ON SCHEMA core TO junctura_lineage_api;
CREATE INDEX audit_resource_time_idx ON app_private.audit (tenant_id,resource_id,occurred_at DESC,event_id DESC);
CREATE INDEX resource_share_lineage_idx ON app_private.resource_shares (tenant_id,owner_app_id,resource_id)
  WHERE resource_type='record';
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

CREATE OR REPLACE FUNCTION core.record_lineage(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE
  c jsonb; tenant text; who text; iss text; client text;
  collection_name text; record_id uuid; owner_app uuid;
  rec record; owner_name text; owner_issuer text; bound text;
  shares jsonb; consents jsonb; accesses jsonb;
  as_of timestamptz := statement_timestamp();
  stamp text := 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
BEGIN
  IF payload IS NULL OR jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN
    RETURN app_private.record_error(400,'invalid_request');
  END IF;
  IF payload - ARRAY['collection','id','ownerAppId'] <> '{}'::jsonb THEN
    RETURN app_private.record_error(400,'invalid_request');
  END IF;
  collection_name := payload->>'collection';
  IF coalesce(collection_name,'') !~ '^[a-z][a-z0-9_-]{0,62}$'
     OR coalesce(payload->>'id','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
     OR coalesce(payload->>'ownerAppId','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' THEN
    RETURN app_private.record_error(400,'invalid_request');
  END IF;
  record_id := (payload->>'id')::uuid;
  owner_app := (payload->>'ownerAppId')::uuid;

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

  -- The verified management principal may read unit records from every unit in
  -- its tenant; the unit restriction only exempts this maintenance claim.
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('tenant_id',tenant,'role','junctura_search_worker')::text,true);

  SELECT r.id,r.collection,r.owner_app_id,r.resource_unit,r.created_at,r.version,r.archived_at,
    r.consent_subject,r.incarnation INTO rec FROM core.app_records r
    WHERE r.tenant_id=tenant AND r.id=record_id
      AND r.collection=collection_name AND r.owner_app_id=owner_app;
  PERFORM set_config('request.jwt.claims',c::text,true);
  IF rec.id IS NULL THEN RETURN app_private.record_error(404,'not_found'); END IF;
  SELECT a.display_name,a.issuer INTO owner_name,owner_issuer
    FROM app_private.applications a WHERE a.tenant_id=tenant AND a.app_id=rec.owner_app_id;
  IF rec.consent_subject IS NOT NULL THEN
    SELECT b.subject_id INTO bound FROM app_private.subject_bindings b
      WHERE b.tenant_id=tenant AND b.issuer=owner_issuer AND b.login_subject=rec.consent_subject;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'shareId',s.share_id,
      'granteeAppId',s.grantee_app_id,
      'granteeAppName',coalesce(ga.display_name,s.grantee_app_group),
      'action',s.action,
      'expiresAt',to_char(s.expires_at AT TIME ZONE 'UTC',stamp),
      'createdAt',to_char(created.occurred_at AT TIME ZONE 'UTC',stamp))
      ORDER BY s.expires_at DESC,s.share_id),'[]'::jsonb) INTO shares
    FROM app_private.resource_shares s
    LEFT JOIN app_private.applications ga ON (ga.tenant_id,ga.app_id)=(s.tenant_id,s.grantee_app_id)
    LEFT JOIN LATERAL (
      SELECT a.occurred_at FROM app_private.audit a
      WHERE a.tenant_id=s.tenant_id AND a.event='resource.share_created' AND a.resource_id=s.share_id
      ORDER BY a.occurred_at LIMIT 1
    ) created ON true
    WHERE s.tenant_id=tenant AND s.owner_app_id=rec.owner_app_id
      AND s.resource_type='record' AND s.resource_id=rec.id
      -- Older revoked tickets may belong to a deleted incarnation of this UUID.
      AND coalesce(created.occurred_at>=rec.created_at,NOT s.revoked);

  SELECT coalesce(jsonb_agg(item ORDER BY granted_at DESC,consent_id DESC),'[]'::jsonb) INTO consents
    FROM (
        SELECT jsonb_build_object(
          'consentId',rc.consent_id,
          'recipientUnit',rc.recipient_unit,
          'capabilityId',NULL,
          'status',CASE WHEN rc.revoked_at IS NOT NULL OR rc.unit_retired_at IS NOT NULL THEN 'revoked'
            WHEN rc.expires_at<=as_of THEN 'expired'
            ELSE 'active' END,
          'grantedAt',to_char(rc.created_at AT TIME ZONE 'UTC',stamp),
          'revokedAt',to_char(least(rc.revoked_at,rc.unit_retired_at) AT TIME ZONE 'UTC',stamp)) AS item,
          rc.created_at AS granted_at, rc.consent_id
          FROM app_private.resource_consents rc
          WHERE rc.tenant_id=tenant AND rc.resource_type='record'
            AND rc.resource_id=rec.id AND rc.record_incarnation=rec.incarnation
            AND rc.issuer=owner_issuer AND rc.login_subject=rec.consent_subject
        UNION ALL
        SELECT jsonb_build_object(
          'consentId',sc.consent_id,
          'capabilityId',sc.capability_id,
          'status',CASE WHEN sc.revoked_at IS NOT NULL THEN 'revoked'
            WHEN sc.expires_at<=as_of THEN 'expired' ELSE 'active' END,
          'grantedAt',to_char(sc.created_at AT TIME ZONE 'UTC',stamp),
          'revokedAt',CASE WHEN sc.revoked_at IS NULL THEN NULL
            ELSE to_char(sc.revoked_at AT TIME ZONE 'UTC',stamp) END)
          || CASE WHEN sc.consumer_app_id IS NOT NULL
            THEN jsonb_build_object('consumerAppId',sc.consumer_app_id)
            ELSE jsonb_build_object('recipientUnit',sc.recipient_unit) END AS item,
          sc.created_at AS granted_at, sc.consent_id
          FROM execution_private.subject_consents sc
          WHERE rec.consent_subject IS NOT NULL AND sc.tenant_id=tenant AND sc.issuer=owner_issuer
            AND (sc.data_subject=rec.consent_subject OR (bound IS NOT NULL AND sc.canonical_subject=bound))
            AND EXISTS (SELECT 1 FROM app_private.capability_versions v
              WHERE v.tenant_id=tenant AND v.capability_id=sc.capability_id AND v.provider_app_id=rec.owner_app_id)
    ) v;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'at',to_char(x.occurred_at AT TIME ZONE 'UTC',stamp),
      'action',coalesce(x.projected->>'action',x.projected->>'event',x.event),
      'actorAppId',x.actor_app_id,
      'actorAppName',x.actor_app_name,
      'unit',x.projected->>'unit',
      'outcome',x.outcome,
      'auditId',x.event_id,
      'revision',x.revision)
      ORDER BY x.occurred_at DESC,x.event_id DESC),'[]'::jsonb) INTO accesses
    FROM (
      SELECT a.occurred_at,a.event_id,a.actor_app_id,a.event,a.revision,a.outcome,
        app_private.audit_projection(a,p.entry,'{"mode":"management"}'::jsonb) AS projected,
        app.display_name AS actor_app_name
      FROM app_private.audit a
      LEFT JOIN app_private.audit_app_payloads p ON (p.tenant_id,p.event_id)=(a.tenant_id,a.event_id)
      LEFT JOIN app_private.applications app ON (app.tenant_id,app.app_id)=(a.tenant_id,a.actor_app_id)
      WHERE a.tenant_id=tenant AND a.resource_id=rec.id
        AND (a.schema_version IN (1,3) OR p.event_id IS NOT NULL)
      ORDER BY a.occurred_at DESC,a.event_id DESC LIMIT 200
    ) x;

  RETURN jsonb_build_object('status',200,'value',jsonb_build_object(
    'record',jsonb_build_object(
      'id',rec.id,'collection',rec.collection,'ownerAppId',rec.owner_app_id,
      'ownerAppName',owner_name,'resourceUnit',rec.resource_unit,
      'createdAt',to_char(rec.created_at AT TIME ZONE 'UTC',stamp),
      'version',rec.version,
      'archivedAt',CASE WHEN rec.archived_at IS NULL THEN NULL
        ELSE to_char(rec.archived_at AT TIME ZONE 'UTC',stamp) END,
      'hasConsentSubject',rec.consent_subject IS NOT NULL),
    'shares',shares,
    'consents',consents,
    'accesses',accesses,
    'audit',jsonb_build_object('verifyHint','POST /v1/audit-events/verify'),
    'generatedAt',to_char(as_of AT TIME ZONE 'UTC',stamp)));
END $$;

RESET ROLE;
REVOKE ALL ON FUNCTION core.record_lineage(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.record_lineage(jsonb) TO junctura_lineage_api;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES(82);
NOTIFY pgrst,'reload schema';
COMMIT;
