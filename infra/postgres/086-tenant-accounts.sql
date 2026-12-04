-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
BEGIN;

CREATE TABLE app_private.tenant_accounts (
  tenant_id text NOT NULL,
  issuer text NOT NULL,
  subject text COLLATE "C" NOT NULL CHECK (subject <> ''),
  display_name text,
  enabled boolean NOT NULL,
  service_account boolean NOT NULL,
  administrator boolean NOT NULL,
  end_user boolean NOT NULL,
  PRIMARY KEY (tenant_id, issuer, subject)
);
ALTER TABLE app_private.tenant_accounts OWNER TO junctura_app_owner;
ALTER TABLE app_private.tenant_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_private.tenant_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_account_scope ON app_private.tenant_accounts TO junctura_app_owner
  USING (tenant_id = current_setting('request.jwt.claims',true)::jsonb->>'tenant_id'
    AND issuer = current_setting('request.jwt.claims',true)::jsonb->>'iss');
REVOKE ALL ON app_private.tenant_accounts FROM PUBLIC;

CREATE INDEX directory_members_confirmed_subject_idx
  ON app_private.directory_members (tenant_id,subject,unit)
  WHERE confirmed_value IS NOT NULL AND NOT pending_delete;
CREATE INDEX enrollments_resource_subject_idx
  ON app_private.enrollments (tenant_id,issuer,resource_subject)
  WHERE resource_subject IS NOT NULL;

CREATE FUNCTION core.directory_accounts_publish(lease uuid, accounts jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  c jsonb := current_setting('request.jwt.claims',true)::jsonb;
  tenant text := c->>'tenant_id';
  iss text := c->>'iss';
BEGIN
  IF c->>'role' IS DISTINCT FROM 'junctura_directory_worker' OR
     coalesce(tenant,'') !~ '^[a-z][a-z0-9-]{0,62}$' OR coalesce(iss,'') = '' THEN
    RETURN jsonb_build_object('status',403,'error','forbidden');
  END IF;
  IF jsonb_typeof(accounts) IS DISTINCT FROM 'array' THEN
    RETURN jsonb_build_object('status',400,'error','invalid_request');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('junctura-directory:'||tenant,0));
  PERFORM 1 FROM app_private.directory_sync_leases l
    WHERE l.tenant_id=tenant AND l.holder=lease AND l.expires_at>clock_timestamp();
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status',409,'error','resource_conflict');
  END IF;

  WITH snapshot AS (
    SELECT * FROM jsonb_to_recordset(accounts) AS a(
      subject text, "displayName" text, enabled boolean, "serviceAccount" boolean,
      administrator boolean, "endUser" boolean)
  ), saved AS (
    INSERT INTO app_private.tenant_accounts AS existing
      (tenant_id,issuer,subject,display_name,enabled,service_account,administrator,end_user)
    SELECT tenant,iss,a.subject,a."displayName",a.enabled,a."serviceAccount",a.administrator,a."endUser"
      FROM snapshot a
    ON CONFLICT (tenant_id,issuer,subject) DO UPDATE SET
      display_name=EXCLUDED.display_name, enabled=EXCLUDED.enabled,
      service_account=EXCLUDED.service_account, administrator=EXCLUDED.administrator, end_user=EXCLUDED.end_user
    WHERE (existing.display_name,existing.enabled,existing.service_account,existing.administrator,existing.end_user)
      IS DISTINCT FROM (EXCLUDED.display_name,EXCLUDED.enabled,EXCLUDED.service_account,EXCLUDED.administrator,EXCLUDED.end_user)
  )
  DELETE FROM app_private.tenant_accounts existing
    WHERE existing.tenant_id=tenant AND existing.issuer=iss
      AND NOT EXISTS (SELECT FROM snapshot a WHERE a.subject=existing.subject);

  RETURN jsonb_build_object('status',204);
