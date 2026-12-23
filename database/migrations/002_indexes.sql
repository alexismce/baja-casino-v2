BEGIN;
CREATE INDEX IF NOT EXISTS idx_audit_events_unprocessed
    ON audit_events (created_at)
    WHERE processed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_engine_nonces_created_at
    ON engine_nonces (created_at);
COMMIT;
