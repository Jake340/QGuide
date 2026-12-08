-- Adds one assigned nurse to each clinic room.
-- Only for databases created before schema.sql included assigned_user_id.
USE qguide_db;

ALTER TABLE clinic_rooms
  ADD COLUMN assigned_user_id BIGINT UNSIGNED NULL AFTER is_active,
  ADD KEY idx_clinic_rooms_assigned_user (assigned_user_id),
  ADD CONSTRAINT fk_clinic_rooms_assigned_user
    FOREIGN KEY (assigned_user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE SET NULL;
