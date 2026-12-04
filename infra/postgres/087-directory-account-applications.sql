-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
BEGIN;

CREATE OR REPLACE FUNCTION core.directory_command(operation text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app_private,pg_temp AS $$
DECLARE
  c jsonb := current_setting('request.jwt.claims',true)::jsonb;
  tenant text := c->>'tenant_id'; unit_key text := payload->>'unit'; items jsonb; total bigint;
BEGIN
  IF c->>'client_id'='junctura-console' AND c->>'console_role' IN ('admin','manager','viewer')
      AND operation IN ('unit_type_list','unit_list','member_list','group_list') THEN
    IF operation IN ('member_list','group_list') AND NOT EXISTS (SELECT FROM directory_units u
        WHERE u.tenant_id=tenant AND u.unit=unit_key AND u.confirmed_value IS NOT NULL AND NOT u.pending_delete) THEN
      RETURN jsonb_build_object('status',404,'error','not_found');
    END IF;
    WITH matched AS (
      SELECT t.unit_type AS key,jsonb_build_object('unitType',t.unit_type,'name',t.name) AS confirmed_value
        FROM directory_unit_types t WHERE operation='unit_type_list' AND t.tenant_id=tenant AND NOT t.pending_delete
      UNION ALL
      SELECT u.unit,u.confirmed_value FROM directory_units u WHERE operation='unit_list'
        AND u.tenant_id=tenant AND NOT u.pending_delete
      UNION ALL
      SELECT m.subject,m.confirmed_value FROM directory_members m WHERE operation='member_list'
        AND (m.tenant_id,m.unit)=(tenant,unit_key) AND NOT m.pending_delete
      UNION ALL
      SELECT g.unit_group,g.confirmed_value FROM directory_groups g WHERE operation='group_list'
        AND (g.tenant_id,g.unit)=(tenant,unit_key) AND NOT g.pending_delete
    ), rows AS (
      SELECT key,confirmed_value,count(*) OVER () AS n FROM matched
        WHERE confirmed_value IS NOT NULL AND key>coalesce(payload->>'after','')
      ORDER BY key LIMIT least(greatest((payload->>'limit')::integer,1),100)
    )
    SELECT coalesce(jsonb_agg(confirmed_value ORDER BY key),'[]'::jsonb),coalesce(max(n),0)
      INTO items,total FROM rows;
    RETURN jsonb_build_object('status',200,'value',jsonb_build_object('items',items,'total',total));
  END IF;
  RETURN app_private.directory_command(operation,payload);
END $$;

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
          SELECT FROM app_private.app_assignments s
          WHERE (s.tenant_id,s.app_id)=(v.tenant_id,v.app_id) AND s.enabled
            AND (s.target_type='subject' AND s.target=a.subject
              OR s.target_type='group' AND EXISTS (
                SELECT FROM app_private.directory_memberships g
                JOIN app_private.directory_members d USING (tenant_id,unit,subject)
                WHERE (g.tenant_id,g.unit,g.subject,g.unit_group)=(s.tenant_id,s.unit,a.subject,s.target)
                  AND NOT d.pending_delete AND (d.confirmed_value->'groups') ? g.unit_group
              ))
        ) OR EXISTS (
          SELECT FROM app_private.enrollments e
          WHERE (e.tenant_id,e.issuer,e.oauth_client_id,e.resource_subject)=(v.tenant_id,v.issuer,v.oauth_client_id,a.subject)
            AND e.enabled
        ))
    ) apps;
  RETURN jsonb_build_object('status',200,'value',items);
END $$;

CREATE OR REPLACE FUNCTION core.directory_account_units(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  tenant text := current_setting('request.jwt.claims',true)::jsonb->>'tenant_id';
  list_types boolean := coalesce(payload->'unitTypes'='true'::jsonb,false);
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
  WITH matched AS (
    SELECT t.unit_type AS key,jsonb_build_object('unitType',t.unit_type,'name',t.name) AS confirmed_value
      FROM app_private.directory_unit_types t WHERE list_types AND t.tenant_id=tenant AND NOT t.pending_delete
    UNION ALL
    SELECT u.unit,u.confirmed_value FROM app_private.directory_units u
      WHERE NOT list_types AND u.tenant_id=tenant AND u.confirmed_value IS NOT NULL AND NOT u.pending_delete
  ), visible AS (
    SELECT * FROM matched WHERE key>coalesce(payload->>'after','')
  ), page AS (
    SELECT * FROM visible ORDER BY key LIMIT (payload->>'limit')::integer
  )
  SELECT (SELECT count(*) FROM visible),coalesce(jsonb_agg(confirmed_value ORDER BY key),'[]'::jsonb)
    INTO total,items FROM page;
  RETURN jsonb_build_object('status',200,'value',jsonb_build_object('items',items,'total',total));
END $$;

INSERT INTO core.schema_migrations(version) VALUES(87) ON CONFLICT (version) DO NOTHING;
NOTIFY pgrst,'reload schema';
COMMIT;
