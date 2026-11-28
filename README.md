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
- PDF por enquanto usa "Imprimir / salvar PDF" do navegador.
