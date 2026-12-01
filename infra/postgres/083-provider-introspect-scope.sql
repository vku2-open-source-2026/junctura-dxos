-- SPDX-FileCopyrightText: 2026 Junctura Contributors
-- SPDX-License-Identifier: Apache-2.0
--
-- A capability provider redeems tickets through its own backend credential.
-- Ticket possession and provider identity are proved by the redeem command, so
-- a partitioned provider app keeps answering from the app-global scope without
-- naming a unit. Human callers are unaffected.
BEGIN;
GRANT CREATE ON SCHEMA core TO junctura_app_owner;
SET LOCAL ROLE junctura_app_owner;

DO $migration$
DECLARE source text; updated text;
BEGIN
  source := pg_get_functiondef('core.app_access_check(jsonb)'::regprocedure);
  updated := replace(source, $old$      ELSIF requested_unit IS NULL AND coalesce((payload->>'userRoute')::boolean,false) THEN$old$,
    $new$      ELSIF requested_unit IS NULL AND (coalesce((payload->>'userRoute')::boolean,false)
          OR coalesce((payload->>'providerRoute')::boolean,false)) THEN$new$);
  IF updated=source THEN RAISE EXCEPTION 'Unexpected app access check'; END IF;
  EXECUTE updated;
END $migration$;

RESET ROLE;
REVOKE CREATE ON SCHEMA core FROM junctura_app_owner;
INSERT INTO core.schema_migrations(version) VALUES(83);
NOTIFY pgrst,'reload schema';
COMMIT;
