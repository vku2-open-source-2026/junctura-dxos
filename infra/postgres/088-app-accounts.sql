-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
BEGIN;

CREATE TABLE IF NOT EXISTS app_private.app_accounts (
  tenant_id text NOT NULL,
  app_id uuid NOT NULL,
  subject text COLLATE "C" NOT NULL CHECK (subject ~ '^[A-Za-z0-9:_-]{1,128}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, app_id, subject),
  FOREIGN KEY (tenant_id, app_id) REFERENCES app_private.applications(tenant_id, app_id) ON DELETE CASCADE
);
ALTER TABLE app_private.app_accounts OWNER TO junctura_app_owner;
ALTER TABLE app_private.app_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_private.app_accounts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS app_account_scope ON app_private.app_accounts;
CREATE POLICY app_account_scope ON app_private.app_accounts TO junctura_app_owner
  USING (tenant_id = current_setting('request.jwt.claims',true)::jsonb->>'tenant_id');
REVOKE ALL ON app_private.app_accounts FROM PUBLIC;

CREATE OR REPLACE FUNCTION core.application_accounts(operation text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  c jsonb := current_setting('request.jwt.claims',true)::jsonb;
  tenant text := c->>'tenant_id'; iss text := c->>'iss'; who text := c->>'sub'; client text := c->>'client_id';
  a app_private.applications;
  account_subject text := payload->>'subject'; after_subject text := payload->>'after';
  perms text[]; backend boolean; can_write boolean; can_read boolean;
  page_size integer; items jsonb; next_subject text; registered_at timestamptz;
BEGIN
  IF c->>'role' IS DISTINCT FROM 'junctura_app_api' OR c ? 'actor_sub' THEN
    RETURN jsonb_build_object('status',403,'error','application_permission_required');
  END IF;
  IF operation IS NULL OR operation NOT IN ('list','put','delete')
    OR jsonb_typeof(payload) IS DISTINCT FROM 'object'
    OR coalesce(payload->>'appId','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN
    RETURN jsonb_build_object('status',400,'error','invalid_application_path');
  END IF;

  -- Lock the app as in application management so retries and deletes serialize.
  SELECT v.* INTO a FROM app_private.applications v
    WHERE (v.tenant_id,v.issuer,v.app_id)=(tenant,iss,(payload->>'appId')::uuid) FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status',404,'error','not_found'); END IF;

  SELECT p.permissions INTO perms FROM app_private.principals p
    WHERE (p.tenant_id,p.issuer,p.subject,p.management_client)=(tenant,iss,who,client) AND p.enabled;
  backend := a.state='active' AND client=a.oauth_client_id AND EXISTS (
    SELECT FROM app_private.enrollments e
    WHERE (e.tenant_id,e.issuer,e.oauth_client_id,e.owner_subject,e.provider_origin,e.resource_subject)
      =(tenant,iss,client,a.owner_subject,a.provider_origin,who) AND e.enabled
  );
  can_write := coalesce(backend OR 'applications.approve'=ANY(perms)
    OR ('applications.register'=ANY(perms) AND a.owner_subject=who),false);
  can_read := can_write OR coalesce('audit.read'=ANY(perms)
    OR c->>'console_role' IN ('admin','manager','viewer')
    OR (perms IS NOT NULL AND a.owner_subject=who),false);
  IF NOT can_read THEN RETURN jsonb_build_object('status',404,'error','not_found'); END IF;

  IF operation='list' THEN
    IF coalesce(payload->>'limit','') !~ '^([1-9][0-9]?|100)$'
      OR (after_subject IS NOT NULL AND after_subject !~ '^[A-Za-z0-9:_-]{1,128}$') THEN
      RETURN jsonb_build_object('status',400,'error','invalid_query');
    END IF;
    page_size := (payload->>'limit')::integer;
    WITH page AS (
      SELECT r.subject,r.created_at FROM app_private.app_accounts r
      WHERE (r.tenant_id,r.app_id)=(tenant,a.app_id) AND (after_subject IS NULL OR r.subject>after_subject)
      ORDER BY r.subject LIMIT page_size+1
    ), numbered AS (
      SELECT *,row_number() OVER (ORDER BY subject) AS n FROM page
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object('subject',subject,'createdAt',created_at)
        ORDER BY n) FILTER (WHERE n<=page_size),'[]'::jsonb),
      CASE WHEN count(*)>page_size THEN max(subject) FILTER (WHERE n=page_size) END
      INTO items,next_subject FROM numbered;
    RETURN jsonb_build_object('status',200,'value',jsonb_build_object('items',items,'nextCursor',next_subject));
  END IF;

  IF NOT can_write THEN RETURN jsonb_build_object('status',403,'error','application_permission_required'); END IF;
  IF coalesce(account_subject,'') !~ '^[A-Za-z0-9:_-]{1,128}$' THEN
    RETURN jsonb_build_object('status',400,'error','invalid_application_path');
  END IF;

  IF operation='delete' THEN
    DELETE FROM app_private.app_accounts r
      WHERE (r.tenant_id,r.app_id,r.subject)=(tenant,a.app_id,account_subject);
    IF FOUND THEN
      PERFORM app_private.audit_request('application.account_unregistered','application',a.app_id,a.revision,
        'success',NULL,account_subject,c->>'request_id');
    END IF;
    RETURN jsonb_build_object('status',204);
  END IF;

  PERFORM 1 FROM app_private.tenant_accounts t
    WHERE (t.tenant_id,t.issuer,t.subject)=(tenant,iss,account_subject) FOR KEY SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status',404,'error','not_found'); END IF;

  INSERT INTO app_private.app_accounts(tenant_id,app_id,subject)
    VALUES(tenant,a.app_id,account_subject)
    ON CONFLICT DO NOTHING RETURNING created_at INTO registered_at;
  IF FOUND THEN
    PERFORM app_private.audit_request('application.account_registered','application',a.app_id,a.revision,
      'success',NULL,account_subject,c->>'request_id');
    RETURN jsonb_build_object('status',201,'value',jsonb_build_object('subject',account_subject,'createdAt',registered_at));
  END IF;
  SELECT r.created_at INTO registered_at FROM app_private.app_accounts r
    WHERE (r.tenant_id,r.app_id,r.subject)=(tenant,a.app_id,account_subject);
  RETURN jsonb_build_object('status',200,'value',jsonb_build_object('subject',account_subject,'createdAt',registered_at));
END $$;
ALTER FUNCTION core.application_accounts(text,jsonb) OWNER TO junctura_app_owner;
REVOKE ALL ON FUNCTION core.application_accounts(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.application_accounts(text,jsonb) TO junctura_app_api;

CREATE OR REPLACE FUNCTION core.directory_accounts(payload jsonb) RETURNS jsonb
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
      'kind',a.kind,'enabled',a.enabled,'units',a.units,'management',m.entries,
      'applications',apps.entries)
      ORDER BY a.subject),'[]'::jsonb)
    INTO items
    FROM page a
    CROSS JOIN LATERAL (
      SELECT coalesce(jsonb_agg(jsonb_build_object('clientId',p.management_client,
        'enabled',p.enabled,'permissions',p.permissions) ORDER BY p.management_client),'[]'::jsonb) AS entries
      FROM app_private.principals p WHERE (p.tenant_id,p.issuer,p.subject)=(tenant,iss,a.subject)
    ) m
    CROSS JOIN LATERAL (
      SELECT coalesce(jsonb_agg(jsonb_build_object('appId',v.app_id,'clientId',v.oauth_client_id,'name',v.display_name)
        ORDER BY v.display_name COLLATE "C" NULLS LAST,v.oauth_client_id COLLATE "C"),'[]'::jsonb) AS entries
      FROM app_private.applications v
      WHERE (v.tenant_id,v.issuer)=(tenant,iss) AND v.state='active'
        AND (EXISTS (
          SELECT FROM app_private.app_accounts s
          WHERE (s.tenant_id,s.app_id,s.subject)=(v.tenant_id,v.app_id,a.subject)
        ) OR EXISTS (
          SELECT FROM app_private.enrollments e
          WHERE (e.tenant_id,e.issuer,e.oauth_client_id,e.resource_subject)=(v.tenant_id,v.issuer,v.oauth_client_id,a.subject)
            AND e.enabled
        ))
    ) apps;
  RETURN jsonb_build_object('status',200,'value',items);
END $$;

INSERT INTO core.schema_migrations(version) VALUES(88) ON CONFLICT (version) DO NOTHING;
NOTIFY pgrst,'reload schema';
COMMIT;
