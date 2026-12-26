-- Migration 004: Permitir leitura controlada para a aba Explorar (autenticados)
-- Mantém INSERT, UPDATE e DELETE estritamente bloqueados para auth.uid()

DROP POLICY IF EXISTS "users_select_own" ON users;
DROP POLICY IF EXISTS "users_select_auth" ON users;
CREATE POLICY "users_select_auth"
  ON users FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "records_select_own" ON records;
DROP POLICY IF EXISTS "records_select_auth" ON records;
CREATE POLICY "records_select_auth"
  ON records FOR SELECT
  TO authenticated
  USING (true);
