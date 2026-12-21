-- Support lookups and referential actions for user_permissions.updated_by.
CREATE INDEX IF NOT EXISTS idx_user_permissions_updated_by
  ON public.user_permissions (updated_by);
