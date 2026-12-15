-- The main demo account is now a neutral "Demo User".
-- Renames the existing row on databases that were seeded before this change.
UPDATE users
SET full_name = 'Demo User',
    email = 'demo@paylite.dev',
    handle = 'demo@paylite'
WHERE email = 'ayush@paylite.dev'
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.email = 'demo@paylite.dev' OR u.handle = 'demo@paylite');
