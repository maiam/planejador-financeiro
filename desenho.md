# Planejador financeiro MaiaMapps

Endereço previsto: `www.financeiro.maiamapps.com.br`.

## Telas da primeira versão

| Tela | Conteúdo e ações |
| --- | --- |
| Visão geral | Saldo consolidado, recebimentos e pagamentos do mês, evolução do caixa e lançamentos a revisar. |
| Movimentações | Filtros por período, conta, categoria e situação. Novo lançamento, baixa, transferência e importação. A tabela mostra descrição, valor, conta, categoria, competência e data de caixa. |
| Contas bancárias | Saldo inicial com data de referência, saldo calculado e extrato por conta. A conta é obrigatória para uma baixa. |
| Fluxo de caixa | Ano, filtro por conta e opção de expandir categorias. Dois valores por mês, Previsto e Realizado, mais total do período. Mostrar saldo anterior, recebimentos, saldo inicial, pagamentos, transferências e saldo final. |
| DRE gerencial | Período de competência, categorias expansíveis, total do período e opção de exibir AV. Mostrar receita bruta, receita líquida, lucro bruto, resultado operacional, resultado líquido e resultado final. |

Em tela estreita, manter a primeira coluna dos relatórios fixa e permitir rolagem horizontal. Mostrar o mês selecionado no cabeçalho. Cada subtotal abre as categorias que o compõem. Cada categoria leva aos lançamentos que explicam o valor do período.

## Como os arquivos orientam o projeto

- **DRE** — 39 meses de outubro de 2023 a dezembro de 2026, com uma coluna de valor e uma de AV por mês. A amostra confere com AV sobre a receita bruta de vendas. Exibir “n.a.” quando a base for zero. Separar os grupos de receitas, deduções, custos, despesas operacionais, resultado financeiro, itens não operacionais e investimentos e empréstimos conforme a hierarquia do relatório.
- **Fluxo de caixa** — 12 meses de 2026, com Previsto e Realizado por mês. Diferenciar saldos de movimentações no total anual. O saldo final de um mês alimenta o saldo anterior do próximo. A linha Saldo Inicial aparece separadamente na exportação e será validada com o cadastro de saldos de abertura.
- **CSV financeiro** — 4.364 registros quitados. Todas as linhas têm conta financeira, categoria, competência, quitação, data esperada e ID de parcela preenchidos. O arquivo serve como histórico. Para reconstruir o previsto de períodos passados, é preciso confirmar se a data esperada foi preservada como planejada na origem. Previsões futuras podem nascer de lançamentos manuais em aberto.

## Entrada e conferência de dados

1. **CSV do Conta Azul**. Prévia por conta e período, mapeamento das categorias para a DRE e o caixa, e aviso de registros já importados. Validar a unicidade dos identificadores antes de escolher a chave de reimportação.
2. **OFX de banco**. Selecionar a conta, revisar créditos e débitos e identificar lançamentos já presentes, inclusive baixas importadas do CSV. Sugerir correspondências por conta, valor e data para confirmação. Transações novas entram para classificação.
3. **Lançamentos manuais**. Informar valor, categoria, competência, conta e data esperada. A quitação registra a data efetiva. Uma transferência cria as duas pontas vinculadas e ajusta os saldos por conta. No consolidado, o efeito líquido é zero e a transferência fica fora da DRE.

Calcular a DRE pela competência e o caixa realizado pela quitação. Calcular o previsto pela data esperada, preservando a data efetiva em um campo próprio. Uma saída bancária pode exigir classificação antes de entrar na DRE. Usar as planilhas exportadas como referência de conferência, comparando os totais depois do mapeamento e da definição dos saldos de abertura.

## Publicação

O repositório é público. Os arquivos financeiros e os valores reais ficam fora do Git. A versão publicada para uso com seus dados precisa de autenticação e armazenamento privado.
