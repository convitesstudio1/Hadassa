# Convite digital — Hadassa Sophia

O site será publicado pelo GitHub Pages neste endereço:

https://convitesstudio1.github.io/Hadassa/

O workflow `.github/workflows/pages.yml` publica automaticamente a cada commit na branch `main`. A primeira publicação pode levar alguns minutos. O workflow usa GitHub Actions para habilitar/configurar o Pages e publicar o conteúdo.

## Recursos do convite

- Abertura animada e convite vertical para celular.
- Confirmação pública com campo Nome(s) e frase fixa “Confirmo minha presença”.
- Botão de localização para o Google Maps.
- Sugestões: roupa tamanho 3 anos, sapato 21 e brinquedos educativos.
- Acesso privado do anfitrião, lista em tempo real e registros sem opção de exclusão.

## Ativar confirmações e login

O GitHub Pages hospeda o site estático. Para armazenar as confirmações e autenticar o anfitrião, é necessário conectar um projeto Supabase:

1. Crie um projeto em https://supabase.com/.
2. Abra SQL Editor e execute `supabase/schema.sql`.
3. Em Authentication → Users, crie o usuário do anfitrião com e-mail e senha.
4. Em Project Settings → API, copie a Project URL e a chave anon/public.
5. Preencha esses dois valores em `config.js` e faça commit.
6. No SQL Editor, autorize o usuário (substitua o e-mail):
   `insert into public.admin_users(user_id) select id from auth.users where email='SEU-EMAIL' on conflict do nothing;`

Use somente a chave anon/public no site. Nunca coloque a chave service_role em arquivos públicos.

As confirmações são inseridas pelo público, mas só usuários autorizados em `admin_users` podem consultar a lista. O banco bloqueia UPDATE e DELETE por usuários da aplicação. O proprietário do projeto Supabase continua tendo controle administrativo sobre o banco.
