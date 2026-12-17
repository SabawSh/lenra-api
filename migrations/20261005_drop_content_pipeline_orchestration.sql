-- Roll back admin content pipeline orchestration (visibility + run tables).
-- Apply with your usual migration path (e.g. mysql < migrations/20261005_drop_content_pipeline_orchestration.sql).

DROP TABLE IF EXISTS content_pipeline_stage_events;
DROP TABLE IF EXISTS content_pipeline_runs;
ALTER TABLE episodes DROP COLUMN visibility;
ALTER TABLE videos DROP COLUMN visibility;
