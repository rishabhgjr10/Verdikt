-- For MySQL installations that manage the schema without Hibernate DDL updates.
ALTER TABLE media_items ADD COLUMN publishers_json JSON NULL;
