# Gestão de Culto — Som do Céu · versão Vercel

Código recuperado da versão publicada no AppDeploy, sem importar dados pessoais.

## Instalação
1. Crie banco Supabase e execute supabase/schema.sql.
2. Ative Google OAuth no Supabase Authentication > Providers e configure Google Client ID/Secret e URLs de redirecionamento.
3. Na Vercel importe este repositório (Vite; build npm run build; saída dist).
4. Configure VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY.
5. Valide o login, isolamento entre contas, convite e persistência antes de liberar aos usuários.
6. Exporte o backup JSON do AppDeploy para migrar cultos antigos posteriormente com revisão.

## Atenção
- Nunca publique SUPABASE_SERVICE_ROLE_KEY ou backups no repositório.
- A instalação não migra dados do banco privado do AppDeploy automaticamente.
- E-mails automáticos e IA do antigo AppDeploy ainda requerem novas integrações.
- PDF A4 dedicado com download direto e abertura no visualizador para impressão.

## Melhorias 1.1 (ramo de homologação)
- Após instalar a base, aplique a migração `supabase/migrations/002_confirmations.sql` se necessário. Para uma base nova, o schema.sql já inclui tudo.
- Avisos: salve o culto, prepare um link individual e compartilhe a mensagem. O voluntário responde em página sem login. O link é uma credencial de posse: não encaminhe. Expira ao fim do domingo. Gerar novo link substitui o anterior; alterar a escala/agenda revoga links relevantes.
- O painel sincroniza a cada 15 segundos quando aberto e sem alterações pendentes. A gravação da resposta é atômica; mudanças concorrentes retornam conflito para recarregar.
- Envio pelo WhatsApp/e-mail é manual. Não há captura de respostas digitadas na conversa, disparo automático, garantia de entrega nem WhatsApp Business API configurada.
- Roteiro: escolha manhã, noite ou ambos, baixe o PDF de execução em A4 ou abra para imprimir. Telefones, e-mails, estados administrativos e links não entram no PDF. Observações livres devem ser revisadas pelo gestor.
- Testes locais: Node 22+, npm install, npm run test, npm run build, npm run test:pdf. Antes de publicar, testar a migração SQL, 2 contas, link válido/expirado/revogado, resposta e concorrência, fluxo de convites e PDF impresso no celular.
- Sem publicação nesta etapa; Supabase, OAuth, dados antigos, e-mail/IA externos ainda precisam de configuração e homologação.

- Ao salvar, alterações remotas somente de confirmação podem ser incorporadas ao rascunho sem perder o planejamento. Conflitos na mesma resposta ou outros campos permanecem explícitos, sem sobrescrita. Uma escala alterada perde a confirmação antiga da função modificada.
