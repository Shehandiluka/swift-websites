-- usage counters for the keyboard translator (characters / requests per install, per day and per month)
CREATE TABLE IF NOT EXISTS usage_counters (k TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, exp INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS usage_counters_exp ON usage_counters(exp);
