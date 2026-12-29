# MaiaMapps Financeiro

Primeira versão do planejador financeiro, com demonstração fictícia e ambiente local separado.

## Executar

Na raiz do repositório, execute `python3 -m http.server 3000 --directory public` e abra [localhost:3000](http://localhost:3000).

A demonstração abre no Fluxo de caixa. Selecione **Meus dados locais** no menu para começar com uma base vazia. Cadastre uma conta antes de importar OFX. O CSV do Conta Azul cria as contas ausentes com saldo inicial zero e usa a data mais antiga do arquivo para a abertura. Os lançamentos importados ficam disponíveis para classificação em **Movimentações**.

A DRE usa a competência e exclui transferências e itens a classificar. O fluxo realizado usa a quitação e o previsto usa a data esperada. Os dados são persistidos no armazenamento deste navegador. Esta versão ainda não tem autenticação, sincronização ou publicação em produção.

O desenho inicial está em [desenho.md](desenho.md).

## Implantação automática na Hostinger

No hPanel, abra **Git** no site do planejador. Na configuração do repositório, gere a URL em **Implantação automática** para a branch `main`. No GitHub, salve essa URL em **Settings → Secrets and variables → Actions → New repository secret**, com o nome `HOSTINGER_DEPLOY_WEBHOOK_URL`.

Após cada push em `main`, o GitHub Actions roda os testes e aciona o webhook se a verificação passar. Sem o segredo, a etapa emite um aviso e pula a chamada.
