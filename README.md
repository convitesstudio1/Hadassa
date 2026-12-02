# Convite digital — Hadassa Sophia

Site vertical hospedado no GitHub Pages. As confirmações são centralizadas em um banco compartilhado e aparecem no painel em tempo real.

## Acesso simples do anfitrião
- Usuário: `EstherHadassa`
- Senha: `12345678`

O login é propositalmente uma barreira visual simples, como solicitado. Não é autenticação segura: a senha fica no código público do site e a lista pode ser consultada diretamente pela API pública.

## Armazenamento entre celulares

O GitHub Pages hospeda arquivos estáticos e não consegue compartilhar dados entre celulares sozinho. Para que qualquer convidado envie e a Esther veja os nomes imediatamente, o projeto usa Supabase como banco de dados. Convidados não precisam instalar aplicativo, criar conta ou abrir o painel do Supabase.

1. Crie um projeto gratuito em https://supabase.com/.
2. No **SQL Editor**, execute todo o conteúdo de `supabase/schema.sql`.
3. Em **Project Settings → API**, copie a **Project URL** e a chave **anon/public**.
4. Preencha `config.js` com esses dois valores:

```js
export const SUPABASE_URL = "https://SEU-PROJETO.supabase.co";
export const SUPABASE_ANON_KEY = "SUA_CHAVE_ANON_PUBLIC";
```

5. Faça commit no GitHub.

Use somente a chave `anon/public`. Nunca coloque a chave `service_role` no site.

## Como funciona
- Cada envio cria uma nova linha; os nomes entram em ordem de chegada.
- O painel assina eventos em tempo real e recebe novos registros sem recarregar.
- Não existe botão de editar ou apagar.
- O banco bloqueia UPDATE e DELETE para os papéis usados pelo site.
- A frase fixa gravada junto com cada nome é `Confirmo minha presença`.

**Importante:** como o acesso do anfitrião é fake, qualquer pessoa que conheça a API pública pode ler as confirmações diretamente. Para um painel realmente privado seria necessário autenticação no servidor, diferente do login simples solicitado.
