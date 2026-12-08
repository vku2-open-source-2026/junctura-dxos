-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
BEGIN;
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

CREATE FUNCTION core.signup_provision(tenant text, usernames text[], subjects uuid[], request_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  issuer text := claims->>'iss';
  permissions constant text[] := ARRAY[
    'applications.register','applications.approve','trust.write','trust.approve',
    'audit.read','directory.write','capabilities.write','capabilities.publish','capabilities.approve',
    'compositions.write','compositions.publish','compositions.approve'
  ];
BEGIN
  IF tenant IS NULL OR tenant !~ '^[a-z][a-z0-9-]{1,30}[a-z0-9]$' OR tenant LIKE '%--%' OR
     tenant IN ('demo','production','tenant-a','tenant-b','admin','root','default','public','system','keycloak','test') OR
     claims->>'tenant_id' IS DISTINCT FROM tenant OR claims->>'role' IS DISTINCT FROM 'junctura_directory_api' OR
     claims->'signup_provision' IS DISTINCT FROM 'true'::jsonb OR coalesce(issuer,'')='' THEN
    RETURN jsonb_build_object('status',403,'error','forbidden');
  END IF;
  IF array_dims(usernames) IS DISTINCT FROM '[1:2]' OR array_dims(subjects) IS DISTINCT FROM '[1:2]' OR
     usernames[1] IS NULL OR usernames[1] !~ '^[a-z][a-z0-9._-]{2,31}$' OR
     usernames[1] ~ '^(admin|root|demo|production|viewer|giamkhao|quantri.*)$' OR
     usernames[1] LIKE '%-approver' OR usernames[2] IS DISTINCT FROM (usernames[1] || '-approver') OR
     subjects[1] IS NULL OR subjects[2] IS NULL OR subjects[1]=subjects[2] THEN
    RETURN jsonb_build_object('status',400,'error','invalid_request');
  END IF;

  INSERT INTO app_private.principals
    (tenant_id,issuer,subject,management_client,permissions,display_name,kind,enabled)
  VALUES
    (tenant,issuer,subjects[1]::text,'junctura-console',permissions,usernames[1],'admin',true),
    (tenant,issuer,subjects[2]::text,'junctura-console',permissions,usernames[2],'admin',true);

  PERFORM app_private.audit_request('audit.signup_created','audit',subjects[1],1,'success',NULL,NULL,request_id);
  RETURN jsonb_build_object('status',201);
END $$;

REVOKE ALL ON FUNCTION core.signup_provision(text,text[],uuid[],text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.signup_provision(text,text[],uuid[],text) TO junctura_directory_api;
RESET ROLE;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES (90);
COMMIT;
