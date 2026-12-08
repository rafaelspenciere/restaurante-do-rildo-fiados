# Controle de Fiados

Aplicação administrativa independente do site Restaurante do Rildo.

## Infraestrutura
- Repositório: https://github.com/rafaelspenciere/restaurante-do-rildo-fiados
- Supabase: projeto `controle-de-fiados` (`oflnivsghqzbfmbpbtxq`), região São Paulo.
- Frontend estático em HTML/CSS/JS com Supabase Auth e Postgres.

## Segurança e primeiro acesso
O sistema não possui cadastro público. O login só libera acesso se o usuário autenticado estiver cadastrado em `public.admin_users`.
1. No Supabase Dashboard, Authentication > Users, crie o usuário administrador com o e-mail desejado.
2. Copie o UUID do usuário.
3. No SQL Editor, execute:
```sql
insert into public.admin_users (user_id)
values ('UUID_DO_ADMINISTRADOR');
```
4. Entre no site com esse e-mail e senha.
Nunca coloque a chave service_role no frontend. A chave publishable/anon é própria para uso público; RLS protege os dados.

## Publicação
Ative GitHub Pages para a branch `main`, pasta raiz. O endereço público será o domínio github.io do repositório. Não altere os DNS do domínio principal do Restaurante do Rildo.

## Importação
A planilha original deve ser importada preservando os IDs. Use as abas:
- Clientes
- Empresas
- Compras
- Pagamentos
- Dívidas antigas
- Consumo Empresas

As abas individuais de cada empresa repetem dados da aba Consumo Empresas; não importar ambas. A aba Pagamentos Empresas está vazia no arquivo recebido.
Antes de liberar o sistema, conferir contagens e somas com a planilha original. A importação ainda precisa ser executada e validada.

## Funcionalidades atuais
- Login autenticado e validação de administrador
- Visão geral e indicadores
- Lista e cadastro/edição de clientes
- Consulta de empresas e consumos
- Histórico de compras por mês
- Consulta de dívidas antigas
- Exportação CSV

## Próximas etapas necessárias
- Importar e reconciliar todos os registros da planilha
- Implementar baixa parcial/total com alocação por dívida e trilha de auditoria
- Implementar cobrança por e-mail via Edge Function usando Resend; nunca enviar pelo navegador diretamente
- Criar fluxo de confirmação do valor e destinatário antes de enviar
- Cadastrar e validar e-mails dos clientes
- Testar RLS, recuperação de senha, backup e restauração
- Configurar domínio/subdomínio e GitHub Pages após testes
