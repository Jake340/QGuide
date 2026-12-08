-- Limits each nurse to one room. Run after migrate_room_nurse.sql.
-- Only for databases created before schema.sql included this unique key.
USE qguide_db;

ALTER TABLE clinic_rooms
  ADD UNIQUE KEY uq_clinic_rooms_assigned_user (assigned_user_id),
  DROP KEY idx_clinic_rooms_assigned_user;
