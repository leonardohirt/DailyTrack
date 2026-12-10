-- Migration 002: Hardening de RLS e Integridade no Supabase (PostgreSQL)
-- Execute no SQL Editor do Supabase após revisar as políticas existentes.

-- 1. Habilitar RLS em todas as tabelas
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE musics ENABLE ROW LEVEL SECURITY;
ALTER TABLE records ENABLE ROW LEVEL SECURITY;

-- 2. Políticas para USERS (cada usuário só lê/edita o próprio perfil completo)
DROP POLICY IF EXISTS "users_select_own" ON users;
CREATE POLICY "users_select_own"
  ON users FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "users_insert_own" ON users;
CREATE POLICY "users_insert_own"
  ON users FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "users_update_own" ON users;
CREATE POLICY "users_update_own"
  ON users FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "users_delete_own" ON users;
CREATE POLICY "users_delete_own"
  ON users FOR DELETE
  USING (auth.uid() = id);

-- 3. Políticas para RECORDS (isolamento estrito por usuario_id = auth.uid())
DROP POLICY IF EXISTS "records_select_own" ON records;
CREATE POLICY "records_select_own"
  ON records FOR SELECT
  USING (auth.uid() = usuario_id);

DROP POLICY IF EXISTS "records_insert_own" ON records;
CREATE POLICY "records_insert_own"
  ON records FOR INSERT
  WITH CHECK (auth.uid() = usuario_id AND data <= CURRENT_DATE);

DROP POLICY IF EXISTS "records_update_own" ON records;
CREATE POLICY "records_update_own"
  ON records FOR UPDATE
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id AND data <= CURRENT_DATE);

DROP POLICY IF EXISTS "records_delete_own" ON records;
CREATE POLICY "records_delete_own"
  ON records FOR DELETE
  USING (auth.uid() = usuario_id);

-- 4. Políticas para MUSICS (usuários autenticados podem consultar e cadastrar faixas)
DROP POLICY IF EXISTS "musics_select_auth" ON musics;
CREATE POLICY "musics_select_auth"
  ON musics FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "musics_insert_auth" ON musics;
CREATE POLICY "musics_insert_auth"
  ON musics FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- 5. Índices para performance e integridade
CREATE INDEX IF NOT EXISTS idx_records_usuario_data ON records (usuario_id, data DESC);