END $$;
ALTER FUNCTION core.directory_accounts_publish(uuid,jsonb) OWNER TO junctura_app_owner;
REVOKE ALL ON FUNCTION core.directory_accounts_publish(uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.directory_accounts_publish(uuid,jsonb) TO junctura_directory_worker;

CREATE FUNCTION app_private.directory_account_reader() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
  SELECT EXISTS (
    SELECT FROM app_private.principals p
    CROSS JOIN LATERAL (SELECT current_setting('request.jwt.claims',true)::jsonb AS c) claims
    WHERE c->>'role'='junctura_directory_api' AND c->'directory_direct_reader'='true'::jsonb
      AND NOT (c ? 'actor_sub')
      AND (p.tenant_id,p.issuer,p.subject,p.management_client)=(c->>'tenant_id',c->>'iss',c->>'sub',c->>'client_id')
      AND p.enabled AND 'audit.read'=ANY(p.permissions)
  )
$$;
ALTER FUNCTION app_private.directory_account_reader() OWNER TO junctura_app_owner;
REVOKE ALL ON FUNCTION app_private.directory_account_reader() FROM PUBLIC;

CREATE FUNCTION core.directory_accounts(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  c jsonb := current_setting('request.jwt.claims',true)::jsonb;
  tenant text := c->>'tenant_id';
  iss text := c->>'iss';
  page_size integer;
  needle text := lower(payload->>'q');
  unit_filter text := payload->>'unit';
  kind_filter text := payload->>'kind';
  after_subject text := payload->>'after';
  items jsonb;
BEGIN
  IF NOT app_private.directory_account_reader() THEN
    RETURN jsonb_build_object('status',403,'error','directory_permission_required');
  END IF;
  IF jsonb_typeof(payload) IS DISTINCT FROM 'object' OR
     coalesce(payload->>'limit','') !~ '^([1-9][0-9]?|100)$' THEN
    RETURN jsonb_build_object('status',400,'error','invalid_query');
  END IF;
  page_size := (payload->>'limit')::integer;

  WITH page AS (
    SELECT a.subject, a.display_name, a.enabled, u.units, k.kind
      FROM app_private.tenant_accounts a
      CROSS JOIN LATERAL (
        SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.unit,'name',d.confirmed_value->>'name','groups',g.groups)
            ORDER BY d.unit),'[]'::jsonb) AS units,
          bool_or(d.unit=unit_filter) AS matches_unit,
          bool_or(strpos(lower(d.confirmed_value->>'name'),needle)>0 OR g.matches_name) AS matches_name
        FROM app_private.directory_members m
        JOIN app_private.directory_units d USING (tenant_id,unit)
        CROSS JOIN LATERAL (
          SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.unit_group,'name',x.confirmed_value->>'name')
              ORDER BY x.unit_group),'[]'::jsonb) AS groups,
            bool_or(strpos(lower(x.confirmed_value->>'name'),needle)>0) AS matches_name
          FROM app_private.directory_groups x
          WHERE x.tenant_id=m.tenant_id AND x.unit=m.unit
            AND x.confirmed_value IS NOT NULL AND NOT x.pending_delete
            AND (m.confirmed_value->'groups') ? x.unit_group
        ) g
        WHERE m.tenant_id=a.tenant_id AND m.subject=a.subject
          AND m.confirmed_value IS NOT NULL AND NOT m.pending_delete
          AND d.confirmed_value IS NOT NULL AND NOT d.pending_delete
      ) u
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN a.service_account OR EXISTS (SELECT FROM app_private.enrollments e
              WHERE (e.tenant_id,e.issuer,e.resource_subject)=(a.tenant_id,a.issuer,a.subject)) THEN 'application'
          WHEN a.administrator OR EXISTS (SELECT FROM app_private.principals p
              WHERE (p.tenant_id,p.issuer,p.subject)=(a.tenant_id,a.issuer,a.subject) AND p.kind='admin') THEN 'admin'
          WHEN u.units <> '[]'::jsonb THEN 'staff'
          WHEN a.end_user THEN 'end-user'
          ELSE 'unclassified'
        END AS kind
      ) k
      WHERE (a.tenant_id,a.issuer)=(tenant,iss) AND (after_subject IS NULL OR a.subject>after_subject)
        AND (kind_filter IS NULL OR k.kind=kind_filter)
        AND (unit_filter IS NULL OR u.matches_unit)
        AND (needle IS NULL OR strpos(lower(a.display_name),needle)>0 OR u.matches_name)
      ORDER BY a.subject LIMIT page_size+1
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('subject',a.subject,'displayName',a.display_name,
      'kind',a.kind,'enabled',a.enabled,'units',a.units,'management',m.entries) ORDER BY a.subject),'[]'::jsonb)
    INTO items
    FROM page a
    CROSS JOIN LATERAL (
      SELECT coalesce(jsonb_agg(jsonb_build_object('clientId',p.management_client,
        'enabled',p.enabled,'permissions',p.permissions) ORDER BY p.management_client),'[]'::jsonb) AS entries
      FROM app_private.principals p WHERE (p.tenant_id,p.issuer,p.subject)=(tenant,iss,a.subject)
    ) m;
  RETURN jsonb_build_object('status',200,'value',items);
END $$;
ALTER FUNCTION core.directory_accounts(jsonb) OWNER TO junctura_app_owner;
REVOKE ALL ON FUNCTION core.directory_accounts(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.directory_accounts(jsonb) TO junctura_directory_api;

CREATE FUNCTION core.directory_account_units(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  tenant text := current_setting('request.jwt.claims',true)::jsonb->>'tenant_id';
  items jsonb;
  total bigint;
BEGIN
  IF NOT app_private.directory_account_reader() THEN
    RETURN jsonb_build_object('status',403,'error','directory_permission_required');
  END IF;
  IF jsonb_typeof(payload) IS DISTINCT FROM 'object' OR
     coalesce(payload->>'limit','') !~ '^([1-9][0-9]?|100)$' THEN
    RETURN jsonb_build_object('status',400,'error','invalid_query');
  END IF;
  WITH visible AS (
    SELECT u.unit,u.confirmed_value FROM app_private.directory_units u
      WHERE u.tenant_id=tenant AND u.confirmed_value IS NOT NULL AND NOT u.pending_delete
        AND (payload->>'after' IS NULL OR u.unit>payload->>'after')
  ), page AS (
    SELECT * FROM visible ORDER BY unit LIMIT (payload->>'limit')::integer
  )
  SELECT (SELECT count(*) FROM visible),coalesce(jsonb_agg(confirmed_value ORDER BY unit),'[]'::jsonb)
    INTO total,items FROM page;
  RETURN jsonb_build_object('status',200,'value',jsonb_build_object('items',items,'total',total));
END $$;
ALTER FUNCTION core.directory_account_units(jsonb) OWNER TO junctura_app_owner;
REVOKE ALL ON FUNCTION core.directory_account_units(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.directory_account_units(jsonb) TO junctura_directory_api;

INSERT INTO core.schema_migrations(version) VALUES(86);
NOTIFY pgrst,'reload schema';
COMMIT;
