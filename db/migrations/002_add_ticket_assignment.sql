ALTER TABLE tickets
ADD COLUMN IF NOT EXISTS assigned_to text DEFAULT 'Megha John';
