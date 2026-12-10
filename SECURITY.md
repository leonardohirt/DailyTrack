# Segurança e Resposta a Incidentes — DailyTrack

## Boas Práticas de Segredos
- Nunca commitar `.env`, chaves `service_role`, `Client Secret` do Spotify ou keystores Android.
- Variáveis públicas do app (`EXPO_PUBLIC_*`) devem ficar apenas no `.env` local ou em **EAS Secrets** / **GitHub Secrets**.
- Se qualquer credencial for exposta: **revogar e rotacionar imediatamente** no painel do serviço afetado (Supabase / Spotify).

## Plano de Resposta a Incidentes (7 Etapas)
1. **Identificação:** detectar o incidente via logs, alertas do Supabase, GitHub Secret Scanning ou relato de usuário.
2. **Contenção:** revogar tokens/chaves comprometidas, desabilitar endpoints afetados ou restringir políticas RLS.
3. **Investigação:** avaliar escopo (quais tabelas, usuários ou tokens foram afetados) usando logs de auditoria.
4. **Correção:** aplicar patch de código/SQL, atualizar dependências e validar com testes automatizados.
5. **Recuperação:** restaurar dados a partir de backup do Supabase, se necessário, e reativar serviços.
6. **Comunicação:** notificar usuários afetados e autoridades competentes (ANPD/LGPD), quando aplicável.
7. **Prevenção:** adicionar testes de regressão, regras de CI e revisão de permissões para evitar recorrência.
